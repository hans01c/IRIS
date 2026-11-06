#!/usr/bin/env python3
"""
ccu_golden.py -- golden (reference) model and test-vector generator for the CCU.

The model is written independently of the RTL: it starts from the DAMEM
definition (the 9T cell gives activation_bit & weight_line; the inverting
Group MUX turns it into ~(activation_bit & weight_line)) and checks the CCU formula
against a plain dot product sum(a * w).

Run inside sim/ (vsim also runs there, so $readmemh finds the files):
    python3 ccu_golden.py                 # 10000 random dots, seed 1388
    python3 ccu_golden.py --random 2000   # fewer random dots
    python3 ccu_golden.py --explain 6     # print the step table of dot 6

Outputs (in --outdir, default "."):
    ccu_planes.hex    8 lines per dot, 128-bit words, plane order q7, q6, ..., q0
                      byte k (row k) = bits [8k+7:8k]
    ccu_expected.hex  1 line per dot, 32-bit two's-complement expected ccu_acc
    ccu_cases.txt     human-readable list: index, name, activations, weights, expected
"""
import argparse
import random

N_ROWS = 16
CORR = N_ROWS * 255           # 4080


def nand_plane_word(acts, wts, q):
    """128-bit word the Group MUX delivers for weight plane q (DAMEM AND outputs, inverted by the MUX)."""
    word = 0
    for k, (a, w) in enumerate(zip(acts, wts)):
        wbit = ((w & 0xFF) >> q) & 1                    # bit q of the S8 weight (two's complement)
        byte = (~(a & (0xFF if wbit else 0x00))) & 0xFF # 8 cells of row k, after the inverting MUX
        word |= byte << (8 * k)
    return word


def ccu_model(acts, wts, trace=None):
    """CCU arithmetic exactly as specified: A=S at q7, A=2A-S after, result=A-4080."""
    A = 0
    for q in range(7, -1, -1):
        word = nand_plane_word(acts, wts, q)
        S = sum((word >> (8 * k)) & 0xFF for k in range(N_ROWS))
        assert 0 <= S <= CORR
        A = S if q == 7 else 2 * A - S
        assert -(2 ** 19) <= A < 2 ** 19, "A must fit 20-bit signed"
        if trace is not None:
            P = sum(a * (((w & 0xFF) >> q) & 1) for a, w in zip(acts, wts))
            trace.append((q, P, S, A, A - CORR))
    return A - CORR


def dot_ref(acts, wts):
    return sum(a * w for a, w in zip(acts, wts))


def directed_cases():
    """Fixed order -- testbench.v relies on these indices."""
    c = []
    c.append(("all_zero",        [0] * 16,   [0] * 16))        # 0 -> 0
    c.append(("min_a255_w-128",  [255] * 16, [-128] * 16))     # 1 -> -522240
    c.append(("max_a255_w127",   [255] * 16, [127] * 16))      # 2 -> 518160
    c.append(("a255_w-1",        [255] * 16, [-1] * 16))       # 3 -> -4080
    c.append(("a0_w-128",        [0] * 16,   [-128] * 16))     # 4 -> 0 (all bytes 255)
    c.append(("a255_w0",         [255] * 16, [0] * 16))        # 5 -> 0 (all bytes 255)
    c.append(("worked_example",  [3, 5] + [0] * 14, [3, -2] + [0] * 14))   # 6 -> -1
    for k in range(16):                                        # 7..22: one row active
        a = [0] * 16
        w = [0] * 16
        a[k] = (37 * k + 11) & 0xFF or 1
        w[k] = (k * 8 + 3) * (1 if k % 2 == 0 else -1)
        c.append((f"one_hot_row{k}", a, w))
    c.append(("alt_AA_55", [0xAA if k % 2 == 0 else 0x55 for k in range(16)],
                           [85 if k % 2 == 0 else -86 for k in range(16)]))   # 23
    c.append(("alt_55_AA", [0x55 if k % 2 == 0 else 0xAA for k in range(16)],
                           [-86 if k % 2 == 0 else 85 for k in range(16)]))   # 24
    return c


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--random", type=int, default=10000, help="number of random dots")
    ap.add_argument("--seed", type=int, default=1388)
    ap.add_argument("--outdir", default=".")
    ap.add_argument("--explain", type=int, default=None, help="print the step table of one dot and exit")
    args = ap.parse_args()

    rng = random.Random(args.seed)
    cases = directed_cases()
    for n in range(args.random):
        cases.append((f"random{n}",
                      [rng.randrange(256) for _ in range(16)],
                      [rng.randrange(-128, 128) for _ in range(16)]))

    if args.explain is not None:
        name, a, w = cases[args.explain]
        tr = []
        y = ccu_model(a, w, tr)
        print(f"dot {args.explain} ({name}): a={a} w={w}")
        print(" q |     P |    S |       A | A-4080")
        for q, P, S, A, Y in tr:
            print(f"q{q} | {P:5d} | {S:4d} | {A:7d} | {Y:7d}")
        print(f"result {y}, reference sum(a*w) {dot_ref(a, w)}")
        return

    bad = 0
    with open(f"{args.outdir}/ccu_planes.hex", "w") as fp, \
         open(f"{args.outdir}/ccu_expected.hex", "w") as fe, \
         open(f"{args.outdir}/ccu_cases.txt", "w") as fc:
        for idx, (name, a, w) in enumerate(cases):
            y = ccu_model(a, w)
            if y != dot_ref(a, w):
                bad += 1
            for q in range(7, -1, -1):
                fp.write(f"{nand_plane_word(a, w, q):032x}\n")
            fe.write(f"{y & 0xFFFFFFFF:08x}\n")
            fc.write(f"{idx} {name} expected={y} a={a} w={w}\n")
    print(f"wrote {len(cases)} dots ({len(cases) * 8} planes); model vs sum(a*w) mismatches: {bad}")
    if bad:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
