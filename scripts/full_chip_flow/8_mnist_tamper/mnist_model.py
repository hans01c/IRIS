#!/usr/bin/env python3
"""mnist_model.py -- train and quantize the 784-32-10 MLP that runs on the chip.

Steps
  1. MNIST     : download the four MNIST files into --data (skipped if they are there)
  2. Train     : float MLP 784-32-10, ReLU, Adam, cosine learning rate, 30 epochs, lr 2e-3, seed 1388
  3. Quantize  : weights S8 per output channel, hidden activations U8 (scale from 20000 training images)
  4. Shifts    : one post-processing shift per 16-input chunk and channel (the chip writes SHIFT / BIAS per job),
                 the smallest shift that keeps every calibration chunk sum inside 8 bits
  5. Check     : test accuracy of the float model, the exact integer model and the chip path
                 (16-term sums -> 8-bit post-processed bytes -> host adds the bytes of all chunks)
  6. Save      : mlp784_32_10_q.npz (W1q, W2q, sw1, sw2, b1, b2, s_h, s1, s2)

Usage:  python3 mnist_model.py [--data mnist_data] [--out mlp784_32_10_q.npz]
Needs numpy only. Takes about 1-3 minutes on a laptop.
"""
import argparse, gzip, os, sys, time, urllib.request
import numpy as np

STEPS = ["MNIST", "Train", "Quantize", "Shifts", "Check", "Save"]
T0 = time.time()
FILES = ["train-images-idx3-ubyte.gz", "train-labels-idx1-ubyte.gz", "t10k-images-idx3-ubyte.gz", "t10k-labels-idx1-ubyte.gz"]
URL = "https://raw.githubusercontent.com/fgnt/mnist/master/"


def say(i, msg):
    el = time.time() - T0
    print("[%3d%%] step %d/%d %-9s %s  (%.0f s)" % (100 * (i + 1) // len(STEPS), i + 1, len(STEPS), STEPS[i], msg, el), flush=True)


def idx(p):
    d = gzip.open(p).read()
    nd = d[3]
    dims = [int.from_bytes(d[4 + 4 * i:8 + 4 * i], "big") for i in range(nd)]
    return np.frombuffer(d, np.uint8, offset=4 + 4 * nd).reshape(dims)


def load_mnist(folder):
    os.makedirs(folder, exist_ok=True)
    for n in FILES:
        p = os.path.join(folder, n)
        if not os.path.exists(p):
            urllib.request.urlretrieve(URL + n, p)
    Xtr = idx(os.path.join(folder, FILES[0])).reshape(-1, 784)
    ytr = idx(os.path.join(folder, FILES[1]))
    Xte = idx(os.path.join(folder, FILES[2])).reshape(-1, 784)
    yte = idx(os.path.join(folder, FILES[3]))
    return Xtr, ytr, Xte, yte


def train_mlp(Xtr, ytr, H, epochs=20, lr=1e-3, bs=128, seed=1388, wd=0.0):
    r = np.random.default_rng(seed)
    X = Xtr.astype(np.float32) / 255.0
    Y = ytr
    W1 = (r.standard_normal((784, H)) * np.sqrt(2 / 784)).astype(np.float32)
    b1 = np.zeros(H, np.float32)
    W2 = (r.standard_normal((H, 10)) * np.sqrt(2 / H)).astype(np.float32)
    b2 = np.zeros(10, np.float32)
    P = [W1, b1, W2, b2]
    m = [np.zeros_like(p) for p in P]
    v = [np.zeros_like(p) for p in P]
    t = 0
    n = len(X)
    for ep in range(epochs):
        order = r.permutation(n)
        lr_e = lr * (0.5 * (1 + np.cos(np.pi * ep / epochs)))
        for s in range(0, n, bs):
            j = order[s:s + bs]
            x = X[j]
            y = Y[j]
            z1 = x @ W1 + b1
            h = np.maximum(z1, 0)
            z2 = h @ W2 + b2
            z2 -= z2.max(1, keepdims=True)
            e = np.exp(z2)
            p = e / e.sum(1, keepdims=True)
            g2 = p
            g2[np.arange(len(y)), y] -= 1
            g2 /= len(y)
            gW2 = h.T @ g2
            gb2 = g2.sum(0)
            gh = g2 @ W2.T
            gh[z1 <= 0] = 0
            gW1 = x.T @ gh
            gb1 = gh.sum(0)
            G = [gW1 + wd * W1, gb1, gW2 + wd * W2, gb2]
            t += 1
            for i in range(4):
                m[i] = 0.9 * m[i] + 0.1 * G[i]
                v[i] = 0.999 * v[i] + 0.001 * G[i] ** 2
                P[i] -= lr_e * (m[i] / (1 - 0.9 ** t)) / (np.sqrt(v[i] / (1 - 0.999 ** t)) + 1e-8)
        print("        epoch %2d/%d  (%.0f s)" % (ep + 1, epochs, time.time() - T0), flush=True)
    return P


def acc_float(P, X, y):
    W1, b1, W2, b2 = P
    h = np.maximum(X.astype(np.float32) / 255 @ W1 + b1, 0)
    return float(((h @ W2 + b2).argmax(1) == y).mean())


def quantize(P, Xcal):
    W1, b1, W2, b2 = P
    sw1 = np.abs(W1).max(0) / 127.0
    W1q = np.clip(np.round(W1 / sw1), -128, 127).astype(np.int64)
    sw2 = np.abs(W2).max(0) / 127.0
    W2q = np.clip(np.round(W2 / sw2), -128, 127).astype(np.int64)
    h = np.maximum(Xcal.astype(np.float64) / 255 @ W1 + b1, 0)
    s_h = np.percentile(h[h > 0], 99.99) / 255.0
    return dict(W1q=W1q, sw1=sw1, b1=b1, W2q=W2q, sw2=sw2, b2=b2, s_h=s_h)


def chunk_sums(A, Wq):
    """A: n x K (int), Wq: K x J (int) -> n x C x J exact 16-term sums (one chip job each)"""
    n, K = A.shape
    C = K // 16
    J = Wq.shape[1]
    return np.einsum("nck,ckj->ncj", A.reshape(n, C, 16).astype(np.int64), Wq.reshape(C, 16, J))


def chip_readout(Yc, s):
    """chip post-processing with bias B = 128 << s and shift s, then the host's reconstruction of the sum"""
    B = (128 << s).astype(np.int64) if isinstance(s, np.ndarray) else (128 << s)
    t = Yc + B
    r = np.maximum(t, 0)
    b = np.minimum(r >> s, 255)
    clipped = (t < 0) | ((r >> s) > 255)
    half = np.where(s > 0, 1 << np.maximum(s - 1, 0), 0) if isinstance(s, np.ndarray) else ((1 << (s - 1)) if s > 0 else 0)
    return (b << s) - B + half, b, clipped


def pick_shift_cc(Yc_cal, pct=100.0):
    m = np.percentile(np.abs(Yc_cal), pct, axis=0)
    return np.clip(np.ceil(np.log2(np.maximum(m + 1, 1) / 128.0)).astype(np.int64), 0, 31)


def run_int(Q, X, mode, s1=None, s2=None):
    Y1c = chunk_sums(X, Q["W1q"])
    if mode == "exact":
        Y1 = Y1c.sum(1)
    else:
        Y1 = chip_readout(Y1c, s1)[0].sum(1)
    hq = np.clip(np.round(np.maximum(Y1 * (Q["sw1"] / 255.0) + Q["b1"], 0) / Q["s_h"]), 0, 255).astype(np.int64)
    Y2c = chunk_sums(hq, Q["W2q"])
    if mode == "exact":
        Y2 = Y2c.sum(1)
    else:
        Y2 = chip_readout(Y2c, s2)[0].sum(1)
    return (Y2 * (Q["sw2"] * Q["s_h"]) + Q["b2"]).argmax(1), hq


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="mnist_data", help="folder for the MNIST .gz files")
    ap.add_argument("--out", default="mlp784_32_10_q.npz")
    a = ap.parse_args()
    Xtr, ytr, Xte, yte = load_mnist(a.data)
    say(0, "train %s, test %s" % (Xtr.shape, Xte.shape))
    P = train_mlp(Xtr, ytr, 32, epochs=30, lr=2e-3)
    say(1, "float test accuracy %.2f%%" % (100 * acc_float(P, Xte, yte)))
    Q = quantize(P, Xtr[:20000])
    say(2, "s_h %.5f" % Q["s_h"])
    _, hq_tr = run_int(Q, Xtr[:20000], "exact")
    s1 = pick_shift_cc(chunk_sums(Xtr[:20000], Q["W1q"]))
    s2 = pick_shift_cc(chunk_sums(hq_tr, Q["W2q"]))
    say(3, "layer-1 shifts %d-%d, layer-2 shifts %d-%d" % (s1.min(), s1.max(), s2.min(), s2.max()))
    p_ex, _ = run_int(Q, Xte, "exact")
    p_ch, _ = run_int(Q, Xte, "chip", s1[None], s2[None])
    say(4, "test accuracy: float %.2f%% | exact integer %.2f%% | chip path %.2f%%"
        % (100 * acc_float(P, Xte, yte), 100 * np.mean(p_ex == yte), 100 * np.mean(p_ch == yte)))
    np.savez(a.out, W1q=Q["W1q"], W2q=Q["W2q"], sw1=Q["sw1"], sw2=Q["sw2"], b1=Q["b1"], b2=Q["b2"], s_h=Q["s_h"], s1=s1, s2=s2)
    say(5, os.path.abspath(a.out))


if __name__ == "__main__":
    main()
