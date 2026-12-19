# B09 Weight SRAM 32 × 16 (weight memory and SRAM PUF)

[← IRIS overview](../../README.md) · [All reports](../README.md)

Owner: Shenghao Jin (cell, array, macro verification). Periphery circuits: Kuan-Yu Chang (B08);
periphery layout and macro builder: Ana Liu. Last updated: 2026-12-14.

The Weight SRAM stores the 512 weight bits of one job and, at power-up, doubles as the chip's SRAM
PUF: the same 512 cells give the 128-bit key. This page explains what the block does, how it is
built, how it operates, how it was designed and verified, and where every result is.

> **Status (12/14).** The `fbc8t` cell, the 32 × 16 array and the full macro `ws_macro` (array +
> periphery, 87.8 × 123 µm, 102 pins) are laid out, **DRC clean and LVS correct**. The extracted
> macro (R + C + CC) passes read, write, PUF evaluation and sense-amp readout at 6 corners and in
> Monte Carlo; PUF uniformity is 48.9 % after extraction. Every phase fits in 1 clock (5 ns) with a
> margin of at least 7×. The LEF (with M7 OBS), GDS and C + CC netlist were handed to Ana for APR on
> 12/14.
>
> **Constraint found 12/14:** at FF / 1.0 V / 85 °C, 4.1 % of PUF bits lean toward the old data
> (data remanence). The PUF is therefore evaluated **only after power-up, before any weight write**.
> Write Reset is future work.
>
> **Not done yet:** full-chip APR, DRC / LVS and PPA with the new macro (Ana); full-macro pattern
> tests (all 32 rows, checkerboard, walking bit).
>
> Most `results_*.md` and `setup/*.md` pages are in Chinese with English technical terms; this page
> is the English summary.

Spec sources: `docs/cim-chip-guide/blocks/weight-sram.js` (B09), `puf.js`, `wl-driver.js` (B08,
which runs the Weight SRAM), `cim-interface.js` (07), and the papers: GPCIM (Ju et al., JSSC 2025)
for the CIM datapath and Ashok et al. (JSSC 2025, Fig. 7) for the feedback-cut 8T PUF cell.

**Contents**

1. [What the Weight SRAM does](#1-what-the-weight-sram-does)
2. [Structure](#2-structure): cell, array, macro, interface
3. [Operation](#3-operation): write, read, PUF evaluation
4. [How the Weight SRAM was designed](#4-how-the-weight-sram-was-designed): design steps and checks
5. [Results](#5-results)
6. [Rules and agreements with other blocks](#6-rules-and-agreements-with-other-blocks)
7. [Open items and history](#7-open-items-and-history)
8. [Files](#8-files)

---

## 1. What the Weight SRAM does

- **Weight memory.** Stores four output channels × 16 signed 8-bit weights = 512 bits, as bit
  planes: row `8j + q` (j = channel 0–3, q = bit 0–7) holds bit q of the 16 weights of channel j,
  so word bit k = `(W[j,k] >> q) & 1`. One row read gives exactly the 16 weight lines the compute
  path needs. The 32 rows hold the whole working set.
- **SRAM PUF.** At power-up, each row is evaluated once in PUF mode. Device mismatch decides whether
  each cell falls to 0 or 1, and `puf_ctrl` turns the 512 raw bits (after enrollment masking and a
  3× repetition code) into the 128-bit Ascon key. The key never leaves the chip.
- **Write path.** Weights arrive encrypted. Ascon (Ana) decrypts and checks the tag, then 07 writes
  the plaintext row by row: `m_wdata[15:0]` → write drivers. If the tag fails, the weights are
  zeroized.
- **Read path.** Sense amps → `ws_sensed[15:0]` → 08 `W_HOLD` (weights) or `RET_HOLD[15:0]` (PUF
  bits, which never reach `W_HOLD`).
- **Control.** Every access is one command from 07, run as a phase sequence by 08 (`periph_ctrl`).
  The macro has no FSM, no address register and no clock; the 5 → 32 row decode is in 08.

---

## 2. Structure

Three levels: the `fbc8t` cell, the 32 × 16 array, and `ws_macro` (array + periphery).

### 2.1 The cell: `fbc8t` (feedback-cut 8T, Ashok Fig. 7)

A 6T latch whose two inverters are joined through two extra NMOS (the feedback-cut, FBC,
transistors). In normal SRAM mode CUTB = 1 and the cell behaves like a 6T cell. In PUF mode
CUTB = 0 splits the latch into two independent inverters, so both internal nodes can be discharged
and then released together.

| Transistors | Type, W / L | Connection |
|---|---|---|
| M0, M3 | nch 300n / 60n | pull-down (PD) |
| M1, M2 | pch 120n / 60n | pull-up (PU) |
| M4, M5 | nch 400n / 60n | FBC: Q ↔ QX, QB ↔ QBX, gate CUTB |
| M7, M6 | nch 120n / 60n | access: BL ↔ QX, BLB ↔ QBX, gate WL |

| Item | Value |
|---|---|
| Lines per row | 2: WL, CUTB (one CUTB per row since 11/18) |
| Lines per column | 1 pair: BL / BLB |
| Layout | 3.325 × 2.68 µm = 8.91 µm²; right half = left half rotated 180° (keeps QX / QBX symmetric) |

Cadence schematic (`SJ_1388_final_project/fbc8t`):

![fbc8t schematic](fbc8t/fbc8t.png)

**Why this cell.** A plain 6T power-up PUF needs a supply cycle per evaluation and its data cannot
be wiped on demand. The FBC cell evaluates one row at a time under normal VDD, uses the same array
for weights and key, and the paper gives a measured reference. Cost: 2 extra transistors and one
extra line per row.

**Why 400n / 120n.** The first sizing (FBC 200n, access 150n) had only 119 mV read SNM. Widening the
FBC and narrowing the access device (11/01 sweep) gives read SNM 161.9 mV (6T baseline 161.8 mV),
write margin 446 mV, hold SNM 333 mV, with PUF uniformity unchanged (`../puf/results_stage_F.md`,
`../puf/results_stage_B_resize.md`).

**QBX balancing stub (12/05).** After PEX, WL coupled 60.9 aF into QX but only 44.5 aF into QBX, and
PUF uniformity fell to 45.8 %. A 0.15 µm stub on QBX near the WL balances the coupling (difference
0.7 aF) and brings uniformity back to 51.6 % (`../puf/results_stage_PEX.md`).

Final layout (12/05, with the QBX stub). Shown layers: OD, PO, CO, M1–M4 and vias; well, implant and
LVS-marker layers are hidden. Labels added after export. The 11/24 intermediate layout and the 2 × 2
abutment check are in `fig/`.

![fbc8t layout](fbc8t/fbc8t_layout.png)

### 2.2 The array: `weight_sram_row16` → `weight_sram_array`

| Level | Contents |
|---|---|
| `fbc8t` | The cell; sizes fixed in the cell (a `fbc8t_param` copy exists for sweeps) |
| `weight_sram_row16` | `I0<15:0>`: 16 cells sharing WL and CUTB |
| `weight_sram_array` | `I0<31:0>`: 32 rows; buses `WL<31:0>`, `CUTB<31:0>`, `BL<15:0>`, `BLB<15:0>` |
| Total | 512 cells × 8 = 4,096 transistors; 64 row lines, 32 bitlines |
| Layout | 53.2 × 86.46 µm including the top / bottom VDD strips (about 0.0046 mm²; 86.36 µm in the 12/08 PEX run); DRC / LVS clean 12/05 |

Both levels are single iterated instances. In the row, `I0<15:0>` of `fbc8t` share the scalar `WL`
and `CUTB`, and cell c gets `BL<c>` / `BLB<c>`. In the array, `I0<31:0>` of `weight_sram_row16` take
`WL<31:0>` and `CUTB<31:0>` on their scalar pins, so instance i gets row i's lines, while `BL<15:0>`
and `BLB<15:0>` are shared by all 32 rows.

| Row of 16 cells (`weight_sram_row16`) | 32 × 16 array (`weight_sram_array`) |
|---|---|
| ![weight_sram_row16](weight_sram_array/weight_sram_row16.png) | ![weight_sram_array](weight_sram_array/weight_sram_array.png) |

Metal: BL, BLB and VDD on vertical M2; WL, CUTB and the VSS rails on horizontal M3; a vertical M4 VSS
strap per cell makes a VSS mesh. BL and BLB of one column are shielded by the VDD M2 between them.

Array layout (labels added after export):

![weight_sram_array layout](weight_sram_array/weight_sram_array_layout.png)

Lower-left corner: the cells abut with no gap, WL and CUTB run across each row on M3, BL and BLB run
down each column on M2, and the bottom VDD M3 strip sits below row 0.

![weight_sram_array 3x3 corner](weight_sram_array/weight_sram_array_3x3.png)

### 2.3 The macro: `ws_macro`

Generated with Ana's macro builder (`scripts/weight_sram/ws_macro/`, step 2 of her full-chip flow)
from the `AL_periph` periphery cells, which follow Hans's B08 schematics and sizes.

![ws_macro block diagram](fig/ws_macro_block.png)

The Cadence schematic of `ws_macro` is generated by the builder (133 instances joined by net labels,
no wires), so it is not shown; the block diagram above has the same content.

Layout (labels added after export): the array sits at the upper right, the 32 row-driver pairs are
staggered in two columns on its left, and the column periphery is stacked below it, with the four
control drivers at the lower left.

![ws_macro layout](ws_macro/ws_macro_layout.png)

| Element | Count | Role |
|---|---|---|
| `weight_sram_array` | 1 | 32 × 16 `fbc8t` |
| `wl_buffer` (rows) | 32 | `ws_wl<r>` → `wl<r>`; non-inverting, 2 stages |
| `cutb_driver` (rows) | 32 | `ws_fbcut<r>` → `cutb<r>`; **inverting**, so CUTB = 1 whenever `ws_fbcut` = 0 |
| `bl_precharge` | 16 | 3 PMOS 1 µm: precharge and equalize BL / BLB while `preb` = 0 |
| `write_driver` | 16 | Tri-state: `m_wdata<c>` = 0 → BL = 0 (writes Q = 0); = 1 → BLB = 0; floats while WE = 0 |
| `sense_amp` | 16 | StrongARM latch; output resets to 0 while SAE = 0; `ws_sensed<c>` = Q |
| `puf_pulldown` | 16 | Two identical NMOS 480n / 60n: BL = BLB = 0 while `peval` = 1 |
| PRE, PEVAL, WE, SAE drivers | 4 | `ws_pre` → `preb` (inverting), `puf_eval` → `peval`, `ws_wdrv_en` → `we`, `ws_sae` → `sae` |

| Item | Value |
|---|---|
| Size | 87.8 × 123.0 µm (LEF prBoundary) |
| Pins | 102 |
| Instances | 133; PEX netlist has 6,512 devices |
| Placement in the core | R180, lower left (Ana's floorplan) |
| Checks | Calibre DRC clean, LVS correct (12/10) |

### 2.4 Interface

Names follow `rtl/periph_ctrl.v` and the macro symbol.

| Signal | Width | From → to | Meaning |
|---|---|---|---|
| `ws_wl` | 32 | 08 → WS | Row wordline, one-hot0 (read, write or PUF eval) |
| `ws_fbcut` | 32 | 08 → WS | 1 = cut row i's feedback (CUTB<i> = 0); PUF_EVAL only, one-hot0 |
| `ws_pre` | 1 | 08 → WS | 1 = precharge and equalize BL / BLB |
| `ws_wdrv_en` | 1 | 08 → WS | Write drivers on |
| `puf_eval` | 1 | 08 → WS | 1 = PUF pull-downs pull BL and BLB to 0; only with that row cut |
| `ws_sae` | 1 | 08 → WS | Sense enable |
| `m_wdata` | 16 | 07 → WS | Write data, wired straight to the write drivers at the top level |
| `ws_sensed` | 16 | WS → 08 | Sense output, valid while `ws_sae` = 1 |
| VDD, VSS | — | — | One supply pair for the array and the periphery |

---

## 3. Operation

The macro sees three commands, all from 07 through 08. They never overlap.

| Command | Phases in 08 | Phases |
|---|---|---|
| WS WRITE (target `00`, op `01`) | PREP → GAP → ACCESS → RELEASE → RECOVER | 5 |
| WS READ (target `00`, op `00`) | PREP → GAP → ACCESS → SENSE → CAPTURE → RELEASE → RECOVER | 7 |
| PUF_EVAL (target `00`, op `11`) | PF_CUT → PF_EVAL → PF_HOLD → PF_JOIN, then the 7 READ phases | 11 |

Every phase is 1 clock (5 ns at 200 MHz) by default: `T_WS_WR`, `T_WS_RD` = `24'h111111`,
`T_WS_PF` = `16'h1111`.

### Which controls are on in each phase

| Phase | WRITE | READ | Why |
|---|---|---|---|
| PREP | `ws_wdrv_en` | `ws_pre` | Data onto BL / BLB; or BL / BLB to VDD |
| GAP | `ws_wdrv_en` | all off | Precharge off before the WL rises |
| ACCESS | `ws_wdrv_en`, `ws_wl[row]` | `ws_wl[row]` | The cell flips; or one bitline starts to discharge |
| SENSE | — | `ws_wl[row]`, `ws_sae` | Sense amp resolves |
| CAPTURE | — | `ws_wl[row]`, `ws_sae` | 08 loads `ws_sensed` on the edge that ends this phase |
| RELEASE | `ws_wdrv_en` | all off | Data stays on after the WL falls |
| RECOVER | all off | all off | Nodes settle |

| PUF phase | Controls on | What happens in the cell |
|---|---|---|
| PF_CUT | `ws_fbcut[row]` | CUTB<row> = 0: the two inverters are separated |
| PF_EVAL | `ws_fbcut[row]`, `puf_eval` (WL on) | BL = BLB = 0 discharge QX and QBX to about 0 V; Q and QB both go high; the old data is wiped |
| PF_HOLD | `ws_fbcut[row]` | WL off first, while the feedback is still cut |
| PF_JOIN | all off | CUTB returns to 1; the latch closes and mismatch decides 0 or 1 (about 80 ps after the rejoin: single-cell schematic, mean $t_{res}$ 2.478 ns minus the 2.4 ns rejoin) |
| READ phases | as above | The 16 PUF bits go to `RET_HOLD[15:0]` |

Between commands every control is 0: the precharge is off and the bitlines float.

### Why 1 clock per phase is enough (post-PEX)

| Window | Array PEX, worst of 5 corners (12/09) | `ws_macro` PEX (12/10–12/14) |
|---|---|---|
| Write (`t_write`) | 92 ps | 136 ps (TT, includes the WE buffer) |
| Precharge (`t_pre_w`) | 158 ps | 403 ps (TT, includes the 3-stage PRE driver) |
| BL difference 200 mV (`t_200mV`) | 192 ps | 90.6 ps to 200 mV (TT); SA fires correctly at SS / 0.85 V |
| PUF pre-discharge (`t_pf_eval`) | 359 ps (SS / 0.85 V / 85 °C) | 701–711 ps (TT) |
| Sense amp (`t_sa`) | — | 243 ps at SAE 7.4 ns; worst 254 ps (SAE 7.2 ns, MC), both SS / 0.85 V / 27 °C |

The smallest margin is about 7× (PUF pre-discharge in the macro).

---

## 4. How the Weight SRAM was designed

| Step | What | Status | Main file |
|---|---|---|---|
| 1 | Pin down the job: 512 weight bits, 32 × 16, PUF on the same cells | Done (10/30) | guide `weight-sram.js` |
| 2 | Choose the cell: FBC 8T (Ashok Fig. 7) | Done (10/31) | `../puf/README.md` |
| 3 | Size the cell and prove margins (SNM, write margin, process corners) | Done (11/01, 11/17) | `../puf/results_stage_F.md`, `results_stage_P.md` |
| 4 | Prove the PUF on one cell: uniformity, noise, V / T corners, enrollment, PF_HOLD | Done (11/02–11/17) | `../puf/` stages B–G, T |
| 5 | Array simulation with stand-in periphery; timing table for 08; remanence MC | Done (11/19) | `results_array_nominal.md`, `results_corner_timing.md`, `results_mc_remanence.md` |
| 6 | Cell layout, 2 × 2 abutment, PEX; PUF reruns on the extracted cell | Done (11/24–12/06) | `results_layout_pex.md`, `../puf/results_stage_PEX.md` |
| 7 | Array layout and PEX; post-PEX timing, energy, leakage | Done (12/05–12/10) | `results_array_pex.md`, `results_array_pex_timing_power.md` |
| 8 | Macro (array + periphery): DRC / LVS, PEX, PUF uniformity MC | Done (12/10) | `results_ws_macro_pex.md` |
| 9 | Sense-amp readout at corners and MC; remanence at FF / 85 °C | Done (12/13–12/14) | `results_ws_macro_sa.md` |
| 10 | LEF, GDS and C + CC netlist for APR | Handed to Ana (12/14) | `ws_macro_handoff.md` |

### Step 2–3: cell and sizing

The FBC cell is a 6T cell in normal mode, so the usual 6T checks apply, plus the effect of the FBC
devices in series with the feedback:

- **Read stability.** During a read, the 0-side QX node rises through the divider formed by the
  access NMOS (to a bitline at VDD) and the FBC + pull-down path. A wider FBC (400n) lowers that
  path's resistance, so the bump is smaller.
- **Writability.** The access device pulls the inverter input (QX / QBX) directly, without the FBC
  in the path, so the cell is easy to write. A narrower access device (120n) helps read SNM and
  costs some write margin (484 → 446 mV), still above the 6T baseline (361 mV).
- **Corners.** Worst read SNM 100.2 mV (FS / 0.9 V / 85 °C, 6T 100.6), worst hold SNM 289.5 mV (FF),
  worst write margin 390.8 mV (SS).

### Step 4: single-cell PUF

All Monte Carlo runs use mismatch only, 1,000 points, LDS sampling, seed 12345, so cells can be
compared run by run. Uniformity 48.8 %, raw BER 1.4 % under transient noise (1.08 % post-PEX), all V / T corners pass;
enrollment (3 reads at 1.0 V + 1 each at 0.85 / 1.15 V, mask any disagreement) gives a per-bit error
of $1.8\times10^{-4}$ and, with a 3× repetition code,

$$P_{fail}=1-(1-p_{bit})^{128},\qquad p_{bit}=3p^2(1-p)+p^3,$$

about $10^{-5}$ (post-PEX $1.1\times10^{-5}$). Details in `../puf/README.md`.

### Step 5: array and timing for 08

Before the real periphery existed, each column had a stand-in `ws_colio` (3 × 1 µm PMOS precharge,
write pull-downs, 480n PUF pull-downs) and an extra 8 fF per bitline for the wire. The target cell
sat in row 0, with the other 31 rows holding the opposite data (worst case). The worst corner is
SS / 0.85 V / 27 °C (temperature inversion). The timing table went to 08 as
`results_corner_timing.md`; §9 is the post-PEX version that 08 uses.

### Step 6–9: layout, extraction and the macro

1. Cell layout, DRC / LVS, 2 × 2 abutment, PEX; check the QX / QBX symmetry (PUF tolerance about
   0.05 fF, stage C).
2. PUF stages B, D, E, G rerun on the calibre view. This found the WL coupling asymmetry; fixed with
   the QBX stub.
3. Array layout and PEX: bitline total about 22 fF, WL about 18 fF and CUTB about 20 fF per row
   with wire. WL–CUTB coupling 2.7 fF per row, so the WL driver must hold 0 during the PUF.
4. Macro from Ana's builder; PEX with case-sensitive rules (`setup/pex_case.rules`), otherwise the
   lower-case control pins float in the calibre view.
5. Macro tests: PUF uniformity MC (800 cells), then the real sense amps at 6 corners and in MC, then
   the FF / 85 °C remanence check.

DRC / LVS: the cell, the 2 × 2 abutment, the 32 × 16 array and `ws_macro` are all Calibre DRC clean
and LVS correct; the reports stay on EECG because they contain TSMC rule content, so no screenshots
are included.

---

## 5. Results

### Macro testbench (`ws_macro_tb`)

The extracted `ws_macro` (calibre view, instance `IARR`) is driven by ideal sources; every timed
source is a `vpwl`. Row 0 is the target: `ws_wl<0>` = `WL0` and `ws_fbcut<0>` = `FBCUT0`, while rows
1–31 get `WLR` and `FBCUTR`: `WLR` pulses once (1.1–2.8 ns) to write the opposite data into rows 1–31,
and `FBCUTR` stays 0, so their CUTB stays 1. `m_wdata<15:0>` =
`<*8>(D1,WDLB)`: odd columns write 1 (`D1` = VDD), even columns follow `WDLB`, so row 0 holds
alternating 0 / 1. `PRE`, `WDL`, `PFEV` and `SAE` drive `ws_pre`, `ws_wdrv_en`, `puf_eval` and
`ws_sae`; `SENSED<15:0>` is the sense-amp output. One run covers writes to row 0, a read, a PUF evaluation and the read after it (SAE pulses at about
7.4 ns and 32.3 ns).
Settings and outputs: `setup/ws_macro_flow_and_tb.md` §7 and `setup/ws_macro_outputs_all.csv`.

![ws_macro_tb schematic](ws_macro/ws_macro_tb.png)

Nominal run of the sense-amp verification version of the tb (12/13–12/14; extracted macro, TT / 27 °C /
1.0 V). Row 0 holds alternating data, so rows 1–31 (all Q = 1) hold the opposite data only in the even
columns; the 12/10 version wrote row 0 all 0, opposite in every column. Timing is measured on the
internal `wl<0>`, which lags the `ws_wl<0>` pin by the `wl_buffer` delay. Phase bands and labels were added after export; blue
is the true side and orange the complement of each pair.

![ws_macro_tb waveform](ws_macro/ws_macro_tb_waveform.png)

What the waveform shows, for column 0 of row 0:

| Time (ns) | Phase | What happens |
|---|---|---|
| 1–3 | Write rows 1–31 | `we` on, `WLR` on (1.1–2.8 ns, not plotted), WL0 off; `WDLB` is high, so every `m_wdata` bit is 1 and rows 1–31 store Q = 1 |
| 4.2–6 | Write row 0 | `we` and WL0 on, BL0 pulled low: Q falls from 1 to 0 (QX follows) |
| 7.1–8 | Read | Precharge off, WL0 on: BL0 discharges, BLB0 stays high; at SAE `SENSED<0>` = 0 and `SENSED<1>` = 1 (column 1 holds 1) |
| 9–14 | PF_CUT | `cutb<0>` low: the feedback is cut, Q and QB keep their values |
| 14–19 | PF_EVAL | `peval` and WL0 on: BL = BLB = 0 discharge QX and QBX to about 0 V; Q and QB both go high, the stored data is gone |
| 19–24 | PF_HOLD | WL0 off first; QX and QBX stay near 0 V |
| 24–29 | PF_JOIN | `cutb<0>` back high: the latch closes and mismatch decides (here Q = 0) |
| 29–33 | Read PUF bits | A normal read; at the second SAE pulse both outputs are 0 (at the nominal point every row-0 PUF bit is 0, see `results_ws_macro_sa.md`) |

### Summary

| What | Conditions | Result | File |
|---|---|---|---|
| Nominal read, write, PUF | TT / 27 °C / 1.0 V, array + stand-in | $t_{100\text{mV}}$ 28.6 ps, precharge after write 93 ps, PUF pre-discharge 273 ps, clean PUF result | `results_array_nominal.md` |
| Bitline load sweep | `cbl` 5 / 8 / 15 fF | Times linear in `cbl`; slope gives $I_{read}\approx60\,\mu$A; device part of $C_{BL}$ about 12 fF | `results_array_nominal.md` |
| Timing table for 08 (schematic) | 0.85 V × {TT, SS} × {27, 85 °C} + 1.0 V | Worst SS / 0.85 V / 27 °C: $t_{100\text{mV}}$ 80 ps, $t_{200\text{mV}}$ 161 ps, precharge 133 ps, PUF pre-discharge 313 ps, peak read current 27.4 µA | `results_corner_timing.md` |
| Write driver width | `wwd` 0.3 / 0.6 / 1 µm | All writes succeed; worst `t_write` 147 / 91 / 68 ps; about 600n recommended | `results_corner_timing.md` §6 |
| Mismatch MC + remanence | SS / 0.85 V / 27 °C, 50 points, write 0 vs write 1 | Worst $t_{100\text{mV}}$ 123 ps; 0/50 PUF bits differ (does not hold at FF / 85 °C, see below) | `results_mc_remanence.md` |
| Cell layout | DRC, LVS, 2 × 2 DRC, PEX | All clean; Q / QB differ by 0.008 fF, QX / QBX by 0.010 fF | `results_layout_pex.md` |
| Final cell and array layout (12/05) | QBX stub; WL / CUTB M3 to the cell edge | 32 × 16 array DRC / LVS clean; post-PEX PUF stages B / D / E / G pass | `results_layout_pex.md` §6 |
| Array PEX (12/08–12/09) | Calibre xRC, R + C + CC | Wire $C_{BL}$ about 10.2 fF (total about 22 fF); WL 10.4–11.0, CUTB 9.4–10.3 fF per row; adjacent columns 68 aF; WL–CUTB 2.7 fF | `results_array_pex.md` |
| Post-PEX timing for 08 (12/09) | REF + 0.85 V × {TT, SS} × {27, 85 °C} | Worst `t_pf_eval` 359 ps, $t_{200\text{mV}}$ 192 ps, `t_pre_w` 158 ps, `t_write` 92 ps; every phase fits 1 clock with ≥ 14× margin | `results_corner_timing.md` §9 |
| Post-PEX energy and leakage (12/09–12/10) | Same + FF / 85 °C / 1.0 V | Per row: read 204–336 fJ, write 291–425 fJ, PUF 529–886 fJ; idle leakage 0.47–14.3 µW (0.85 V corners), 173 µW at FF / 85 °C | `results_array_pex_timing_power.md` |
| `ws_macro` PEX (12/10) | TT / 27 °C / 1.0 V + MC 50 points × 16 cells | U = 48.9 % (CI 45.4–52.3 %), no row, column or edge bias; `t_pf_eval` 707 ps, minimum margin about 7× | `results_ws_macro_pex.md` |
| `ws_macro` sense-amp readout (12/13–12/14) | 6 corners (SAE 7.4 ns); MC 20 points at SS / 0.85 V, SAE 7.2 ns | All reads and PUF readouts correct; smallest BL difference at firing 181 mV (corners), 28.5 mV (MC, early SAE); 0/320 read errors, 0/320 PUF readout errors; read energy with SA 859 fJ per row (REF) | `results_ws_macro_sa.md` |
| FF / 1.0 V / 85 °C remanence (12/14) | MC 20 points, original vs inverted data | 13/320 PUF bits (4.1 %) differ, all toward the old data → evaluate the PUF only before any weight write | `results_ws_macro_sa.md` §5 |
| Boundary timing budget (12/19) | Final-chip SDC (control pins ≤ 1.5 ns, $T$ = 5 ns) + `ws_macro` PEX delays at 6 corners (worst SS / 0.85 V) | All 10 pulse-width / ordering / setup / hold checks positive; smallest slack PF_EVAL +2.65 ns (`t_pf_eval` 750 ps at SS / 0.85 V / 85 °C); the macro allows $T \ge$ about 1.2 ns, so the digital logic (4.917 ns in SS) sets the clock | `results_macro_boundary_timing.md` |
| Handoff (12/14) | LEF (M7 OBS), GDS, C + CC netlist | 87.8 × 123 µm, 102 pins; 26,516 capacitors, about 2.66 pF | `ws_macro_handoff.md` |

**Conclusion.** From the schematic through the extracted macro, read, write, precharge and PUF each
fit in one 5 ns clock, PUF uniformity stays near 50 %, and the real sense amps read both weights and
PUF bits correctly at every corner tested.

---

## 6. Rules and agreements with other blocks

### Rules

1. **PUF first.** PUF evaluation wipes the row, and at FF / 85 °C old data biases weak bits, so the
   PUF runs only after power-up and before any weight write. 08's `PF_LOCK` (and 07) reject
   PUF_EVAL once any other command has been accepted, until reset.
2. **One row at a time.** `ws_fbcut` is one-hot0 and only on the addressed row; the other 31 rows
   keep CUTB = 1 and their feedback.
3. **WL off before the feedback rejoins** (PF_HOLD), and the WL drivers hold 0 through PF_JOIN:
   WL–CUTB coupling is 2.7 fF per row.
4. **Same PF_HOLD length at enrollment and in use.** 1 or 2 clocks both work, but weak bits change
   by 1–2 % between lengths (`../puf/results_stage_T.md`).
5. **Enrollment needs VDD at 0.85 and 1.15 V** for the masking reads. How the supply is adjusted
   off-chip (`VDD_CIM` pad; the padframe has no on-chip regulator) is still open, as is whether
   level shifters are needed (08 open item 10).
6. **No write-verify, read-back check or ECC** on weights; Ascon's tag protects the ciphertext, not
   the stored bits.

### Agreements

| With | Agreement |
|---|---|
| 08 `periph_ctrl` (Hans) | 08 decodes the row and drives `ws_wl`, `ws_fbcut`, `ws_pre`, `ws_wdrv_en`, `puf_eval`, `ws_sae`; CUTB per row (11/18); phase counts from `results_corner_timing.md` §9 |
| Periphery layout and macro builder (Ana) | `AL_periph` cells and her builder make `ws_macro`; the final chip uses this macro (decided 12/14), not Hans's comparison `weight_sram_macro` |
| 07 CIM interface (Ana) | Holds the command and `m_wdata` stable through the transaction; blocks PUF_EVAL after the lock |
| Ascon (Ana) | Gets the key from `puf_ctrl`; writes decrypted weights row by row; zeroizes on tag failure |
| `puf_ctrl` (Ana's RTL, Alex) | Masking from enrollment helper data, 3× repetition code, 128-bit key |
| Controller (Jiawei) | Power-up sequence: PUF evaluation (`puf_start`) and key reconstruction before any weight write; enrollment mode (`ENROLL_Q`) |
| APR (Ana) | Uses `ws_macro_m7.lef`, the 12/14 GDS and the C + CC netlist |

---

## 7. Open items and history

### Open items

1. Ana: APR, full-chip DRC / LVS and `ppa_v8` with the 12/14 LEF / GDS / PEX netlist.
2. Full-macro pattern tests: all 32 rows, all-0 / all-1, checkerboard, walking bit, overwrite and
   neighbour checks.
3. Write Reset before PUF evaluation (would remove the power-up-only constraint; about 160 ns and
   about 17 pJ, estimate).
4. Enrollment supply: off-chip `VDD_CIM` (on-chip LDO ruled out by the padframe); how it is adjusted
   and whether level shifters are needed (08 open item 10) are open. Since 12/15 the testbench model
   `puf_golden.py` enrolls with the stage G rule and a V/T bias shift fitted to post-PEX Spectre, and
   the host side is `scripts/puf/enroll_host.py` (closed loop with `tb_chip_real` passes).
5. Mismatch Monte Carlo of the whole memory with the real periphery in Hans's AMS run (optional).

### History

| Date | Item |
|---|---|
| 10/30 | Weight SRAM confirmed as the PUF source (security feature) |
| 10/31 | FBC 8T test report; group approves the SRAM PUF |
| 11/01 | Sizing sweep; FBC 400n / access 120n chosen |
| 11/02–11/17 | Single-cell PUF stages B–G, P, T pass |
| 11/18 | CUTB per row (`ws_fbcut[31:0]`), agreed with Hans |
| 11/19 | Array simulation, corner timing table for 08, remanence MC |
| 11/24 | Cell layout DRC / LVS clean, 2 × 2 abutment, PEX |
| 12/05 | QBX stub fixes the PEX WL asymmetry; 32 × 16 array DRC / LVS clean |
| 12/06 | Post-PEX PUF stages B / D / E / G pass |
| 12/08–12/10 | Array PEX, post-PEX timing, energy and leakage over corners |
| 12/10 | `ws_macro` DRC / LVS clean; macro PEX; PUF uniformity MC 48.9 % |
| 12/13–12/14 | Sense-amp readout at corners and MC; FF / 85 °C remanence → PUF-first rule |
| 12/14 | LEF, GDS, C + CC netlist handed to Ana for APR |

---

## 8. Files

| Repo file | Contents |
|---|---|
| `reports/weight_sram/README.md` | This page |
| `results_array_nominal.md` | Nominal array runs and the bitline load sweep (11/19) |
| `results_corner_timing.md` | Timing table for 08: corners, write driver width, load capacitances; §9 post-PEX |
| `results_mc_remanence.md` | Array mismatch MC and the write 0 / write 1 remanence check (SS / 0.85 V) |
| `results_layout_pex.md` | Cell layout, abutment, PEX; final cell and array layout (12/05) |
| `results_array_pex.md` | Array PEX capacitances and crosstalk |
| `results_array_pex_timing_power.md` | Post-PEX timing, energy and leakage of the array |
| `results_ws_macro_pex.md` | `ws_macro` PEX, nominal tb, PUF uniformity MC |
| `results_ws_macro_sa.md` | Sense-amp readout and FF / 85 °C remanence |
| `results_macro_boundary_timing.md` | Hand STA of the macro boundary: phase windows at the macro pins vs. post-PEX delays |
| `ws_macro_handoff.md` | What was handed to Ana for APR |
| `fig/` | `ws_macro_block` block diagram (SVG + PNG; hand-written SVG, rendered with a headless browser); 11/24 intermediate cell layout and 2 × 2 abutment screenshots |
| `fbc8t/` | Cadence schematic and final layout of the cell |
| `ws_macro/` | Macro layout, testbench schematic and waveform |
| `weight_sram_array/` | Cadence schematics of the row and the array; array layout and 3 × 3 corner |
| `setup/array_tb_and_layout_guide.md` | Array schematic, `ws_colio`, stimulus timing, outputs, cell layout plan |
| `setup/corner_mc_setup.md` | Corner, write driver sweep, load capacitance and MC settings |
| `setup/array_pex_timing_power_setup.md` | Array PEX, calibre view reruns, energy and leakage measurement |
| `setup/ws_macro_flow_and_tb.md` | Building `ws_macro` with Ana's builder; PEX criteria; macro tb (§7: polarity table) |
| `setup/pex_case.rules` | Case-sensitive Calibre PEX wrapper |
| `setup/ic_array_resolved.scs`, `ic_macro_resolved.scs`, `save_macro.scs` | Initial conditions and Spectre saves for the calibre-view testbenches |
| `setup/ws_macro_outputs_all.csv` | Complete ADE outputs of the macro tb (delete all, then import); replaces `ws_macro_ade_outputs.csv` and `ws_macro_mc_add.csv` |
| `reports/puf/` | Single-cell PUF verification (stages A–G, P, T, PEX) |
| `scripts/weight_sram/` | Analysis scripts; `ws_macro/`: macro builder, LEF generator, PEX splice |
| `docs/cim-chip-guide/blocks/weight-sram.js`, `puf.js` | Guide pages (the spec) |
| `rtl/periph_ctrl.v` | B08 control that drives every Weight SRAM line |

The Cadence views live on EECG, not in git: cell and array in `SJ_1388_final_project`; the macro in
`AL_periph/ws_macro` (Alex's copy of Ana's library). The macro testbench instantiates the copy
`SJ_1388_final_project/ws_macro`, checked identical to `AL_periph/ws_macro` on 12/14 (same bBox,
shapes and instances). Raw simulation CSVs are not committed.
