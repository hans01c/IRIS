# puf_ascon_top for the v4 controller (enrollment)

Date: 2026-11-18. Cadence library list: `reports/cadence_libs/README.md`.

## What changed and where

`puf_ascon_top` now supports the v4 enrollment mode. You can get it in two places:

- **Cadence:** `AL_1388_final_project/puf_ascon_top`, re-imported on 11/18 from the new DC netlist. It has 20 inputs and 16 outputs (before: 17 and 13), and no power pins.
- **RTL:** `rtl/puf_ascon_top.v`. It uses `puf_ascon`, `puf_ctrl`, `ascon_dec` and `ascon_round`, which are not in this repo yet.

`puf_ctrl` is not changed. The raw read is done inside `puf_ascon_top`, so the PUF side does not need a new port. `cim_if` is not changed either.

## Answers to the v4 README (section 4)

| Item | Answer |
|---|---|
| Wire `enroll_mode` / `puf_raw_*` into `puf_ascon_top` | Done. Same names and widths as the `digital_ctrl` ports. |
| Reset wins over TEST_SCAN | Yes, in `cim_if`, `ccu`, `puf_ascon_top`, and inside it in `puf_ascon`, `puf_ctrl` and `ascon_dec`. All of them use `if (!RST_N) ... else if (!TEST_SCAN)`, or `else if (run)` where `run` already includes `~TEST_SCAN`. |
| `dtop_sim_jw.v` with v4 | Used. I only replaced the raw-read tie-offs with 6 nets to `puf_ascon_top` (see the end of this file). |
| `cim_if` | No change needed (see below). |
| Integration top | Connect the 6 nets between `digital_ctrl` and `puf_ascon_top`. Nothing else is needed: TEST_SCAN already goes to `digital_ctrl`. |

## New ports

| Port | Dir | Width | Meaning |
|---|---|---|---|
| `enroll_mode` | in | 1 | From `digital_ctrl`. Stays the same until the next reset. |
| `puf_raw_req` | in | 1 | One clock: read row `puf_raw_row` once. Only taken when `puf_raw_ready` = 1. |
| `puf_raw_row` | in | 5 | Row 0 to 31. |
| `puf_raw_ready` | out | 1 | `enroll_mode` and not busy and not `ecc_fail` and not TEST_SCAN. |
| `puf_raw_valid` | out | 1 | One clock: `puf_raw_data` holds the row's 16 bits. |
| `puf_raw_data` | out | 16 | The last raw row. It stays until the next raw read. |

Port name map for the v4 controller (same as before): `asc_start` = `asc_restart`, `asc_ct_valid` = `ct_step`, `asc_ct_ready` = `asc_in_ready`, `helper_*` = `host_h_*` (`host_h_addr = {2'b00, helper_addr}`). `asc_ct_last` is not used.

## Behaviour

**Enrollment (`enroll_mode` = 1)**

- No key is made:
  - `puf_start` is ignored.
  - LOAD_H is refused here too (`host_h_ready` = 0, `host_h_error` = 1).
  - `puf_ctrl` stays idle and the key register stays 0.
  - `asc_ct_ready` stays 0, so ASCON never opens.
- The 07 PUF port is switched from `puf_ctrl` to the raw-read path.
- **One RD_PUF = one PUF_EVAL of one row, with no voting.** This matches `sec_stub.v` and the host steps in the v4 README. The host reads each row several times and does the masking off chip.
- From `puf_raw_req` to `puf_raw_valid` takes 16 clocks with 1-clock 08 phases, and longer with longer 08 phases.
- If 07 returns an error, `ecc_fail` goes to 1 and stays at 1, and `puf_raw_ready` stays 0. The controller then goes to FAULT, the same as at boot.

**Normal mode (`enroll_mode` = 0)**

- Everything works as before.
- `puf_raw_ready` = 0, and `puf_raw_req` is ignored.

If we later want a voted raw read (E reads per command), only the inside of `puf_ascon_top` changes. The ports stay the same.

**Cost:** 24 more flip-flops (RAW_BUSY, RAW_RSP, RAW_ROW 5 bits, RAW_VLD, RAW_DATA 16 bits) and a 2:1 mux on the 07 PUF port. With the yosys count the block goes from 898 to 922 flip-flops.

## Why cim_if needs no change

- While `key_valid` = 0, the 07 PUF port takes any number of PUF_EVAL requests, for any row, in any order.
- In enrollment `key_valid` stays 0, so every RD_PUF is served.
- `ci_idle` = `idle_free & key_valid` stays 0, so the controller never uses the CI port in enrollment.
- Only PUF_EVAL reaches 08, so 08's PF_LOCK is never set.

## Test and results

This is the whole-chip test from the v2 answer, using only the 3 serial pins. The top is `dtop_sim_jw.v` (v4), with `digital_ctrl` v4, `cim_if` v2, `ccu`, `puf_ascon_top`, and the 08 model (`periph_ctrl` 11/16 with per-row `ws_fbcut[31:0]`). S1 to S9 are the same as before. Two parts are new:

- **S10, enrollment.** TEST_SCAN is held high through the reset pulse and dropped 2 clocks later. The test checks:
  - STATUS shows ENROLL_MODE = 1, state 30, and no key.
  - LOAD_H, LOAD_W, START and RD_PUF for row 32 each return ERROR.
  - All 32 rows are read twice (RD_PUF, then poll STATUS bit 19, then RD_CSR 0x07). Every read must equal {row, that row's PUF value}.
  - After the 64 reads it is still state 30, there is no key and no PUF_ERROR, and the key register is still 0.
- **S11, normal boot after enrollment.**
  - A reset with TEST_SCAN = 0 boots normally and makes the key from the helper data.
  - RD_PUF now returns ERROR.
  - Raising TEST_SCAN after the reset does not open enrollment.

| Run (Icarus Verilog 12) | Result |
|---|---|
| RTL | PASS: 1500 frames, 1651 checks, 0 errors |
| RTL, slow 08 phases | PASS: 1582 frames, 1712 checks, 0 errors |
| Gate level (`puf_ascon_top` as a yosys netlist; S7 to S9 skipped because they force the key) | PASS: 1058 frames, 1195 checks, 0 errors |
| Same test on the full chip-core top, with the `b08_arrays` verilog view (final_project_lib) | PASS: 1500 frames, 1651 checks, 0 errors |

The test also catches broken versions of the block:

| Broken version | Caught? |
|---|---|
| One wrong raw data bit | yes |
| Raw read of the wrong row | yes |
| Raw row not sent to 07 | yes |
| No valid pulse | yes |
| `puf_start` not blocked | no, and it is harmless: LOAD_H is still refused, so `puf_ctrl` never gets the helper data and never makes a key |

## Change in `dtop_sim_jw.v` (v4)

The raw-read tie-offs on `u_dc` became nets, and the same 6 nets go to `u_sec`:

```verilog
    wire enroll_mode, puf_raw_req, puf_raw_ready, puf_raw_valid;
    wire [4:0] puf_raw_row; wire [15:0] puf_raw_data;

    // u_dc (digital_ctrl), replaces the tie-offs:
        .enroll_mode(enroll_mode), .puf_raw_req(puf_raw_req), .puf_raw_row(puf_raw_row),
        .puf_raw_ready(puf_raw_ready), .puf_raw_valid(puf_raw_valid), .puf_raw_data(puf_raw_data)

    // u_sec (puf_ascon_top), added after .tag_ok(tag_ok):
        .enroll_mode(enroll_mode), .puf_raw_req(puf_raw_req), .puf_raw_row(puf_raw_row),
        .puf_raw_ready(puf_raw_ready), .puf_raw_valid(puf_raw_valid), .puf_raw_data(puf_raw_data)
```
