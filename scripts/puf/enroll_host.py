#!/usr/bin/env python3
"""
enroll_host.py -- host-side PUF enrollment: raw RD_PUF reads -> mask, secret, helper data, key.

What the host does once per chip (at test, before any weight is written):
  1. Reset the chip with TEST_SCAN = 1 (enrollment mode: no key is made, RD_PUF is allowed).
  2. For each read of the stage G rule, set VDD_CIM (off-chip supply), then send RD_PUF for
     rows 0..31 and keep the 16-bit raw row of each (32 words per read, row 0 first):
        3 reads at 1.0 V, 1 read at 0.85 V, 1 read at 1.15 V   (27 C)
  3. Run this script on the 5 read files. A cell is stable only if every read agrees
     ("mask any disagreement"); R = majority value of the reads.
  4. Pick a random 128-bit secret S, codeword C = each S bit x3 (384 bits) over the first 384
     stable cells, offset W = R xor C. Helper data = (M_r, W_r) per row, 64 words (public),
     loaded at every boot with LOAD_H. Format: puf_sim/helper_data_format.md, the same as
     make_helper() in tb/puf_ascon/puf_golden.py (this script reuses it).
  5. Key K = KDF(S) (Ascon, nonce "PUF-KDF/ASCON v1"), the same as puf_ctrl + puf_ascon.
     The host keeps K (or S) secret and encrypts the weights with it.

Usage:
  python3 scripts/puf/enroll_host.py --read 1.0:r1.hex --read 1.0:r2.hex --read 1.0:r3.hex \\
         --read 0.85:lo.hex --read 1.15:hi.hex --out helper.hex --key-out key.txt
Read files: one hex word per line (16-bit row; a 32-bit RD_PUF CSR value also works, only
bits 15:0 are used). --secret-seed N makes S reproducible (Random(N), as gen_chip_real.py);
without it S comes from os.urandom. --model SEED makes the 5 reads from the puf_golden cell
model instead of files (bench emulation). --allow-any-rule skips the stage G read check.
"""
import argparse
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "tb", "puf_ascon"))
import puf_golden as pg                         # noqa: E402  make_helper, kdf, Chip, conditions

ROWS, WIDTH = pg.ROWS, pg.WIDTH
STAGE_G = {1.0: 3, 0.85: 1, 1.15: 1}            # VDD_CIM -> number of reads


def read_file(path):
    words = []
    for ln in open(path):
        ln = ln.split("//")[0].strip()
        if ln:
            words.append(int(ln, 16) & 0xFFFF)
    if len(words) != ROWS:
        raise SystemExit(f"{path}: {len(words)} rows, expected {ROWS}")
    return words


def mask_reads(reads):
    """reads: list of 32-word lists. Returns (ref, stable) per row: ref = majority, stable = all agree."""
    ref, stable = [], []
    n = len(reads)
    for r in range(ROWS):
        ones = [sum((rd[r] >> i) & 1 for rd in reads) for i in range(WIDTH)]
        ref.append(sum(1 << i for i in range(WIDTH) if 2 * ones[i] > n))
        stable.append(sum(1 << i for i in range(WIDTH) if ones[i] in (0, n)))
    return ref, stable


def model_reads(seed, rng):
    """Bench emulation: the 5 stage G reads of a puf_golden chip (single reads, no vote)."""
    chip = pg.Chip(seed)
    out = []
    for vdd, n in STAGE_G.items():
        t = chip.thresholds((vdd, 27, pg.CONDITIONS["nom"][2]))
        for _ in range(n):
            out.append((vdd, [pg.read_row(t, r, rng) for r in range(ROWS)]))
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[1])
    ap.add_argument("--read", action="append", default=[], metavar="VDD:FILE",
                    help="one RD_PUF sweep (32 rows) taken at VDD_CIM = VDD volts; repeat")
    ap.add_argument("--model", type=int, metavar="SEED", help="make the reads from the puf_golden model")
    ap.add_argument("--allow-any-rule", action="store_true", help="do not check the stage G read set")
    ap.add_argument("--secret-seed", type=int, help="reproducible secret (default: os.urandom)")
    ap.add_argument("--out", default="helper.hex", help="helper data, 64 x 16-bit hex words")
    ap.add_argument("--key-out", help="write S and K here (SECRET: keep off the chip and out of git)")
    args = ap.parse_args()

    if args.model is not None:
        reads = model_reads(args.model, random.Random(args.model + 99))
    else:
        reads = []
        for spec in args.read:
            vdd, path = spec.split(":", 1)
            reads.append((float(vdd), read_file(path)))
    if not reads:
        raise SystemExit("no reads: give --read VDD:FILE (x5) or --model SEED")
    count = {}
    for vdd, _ in reads:
        count[round(vdd, 3)] = count.get(round(vdd, 3), 0) + 1
    if not args.allow_any_rule and any(count.get(v, 0) < n for v, n in STAGE_G.items()):
        raise SystemExit(f"reads per VDD {count}; stage G needs {STAGE_G} (or --allow-any-rule)")

    ref, stable = mask_reads([w for _, w in reads])
    nstable = sum(bin(s).count("1") for s in stable)
    print(f"reads: {len(reads)} ({', '.join(f'{v} V x{n}' for v, n in sorted(count.items()))})")
    print(f"stable cells: {nstable} of {ROWS * WIDTH} ({100 * (1 - nstable / (ROWS * WIDTH)):.1f}% masked), "
          f"need {pg.NEED}")
    if nstable < pg.NEED:
        raise SystemExit("enrollment failed: not enough stable cells (chip rejected)")

    if args.secret_seed is not None:
        srng = random.Random(args.secret_seed)
        secret = bytes(srng.randrange(256) for _ in range(16))
    else:
        secret = os.urandom(16)
    helper, used = pg.make_helper(ref, stable, secret)
    key = pg.kdf(secret)

    # self-check: reconstruction from the majority response gives S back
    t_ref = [65535 if (r >> i) & 1 else 0 for r in ref for i in range(WIDTH)]
    s0, _ = pg.reconstruct(t_ref, helper, 1, random.Random(0))
    assert s0 == secret, "helper construction error"

    with open(args.out, "w") as f:
        f.writelines(f"{w:04x}\n" for w in helper)
    print(f"wrote {args.out}: {len(helper)} helper words, {used} cells used")
    if args.key_out:
        with open(args.key_out, "w") as f:
            f.write(f"S {secret.hex()}\nK {key.hex()}\n")
        print(f"wrote {args.key_out} (secret)")
    print("self-check: PASS")


if __name__ == "__main__":
    main()
