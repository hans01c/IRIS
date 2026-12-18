# B08 periph_ctrl: WL drivers, phase sequencing and memory periphery

[← IRIS overview](../../README.md) · [All reports](../README.md)

Owners: Kuan-Yu Chang, Irene Li. Last updated: 2026-12-08.

B08 sits between the CIM interface (07) and the three memories (09 Weight SRAM, 10 DAMEM with the
Group MUX, 12 DOMEM). It turns one command from 07 into a timed sequence of wordlines, enables,
precharge and sense pulses. It then captures what the memory returns. This page explains what B08
does, how it is built, how it operates, and how to design it step by step. It also records the
results so far.

> **Status (12/08).**
>
> - **Digital (`rtl/periph_ctrl.v`):** done. RTL and post-synthesis simulation PASS. Synthesized on UG
>   at 5 ns: 2,490 µm², 164 flip-flops, setup MET (+0.76 ns).
> - **Custom periphery (7 cells in `final_project_lib`):** schematics drawn; each passes a first
>   functional check with lumped loads. The whole memory with this periphery passes the
>   transistor-level AMS run (`reports/tb_mem_ams/`, `AMS PASS` on 11/22).
> - **Layout:** all 7 custom cells are drawn, and each is Calibre DRC clean and LVS correct on its
>   own (11/26–12/08, section 4, step 7).
> - **Not done yet:** PEX, real loads, corners, the strips and the memory macro.
> - Every phase duration is a 1-clock placeholder. Alex's 11/19 table shows that this is enough for
>   the Weight SRAM at schematic level.
>
> Items marked "proposal" still need team agreement. The figures in `fig/` and
> `../tb_mem_ams/fig/` are design drafts, not verified circuits.

Spec sources: `docs/cim-chip-guide/blocks/wl-driver.js` (B08), `weight-sram.js` (PUF sequence),
`damem.js` and `domem.js`. The phase table is `CIMModel.PH` / `CIMModel.CTRL` in `site/model.js`.

**Contents**

1. [What B08 does](#1-what-b08-does)
2. [Structure](#2-structure): the digital controller, the custom periphery, the ports
3. [Operation](#3-operation): commands, phases, timing parameters
4. [How to design B08](#4-how-to-design-b08): the design steps and what to check
5. [Results so far](#5-results-so-far): RTL, synthesis, each custom circuit
6. [Decisions, agreements and rules](#6-decisions-agreements-and-rules)
7. [Open items and history](#7-open-items-and-history)
8. [Files](#8-files)

---

## 1. What B08 does

![B08 overview](fig/periph_overview.png)

An SRAM cell is not a flip-flop. Every read, write and compute has to switch the precharge,
wordline, write drivers and sense amps in the right order, and hold each step long enough. B08 is
the block that does this:

- **07 hands it one command at a time.**
- **B08 switches the control lines of the right memory on a fixed clock count.**
- **It captures the read data and returns it to 07.**

No other block touches the arrays.

B08 has two halves:

| Part | Contents | Form | Where it sits |
|---|---|---|---|
| **Digital: `periph_ctrl.v`** | Phase FSM and counter, `CTRL_Q`, address decode, `W_HOLD`, `RET_HOLD`, handshake | RTL → synthesis | In `digital_top`, placed and routed with the rest of the digital logic, close to the memories (proposal) |
| **Custom periphery** | WL drivers, CUTB drivers, write drivers, precharge, sense amps, weight-line buffers, PUF pull-downs | Transistor-level schematic + hand layout | Next to each memory, pitch-matched to its cells |

`periph_ctrl.v` only decides **which** wordline and **which** enable turn on, and **when**. The
custom circuits actually drive the long wordlines and bitlines. Write data does not pass through
B08: 07's `m_wdata[15:0]` goes straight to the write drivers, and B08 only enables them.

---

## 2. Structure

### 2.1 The digital controller: `periph_ctrl.v`

![periph_ctrl FSM](fig/periph_fsm.png)

| Element | Bits | What it does |
|---|---|---|
| Command decode | — | Checks `m_target` / `m_op` / `m_addr`. An illegal command (or COMPUTE without `W_VALID`, or PUF_EVAL after `PF_LOCK`) touches no array and goes to RESP with an error, then HALT |
| `PH_STATE` | 4 | 15 states (figure above, codes in section 3.2) |
| `PH_COUNT` | CW = 4 | Clears on entry to a new phase and counts only in timed phases; when it reaches the phase's duration, the FSM moves on |
| `CTRL_Q` | 9 | `{PEVAL, FBCUT, CAP, EVAL, SAE, RWL, WWL, WDRV, PRE}`. It is looked up from the **next** state and registered, so it changes on the same clock as `PH_STATE` and cannot glitch |
| Output gating + row decode | — | Each array output = its `CTRL_Q` bit AND the target array AND the one-hot row `1 << m_addr`. Every control is also ANDed with `run = RST_N && !TEST_SCAN` |
| `W_HOLD` | 16 | Loaded at CAPTURE of a WS READ; drives `weight_lines` while `W_VALID` |
| `RET_HOLD` | 128 | Loaded at CAPTURE of a DM READ, DA COMPUTE or PUF_EVAL |
| `W_VALID` | 1 | Set by a WS READ; cleared by a WS WRITE, PUF_EVAL, an error or reset |
| `ERROR_Q` | 1 | Whether the accepted command is an error |
| `PF_LOCK` | 1 | Set after any non-PUF command is accepted, until reset |
| **Total** | **160 + CW = 164** | Matches the 164 flip-flops after synthesis |

How the outputs are formed:

```verilog
ws_wl    = (is_ws && (wwl || rwl || peval)) ? (32'd1 << m_addr) : 0;  // array + CTRL_Q + row decode
ws_fbcut = (is_ws && fbcut) ? (32'd1 << m_addr) : 0;                  // same decode: only the evaluated row
dm_rwl   = (is_dm && rwl) ? (16'd1 << m_addr[3:0]) : 0;
weight_lines = (run && W_VALID) ? W_HOLD : 0;                         // every control is ANDed with run
```

### 2.2 The custom periphery

All the cells below are in `final_project_lib`, with L = 60 nm and VDD = 1 V. Copies are counted
from the `mem_arrays` schematic that `memBuild()` builds for `tb_mem_ams`.

![Cells of the memory part, with sizes](../tb_mem_ams/fig/mem_cells.png)

| Cell | Function | Transistors | Copies (WS / DA / DM) | Driven by |
|---|---|---|---|---|
| `wl_buffer` | 2 inverters (1u/0.5u → 4u/2u); drives a WL, and also the WE / SAE lines | 4 | 86 (32 + 3 / 16 + 1 / 32 + 2) | `ws_wl[k]`, `da_wwl[k]`, `dm_wwl[k]`, `dm_rwl[k]`, `*_wdrv_en`, `*_sae`, `puf_eval` |
| `cutb_driver` | 3 inverters, inverting: `CUTB = NOT FBCUT`; also makes the active-low `PRE_B` | 6 | 34 (32 CUTB rows + `WS_PREB` + `DM_PREB`) | `ws_fbcut[i]`, `ws_pre`, `dm_pre` |
| `write_driver` | Two tri-state inverters: BL = DIN, BLB = NOT DIN while WE = 1; both float while WE = 0 | 12 | 48 (16 / 16 / 16) | `*_wdrv_en` (WE), `m_wdata[k]` (DIN) |
| `bl_precharge` | 3 PMOS 1u: pull BL and BLB to VDD and equalize while `PRE_B` = 0 | 3 | 32 (16 / – / 16) | `PRE_B` |
| `sense_amp` | StrongARM latch: DOUT = 1 if BL > BLB while SAE = 1; both outputs 0 while SAE = 0 | 15 | 32 (16 / – / 16) | `ws_sae`, `dm_sae` |
| `weight_line_buffer` | Same circuit as `wl_buffer`; drives one DAMEM row's weight line | 4 | 16 (DAMEM) | `weight_lines[k]` |
| `puf_pulldown` | Two identical `nch_mac` 480n / 60n: BL = BLB = 0 during PF_EVAL | 2 | 16 (Weight SRAM) | `puf_eval` (as `PEVAL`) |

There is no decoder on the custom side. The wordlines arrive one-hot from `periph_ctrl`, so each WL
driver is only a strong buffer.

### 2.3 Ports of `periph_ctrl` (34 ports, 446 bits)

| Group | Port | Dir | Width | Meaning |
|---|---|---|---|---|
| Global | `CLK` | in | 1 | The only chip clock |
| | `RST_N` | in | 1 | Synchronous, active-low reset |
| | `TEST_SCAN` | in | 1 | 1 = scan mode; every array control is forced to 0 |
| **07 → 08** | `m_req_valid` | in | 1 | ISSUE: a command is offered |
| | `m_target`, `m_op` | in | 2, 2 | Command (section 3.1) |
| | `m_addr` | in | 5 | Row or g |
| | `m_rsp_ready` | in | 1 | 07 takes the response |
| **08 → 07** | `m_req_ready` | out | 1 | In IDLE; can accept a command |
| | `m_idle` | out | 1 | In IDLE |
| | `m_rsp_valid`, `m_rsp_error` | out | 1, 1 | Done, and whether it failed; held in RESP |
| | `m_quiescent` | out | 1 | Every control is off; 07 takes the response only then |
| | `m_rdata` | out | 128 | Returned data (section 3.1) |
| **Weight SRAM (09)** | `ws_wl` | out | 32 | Row wordline, one-hot0 (shared by read, write and PUF) |
| | `ws_pre` | out | 1 | Bitline precharge |
| | `ws_sae` | out | 1 | Sense enable |
| | `ws_wdrv_en` | out | 1 | Write driver enable |
| | `ws_fbcut` | out | 32 | One-hot0; 1 = cut row i's feedback (`CUTB<i>` = 0); PUF_EVAL only, only the addressed row |
| | `puf_eval` | out | 1 | 1 = BL and BLB both pulled low; only while the WL row's `ws_fbcut` bit is 1 |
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

The digital (VDD_DIG) and custom (VDD_CIM) supplies are both nominally 1.0 V, so there are no level
shifters (to be confirmed with the PDK; open item 10).

---

## 3. Operation

### 3.1 Commands

07 issues a command on `m_target`, `m_op` and `m_addr`, and holds them from ISSUE until the next
command.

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
weight row has been read, and PUF_EVAL after `PF_LOCK` is set. An error touches no array. B08
returns `m_rsp_error = 1`, and once 07 accepts the response, B08 stays in HALT until `RST_N`.

| Command | Phases | Inside B08 (accept → response taken) | Including 07's REQ and RESP |
|---|---|---|---|
| READ (WS, DM) / COMPUTE | 7 | 8 | **11** |
| WRITE | 5 | 6 | **9** |
| PUF_EVAL | 4 + 7 | 12 | **15** |
| Illegal command | 0 | 1 | 4 |

(Every phase 1 clock.)

### 3.2 Phases and what is on in each

![periph_ctrl phases, clock by clock](../tb_mem_ams/fig/mem_phases.png)

| Code | Phase | Read (WS, DM) | Write | Compute (DA) | PUF_EVAL |
|---|---|---|---|---|---|
| 11 | PF_CUT | | | | FBCUT |
| 12 | PF_EVAL | | | | FBCUT, PEVAL (WL on) |
| 13 | PF_HOLD | | | | FBCUT (WL off first) |
| 14 | PF_JOIN | | | | all off (each cell resolves to 0 or 1) |
| 2 | PREP | PRE | WDRV | PRE | PRE |
| 3 | GAP | all off (separates PRE and WL) | WDRV | all off | all off |
| 4 | ACCESS | RWL | WDRV, WWL | EVAL | RWL |
| 5 | SENSE | RWL, SAE | (skipped) | EVAL | RWL, SAE |
| 6 | CAPTURE | RWL, SAE, CAP | (skipped) | EVAL, CAP | RWL, SAE, CAP |
| 7 | RELEASE | all off | WDRV (data held after the WL falls) | all off | all off |
| 8 | RECOVER | all off | all off | all off | all off |

The other states: 0 BOOT, 1 IDLE, 9 RESP, 10 HALT.

At 5 ns per clock, a READ takes 40 ns from accept to response, a WRITE 30 ns, a PUF_EVAL 60 ns and a
COMPUTE 40 ns. Between commands every control is 0. The precharge is off, so the bitlines float
(decided 11/24, section 6.1).

### 3.3 Timing parameters

All are Verilog parameters of `periph_ctrl`. Synthesis uses the defaults; after measurement, change
the defaults and resynthesize.

| Parameter | Width | Default | Meaning |
|---|---|---|---|
| `CW` | integer | 4 | Phase counter width; a phase can last up to `2^CW − 1` = 15 clocks |
| `T_WS_RD` | 24 | `24'h111111` | Weight SRAM read (also the read part of PUF_EVAL) |
| `T_WS_WR` | 24 | `24'h111111` | Weight SRAM write |
| `T_DA_WR` | 24 | `24'h111111` | DAMEM write |
| `T_DA_CP` | 24 | `24'h111111` | DAMEM compute |
| `T_DM_RD` | 24 | `24'h111111` | DOMEM read (port B) |
| `T_DM_WR` | 24 | `24'h111111` | DOMEM write (port A) |
| `T_WS_PF` | 16 | `16'h1111` | The four PUF phases before the PUF_EVAL read; **must not change after PUF enrollment** |

```
T_xx_yy = 24'h  R   L   S   A   G   P            T_WS_PF = 16'h  J   H   E   C
                │   │   │   │   │   └ [3:0]   PREP                │   │   │   └ [3:0]   PF_CUT
                │   │   │   │   └──── [7:4]   GAP                 │   │   └──── [7:4]   PF_EVAL
                │   │   │   └──────── [11:8]  ACCESS              │   └──────── [11:8]  PF_HOLD
                │   │   └──────────── [15:12] SENSE (not writes)  └──────────── [15:12] PF_JOIN
                │   └──────────────── [19:16] RELEASE
                └──────────────────── [23:20] RECOVER             CAPTURE is always 1 clock.
```

From a measured time to a clock count:

```
N = ceil( minimum time needed / Tclk ), and N × Tclk must not exceed that phase's maximum allowed time
```

Example: with Tclk = 5 ns, if sensing needs 7 ns, then SENSE = 2.

---

## 4. How to design B08

This is the design flow we follow, with the reason behind each choice and what still has to be
checked.

| Step | What | Status |
|---|---|---|
| 1 | Define the commands and phases | Done (11/10–11/11) |
| 2 | Write the RTL and a self-checking testbench | Done; PASS in Questa |
| 3 | Synthesize `periph_ctrl` | Done on UG (11/24) |
| 4 | Design each custom circuit and check it alone | Schematics done; lumped loads only |
| 5 | Measure the timing and set the phase counts | Weight SRAM from Alex (schematic); ours and DAMEM / DOMEM to do |
| 6 | Whole-memory simulation | Done: `tb_mem_ams`, `AMS PASS` at transistor level |
| 7 | Layout, extraction, re-measure | In progress: all 7 cells DRC / LVS clean (12/08); PEX, strips and macro to do |
| 8 | Integrate into `digital_top` and the memory macro | Not started |

### Step 1: define the commands and phases

The phases come from what an SRAM needs physically:

- **PREP before ACCESS.** A read needs both bitlines at VDD before the wordline opens the cell, and a
  write needs the data on the bitlines before the wordline rises.
- **GAP.** The precharge must be fully off before the wordline rises. Otherwise the precharge and
  the cell fight, and the read is disturbed.
- **SENSE, then CAPTURE.** The sense amp needs time to resolve. Its output is valid only while SAE
  is on, so the result is loaded on the clock edge that ends CAPTURE, while SAE is still high.
- **RELEASE for writes.** The data stays on the bitlines for one clock after the wordline falls, so
  the cell is not disturbed while the wordline turns off.
- **RECOVER.** All nodes settle before the next command.
- **PUF_EVAL.** First cut the row's feedback (PF_CUT), then pull both bitlines and both inner nodes
  to 0 with the WL on (PF_EVAL), then turn the WL off (PF_HOLD), and only then rejoin the loop
  (PF_JOIN). The cell then falls to the value its mismatch prefers. A normal read of the same row
  follows.

Each phase length is a parameter, so the RTL never changes when the circuits get slower or faster;
only the numbers do.

### Step 2: RTL and testbench

`tb/periph_ctrl/tb_periph_ctrl.v` is self-checking. It includes behavioural models of the arrays,
the Group MUX and the PUF. It runs with every phase at 1 clock, and with 2–3 clocks under
`+define+SLOW`.

| It checks | |
|---|---|
| Every command | Returned data, error flag and clock count |
| Memories | All 32 weight rows, 16 DAMEM rows and 16 DOMEM rows written and read back |
| Compute | Eight full U8 × S8 dot products against the direct sum |
| PUF | PUF_EVAL on all 32 rows, and `PF_LOCK` |
| Every clock | One-hot0 wordlines; one array active at a time; no precharge overlapping a wordline; `ws_fbcut` one-hot0 and only on the addressed row; `puf_eval` only while its WL row is cut; the WL off before the feedback rejoins |

On 11/16 three CUTB bugs were injected on purpose (cutting every row, cutting the wrong row,
rejoining in PF_HOLD), and the testbench caught all three.

### Step 3: synthesis

The course flow, with the scripts in `scripts/periph_ctrl/`:

1. On UG, install the files into a fresh `ece1388_digital_flow_tsmcN65` (`scripts/periph_ctrl/README.md`),
   then run `make sim_rtl`: `tb_periph_ctrl` must PASS.
2. Run `make synth` at 5 ns. Check that setup and hold slack are MET, that the constraints report has
   no violations, and record the area.
3. Run `make sim_post_synth`: the same testbench must PASS on the netlist.
4. Commit only the design-level totals (`periph_ctrl_synth/synth_summary.txt`). The raw `*.rpt` stay
   local: they list every standard cell on the timing paths with its delay, which is TSMC library
   data.
5. When the phase counts change (step 5), change the parameter defaults and repeat 1–3.

The results, including why the first netlist failed and why the hold violations do not need a
design change, are in section 5.2.

### Step 4: design each custom circuit

What each circuit has to satisfy:

| Circuit | Check |
|---|---|
| WL driver | Pulls the whole WL (16 cells + wire) fully high within ACCESS; same height as the cell row (pitch match) |
| Write driver | Overpowers the cell while the WL is on; keeps driving after the WL falls (RELEASE); floats when off, with the same load on BL and BLB (PUF) |
| PUF pull-down (Weight SRAM) | Pulls BL and BLB both to 0 within PF_EVAL; the two devices identical and mirror-symmetric |
| Precharge | Restores the bitlines to VDD and equalizes them within PREP; fully off during GAP |
| Sense amp | Resolves the bitline difference within SENSE; its output holds past the CAPTURE clock edge (hold time) |
| Weight-line buffer | Each drives 16 cells; a weight line must not change during compute |
| CUTB driver | One line per row (16 cells, about the load of a WL), height matched to the row; low long enough (simulated about 1.4 ns); 1 in normal mode, never floating |
| PUF symmetry (Alex's requirement) | Cell and array mirror-symmetric; Q / QB load mismatch ≤ 0.05 fF; any periphery load on Q needs an identical dummy on QB |

Start with **the sense amp and the WL driver**: they set the read speed. First simulate each circuit
with a lumped capacitor, then with the real load (one row of cells, or one bitline plus wire), then
at corners (SS / high temperature, FF) and with mismatch.

### Step 5: measure the timing and set the phase counts

For every phase, measure the minimum time it needs and the maximum it may last, at the worst corner.
Convert each with `N = ceil(t / Tclk)` (section 3.3).

The Weight SRAM column below comes from Alex's array timing table of 2026-11-19 (second version, with
`I_read_pk`, a write-driver width sweep, load capacitances and Monte Carlo). It is at schematic level
(no PEX), for the full 32 × 16 `weight_sram_array` with C_BL,tot ≈ 20 fF (8 fF added plus about 12 fF
of device capacitance, fitted by Alex from a `cbl` sweep, so an estimate). It uses the worst data
pattern: the target cell writes Q = 0 while the other 31 rows hold Q = 1.

The periphery in Alex's run is an ideal stand-in:

| Periphery in Alex's run | Compared with ours |
|---|---|
| Precharge: 3 × 1 µm PMOS | Same as `bl_precharge` |
| Write pull-down: 1 µm NMOS | Stronger than our `write_driver`, whose 1u + 1u series stack is about half as wide |
| PUF pull-down: 480n NMOS | Same as `puf_pulldown` |
| WL and CUTB | Ideal sources, without our buffer delays |

The corners are TT / 27 °C / 1.0 V, and TT or SS at 27 or 85 °C and 0.85 V. The slowest corner is
**SS / 0.85 V / 27 °C** (temperature inversion at low VDD), not 85 °C.

| What to measure | Phase | Parameter | Weight SRAM, worst corner (Alex 11/19) | Fits 1 clock (5 ns)? |
|---|---|---|---|---|
| Precharge restoring the bitlines to VDD | PREP | [3:0] of `T_WS_RD`, `T_DM_RD`, `T_DA_CP` | 133 ps to VDD − 10 mV, after a write or a read | Yes |
| Gap between precharge off and WL on | GAP | [7:4] | Not measured (set by our buffer delays) | — |
| WL fully on and enough bitline difference | ACCESS | [11:8] | 100 mV in 80 ps, 200 mV in 161 ps (Monte Carlo max 123 / 257 ps); read current about 18 µA (from the slope), peak 27.4 µA (`I_read_pk`) | Yes |
| Sense amp output settled | SENSE | [15:12] | Not measured (our sense amp) | — |
| Write: overpowering the cell while the WL is on | ACCESS | [11:8] of `T_WS_WR`, `T_DA_WR`, `T_DM_WR` | 32 ps with BL already at 0; 147 / 91 / 68 ps when the write driver (pull-down 300n / 600n / 1u) and the WL turn on together | Yes |
| Write: data held after the WL falls | RELEASE | [19:16] | Not measured | — |
| Nodes settled before the next command | RECOVER | [23:20] | Not measured | — |
| DAMEM compute output settled through the Group MUX | ACCESS + SENSE | `T_DA_CP` | (DAMEM, not in this table) | — |
| PF_EVAL: both bitlines and QX / QBX pulled to 0 | PF_EVAL | `T_WS_PF` [7:4] | 313 ps (QX + QBX < 1 mV) with the 480n pull-downs (Monte Carlo max 308 ps) | Yes |
| PF_HOLD | PF_HOLD | `T_WS_PF` [11:8] | Alex verified 1 or 2 clocks; enrollment and use must match | Yes, keep `16'h1111` |

**Result.** At schematic level, every Weight SRAM phase fits in 1 clock with a large margin (16 to 60
times). So `T_WS_RD`, `T_WS_WR` and `T_WS_PF` stay at their 1-clock defaults, and the RTL does not
change. 1 clock is already the shortest the RTL can give. Even if PEX tripled C_BL, Alex estimates
t_200mV at about 0.5 ns.

What the second version of the table (11/19) means for our cells:

| Alex's number (schematic, device capacitance only, no wire) | Our cell | Meaning |
|---|---|---|
| Write-driver sweep: 147 ps with a 300n pull-down, 91 ps with 600n, 68 ps with 1u (worst corner). Alex: ≥ 300n meets timing; about 600n leaves room for 2–3× C_BL after PEX | `write_driver`: two 1u NMOS in series, about 500n effective | Meets timing (about 100 ps by t ∝ 1/w, an estimate). Widening the stack to 1.2u + 1.2u would reach 600n (proposal) |
| `C_WL0` = 3.2 fF (16 cells, 32 access gates) | `wl_buffer` tested with 20 fF | Covered with margin; the wire load comes with PEX |
| `C_CUTB0` = 8.1 fF per row (about 260 fF with one global CUTB) | `cutb_driver`: last stage 4 fingers × 2u / 4u, sized for the global line | Much larger than one row needs (Alex suggests a minimum inverter or 2–4×), but kept for the strongest drive (decided 11/24); it also drives `PRE_B` |
| Monte Carlo, 50 points at SS / 0.85 V / 27 °C: t_100mV ≤ 123 ps, t_200mV ≤ 257 ps, t_pf_eval ≤ 308 ps, t_pre_w ≤ 138 ps | — | Still far below 5 ns; every phase stays at 1 clock |
| Data remanence: the PUF bit after writing 0 and after writing 1 is the same in 50 of 50 Monte Carlo points | — | **No write reset needed** before PUF_EVAL |

Still to measure or receive:

- From Alex: the whole table again after PEX (BL, WL and CUTB wire capacitance).
- On our side: the sense amp offset and the SAE timing; our own buffer delays; the GAP / SENSE /
  RELEASE / RECOVER entries; the DOMEM and DAMEM columns (`reports/domem/README.md` section 4,
  step 6).
- The 0.85 V corners assume that the periphery runs on the same 0.85 V supply as the array. If the
  Weight SRAM gets its own adjustable supply while `periph_ctrl` stays at 1.0 V, level shifters may be
  needed (open item 10).

These measurements are also the deliverable of guide B08 task 7 (Tclk and the clock count of each
phase).

### Step 6: whole-memory simulation

`tb_mem_ams` runs the `periph_ctrl` RTL with every memory and all of this periphery at transistor
level, in one Virtuoso AMS run. The results are in `reports/tb_mem_ams/README.md`.

### Step 7: layout of the custom periphery (`final_project_lib`)

1. **Get the pitches.** Get the cell row height and column width of the Weight SRAM (Alex), DAMEM
   (Irene) and DOMEM (`domem8t_cell`, Hans). Also get the side on which each array expects its WL,
   CUTB, BL and BLB pins.
2. **Agree the split** (open item 1): who draws the DAMEM-side periphery.
3. **Each cell.** Draw the layout at its pitch; make it DRC clean and LVS clean against the
   schematic. Run PEX, then rerun its own testbench (section 5.3) with the extracted view and the
   real load instead of 20 fF.
4. **Strips.** Make one column strip per array (write driver, precharge, sense amp, and
   `puf_pulldown` for the Weight SRAM; one per column) and one row strip (WL buffer, and the CUTB
   driver for the Weight SRAM; one per row). Run DRC and LVS on each strip.
5. **Supplies.** Replace the global `VDD!` / `gnd!` with explicit `VDD_CIM` / `VSS_CIM` pins (open
   item 10, padframe page). Plan the power rails along the strips.
6. **Memory macro (`mem_arrays` layout).** Place the arrays, the strips and the shared control
   buffers. Run DRC and LVS on the whole macro. Put the interface pins on the side facing
   `digital_top`, in the order of `scripts/digital_top/pin_placement.tcl`.
7. **Post-layout check.** Run PEX of the macro, rerun `tb_mem_ams` with the extracted `mem_arrays`,
   and get Alex's timing table after PEX. Update the measurement table and the phase counts, then go
   back to step 3 if a count changes.

Pitch to match, per cell:

| Cell | Copies | Pitch to match | Notes |
|---|---|---|---|
| `wl_buffer` | 86 | Cell row height of each array | The per-row ones sit at the row ends |
| `cutb_driver` | 34 | Weight SRAM row height | Size kept for the strongest drive (11/24) |
| `write_driver` | 48 | Cell column width | BL / BLB symmetric: the same off devices on both lines (PUF) |
| `bl_precharge` | 32 | Cell column width | |
| `sense_amp` | 32 | Cell column width | |
| `puf_pulldown` | 16 | Weight SRAM column width | The two NMOS mirror-symmetric |
| `weight_line_buffer` | 16 | DAMEM row height | DAMEM side, split with Irene |

#### Layout status (single cells, Calibre)

| Cell | Date | DRC | LVS (after device reduction) | PEX |
|---|---|---|---|---|
| `weight_line_buffer` | 11/26 | 0 results | CORRECT: 4 ports, 4 nets | Not yet |
| `wl_buffer` | 12/01 | 0 results | CORRECT: 4 ports, 4 nets | Not yet |
| `bl_precharge` | 12/01 | 0 results | CORRECT: 4 ports, 4 nets, 3 PMOS | Not yet |
| `write_driver` | 12/04 | 0 results | CORRECT: 6 ports, 8 nets, 12 transistors | Not yet |
| `cutb_driver` | 12/04 | 0 results | CORRECT: 4 ports, 4 nets | Not yet |
| `puf_pulldown` | 12/04 | 0 results | CORRECT: 4 ports, 4 nets, 2 NMOS | Not yet |
| `sense_amp` | 12/08 | 0 results | CORRECT: 7 ports, 12 nets, 15 transistors | Not yet |

- `cutb_driver`: the layout has 12 devices against 6 in the schematic before reduction, because each
  finger of the last stage is extracted as its own device. Calibre merges them, and the reduced
  netlists match.
- Each cell folder has the cell's Calibre DRC / LVS screenshots. The layout views below are shown at
  reduced resolution on purpose: the full-resolution screenshots show PDK device shapes and stay
  local. `bl_precharge` has no layout screenshot.
- None of these is checked yet in its strip, next to the array cells (sub-step 4).

<table>
  <tr>
    <td align="center"><img src="wl_buffer/wl_buffer_layout.png" alt="wl_buffer layout, reduced resolution" height="200"><br><code>wl_buffer</code></td>
    <td align="center"><img src="weight_line_buffer/weight_line_buffer_layout.png" alt="weight_line_buffer layout, reduced resolution" height="200"><br><code>weight_line_buffer</code></td>
    <td align="center"><img src="cutb_driver/cutb_driver_layout.png" alt="cutb_driver layout, reduced resolution" height="200"><br><code>cutb_driver</code></td>
  </tr>
  <tr>
    <td align="center"><img src="write_driver/write_driver_layout.png" alt="write_driver layout, reduced resolution" height="200"><br><code>write_driver</code></td>
    <td align="center"><img src="puf_pulldown/puf_pulldown_layout.png" alt="puf_pulldown layout, reduced resolution" width="200"><br><code>puf_pulldown</code></td>
    <td align="center"><img src="sense_amp/sense_amp_layout.png" alt="sense_amp layout, reduced resolution" height="200"><br><code>sense_amp</code></td>
  </tr>
</table>

#### PEX: what it is for, cell by cell (proposal)

PEX of one small cell is cheap once LVS is clean, and it gives the extracted view that
`tb_mem_ams` needs (sub-step 7). The numbers that matter, though, come from the load each cell
drives: a WL, a bitline or a weight line across 16 or 32 cells plus the wire. So: extract every cell
for its view, and get the timing from the row and column extractions.

| Priority | Cell | Why its parasitics matter | What to run |
|---|---|---|---|
| 1 | `sense_amp` | Internal-node capacitance sets the resolve time and the offset; an asymmetric layout adds a systematic offset. It sets SENSE | Single-cell PEX, then Monte Carlo for offset, minimum ΔV, kickback and SAE → DOUT delay (open item 7) |
| 2 | `wl_buffer` | Sets ACCESS. The load is one row of access gates plus the WL wire | Cell PEX for the view; delay from the row extraction |
| 2 | `bl_precharge`, `write_driver` | Set PREP and the write time. The load is the bitline (about 9.8 fF of wire per Weight SRAM column after Alex's PEX, against 8 fF assumed). The 3 / 6 mV coupling into a high-Z bitline may change | Cell PEX, then with the column extraction |
| 3 | `cutb_driver` | As the PRE_B driver it drives about 48 µm of gate, the heaviest net here; the per-row CUTB timing is loose | Rise and fall of PRE_B |
| 3 | `puf_pulldown` | Must pull BL and BLB to 0 within PF_EVAL; the two halves must stay symmetric | Cell PEX |
| 3 | `weight_line_buffer` | The weight line changes only after a WS READ, several phases before COMPUTE, so timing is loose | Cell PEX for the view; the DAMEM row extraction with Irene |

`periph_ctrl.v` itself has no Calibre PEX: its parasitics come from APR in `digital_top` (SPEF and
STA, step 8).

#### Metal layers (proposal, to confirm with the team)

| Layer | Used by |
|---|---|
| M1 (M2 if needed) | Inside each periphery cell |
| M2, vertical | Bitlines (Weight SRAM BL, BLB, VDD): column-periphery pins on M2 |
| M3, horizontal | Weight SRAM WL, CUTB, VSS rails: row-driver outputs on M3 |
| M4 | Weight SRAM VSS strap; DAMEM DOUT going down |
| M5 | DAMEM (it uses M1–M5) |
| M6 / M7 | Group MUX routing over DAMEM |
| M8 | `digital_top` (M1–M8 after run 6) |
| M9 / AP | Chip top only (power); M9 is not in the Innovus LEF |

So the periphery cells should stay on M1–M3, with M4 at most for straps, and leave M5 and up for
the macro routing. The `weight_line_buffer` output must use the layer of the weight line in Irene's
DAMEM cell (to ask). A cell already drawn above M4 is not wrong; move it only if it blocks the
routing above.

### Step 8: integration

- `periph_ctrl` is synthesized, but **not placed and routed on its own**. It goes into Jiawei's
  `rtl/digital_top.v`, which is synthesized and placed and routed as one block
  (`reports/digital_ctrl/full_chip_sim.md` section 2).
- Check the `periph_ctrl` paths in the `digital_top` setup and hold reports. The real hold check is
  the post-CTS / post-route report there.
- Check that the memory-side pins on the LEFT edge of `digital_top`
  (`scripts/digital_top/pin_placement.tcl`) come in the same order and pitch as the pins of the memory
  macro.
- Core: Jiawei's `cim_core` = `digital_top` layout + memory macro, then the core LVS with the imported
  `digital_top` schematic (`reports/digital_ctrl/full_chip_sim.md` section 4).

---

## 5. Results so far

### 5.1 RTL simulation

`tb_periph_ctrl` passes in Questa, with every phase at 1 clock and with `+define+SLOW` (section 4,
step 2, lists what it checks).

### 5.2 Synthesis (11/24)

Design Compiler N-2017.09, `tcbn65gplus` WC library for setup and BC for hold, 5 ns clock, zero wire
load, `constraints/periph_ctrl.sdc`. This is the second run, with the sync-reset pragma.

| Item | Result |
|---|---|
| Area | **2,489.8 µm²** (combinational 1,309.0, sequential 1,180.8); 806 cells |
| Flip-flops | **164** = 160 + CW, as counted in section 2.1 |
| Setup | **MET, worst slack +0.76 ns** (`RST_N` → `m_rdata`, input port to output port through the `m_rdata` gate) |
| Hold | **311 violations, worst −0.05 ns**, all on input-port paths (see below) |
| Power | 196 µW (184.4 µW dynamic, 11.2 µW leakage; DC's default switching activity, so only a rough figure) |
| RTL and post-synthesis simulation | **PASS** (`tb_periph_ctrl`, unit phase durations) |

**Why the first post-synthesis simulation failed.** The first netlist (2,439.7 µm², setup +0.53 ns,
154 hold violations) failed with 723 errors, starting at the first PUF_EVAL:

- `PH_COUNT[1]` was X from power-up and never cleared. DC had merged the synchronous reset into the
  counter logic, so during reset its D input was `NOT(PH_COUNT[1] OR NOT PH_COUNT[1])`. That is 0 in
  silicon, but X in a gate-level simulation that starts from X.
- The first PUF_EVAL used it (`last` in PF_CUT), and `PH_STATE` and every output became X.

Fixes:

- `rtl/periph_ctrl.v`: the pragma `// synopsys sync_set_reset "RST_N"`, which every other team RTL
  file already has. It is a comment, so the RTL behaviour does not change. With it, DC maps `RST_N`
  onto the **asynchronous clear pin `CN` of all 164 flip-flops** (about +50 µm² in total). In the
  netlist the reset therefore asserts without a clock edge, while the RTL and the team spec say
  synchronous. `RST_N` comes from the reset synchronizer in `digital_top`, so it still releases on a
  clock edge (asynchronous assert, synchronous release: a common and safe style). Recovery and removal
  are then checked in the `digital_top` APR.
- `tb/periph_ctrl/tb_periph_ctrl.v`: a reset after the TEST_SCAN check, because the state after scan
  is undefined. This was not the cause (the netlist has no scan flip-flops yet), but a real chip
  resets after scan as well.

**Why the hold violations do not mean a design change.** Every violating path starts at an input
port and has almost no logic before its end point:

- `RST_N` goes straight into the clear pin `CN` of every flip-flop (164 paths at −0.05 ns, a removal
  check);
- `ws_sensed`, `dm_sensed` and `ccu_in` go straight into `W_HOLD` / `RET_HOLD`;
- the command inputs go into the state and control registers;
- `m_addr[0]` → `grp_sel` is a feed-through (also LINT-29).

The block SDC sets the minimum input and output delay to 0 with 0.05 ns hold uncertainty, an ideal
clock and no wire load, so a direct path cannot meet the 0.05–0.06 ns it asks for. On the chip:

- `RST_N` comes from the reset synchronizer, and the command inputs come from 07's flip-flops; their
  clock-to-Q adds delay;
- the sense amp and Group MUX data are sampled at the end of CAPTURE while SAE / EVAL are still on,
  so they do not change at that edge;
- Innovus fixes hold after clock-tree synthesis in the `digital_top` APR.

A realistic minimum input delay (for example 0.1 ns, about one clock-to-Q) would clear most of these
at block level too. That is a proposal; the SDC is not changed.

### 5.3 Custom circuits (lumped loads)

| Circuit | Date | Load | Result |
|---|---|---|---|
| `wl_buffer` | 11/11; layout 12/01 | 20 fF | Function OK; layout DRC clean, LVS correct |
| `write_driver` | 11/12, rerun 11/24; layout 12/04 | 20 fF | Drive, high-Z and release OK; coupling into a high-Z bitline about 3 / 6 mV after the 11/24 swap; layout DRC clean, LVS correct |
| `bl_precharge` | 11/12; layout 12/01 | 20 fF | Function OK; layout DRC clean, LVS correct |
| `bl_precharge` + `write_driver` | 11/12 | 20 fF | Work on one pair without fighting |
| `weight_line_buffer` | 11/13; layout 11/26 | 20 fF | Function OK; layout DRC clean, LVS correct |
| `cutb_driver` | 11/13; layout 12/04 | `cload` | Function OK; layout DRC clean, LVS correct |
| `sense_amp` | 11/13; layout 12/08 | 5 fF | Resolves 50 mV, one polarity; layout DRC clean, LVS correct |
| `puf_pulldown` | 12/04 (layout) | — | No testbench yet; layout DRC clean, LVS correct |

#### `wl_buffer` (11/11)

Two inverters in series, so WL follows IN.

| Stage | PMOS (W / L) | NMOS (W / L) |
|---|---|---|
| 1: IN → X | 1 µm / 60 nm | 500 nm / 60 nm |
| 2: X → WL | 4 µm / 60 nm | 2 µm / 60 nm |

![WL buffer schematic](wl_buffer/wl_buffer.png)

**Testbench** (`tb_wl_buffer`): VDD = 1 V; IN is a 0 → 1 V pulse with 50 ps edges; WL is loaded by
20 fF.

![WL buffer testbench](wl_buffer/tb_wl_buffer.png)

**Result.** Over 15 ns, WL follows IN between 0 and 1 V with no visible delay at this time scale.

![WL buffer transient](wl_buffer/tb_waveform_wl_buffer.png)

**Next.** Replace the 20 fF with the real load: the access gates of one row (16 cells in the Weight
SRAM, 16 per port in DOMEM) plus the wire. Measure the IN → WL delay (50%–50%) and the rise and fall
times (10%–90%), and check that WL reaches VDD. Run the corners (at least SS / high temperature and
FF). Check the buffer height against the cell row height. Feed the WL delay into the ACCESS count.

#### `write_driver` (11/12; stacks swapped 11/24)

One write driver per BL / BLB column pair. Pins: `DIN`, `WE`, `BL`, `BLB`, `VDD`, `VSS`. It has 12
transistors, all with L = 60 nm.

| Part | Devices (11/24 order, from BL outwards) | W | Function |
|---|---|---|---|
| Input inverters | `MP_DIN` / `MN_DIN`, `MP_WE` / `MN_WE` | P 1 µm, N 500 nm | Make `DIN_B` and `WE_B` |
| BL tri-state inverter | BL → PMOS (gate `WE_B`) → PMOS (gate `DIN_B`) → VDD; BL → NMOS (gate `WE`) → NMOS (gate `DIN_B`) → VSS | P 2 µm each, N 1 µm each | `BL = DIN` while `WE` = 1 |
| BLB tri-state inverter | Same, with the data gates on `DIN` | Same | `BLB = DIN_B` while `WE` = 1 |

With `WE` = 0, both enable devices in each stack are off, so BL and BLB float (high-Z). The
precharge and the cell can then drive them during reads.

**11/24: the stacks were swapped.** The enable transistors now sit next to BL / BLB, and the data
transistors next to the rails (same 12 transistors and sizes, gates swapped). With `WE` = 0, each
bitline sees the same off transistors whatever `DIN` is. This gives the same load on BL and BLB for
the PUF, and no `DIN` coupling into a precharged bitline. Tests 1–3 were rerun on 11/24.

| Pin | Connects to (top level) |
|---|---|
| `WE` | `ws_wdrv_en`, `da_wdrv_en` or `dm_wdrv_en` (one line shared by the 16 columns of an array) |
| `DIN` | `m_wdata[k]` from 07, column k |
| `BL`, `BLB` | Column k bitline pair of the array |

![Write driver schematic](write_driver/write_driver.png)

**Test 1: drive (WE = 1).** `tb_write_driver`: VDD = 1 V, `WE` = 1 V DC, `DIN` a 0 → 1 V pulse (1 ns
delay, 50 ps edges, 2 ns width, 5 ns period), 20 fF on each of BL and BLB.

![Write driver testbench](write_driver/tb_write_driver.png)

Result (11/24, same as 11/12): BL follows DIN and BLB is its complement, with a full 0 to 1 V swing.

![Drive waveform, WE = 1](write_driver/tb_write_driver_waveform_we1.png)

**Test 2: high-Z (WE = 0).** The same sources with `WE` = 0 V. BL is held up by 100 kΩ to VDD and BLB
held down by 100 kΩ to ground (weak keepers standing in for a precharged line), plus the 20 fF loads.

![High-Z testbench](write_driver/tb_write_driver_hi-z.png)

Result: the driver does not pull the lines. BL stays near 1 V and BLB near 0 V. What changed with the
swap is how much each `DIN` edge disturbs them (read off the plots):

| | 11/12: data transistors next to BL / BLB | 11/24: enable transistors next to BL / BLB |
|---|---|---|
| BL | 0.935–1.032 V, about 97 mV peak to peak | 996.8–999.9 mV, about 3 mV peak to peak |
| BLB | −27 to +50 mV, about 77 mV peak to peak | +4.3 to +10.4 mV, about 6 mV peak to peak |
| Shape | A step at every `DIN` edge, then back with τ = 100 kΩ × 20 fF = 2 ns | No step; a slow bump of about 1 ns |

- **Before**, the data transistor's drain was on the bitline, so a `DIN` edge kicked the bitline at
  once through its gate–drain capacitance.
- **Now** the bitline only touches enable transistors whose gates do not move. A `DIN` edge only moves
  the node inside the stack, and a little of that charge reaches the bitline through the off
  transistor. The coupling is about 15–30 times smaller.
- **Small DC offset.** BLB rests at about +4.3 mV and BL at about 998.9 mV. This is leakage through
  the off transistors into the 100 kΩ keepers. A real precharge holds the bitline much harder than
  100 kΩ, so it can be ignored.

![High-Z waveform, WE = 0](write_driver/tb_write_driver_waveform_hi-z_we0.png)

**Test 3: write against the resting level, then release (DIN = 0).** `DIN` = 0 V DC; `WE` pulses
high from 5 to 10 ns; the same 100 kΩ keepers and 20 fF loads.

![Dynamic testbench, DIN = 0](write_driver/tb_write_driver_dynamic_din0.png)

Result (11/24, same as 11/12): while WE = 1, the driver pulls BL from 1 V to 0 and BLB from 0 to 1 V,
overpowering the keepers. After WE falls, it lets go, and the lines return through the 100 kΩ
resistors (τ = 2 ns; back at the rails by about 20 ns). This is what `periph_ctrl` expects: drive
during PREP, GAP, ACCESS and RELEASE of a write, then release in RECOVER.

![Dynamic waveform, DIN = 0](write_driver/tb_write_driver_waveform_dynamic_din0.png)

**Next.**

1. **Real load.** Replace the 20 fF with one bitline (32 cells in the Weight SRAM, 16 in DAMEM and
   DOMEM, plus wire), and add one real cell with the WL buffer.
2. **Write check.** The cell must flip while the WL is on (ACCESS) and keep the value after the WL
   falls with the data still driven (RELEASE), across corners and mismatch. Feed the times into the
   write ACCESS and RELEASE counts.
3. **Measure** the WE → BL delay and the BL / BLB rise and fall times (10%–90%).
4. **Sharing.** The `WE` → `WE_B` inverter can be one per array instead of one per column; size it
   for 16 loads.

The PUF mode (BL = BLB = 0) is not in this cell. It is the separate `puf_pulldown` (section 6.1).

#### `bl_precharge` (11/12)

Three PMOS, all 1 µm / 60 nm, gates on `PRE_B`:

| Device | Between | Function |
|---|---|---|
| `MP_PRE_BL` | VDD and BL | Pulls BL to VDD |
| `MP_PRE_BLB` | VDD and BLB | Pulls BLB to VDD |
| `MP_EQ` | BL and BLB | Equalizes the pair |

`PRE_B` is **active low** (0 = precharge on). `periph_ctrl`'s `ws_pre` / `dm_pre` are active high,
so one inverting `cutb_driver` per array sits between them.

![Precharge schematic](bl_precharge/bl_precharge.png)

**Testbench** (`tb_bl_precharge`): `PRE_B` low from 5 to 10 ns. BL and BLB each have 20 fF and a
100 kΩ resistor to ground, so they start at 0 V and leak back down after the precharge turns off.

![Precharge testbench](bl_precharge/tb_bl_precharge.png)

**Result.** When `PRE_B` falls, BL and BLB both rise from 0 to about 1 V almost at once on this 26 ns
scale, and stay there while `PRE_B` is low. After it rises, they decay through the 100 kΩ
(τ = 2 ns).

![Precharge waveform](bl_precharge/tb_bl_precharge_waveform.png)

**Next.** Use the real bitline load (32 cells in the Weight SRAM, 16 in DOMEM, plus wire). Measure
the time to restore and equalize after a full-swing write; this sets PREP (`[3:0]` of `T_WS_RD`,
`T_DM_RD`).

#### Precharge and write driver on one bitline pair (11/12)

**Testbench** (`tb_bitline_ctrl`): one `bl_precharge` and one `write_driver` on the same BL / BLB
pair, 20 fF on each line, no resistors. `DIN` = 0. `PRE_B` is low (precharge on) until 5 ns, high
from 5 to 12 ns, and low again after 12 ns. `WE` is high from 6 to 10 ns. The precharge and the write
driver never overlap, with 1 ns and 2 ns gaps, like GAP and RECOVER.

![Bitline testbench](bitline_ctrl/tb_bitline_ctrl.png)

| Time | Event | BL | BLB |
|---|---|---|---|
| 0–5 ns | Precharge on | 1 V | 1 V |
| 5 ns | Precharge off | Small bump to about 1.02 V (coupling from `PRE_B`) | Same |
| 6 ns | WE on, DIN = 0 | Pulled to 0 | Stays about 1 V |
| 10 ns | WE off | Floats, holds 0 | Floats, holds about 1 V |
| 12 ns | Precharge on again | Back to 1 V | Dips to about 0.86 V (the equalizer shares charge with BL), then back to 1 V |

So the two circuits work on the same pair without fighting, and the precharge restores a
full-swing write.

![Bitline waveform](bitline_ctrl/tb_bitline_ctrl_waveform.png)

#### `weight_line_buffer` (11/13)

Two inverters with the same sizes as the WL buffer (stage 1 P 1 µm / N 500 nm, stage 2 P 4 µm /
N 2 µm), so `W_OUT` follows `W_IN`. There are 16 copies, one per DAMEM row, driven by
`weight_lines[15:0]`.

![Weight-line buffer schematic](weight_line_buffer/weight_line_buffer.png)

**Testbench** (`tb_weight_line_buffer`): `W_IN` a 0 → 1 V pulse (50 ps edges, high from 1 to 3 ns,
5 ns period), 20 fF on `W_OUT`.

![Weight-line buffer testbench](weight_line_buffer/tb_weight_line_buffer.png)

**Result.** `W_OUT` follows `W_IN` rail to rail, with no visible delay on the 15 ns scale.

![Weight-line buffer waveform](weight_line_buffer/tb_weight_line_buffer_waveform.png)

**Layout (11/26).** DRC clean, LVS correct (section 4, step 7). Not done yet: PEX, and abutment
with the DAMEM row pitch.

**Next.** The real load is the compute inputs of the 16 cells in one DAMEM row plus the wire (ask
Irene for the 9T cell's input capacitance). The weight line changes only after a WS READ (CAPTURE),
never during COMPUTE, so speed matters less than for the WL. Check that it settles before the next
COMPUTE's ACCESS.

#### `cutb_driver` (11/13)

Three inverters in a chain, so `CUTB = NOT FBCUT`. `FBCUT` = 1 cuts the feedback (CUTB = 0), as
`ws_fbcut[i]` expects; there is one driver per row since 11/16.

| Stage | PMOS | NMOS |
|---|---|---|
| 1: `FBCUT` → net6 | 1 µm | 500 nm |
| 2: net6 → net11 | 4 µm | 2 µm |
| 3: net11 → `CUTB` | 4 µm, fingers = 4 | 2 µm, fingers = 4 |

Check in the PDK whether `w` on the last stage is the total width or the width per finger.

![CUTB driver schematic](cutb_driver/cutb_driver.png)

**Testbench** (`tb_cutb_driver`): `FBCUT` high from 2 to 4 ns and from 12 to 14 ns (10 ns period);
`CUTB` loaded by a capacitor set by the ADE variable `cload`.

![CUTB driver testbench](cutb_driver/tb_cutb_driver.png)

**Result.** `CUTB` is 1 V at rest and goes to 0 V exactly while `FBCUT` is high. The 2 ns low pulse
is longer than the about 1.4 ns that Alex's PUF simulation needs. With 1-clock phases,
`periph_ctrl` holds the row's `ws_fbcut` bit high for PF_CUT + PF_EVAL + PF_HOLD = 15 ns. CUTB is 1
whenever the chip is in reset or scan, because `periph_ctrl` forces `ws_fbcut` to 0 then, so it never
floats.

![CUTB driver waveform](cutb_driver/tb_cutb_driver_waveform.png)

**Next.** Set `cload` to one row (8.1 fF, Alex 11/19) plus wire, and measure the CUTB fall and rise
times. This driver was sized for all 512 cells and is much larger than one row needs, but it is
kept as it is (section 6.1).

#### `puf_pulldown` (12/04)

Two identical `nch_mac` 480n / 60n NMOS, `MN_BL` (BL to VSS) and `MN_BLB` (BLB to VSS), both gated by
`PEVAL`. Pins: `BL`, `BLB`, `PEVAL`, `VSS`. One per Weight SRAM column (16); `PEVAL` is
`puf_eval` through a `wl_buffer`. It makes BL = BLB = 0 in PF_EVAL (section 6.1).

![PUF pull-down schematic](puf_pulldown/puf_pulldown.png)

**Layout (12/04).** DRC clean, LVS correct (section 4, step 7).

**Next.** A testbench with one bitline pair: from the precharge level (1 V) to below 10 mV within
PF_EVAL, with the real bitline load. Keep the two devices mirror-symmetric in the column strip, so
BL and BLB see the same load (PUF).

#### `sense_amp` (11/13)

A StrongARM-style latch with 15 transistors. Pins: `BL`, `BLB`, `SAE`, `DOUT`, `DOUTB`, `VDD`,
`VSS`.

| Part | Devices | W | Function |
|---|---|---|---|
| Input pair | `MN_IN_L` (gate BL), `MN_IN_R` (gate BLB) | 500 nm | Turn the BL / BLB difference into a current difference |
| Tail | `MN_TAIL` (gate `SAE`) | 1 µm | Starts the comparison when `SAE` rises |
| Cross-coupled latch | `MP_LAT_L/R`, `MN_LAT_L/R`; internal nodes SL, SR | P 1 µm, N 500 nm | Regenerates the small difference to full swing |
| Reset | `MP_RST_NL`, `MP_RST_NR`, `MP_RST_SL`, `MP_RST_SR` (gates `SAE`) | 500 nm | `SAE` = 0 pulls NL, NR, SL, SR to VDD |
| Output inverters | `MP_OUT` / `MN_OUT` on SL → `DOUT`, `MP_OUTB` / `MN_OUTB` on SR → `DOUTB` | P 1 µm, N 500 nm | Buffer the latch |

With `SAE` = 0, both outputs are 0. When `SAE` rises, the side with the higher bitline discharges
faster (its input transistor conducts more): BL > BLB gives `DOUT` = 1, and BLB > BL gives
`DOUTB` = 1. When `SAE` falls, both
outputs return to 0. BL and BLB only drive gates, so the sense amp never pulls a bitline.

![Sense amp schematic](sense_amp/sense_amp.png)

**Testbench** (`tb_sense_amp`): BL = 1.00 V and BLB = 0.95 V DC (a 50 mV difference near VDD, like a
precharged pair after a short access); `SAE` high from 2 to 4 ns and from 7 to 9 ns; 5 fF on each
output.

![Sense amp testbench](sense_amp/tb_sense_amp.png)

**Result.** `DOUT` rises to 1 V right after each `SAE` rising edge and returns to 0 when `SAE`
falls. `DOUTB` stays at 0, with only a spike of about ±10–15 mV at the `SAE` edges.

![Sense amp waveform](sense_amp/tb_sense_amp_waveform.png)

**What this means for `periph_ctrl`.** The output is valid only while `SAE` is high. `periph_ctrl`
keeps SAE on through SENSE and CAPTURE and loads `W_HOLD` / `RET_HOLD` on the clock edge that leaves
CAPTURE, while `SAE` is still high, so the timing fits. The remaining check is that `DOUT` stays valid
for the flip-flop hold time after that edge (SAE falls one clock-to-Q later). A stored 1 leaves BL
high, so `ws_sensed[k]` / `dm_sensed[k]` = `DOUT`; this matches the cells (checked in
`mem_dump.txt`).

**Next.**

1. Opposite polarity (BLB > BL) and smaller differences, to find the minimum ΔV it resolves.
2. Monte Carlo for the input offset. The bitline difference at the end of ACCESS must exceed it with
   margin.
3. Connect it to a real bitline pair and check kickback (the latch disturbing BL / BLB when `SAE`
   fires).
4. Measure the `SAE` → `DOUT` delay, which sets SENSE (`[15:12]`).

### 5.4 Whole memory (AMS)

The transistor-level `tb_mem_ams` run of 11/22 passes (`AMS PASS` at 13.77 µs). It covers PUF_EVAL on
all 32 rows, 32 weight writes and read-backs, all 8 dot products, and 16 DOMEM writes and read-backs.
See `reports/tb_mem_ams/README.md`. That run used the write driver from before the 11/24 swap; the
rerun is open item 11.

---

## 6. Decisions, agreements and rules

### 6.1 Design decisions

| Date | Decision | Why |
|---|---|---|
| 11/16 (agreed with Alex 11/18) | **One CUTB per row** (`ws_fbcut[31:0]`, `CUTB<i>` = NOT `ws_fbcut[i]`) instead of one global `puf_fbcut` | Load per line drops from 512 cells to 16; only the evaluated row is cut, so the other 31 rows keep their feedback and never rely on a dynamic hold; no limit on the PF phase lengths |
| 11/18 | **`puf_pulldown` as a separate cell** (two identical `nch_mac` 480n / 60n, gate `PEVAL`), Weight SRAM only | The write driver cannot make BL = BLB = 0 (its outputs are always complementary when enabled). DOMEM has no PUF, so pull-downs there would only add load and leakage |
| 11/19 | **Every Weight SRAM phase stays at 1 clock** | Alex's table: every phase fits with a 16–60× margin at schematic level |
| 11/19 | **No write reset before PUF_EVAL** | Alex's Monte Carlo: no data remanence (50 of 50 points) |
| 11/24 | **Bitlines float between commands** (Weight SRAM, DOMEM) | With the WLs off, a floating bitline cannot change a cell, and every read starts with PREP: one clock (5 ns) against 133 ps needed. Keeping precharge on while idle would need it switched off before every write and PUF_EVAL. Revisit only if PEX or the sense amp margin shows too much coupling; then first try a longer PREP |
| 11/24 | **`write_driver`: enable transistors at the output** | Same load on BL and BLB whatever `DIN` is (PUF); `DIN` coupling 97 / 77 mV → 3 / 6 mV |
| 11/24 | **`cutb_driver` size kept**, and **`write_driver` NMOS kept at 1u + 1u** | Strongest drive (the CUTB driver also drives `PRE_B`); ≥ 300n is enough for writes; revisit after PEX |
| 11/24 | **Sync-reset pragma** in `periph_ctrl.v` | Without it, the gate-level simulation fails from X (section 5.2) |

Per-row CUTB in detail:

| | Before (one CUTB) | Now (`CUTB<31:0>`) |
|---|---|---|
| `periph_ctrl` output | `puf_fbcut` (1 bit) | `ws_fbcut[31:0]`, one-hot0, `= (is_ws && fbcut) ? (1 << m_addr) : 0` |
| Load per line | All 512 cells | One row, 16 cells (about 32 times smaller) |
| Rows cut during one PUF_EVAL | All 32 | Only the row being evaluated |
| The other 31 rows | Feedback cut for 15 ns: data held only on node capacitance | Feedback always connected |
| Custom side | One large `cutb_driver` | 32 inverting drivers next to the WL buffers |

Unchanged: the PUF phase order, `puf_eval` (one line), the latency (15 clocks for PUF_EVAL including
07), and CUTB = 1 for every row in reset and scan.

### 6.2 Agreements with other blocks

| With | Agreement |
|---|---|
| 07 CIM interface (Ana) | One command at a time; command fields held from ISSUE to the next command; the response is taken only while `m_quiescent` |
| 09 Weight SRAM (Alex) | `ws_sensed` valid only during SAE; PUF sequence as in `weight-sram.js`; BL = BLB = 0 through `puf_pulldown`; one CUTB per row, routed horizontally along the WL in the cell layout |
| 10 DAMEM, Group MUX (Irene, Ana) | Cells output A AND W; the inverting Group MUX gives NAND bytes; `ccu_in` valid only during `da_eval` |
| 12 DOMEM (Hans) | Port A writes, port B reads, never at the same time; each result takes two rows (low 16, high 16) |
| Digital top (Jiawei; proposal) | `periph_ctrl` sits close to the memories, so the WL decode, weight lines and the 128-bit `ccu_in` stay short |

### 6.3 Rules

1. One command at a time; one array active at a time; wordlines one-hot0.
2. Precharge and wordline never on together (GAP).
3. Read data is captured before cleanup: on the edge that ends CAPTURE, while SAE / EVAL are still
   on.
4. PUF_EVAL only before any other command (`PF_LOCK`). `T_WS_PF` must not change after enrollment.
5. An error touches no array; after an error response, only `RST_N` leaves HALT.
6. Reset and scan force every array control to 0 (CUTB to 1).

---

## 7. Open items and history

### Open items

1. **B08 split**: who builds which custom circuits, after merging Irene's wl-driver and Hans's
   pulse-gen. Suggested (proposal): Hans takes the DOMEM and Weight SRAM periphery; Irene takes the
   DAMEM side (write WL drivers, write drivers, the 16 weight-line buffers); Alex supplies the Weight
   SRAM pitch and the Q / QB load requirement and verifies the PUF sequence.
2. **PUF_EVAL phase order** is Ana's proposal (the guide says "Hans and Irene to confirm").
3. **Phase durations** after PEX, with our buffer and sense amp delays, and the DOMEM / DAMEM numbers
   (section 4, step 5).
4. **Whether DAMEM compute needs a precharge**: depends on the 9T cell's compute path (`da_pre` is
   kept for now).
5. **Digital top**: where `periph_ctrl` sits in it (proposal).
6. **Write-driver width**: 1.2u + 1.2u NMOS would reach Alex's 600n (proposal); decide after PEX.
7. **Sense amp**: minimum ΔV, offset (Monte Carlo), kickback and SAE → DOUT delay (section 5.3).
8. **Alex's pages**: `weight-sram.js` / `puf.js` may still describe one CUTB / `puf_fbcut`.
9. **Hold at block level**: a realistic minimum input delay in the SDC (proposal); the real check is
   the `digital_top` report.
10. **Supplies**: VDD_DIG and VDD_CIM are both 1.0 V, so no level shifters; confirm with the PDK, and
    revisit if the Weight SRAM gets its own 0.85 V supply.
11. **Rerun `tb_mem_ams`** with the 11/24 `write_driver` (`reports/tb_mem_ams/README.md`).
12. **Layout** of every custom cell (section 4, step 7). DRC clean and LVS correct: `weight_line_buffer`
    (11/26), `wl_buffer`, `bl_precharge` (12/01), `write_driver`, `cutb_driver`, `puf_pulldown` (12/04),
    `sense_amp` (12/08). Still to do: PEX of each cell, the strips and the macro.
13. **Metal layers** for the periphery (section 4, step 7, proposal), and the weight-line layer in
    the DAMEM cell (Irene).

### History

| Date | Item |
|---|---|
| 11/10 | `periph_ctrl.v` RTL and testbench; pass in Questa |
| 11/11 | PUF_EVAL (guide B08 tasks 1 and 2); `wl_buffer` schematic |
| 11/12 | `write_driver`, `bl_precharge`, and both on one bitline pair |
| 11/13 | `weight_line_buffer`, `cutb_driver`, `sense_amp` |
| 11/16 | Per-row CUTB in the RTL and both testbenches (proposal) |
| 11/17 | Whole memory in `tb_mem_ams`; ideal run `AMS PASS` |
| 11/18 | Alex agrees: per-row CUTB, `puf_pulldown` spec, final `wfbc` / `wpg` |
| 11/19 | Alex's Weight SRAM timing table (two versions): every phase fits in 1 clock |
| 11/22 | `tb_mem_ams` at transistor level: `AMS PASS` |
| 11/24 | Synthesis on UG (2,490 µm², +0.76 ns) with the sync-reset pragma; `write_driver` stacks swapped; bitlines float while idle |
| 11/26 | `weight_line_buffer` layout: Calibre DRC clean, LVS correct |
| 12/01 | `wl_buffer` and `bl_precharge` layouts: DRC clean, LVS correct |
| 12/04 | `write_driver`, `cutb_driver` and `puf_pulldown` layouts: DRC clean, LVS correct; `puf_pulldown` schematic |
| 12/08 | `sense_amp` layout: DRC clean, LVS correct; all 7 cells now have a layout |

---

## 8. Files

| Repo file | Contents |
|---|---|
| `rtl/periph_ctrl.v` | B08 control RTL (synchronous reset; 7 commands including PUF_EVAL) |
| `tb/periph_ctrl/tb_periph_ctrl.v` | Self-checking testbench with array, Group MUX and PUF models |
| `tb/periph_ctrl/ams/` | Whole-memory AMS testbench (`reports/tb_mem_ams/`) |
| `constraints/periph_ctrl.sdc` | Timing constraints: 5 ns, I/O budget 30% (placeholder) |
| `scripts/periph_ctrl/` | Course-flow files: `rtl.f`, `sim_rtl.f`, `sim_post_synth.f`, `setup.csh`, `install.sh` (steps in its README) |
| `reports/periph_ctrl/README.md` | This page |
| `reports/periph_ctrl/fig/` | `periph_overview` and `periph_fsm` (`render.cjs` draws the SVG and PNG; run `node render.cjs`, which needs `sharp`, or set `CIM_NODE_MODULES`) |
| `reports/periph_ctrl/periph_ctrl_synth/synth_summary.txt` | Synthesis of 11/24: design-level totals only |
| `reports/periph_ctrl/<cell>/*.png` | Schematic, testbench and waveform of each custom circuit (section 5.3), Calibre DRC / LVS screenshots, and a reduced-resolution layout view (`*_layout.png`; the full-resolution layout screenshots stay local) |
| `reports/tb_mem_ams/fig/` | `mem_system`, `mem_phases`, `mem_cells`, `mem_timeline` (used above) |

The Cadence views live in `final_project_lib` on EECG, not in git. `periph_ctrl` has no block-level
APR: it is placed and routed with the whole `digital_top`.
