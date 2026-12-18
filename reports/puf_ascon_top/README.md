# PUF + ASCON (puf_ascon_top)

[← IRIS overview](../../README.md) · [All reports](../README.md)

Owner: Shenghao Jin (PUF and Ascon blocks). RTL and this page: Ana Liu.

This block makes the chip's 128-bit key from the weight SRAM (SRAM PUF) at power-up, and then decrypts the encrypted weights with Ascon-AEAD128 (NIST SP 800-232), with a tag check. The key never leaves the block. It is plain RTL and is synthesized with the other digital blocks (digital top).

Since 11/18 it also has the enrollment mode of the v4 controller: no key, only raw PUF reads.

## How it works

**Power-up key (normal mode).**

1. After reset, the controller pulses `puf_start`.
2. The host sends 64 helper words with LOAD_H: for each row r, a mask M_r (1 = stable cell) and an offset W_r. The helper data is public.
3. For each of the 32 rows, the block asks 07 for 7 PUF evaluations (PUF_EVAL, through 07 and 08) and counts the ones of every cell (temporal majority vote, TMV).
4. Vote v = (count ≥ 4). Then x = (v XOR W_r) AND M_r. Every 3 selected bits give one key bit by majority (3× repetition code). After the last row, 128 bits must have been made, or `ecc_fail` = 1.
5. KDF: the ASCON core runs once with these 128 bits as the key, a fixed KDF nonce and one zero block. Its first key-stream block is the key K. Then `key_valid` = 1, and `puf_start` is ignored until the next reset.

**Weight decryption.**

- LOAD_W address 0 (`asc_restart`) starts a batch with the nonce from 02 and one 16-byte AD block "ECE1388 CIM W v1".
- Every LOAD_W word (`ct_step`, `host_w_data`) is one 16-bit ciphertext word. 8 words make one block, and 4 blocks (64 bytes, 32 words) make one batch.
- Each plaintext block comes back as 8 words on `asc_w_valid` / `asc_w_data`. 07 writes them to the weight SRAM, and `asc_w_accept` moves to the next word.
- At the end, `asc_done` = 1 and `tag_ok` tells if the tag matched. The plaintext is written before the tag is known, so the controller zeroizes all 32 rows when `tag_ok` = 0.
- Timing: the tag is ready 22 clocks after the last ciphertext word, or 75 clocks after `asc_start` when there is no waiting.

**Byte order.** The host side is a big-endian byte string (the v2 controller rule, `sw/cim_regs.vh`): `asc_nonce[127:120]` = N0, and a 16-bit word is {earlier byte, later byte}. The core loads bytes little-endian as in SP 800-232. This top reverses the 16 bytes of the nonce and the tag and swaps the two bytes of every word. This is wiring only, with no gates.

**Enrollment (`enroll_mode` = 1, v4 controller).**

- The controller sets `enroll_mode` when TEST_SCAN is held high during reset. It stays the same until the next reset.
- No key is made: `puf_start` is ignored, LOAD_H is refused, `puf_ctrl` stays idle and the key register stays 0, so ASCON never opens.
- The 07 PUF port switches to the raw-read path. One `puf_raw_req` sends one PUF_EVAL of row `puf_raw_row` and returns the row's 16 bits once on `puf_raw_valid` / `puf_raw_data`.
- There is no voting. The host reads each row several times and does the masking off chip.
- A raw read takes 16 clocks with 1-clock 08 phases.
- If 07 returns an error, `ecc_fail` goes to 1 and `puf_raw_ready` stays 0, so the controller goes to FAULT.

**Reset and test.** RST_N is a synchronous, active-low reset, and it wins over TEST_SCAN. TEST_SCAN = 1 holds every register and forces every valid and ready output low.

## Ports

20 inputs and 16 outputs, with no power pins.

| Group | Port | Dir | Width | Meaning |
|---|---|---|---|---|
| Global | `CLK`, `RST_N`, `TEST_SCAN` | in | 1 | Clock, synchronous active-low reset, test mode |
| Controller: PUF | `puf_start` | in | 1 | Make the key (once after reset) |
| | `key_valid` | out | 1 | Key is ready |
| | `ecc_fail` | out | 1 | Key could not be made, or 07 returned an error |
| | `puf_kdf` | out | 1 | KDF started (KEY_RECON) |
| 07: PUF_EVAL | `puf_req_valid`, `puf_req_row[4:0]` | out | 1, 5 | Evaluate row r |
| | `puf_req_ready` | in | 1 | 07 takes the request |
| | `puf_rsp_valid`, `puf_rsp_error`, `puf_rsp_data[15:0]` | in | 1, 1, 16 | The 16 cells of the row |
| | `puf_rsp_ready` | out | 1 | Block takes the response |
| Serial: helper data | `host_h_valid`, `host_h_addr[7:0]`, `host_h_data[15:0]` | in | 1, 8, 16 | LOAD_H word 0..63 (`host_h_addr = {2'b00, helper_addr}`) |
| | `host_h_ready`, `host_h_error` | out | 1 | Taken / refused (wrong order, key already made, enrollment) |
| Controller: ASCON | `host_w_data[15:0]` | in | 16 | Ciphertext word (LOAD_W DATA[15:0]) |
| | `ct_step` | in | 1 | A LOAD_W word was accepted (v2 name `asc_ct_valid`) |
| | `asc_restart` | in | 1 | LOAD_W address 0, new batch (v2 name `asc_start`) |
| | `asc_in_ready` | out | 1 | A ciphertext word can be taken (v2 name `asc_ct_ready`) |
| | `asc_nonce[127:0]`, `asc_tag_in[127:0]` | in | 128 | Nonce and tag from 02 |
| | `asc_w_valid`, `asc_w_data[15:0]` | out | 1, 16 | Plaintext weight word to 07 |
| | `asc_w_accept` | in | 1 | 07 took the word |
| | `asc_done`, `tag_ok` | out | 1 | Batch done, tag matched (held until the next start) |
| Controller: enrollment | `enroll_mode` | in | 1 | Enrollment mode, fixed from reset to reset |
| | `puf_raw_req`, `puf_raw_row[4:0]` | in | 1, 5 | One clock: read row r once |
| | `puf_raw_ready` | out | 1 | A raw read can start |
| | `puf_raw_valid`, `puf_raw_data[15:0]` | out | 1, 16 | One clock: the row's 16 bits |

The v4 controller's `asc_ct_last` is not used, because the block counts the 32 words itself.

## Verification

**ASCON core.** The core matches all 1,089 official Ascon-AEAD128 test vectors (`LWC_AEAD_KAT_128_128.txt`). The core test `tb_puf_ascon` passes with 81,214 checks and 0 errors, and `tb_ascon_dec` with 1,459 cases and 329,333 checks.

**Whole digital chip, host side only (3 serial pins).** The top has the v4 `digital_ctrl`, 07 v2, the CCU, this block, and 08 (`periph_ctrl`) with array models. The test parts:

- S1: power-up with helper data → key.
- S2–S4: weights, then jobs; results checked.
- S5: wrong tag → AUTH_ERROR and ZEROIZE.
- S6: reset and again.
- S7–S9: the official KAT key and nonce through the serial pins (Key 00..0F, Nonce 10..1F, PT 20..5F, tag C7B98E84...CF2C); one wrong tag bit or one wrong ciphertext bit gives AUTH_ERROR and all 32 rows erased.
- S10: enrollment, all 32 rows read twice, no key.
- S11: normal boot after enrollment.

ASCON handshake monitors check every clock.

| Run | Result |
|---|---|
| RTL | PASS: 1500 frames, 1651 checks, 0 errors |
| RTL, slow 08 phases | PASS: 1582 frames, 1712 checks, 0 errors |
| Gate level, generic netlist (S7–S9 skipped: they force the key) | PASS: 1058 frames, 1195 checks, 0 errors |
| Chip-core top with the `b08_arrays` verilog view instead of the array models | PASS: 1500 frames, 1651 checks, 0 errors |
| Before enrollment (11/17, ug136, DC netlist): RTL / slow / post-synthesis | PASS: 1197 / 1278 / 755 frames, 0 errors |

The test catches broken versions of the enrollment path: a wrong raw data bit, a raw read of the wrong row, the raw row not sent to 07, and a missing valid pulse.

## Synthesis

Design Compiler, WC library, 5 ns, flattened like the other digital blocks.

| Run | Area | Setup slack | Hold slack | Violations |
|---|---|---|---|---|
| 11/18, with enrollment (this version) | 20,158.92 µm² | +0.11 ns | +0.01 ns | none |
| 11/15, before enrollment (898 flip-flops) | 19,867.32 µm² | +0.63 ns | +0.01 ns | none |

The enrollment path costs 291.6 µm² (+1.5%): 24 flip-flops (922 in the generic netlist) and a 2:1 mux on the 07 PUF port. Setup is still met at 5 ns.

The same netlist is in Virtuoso (Verilog-In) for the top schematic (re-imported 11/18, 20 inputs, 16 outputs).

## Files

| File | What |
|---|---|
| `rtl/puf_ascon_top.v` | This block's top: width conversion, byte order, sequencing, enrollment raw reads |
| `rtl/puf_ascon.v` | PUF control + ASCON core as one block (the key stays an internal net) |
| `rtl/puf_ctrl.v` | PUF key: TMV, mask, 3× repetition code, KDF through the ASCON core |
| `rtl/ascon_dec.v`, `rtl/ascon_round.v` | Ascon-AEAD128 decryption core, one round per clock |
| `tb/puf_ascon/tb_puf_ascon.v`, `puf_array_model.v`, `puf_golden.py` | Core test: noisy PUF model, enrollment, key, weight decryption |
| `tb/puf_ascon/tb_ascon_dec.v`, `ascon_golden.py` | ASCON core test against the official test vectors |

## How to run (core tests)

In `tb/puf_ascon`:

```
python3 puf_golden.py
vlib work_core
vlog -sv -work work_core ../../rtl/ascon_round.v ../../rtl/ascon_dec.v ../../rtl/puf_ctrl.v ../../rtl/puf_ascon.v puf_array_model.v tb_puf_ascon.v
vsim -c work_core.tb_puf_ascon -do "run -all; quit -f"

python3 ascon_golden.py
vlib work_asc
vlog -sv -work work_asc ../../rtl/ascon_round.v ../../rtl/ascon_dec.v tb_ascon_dec.v
vsim -c work_asc.tb_ascon_dec -do "run -all; quit -f"
```

The last lines should be `PASS: 23 power-ups with the right key, ... 0 errors` and `PASS: 1459 cases (103 with a bad tag), ... 0 errors`. To check the Python model against the official file, download `LWC_AEAD_KAT_128_128.txt` (ascon-c, `crypto_aead/asconaead128`) and run `python3 ascon_golden.py --kat LWC_AEAD_KAT_128_128.txt` (1089 cases, 0 mismatches).

## Integration notes (v4 controller)

- Connect `enroll_mode`, `puf_raw_req`, `puf_raw_row`, `puf_raw_ready`, `puf_raw_valid` and `puf_raw_data` between `digital_ctrl` and this block. Nothing else is needed, because TEST_SCAN already goes to `digital_ctrl`.
- 07 needs no change for enrollment (`reports/cim_if/README.md`).
- In a test top, the raw-read tie-offs on `digital_ctrl` become these 6 nets, and the same nets go to this block.
