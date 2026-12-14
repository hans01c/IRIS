#!/usr/bin/env python3
"""tamper_sweep.py -- what one flipped ciphertext bit would do if nothing checked the tag.

Steps
  1. Load    : model, MNIST test images and the 398 ciphertexts of mnist_vec.hex (the file the chip ran)
  2. Decrypt : every load decrypts to the model weights with a good tag
  3. Layer 2 : every single-bit flip of the 6 layer-2 loads (6 x 512): tag result and MNIST accuracy
               if the garbled weights were used anyway
  4. Layer 1 : 4096 random single-bit flips in the 392 layer-1 loads, same check
  5. Worst   : the worst bit, its class histogram, how many weights it changes; tamper_sweep.json

Ascon is malleable before the tag check: a flipped ciphertext bit flips the same plaintext bit and
garbles the blocks after it. The chip refuses the whole load when the tag fails (mnist_chip.py
--mode tamper checks that on the post-layout netlist with --tamper-load / --tamper-bit from here).

Usage:  python3 tamper_sweep.py [--model mlp784_32_10_q.npz] [--data mnist_data] [--vec mnist_vec.hex]
Needs numpy, plus ascon_golden.py and gen_chip_vec_v2.py from ../4_synthesis/sim. About 1-2 minutes.
"""
import argparse, gzip, json, os, random, sys, time
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "4_synthesis", "sim"))
import ascon_golden as ag          # noqa: E402
import gen_chip_vec_v2 as g2       # noqa: E402

STEPS = ["Load", "Decrypt", "Layer 2", "Layer 1", "Worst"]
T0 = time.time()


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
    ap.add_argument("--model", default="mlp784_32_10_q.npz")
    ap.add_argument("--data", default="mnist_data")
    ap.add_argument("--vec", default="mnist_vec.hex")
    ap.add_argument("--out", default="tamper_sweep.json")
    a = ap.parse_args()

    M = np.load(a.model)
    Q = {k: M[k] for k in M.files}
    s1, s2 = Q["s1"], Q["s2"]
    Xte = idx(os.path.join(a.data, "t10k-images-idx3-ubyte.gz")).reshape(-1, 784).astype(np.int64)
    yte = idx(os.path.join(a.data, "t10k-labels-idx1-ubyte.gz"))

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

    def layer2(Y1, W2q):
        hq = np.clip(np.round(np.maximum(Y1 * (Q["sw1"] / 255.0) + Q["b1"], 0) / Q["s_h"]), 0, 255).astype(np.int64)
        return (chip_readout(chunk_sums(hq, W2q), s2[None]).sum(1) * (Q["sw2"] * Q["s_h"]) + Q["b2"]).argmax(1)

    Yh1 = chip_readout(chunk_sums(Xte, Q["W1q"]), s1[None])
    Y1 = Yh1.sum(1)
    acc0 = float((layer2(Y1, Q["W2q"]) == yte).mean())

    vec = [int(l, 16) for l in open(a.vec)]
    NL, NJ = vec[1], vec[2]
    blk = 48 + 40 * NJ
    rng = random.Random(1388)
    secret = bytes(rng.getrandbits(8) for _ in range(16))
    K = ag.encrypt(secret, g2.KDF_NONCE, b"", bytes(16))[:16]

    def w2b(ws):
        return b"".join(int(w).to_bytes(4, "big") for w in ws)

    loads = []
    for L in range(NL):
        base = 72 + L * blk
        ct = b"".join(bytes([(w >> 8) & 0xFF, w & 0xFF]) for w in vec[base + 8:base + 40])
        loads.append((w2b(vec[base:base + 4]), w2b(vec[base + 4:base + 8]), ct))
    say(0, "chip-path accuracy with the untouched weights %.2f%%, %d loads" % (100 * acc0, NL))

    def unplanes(pt):
        rows = [(pt[2 * r] << 8) | pt[2 * r + 1] for r in range(32)]
        W = np.zeros((4, 16), np.int64)
        for jj in range(4):
            for k in range(16):
                v = 0
                for q in range(8):
                    v |= ((rows[8 * jj + q] >> k) & 1) << q
                W[jj, k] = v - 256 if v >= 128 else v
        return W

    def where(L):
        if L < 392:
            c, g = divmod(L, 8)
            return 1, c, [4 * g + j for j in range(4)]
        c, g = divmod(L - 392, 3)
        return 2, c, [4 * g + j for j in range(4)]

    ok_all = True
    for L in range(NL):
        pt, ok = ag.decrypt(K, loads[L][0], g2.AD, loads[L][2], loads[L][1])
        lay, c, chs = where(L)
        W = unplanes(pt)
        ref = Q["W1q"] if lay == 1 else Q["W2q"]
        for j, ch in enumerate(chs):
            if ch < ref.shape[1]:
                ok_all &= ok and np.array_equal(W[j], ref[16 * c:16 * c + 16, ch])
    say(1, "all %d loads decrypt to the model weights with a good tag: %s" % (NL, ok_all))

    def acc_with(L, Wn):
        lay, c, chs = where(L)
        if lay == 1:
            Yh_new = chip_readout(Xte[:, 16 * c:16 * c + 16] @ Wn.T, s1[c, chs][None])
            Y1n = Y1.copy()
            Y1n[:, chs] += Yh_new - Yh1[:, c, chs]
            p = layer2(Y1n, Q["W2q"])
        else:
            W2n = Q["W2q"].copy()
            for j, ch in enumerate(chs):
                if ch < 10:
                    W2n[16 * c:16 * c + 16, ch] = Wn[j]
            p = layer2(Y1, W2n)
        return float((p == yte).mean())

    def flip(L, bit):          # bit 0..511 of the 64-byte ciphertext, MSB of byte 0 first
        nonce, tag, ct = loads[L]
        b = bytearray(ct)
        b[bit // 8] ^= 0x80 >> (bit % 8)
        pt, ok = ag.decrypt(K, nonce, g2.AD, bytes(b), tag)
        return unplanes(pt), ok

    res2 = [(L, bit) + (lambda r: (acc_with(L, r[0]), r[1]))(flip(L, bit)) for L in range(392, 398) for bit in range(512)]
    a2 = np.array([r[2] for r in res2])
    say(2, "%d flips, any tag passes: %s, accuracy if used: min %.2f%% median %.2f%%"
        % (len(res2), any(r[3] for r in res2), 100 * a2.min(), 100 * np.median(a2)))

    rs = random.Random(20261209)
    res1 = []
    for _ in range(4096):
        L = rs.randrange(392)
        bit = rs.randrange(512)
        Wn, ok = flip(L, bit)
        res1.append((L, bit, acc_with(L, Wn), ok))
    a1 = np.array([r[2] for r in res1])
    say(3, "%d flips, any tag passes: %s, accuracy if used: min %.2f%% median %.2f%%"
        % (len(res1), any(r[3] for r in res1), 100 * a1.min(), 100 * np.median(a1)))

    wts = np.r_[np.full(len(a1), 392 / len(a1)), np.full(len(a2), 6 / len(a2))]
    allacc = np.r_[a1, a2]
    o = np.argsort(allacc)
    med_all = allacc[o][np.searchsorted(np.cumsum(wts[o]) / wts.sum(), 0.5)]
    w = res2[int(a2.argmin())]
    Wn, ok = flip(w[0], w[1])
    lay, c, chs = where(w[0])
    W2n = Q["W2q"].copy()
    for j, ch in enumerate(chs):
        if ch < 10:
            W2n[16 * c:16 * c + 16, ch] = Wn[j]
    p_bad = layer2(Y1, W2n)
    changed = int(sum((Wn[j] != Q["W2q"][16 * c:16 * c + 16, ch]).sum() for j, ch in enumerate(chs) if ch < 10))
    say(4, "worst bit: load %d (layer %d chunk %d channels %s) bit %d -> %.2f%%, %d of 64 weights changed"
        % (w[0], lay, c, chs, w[1], 100 * w[2], changed))
    print("        classes with the worst bit used:", np.bincount(p_bad, minlength=10).tolist())
    json.dump(dict(acc0=acc0, l2=dict(n=len(a2), min=a2.min(), median=float(np.median(a2)), mean=a2.mean()),
                   l1=dict(n=len(a1), min=a1.min(), median=float(np.median(a1)), mean=a1.mean()),
                   any_median=float(med_all), worst=dict(load=w[0], bit=w[1], acc=w[2]),
                   tag_passed=bool(any(r[3] for r in res1 + res2))),
              open(a.out, "w"), indent=1, default=float)
    print("        ->", os.path.abspath(a.out))


if __name__ == "__main__":
    main()
