# B08 WL drivers, phase sequencing and memory periphery (periph_ctrl)

Owners: Hans, Irene (the guide says the split is still to be confirmed). Last updated: 2026-11-24.

Spec sources: `docs/cim-chip-guide/blocks/wl-driver.js` (B08), `weight-sram.js` (PUF sequence),
`damem.js`, `domem.js`; the phase table is `CIMModel.PH` / `CIMModel.CTRL` in `site/model.js`.
Files: see [Files and locations](#files-and-locations).

> This is a summary, not a new decision. Items marked "proposal" or "placeholder" still need team
> agreement. Every phase duration is a 1-clock placeholder until the custom circuits are measured.

## Progress

| Date | Item | Status |
|---|---|---|
| 11/10 | `periph_ctrl.v` RTL + testbench | Done; passes in Questa |
| 11/11 | PUF_EVAL (guide B08 tasks 1 and 2) | Done; passes in Questa |
| 11/11 | **WL buffer schematic** | **Schematic done, first functional check passes; loaded and timing verification next** (see [8](#8-wl-buffer-schematic-1111)) |
| 11/12 | **Write driver schematic** | **Schematic done; drive, high-Z and release checks pass with 20 fF loads; PUF mode (BL = BLB = 0) not yet added** (see [9](#9-write-driver-schematic-1112)) |
| 11/12 | **Bitline precharge / equalize** | Schematic done; precharges both lines with 20 fF loads (see [10](#10-bitline-precharge-1112)) |
| 11/12 | **Precharge + write driver on one bitline pair** | Write after precharge and re-precharge pass (see [11](#11-precharge-and-write-driver-together-1112)) |
| 11/24 | **Write driver: enable transistors moved to the output** | Gates swapped, same sizes; tests 1–3 pass again; the DIN coupling into a high-Z bitline drops from about 97 / 77 mV to about 3 / 6 mV peak to peak (see [9](#9-write-driver-schematic-1112)) |
| 11/13 | **Weight-line buffer** | Schematic done, first functional check passes (see [12](#12-weight-line-buffer-1113)) |
| 11/13 | **CUTB driver** | Schematic done, first functional check passes (see [13](#13-cutb-driver-1113)) |
| 11/13 | **Sense amp** | Schematic done; resolves a 50 mV input in one direction (see [14](#14-sense-amp-1113)) |
| 11/16 | **Per-row CUTB** (proposal, Alex to agree) | RTL: `puf_fbcut` replaced by `ws_fbcut[31:0]`; testbench and AMS testbench updated, pass in Questa (see [15](#15-per-row-cutb-1116)) |
| 11/24 | **Synthesis** (`scripts/periph_ctrl/`) | **Done on UG at 5 ns**: 2,490 µm², 164 flip-flops, setup MET (+0.76 ns); RTL and post-synthesis simulation PASS (after adding the sync-reset pragma). 311 hold violations (at most 0.05 ns), all on input-port paths under the block-level placeholder constraints (see [7.6 A](#a-synthesis-of-periph_ctrl-course-flow-scriptsperiph_ctrl)) |
| — | Real loads (cells, bitlines, wires), corners, layout | Not started for any custom circuit |

## Files and locations

| Repo file | Contents |
|---|---|
| `rtl/periph_ctrl.v` | B08 control RTL (synchronous reset; 7 commands including PUF_EVAL) |
| `tb/periph_ctrl/tb_periph_ctrl.v` | Self-checking testbench with array, Group MUX and PUF models |
| `constraints/periph_ctrl.sdc` | Timing constraints: 5 ns, I/O budget 30% (placeholder) |
| `scripts/periph_ctrl/rtl.f` | RTL file list |
| `scripts/periph_ctrl/sim_rtl.f`, `sim_post_synth.f` | Simulation file lists for the course flow |
| `scripts/periph_ctrl/setup.csh` | Course `setup.csh` with `DESIGN_NAME = periph_ctrl` |
| `scripts/periph_ctrl/install.sh` | Copies the files above into a fresh course flow; steps in `scripts/periph_ctrl/README.md` |
| `reports/periph_ctrl/README.md` | This page |
| `reports/periph_ctrl/wl_buffer/*.png` | WL buffer schematic, testbench and waveform (section 8) |
| `reports/periph_ctrl/write_driver/*.png` | Write driver schematic, testbenches and waveforms (section 9) |
| `reports/periph_ctrl/bl_precharge/*.png` | Precharge schematic, testbench, waveform (section 10) |
| `reports/periph_ctrl/bitline_ctrl/*.png` | Precharge + write driver testbench and waveform (section 11) |
| `reports/periph_ctrl/weight_line_buffer/*.png` | Weight-line buffer schematic, testbench, waveform (section 12) |
| `reports/periph_ctrl/cutb_driver/*.png` | CUTB driver schematic, testbench, waveform (section 13) |
| `reports/periph_ctrl/sense_amp/*.png` | Sense amp schematic, testbench, waveform (section 14) |
| `reports/periph_ctrl/periph_ctrl_synth/synth_summary.txt` | Synthesis of 11/24: design-level totals only (area, slack, violation counts, power). The raw `*.rpt` stay local (`*.rpt` is in `.gitignore`): they hold tool paths and list every standard cell on the timing paths with its delay, which is TSMC library data |

No block-level APR: periph_ctrl is placed and routed with the whole digital top (proposal).

---

## 1. What B08 does

An SRAM cell is not a flip-flop: every read, write and compute must switch the precharge,
wordline, write drivers and sense amps in order, and hold each step long enough. B08 is the
periphery that does this: **07 (CIM interface) hands it one command at a time; B08 switches the
three memories' control lines on a fixed clock count, then captures the read data and returns it
to 07.** No other block touches the arrays.

```
 controller / PUF ──► 07 CIM interface ──► 08 periph_ctrl (digital) ──► 08 custom periphery ──► 09 Weight SRAM
                          ▲                      │  wordlines, enables     WL drivers             10 DAMEM (+ Group MUX)
                          └──── m_rdata ─────────┘  ◄── read data ──────   write drivers          12 DOMEM
                                                                           precharge, sense
```

B08 has two halves:

| Part | Contents | Form | Where it sits |
|---|---|---|---|
| **Digital: `periph_ctrl.v`** | phase FSM, counter, `CTRL_Q`, address decode, `W_HOLD`, `RET_HOLD`, handshake | RTL → synthesis | In the digital top (proposal: all digital logic placed and routed together), close to the memories |
| **Custom periphery** | WL drivers, write drivers, precharge, sense amps, weight-line buffers | Transistor-level schematic + layout | Next to each memory, pitch-matched to the cells |

`periph_ctrl.v` only says which wordline and which enable to turn on; the custom circuits do the
actual driving of long wordlines and bitlines. **Section 7 is the layout work.**

---

## 2. Parameters

All are Verilog parameters of `periph_ctrl`. Synthesis uses the defaults; after measurement,
change the defaults and resynthesize.

| Parameter | Width | Default | Meaning |
|---|---|---|---|
| `CW` | integer | 4 | Phase counter width; each phase can last up to `2^CW − 1` = 15 clocks |
| `T_WS_RD` | 24 | `24'h111111` | Weight SRAM read (also the read part of PUF_EVAL) |
| `T_WS_WR` | 24 | `24'h111111` | Weight SRAM write |
| `T_DA_WR` | 24 | `24'h111111` | DAMEM write |
| `T_DA_CP` | 24 | `24'h111111` | DAMEM compute |
| `T_DM_RD` | 24 | `24'h111111` | DOMEM read (port B) |
| `T_DM_WR` | 24 | `24'h111111` | DOMEM write (port A) |
| `T_WS_PF` | 16 | `16'h1111` | The four PUF phases before the PUF_EVAL read |

### 24-bit duration tables (one hex digit = clocks for one phase)

```
T_xx_yy = 24'h  R   L   S   A   G   P
                │   │   │   │   │   └ [3:0]   PREP
                │   │   │   │   └──── [7:4]   GAP
                │   │   │   └──────── [11:8]  ACCESS
                │   │   └──────────── [15:12] SENSE   (unused for writes)
                │   └──────────────── [19:16] RELEASE
                └──────────────────── [23:20] RECOVER
CAPTURE is always 1 clock and is not in the table.
```

### 16-bit PUF table

```
T_WS_PF = 16'h  J   H   E   C
                │   │   │   └ [3:0]   PF_CUT
                │   │   └──── [7:4]   PF_EVAL
                │   └──────── [11:8]  PF_HOLD
                └──────────── [15:12] PF_JOIN
```

### From a measured time to a clock count

```
N = ceil( minimum time needed / Tclk ), and N × Tclk must not exceed that phase's maximum allowed time
```
Example: Tclk = 5 ns and sensing needs 7 ns → SENSE = 2. Alex's PUF simulation needs CUTB low for
about 1.4 ns and the WL on for about 1.0 ns, so 1 clock each is enough at 5 ns (to be confirmed with
the loaded custom circuits).

---

## 3. Commands

07 issues a command on `m_target`, `m_op` and `m_addr` and holds them from ISSUE until the next command.

| target | op | Command | Legal `m_addr` | `m_rdata` returned |
|---|---|---|---|---|
| `00` WS | `00` | READ | row 0–31 | `{112'b0, W_HOLD}` |
| `00` WS | `01` | WRITE | row 0–31 | 0 |
| `00` WS | `11` | **PUF_EVAL** | row 0–31 | `{112'b0, RET_HOLD[15:0]}` (PUF bits) |
| `01` DA | `01` | WRITE | `{0, row[3:0]}` | 0 |
| `01` DA | `10` | COMPUTE | `{0000, g}`, g = 0 or 1 | `RET_HOLD[127:0]` (16 NAND bytes) |
| `10` DM | `00` | READ | `{0, row[3:0]}` | `{112'b0, RET_HOLD[15:0]}` |
| `10` DM | `01` | WRITE | `{0, row[3:0]}` | 0 |

Every other combination is an **illegal command**. Two more cases are errors: COMPUTE before a
weight row has been read, and PUF_EVAL after `PF_LOCK` is set. An error touches no array: B08
returns `m_rsp_error = 1`, and once 07 accepts it B08 sits in `HALT` until `RST_N`.

**Write data does not pass through periph_ctrl**: the top level wires 07's `m_wdata[15:0]` straight
to the three memories' write drivers; periph_ctrl only drives `*_wdrv_en`.

### Clocks per command (every phase 1 clock)

| Command | Phases | Inside B08 (accept → response taken) | Including 07's REQ and RESP |
|---|---|---|---|
| READ (WS, DM) / COMPUTE | 7 | 8 | **11** |
| WRITE | 5 | 6 | **9** |
| PUF_EVAL | 4 + 7 | 12 | **15** |
| Illegal command | 0 | 1 | 4 |

---

## 4. What is in the Verilog

### 4.1 Ports (34 ports, 446 bits)

| Group | Port | Dir | Width | Meaning |
|---|---|---|---|---|
| Global | `CLK` | in | 1 | The only chip clock |
| | `RST_N` | in | 1 | Synchronous, active-low reset |
| | `TEST_SCAN` | in | 1 | 1 = scan mode; every array control is forced to 0 |
| **07 → 08** | `m_req_valid` | in | 1 | ISSUE: a command is offered |
| | `m_target`, `m_op` | in | 2, 2 | Command (section 3) |
| | `m_addr` | in | 5 | Row or g |
| | `m_rsp_ready` | in | 1 | 07 takes the response |
| **08 → 07** | `m_req_ready` | out | 1 | In IDLE; can accept a command |
| | `m_idle` | out | 1 | In IDLE |
| | `m_rsp_valid`, `m_rsp_error` | out | 1, 1 | Done, and whether it failed; held in RESP |
| | `m_quiescent` | out | 1 | Every control is off; 07 takes the response only then |
| | `m_rdata` | out | 128 | Returned data (section 3) |
| **Weight SRAM (09)** | `ws_wl` | out | 32 | Row wordline, one-hot0 (shared by read, write and PUF) |
| | `ws_pre` | out | 1 | Bitline precharge |
| | `ws_sae` | out | 1 | Sense enable |
| | `ws_wdrv_en` | out | 1 | Write driver enable |
| | `ws_fbcut` | out | 32 | One-hot0; 1 = cut row i's feedback (`CUTB<i>` = 0); PUF_EVAL only, only the addressed row (11/16, replaces `puf_fbcut`) |
| | `puf_eval` | out | 1 | 1 = write drivers pull BL and BLB both low; only while the WL row's `ws_fbcut` bit is 1 |
| | `ws_sensed` | in | 16 | Sense amp outputs, valid only while `ws_sae` |
| **DAMEM (10)** | `da_wwl` | out | 16 | Write wordline, one-hot0 |
| | `da_wdrv_en` | out | 1 | Write driver enable |
| | `da_pre` | out | 1 | Used only if the cell's compute path needs a precharge |
| | `da_eval` | out | 1 | Compute window; never writes the cells |
| | `weight_lines` | out | 16 | `W_HOLD`, 0 while `W_VALID = 0`; line k feeds the 16 cells of row k |
| | `grp_sel` | out | 1 | Group MUX select = `m_addr[0]` |
| | `ccu_in` | in | 128 | Group MUX output (16 NAND bytes), valid only while `da_eval` |
| **DOMEM (12)** | `dm_wwl` | out | 16 | Port-A write wordline |
| | `dm_rwl` | out | 16 | Port-B read wordline |
| | `dm_pre` | out | 1 | Port-B precharge |
| | `dm_sae` | out | 1 | Port-B sense enable |
| | `dm_wdrv_en` | out | 1 | Port-A write driver enable |
| | `dm_sensed` | in | 16 | Port-B sense outputs |

### 4.2 State machine (`PH_STATE[3:0]`, 15 states)

```
BOOT → IDLE
IDLE ─legal command─► PREP → GAP → ACCESS ─(write)─────────────────► RELEASE → RECOVER → RESP → IDLE
                                     └─(read, compute)► SENSE → CAPTURE ─┘
IDLE ─PUF_EVAL─► PF_CUT → PF_EVAL → PF_HOLD → PF_JOIN → PREP → … (then the same as a read)
IDLE ─illegal command─► RESP → HALT (only RST_N leaves)
```

| Code | State | Code | State | Code | State |
|---|---|---|---|---|---|
| 0 | BOOT | 5 | SENSE | 10 | HALT |
| 1 | IDLE | 6 | CAPTURE | 11 | PF_CUT |
| 2 | PREP | 7 | RELEASE | 12 | PF_EVAL |
| 3 | GAP | 8 | RECOVER | 13 | PF_HOLD |
| 4 | ACCESS | 9 | RESP | 14 | PF_JOIN |

`PH_COUNT[CW-1:0]` clears on entry to a new phase and counts only in timed phases; when it reaches
the phase's duration, the FSM moves on.

### 4.3 `CTRL_Q[8:0]`: which controls are on in each phase

`CTRL_Q` = `{PEVAL, FBCUT, CAP, EVAL, SAE, RWL, WWL, WDRV, PRE}`. It is looked up from the *next*
state and registered, so it changes on the same clock as `PH_STATE` and cannot glitch.

| Phase | Read (WS, DM) | Write | Compute (DA) | PUF_EVAL |
|---|---|---|---|---|
| PF_CUT | | | | FBCUT |
| PF_EVAL | | | | FBCUT, PEVAL (WL on) |
| PF_HOLD | | | | FBCUT (WL off first) |
| PF_JOIN | | | | all off (each cell resolves to 0 or 1) |
| PREP | PRE | WDRV | PRE | PRE |
| GAP | all off (separates PRE and WL) | WDRV | all off | all off |
| ACCESS | RWL | WDRV, WWL | EVAL | RWL |
| SENSE | RWL, SAE | (skipped) | EVAL | RWL, SAE |
| CAPTURE | RWL, SAE, CAP | (skipped) | EVAL, CAP | RWL, SAE, CAP |
| RELEASE | all off | WDRV (data held after the WL falls) | all off | all off |
| RECOVER | all off | all off | all off | all off |

### 4.4 How the outputs are formed

```verilog
ws_wl    = (is_ws && (wwl || rwl || peval)) ? (32'd1 << m_addr) : 0;  // right array + CTRL_Q + address decode
ws_fbcut = (is_ws && fbcut) ? (32'd1 << m_addr) : 0;                  // same decode: only the evaluated row
dm_rwl = (is_dm && rwl) ? (16'd1 << m_addr[3:0]) : 0;
// every control is ANDed with run = RST_N && !TEST_SCAN first
weight_lines = (run && W_VALID) ? W_HOLD : 0;
```

### 4.5 Registers (160 + CW = 164 bits)

| Register | Bits | When it changes |
|---|---|---|
| `PH_STATE` | 4 | Every clock |
| `PH_COUNT` | CW = 4 | Every clock |
| `CTRL_Q` | 9 | Every clock |
| `W_HOLD` | 16 | CAPTURE of a WS READ |
| `RET_HOLD` | 128 | CAPTURE of a DM READ, DA COMPUTE or PUF_EVAL |
| `W_VALID` | 1 | Set by a WS READ; cleared by a WS WRITE, PUF_EVAL, an error or reset |
| `ERROR_Q` | 1 | Records whether the accepted command is an error |
| `PF_LOCK` | 1 | Set after any non-PUF command is accepted, until reset |

### 4.6 Verification status

The testbench passes in Questa (every phase 1 clock, and 2–3 clocks with `+define+SLOW`): data,
error flag and clock count for every command; all 32 weight rows, 16 DAMEM rows and 16 DOMEM rows
written and read back; eight full U8 × S8 dot products against the direct sum; PUF_EVAL on all 32
rows and PF_LOCK. Every clock it checks: one-hot0 wordlines, one array active at a time, no precharge
overlapping a wordline, `ws_fbcut` one-hot0 and only on the addressed row, `puf_eval` only while its WL row
is cut, and the WL off before the feedback rejoins (11/16: three injected CUTB bugs are caught: cutting
every row, cutting the wrong row, rejoining in PF_HOLD).
Synthesis scripts are in `scripts/periph_ctrl/`; synthesized on UG on 11/24 (section 7.6 A).

---

## 5. Agreements with other blocks

| With | Agreement |
|---|---|
| 07 CIM interface (Ana) | One command at a time; command fields held from ISSUE to the next command; the response is taken only while `m_quiescent` |
| 09 Weight SRAM (Alex) | `ws_sensed` valid only during SAE; PUF sequence as in weight-sram.js; write drivers need a BL = BLB = 0 mode; **proposal 11/16: one CUTB per row** (`CUTB<i>` = NOT `ws_fbcut[i]`), needs a horizontal CUTB line per row in the cell layout |
| 10 DAMEM, Group MUX (Irene, Ana) | Cells output A AND W; the inverting Group MUX gives NAND bytes; `ccu_in` valid only during `da_eval` |
| 12 DOMEM (Hans) | Port A writes, port B reads, never at the same time; each result takes two rows (low 16, high 16) |
| Digital top (proposal) | periph_ctrl sits close to the memories so the WL decode, weight lines and the 128-bit `ccu_in` stay short |

---

## 6. Open items

1. **B08 split**: after merging Irene's wl-driver and Hans's pulse-gen, who builds which custom circuits (see 7.3).
2. **PUF_EVAL phase order** is Ana's proposal (the guide says "Hans and Irene to confirm").
3. **Every phase duration**: Weight SRAM phases fit in 1 clock at schematic level (Alex's table of
   11/19, section 7.5); still waiting for PEX, our buffer and sense amp delays, and DOMEM / DAMEM numbers.
4. **Whether DAMEM compute needs a precharge**: depends on the 9T cell's compute path (`da_pre` kept for now).
5. **Digital top** and where periph_ctrl sits in it (proposal).
6. **Write driver PUF mode**: the Weight SRAM copy needs BL = BLB = 0 while `puf_eval` = 1. Agreed with
   Alex on 11/18 as a separate `puf_pulldown` cell, not drawn yet: one `nch_mac` 480n / 60n on each of
   BL and BLB, identical and mirror-symmetric. Alex's 11/19 table confirms PF_EVAL then takes 313 ps.
7. **Precharge polarity**: `bl_precharge` takes an active-low `PRE_B`, but periph_ctrl drives an
   active-high `ws_pre` / `dm_pre`; one inverter per array is needed between them (section 10).
8. **DOMEM sense amp**: the sense amp in section 14 is differential (BL vs BLB). If DOMEM uses a
   single-ended read port (8T cell, still open), it needs a reference on the BLB input or a different
   sense circuit.
9. **Per-row CUTB** (11/16): changed on the B08 side; Alex agreed on 11/18 and will route CUTB per row
   in the Weight SRAM layout (his array takes `CUTB<31:0>`). weight-sram.js / puf.js (Alex's pages) may
   still say `puf_fbcut` (section 15).
10. Digital (VDD_DIG) to custom (VDD_CIM) interface: both supplies are nominally 1.0 V, so no level
   shifters, but this must be confirmed with the PDK.
11. **Synthesis and layout**: the full to-do list is in section 7.6.

---

## 7. Layout work (custom periphery)

periph_ctrl is placed automatically by APR after synthesis; **what you draw by hand are the circuits
below**. The guide stresses that they are the **same physical set as on the three memory pages, not a
second copy**, so pitches and pins must be agreed with the cell owners.

### 7.1 Circuits to draw

| Circuit | Weight SRAM (32×16, Alex) | DAMEM (16×16, Irene) | DOMEM (16×16, Hans) | Control from periph_ctrl |
|---|---|---|---|---|
| **WL driver** (one per row) | 32, each loaded by 16 cells | 16 write WLs | 16 port-A write + 16 port-B read | `ws_wl`, `da_wwl`, `dm_wwl`, `dm_rwl` |
| **Write driver** (one BL/BLB pair per column) | 16 pairs, **with a BL = BLB = 0 PUF mode** | 16 pairs | 16 pairs (port A) | `*_wdrv_en`, `puf_eval`; data from `m_wdata` |
| **Precharge / equalize** | 16 pairs | Only if the compute path needs it | 16 pairs (port B) | `ws_pre`, `da_pre`, `dm_pre` |
| **Sense amp** | 16 | — | 16 (port B) | `ws_sae`, `dm_sae` |
| **Weight-line buffer** | — | 16, each driving the compute inputs of 16 cells | — | `weight_lines[15:0]` |
| **CUTB driver** (one per row, 11/16) | 32, each to the FBC switches of one row (16 cells) | — | — | `ws_fbcut[31:0]` |

The decode is already done in periph_ctrl (its outputs are one-hot WLs), so the custom side needs
**no decoder**: each WL driver is just a sufficiently strong buffer.

### 7.2 What to check for each circuit

| Circuit | Check |
|---|---|
| WL driver | Pulls the whole WL (16 cells + wire) fully high within ACCESS; same height as the cell row (pitch match) |
| Write driver | Overpowers the cell while the WL is on; keeps driving after the WL falls (RELEASE); the 16 Weight SRAM pairs must pull BL and BLB both low |
| Precharge | Restores the bitlines to VDD and equalizes them within PREP; fully off during GAP |
| Sense amp | Resolves the bitline difference within SENSE; its output must hold past the CAPTURE clock edge (hold time) |
| Weight-line buffer | Each drives 16 cells; a weight line must not change during compute |
| CUTB | One line per row (16 cells, about the load of a WL), height matched to the cell row like the WL buffer; CUTB must stay low long enough (simulated about 1.4 ns); 1 in normal mode, never floating |
| PUF symmetry (Alex's requirement) | Cell and array mirror-symmetric; Q/QB load mismatch ≤ 0.05 fF; any periphery load hung on Q needs an identical dummy on QB |

### 7.3 Suggested split (proposal, to discuss with Irene and Alex)

- **Hans**: the whole DOMEM periphery (DOMEM is already your B12) plus the Weight SRAM periphery
  (WL drivers, write drivers with the PUF mode, precharge, sense amps, CUTB).
- **Irene**: the DAMEM side (write WL drivers, write drivers, the 16 weight-line buffers), since she
  owns DAMEM and the Group MUX.
- **Alex**: supplies the Weight SRAM cell pitch and the Q/QB load requirement, and verifies the PUF
  sequence with you.

### 7.4 Order of work

1. **Schematic + loaded simulation**: one WL (16 cells + wire) and one bitline pair (32 or 16 cells
   + parasitics). Start with **the sense amp and the WL driver**: they set the read speed.
   (11/11: WL buffer schematic done and passes a first functional check; next, attach the load of
   16 cells plus wire and measure rise/fall time and delay. 11/12–11/13: write driver, precharge,
   weight-line buffer, CUTB driver and sense amp schematics done, see sections 9–14; every one is
   still tested with lumped loads only.)
2. **Measure** the minimum time each phase needs and the maximum it may last (table below), across
   corners and mismatch.
3. **Convert to clock counts**, put them in the section 2 parameters, rerun RTL simulation and synthesis.
4. **Layout**: pitch-match to the cells; DRC and LVS.
5. **Re-measure after extraction**, and update the counts again.

### 7.5 Measurement table (partly filled in)

The Weight SRAM column comes from Alex's array timing table of 2026-11-19 (second version, with
`I_read_pk`, a write-driver width sweep, load capacitances and Monte Carlo). It is schematic level (no
PEX) and covers the full 32 × 16 `weight_sram_array`, with C_BL,tot ≈ 20 fF: 8 fF added plus about
12 fF of device capacitance, which Alex fitted from a `cbl` sweep, so it is an estimate. It uses the
worst data pattern: the target cell writes Q = 0 while the other 31 rows hold Q = 1. The periphery
is an ideal stand-in:

| Periphery in Alex's run | Compared with ours |
|---|---|
| Precharge: 3 × 1 µm PMOS | Same as `bl_precharge` |
| Write pull-down: 1 µm NMOS | Stronger than our `write_driver`, whose 1u + 1u series stack is about half as wide |
| PUF pull-down: 480n NMOS | Same as the agreed `puf_pulldown` |
| WL and CUTB | Ideal sources, without our buffer delays |

Worst case of TT/27 °C/1.0 V and of TT or SS at 27 or 85 °C and 0.85 V. The slowest corner is
**SS/0.85 V/27 °C** (temperature inversion at low VDD), not 85 °C.

| What to measure | Phase | Parameter | Weight SRAM, worst corner (Alex 11/19) | 1 clock = 5 ns? |
|---|---|---|---|---|
| Precharge restoring the bitlines to VDD | PREP | [3:0] of `T_WS_RD`, `T_DM_RD`, `T_DA_CP` | 133 ps to VDD − 10 mV, after a write or a read | Yes |
| Gap between precharge off and WL on | GAP | [7:4] | not measured (set by our buffer delays) | — |
| WL fully on and enough bitline difference developed | ACCESS | [11:8] | 100 mV in 80 ps, 200 mV in 161 ps (Monte Carlo max 123 ps / 257 ps); read current about 18 µA (estimated from the slope), peak 27.4 µA (`I_read_pk`, measured) | Yes |
| Sense amp output settled | SENSE | [15:12] | not measured (our sense amp, with full-swing bitlines after 5 ns) | — |
| Write: overpowering the cell while the WL is on | ACCESS | [11:8] of `T_WS_WR`, `T_DA_WR`, `T_DM_WR` | 32 ps with BL already at 0; 147 / 91 / 68 ps when the write driver (pull-down 300n / 600n / 1u) and the WL turn on together | Yes |
| Write: how long the data must be held after the WL falls | RELEASE | [19:16] | not measured | — |
| Nodes settled before the next command | RECOVER | [23:20] | not measured | — |
| DAMEM compute output settled through the Group MUX | ACCESS + SENSE | `T_DA_CP` | (DAMEM, not in this table) | — |
| PF_EVAL: both bitlines and QX / QBX pulled to 0 | PF_EVAL | `T_WS_PF` [7:4] | 313 ps (QX + QBX < 1 mV), with the 480n pull-downs (Monte Carlo max 308 ps) | Yes |
| PF_HOLD | PF_HOLD | `T_WS_PF` [11:8] | Alex verified 1 or 2 clocks; enrollment and use must match | Yes, keep `16'h1111` |

**Result**: at schematic level, every Weight SRAM phase fits in 1 clock with a large margin (16 to 60
times), so `T_WS_RD`, `T_WS_WR` and `T_WS_PF` stay at their 1-clock defaults and the RTL does not
change. 1 clock is already the shortest the RTL can give. Even if PEX tripled C_BL, Alex estimates
t_200mV at about 0.5 ns. With `Qpuf` = 1 at every corner, the nominal runs (no mismatch) resolve the
same way, as in our AMS run; PUF randomness needs Alex's Monte Carlo.

**Second version of the table (11/19), what it means for our cells:**

| Alex's number (schematic, device capacitance only, no wire) | Our cell | Meaning |
|---|---|---|
| Write-driver sweep: write takes 147 ps with a 300n pull-down, 91 ps with 600n, 68 ps with 1u (worst corner). Alex: ≥ 300n meets timing; about 600n leaves room for a 2–3× C_BL after PEX | `write_driver`: two 1u NMOS in series, about 500n effective | Meets timing (about 100 ps by t ∝ 1/w, an estimate). Widening the stack to 1.2u + 1.2u would reach Alex's 600n (proposal) |
| `C_WL0` = 3.2 fF (16 cells, 32 access gates) | `wl_buffer` tested with 20 fF | Covered with margin; wire load comes with PEX |
| `C_CUTB0` = 8.1 fF per row (it would be about 260 fF with one global CUTB) | `cutb_driver`: last stage 4 fingers × 2u / 4u, sized for the global line | Far larger than one row needs (Alex suggests a minimum inverter or 2–4×), but kept as it is for the strongest drive (decided 11/24); it also drives `PRE_B` |
| Monte Carlo, 50 points at SS/0.85 V/27 °C: t_100mV ≤ 123 ps, t_200mV ≤ 257 ps, t_pf_eval ≤ 308 ps, t_pre_w ≤ 138 ps | — | Still far below 5 ns; every phase stays at 1 clock |
| Data remanence: PUF bit after writing 0 and after writing 1 is the same in 50 of 50 Monte Carlo points | — | **No Write Reset needed** before PUF_EVAL |

Still to measure or receive:

- From Alex: the whole table again after PEX (BL, WL and CUTB wire capacitance).
- On our side: the sense amp offset and the SAE timing with post-PEX numbers; our own buffer delays and
  the GAP / SENSE / RELEASE / RECOVER entries; DOMEM and DAMEM columns.
- The 0.85 V corners assume the periphery runs on the same 0.85 V supply as the array. If the Weight
  SRAM gets its own adjustable supply while periph_ctrl stays at 1.0 V, level shifters may be needed
  (open item 10).

These measurements are also the deliverable of guide B08 task 7 (Tclk and the clock count of each phase).

---

### 7.6 To do: synthesis and layout (added 11/24)

Two kinds of work:
- **periph_ctrl itself (digital)** is synthesized, but not placed and routed on its own. It goes into
  Jiawei's `rtl/digital_top.v`, which is synthesized and placed/routed as one block
  (`docs/jiawei/full_chip_sim.md` section 2).
- **The custom periphery** is drawn by hand in `final_project_lib`.

#### A. Synthesis of periph_ctrl (course flow, `scripts/periph_ctrl/`)

1. On UG:
   - install the files into a fresh `ece1388_digital_flow_tsmcN65` (`scripts/periph_ctrl/README.md`);
   - run `make sim_rtl`: `tb_periph_ctrl` must PASS.
2. `make synth` at 5 ns. Check:
   - setup and hold slack MET;
   - the constraints report has no violations;
   - write down the area.

   Copy the area, constraints, setup, hold and power reports to `reports/periph_ctrl/*.rpt`, without
   paths (sensitive-data rule).
3. `make sim_post_synth`: the same testbench must PASS on the netlist.

   **Results of 11/24** (Design Compiler N-2017.09, `tcbn65gplus` WC library for setup, BC for hold,
   5 ns clock, zero wire load, `constraints/periph_ctrl.sdc`; second run, with the sync-reset pragma):

   | Item | Result |
   |---|---|
   | Area | **2,489.8 µm²** (combinational 1,309.0, sequential 1,180.8); 806 cells |
   | Flip-flops | **164** = 160 + CW (CW = 4), as counted in section 4.5 |
   | Setup | **MET, worst slack +0.76 ns** (`RST_N` → `m_rdata`, input port to output port through the `m_rdata` gate) |
   | Hold | **311 violations, worst −0.05 ns**, all on input-port paths (see below) |
   | Power | 196 µW (184.4 µW dynamic, 11.2 µW leakage; DC's default switching activity, so only a rough figure) |
   | RTL and post-synthesis simulation | **PASS** (`tb_periph_ctrl`, unit phase durations) |

   **First run: the post-synthesis simulation failed, and why.** The first netlist (2,439.7 µm²,
   setup +0.53 ns, 154 hold violations) failed with 723 errors from the first PUF_EVAL on. `PH_COUNT[1]`
   was X from power-up and never cleared: DC had merged the synchronous reset into the counter logic,
   so during reset its D input was `NOT(PH_COUNT[1] OR NOT PH_COUNT[1])`. That is 0 in silicon, but X in
   a gate-level simulation that starts from X. The first PUF_EVAL used it (`last` in PF_CUT), and
   `PH_STATE` and every output became X. Fixes:
   - `rtl/periph_ctrl.v`: the pragma `// synopsys sync_set_reset "RST_N"`, which every other team RTL
     file already has. It is a comment, so the RTL behaviour does not change. With it DC maps `RST_N`
     onto the **asynchronous clear pin `CN` of all 164 flip-flops** (clearable flip-flops, about
     +59 µm² of sequential area, +50 µm² in total). So in the netlist the reset asserts without a
     clock edge, while the RTL and the team spec say synchronous. Because `RST_N` comes from the
     reset synchronizer in `digital_top`, it still releases on a clock edge (asynchronous assert,
     synchronous release, a common and safe style); recovery and removal are then checked in the
     `digital_top` APR.
   - `tb/periph_ctrl/tb_periph_ctrl.v`: a reset after the TEST_SCAN check, because the state after scan
     is undefined (the netlist has no scan flip-flops yet, so this was not the cause, but a real chip
     resets after scan as well).

   **Why the hold violations do not mean a design change.** Every violating path starts at an input
   port and has almost no logic before its end point:
   - `RST_N` goes straight into the clear pin `CN` of every flip-flop (164 paths at −0.05 ns, since
     the pragma; a removal check);
   - `ws_sensed`, `dm_sensed` and `ccu_in` go straight into `W_HOLD` / `RET_HOLD`;
   - the command inputs go into the state and control registers;
   - `m_addr[0]` → `grp_sel` is the feed-through (also LINT-29).

   The block SDC sets the input and output minimum delay to 0 with 0.05 ns hold uncertainty, an ideal
   clock and no wire load, so a direct path cannot meet the 0.05–0.06 ns it asks for. On the chip:
   - `RST_N` comes from the reset synchronizer in `digital_top`, and the command inputs come from 07's
     flip-flops; their clock-to-Q adds delay;
   - the sense amp and Group MUX data are sampled at the end of CAPTURE while SAE / EVAL are still on,
     so they do not change at that edge;
   - hold is fixed by Innovus after clock-tree synthesis in the `digital_top` APR.

   So the real hold check is the `digital_top` post-CTS / post-APR report (step 5). A realistic
   minimum input delay (for example 0.1 ns, about one clock-to-Q) would also clear most of these at
   block level; that is a proposal, the SDC is not changed.
4. When the phase counts change (section 7.5 after PEX), change the parameter defaults in
   `rtl/periph_ctrl.v`, then repeat steps 1–3.
5. **Inside the digital top** (with Jiawei):
   - check the periph_ctrl paths in the `digital_top` setup and hold reports;
   - check that the memory-side pins on its LEFT edge (`scripts/digital_top/pin_placement.tcl`) come
     in the same order and pitch as the pins of the memory macro (step B6).

#### B. Layout of the custom periphery (`final_project_lib`)

Copies are counted from the `mem_arrays` schematic that `memBuild()` builds:

| Cell | Copies | Pitch to match | Notes |
|---|---|---|---|
| `wl_buffer` | 86 (WS 32 WL + 3 control, DA 16 + 1, DM 32 + 2) | cell row height of each array | the per-row ones sit at the row ends |
| `cutb_driver` | 34 (32 CUTB rows + `WS_PREB` + `DM_PREB`) | Weight SRAM row height | size kept for the strongest drive (11/24) |
| `write_driver` | 48 (16 per array) | cell column width | BL / BLB symmetric: same off devices on both lines (PUF) |
| `bl_precharge` | 32 (WS 16, DM 16) | cell column width | |
| `sense_amp` | 32 (WS 16, DM 16) | cell column width | check the DOMEM single-ended read (open item 8) |
| `puf_pulldown` | 16 (Weight SRAM only) | Weight SRAM column width | the two NMOS mirror-symmetric |
| `weight_line_buffer` | 16 (DAMEM) | DAMEM row height | DAMEM side, split with Irene (7.3) |

1. **Get the pitches**: the cell row height and column width of the Weight SRAM (Alex), DAMEM (Irene)
   and DOMEM (`domem8t_cell`, mine). Also get the side where each array expects its WL, CUTB, BL and
   BLB pins.
2. **Agree the split** (open item 1): who draws the DAMEM-side periphery.
3. **Each cell**:
   - layout at its pitch;
   - DRC clean, LVS against the schematic;
   - PEX, then rerun its own testbench with the extracted view (sections 8–14) and the real load: one
     row of cells or one bitline plus wire, instead of 20 fF.
4. **Strips**:
   - a column strip per array (write driver, precharge, sense amp, and `puf_pulldown` for the Weight
     SRAM), one per column;
   - a row strip (WL buffer, and the CUTB driver for the Weight SRAM), one per row.

   DRC and LVS each strip.
5. **Supplies**: replace the global `VDD!` / `gnd!` with explicit `VDD_CIM` / `VSS_CIM` pins
   (open item 10, padframe page). Plan the power rails along the strips.
6. **Memory macro (`mem_arrays` layout)**:
   - place the arrays, the strips and the shared control buffers;
   - DRC and LVS of the whole macro;
   - put the interface pins on the side facing `digital_top`, in the order of `pin_placement.tcl`.
7. **Post-layout check**:
   - PEX of the macro;
   - rerun `tb_mem_ams` with the extracted `mem_arrays`, and Alex's timing table after PEX;
   - update the measurement table (7.5) and the phase counts, then go back to A4 if a count changes.
8. **Core**: Jiawei's `cim_core` = `digital_top` layout + memory macro. Then the core LVS with the
   imported `digital_top` schematic (`docs/jiawei/full_chip_sim.md` section 4).

## Summary of the custom circuits (11/13)

All are schematics in `final_project_lib`, L = 60 nm, VDD = 1 V, tested with lumped capacitors only.

| Circuit | Section | Input from periph_ctrl | Output | Transistors | Status |
|---|---|---|---|---|---|
| `wl_buffer` | 8 | `ws_wl[k]`, `da_wwl[k]`, `dm_wwl[k]`, `dm_rwl[k]` | WL | 4 | Function OK, 20 fF |
| `write_driver` | 9 | `*_wdrv_en` (WE), `m_wdata[k]` from 07 (DIN) | BL, BLB | 12 | Function OK, 20 fF; no PUF mode |
| `bl_precharge` | 10 | `ws_pre`, `dm_pre` (through an inverter) | BL, BLB | 3 | Function OK, 20 fF |
| `weight_line_buffer` | 12 | `weight_lines[k]` | Weight line to 16 DAMEM cells | 4 | Function OK, 20 fF |
| `cutb_driver` | 13, 15 | `ws_fbcut[i]` (one per row) | `CUTB<i>` to one row's FBC switches | 6 | Function OK, load `cload`; one row is 8.1 fF + wire (Alex 11/19), size kept for the strongest drive (11/24) |
| `sense_amp` | 14 | `ws_sae`, `dm_sae` | `ws_sensed[k]`, `dm_sensed[k]` | 15 | 50 mV, one polarity, 5 fF |

---

## 8. WL buffer schematic (11/11)

First custom circuit of B08. Schematic only; a first functional check, **not yet loaded or timed**.

**Circuit** (`wl_buffer`, `final_project_lib`): two inverters in series, so WL follows IN.

| Stage | PMOS (W / L) | NMOS (W / L) |
|---|---|---|
| 1: IN → X | 1 µm / 60 nm | 500 nm / 60 nm |
| 2: X → WL | 4 µm / 60 nm | 2 µm / 60 nm |

![WL buffer schematic](wl_buffer/wl_buffer.png)

**Testbench** (`tb_wl_buffer`): VDD = 1 V, IN is a 0 → 1 V pulse with 50 ps edges, WL loaded by a 20 fF capacitor.

![WL buffer testbench](wl_buffer/tb_wl_buffer.png)

**Result**: over 15 ns, WL follows IN between 0 and 1 V with no visible delay at this time scale.

![WL buffer transient](wl_buffer/tb_waveform_wl_buffer.png)

**Next (loaded and timing verification)**:
1. Replace the 20 fF capacitor with the real load: the access gates of one row (16 cells in the Weight
   SRAM, 16 per port in DOMEM) plus the wire along the row. Use an estimated capacitance until the cell
   layout gives a real number.
2. Measure IN → WL delay (50% to 50%), WL rise and fall time (10%–90%), and that WL reaches VDD.
3. Run the corners (at least SS / high temperature and FF).
4. Check the buffer height against the cell row height (pitch match) before layout.
5. Feed the WL delay into the ACCESS count (section 7.5).

---

## 9. Write driver schematic (11/12)

Second custom circuit of B08: one write driver per BL/BLB column pair. Schematic only, simulated with
20 fF lumped loads; **not yet tested against a real cell or bitline**.

**Circuit** (`write_driver`, `final_project_lib`; pins `DIN`, `WE`, `BL`, `BLB`, `VDD`, `VSS`; 12 transistors,
all L = 60 nm):

| Part | Devices | W | Function |
|---|---|---|---|
| Input inverters | `MP_DIN` / `MN_DIN`, `MP_WE` / `MN_WE` | P 1 µm, N 500 nm | Make `DIN_B` and `WE_B` |
| BL tri-state inverter | VDD → `MP_BL_DATA` (gate `DIN_B`) → `MP_BL_EN` (gate `WE_B`) → BL; BL → `MN_BL_EN` (gate `WE`) → `MN_BL_DATA` (gate `DIN_B`) → VSS | P 2 µm each, N 1 µm each | `BL = DIN` while `WE` = 1 |
| BLB tri-state inverter | Same, with the data gates on `DIN` | Same | `BLB = DIN_B` while `WE` = 1 |

With `WE` = 0 both enable devices in each stack are off, so BL and BLB float (high-Z) and the precharge
and the cell can drive them during reads.

**11/24: the stacks were swapped** so the enable transistors sit next to BL / BLB and the data
transistors next to the rails (gates swapped, the same 12 transistors and sizes). With `WE` = 0 each
bitline then sees the same off transistors whatever `DIN` is: same load on BL and BLB for the PUF,
and no `DIN` coupling into a precharged bitline. Until 11/24 the data transistors were next to
BL / BLB. Tests 1–3 below were rerun on 11/24 with the new schematic (same testbenches).

| Pin | Connects to (top level) |
|---|---|
| `WE` | `ws_wdrv_en`, `da_wdrv_en` or `dm_wdrv_en` from periph_ctrl (one line shared by the 16 columns of an array) |
| `DIN` | `m_wdata[k]` from 07, column k |
| `BL`, `BLB` | Column k bitline pair of the array |

![Write driver schematic](write_driver/write_driver.png)

### 9.1 Test 1: drive (WE = 1)

`tb_write_driver`: VDD = 1 V, `WE` = 1 V DC, `DIN` a 0 → 1 V pulse (`vpulse`: 1 ns delay, 50 ps edges,
2 ns width, 5 ns period), 20 fF on each of BL and BLB.

![Write driver testbench](write_driver/tb_write_driver.png)

**Result** (11/24, swapped stacks, same as 11/12): BL follows DIN and BLB is its complement, full 0 to
1 V swing, over 15 ns.

![Drive waveform, WE = 1](write_driver/tb_write_driver_waveform_we1.png)

### 9.2 Test 2: high-Z (WE = 0)

Same sources with `WE` = 0 V; BL is held up by 100 kΩ to VDD and BLB held down by 100 kΩ to ground
(weak keepers standing in for a precharged line), plus the 20 fF loads.

![High-Z testbench](write_driver/tb_write_driver_hi-z.png)

**Result**: the driver does not pull the lines: BL stays near 1 V and BLB near 0 V. What changes is
how much each `DIN` edge disturbs them (read off the plots):

| | 11/12: data transistors next to BL / BLB | 11/24: enable transistors next to BL / BLB |
|---|---|---|
| BL | 0.935–1.032 V, about 97 mV peak to peak | 996.8–999.9 mV, about 3 mV peak to peak |
| BLB | −27 to +50 mV, about 77 mV peak to peak | +4.3 to +10.4 mV, about 6 mV peak to peak |
| Shape | a step at every `DIN` edge, then back with τ = 100 kΩ × 20 fF = 2 ns | no step; a slow bump of about 1 ns |

- **Before**: the data transistor's drain was on the bitline, so a `DIN` edge kicked the bitline at once
  through its gate–drain capacitance.
- **Now**: the bitline only touches enable transistors whose gates (`WE` = 0, `WE_B` = 1) do not move.
  A `DIN` edge only moves the node inside the stack (`N_BL`, `P_BLB`, ...), and a little of that charge
  reaches the bitline through the off transistor. The coupling is about 15–30 times smaller.
- **Small DC offset**: BLB rests at about +4.3 mV and BL at about 998.9 mV instead of 0 / 1 V. This is
  leakage through the off transistors into the 100 kΩ keepers (with `DIN` = 0, BLB sees one off
  PMOS to VDD). A real precharge holds the bitline much harder than 100 kΩ, so this can be ignored.

![High-Z waveform, WE = 0](write_driver/tb_write_driver_waveform_hi-z_we0.png)

### 9.3 Test 3: write against the resting level, then release (DIN = 0)

`DIN` = 0 V DC; `WE` pulses high from 5 to 10 ns; same 100 kΩ keepers and 20 fF loads.

![Dynamic testbench, DIN = 0](write_driver/tb_write_driver_dynamic_din0.png)

**Result** (11/24, same as 11/12): while WE = 1 the driver pulls BL from 1 V to 0 and BLB from 0 to 1 V,
overpowering the keepers.
After WE falls it lets go and the lines return through the 100 kΩ resistors (τ = 2 ns; back at the
rails by about 20 ns). This is the behaviour periph_ctrl expects: drive during PREP, GAP, ACCESS and
RELEASE of a write, then release in RECOVER.

![Dynamic waveform, DIN = 0](write_driver/tb_write_driver_waveform_dynamic_din0.png)

### 9.4 Next

1. **Real load**: replace the 20 fF with one bitline (32 cells in the Weight SRAM, 16 in DAMEM and
   DOMEM, plus wire), and add one real cell with the WL buffer from section 8.
2. **Write check**: the cell must flip while the WL is on (ACCESS) and keep the value after the WL falls
   with the data still driven (RELEASE), across corners (SS / high temperature, FF) and mismatch.
   Feed the times into the write ACCESS and RELEASE counts (section 7.5).
3. **Measure** WE → BL delay and BL/BLB rise and fall times (10%–90%).
4. **PUF mode for the Weight SRAM copy** (proposal): BL and BLB must both go to 0 while `puf_eval` = 1,
   which this topology cannot do (BL and BLB are always complementary when enabled). One option is an
   identical NMOS pull-down on each of BL and BLB gated by `puf_eval`; they must match exactly to keep the
   BL/BLB loads symmetric (Alex's PUF requirement). Agree with Alex before drawing.
5. **Coupling**: during a read, a changing `m_wdata` coupled tens of mV into a precharged bitline
   (test 2). **Done 11/24**: each stack now has the enable transistor next to BL/BLB (its gate `WE`
   does not move during reads); test 2 now shows about 3 mV on BL and 6 mV on BLB instead of about
   97 and 77 mV.
6. **Sharing**: the `WE` → `WE_B` inverter can be one per array instead of one per column; size it for 16
   loads.

---

## 10. Bitline precharge (11/12)

**Circuit** (`bl_precharge`; pins `PRE_B`, `BL`, `BLB`, `VDD`): three PMOS, all 1 µm / 60 nm, gates on `PRE_B`.

| Device | Between | Function |
|---|---|---|
| `MP_PRE_BL` | VDD and BL | Pulls BL to VDD |
| `MP_PRE_BLB` | VDD and BLB | Pulls BLB to VDD |
| `MP_EQ` | BL and BLB | Equalizes the pair |

`PRE_B` is **active low** (0 = precharge on). periph_ctrl's `ws_pre` / `dm_pre` are active high, so one
inverter per array goes between them (open item 7).

![Precharge schematic](bl_precharge/bl_precharge.png)

**Testbench** (`tb_bl_precharge`): `PRE_B` low from 5 to 10 ns; BL and BLB each have 20 fF and a 100 kΩ
resistor to ground, so they start at 0 V and leak back down after the precharge turns off.

![Precharge testbench](bl_precharge/tb_bl_precharge.png)

**Result**: when `PRE_B` falls, BL and BLB both rise from 0 to about 1 V almost at once on this 26 ns scale
and stay there while `PRE_B` is low; after it rises they decay through the 100 kΩ (τ = 2 ns).

![Precharge waveform](bl_precharge/tb_bl_precharge_waveform.png)

**Next**: real bitline load (32 cells in the Weight SRAM, 16 in DOMEM, plus wire); measure the time to
restore and equalize after a full-swing write, which sets PREP (`[3:0]` of `T_WS_RD`, `T_DM_RD`).

---

## 11. Precharge and write driver together (11/12)

**Testbench** (`tb_bitline_ctrl`): one `bl_precharge` and one `write_driver` on the same BL/BLB pair,
20 fF on each line, no resistors. `DIN` = 0. `PRE_B` is low (precharge on) until 5 ns, high from 5 to
12 ns, low again after 12 ns. `WE` is high from 6 to 10 ns. The precharge and the write driver never
overlap, with 1 ns and 2 ns gaps, like GAP and RECOVER in periph_ctrl.

![Bitline testbench](bitline_ctrl/tb_bitline_ctrl.png)

**Result** (levels read off the plot):

| Time | Event | BL | BLB |
|---|---|---|---|
| 0–5 ns | Precharge on | 1 V | 1 V |
| 5 ns | Precharge off | Small bump to about 1.02 V (coupling from `PRE_B`) | Same |
| 6 ns | WE on, DIN = 0 | Pulled to 0 | Stays about 1 V |
| 10 ns | WE off | Floats, holds 0 | Floats, holds about 1 V |
| 12 ns | Precharge on again | Back to 1 V | Dips to about 0.86 V (equalizer shares charge with BL), then back to 1 V |

So the two circuits work on the same pair without fighting, and the precharge restores a full-swing
write.

![Bitline waveform](bitline_ctrl/tb_bitline_ctrl_waveform.png)

---

## 12. Weight-line buffer (11/13)

**Circuit** (`weight_line_buffer`; pins `W_IN`, `W_OUT`, `VDD`, `VSS`): two inverters, same sizes as the WL
buffer (stage 1 P 1 µm / N 500 nm, stage 2 P 4 µm / N 2 µm), so `W_OUT` follows `W_IN`. 16 copies, one per
DAMEM row, driven by `weight_lines[15:0]`.

![Weight-line buffer schematic](weight_line_buffer/weight_line_buffer.png)

**Testbench** (`tb_weight_line_buffer`): `W_IN` a 0 → 1 V pulse (50 ps edges, high 1 to 3 ns, 5 ns period),
20 fF on `W_OUT`.

![Weight-line buffer testbench](weight_line_buffer/tb_weight_line_buffer.png)

**Result**: `W_OUT` follows `W_IN` rail to rail with no visible delay on the 15 ns scale.

![Weight-line buffer waveform](weight_line_buffer/tb_weight_line_buffer_waveform.png)

**Next**: the real load is the compute inputs of the 16 cells in one DAMEM row plus the wire (ask Irene
for the 9T cell's input capacitance). The weight line changes only after a WS READ (CAPTURE), never
during COMPUTE, so speed matters less than for the WL; check it settles before the next COMPUTE's
ACCESS. Since the sizes match `wl_buffer`, one cell could serve both if the loads are similar.

---

## 13. CUTB driver (11/13)

**Circuit** (`cutb_driver`; pins `FBCUT`, `CUTB`, `VDD`, `VSS`): three inverters in a chain, so
`CUTB = NOT FBCUT` (`FBCUT` = 1 cuts the feedback with CUTB = 0, as periph_ctrl's `ws_fbcut[i]` expects; one driver per row since 11/16).

| Stage | PMOS | NMOS |
|---|---|---|
| 1: `FBCUT` → net6 | 1 µm | 500 nm |
| 2: net6 → net11 | 4 µm | 2 µm |
| 3: net11 → `CUTB` | 4 µm, fingers = 4 | 2 µm, fingers = 4 |

Check in the PDK whether `w` on the last stage is the total width or the width per finger.

![CUTB driver schematic](cutb_driver/cutb_driver.png)

**Testbench** (`tb_cutb_driver`): `FBCUT` high from 2 to 4 ns and from 12 to 14 ns (10 ns period);
`CUTB` loaded by a capacitor set by the ADE variable `cload` (record its value here).

![CUTB driver testbench](cutb_driver/tb_cutb_driver.png)

**Result**: `CUTB` is 1 V at rest and goes to 0 V exactly while `FBCUT` is high. The 2 ns low pulse is
longer than the about 1.4 ns Alex's PUF simulation needs; with 1-clock phases, periph_ctrl holds
the row's `ws_fbcut` bit high for PF_CUT + PF_EVAL + PF_HOLD = 15 ns.

![CUTB driver waveform](cutb_driver/tb_cutb_driver_waveform.png)

**Next**: set `cload` to the real load (gates of all 512 FBC switches plus the wire across the 32 × 16
array; get the switch size from Alex) and measure CUTB fall and rise times. CUTB is 1 whenever the chip
is in reset or scan, because periph_ctrl forces `ws_fbcut` to 0 then, so it never floats.
(11/16: CUTB is now one line per row, see section 15; this driver was sized for all 512 cells and
can shrink to about the WL buffer's size.)

---

## 14. Sense amp (11/13)

**Circuit** (`sense_amp`; pins `BL`, `BLB`, `SAE`, `DOUT`, `DOUTB`, `VDD`, `VSS`; 15 transistors): a
StrongARM-style latch.

| Part | Devices | W | Function |
|---|---|---|---|
| Input pair | `MN_IN_L` (gate BL), `MN_IN_R` (gate BLB) | 500 nm | Turn the BL/BLB difference into a current difference |
| Tail | `MN_TAIL` (gate `SAE`) | 1 µm | Starts the comparison when `SAE` rises |
| Cross-coupled latch | `MP_LAT_L/R`, `MN_LAT_L/R`; internal nodes SL, SR | P 1 µm, N 500 nm | Regenerates the small difference to full swing |
| Reset | `MP_RST_NL`, `MP_RST_NR`, `MP_RST_SL`, `MP_RST_SR` (gates `SAE`) | 500 nm | `SAE` = 0 pulls NL, NR, SL, SR to VDD |
| Output inverters | `MP_OUT`/`MN_OUT` on SL → `DOUT`, `MP_OUTB`/`MN_OUTB` on SR → `DOUTB` | P 1 µm, N 500 nm | Buffer the latch |

With `SAE` = 0 both outputs are 0. When `SAE` rises, the side with the higher bitline discharges faster:
BL > BLB gives `DOUT` = 1, BLB > BL gives `DOUTB` = 1. When `SAE` falls both outputs return to 0.

![Sense amp schematic](sense_amp/sense_amp.png)

**Testbench** (`tb_sense_amp`): BL = 1.00 V and BLB = 0.95 V DC (50 mV difference near VDD, like a
precharged pair after a short access), `SAE` high from 2 to 4 ns and 7 to 9 ns, 5 fF on each output.

![Sense amp testbench](sense_amp/tb_sense_amp.png)

**Result**: `DOUT` rises to 1 V right after each `SAE` rising edge and returns to 0 when `SAE` falls;
`DOUTB` stays at 0 with only a spike of about ±10–15 mV at the `SAE` edges.

![Sense amp waveform](sense_amp/tb_sense_amp_waveform.png)

**What this means for periph_ctrl**: the output is valid only while `SAE` is high and resets when it
falls. periph_ctrl keeps SAE on through SENSE and CAPTURE and loads `W_HOLD` / `RET_HOLD` on the clock edge
that leaves CAPTURE, while `SAE` is still high, so the timing fits; the remaining check is that `DOUT` stays
valid for the flip-flop hold time after that edge (SAE falls one clock-to-Q later). `ws_sensed[k]` /
`dm_sensed[k]` = `DOUT` if a stored 1 leaves BL high; confirm with the cell owners.

**Next**:
1. Opposite polarity (BLB > BL) and smaller differences, to find the minimum ΔV it resolves.
2. Monte Carlo for input offset; the bitline difference at the end of ACCESS must exceed it with margin.
3. Connect to a real bitline pair and check kickback (the latch disturbing BL/BLB when `SAE` fires).
4. Measure `SAE` → `DOUT` delay, which sets SENSE (`[15:12]`).
5. DOMEM: see open item 8 (single-ended read port).

---

## 15. Per-row CUTB (11/16)

**Proposal, still to be agreed with Alex.** CUTB was one line to the feedback-cut (FBC) switches of all
512 cells. It is now one line per row, decoded exactly like the wordline.

| | Before (one CUTB) | Now (`CUTB<31:0>`) |
|---|---|---|
| periph_ctrl output | `puf_fbcut` (1 bit) | `ws_fbcut[31:0]`, one-hot0, `= (is_ws && fbcut) ? (1 << m_addr) : 0` |
| Load per line | All 512 cells | One row, 16 cells (about 32 times smaller) |
| Rows cut during one PUF_EVAL | All 32 | Only the row being evaluated |
| The other 31 rows | Feedback cut for PF_CUT + PF_EVAL + PF_HOLD (15 ns with 1-clock phases): data held only on node capacitance, so longer PF phases risk drift | Feedback always connected; no dynamic hold, no limit on the PF phase lengths |
| Custom side | 1 large `cutb_driver` | 32 small inverting drivers next to the WL buffers, `CUTB<i>` = NOT `ws_fbcut[i]` |

Unchanged: the PUF phase order, `puf_eval` (one line, it drives the 16 column pull-downs), the
latency (15 clocks for PUF_EVAL including 07), and CUTB = 1 for every row in reset and scan (periph_ctrl
forces `ws_fbcut` to 0).

**Changed files (Hans's):** `rtl/periph_ctrl.v`, `tb/periph_ctrl/tb_periph_ctrl.v` (PUF model per row,
plus three new per-clock checks: one-hot0, only the addressed row, `puf_eval` only on a cut row),
`tb/periph_ctrl/ams/` (`mem_arrays.v`, `tb_mem_ams_digital.v`, SKILL: 32 `cutb_driver`, row r's `fbc8t`
on `WS_CUTB<r>`), this README and the guide's B08 page. Both testbench modes pass; the three
injected bugs listed in 4.6 are caught.

**Still needed from Alex:** agree to the change; route CUTB per row (horizontal, along the WL) in the
Weight SRAM layout; update weight-sram.js and puf.js, which still describe one CUTB / `puf_fbcut`.
