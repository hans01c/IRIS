#!/usr/bin/env python3
"""
gen_chip_data.py -- test data for tb/full_chip_ams/ams/chip_host_driver.v (whole-chip test).

Writes the block between "BEGIN GENERATED DATA" and "END GENERATED DATA" in
chip_host_driver.v: a fixed PUF secret S, one weight image encrypted with the
chip key K = KDF(S) (Ana's Ascon-AEAD128 model), its nonce and tag, and the
inputs, biases and shifts of one job.

Why the key is known in advance: the chip's key is K = KDF(S) and does not
depend on the PUF bits. The PUF bits only decide the helper data
(offset = PUF reference XOR repeated S), and the driver computes those itself
from the rows it reads in the same run. So the same data work with the ideal
array model and with the transistor-level arrays.

Run from the repo root:  python3 tb/full_chip_ams/ams/gen_chip_data.py [--seed N]
"""
import argparse, os, random, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "puf_ascon"))
import ascon_golden as ag          # noqa: E402  (Ana's Ascon-AEAD128 model, checked against the KATs)
import puf_golden as pg            # noqa: E402  (KDF_NONCE and kdf())

AD = b"ECE1388 CIM W v1"            # puf_ascon_top AD_CONST, sw/cim_regs.vh


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", type=int, default=1388)
    args = ap.parse_args()
    rng = random.Random(args.seed)

    secret = bytes(rng.randrange(256) for _ in range(16))       # bit j = byte j//8, bit j%8
    key = pg.kdf(secret)
    wgt = [rng.randrange(256) for _ in range(64)]               # W_j[k] at 16j+k (S8)
    act = [rng.randrange(256) for _ in range(32)]               # A_g[k] at 16g+k (U8)
    bias = [rng.randrange(-20000, 20001) for _ in range(4)]
    shift = [rng.randrange(6, 11) for _ in range(4)]
    nonce = bytes(rng.randrange(256) for _ in range(16))

    # plaintext: weight row r = 8j+q holds bit q of the 16 weights of channel j;
    # row r = {P[2r], P[2r+1]} (big-endian word, sw/cim_regs.vh)
    pt = bytearray()
    for r in range(32):
        row = 0
        for k in range(16):
            row |= ((wgt[16 * (r // 8) + k] >> (r % 8)) & 1) << k
        pt += bytes([row >> 8, row & 0xFF])
    full = ag.encrypt(key, nonce, AD, bytes(pt))
    ct, tag = full[:64], full[64:]
    assert ag.decrypt(key, nonce, AD, ct, tag)[1]
    words = [(ct[2 * r] << 8) | ct[2 * r + 1] for r in range(32)]

    def pack(vals, width):
        v = 0
        for i, x in enumerate(vals):
            v |= (x & ((1 << width) - 1)) << (width * i)
        return v

    n = lambda bits, v: f"{bits}'h{v:0{bits // 4}x}"
    block = "\n".join([
        f"    localparam [127:0] SECRET = {n(128, int.from_bytes(secret, 'little'))};   // bit j = key bit j (KDF input S)",
        f"    localparam [127:0] NONCE  = {n(128, int.from_bytes(nonce, 'big'))};   // N0 = [127:120]",
        f"    localparam [127:0] TAG    = {n(128, int.from_bytes(tag, 'big'))};",
        f"    localparam [511:0] CT     = {n(512, pack(words, 16))};",
        f"    // LOAD_W word r = CT[16r+15:16r]",
        f"    localparam [511:0] WGT    = {n(512, pack(wgt, 8))};",
        f"    // W_j[k] (S8) = WGT[8(16j+k)+7 : 8(16j+k)]",
        f"    localparam [255:0] ACT    = {n(256, pack(act, 8))};",
        f"    // A_g[k] (U8) = ACT[8(16g+k)+7 : 8(16g+k)]",
        f"    localparam [127:0] BIAS   = {n(128, pack(bias, 32))};   // BIAS_j = [32j+31:32j]",
        f"    localparam [19:0]  SHIFT  = {n(20, pack(shift, 5))};   // SHIFT_j = [5j+4:5j]",
        f"    // seed {args.seed}; chip key K = KDF(S) = {key.hex()}",
    ])
    path = os.path.join(HERE, "chip_host_driver.v")
    src = open(path).read()
    new, cnt = re.subn(r"(// BEGIN GENERATED DATA[^\n]*\n).*?(\n\s*// END GENERATED DATA)",
                       lambda m: m.group(1) + block + m.group(2), src, flags=re.S)
    assert cnt == 1, "markers not found"
    open(path, "w").write(new)
    print(f"wrote test data into {path}\nkey K = {key.hex()}")


if __name__ == "__main__":
    main()
