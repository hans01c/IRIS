#!/usr/bin/env python3
"""
ascon_golden.py -- reference model and test-vector generator for the ASCON block.

Algorithm: Ascon-AEAD128, NIST SP 800-232 (August 2025).
  key 128 bits, nonce 128 bits, tag 128 bits, rate 128 bits,
  p12 for initialization and finalization, p8 for every data block,
  little-endian byte order (byte 0 is the least significant byte of a word).
This is NOT the older Ascon-128 (v1.2) used in the paper: the IV, the rate,
the byte order and the domain-separation bit are all different, so v1.2 test
vectors do not apply.

The model is written from the standard, independently of the RTL.

Run in this folder (vsim also runs here, so $readmemh finds the file):
    python3 ascon_golden.py                      # self-check + write vectors
    python3 ascon_golden.py --kat FILE           # also check an official KAT file
    python3 ascon_golden.py --explain 34         # print every step of KAT case 34
    python3 ascon_golden.py --random 500         # number of random chip-format cases

Output (in --outdir, default "."):
    ascon_vectors.hex   128-bit words for the testbench ($readmemh)
    ascon_cases.txt     one line per case: id, name, lengths, expected tag result

ascon_vectors.hex layout (every line is one 128-bit word, 32 hex digits):
    word 0                 number of cases
    then, for each case:
      header   [15:0]  ad_len (bytes)     [31:16] ct_len (bytes)
               [32]    expect_ok          [127:96] case id
      key      byte k = bits [8k+7:8k]
      nonce    same byte order
      tag_in   tag sent by the host (wrong on purpose in the negative cases)
      AD blocks   ad_len // 16 + 1 words, the last one holds ad_len % 16 bytes
      CT blocks   ct_len // 16 + 1 words, the last one holds ct_len % 16 bytes
      PT blocks   expected plaintext, same count as CT, unused bytes = 0
"""
import argparse
import os
import random

MASK64 = (1 << 64) - 1
IV = 0x00001000808C0001          # Ascon-AEAD128 IV (SP 800-232)
DSEP = 1 << 63                   # domain separation bit, top bit of x4
RATE = 16                        # bytes per block


# ---------------------------------------------------------------------------
# Permutation
# ---------------------------------------------------------------------------
def ror(x, n):
    return ((x >> n) | (x << (64 - n))) & MASK64


def round_const(r):
    """Round index r = 0..11 of p12; p8 uses r = 4..11.  c = {0xF - r, r}."""
    return ((0xF - r) << 4) | r


def ascon_round(s, r):
    """One round on s = [x0, x1, x2, x3, x4] (list of 64-bit ints). Returns a new list."""
    x0, x1, x2, x3, x4 = s
    # 1. constant addition
    x2 ^= round_const(r)
    # 2. substitution layer: the 5-bit S-box on all 64 columns at once (bitsliced)
    x0 ^= x4
    x4 ^= x3
    x2 ^= x1
    t0 = (~x0 & MASK64) & x1
    t1 = (~x1 & MASK64) & x2
    t2 = (~x2 & MASK64) & x3
    t3 = (~x3 & MASK64) & x4
    t4 = (~x4 & MASK64) & x0
    x0 ^= t1
    x1 ^= t2
    x2 ^= t3
    x3 ^= t4
    x4 ^= t0
    x1 ^= x0
    x0 ^= x4
    x3 ^= x2
    x2 = ~x2 & MASK64
    # 3. linear diffusion layer
    x0 ^= ror(x0, 19) ^ ror(x0, 28)
    x1 ^= ror(x1, 61) ^ ror(x1, 39)
    x2 ^= ror(x2, 1) ^ ror(x2, 6)
    x3 ^= ror(x3, 10) ^ ror(x3, 17)
    x4 ^= ror(x4, 7) ^ ror(x4, 41)
    return [x0, x1, x2, x3, x4]


def permute(s, rounds):
    for r in range(12 - rounds, 12):
        s = ascon_round(s, r)
    return s


# ---------------------------------------------------------------------------
# Byte helpers (little-endian, as in SP 800-232)
# ---------------------------------------------------------------------------
def le64(b):
    return int.from_bytes(b, "little")


def to_bytes64(x, n=8):
    return (x & MASK64).to_bytes(8, "little")[:n]


def block_words(blk):
    """Up to 16 bytes -> (w0, w1), padded with zeros (no Ascon padding)."""
    blk = blk + bytes(RATE - len(blk))
    return le64(blk[:8]), le64(blk[8:])


def pad_words(n):
    """Ascon padding for a final block of n bytes: a 0x01 byte at position n."""
    v = 1 << (8 * n)
    return v & MASK64, v >> 64


def state_hex(s):
    return " ".join(f"{x:016x}" for x in s)


# ---------------------------------------------------------------------------
# AEAD
# ---------------------------------------------------------------------------
def _init(key, nonce, log):
    k0, k1 = le64(key[:8]), le64(key[8:])
    s = [IV, k0, k1, le64(nonce[:8]), le64(nonce[8:])]
    log("load  IV|K|N", s)
    s = permute(s, 12)
    log("after p12", s)
    s[3] ^= k0
    s[4] ^= k1
    log("xor K into x3,x4", s)
    return s, k0, k1


def _absorb_ad(s, ad, log):
    if ad:
        nfull = len(ad) // RATE
        for i in range(nfull):
            a0, a1 = block_words(ad[RATE * i:RATE * (i + 1)])
            s[0] ^= a0
            s[1] ^= a1
            s = permute(s, 8)
            log(f"AD block {i} (16 B) + p8", s)
        tail = ad[RATE * nfull:]
        a0, a1 = block_words(tail)
        p0, p1 = pad_words(len(tail))
        s[0] ^= a0 ^ p0
        s[1] ^= a1 ^ p1
        s = permute(s, 8)
        log(f"AD final block ({len(tail)} B + pad) + p8", s)
    s[4] ^= DSEP
    log("domain separation x4 ^= 1<<63", s)
    return s


def _finalize(s, k0, k1, log):
    s[2] ^= k0
    s[3] ^= k1
    log("xor K into x2,x3", s)
    s = permute(s, 12)
    log("after p12", s)
    t0 = s[3] ^ k0
    t1 = s[4] ^ k1
    return to_bytes64(t0) + to_bytes64(t1)


def encrypt(key, nonce, ad, pt, log=None):
    """Host side: returns ciphertext || tag."""
    log = log or (lambda *_: None)
    s, k0, k1 = _init(key, nonce, log)
    s = _absorb_ad(s, ad, log)
    ct = b""
    nfull = len(pt) // RATE
    for i in range(nfull):
        m0, m1 = block_words(pt[RATE * i:RATE * (i + 1)])
        s[0] ^= m0
        s[1] ^= m1
        ct += to_bytes64(s[0]) + to_bytes64(s[1])
        s = permute(s, 8)
    tail = pt[RATE * nfull:]
    m0, m1 = block_words(tail)
    p0, p1 = pad_words(len(tail))
    s[0] ^= m0 ^ p0
    s[1] ^= m1 ^ p1
    ct += (to_bytes64(s[0]) + to_bytes64(s[1]))[:len(tail)]
    return ct + _finalize(s, k0, k1, log)


def decrypt(key, nonce, ad, ct, tag, log=None):
    """Chip side: returns (plaintext, tag_ok). The plaintext is returned even when
    the tag is wrong, because the hardware streams it out before the tag is known."""
    log = log or (lambda *_: None)
    s, k0, k1 = _init(key, nonce, log)
    s = _absorb_ad(s, ad, log)
    pt = b""
    nfull = len(ct) // RATE
    for i in range(nfull):
        c0, c1 = block_words(ct[RATE * i:RATE * (i + 1)])
        pt += to_bytes64(s[0] ^ c0) + to_bytes64(s[1] ^ c1)
        s[0], s[1] = c0, c1
        s = permute(s, 8)
        log(f"CT block {i} (16 B): P = x0x1 ^ C, x0x1 = C, p8", s)
    tail = ct[RATE * nfull:]
    n = len(tail)
    c0, c1 = block_words(tail)
    pt += (to_bytes64(s[0] ^ c0) + to_bytes64(s[1] ^ c1))[:n]
    # keep the state bytes that were not replaced, replace bytes 0..n-1 with C
    keep = (1 << (8 * (RATE - n))) - 1
    keep <<= 8 * n
    sv = s[0] | (s[1] << 64)
    cv = c0 | (c1 << 64)
    sv = (sv & keep) | cv
    sv ^= 1 << (8 * n)
    s[0], s[1] = sv & MASK64, sv >> 64
    log(f"CT final block ({n} B): replace {n} B, pad at byte {n}", s)
    t = _finalize(s, k0, k1, log)
    log("tag computed " + t.hex() + ", tag received " + tag.hex(), None)
    return pt, t == tag


# ---------------------------------------------------------------------------
# Official KAT (LWC_AEAD_KAT_128_128.txt from the ascon-c reference code)
# ---------------------------------------------------------------------------
# Five entries of the official file, so the model checks itself even when the
# file is not on the machine. They cover every padding path: empty AD and PT,
# a 1-byte AD block, a full AD block (+ padding-only block), two full PT blocks
# (+ empty final block), and 17-byte AD and PT (full block + 1-byte block).
# In the file: Key = 00 01 .. 0F, Nonce = 10 11 .. 1F, PT = 20 21 22 ..,
# AD = 30 31 32 .., and CT = ciphertext || 16-byte tag.
# Format: (count, ad_len, pt_len, ct||tag hex).
KAT_SPOT = [
    (1, 0, 0, "4F9C278211BEC9316BF68F46EE8B2EC6"),
    (2, 1, 0, "CCCB674FE18A09A285D6AB11B35675C0"),
    (545, 16, 16, "6373EBB28BE97C9BAC090CF399C13EF13ABFC0D209E8F4844C90814D13F32C59"),
    (579, 17, 17, "BF77C71B3DE9F1C5B372EF273A08E89BE9D507D7B3C2AEE97911E791F7970D6635"),
    (1057, 0, 32, "E8C3DEEE246CC5EAE3E872313897A2BB6089AA3E15E80307970F2D1F006654C2"
                  "AAA5FA172CB9F07D07463CEFC7440BC1"),
]


def kat_inputs(ad_len, pt_len):
    key = bytes(range(0x00, 0x10))
    nonce = bytes(range(0x10, 0x20))
    pt = bytes((0x20 + i) & 0xFF for i in range(pt_len))
    ad = bytes((0x30 + i) & 0xFF for i in range(ad_len))
    return key, nonce, ad, pt


def kat_count(ad_len, pt_len):
    """Count number in the official file: PT length is the outer loop."""
    return pt_len * 33 + ad_len + 1


def parse_kat(path):
    cases, cur = [], {}
    for line in open(path):
        line = line.strip()
        if not line:
            if cur:
                cases.append(cur)
                cur = {}
            continue
        k, _, v = line.partition("=")
        cur[k.strip()] = v.strip()
    if cur:
        cases.append(cur)
    return cases


def check_kat_file(path):
    bad = 0
    cases = parse_kat(path)
    for c in cases:
        key = bytes.fromhex(c["Key"])
        nonce = bytes.fromhex(c["Nonce"])
        pt = bytes.fromhex(c["PT"])
        ad = bytes.fromhex(c["AD"])
        exp = bytes.fromhex(c["CT"])
        got = encrypt(key, nonce, ad, pt)
        dpt, ok = decrypt(key, nonce, ad, exp[:-16], exp[-16:])
        if got != exp or dpt != pt or not ok:
            bad += 1
            if bad <= 5:
                print(f"KAT MISMATCH count {c['Count']}: expected {exp.hex()} got {got.hex()}")
    print(f"KAT file {os.path.basename(path)}: {len(cases)} cases, {bad} mismatches")
    return bad == 0 and len(cases) > 0


def rbytes(rng, n):
    return bytes(rng.randrange(256) for _ in range(n))


def self_check():
    ok = True
    for count, adl, ptl, exp in KAT_SPOT:
        assert kat_count(adl, ptl) == count
        key, nonce, ad, pt = kat_inputs(adl, ptl)
        got = encrypt(key, nonce, ad, pt).hex().upper()
        if got != exp:
            print(f"SELF-CHECK FAIL: KAT count {count}: expected {exp}, got {got}")
            ok = False
    # round trip and tamper detection on random data
    rng = random.Random(1)
    for _ in range(300):
        key = rbytes(rng, 16)
        nonce = rbytes(rng, 16)
        ad = rbytes(rng, rng.randrange(0, 40))
        pt = rbytes(rng, rng.randrange(0, 70))
        ct = encrypt(key, nonce, ad, pt)
        dpt, good = decrypt(key, nonce, ad, ct[:-16], ct[-16:])
        bad_ct = bytearray(ct)
        bad_ct[rng.randrange(len(bad_ct))] ^= 1 << rng.randrange(8)
        _, bad_ok = decrypt(key, nonce, ad, bytes(bad_ct[:-16]), bytes(bad_ct[-16:]))
        if dpt != pt or not good or bad_ok:
            print("SELF-CHECK FAIL: round trip / tamper")
            ok = False
            break
    print("self-check:", "PASS" if ok else "FAIL")
    return ok


# ---------------------------------------------------------------------------
# Test cases for the RTL
# ---------------------------------------------------------------------------
def build_cases(n_random, seed):
    cases = []

    def add(name, key, nonce, ad, pt, tamper=None):
        full = encrypt(key, nonce, ad, pt)
        ct, tag = full[:-16], full[-16:]
        if tamper == "ct":
            ct = bytearray(ct)
            ct[len(ct) // 2] ^= 0x01
            ct = bytes(ct)
        elif tamper == "tag":
            tag = bytes([tag[0] ^ 0x80]) + tag[1:]
        elif tamper == "ad":
            ad = bytes([ad[0] ^ 0x01]) + ad[1:]
        elif tamper == "nonce":
            nonce = bytes([nonce[0] ^ 0x01]) + nonce[1:]
        elif tamper == "key":
            key = key[:15] + bytes([key[15] ^ 0x80])
        dpt, ok = decrypt(key, nonce, ad, ct, tag)
        cases.append(dict(name=name, key=key, nonce=nonce, ad=ad, ct=ct, tag=tag, pt=dpt, ok=ok))

    # 1. the full official KAT grid: AD 0..32 bytes x PT 0..32 bytes (1089 cases)
    for ptl in range(33):
        for adl in range(33):
            key, nonce, ad, pt = kat_inputs(adl, ptl)
            add(f"kat{kat_count(adl, ptl)}", key, nonce, ad, pt)

    # 2. chip format: 64-byte weight image (32 x 16-bit words), 16-byte AD header
    rng = random.Random(seed)
    for i in range(n_random):
        key = rbytes(rng, 16)
        nonce = rbytes(rng, 16)
        ad = rbytes(rng, 16)
        pt = rbytes(rng, 64)
        add(f"chip{i}", key, nonce, ad, pt)
    # corner data: all-zero and all-one keys / weights
    for kb, wb in ((0x00, 0x00), (0xFF, 0xFF), (0x00, 0xFF), (0xFF, 0x00)):
        add(f"chip_k{kb:02x}_w{wb:02x}", bytes([kb] * 16), bytes([kb ^ 0x5A] * 16),
            bytes(16), bytes([wb] * 64))

    # 3. negative cases: every one must give tag_ok = 0
    for i in range(20):
        key = rbytes(rng, 16)
        nonce = rbytes(rng, 16)
        ad = rbytes(rng, 16)
        pt = rbytes(rng, 64)
        for t in ("ct", "tag", "ad", "nonce", "key"):
            add(f"bad_{t}{i}", key, nonce, ad, pt, tamper=t)
    for c in cases:
        if c["name"].startswith("bad_") and c["ok"]:
            raise SystemExit("generator error: tampered case passed the tag check")
    return cases


def word_hex(v):
    return f"{v:032x}"


def blocks_of(data):
    """Split into len//16 full blocks + 1 final block (len % 16 bytes)."""
    out = []
    for i in range(len(data) // RATE + 1):
        blk = data[RATE * i:RATE * (i + 1)]
        out.append(int.from_bytes(blk + bytes(RATE - len(blk)), "little"))
    return out


def write_vectors(cases, outdir, depth):
    words = [len(cases)]
    used = 0
    for idx, c in enumerate(cases):
        hdr = len(c["ad"]) | (len(c["ct"]) << 16) | (int(c["ok"]) << 32) | (idx << 96)
        words.append(hdr)
        words.append(int.from_bytes(c["key"], "little"))
        words.append(int.from_bytes(c["nonce"], "little"))
        words.append(int.from_bytes(c["tag"], "little"))
        words += blocks_of(c["ad"])
        words += blocks_of(c["ct"])
        words += blocks_of(c["pt"])
    used = len(words)
    if len(words) > depth:
        raise SystemExit(f"{len(words)} words do not fit: raise --depth and VEC_DEPTH in the testbench")
    words += [0] * (depth - len(words))     # exact size, so $readmemh gives no warning
    with open(os.path.join(outdir, "ascon_vectors.hex"), "w") as f:
        for w in words:
            f.write(word_hex(w) + "\n")
    with open(os.path.join(outdir, "ascon_cases.txt"), "w") as f:
        f.write("# id name ad_len ct_len expect_tag_ok\n")
        for idx, c in enumerate(cases):
            f.write(f"{idx} {c['name']} {len(c['ad'])} {len(c['ct'])} {int(c['ok'])}\n")
    return used


def explain(case):
    print(f"case {case['name']}: AD {len(case['ad'])} B, CT {len(case['ct'])} B")
    print("            x0               x1               x2               x3               x4")

    def log(msg, s):
        if s is None:
            print("  " + msg)
        else:
            print(f"  {state_hex(s)}   <- {msg}")
    pt, ok = decrypt(case["key"], case["nonce"], case["ad"], case["ct"], case["tag"], log)
    print("  plaintext", pt.hex(), " tag_ok =", int(ok))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--outdir", default=".")
    ap.add_argument("--random", type=int, default=200)
    ap.add_argument("--seed", type=int, default=1388)
    ap.add_argument("--depth", type=int, default=16384, help="words in the file (= VEC_DEPTH)")
    ap.add_argument("--kat", help="official LWC_AEAD_KAT_128_128.txt to check against")
    ap.add_argument("--explain", type=int, help="print every step of case number N")
    args = ap.parse_args()

    ok = self_check()
    if args.kat:
        ok = check_kat_file(args.kat) and ok
    if not ok:
        raise SystemExit(1)
    cases = build_cases(args.random, args.seed)
    if args.explain is not None:
        explain(cases[args.explain])
        return
    n = write_vectors(cases, args.outdir, args.depth)
    print(f"wrote {len(cases)} cases ({n} words used of {args.depth}) to {args.outdir}/ascon_vectors.hex")


if __name__ == "__main__":
    main()
