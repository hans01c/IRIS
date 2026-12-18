# B12 DOMEM 16 × 16 (data-output memory)

[← IRIS overview](../../README.md) · [All reports](../README.md)

Owner: Kuan-Yu Chang. Last updated: 2026-12-08.

DOMEM is a small custom SRAM that stores the CCU's eight 32-bit dot-product results until
post-processing reads them. This page explains what it does, how it is built, how it operates, and how
to design it step by step. It also records what is done so far.

> **Status (12/08).** The cell (`domem8t_cell`), row and array schematics are drawn. Single-cell and
> array testbenches write and read both values. The whole DOMEM, with its B08 periphery, passes the
> transistor-level whole-memory AMS run (`tb_mem_ams`, `AMS PASS` at 13.77 µs on 11/22: all 16 rows
> written and read back).
>
> **Layout:** the bit cell, the 16-bit row and the 16 × 16 array are Calibre DRC clean and LVS
> correct (12/06–12/07; section 5). Every B08 periphery cell has its own clean layout (12/08), but
> none is placed next to the array yet.
>
> **Not done yet:** read SNM / disturb, write margin, corners, the periphery around the array, and
> extraction. Every timing number is still a placeholder (1 clock per phase).
>
> The figures in `fig/` are design drafts for explanation, not verified circuits. The macro
> floorplan in `fig/` is a proposal: the array layout exists, the macro with its periphery does not.

Spec sources: `docs/cim-chip-guide/blocks/domem.js` (B12), `wl-driver.js` (B08, which runs DOMEM),
`cim-interface.js` (07), `CIMModel.job()` in `docs/cim-chip-guide/site/model.js`, and the paper
(Ju et al., JSSC 2025, Sec. II-A and Fig. 4(b)).

**Contents**

1. [What DOMEM does](#1-what-domem-does)
2. [Structure](#2-structure): cell, array, periphery, interface
3. [Operation](#3-operation): write, read, timing
4. [How to design DOMEM](#4-how-to-design-domem): the design steps and what to check
5. [Results so far](#5-results-so-far)
6. [Rules and agreements with other blocks](#6-rules-and-agreements-with-other-blocks)
7. [Open items](#7-open-items)
8. [Files](#8-files)

---

## 1. What DOMEM does

![DOMEM in the chip and its row mapping](fig/domem_context.png)

- **Role:** store the eight raw dot-product results (`raw_sum`, signed 32-bit) between the CCU (11)
  and post-processing (13). **It does no arithmetic.**
- **Size:** 16 rows × 16 bits = 256 bits = exactly eight 32-bit results.
- **Write path:** the CCU's `ACC[31:0]` → 07 picks the low or the high 16 bits → `m_wdata[15:0]` →
  DOMEM port A.
- **Read path:** DOMEM port B → `dm_sensed[15:0]` → 08 `RET_HOLD[15:0]` → 07 (`LO16` /
  `DATA_REG[15:0]`) → `{high, low}` = raw32 → 13.
- **Control:** each access is one command from 07, run by 08 (`periph_ctrl`). DOMEM itself has no
  FSM, no address register and no clock. CLK only drives the registers in 08 and 07.

### Row mapping

| Item | Value |
|---|---|
| Slot | s = 4g + j, with g = input group 0–1, j = output channel 0–3 |
| Low half | row 2s = `raw_sum[s][15:0]` |
| High half | row 2s + 1 = `raw_sum[s][31:16]` |
| Address | `{slot[2:0], half}`, which is the row number itself |

Example: g = 1, j = 2 → slot 6 → rows 12 and 13. A result of −6 = `0xFFFFFFFA` is stored as
row 12 = `0xFFFA` and row 13 = `0xFFFF`.

**Rebuild a result as `{high, low}`. Never sign-extend the low half on its own.**

---

## 2. Structure

DOMEM has three levels: one 8T cell, a 16 × 16 array of those cells, and the periphery around the
array that drives the wordlines and bitlines.

### 2.1 The cell: `domem8t_cell` (chosen 11/15)

![domem8t_cell: dual-port 8T](fig/domem_cell.png)

This is the paper's dual-port 8T cell (Fig. 4(b)): a 6T latch with a second access pair. It is in
the Cadence library `final_project_lib`, and every transistor has L = 60 nm.

| Transistors | Type, W | Connection |
|---|---|---|
| MN0, MN1 | nch 240n | pull-down (cross-coupled, Q / QB) |
| MP0, MP1 | pch 120n | pull-up |
| MA0, MA1 | nch 120n | port A access: BL_A ↔ Q, BLB_A ↔ QB, gate WL_A |
| MB0, MB1 | nch 120n | port B access: BL_B ↔ Q, BLB_B ↔ QB, gate WL_B |

| Item | Value |
|---|---|
| Wordlines per row | 2: WL_A (write), WL_B (read) |
| Bitlines per column | 2 pairs: BL_A / BLB_A (write), BL_B / BLB_B (read) |
| Cell ratio (pull-down / access) | 240n / 120n = 2 |
| Pull-up ratio (pull-up / access) | 120n / 120n = 1 |

Cadence schematic:

![domem8t_cell schematic](domem8t_cell/domem8t_cell.png)

**What the two ports are for.** In the paper, DOMEM is 128 × 128 and does two reads and one write in
one clock cycle. Our chip runs **one operation at a time**, so we do not need the second port for
throughput. We use it to keep the write bitlines apart from the read bitlines: the write drivers sit
only on port A, and the precharge and sense amps only on port B.

**Port B is not read-isolated.** Both access pairs touch the same latch, so a port-B read disturbs
the cell exactly like a 6T read. This is different from a 1R/1W 8T, which has a separate read stack,
and from the Weight SRAM's FBC 8T. The read SNM still has to be checked (section 4, step 3).

### 2.2 The array: `domem8t_row16` → `domem8t_array16`

| Level | Contents |
|---|---|
| `domem8t_row16` | 16 cells sharing WL_A and WL_B; each cell has its own four bitlines |
| `domem8t_array16` | 16 rows; buses `WL_A<15:0>`, `WL_B<15:0>`, `BL_A<15:0>`, `BLB_A<15:0>`, `BL_B<15:0>`, `BLB_B<15:0>` |
| Total | 256 cells × 8 = 2,048 transistors; 32 wordlines and 64 bitlines |

In the array, the row and cell instance names are not in order (for example, `I11` is row 9), but
every row and column is connected correctly. This was checked from the `mem_dump.txt` text dump.

| Row of 16 cells | 16 × 16 array |
|---|---|
| ![domem8t_row16](domem8t_row16/domem8t_row16.png) | ![domem8t_array16](domem8t_array16/domem8t_array16.png) |

### 2.3 The macro: array and periphery

![DOMEM macro: array and periphery](fig/domem_macro.png)

The periphery reuses the B08 cells (`reports/periph_ctrl/`). The schematic is wired in `tb_mem_ams`.

| Element | Count | Role |
|---|---|---|
| `wl_buffer` (port A) | 16 | `dm_wwl[r]` → WL_A<r>; 2 inverters, 1u/0.5u → 4u/2u; each drives 16 access gates + wire |
| `wl_buffer` (port B) | 16 | `dm_rwl[r]` → WL_B<r>; same circuit |
| `write_driver` (port A) | 16 | tri-state: BL_A = DIN, BLB_A = NOT DIN while WE = 1; both float while WE = 0 |
| `bl_precharge` (port B) | 16 | 3 PMOS 1u: PRE_B = 0 pulls BL_B and BLB_B to VDD and equalizes them |
| `sense_amp` (port B) | 16 | StrongARM latch; outputs reset to 0 while SAE = 0; DOUT = 1 if BL_B > BLB_B |
| WE buffer, SAE buffer | 1 + 1 | `wl_buffer` |
| PRE driver | 1 | inverting `cutb_driver`: `dm_pre` (active high) → PRE_B (active low) |
| Row decode | — | One 4 → 16 decode inside 08's `periph_ctrl` (standard cells), not in the macro |
| **Periphery total** | **622 transistors** | Array + periphery = 2,670 |

The design needs no port-A sense amps and no port-B write drivers. It also needs no PUF pull-downs
(BL = BLB = 0); those are for the Weight SRAM only.

### 2.4 Interface

These are the signal names on the current guide page (`domem.js`, `wl-driver.js`), which follows
`periph_ctrl.v`. The 10/26 drawing in `docs/architecture/12-domem/` still shows the older
`dm_addr` + `dm_wwl_en` / `dm_rwl_en` style; the guide page wins.

| Signal | Width | From → to | Meaning |
|---|---|---|---|
| `dm_wwl` | 16 | 08 → DOMEM | Port-A write wordline, one-hot0 (decoded in 08) |
| `dm_rwl` | 16 | 08 → DOMEM | Port-B read wordline, one-hot0 (decoded in 08) |
| `dm_wdrv_en` | 1 | 08 → DOMEM | Port-A write drivers on |
| `dm_pre` | 1 | 08 → DOMEM | Port-B precharge and equalize |
| `dm_sae` | 1 | 08 → DOMEM | Port-B sense enable |
| `dm_wdata` | 16 | 07 → DOMEM | Write data = 07's `m_wdata`, wired straight to the write drivers at the top level |
| `dm_sensed` | 16 | DOMEM → 08 | Port-B sense output, valid only inside the characterized capture window |

The supply is VDD_CIM / VSS_CIM (custom domain). Reset does not erase DOMEM; it only invalidates the
job.

---

## 3. Operation

DOMEM sees only two commands, both from 07 through 08. They never overlap.

| Command (07 → 08) | Port | Phases in 08 | Clocks, including 07 |
|---|---|---|---|
| DM WRITE (target `10`, op `01`) | A | PREP → GAP → ACCESS → RELEASE → RECOVER | 9 |
| DM READ (target `10`, op `00`) | B | PREP → GAP → ACCESS → SENSE → CAPTURE → RELEASE → RECOVER | 11 |

![DM WRITE and DM READ timing](fig/domem_timing.png)

### Which controls are on in each phase

| Phase | DM WRITE (port A) | DM READ (port B) |
|---|---|---|
| PREP | `dm_wdrv_en`: data goes onto BL_A / BLB_A | `dm_pre`: precharge BL_B / BLB_B to VDD |
| GAP | `dm_wdrv_en` | all off: precharge turns off before the WL rises |
| ACCESS | `dm_wdrv_en`, `dm_wwl[row]`: the cell flips | `dm_rwl[row]`: one bitline starts to discharge |
| SENSE | — | `dm_rwl[row]`, `dm_sae`: the sense amp resolves |
| CAPTURE | — | `dm_rwl[row]`, `dm_sae`; 08 loads `dm_sensed` into `RET_HOLD[15:0]` on the edge that ends this phase |
| RELEASE | `dm_wdrv_en`: data stays on after the WL falls | all off |
| RECOVER | all off | all off |

Between commands every control is 0. The precharge is off, so the bitlines float (decided 11/24 for
the whole memory). Every read therefore starts with its own PREP.

### DOMEM traffic in one job (from `CIMModel.job()`, every phase 1 clock)

| | Count | Clocks | Share of the 1,947-clock job |
|---|---|---|---|
| Writes (write-back, 2 per slot) | 16 | 144 | 7.4% |
| Reads (before post-processing, 2 per slot) | 16 | 176 | 9.0% |

Order inside a job: each slot is computed and then written back (low row, then high row). Only after
all eight slots are written are the 16 rows read for post-processing.

---

## 4. How to design DOMEM

This is the design flow we follow, with the reason behind each choice and what still has to be
checked. Steps 1–2 and 5 are done; the others are in progress or still to do.

| Step | What | Status |
|---|---|---|
| 1 | Pin down the job: capacity, ports, access pattern | Done (10/26, guide hardware v1) |
| 2 | Choose the cell topology | Done (11/15) |
| 3 | Size the cell and prove its margins | Sizes chosen; margins **not done** |
| 4 | Periphery | Schematic done (11/17); every cell has a clean layout (12/08) |
| 5 | Functional simulation: cell → array → whole memory | Done, with lumped capacitors and in `tb_mem_ams` |
| 6 | Characterize timing and hand phase counts to B08 | Not started |
| 7 | Layout, DRC / LVS, extraction, re-measure | In progress: cell, row and array DRC / LVS clean (12/06–12/07); periphery placement and PEX to do |

### Step 1: pin down the job

Start from what the rest of the chip needs, not from the cell:

- **Capacity.** 2 input groups × 4 output channels = 8 results of 32 bits each = 256 bits. A 16-bit
  data path (`m_wdata`, `m_rdata`) makes that 16 rows × 16 bits, two rows per result.
- **Access pattern.** The controller writes 16 rows, then reads 16 rows, one at a time. There is no
  simultaneous read and write, no partial-sum readback to the CCU, and no read-modify-write.
- **Who controls it.** 08 already has a phase FSM for the Weight SRAM, so DOMEM reuses it. DOMEM
  needs no decoder, no FSM and no clock of its own.

The result is a small, slow, sequential memory. Area and robustness matter more than speed.

### Step 2: choose the cell

| Option | For | Against |
|---|---|---|
| 6T, single port | Smallest; one bitline pair per column | Write drivers, precharge and sense amps all hang on the same bitlines |
| 1R/1W 8T (separate read stack) | Read cannot disturb the cell | Single-ended read: needs a different sense scheme from B08's differential sense amp |
| **Dual-port 8T (paper Fig. 4(b)), chosen** | Matches the paper; differential read on port B fits B08's sense amp; write and read periphery are on separate bitlines | Port B is not read-isolated; 64 bitlines instead of 32 |

### Step 3: size the cell and prove its margins

The sizes follow the usual 6T rules of thumb. They still have to be confirmed by simulation:

- **Read stability (cell ratio).** During a port-B read, the 0 node rises through the divider formed
  by the access NMOS (to a bitline at VDD) and the pull-down NMOS. If it rises above the trip point
  of the other inverter, the cell flips. A wider pull-down keeps the bump small:
  PD / access = 240n / 120n = 2.
- **Writability (pull-up ratio).** During a port-A write, the access NMOS must pull the 1 node down
  against the pull-up PMOS. PU / access = 120n / 120n = 1. NMOS carries roughly 2–3 times more current
  than PMOS for the same width, so the access device wins.
- **The idle port counts.** When port A writes, the port-B access pair is off but still loads Q and
  QB, and the same is true the other way round. Simulate with both pairs present.

What to simulate, at all corners (SS, FF, SF, FS) and temperature extremes:

| Check | How | Pass condition |
|---|---|---|
| Hold SNM | Butterfly curve with both WLs off | Positive, with margin |
| Read SNM (port B) | Butterfly curve with WL_B on and BL_B / BLB_B at VDD | Positive, with margin (worst at SF / FS) |
| Read disturb | Transient: read the same row many times, both stored values | Q and QB never cross |
| Write margin (port A) | With WL_A on, sweep the 0-side bitline down from VDD; the BL voltage where the cell flips | Flips well above 0 V, so the driver has headroom |
| Retention | Both WLs off, bitlines floating, for a long hold | State kept |

If read SNM is too small, widen the pull-downs or narrow the port-B access devices, then re-check
the write margin. The two pull against each other.

### Step 4: periphery

The B08 cells are reused. Each has a job that sets its size:

- **WL buffers.** Each drives 16 access gates plus the wordline wire, and must rise well within the
  ACCESS phase. There are 32 of them, one per port per row.
- **Write drivers (port A).** They must pull BL_A or BLB_A low strongly enough to flip the cell
  through the access device. When WE = 0 they must float, so that the bitline is left alone.
- **Precharge (port B).** It must restore BL_B and BLB_B to VDD, and equalize them, within PREP,
  including after a full-swing read.
- **Sense amp (port B).** It needs a bitline difference larger than its offset plus a margin. The
  B08 test resolves 50 mV (one polarity, 5 fF load). The time from WL_B rising to that difference
  sets ACCESS. The read is differential, so B08's StrongARM latch fits without changes.

### Step 5: functional simulation

Go from small to large, so that each failure has only one place to come from:

1. **One cell** (`tb_domem8t_cell`): write 1, read, write 0, read, with lumped bitline capacitors and
   ideal sources.
2. **The array** (`tb_domem8t_array16`): the same sequence on one row with all 16 columns, the other
   wordlines held at 0.
3. **The whole memory** (`tb_mem_ams`): DOMEM with its real periphery, driven by the `periph_ctrl`
   RTL through a full job.

The results are in section 5.

### Step 6: characterize timing for B08

Every phase length in 08 is a parameter (`T_DM_WR`, `T_DM_RD` in `rtl/periph_ctrl.v`; now
`24'h111111`, 1 clock each). Measure each window at the worst corner, convert it with
`N = ceil(minimum time / Tclk)`, check `N × Tclk` against any maximum window, and update the defaults
(`reports/periph_ctrl/README.md` section 3.3).

| What to measure | Phase | B08 parameter |
|---|---|---|
| Write drivers settle BL_A / BLB_A before the WL rises | PREP, GAP | `T_DM_WR` [3:0], [7:4] |
| Write WL on long enough to flip the cell (worst corner) | ACCESS | `T_DM_WR` [11:8] |
| Data held after the write WL falls | RELEASE | `T_DM_WR` [19:16] |
| Nodes settled before the next command | RECOVER | `T_DM_WR` [23:20], `T_DM_RD` [23:20] |
| Precharge restores BL_B / BLB_B to VDD | PREP | `T_DM_RD` [3:0] |
| Gap between precharge off and read WL on | GAP | `T_DM_RD` [7:4] |
| Read WL on until the bitline difference is enough for the sense amp | ACCESS | `T_DM_RD` [11:8] |
| Sense output settled | SENSE | `T_DM_RD` [15:12] |
| Sense output still valid at the CAPTURE edge (hold) | CAPTURE | — (a check, not a count) |
| Read WL and sense off without disturbing the cell | RELEASE | `T_DM_RD` [19:16] |

### Step 7: layout and extraction

1. Lay out the cell, then pitch-match the periphery to it: write drivers, precharges and sense amps
   to the cell width, and WL buffers to the cell height.
2. Route 64 separate bitlines and 32 wordlines.
3. Run DRC and LVS, then extract parasitics.
4. Re-run steps 5 and 6 with the extracted netlist and hand the windows to B08.
5. Deliverables: GDS, LEF, SPICE and the needed timing views; a 16 × 16 behavioural model (never
   synthesized next to the custom macro); the measured write / read windows and the sense →
   `RET_HOLD` setup / hold.

Calibre reports stay on EECG because they contain TSMC rule content. Record only their results here.

Where it stands (12/08):

| Level | Layout cell | DRC | LVS | Size |
|---|---|---|---|---|
| Bit cell | `IL_1388_final_project/domem8t_cell` (`layout_8t_draft`) | 0 results | CORRECT: 8 ports, 10 nets, 8 transistors | 6.58 × 4.475 µm |
| Row of 16 | `IL_1388_final_project/domem8t_row16` | 0 results | CORRECT: 68 ports, 100 nets, 128 transistors | 106.2 × 4.475 µm |
| 16 × 16 array | `AL_1388_final_project/domem_array16` | 0 results | CORRECT: 98 ports, 610 nets, 1,280 instances | 106.4 × 71.6 µm = 7,622 µm² |
| Periphery cells | B08 cells in `final_project_lib` | 0 results each | CORRECT each | `reports/periph_ctrl/` section 4, step 7 |

The array routes the four bitlines of each column up to vertical M5 lines (pins on M5 at the top
edge), the wordlines on M4 (pins at the left end of each row), and VDD / VSS on M5 straps. How it is
routed and how it was generated is in `domem8t_array16/README.md`. Still to do: place the periphery next to
the array (sub-step 1), then PEX of the array and the macro (sub-steps 3–4). The macro with its
periphery is roughly 114 × 87–92 µm (estimate in `domem8t_array16/README.md`).

---

## 5. Results so far

All runs so far use lumped bitline capacitors or the drawn schematic, without layout parasitics or
corners.

### Single cell (11/16)

![tb_domem8t_cell](domem8t_cell/tb_domem8t_cell.png)

![tb_domem8t_cell waveform](domem8t_cell/tb_domem8t_cell_waveform.png)

One cell with `bl_precharge` on port B, with ideal pulse sources over 40 ns:

| Time (ns) | Event | What the waveform shows |
|---|---|---|
| 2–5 | WL_A on, BL_A = 1 | Writes Q = 1 |
| 7–9 | PRE_B low | BL_B and BLB_B precharged to VDD |
| 10–13 | WL_B on | BLB_B discharges, BL_B stays high → **reads 1** |
| 20 | BL_A → 0, BLB_A → 1 | New write data |
| 22–25 | WL_A on | Writes Q = 0 |
| 27–29 | PRE_B low | Precharge again |
| 30–33 | WL_B on | BL_B discharges, BLB_B stays high → **reads 0** |

### 16 × 16 array (11/16)

![tb_domem8t_array16](domem8t_array16/tb_domem8t_array16.png)

![tb_domem8t_array16 waveform](domem8t_array16/tb_domem8t_array16_waveform.png)

This runs the same sequence on row 0 with all 16 columns, while the other wordlines are held at 0.
Columns 0 and 15 are shown, and both read back correctly.

### Layout (12/06–12/08)

The bit cell and the row were drawn first (12/06), then the 16 × 16 array was built from the row
(12/07); the bit cell and row checks were rerun on 12/08 with the same results. All three are DRC
clean and LVS correct; the numbers are in section 4, step 7. The DRC / LVS screenshots of each level
are in its folder. The layout views below are shown at reduced resolution on purpose: the
full-resolution screenshots show design-rule geometry and stay local.

| Level | Layout (reduced resolution) |
|---|---|
| Bit cell, 6.58 × 4.475 µm | <img src="domem8t_cell/domem8t_cell_layout.png" alt="domem8t_cell layout, reduced resolution" height="150"> |
| Row of 16 cells, 106.2 × 4.475 µm | <img src="domem8t_row16/domem8t_row16_layout.png" alt="domem8t_row16 layout, reduced resolution" width="600"> |

### Whole memory, transistor level (11/22)

In `tb_mem_ams`, the DOMEM and its periphery sit at transistor level, and `periph_ctrl` and the
stimulus are Verilog. The run uses `tran 14u` and prints `AMS PASS` at 13.77 µs:

- 5.94–12.97 µs: the 8 dot products, each followed by its two DM WRITEs.
- 12.98–13.77 µs: 16 DM READs on port B. BL_B / BLB_B are precharged, then one side discharges
  (full swing), and every row matches what was written.

Details and waveforms are in `reports/tb_mem_ams/README.md`. The 11/24 `write_driver` change
(enable transistors moved to the output) applies to DOMEM port A too. `tb_write_driver` passes
again, and the whole-memory run has not been repeated since.

---

## 6. Rules and agreements with other blocks

### Rules

1. **Port A and port B are never on together**, even at different rows. 08 guarantees this, because
   one command is either a read or a write.
2. **A result is not one atomic 32-bit write.** Between the low write and the high write, the memory
   holds the new low half and the old high half. The controller protects this: no DOMEM read happens
   until all eight pairs have committed, and a fault or reset invalidates the job.
3. `dot_commit` comes only after the high write has physically completed (08's response accepted).
4. ACC and the slot number stay held through both writes of a pair.
5. Every successful job overwrites all 16 rows, so no preload, clear sweep or extra host command is
   needed.
6. "Done" means the timed sequence ran. There is no write-verify, read-back check or ECC.

### Agreements

| With | Agreement |
|---|---|
| 08 `periph_ctrl` (Hans, Irene) | 08 decodes the row and drives `dm_wwl` / `dm_rwl` / `dm_pre` / `dm_sae` / `dm_wdrv_en`; DOMEM's measured windows set `T_DM_WR` and `T_DM_RD` |
| 07 CIM interface (Ana) | Holds the command and `m_wdata` stable through the whole transaction; assembles `{high, low}` |
| 11 CCU (Ana) | ACC stays held through both writes; write-back timing E+1 / E+10 / E+18 on the CCU page |
| 03 controller (Jiawei) | Writes low then high for each slot; no reads before all eight commits |
| 13 post-processing (Jiawei) | Receives the 32-bit raw result `{high, low}` |

---

## 7. Open items

1. Read SNM and read disturb on port B at the chosen sizing (PD / access = 2); write margin and
   retention; all at corners (step 3).
2. Loaded slices and full patterns: `0x0000` / `0xFFFF`, checkerboards, walking bits, overwrite and
   neighbour checks; low and high halves that differ, and negative 32-bit values.
3. Every phase count for `T_DM_WR` and `T_DM_RD` (step 6).
4. Periphery placement next to the array (all cells have layouts; none is placed yet), then PEX of
   the array and the macro, and a rerun of steps 5 and 6 with the extracted netlist (step 7).
5. Re-run `tb_mem_ams` with the 11/24 `write_driver`.
6. Decide where the 16 × 16 behavioural model lives and who uses it at chip level.
   `tb/periph_ctrl/ams/mem_arrays.v` already contains one for the AMS testbench. (Settled later: the
   chip-level models of all three macros are in `scripts/full_chip_flow/4_synthesis/sim/macro_models.v`.)

### History

| Date | Item |
|---|---|
| 10/26 | Role, size (16 × 16), row mapping and sequential access confirmed in the guide (hardware v1) |
| 11/10–11/11 | DOMEM control in B08 `periph_ctrl.v`; passes the B08 testbench with a behavioural DOMEM model |
| 11/15 | Cell chosen: `domem8t_cell`, dual-port 8T as in paper Fig. 4(b) |
| 11/16 | `domem8t_row16` and `domem8t_array16` schematics; single-cell and array testbenches pass |
| 11/17 | Periphery schematic with the B08 cells, wired in `tb_mem_ams`; ideal model `AMS PASS` |
| 11/22 | Transistor-level `tb_mem_ams` to 14 µs: `AMS PASS`, DOMEM correct |
| 11/24 | Bitlines float between commands (whole memory); `write_driver` enable transistors moved to the output |
| 12/06 | Bit cell and 16-bit row layouts: DRC clean, LVS correct |
| 12/07 | 16 × 16 array layout from the row: DRC clean, LVS correct (`domem8t_array16/README.md`) |
| 12/08 | Every B08 periphery cell has a layout (the sense amp last); cell and row checks rerun |

---

## 8. Files

| Repo file | Contents |
|---|---|
| `reports/domem/README.md` | This page |
| `reports/domem/fig/` | Explanation diagrams (`render.cjs` draws the SVG and PNG; run `node render.cjs`, which needs `sharp`, or set `CIM_NODE_MODULES`) |
| `reports/domem/domem8t_cell/`, `domem8t_row16/`, `domem8t_array16/` | Cadence schematics, testbenches and waveforms of each level (sections 2 and 5), DRC / LVS screenshots, and reduced-resolution layout views of the cell and the row (`*_layout.png`; the full-resolution layout screenshots stay local) |
| `reports/domem/domem8t_array16/README.md` | 16 × 16 array layout: routing, pins, DRC / LVS (12/07) |
| `docs/cim-chip-guide/blocks/domem.js` | Guide page for B12 (the spec) |
| `docs/architecture/12-domem/` | Block drawing (10/26; older signal names, see section 2.4) |
| `rtl/periph_ctrl.v` | B08 control that drives every DOMEM wordline and enable |
| `tb/periph_ctrl/tb_periph_ctrl.v` | Contains a behavioural DOMEM model (`DM_MEM`) used to test B08 |
| `tb/periph_ctrl/ams/` | Whole-memory AMS testbench; `mem_arrays.v` also models DOMEM |
| `reports/tb_mem_ams/` | AMS results; `fig/mem_cells.png` also draws `domem8t_cell` with its sizes |
| `scripts/full_chip_flow/4_synthesis/sim/macro_models.v` | Behavioural models of the three macros (`dm_macro` is the DOMEM) for chip-level simulation |

The Cadence views (schematic, layout) live in the Cadence library on EECG, not in git.
