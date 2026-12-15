#!/usr/bin/env python3
"""
puf_golden.py -- PUF model, enrollment, key reconstruction and test files for
puf_ctrl + ascon_dec (block puf_ascon).

Scheme (follows the PUF block page and the paper, Ashok et al. JSSC 2025):
  1. Evaluation: each weight-SRAM row (16 cells) is evaluated E times
     (feedback cut -> pre-discharge -> reconnect -> read); temporal majority
     voting (TMV) keeps the majority value of every cell.
  2. Enrollment (done once at test, by the host through RD_PUF raw reads in
     enrollment mode; here in simulation): the stage G rule, i.e. single raw
     reads of every row, 3 at VDD_CIM 1.0 V, 1 at 0.85 V and 1 at 1.15 V
     (27 C); a cell whose value ever disagrees is masked ("dark bit"). The
     first 384 stable cells (row 0 bit 0, row 0 bit 1, ...) are the reference
     response R. (--rule legacy keeps the old stand-in: N rounds of the E-vote
     at nominal and N more at hot.)
  3. Code offset with a 3x repetition code: pick a random 128-bit secret S,
     codeword C = each S bit repeated 3 times (384 bits), offset W = R xor C.
     Helper data = per row (mask word M_r, offset word W_r); public.
  4. Reconstruction on chip: E-vote each row, x = (vote xor W_r) & M_r, feed
     the selected bits in order, every 3 bits -> majority -> one bit of S.
  5. KDF with the ASCON core: K = first 16 bytes of Ascon-AEAD128 encryption
     of 16 zero bytes under key S, nonce KDF_NONCE, empty AD (= the plaintext
     that ascon_dec outputs when it decrypts a zero block). K decrypts weights.

PUF cell model: cell i has a fixed mismatch m_i ~ N(0,1) (set at manufacture)
and a supply/temperature sensitivity s_i ~ N(0, SIGMA_S) per volt, so its bias
at (V, T) is  x_i = m_i + s_i * ((V - 1.0) + KAPPA * (T - 27)),  plus Gaussian
noise of sigma at every evaluation: P(read 1) = Phi(x_i/sigma). The V/T term
is fitted to the post-PEX Spectre runs (1000-point MC, same seed, against
stage B PEX at 1.0 V/27 C): 0.85 V flips 30 cells and 1.15 V flips 33, never
the same cell, so a linear shift fits (SIGMA_S = 0.66 /V); every cell that
flips at 85 C also flips at 1.15 V, and every -20 C flip also flips at
0.85 V, so heating acts like raising VDD by KAPPA = 1.56 mV/C (19 flips at
1.0 V/85 C). This is why a few extra reads at 0.85/1.15 V find the
temperature-weak cells as well.
sigma sets the raw flip rate: about sigma/pi on average, concentrated in the
cells with small |m_i| (weak bits). The probability is stored as a 16-bit
threshold t_i (read 1 when a 16-bit random number < t_i), the same in the
Verilog model.

NOTE (2026-12-15): until 12/14 the enrollment here was a stand-in (15 TMV-7
rounds nominal + 15 hot) and the model had no V/T shift, so it could not judge
an enrollment rule. It now uses the stage G rule and the V/T model above. The
rule itself was verified with Spectre (reports/puf/results_stage_PEX.md); this
model only reproduces it for the RTL testbench.

Run in this folder:  python3 puf_golden.py     (writes the files below)
              python3 puf_golden.py --mc 2000  (also Monte Carlo failure rates)
"""
import argparse
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ascon_golden as ag                      # noqa: E402  (Ascon-AEAD128 model)

ROWS, WIDTH = 32, 16
CELLS = ROWS * WIDTH                            # 512
KEY_BITS, REP = 128, 3
NEED = KEY_BITS * REP                           # 384 reference bits
KDF_NONCE = b"PUF-KDF/ASCON v1"                 # 16 bytes, public constant

# V/T sensitivity (fitted to post-PEX Spectre, see the docstring)
SIGMA_S = 0.66                                  # spread of s_i, per volt of VDD_CIM
KAPPA = 1.56e-3                                 # volts of equivalent VDD per degree C

# conditions: (VDD_CIM in V, temperature in C, noise sigma relative to the mismatch spread)
CONDITIONS = {
    "nom":    (1.0, 27, 0.0314),   # about 1% raw flips (the team's cell simulation)
    "hot":    (1.0, 85, 0.10),     # about 3% raw flips, plus the 85 C bias shift
    "stress": (1.0, 27, 0.451),    # about 13.5% raw flips (paper, 14 nm measurement)
}
# enrollment reads of the stage G rule (single raw reads, no vote)
ENROLL_STAGE_G = [(1.0, 27, 0.0314)] * 3 + [(0.85, 27, 0.0314), (1.15, 27, 0.0314)]
# stage E corners, Monte Carlo only (--mc)
MC_CORNERS = {
    "0.9V/27C":  (0.9, 27, 0.0314), "1.1V/27C":  (1.1, 27, 0.0314),
    "0.9V/85C":  (0.9, 85, 0.10),   "1.0V/85C":  (1.0, 85, 0.10),
    "1.0V/-20C": (1.0, -20, 0.0314), "1.1V/-20C": (1.1, -20, 0.0314),
}


def phi(x):
    return 0.5 * (1.0 + math.erf(x / math.sqrt(2.0)))


class Chip:
    def __init__(self, seed):
        rng = random.Random(seed)
        self.m = [rng.gauss(0.0, 1.0) for _ in range(CELLS)]
        rs = random.Random(seed + 7)            # separate stream: m_i stays as before
        self.s = [rs.gauss(0.0, SIGMA_S) for _ in range(CELLS)]

    def thresholds(self, cond):
        vdd, temp, sigma = cond
        dv = (vdd - 1.0) + KAPPA * (temp - 27)
        t = []
        for m, s in zip(self.m, self.s):
            v = int(round(phi((m + s * dv) / sigma) * 65536))
            t.append(min(65535, max(0, v)))
        return t


def read_row(t, r, rng):
    v = 0
    for i in range(WIDTH):
        if rng.randrange(65536) < t[WIDTH * r + i]:
            v |= 1 << i
    return v


def vote_row(t, r, e, rng):
    cnt = [0] * WIDTH
    for _ in range(e):
        v = read_row(t, r, rng)
        for i in range(WIDTH):
            cnt[i] += (v >> i) & 1
    return sum(1 << i for i in range(WIDTH) if cnt[i] > e // 2)


def flip_stats(t):
    p = [min(x, 65536 - x) / 65536 for x in t]
    weak = sum(1 for q in p if q > 0.01)
    return sum(p) / len(p), weak


def enroll(ts, e, n, rng):
    """N rounds of the E-vote per row at every corner in ts; mask cells that ever disagree."""
    ref, stable = [0] * ROWS, [0] * ROWS
    for r in range(ROWS):
        rounds = [vote_row(t, r, e, rng) for t in ts for _ in range(n)]
        agree = 0xFFFF
        for v in rounds[1:]:
            agree &= ~(v ^ rounds[0]) & 0xFFFF
        ref[r], stable[r] = rounds[0], agree
    return ref, stable


def make_helper(ref, stable, secret, need=NEED):
    """Mask (first `need` stable cells) and offset words, 2 words per row."""
    code = []
    for j in range(KEY_BITS):
        b = (secret[j // 8] >> (j % 8)) & 1
        code += [b] * REP
    words, k = [], 0
    for r in range(ROWS):
        m = w = 0
        for i in range(WIDTH):
            if (stable[r] >> i) & 1 and k < need:
                m |= 1 << i
                if k < NEED:
                    w |= (((ref[r] >> i) & 1) ^ code[k]) << i
                k += 1
        words += [m, w]
    return words, k


def reconstruct(t, helper, e, rng):
    """What puf_ctrl does: returns (secret bytes or None, number of key bits)."""
    bits, acc, cnt = [], 0, 0
    for r in range(ROWS):
        m, w = helper[2 * r], helper[2 * r + 1]
        x = (vote_row(t, r, e, rng) ^ w) & m
        for i in range(WIDTH):
            if (m >> i) & 1 and len(bits) < KEY_BITS:
                acc += (x >> i) & 1
                cnt += 1
                if cnt == REP:
                    bits.append(1 if acc >= 2 else 0)
                    acc = cnt = 0
    if len(bits) < KEY_BITS:
        return None, len(bits)
    s = bytearray(16)
    for j, b in enumerate(bits):
        s[j // 8] |= b << (j % 8)
    return bytes(s), len(bits)


def kdf(secret):
    return ag.encrypt(secret, KDF_NONCE, b"", bytes(16))[:16]


def hex16(words):
    return "".join(f"{w:04x}\n" for w in words)


def le128(b):
    return int.from_bytes(b, "little")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--outdir", default=".")
    ap.add_argument("--e", type=int, default=7, help="TMV evaluations per row (= E in puf_ctrl)")
    ap.add_argument("--n", type=int, default=15, help="enrollment rounds (--rule legacy only)")
    ap.add_argument("--rule", choices=["stageg", "legacy"], default="stageg",
                    help="stageg: 3x1.0 V + 0.85 V + 1.15 V single reads; legacy: N TMV-E rounds nom + hot")
    ap.add_argument("--mc", type=int, default=0, help="Monte Carlo power-ups per condition")
    args = ap.parse_args()
    out = lambda name: os.path.join(args.outdir, name)

    chip_a, chip_b = Chip(1001), Chip(2002)
    t_a = {c: chip_a.thresholds(s) for c, s in CONDITIONS.items()}
    t_b = chip_b.thresholds(CONDITIONS["nom"])
    for c in CONDITIONS:
        fr, weak = flip_stats(t_a[c])
        v, tc, sg = CONDITIONS[c]
        print(f"chip A {c:6s}: {v:.2f} V {tc:3d} C sigma {sg:.4f}, mean raw flip {100 * fr:.2f}%, "
              f"cells flipping > 1%: {weak}")

    rng = random.Random(1388)
    if args.rule == "stageg":
        ref, stable = enroll([chip_a.thresholds(c) for c in ENROLL_STAGE_G], 1, 1, rng)
        how = "stage G: 3 x 1.0 V + 0.85 V + 1.15 V, single reads"
    else:
        ref, stable = enroll([t_a["nom"], t_a["hot"]], args.e, args.n, rng)
        how = f"legacy: nom + hot, E={args.e}, N={args.n} each"
    nstable = sum(bin(s).count("1") for s in stable)
    print(f"enrollment ({how}): {nstable} stable cells of {CELLS} "
          f"({100 * (1 - nstable / CELLS):.1f}% masked), need {NEED}")
    if nstable < NEED:
        raise SystemExit("enrollment failed: not enough stable cells")
    secret = bytes(rng.randrange(256) for _ in range(16))
    helper, used = make_helper(ref, stable, secret)
    key = kdf(secret)
    print(f"secret S = {secret.hex()}\nkey K    = {key.hex()}")

    # helper variants for negative tests
    bad = list(helper)                      # two offset bits of one triple flipped
    flipped, k = 0, 0
    for r in range(ROWS):
        for i in range(WIDTH):
            if (helper[2 * r] >> i) & 1:
                if k in (30, 31):           # bits 30 and 31 belong to triple 10
                    bad[2 * r + 1] ^= 1 << i
                    flipped += 1
                k += 1
    assert flipped == 2
    short, _ = make_helper(ref, stable, secret, need=300)   # only 100 key bits

    # one weight batch, encrypted with K (chip format: 16 B AD, 64 B weights)
    wr = random.Random(77)
    nonce = bytes(wr.randrange(256) for _ in range(16))
    ad = bytes(wr.randrange(256) for _ in range(16))
    pt = bytes(wr.randrange(256) for _ in range(64))
    full = ag.encrypt(key, nonce, ad, pt)
    ct, tag = full[:64], full[64:]
    assert ag.decrypt(key, nonce, ad, ct, tag)[1]

    # files for the testbench
    for c in CONDITIONS:
        open(out(f"puf_cells_A_{c}.hex"), "w").write(hex16(t_a[c]))
    open(out("puf_cells_B_nom.hex"), "w").write(hex16(t_b))
    open(out("puf_helper_A.hex"), "w").write(hex16(helper))
    open(out("puf_helper_A_bad.hex"), "w").write(hex16(bad))
    open(out("puf_helper_A_short.hex"), "w").write(hex16(short))
    words = [le128(key), le128(secret), le128(nonce), le128(ad)]
    words += [le128(ct[16 * i:16 * i + 16]) for i in range(4)]
    words += [le128(tag)]
    words += [le128(pt[16 * i:16 * i + 16]) for i in range(4)]
    with open(out("puf_expect.hex"), "w") as f:
        for w in words:
            f.write(f"{w:032x}\n")
    print("wrote puf_cells_A_{nom,hot,stress}.hex, puf_cells_B_nom.hex, puf_helper_A{,_bad,_short}.hex, puf_expect.hex")

    # self-check of the scheme: noise-free reconstruction must give S
    t_ideal = [65535 if (r >> i) & 1 else 0 for r in ref for i in range(WIDTH)]
    s0, _ = reconstruct(t_ideal, helper, args.e, rng)
    assert s0 == secret, "helper construction error"
    s_short, nbits = reconstruct(t_ideal, short, args.e, rng)
    assert s_short is None and nbits == 100
    print("self-check: PASS")

    if args.mc:
        for c in CONDITIONS:
            ok = 0
            for _ in range(args.mc):
                s, _ = reconstruct(t_a[c], helper, args.e, rng)
                ok += (s == secret)
            print(f"Monte Carlo {c:6s}: {ok}/{args.mc} power-ups give the right key ({100 * ok / args.mc:.1f}%)")
        for c, cond in MC_CORNERS.items():
            tc = chip_a.thresholds(cond)
            ok = sum(reconstruct(tc, helper, args.e, rng)[0] == secret for _ in range(args.mc))
            print(f"Monte Carlo {c:9s}: {ok}/{args.mc} power-ups give the right key ({100 * ok / args.mc:.1f}%)")
        okb = sum(reconstruct(t_b, helper, args.e, rng)[0] == secret for _ in range(50))
        print(f"Monte Carlo chip B with chip A's helper: {okb}/50 give chip A's key")


if __name__ == "__main__":
    main()
