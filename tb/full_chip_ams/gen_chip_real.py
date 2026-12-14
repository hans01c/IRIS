#!/usr/bin/env python3
# Test data for tb/full_chip_ams/tb_chip_real.v: PUF rows of periph_real, helper data, key,
# ASCON-encrypted weights. Run from the repo root:  python3 tb/full_chip_ams/gen_chip_real.py .
# Writes tb/full_chip_ams/data/*.hex.
import os, random, sys
REPO = sys.argv[1] if len(sys.argv) > 1 else '.'
sys.path.insert(0, os.path.join(REPO, "tb/puf_ascon"))
import ascon_golden as ag
import puf_golden as pg

def puf_pat(r):                       # same as periph_real.v
    t = ((40503 * (r + 1)) ^ (0x3F0F >> (r & 15))) & 0xFFFFFFFF
    t16 = t & 0xFFFF
    return t16 ^ (((t & 0xFF) << 8) | ((t >> 8) & 0xFF))

rows = [puf_pat(r) for r in range(32)]
rng = random.Random(1388)
secret = bytes(rng.randrange(256) for _ in range(16))
helper, used = pg.make_helper(rows, [0xFFFF] * 32, secret)
assert used == 384
key = pg.kdf(secret)
bad = list(helper)                    # flip 2 offset bits of triple 10 -> wrong key bit
k = 0
for r in range(32):
    for i in range(16):
        if (helper[2*r] >> i) & 1:
            if k in (30, 31): bad[2*r+1] ^= 1 << i
            k += 1
AD = b"ECE1388 CIM W v1"

def batch(wgt, nonce):
    pt = bytearray()
    for r in range(32):
        row = 0
        for kk in range(16):
            row |= ((wgt[16*(r//8)+kk] >> (r % 8)) & 1) << kk
        pt += bytes([row >> 8, row & 0xFF])
    full = ag.encrypt(key, nonce, AD, bytes(pt))
    ct, tag = full[:64], full[64:]
    words = [(ct[2*i] << 8) | ct[2*i+1] for i in range(32)]
    return words, int.from_bytes(nonce, "big"), int.from_bytes(tag, "big")

wr = random.Random(77)
out = []
for b in range(3):                    # 3 weight images
    wgt = [wr.randrange(256) for _ in range(64)]
    nonce = bytes(wr.randrange(256) for _ in range(16))
    words, n, t = batch(wgt, nonce)
    out.append((wgt, words, n, t))

with open(os.path.join(REPO, "tb/full_chip_ams/data", "puf_rows.hex"), "w") as f: f.writelines(f"{x:04x}\n" for x in rows)
with open(os.path.join(REPO, "tb/full_chip_ams/data", "helper.hex"), "w") as f: f.writelines(f"{x:04x}\n" for x in helper)
with open(os.path.join(REPO, "tb/full_chip_ams/data", "helper_bad.hex"), "w") as f: f.writelines(f"{x:04x}\n" for x in bad)
with open(os.path.join(REPO, "tb/full_chip_ams/data", "wgt.hex"), "w") as f:
    for wgt, *_ in out: f.writelines(f"{x:02x}\n" for x in wgt)
with open(os.path.join(REPO, "tb/full_chip_ams/data", "ct.hex"), "w") as f:
    for _, words, *_ in out: f.writelines(f"{x:04x}\n" for x in words)
with open(os.path.join(REPO, "tb/full_chip_ams/data", "nt.hex"), "w") as f:
    for *_, n, t in out: f.write(f"{n:032x}\n{t:032x}\n")
print("key", key.hex())
