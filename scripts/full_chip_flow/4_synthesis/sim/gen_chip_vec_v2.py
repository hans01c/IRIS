#!/usr/bin/env python3
"""
gen_chip_vec_v2.py -- vectors for tb_chip_v2.v (the whole digital chip in simulation).

The PUF in the simulation is periph_real.v's noise-free model: every
evaluation of weight-SRAM row r gives puf_pat(r) (same function as in the
Verilog). So enrollment is trivial: every cell is stable, the first 384 cells
(rows 0..23) carry the 3x repetition code of a random 128-bit secret S.
Then K = KDF(S) = first 16 bytes of Ascon-AEAD128(S, "PUF-KDF/ASCON v1", "",
16 zero bytes), the same as puf_ctrl + ascon_dec.

Weights: 4 channels x 16 signed 8-bit weights -> 32 bit-plane rows
(row 8j+q, bit k = bit q of W[j][k]) -> 64 plaintext bytes (row r = bytes
2r, 2r+1: row = {P[2r], P[2r+1]}) -> Ascon-AEAD128 with K, a fresh nonce and
the chip AD "ECE1388 CIM W v1" -> 64 bytes of ciphertext + 16-byte tag.
Byte order of the v2 host interface (sw/cim_regs.vh): big-endian byte
string. LOAD_W word r = {ct[2r], ct[2r+1]}; NONCE0..3 / TAG0..3: NONCE0[31:24]
= N0, ..., NONCE3[7:0] = N15.

KAT batch (official key and nonce of LWC_AEAD_KAT_128_128.txt): K = 00..0F,
N = 10..1F, AD = the chip AD, PT = 20 21 .. 5F (64 bytes, the KAT pattern);
CT and tag from ascon_golden.py, which matches all 1089 entries of the
official file. The testbench forces the core key to 00..0F for this batch.

Jobs: activations A[g][k] (U8), per-channel bias (S32) and shift (0..31);
expected byte of slot s = 4g + j: clip(max(0, Y + bias_j) >> shift_j, 255),
Y = sum_k A[g][k] * W[j][k].

File chip_vec.hex, one 32-bit hex word per line:
     0..  63  helper words M_0, W_0, ..., M_31, W_31
    64..  71  batch A: NONCE0..3, TAG0..3
    72.. 103  batch A: LOAD_W words 0..31
   104.. 111  batch B: NONCE0..3, TAG0..3
   112.. 143  batch B: LOAD_W words 0..31
   144.. 147  batch B with a wrong tag: TAG0..3 (one bit flipped)
   512.. 515  KAT batch: NONCE0..3
   516.. 519  KAT batch: TAG0..3
   520.. 551  KAT batch: LOAD_W words 0..31
   552.. 583  KAT batch: expected weight SRAM rows 0..31 (= plaintext words)
   584.. 587  KAT batch with a wrong tag (bit 0 of tag byte 15 flipped)
   588.. 619  KAT batch with one ciphertext bit flipped (bit 0 of byte 26)
   148.. 179  batch A plane rows 0..31 (to check the weight SRAM)
   180.. 211  batch B plane rows 0..31
   256 + 48n  job n (n = 0..3): 32 activation bytes, BIAS0..3, SHIFT0..3,
              8 expected output bytes
Run: python3 gen_chip_vec.py   (needs ascon_golden.py in the same folder)
"""
import random
import sys
import ascon_golden as ag

AD = b"ECE1388 CIM W v1"
KDF_NONCE = b"PUF-KDF/ASCON v1"
ROWS, WIDTH, KEY_BITS, REP = 32, 16, 128, 3


def puf_pat(r):                     # same as periph_stub.v / periph_real.v
    t = ((40503 * (r + 1)) ^ (0x3F0F >> (r & 15))) & 0xFFFFFFFF
    lo = t & 0xFFFF
    sw = ((t & 0xFF) << 8) | ((t >> 8) & 0xFF)
    return lo ^ sw


def helper_for(secret):
    code = []
    for jb in range(KEY_BITS):
        code += [(secret[jb // 8] >> (jb % 8)) & 1] * REP
    words, k = [], 0
    for r in range(ROWS):
        m = w = 0
        ref = puf_pat(r)
        for i in range(WIDTH):
            if k < KEY_BITS * REP:
                m |= 1 << i
                w |= (((ref >> i) & 1) ^ code[k]) << i
                k += 1
        words += [m, w]
    return words


def planes(W):
    rows = []
    for jj in range(4):
        for q in range(8):
            v = 0
            for k in range(16):
                v |= (((W[jj][k] & 0xFF) >> q) & 1) << k
            rows.append(v)
    return rows


def csr4(b16):                       # 16 bytes -> NONCE0..3 (NONCE0 = bits 127:96)
    v = int.from_bytes(b16, "big")
    return [(v >> 96) & 0xFFFFFFFF, (v >> 64) & 0xFFFFFFFF, (v >> 32) & 0xFFFFFFFF, v & 0xFFFFFFFF]


def batch(K, W, rng):
    rows = planes(W)
    pt = b"".join(bytes([r >> 8, r & 0xFF]) for r in rows)
    nonce = bytes(rng.getrandbits(8) for _ in range(16))
    ctt = ag.encrypt(K, nonce, AD, pt)
    ct, tag = ctt[:64], ctt[64:]
    pt2, ok = ag.decrypt(K, nonce, AD, ct, tag)
    assert ok and pt2 == pt
    words = [(ct[2 * r] << 8) | ct[2 * r + 1] for r in range(32)]
    return csr4(nonce), csr4(tag), words, rows, tag


def job(W, rng, extreme=False):
    if extreme:
        A = [[255] * 16, [255] * 16]
    else:
        A = [[rng.randrange(256) for _ in range(16)] for _ in range(2)]
    bias = [rng.randrange(-2000, 30000) for _ in range(4)]
    shift = []
    for jj in range(4):                  # pick the shift so the bytes are not all 0 / 255
        ys = [max(0, sum(A[g][k] * W[jj][k] for k in range(16)) + bias[jj]) for g in range(2)]
        shift.append(max(0, max(ys).bit_length() - 8) if not extreme else 9)
    out = []
    for g in range(2):
        for jj in range(4):
            y = sum(A[g][k] * W[jj][k] for k in range(16))
            v = max(0, y + bias[jj]) >> shift[jj]
            out.append(min(v, 255))
    acts = A[0] + A[1]
    return acts + [b & 0xFFFFFFFF for b in bias] + shift + out


def main():
    rng = random.Random(1388)
    secret = bytes(rng.getrandbits(8) for _ in range(16))
    K = ag.encrypt(secret, KDF_NONCE, b"", bytes(16))[:16]
    helper = helper_for(secret)

    WA = [[rng.randrange(-128, 128) for _ in range(16)] for _ in range(4)]
    WB = [[-128] * 16, [127] * 16,
          [rng.randrange(-128, 128) for _ in range(16)],
          [rng.randrange(-128, 128) for _ in range(16)]]
    nA, tA, wA, rowsA, _ = batch(K, WA, rng)
    nB, tB, wB, rowsB, tagB = batch(K, WB, rng)
    bad = bytearray(tagB)
    bad[5] ^= 0x10
    tBad = csr4(bytes(bad))

    vec = [0] * 1024
    vec[0:64] = helper
    vec[64:68], vec[68:72], vec[72:104] = nA, tA, wA
    vec[104:108], vec[108:112], vec[112:144] = nB, tB, wB
    vec[144:148] = tBad
    vec[148:180], vec[180:212] = rowsA, rowsB
    jobs = [job(WA, rng), job(WA, rng), job(WB, rng, extreme=True), job(WB, rng)]
    for n, jv in enumerate(jobs):
        vec[256 + 48 * n: 256 + 48 * n + 48] = jv
    # KAT batch
    kk = bytes(range(0x00, 0x10))
    kn = bytes(range(0x10, 0x20))
    kp = bytes(range(0x20, 0x60))
    kc = ag.encrypt(kk, kn, AD, kp)
    kct, ktag = kc[:64], kc[64:]
    p2, ok = ag.decrypt(kk, kn, AD, kct, ktag)
    assert ok and p2 == kp
    vec[512:516], vec[516:520] = csr4(kn), csr4(ktag)
    vec[520:552] = [(kct[2 * r] << 8) | kct[2 * r + 1] for r in range(32)]
    vec[552:584] = [(kp[2 * r] << 8) | kp[2 * r + 1] for r in range(32)]
    bt = bytearray(ktag); bt[15] ^= 0x01
    vec[584:588] = csr4(bytes(bt))
    bc = bytearray(kct); bc[26] ^= 0x01
    vec[588:620] = [(bc[2 * r] << 8) | bc[2 * r + 1] for r in range(32)]
    with open("kat_vector.txt", "w") as f:
        f.write("Key   = " + kk.hex().upper() + "\n")
        f.write("Nonce = " + kn.hex().upper() + "\n")
        f.write("AD    = " + AD.hex().upper() + "  (\"" + AD.decode() + "\")\n")
        f.write("PT    = " + kp.hex().upper() + "\n")
        f.write("CT    = " + kct.hex().upper() + "\n")
        f.write("Tag   = " + ktag.hex().upper() + "\n")
        f.write("NONCE0..3 = " + " ".join(f"{v:08X}" for v in vec[512:516]) + "\n")
        f.write("TAG0..3   = " + " ".join(f"{v:08X}" for v in vec[516:520]) + "\n")
        f.write("LOAD_W DATA[15:0], words 0..31 = " + " ".join(f"{v:04X}" for v in vec[520:552]) + "\n")
        f.write("weight rows 0..31 after the tag check = " + " ".join(f"{v:04X}" for v in vec[552:584]) + "\n")
    with open("chip_vec_v2.hex", "w") as f:
        for v in vec:
            f.write(f"{v & 0xFFFFFFFF:08x}\n")
    print("secret S =", secret.hex())
    print("key K    =", K.hex())
    for n, jv in enumerate(jobs):
        print(f"job {n} expected outputs", jv[40:48])
    print("wrote chip_vec_v2.hex (1024 words) and kat_vector.txt")


if __name__ == "__main__":
    sys.exit(main())
