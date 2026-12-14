#!/usr/bin/env python3
"""mnist_vectors.py -- the input file of the chip run: encrypted weights, activations and expected bytes.

Steps
  1. Load    : the quantized model (mnist_model.py) and the MNIST test images
  2. Model   : chip-path inference for the test images (16-term jobs, 8-bit post-processing, host sums)
  3. Encrypt : 398 weight loads (layer 1: 49 chunks x 8 channel groups, layer 2: 2 chunks x 3 groups).
               Each load = 4 output channels x 16 weights, written as 32 bit-plane rows, encrypted with
               Ascon-AEAD128 under the key the chip's PUF derives in simulation (same seed as the flow's
               gen_chip_vec_v2.py), with its own nonce and tag.
  4. Jobs    : for each load, one job per image pair: 2 x 16 activations and the 8 expected output bytes
  5. Write   : mnist_vec.hex (one 32-bit word per line, 1M words) and mnist_expect.txt (label, model class)

Usage:  python3 mnist_vectors.py [--images 100] [--model mlp784_32_10_q.npz] [--data mnist_data]
Needs numpy, plus ascon_golden.py and gen_chip_vec_v2.py from ../4_synthesis/sim.
"""
import argparse, gzip, hashlib, os, random, sys, time
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "4_synthesis", "sim"))
import ascon_golden as ag          # noqa: E402
import gen_chip_vec_v2 as g2       # noqa: E402

STEPS = ["Load", "Model", "Encrypt", "Jobs", "Write"]
T0 = time.time()
SIZE = 1048576                     # words in the testbench memory (tb_mnist.v)


def say(i, msg):
    print("[%3d%%] step %d/%d %-8s %s  (%.0f s)" % (100 * (i + 1) // len(STEPS), i + 1, len(STEPS), STEPS[i], msg,
                                                     time.time() - T0), flush=True)


def idx(p):
    d = gzip.open(p).read()
    nd = d[3]
    dims = [int.from_bytes(d[4 + 4 * i:8 + 4 * i], "big") for i in range(nd)]
    return np.frombuffer(d, np.uint8, offset=4 + 4 * nd).reshape(dims)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--images", type=int, default=100, help="even number of MNIST test images, from image 0")
    ap.add_argument("--model", default="mlp784_32_10_q.npz")
    ap.add_argument("--data", default="mnist_data")
    ap.add_argument("--out", default=".")
    a = ap.parse_args()
    if a.images < 2 or a.images % 2:
        sys.exit("--images must be even and at least 2")

    M = np.load(a.model)
    Q = {k: M[k] for k in M.files}
    s1, s2 = Q["s1"], Q["s2"]
    Xte = idx(os.path.join(a.data, "t10k-images-idx3-ubyte.gz")).reshape(-1, 784).astype(np.int64)
    yte = idx(os.path.join(a.data, "t10k-labels-idx1-ubyte.gz"))
    say(0, "model %s, %d test images" % (a.model, len(Xte)))

    def chip_readout(Yc, s):
        B = (128 << s)
        t = Yc + B
        b = np.minimum(np.maximum(t, 0) >> s, 255)
        half = np.where(s > 0, 1 << np.maximum(s - 1, 0), 0)
        return (b << s) - B + half

    def chunk_sums(A, Wq):
        n, K = A.shape
        C = K // 16
        return np.einsum("nck,ckj->ncj", A.reshape(n, C, 16), Wq.reshape(C, 16, Wq.shape[1]))

    Y1 = chip_readout(chunk_sums(Xte, Q["W1q"]), s1[None]).sum(1)
    hq = np.clip(np.round(np.maximum(Y1 * (Q["sw1"] / 255.0) + Q["b1"], 0) / Q["s_h"]), 0, 255).astype(np.int64)
    pred = (chip_readout(chunk_sums(hq, Q["W2q"]), s2[None]).sum(1) * (Q["sw2"] * Q["s_h"]) + Q["b2"]).argmax(1)
    say(1, "chip-path accuracy on all 10000 test images %.2f%%" % (100 * np.mean(pred == yte)))

    NIMG = a.images
    NJ = NIMG // 2
    IMGS = list(range(NIMG))
    A_l1, A_l2 = Xte[IMGS], hq[IMGS]
    rng = random.Random(1388)
    secret = bytes(rng.getrandbits(8) for _ in range(16))      # same draw as gen_chip_vec_v2.py -> same PUF key
    K = ag.encrypt(secret, g2.KDF_NONCE, b"", bytes(16))[:16]
    nrng = random.Random(20261208)
    vec = [0x4D4E4931, 398, NJ, NIMG, 0, 0, 0, 0] + g2.helper_for(secret)

    def postproc(Y, bias, sh):
        return min(max(0, Y + bias) >> sh, 255)

    loads = []
    for L in range(398):
        if L < 392:
            c, g = divmod(L, 8)
            chs = [4 * g + j for j in range(4)]
            W = [Q["W1q"][16 * c:16 * c + 16, ch].tolist() for ch in chs]
            sh = [int(s1[c, ch]) for ch in chs]
            bs = [128 << x for x in sh]
            acts = A_l1[:, 16 * c:16 * c + 16]
        else:
            c, g = divmod(L - 392, 3)
            W, sh, bs = [], [], []
            for ch in (4 * g + j for j in range(4)):
                if ch < 10:
                    W.append(Q["W2q"][16 * c:16 * c + 16, ch].tolist())
                    sh.append(int(s2[c, ch]))
                    bs.append(128 << int(s2[c, ch]))
                else:
                    W.append([0] * 16)
                    sh.append(0)
                    bs.append(0)
            acts = A_l2[:, 16 * c:16 * c + 16]
        rows = g2.planes(W)
        pt = b"".join(bytes([r >> 8, r & 0xFF]) for r in rows)
        nonce = bytes(nrng.getrandbits(8) for _ in range(16))
        ctt = ag.encrypt(K, nonce, g2.AD, pt)
        ct, tg = ctt[:64], ctt[64:]
        assert ag.decrypt(K, nonce, g2.AD, ct, tg) == (pt, True)
        loads.append((W, bs, sh, acts, g2.csr4(nonce) + g2.csr4(tg) + [(ct[2 * r] << 8) | ct[2 * r + 1] for r in range(32)]))
    say(2, "398 loads encrypted, every one decrypts back with a good tag")

    nbytes = 0
    for W, bs, sh, acts, words in loads:
        vec += words + [b & 0xFFFFFFFF for b in bs] + sh
        for n in range(NJ):
            A0, A1 = acts[2 * n], acts[2 * n + 1]
            exp = [postproc(int(np.dot(A, np.array(W[j], np.int64))), bs[j], sh[j]) for A in (A0, A1) for j in range(4)]
            vec += [int(x) for x in A0] + [int(x) for x in A1] + exp
            nbytes += 8
    assert len(vec) == 72 + 398 * (48 + 40 * NJ) <= SIZE
    say(3, "%d jobs, %d output bytes to check" % (398 * NJ, nbytes))

    os.makedirs(a.out, exist_ok=True)
    hexp = os.path.join(a.out, "mnist_vec.hex")
    with open(hexp, "w") as f:
        for v in vec + [0] * (SIZE - len(vec)):
            f.write("%08x\n" % (v & 0xFFFFFFFF))
    exp = os.path.join(a.out, "mnist_expect.txt")
    with open(exp, "w") as f:
        f.write("# MNIST test images 0-%d checked on the chip (chip path: 16-term jobs, host sums chunk bytes)\n" % (NIMG - 1))
        f.write("# image  label  predicted\n")
        for i in IMGS:
            f.write("%6d %6d %10d\n" % (i, int(yte[i]), int(pred[i])))
    wrong = [(i, int(yte[i]), int(pred[i])) for i in IMGS if pred[i] != yte[i]]
    say(4, "model on images 0-%d: %d correct, wrong (image, label, class): %s" % (NIMG - 1, NIMG - len(wrong), wrong))
    for p in (hexp, exp):
        print("        %s  md5 %s" % (p, hashlib.md5(open(p, "rb").read()).hexdigest()))


if __name__ == "__main__":
    main()
