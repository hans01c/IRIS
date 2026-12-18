# Blocks 01–06, 13, 14: RTL, verification and how to run it

[← IRIS overview](../../README.md) · [All reports](../README.md)

Owner: Jiawei Yang.

Status 2026-11-24 (v4, in `main` since PR #1). 11-23: whole digital chip tested with the real PUF + ASCON (`tb/full_chip/tb_chip_real.v`). 11-24: `rtl/digital_top.v` (the one synthesized block of the chip), its course-flow files (`scripts/digital_top/`, `constraints/digital_top.sdc`) and the whole-chip test for Virtuoso AMS (`tb/full_chip/ams/chip_host_driver.v`); how to run it: [full_chip_sim.md](full_chip_sim.md). v1 was 2026-11-14, v2 and v3 2026-11-17; see [Change history](#change-history) at the end. Since 11-22 the system test runs on the team files in `main` (Ana's `cim_if` v2 and `ccu`, Hans's 11-18 `periph_ctrl` through Ana's `tb/cim_if/periph_real.v`). Covers **01 Serial, 02 Config/Status, 03 Controller, 04 AGU, 05 Input buffer, 06 Formatter, 13 Post-processing, 14 Output buffer**. All are RTL-complete and verified in simulation (RTL and gate-level), alone and wired to the team's `cim_if` + `ccu` (07 + 11, Ana) and `periph_ctrl` (08, Hans). Not yet done: Design Compiler / Innovus runs on the UG machines (section 5 gives the steps), and the open team decisions in section 4.

Sources the design follows: the block pages in `docs/cim-chip-guide/blocks/*.js` (11/11 versions), `content/fsm.js`, Irene's original specs (`docs/architecture/blocks/0x-*.md`, commit f4a08a8), Ana's `rtl/cim_if.v` / `rtl/ccu.v` and Hans's `rtl/periph_ctrl.v` (now in `main`).

---

## 1. Files

| Path | What |
|---|---|
| `rtl/serial_if.v` | 01: 96-clock frame engine (RX, edge 49 decision, TX) |
| `rtl/serial_route.v` | 01: combinational routing of the one request to 02 / 03 / 05 / 14 / PUF |
| `rtl/csr.v` | 02: register map, sticky flags, counters, NONCE/TAG |
| `rtl/controller.v` | 03: 25 job states + 5 security states (`SECURE` parameter) |
| `rtl/agu.v` | 04: K, Q, SLOT, W_COUNT, CT_COUNT and every address |
| `rtl/input_buffer.v` | 05: 2 × 32-byte register banks |
| `rtl/formatter.v` | 06: 3-state row packer |
| `rtl/postproc.v` | 13: bias / ReLU / shift / clip + handshake |
| `rtl/output_buffer.v` | 14: 2 × 8-byte register banks, publish / consume |
| `rtl/digital_ctrl.v` | all eight wired together (no logic of its own) |
| `rtl/digital_ctrl_plain.v` | the same with `SECURE = 0` and PUF/ASCON ports tied off |
| `tb/<block>/tb_<block>.v` | one self-checking testbench per block (plus `tb/serial_route/` since v2) |
| `tb/common/host_bfm.vh` | the testbench "host": `host_frame()`, `host_abort()` |
| `tb/system/tb_system.v` | system test: tops `tb_system` (SECURE 0) and `tb_system_sec` (SECURE 1) |
| `tb/system/sec_stub.v` | **stand-ins** for PUF and ASCON (not cryptography; see section 4) |
| `tb/full_chip/tb_chip_real.v` | (11-23) whole digital chip with the **real** PUF + ASCON (`puf_ascon_top`), `cim_if`, `ccu`, `periph_ctrl` (through `periph_real`); enrollment nets connected |
| `rtl/digital_top.v` | (11-24) the whole synthesized part: `digital_ctrl` + `puf_ascon_top` + `cim_if` + `ccu` + `periph_ctrl`, 2-FF synchronizers on RST_N and TEST_SCAN, one scan flop; memory-side ports named like `mem_arrays`'s pins |
| `constraints/digital_top.sdc`, `scripts/digital_top/` | course flow for `digital_top` (install.sh, rtl_files.txt, pin_placement.tcl, floorplan.tcl) and `make_virtuoso_files.py` |
| `tb/full_chip/ams/chip_host_driver.v`, `tb/full_chip/ams/tb_chip_top.v`, `tb/full_chip/ams/gen_chip_data.py` | whole-chip test on the 7 pins: enrollment, PUF key, ASCON weights, one job; same driver in ModelSim and in Virtuoso AMS |
| `tb/full_chip/ams/` | text for the Virtuoso `verilog` views of `digital_top` (all RTL in one file, sub-modules prefixed `dt_`) and `chip_host_driver` |
| `tb/full_chip/gen_chip_real.py`, `tb/full_chip/data/*.hex` | its data: helper words from Ana's `puf_golden.py`, weights encrypted with Ana's `ascon_golden.py` (official Ascon-AEAD128 model) |
| `sw/cim_regs.vh` | register / command numbers for testbench hosts |
| `constraints/digital_ctrl.sdc` | 5 ns clock, 30 % I/O budget (same rules as `periph_ctrl.sdc`, `cim_if.sdc`) |
| `scripts/digital_ctrl/install.sh` | copies one block into a fresh course flow (Tutorial 4) |
| `scripts/digital_ctrl/sim_all.sh` | runs every test in one go (ModelSim or Icarus) |

---

## 2. How each block works, and why

### 01 Serial (`serial_if.v`, `serial_route.v`)
- **Frame:** 6 request bytes (OP, ADDR, DATA[31:0], MSB first), 1 turnaround byte, then a 5-byte reply (STATUS, RDATA). Always 96 rising edges, all on the chip CLK. The host drives and samples on falling edges, so the chip has no falling-edge flops.
- **Counters:** `BIT_COUNT` / `BYTE_COUNT` move through IDLE → RX → TURN → RESP → HOLD. On the 8th bit of a byte the field register takes `{RX_SHIFT, MOSI}`, so the bit arriving on that edge is not lost (the bug the guide warns about). `RX_SHIFT` is therefore 7 bits: an 8th flop would never be read, and lint flagged it.
- **Edge 49 is the only decision edge.** `req_valid` is high for exactly the one clock that ends at edge 49, and only for a known opcode (01–07) with CS_N low, outside reset and scan. On that same edge the 40-bit reply is chosen and copied into `TX_SHIFT`, so a counter that changes during the reply cannot tear it. Priority: unknown op → ERROR; `req_error` → ERROR; `!req_ready` → BUSY; otherwise OK. Only RD_CSR and READ_OUT return data; writes return 0.
- **TX:** at edge 57 the STATUS MSB is already on MISO, so it doesn't shift. It shifts on edges 58–96, then holds the last bit in HOLD until CS_N goes high. CS_N high on any edge returns to IDLE, so an abort before edge 49 has no effect.
- **Routing is a separate, purely combinational file.** The target is chosen from `req_op` only, never from `req_valid`, so no loop runs through a target's ready signal. LOAD_H checks that address bits 7:6 are 0 before cutting the address to 6 bits.
- **Scan:** `MISO = TEST_SCAN ? (scan_out & ~scan_lock) : TX_SHIFT[39]`, `scan_in = MOSI`. `scan_lock` is `key_valid` in the secure build, so nothing can be shifted out once the key exists (v2).
- **LOAD_H address check (v2):** an address above 63 gets ERROR and `helper_valid` stays 0, so a cut address never reaches the PUF.
- **Mode gate (v3, v4):** with `enroll_mode = 1` only RD_CSR, WR_CSR and RD_PUF reach a target (and `csr.v` refuses START). With `enroll_mode = 0` RD_PUF (07) is refused. RD_PUF rows above 31 are refused like LOAD_H addresses above 63.

### 02 Config/Status (`csr.v`)
- The register map is the guide's 23 entries plus PUF_RAW (0x07, v3), including NONCE0–3 (0x20–0x23) and TAG0–3 (0x24–0x27), with NONCE0/TAG0 holding bits 127:96. STATUS bit 16 is KEY_VALID, 17 AUTH_ERROR, 18 PUF_ERROR (v2), 19 PUF_RAW_VALID and 20 ENROLL_MODE (v3).
- **PUF_RAW (v3):** an accepted RD_PUF latches the row and clears the bits and PUF_RAW_VALID. `puf_raw_valid` from `puf_ctrl` fills the bits and sets PUF_RAW_VALID. Reads never clear it.
- **Errors:** an unlisted address, or a write to 01–07, gets ERROR and has no effect.
- **Ready:** reads are always ready. Writes need "not busy". A START write also needs `start_ready`, and a NONCE/TAG write also needs `nt_lock = 0` (no weight batch in progress). Anything refused is not queued.
- **CONTROL is a command, not storage:** writing 3 gives one START pulse and one clear. Sticky flags use `DONE_next = job_done | (DONE_Q & ~clear)`, so a hardware set wins over a clear on the same edge, and reads never clear.
- **Counters:** START clears all three (the clear wins over an increment). CYCLE +1 while `job_active`; MAC +16 per `dot_commit`; STALL +1 per `wait_tick`, but only inside a job. They hold afterwards, so reading them after DONE gives a consistent set.

### 03 Controller (`controller.v`)
- **Job states:** the 25 states and codes of `content/fsm.js`. A REQ state leaves only on the edge its request is accepted (`valid & ready`). A WAIT state never re-issues and leaves only on the accepted response. Any error response, accepted, goes to FAULT, with no index step, no commit and no publish.
- **MAC_WAIT:** `ci_rsp_ready = ci_rsp_error | ccu_prod_ready`, so a good COMPUTE response is accepted on the same edge as `mac_fire`. If the controller ever sees a good COMPUTE response without `mac_fire`, it also goes to FAULT. That can't happen with Ana's CCU, but it costs one gate and makes the arithmetic impossible to skip silently.
- **Write-back:** the low-word request is issued one clock after the last `mac_fire` (it comes from LO_WREQ, which follows MAC_WAIT), so it carries the updated sum. `dot_commit` fires only on a good high-word response.
- **Events to other blocks:** each is one clock, on the edge of its accepted handshake (`row_step`, `q_step`, `slot_step`, `w_load_step`, `ct_step`, …).
- **`wait_tick`** is 1 on job clocks spent waiting: a request not yet accepted, a response not yet there, POST/PUBLISH blocked. As a result, for every job `CYCLE_COUNT − STALL_COUNT = 395`, whatever the memory latency, and the testbench checks this on every job.
- **FAULT:** `invalidate_job` / `out_invalidate` stay high as long as the state is FAULT. That keeps the input buffer, AGU, formatter and post-processing cleared and parks `cim_if` in HALT. Only RST_N leaves FAULT; CLEAR_STATUS only clears the flag.
- **Host commands** are answered combinationally on serial edge 49:
  - LOAD_X goes straight into the input buffer.
  - READ_OUT is accepted only in IDLE with a published bank. It then also drives the AGU's `host_out_sel`, so the output-buffer address follows the host.
  - LOAD_W: see SECURE below.
- **`SECURE` parameter:**
  - **0 (plaintext bring-up):** LOAD_W writes the weight SRAM directly (CI takes DATA[15:0] on the serial acceptance edge) → HOST_W_WAIT. This is what Ana's `cim_if.v` supports today.
  - **1 (team decision 10/30, 11/11 proposal; this is the default):**
    - Power-up: PUF_EVAL (one `puf_start` pulse) → KEY_RECON (until `key_valid`, or `ecc_fail` → FAULT). No CI request is made during power-up.
    - LOAD_W is ciphertext for ASCON. It is accepted only when ASCON can take a word (`asc_ct_ready`), never touches memory, and pulses `ct_step`.
    - For each decrypted word (`asc_w_valid`), the controller sends one WS WRITE at `W_COUNT` → HOST_W_WAIT, and pulses `asc_w_accept` on the edge 07 takes it.
    - After row 31 comes AUTH (wait for `asc_done`). `tag_ok` → IDLE with weights usable. A mismatch → ZERO_REQ/ZERO_WAIT: `w_load_restart` resets `W_COUNT`, `zeroize = 1`, 32 WS WRITEs of 0, then FAULT with AUTH_ERROR.
    - START needs authenticated weights. A new LOAD_W batch cancels the old authentication immediately, and `nt_lock` freezes NONCE/TAG from the first word until AUTH.
    - New state codes: 25 PUF_EVAL, 26 KEY_RECON, 27 AUTH, 28 ZERO_REQ, 29 ZERO_WAIT, 30 ENROLL (v3). They are still 5 bits; `service_busy` is 1 in all of them.
    - **Enrollment (v3, strap since v4):** `ENROLL_Q` takes TEST_SCAN only while RST_N is low, so the mode is fixed between resets and the serial port can't change it. `service_busy` is 0 in ENROLL (v4). With `ENROLL_Q = 1`: PUF_EVAL → ENROLL, no `puf_start`, no memory request ever; `host_p_ready = puf_raw_ready`; an accepted RD_PUF is one `puf_raw_req` pulse; `ecc_fail` (a 07 error during a raw read) → FAULT. `enroll_mode` goes to `puf_ctrl`, `serial_route` and the CSR.
- **Two small outputs added for the AGU/serial** (not in the guide's port list):
  - `w_last`: tells HOST_W_WAIT whether that write was row 31 (go to AUTH).
  - `host_out_ready/error`: READ_OUT acceptance.

### 04 AGU (`agu.v`)
- **Registers:** K4, Q3, SLOT3, W_COUNT6, CT_COUNT6 (22 bits). Priority: reset > TEST_SCAN hold > invalidate > init > step.
- **Addresses:**
  - `ws_addr = w_wr_sel ? W_COUNT : {j, q}` (row 8j+q)
  - `dm_addr = {slot, half}`
  - `in_addr = {fmt_group, k}`
  - `out_addr = host_out_sel ? host_out_addr[2:0] : slot`
- **Order and range checks** use the full 8-bit host address before it is cut. Both counts are 6 bits, so 32 never reads as 0, and they saturate at 32.
- **Restart on the write edge:** when a batch restarts on the same edge as a write (SECURE 0: LOAD_W address 0), `ws_addr` is forced to row 0 on that edge, because the CI samples it before `W_COUNT` clears.
- **Restart with the first word:** a restart that is itself an accepted word leaves `CT_COUNT = 1`.
- **Extra flag `w_last` (W_COUNT == 31):** lets the controller know a write was the last row.

### 05 Input buffer (`input_buffer.v`)
- **Storage:** two 32 × 8 flop banks written through clock enables, one byte per accepted LOAD_X. The payload has no reset: it is never read before 32 writes. That is 520 bits in all, matching the guide.
- **Metadata:** follows the ownership table on the guide page exactly. A lock holds the bank; a release toggles the bank and resets the count; a fault resets everything to bank 0.
- **Read path:** 32:1 byte mux per bank, then a 2:1 bank mux. Output is 0 unless locked and read-enabled.

### 06 Formatter (`formatter.v`)
- **Sequence:** READ_A0 → READ_A1 → ROW_HOLD. A byte is captured only when the read is valid.
- **Holding the row:** the row `{A1, A0}` stays valid and unchanged until `row_accept`, through any CI backpressure. `job_init` / `invalidate_job` return it to READ_A0.
- **No loop:** `fmt_rd_en` doesn't depend on `fmt_rvalid`, so there is no combinational loop with 05.
- **Illegal state 11** holds and prints an `ERROR` in simulation.
- **Check:** the guide's example gives row 12 = 0xA235.

### 13 Post-processing (`postproc.v`)
- **Formula (confirmed by Irene, 2026-11-17):** `t = sx33(raw) + sx33(bias)`, `r = max(0, t)`, `s = r >> shift`, `u8 = min(s, 255)`. The add is 33 bits, so no input pair can overflow.
- **Handshake:** a request is accepted only with no response pending. On that edge the byte is written into the output bank (`out_we`), and from the next clock `post_rsp_valid` is held until taken. So a response always means "already stored", as the guide requires.
- **Errors:** a request without `raw_valid`, or to a slot the bank can't take (`out_wready = 0`), writes nothing and answers with `post_rsp_error`. The controller then goes to FAULT.
- **Check:** the team's example job gives 132 0 73 146 / 155 0 0 255, and the testbench checks those values.

### 14 Output buffer (`output_buffer.v`)
- **Banks:** two 8-byte flop banks. One is "published" (what READ_OUT reads) and the other is the "fill" bank for the running job.
- **Write mask:** `WR_MASK` allows each slot to be written once.
- **Publish:** accepted only when all 8 slots are stored. All 8 bytes then become visible on the same edge (no partial results), and the previously published job stays readable until then.
- **Fault:** drops only the unfinished fill bank.
- **"Consumed" (confirmed by the team, 2026-11-17):** a published bank counts as consumed once each of its 8 bytes has been read at least once, in any order. With `REQUIRE_CONSUME = 1` (the default) the next START waits for that. With 0 it is pure ping-pong.
- **Address sharing:** READ_OUT is only answered in IDLE, so the shared `out_addr` (host vs. slot) never conflicts.

---

## 3. Verification done (all in this session, 0 errors)

Every testbench is self-checking and prints `PASS: …` or `FAIL …` lines. Every one uses only the DUT's ports, so it also runs on the netlist.

| Test | What it covers | Result |
|---|---|---|
| `tb_serial_route` (v2, v3) | all 256 opcodes × 256 addresses × valid 0/1 × enrollment mode 0/1 with random target answers; one target per opcode; LOAD_H above 63 and RD_PUF above 31 → ERROR and no valid; wrong-mode commands → ERROR and no valid | PASS, 2.37 M checks |
| `tb_serial_if` | 7 opcodes, bit/byte order, values 0/1/2/patterns, edge-49-only, BUSY/ERROR priority, unknown ops, abort after **every** edge 1–95, read snapshot, extra clocks, reset mid-frame, scan (incl. entering scan just before edge 49, and `scan_lock`), 400 random frames | PASS, 3,514 checks |
| `tb_csr` | all 24 entries (incl. PUF_RAW request/fill/clear) + all 256 addresses, RO writes, bias/shift/channel_sel, NONCE/TAG order, BUSY rules, START once / not queued, set-over-clear, no clear-on-read, 8 commits = 128, counters hold, STATUS bit positions, reset, scan; 100k random clocks vs a model | PASS, 1.0 M checks |
| `tb_agu` | LOAD_W order/range, CT ahead of W, 32 rows, count stays 32, START keeps weights, a whole job's addresses (16 rows, 64 updates, 8j+q, 2s/2s+1), stalls, restart on the write edge, fault, scan; 80k random clocks vs a model | PASS, 1.2 M checks |
| `tb_input_buffer` | load / lock / read / release / bank swap (old bank still intact), every rejected-write kind, restart, fault, scan; 60k random clocks vs a model | PASS, 302 k checks |
| `tb_formatter` | 16 rows, 0xA235, no early valid, invalid reads, pause mid-row, long backpressure, init/fault/reset/scan; 60k random clocks vs a model | PASS, 245 k checks |
| `tb_postproc` | team example (8 values), sign/zero/clip/truncation edges, shift 0/31, 33-bit extremes, chip extremes, handshake order, errors write nothing; 100k random vs a 64-bit reference | PASS, 414 k checks |
| `tb_output_buffer` | no partial publish, write-once slots, consume rule (both settings), ping-pong, fault keeps the published job, reset, scan; 100k random vs a model | PASS, 700 k checks |
| `tb_controller` / `tb_controller_sec` | START guard term by term; host commands; 30 jobs with random waits where **each of the 176 memory requests** is checked against the expected (target, op, address); 16/8/64/56/8/8/1 event counts; job − wait clocks = 395; an error at **each of the 176 CI responses**, each of the 8 post responses, and a missing `mac_fire` → one error_event, right commit count, nothing afterwards; scan; SECURE 1: power-up, key failure, ciphertext path, AUTH pass/fail, ZEROIZE (32 zero writes), error during ZEROIZE, error on a decrypted-word write, `nt_lock`; enrollment (v3, v4): TEST_SCAN strap sampled only in reset (TEST_SCAN after reset doesn't change the mode), state held while TEST_SCAN is still high, ENROLL state, no `puf_start`, no memory request, RD_PUF follows `puf_raw_ready`, refused in normal mode / FAULT / TEST_SCAN, `ecc_fail` → FAULT | PASS, 1.9 M / 2.0 M checks |
| `tb_system` (SECURE 0) | everything through the 3 serial pins, with Ana's `cim_if` v2 + `ccu` and `periph_stub`: team example job (all 8 raw sums and 8 bytes), counters, BUSY while running, consume rule, weight reuse, extreme sums −522,240 / 518,160, rejected commands and aborts, 20 random jobs with random waits, TEST_SCAN, **an error injected at each of the 176 memory transactions** plus a weight write → FAULT, right MAC_COUNT, CLEAR_STATUS doesn't recover, reset + reload does | PASS, 214 jobs, 17,446 frames |
| `tb_system_sec` (SECURE 1) | the above plus power-up with 64 LOAD_H words at every boot, invalid LOAD_H addresses with the PUF ready (nothing stored), key only after 64 words, ciphertext LOAD_W, tag check, wrong tag → all 32 weight rows really 0 in the array model, NONCE/TAG frozen during a batch, key failure → PUF_ERROR, scan blocked after the key; **test 10 (v3, v4): enrollment** through the pins, opened by the TEST_SCAN strap (TEST_SCAN pulsed after reset must not open it): WR_CSR works, START and all other non-enrollment commands → ERROR, bad rows → ERROR, 160 RD_PUF (5 × 32 rows) read back via PUF_RAW with the row field and the stable bits checked, BUSY while one runs, no memory request, off-chip masking (58 noisy bits masked, no stable bit masked), a 07 error → FAULT with PUF_ERROR, then a normal boot with the computed helper words and a good job | PASS, 217 jobs, 33,195 frames |
| same two with `+define+REAL_PERIPH` (and `SLOW`) | Hans's real `periph_ctrl.v` with array models (1-clock and 2–3-clock phases) | PASS |
| `tb_chip_top` (11-24) | `digital_top` + Hans's ideal `mem_arrays.v` + `chip_host_driver`: enrollment (32 rows), helper data, key, 32 ASCON words, one job (8 bytes vs golden); also on a Yosys gate-level netlist of `digital_top`, with `DO_ENROLL = 0`, and with the one-file Virtuoso text; fails on one changed ciphertext word or a wrong secret | PASS at 148.85 µs (101.7 µs without enrollment) |
| `tb_chip_real` (11-23, also with `SLOW`) | real PUF + ASCON instead of the stubs, through the 3 pins: enrollment boot (32 raw rows read via RD_PUF/PUF_RAW = the array model's PUF rows; LOAD_H, LOAD_W, START refused); normal boot with 64 real helper words (BUSY answers retried) → KEY_VALID; 3 real ASCON weight images, decrypted rows bit-exact, 6 jobs (all raw sums and bytes vs golden); wrong tag → 32 rows erased, FAULT with AUTH_ERROR, reset + boot recovers; wrong helper data → key made but the tag fails. One flipped ciphertext bit makes it fail | PASS, 7 jobs, 1,004 frames |
| **gate level** | Yosys synthesis of each block alone and of `digital_ctrl` / `digital_ctrl_plain`; every unit test and all four system runs above repeated on the netlists | all PASS |
| lint | Verilator `-Wall` on `digital_ctrl` (SECURE 0 and 1) | 0 warnings |
| **bug injection** | 144 deliberate bugs injected one at a time into the RTL (serial 13, route 7, csr 22, agu 15, input buffer 11, formatter 8, post 11, output buffer 10, controller 44, wrapper 3); each must make its testbench fail. Also: v1's `serial_route.v` fails both `tb_serial_route` and `tb_system_sec` | all caught |

Synthesis (Yosys, generic cells; for scale only, not TSMC): 1,349 flip-flops (v3) for all eight blocks: the guide's budgets (serial 104 + csr 502 + controller 8 + AGU 22 + input 520 + formatter 18 + post 2 + output 147) plus PUF_RAW (22) and ENROLL_Q (1). Unchanged in v4.

**What this does not prove:** timing with TSMC cells and the custom circuits. (Since 11-23 the real PUF/ASCON RTL is covered by `tb_chip_real`; the PUF bits themselves come from the array model, so PUF randomness is still Alex's Monte Carlo.) The models stand in for the arrays and for 08's analog side.

---

## 4. Status of every team question (2026-11-17 evening)

| Question | Answer | Status |
|---|---|---|
| A. PUF signals | Alex: `puf_start` pulse, `key_valid`/`ecc_fail` levels until RST_N, helper data before evaluation | closed, implemented |
| A. ASCON handshake | Ana: matches as built | closed |
| A. ASCON byte order and AD | Ana: v2 convention, AD "ECE1388 CIM W v1"; KAT key/nonce through the pins PASS | closed |
| B. weight mux / plaintext path | inside Ana's `cim_if` v2; `SECURE = 0` is simulation only | closed |
| C. CI / CCU / periphery | Ana, Hans: no change, follow this wrapper | closed |
| D. block 13 formula | Irene: confirmed | closed |
| E. block 14 consume rule | team: all 8 bytes read at least once (`REQUIRE_CONSUME = 1`) | closed |
| F. LOAD_H address bug, PUF_ERROR, scan lock | v2 | closed |
| F. enrollment read-out | Alex: RD_PUF, two-step read via PUF_RAW | implemented in v3 (my side) |
| F. how enrollment is enabled | Hans + Alex: no pad; TEST_SCAN strap during reset; WR_CSR allowed, START refused | implemented in v4 |
| F. opcode table | 01–07 as in `sw/cim_regs.vh` | frozen |

**Still needed from others (no change to my blocks expected):**
1. **Alex:** add the raw-read port to `puf_ctrl`, with exactly these signals:
   - inputs `enroll_mode` (level; in enrollment never build a key), `puf_raw_req` (1 clock) and `puf_raw_row[4:0]`;
   - outputs `puf_raw_ready` (can start one now), `puf_raw_valid` (1 clock) and `puf_raw_data[15:0]`;
   - a 07 error during a raw read → `ecc_fail`.

   `tb/system/sec_stub.v` (`puf_stub`) shows the expected cycles.
   - `puf_ctrl` should take the mode from `enroll_mode` (my output), not sample TEST_SCAN itself, so both blocks always agree.
2. **Hans (padframe):**
   - TEST_SCAN now has a second meaning. Give the TEST_SCAN pad an **on-chip pull-down** (or make sure the board always drives it): a floating TEST_SCAN during reset could boot the chip into enrollment.
   - TEST_SCAN must go through the same input path/synchronizer as RST_N, and be stable for the last 2 clocks of the reset pulse.
   - Update the padframe page: TEST_SCAN = scan select, and the enrollment strap during reset.
   - `periph_ctrl` keeps running its phase counter during TEST_SCAN (only the outputs are masked). That's harmless here: right after reset it only goes BOOT → IDLE.
3. **Ana:**
   - use `reports/digital_ctrl/for_ana/dtop_sim_jw.v` with v4 (the `ENROLL` port is gone again; her 11-17 copy still compiles but leaves the raw-read inputs floating);
   - wire `enroll_mode` / `puf_raw_*` into `puf_ascon_top` once Alex's port exists;
   - confirm that in all her blocks **reset wins over TEST_SCAN** (`if (!RST_N) … else if (!TEST_SCAN)`), because the strap holds TEST_SCAN high during reset. `cim_if` and `ccu` already do; `puf_ascon_top` needs checking.
4. **Integration top:** route `enroll_mode` / `puf_raw_*` between `digital_ctrl` and `puf_ctrl` (through `puf_ascon_top`). TEST_SCAN already reaches `digital_ctrl`; nothing else to wire.
5. **Report:**
   - the enrollment limitation (no OTP/eFuse; TEST_SCAN tied to ground on the board after enrollment; pin access during reset is enough to enroll again);
   - a non-tag FAULT leaves the already-written weight rows in the SRAM (nothing can read them off chip);
   - the host must use a new nonce for every weight image.
6. **If a scan chain is ever inserted:** keep `key_valid`, the key and `ENROLL_Q` off it. A scan shift must not be able to set the enrollment mode.

(11-22) Ana has since updated `tb/cim_if/periph_real.v` for Hans's per-row `ws_fbcut`; the system test now uses hers, and my `mem_periph.v` was removed.

---

## 5. How to test on the UG machines (Cadence/Synopsys flow, Tutorial 4)

### 5.0 Get the files together (once)
```tcsh
cd ~/sram-cim-accelerator                 # your clone
git checkout Jiawei-Yang
git pull                                  # everything the tests need is in this branch (team files come from main)
```

### 5.1 Quick check of everything (about 2–5 min in ModelSim)
```tcsh
source <flow>/setup.csh                   # any unzipped course flow: puts ModelSim on the PATH
cd ~/sram-cim-accelerator
sh scripts/digital_ctrl/sim_all.sh
```
Expect 18 lines, each `PASS: …  [0 error lines]`. Logs are in `sim_out/`. (Without ModelSim: `SIM=iverilog sh scripts/digital_ctrl/sim_all.sh`.)

### 5.2 One block through the course flow (repeat per block)
Recommended order: `serial_if` → `serial_route` → `csr` → `agu` → `input_buffer` → `formatter` → `postproc` → `output_buffer` → `controller` → `digital_ctrl_plain` → `digital_ctrl`.
```tcsh
unzip ece1388_digital_flow_tsmcN65.zip -d ~/flow_serial_if          # a fresh copy per block
sh ~/sram-cim-accelerator/scripts/digital_ctrl/install.sh serial_if ~/flow_serial_if/ece1388_digital_flow_tsmcN65
cd ~/flow_serial_if/ece1388_digital_flow_tsmcN65
source setup.csh                  # prompt shows [ece1388_serial_if]

cd sim
make compile_rtl                  # "Errors: 0"
make sim_rtl                      # last testbench line must be "PASS: tb_serial_if ..."
make sim_rtl_gui                  # optional, see 5.3

cd ../synth
make synth
make shallow_clean
#   reports/<block>_constraints.rpt : ideally "no violated constraints" (see 5.4)
#   reports/<block>_area.rpt        : write the area down
#   logs/synth.log                  : search Error / Warning (see 5.4 for the expected ones)

cd ../sim
make compile_post_synth
make sim_post_synth               # the same PASS line, now on TSMC standard cells
```
The installer has already set `DESIGN_NAME`, `rtl.f`, `sim_*.f` (with `+define+POST_SYNTH` for netlists), `TB_TOP` and the SDC. Nothing in the course Makefiles or `synth.tcl` changes.

`controller` uses `TB_TOP = tb_controller_sec`, because the synthesized netlist has the default `SECURE = 1`. For the plaintext variant at RTL, run `make sim_rtl TB_TOP=tb_controller`.

APR is not needed now: the team plan (11/11) is one digital top placed and routed together. If you want to try it on one block anyway, run Tutorial 4 §6 with your own `pin_placement.tcl`.

### 5.3 What to look at in the waveform (ModelSim GUI)
- `serial_if`: add `CS_N MOSI MISO STATE_REG BIT_COUNT BYTE_COUNT req_valid TX_SHIFT`. `req_valid` is 1 for one clock, after the 48 request bits; MISO's first reply bit appears 8 clocks later.
- `digital_ctrl_plain` (`tb_system`): open `T/g_plain/DUT/u_core/u_ctrl` and add `STATE_REG`, then `T/U_CCU_CI/u_ci/STATE_REG`, `ci_req_valid`, `ci_rsp_valid`, `mac_fire`, `raw_data`. Each slot runs W_REQ(5) → W_WAIT(6) → P_REQ(7) → MAC_WAIT(8), eight times, then 9–12 (DOMEM writes).

### 5.4 Expected synthesis messages (not problems)
- **Multiple ports on one net in `controller`** (`job_init`, `input_lock`, `out_begin_job` are the same pulse): DC may write an `assign` between ports. This only matters in a stand-alone block run; inside the digital top they're internal nets.
- **Unconnected / constant ports in `digital_ctrl_plain`** (the tied-off PUF/ASCON side): expected.
- **Timing at block level:** paths that go straight from an input port to an output port (same-clock handshakes) get only 5 − 1.5 − 1.5 = 2 ns in a stand-alone run. The longest logic is in `postproc` (33-bit add → shift → clip). If `postproc` alone fails, check the path starts at `raw_data`/`bias` and ends at `out_wdata`; inside `digital_ctrl` it runs from `cim_if`'s DATA_REG flop to the output-bank flops with the full period. Report the setup slack of `digital_ctrl_plain`, which is the meaningful number.

---

## 6. Later, when the repo is updated
- Merge `Jiawei-Yang` into `main` when the team agrees (it only adds files; nothing of the others is changed).
- Update the guide pages (`blocks/serial.js`, `config-status.js`, `controller.js`, `agu.js`, `input-buffer.js`, `formatter.js`, `postproc.js`, `output-buffer.js`): tick the tasks, set stage to `verify`, and record the decisions in section 4.

---

## Change history

### Changes in v4 (2026-11-17, night): enrollment strap on TEST_SCAN, no new pad

The padframe has no room, so Hans and Alex decided: no `ENROLL` pad. Alex rejected a plain CSR bit on purpose. Our threat model gives the attacker the serial bus, and with a CSR bit he could reset, set the bit, read the raw PUF bits and, with the public helper data, compute the key. Instead, the existing **TEST_SCAN pad is a reset-time strap**: it still needs a chip pin, it adds no pad, and it costs one flip-flop.

| # | File | Change |
|---|---|---|
| 1 | `rtl/controller.v` | `ENROLL` input removed. `ENROLL_Q <= SEC & TEST_SCAN` while RST_N is low, held until the next reset. `service_busy` is now 0 in the ENROLL state, so CSR writes work there. |
| 2 | `rtl/digital_ctrl.v`, `rtl/digital_ctrl_plain.v` | port `ENROLL` removed; the other six enrollment ports stay |
| 3 | `rtl/serial_route.v` | enrollment mode now allows RD_CSR, **WR_CSR** and RD_PUF (Alex's revised point 3) |
| 4 | `rtl/csr.v` | a WR_CSR that sets START is **ERROR** in enrollment mode (not BUSY: no job can ever run there); CLEAR_STATUS and other writes are fine |
| 5 | `sw/cim_regs.vh`, `reports/digital_ctrl/for_ana/dtop_sim_jw.v` | strap rule; the `ENROLL` tie-off removed from Ana's test top |
| 6 | tests | `tb_serial_route` (WR_CSR in enrollment), `tb_csr` (START → ERROR in enrollment, other writes OK), `tb_controller` F and `tb_system` 10: strap through TEST_SCAN during reset; state held in PUF_EVAL while TEST_SCAN is still high; TEST_SCAN raised **after** reset does not open enrollment; raising it again later doesn't change the mode; WR_CSR works and START is refused |
| 7 | `tb/system/tb_system.v` monitor | raw sums are counted only inside a job. The new strap test exposed that Ana's `cim_if` hides `raw_valid` during TEST_SCAN and shows it again afterwards, which the old monitor counted as a 9th sum. That's correct `cim_if` behaviour, not a bug. |

**Host procedure (replaces the v3 one):**
1. Drive TEST_SCAN = 1, then pull RST_N low for at least 2 clocks, then release RST_N.
2. Drop TEST_SCAN to 0. Until then everything is held, as in any TEST_SCAN period.
3. RD_CSR STATUS: ENROLL_MODE (bit 20) = 1, state 30.
4. Read all 32 rows: 3 times at 1.0 V, then once each at 0.85 V and 1.15 V (160 × RD_PUF, each followed by polling STATUS bit 19 and RD_CSR 0x07).
5. Off chip: mask every bit that ever disagreed, take the reference values, build the 64 helper words.
6. Reset with TEST_SCAN = 0 (tied to ground on the board from now on). The chip boots normally; send the 64 LOAD_H words.

**Interaction with scan testing:** after any scan session, the reset that returns to normal mode must have TEST_SCAN = 0; otherwise the chip boots into enrollment. Entering scan *during* reset is now the enrollment strap.


### Changes in v3 (2026-11-17, evening)

(The `ENROLL` pad described in this section was replaced by the TEST_SCAN strap in v4; everything else still holds.)

Made after Ana's ASCON answer, Alex's enrollment proposal, Irene's confirmation of block 13 and the team's confirmation of block 14.

| # | File | Change | Why |
|---|---|---|---|
| 1 | `rtl/serial_if.v` | opcode 07 is now a known command | new command RD_PUF |
| 2 | `rtl/serial_route.v` (rewritten) | routes 07 RD_PUF to the controller (row = ADDR[4:0], ADDR[7:5] must be 0); new input `enroll_mode`. In enrollment mode only RD_CSR and RD_PUF reach a target, everything else answers ERROR; in normal mode RD_PUF answers ERROR | Alex's proposal, points 1 and 3. All mode checks are in one place. |
| 3 | `rtl/controller.v` | new input `ENROLL` (pad), sampled only while RST_N is low (`ENROLL_Q`); new state **ENROLL = 30**: no `puf_start` (no key is ever built), no memory request (so 08's `PF_LOCK` is never set), every accepted RD_PUF → one `puf_raw_req` pulse with `puf_raw_row` (when `puf_raw_ready`); `ecc_fail` → FAULT. New ports `enroll_mode`, `host_p_*`, `puf_raw_req/row/ready` | Alex's points 1–3 |
| 4 | `rtl/csr.v` | new RO register **0x07 PUF_RAW** = `{11'b0, row[4:0], bits[15:0]}`; STATUS bit 19 **PUF_RAW_VALID**, bit 20 **ENROLL_MODE** | The two-step read Alex allowed (see below why it must be two-step) |
| 5 | `rtl/digital_ctrl.v`, `rtl/digital_ctrl_plain.v` | new ports `ENROLL`, `enroll_mode`, `puf_raw_req`, `puf_raw_row`, `puf_raw_ready`, `puf_raw_valid`, `puf_raw_data[15:0]` (tied off in the plaintext wrapper) | to the pad and to `puf_ctrl` |
| 6 | `rtl/postproc.v`, `rtl/output_buffer.v` | comments only: formula confirmed by Irene, consume rule confirmed by the team | no logic change; `REQUIRE_CONSUME = 1` stays the default |
| 7 | `sw/cim_regs.vh`, `tb/common/host_bfm.vh` | `OP_RD_PUF`, `REG_PUF_RAW`, the new STATUS bits, Ana's fixed AD block "ECE1388 CIM W v1", and her byte-order confirmation | host side |
| 8 | tests | `tb_serial_if`, `tb_serial_route` (both modes, 262,144 cases), `tb_csr`, `tb_controller` (new section F), `tb/system/sec_stub.v` (PUF stand-in answers raw reads, two noisy bits per row), `tb_system` test 10 (Alex's whole enrollment procedure through the pins) | cover all of the above |
| 9 | `reports/digital_ctrl/for_ana/dtop_sim_jw.v` | Ana's test top with the 7 new `digital_ctrl` pins tied off (`ENROLL = 0`) | with her old copy `ENROLL` would float, read as X in simulation, and break the boot |

**Why RD_PUF is a two-step read.** One PUF evaluation through 07 and 08 takes at least 15 clocks with today's 1-clock phases, and more with real phase lengths. A serial frame has to know its reply at edge 49, the same clock the command is accepted. So:
1. RD_PUF row r answers OK and starts one evaluation. If one is still running it answers BUSY; retry.
2. Poll STATUS until bit 19 (PUF_RAW_VALID) is 1.
3. RD_CSR 0x07 returns `{row, 16 bits}`. Bit k of the 16 is column k of row r.

Each RD_PUF clears the previous result first, so a stale value can't be read as new.

**Enrollment procedure (host):**
1. Hold ENROLL high during reset. (v4: hold TEST_SCAN high instead; see "Changes in v4".)
2. Check STATUS: ENROLL_MODE = 1, state 30.
3. Read all 32 rows 3 times at 1.0 V, then once each at 0.85 V and 1.15 V (160 RD_PUF).
4. Off chip, mask every bit that ever disagreed, take the reference value, and build the 64 helper words.
5. Ground ENROLL and reset. The chip now boots normally; send the 64 LOAD_H words.

The system test does exactly this through the pins.

**Limitation (for the report).** There's no OTP or eFuse, so enrollment can't be locked forever in silicon. After enrollment TEST_SCAN is tied to ground on the board (v4). Anyone who can drive that pin during reset can read the raw bits, which together with the public helper data gives the key. The serial bus alone can't open enrollment.

**Ana's answer needed no change on my side.** Her handshake matches my controller, and she moved the byte order to my v2 convention. Her serial-pin test with the official KAT key and nonce passed on my v2 `digital_ctrl`. Her block counts the 32 words itself, so `asc_ct_last` is still produced but unused; I left it in as a free check.


### Changes in v2 (2026-11-17)

Made after the team interface questionnaire and Alex's security answers (A, B, F). Ana and Hans keep their sides as they are.

| # | File | Change | Why |
|---|---|---|---|
| 1 | `rtl/serial_route.v` | `helper_valid = req_valid & sel_h & (req_addr[7:6] == 2'b00)` | **Bug fix.** v1 answered ERROR for a LOAD_H address above 63, but still sent `helper_valid` to the PUF with the address cut to 6 bits, so address 64 could be stored as word 0. The v1 system test missed it: by the time it sent the bad address, the PUF stand-in already had its key and was not taking words. |
| 2 | `rtl/csr.v`, `rtl/digital_ctrl.v` | STATUS bit 18 = `PUF_ERROR` (= `ecc_fail`) | Alex: without it the host can't tell "no key" from "wrong tag". `puf_ctrl` turns any `puf_rsp_error` into `ecc_fail`, so one bit covers both. |
| 3 | `rtl/serial_if.v`, `rtl/digital_ctrl.v` | new input `scan_lock`; `MISO = TEST_SCAN ? (scan_out & ~scan_lock) : TX`; `scan_lock = key_valid` (SECURE 1) | Alex: once the key exists, no scan data (key, ASCON state, plaintext, raw PUF bits) may leave the chip. Before the key exists, scan still works. The `key_valid` flop must stay off any scan chain. |
| 4 | `rtl/digital_ctrl.v`, `rtl/digital_ctrl_plain.v`, `rtl/controller.v` | comments only | The weight mux lives inside Ana's `cim_if` v2 (no `host_w_data` port). `digital_ctrl_plain` (SECURE 0) is simulation/bring-up only, never the chip. Why KEY_RECON has no timeout. |
| 5 | `sw/cim_regs.vh` | `ST_PUF_ERROR = 18`; byte-order and host rules | NONCE/TAG are a big-endian byte string: `NONCE0[31:24]` = N0, so `asc_nonce[127:120]` = N0. In a LOAD_W word, `DATA[15:8]` is the earlier byte. New nonce for every weight image. 64 LOAD_H words right after reset. |
| 6 | `tb/serial_route/tb_serial_route.v` (new) | all 256 opcodes × 256 addresses; an invalid LOAD_H with the PUF ready must not raise `helper_valid` | The questionnaire was right that routing had no unit test. This test fails on v1. |
| 7 | `tb/system/sec_stub.v`, `tb/system/tb_system.v` | PUF stand-in waits for all 64 helper words (as the real `puf_ctrl` will), logs every stored word; the host sends 64 LOAD_H at every boot; new checks: invalid LOAD_H addresses with the PUF ready store nothing, the key is not made before 64 words, PUF_ERROR on key failure (AUTH_ERROR clear), scan blocked after the key, scan works without a key | Cover changes 1–3 at system level. The system test fails on v1's `serial_route.v`. |
| 8 | `tb/serial_if`, `tb/csr` | `scan_lock` and bit 18 cases | unit coverage of 2 and 3 |

Not changed, on purpose:
- **No KEY_RECON timeout.** `puf_ctrl` waits for the host's 64 LOAD_H words, so when `key_valid` arrives depends on how fast the host sends them. A fixed timeout would fault a slow host, and `ecc_fail` already covers a stuck PUF.
- **NONCE/TAG lock:** already freezes from the first accepted LOAD_W (= `asc_start`) to the end of AUTH, as Alex asks.
- **Ciphertext / plaintext-before-tag / zeroize flow:** already matches Alex's answer: words are written one by one, unusable until `tag_ok`, and all 32 rows are zeroed on a mismatch.
