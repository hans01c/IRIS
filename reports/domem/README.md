# B12 DOMEM 16 × 16 (data-output memory)

Owner: Hans. Last updated: 2026-11-18.

Spec sources: `docs/cim-chip-guide/blocks/domem.js` (B12), `wl-driver.js` (B08, which runs DOMEM),
`cim-interface.js` (07), the job schedule `CIMModel.job()` in `site/model.js`, and the paper
(Ju et al., JSSC 2025, Sec. II-A and Fig. 4(b)).

> The cell is chosen and drawn (`domem8t_cell`, section 5), and the whole DOMEM runs in the
> whole-memory AMS testbench `tb_mem_ams`. Tests so far use lumped bitline capacitors; no corners,
> margins or layout yet, and every timing number is still a placeholder.

## Progress

| Date | Item | Status |
|---|---|---|
| 10/26 | Role, size (16 × 16), row mapping, sequential access | Confirmed in the guide (hardware v1) |
| 11/10–11/11 | DOMEM control in B08 `periph_ctrl.v` (decode, `dm_wwl`/`dm_rwl`, phases) | Done in RTL; passes the B08 testbench with a behavioural DOMEM model |
| 11/15 | Cell choice (guide task 1) | **Done**: `domem8t_cell`, dual-port 8T as in paper Fig. 4(b) (section 5) |
| 11/16 | `domem8t_row16`, `domem8t_array16` schematics | Done |
| 11/16 | Single-cell and 16 × 16 array testbenches (task 2, part) | Port-A writes and port-B reads of both values work with lumped capacitors (section 5); SNM, disturb, margins, retention not done |
| 11/17 | Periphery (task 3) | Schematic done with the B08 cells (section 6), wired in `tb_mem_ams` |
| 11/17 | Whole-memory AMS simulation (`reports/tb_mem_ams/`) | Ideal model: `AMS PASS`, including 16 DOMEM rows written and read back. Transistor-level run finished; its log is not recorded yet |
| — | Loaded slices and full patterns (task 4) | Not started |
| — | Layout, DRC/LVS, extraction (task 6) | Not started |

## Files and locations

| Repo file | Contents |
|---|---|
| `docs/cim-chip-guide/blocks/domem.js` | Guide page for B12 (the spec) |
| `docs/architecture/12-domem/` | Block drawing (10/26; older signal names, see section 4) |
| `rtl/periph_ctrl.v` | B08 control that drives every DOMEM wordline and enable |
| `tb/periph_ctrl/tb_periph_ctrl.v` | Contains a behavioural DOMEM model (`DM_MEM`) used to test B08 |
| `tb/periph_ctrl/ams/` | Whole-memory AMS testbench; `mem_arrays.v` also models DOMEM |
| `reports/tb_mem_ams/` | AMS results; `fig/mem_cells.png` draws `domem8t_cell` with sizes |
| `reports/domem/README.md` | This page |
| `reports/domem/*.png` | Schematics, testbenches and waveforms (section 5) |
| `models/` (planned) | A 16 × 16 behavioural model for chip-level simulation (guide deliverable) |

Cadence views (schematic, layout) live in the Cadence library on EECG, not in git. Calibre reports
also stay on EECG (they contain TSMC rule content); record their results in this page.

---

## 1. What DOMEM does

DOMEM keeps the CCU's eight raw dot-product results until post-processing reads them.
**It does no arithmetic.** 16 rows × 16 bits = 256 bits = exactly eight 32-bit results.

```
             write (port A)                                   read (port B)
 CCU ACC32 ──► 07 picks low or high 16 ──► DOMEM row ──► 08 RET_HOLD[15:0] ──► 07 LO16 / DATA_REG ──► 13 post-processing
             (m_wdata, straight to the                  (dm_sensed)            {high, low} = raw32
              DOMEM write drivers)
```

Every access is one command from 07, run by 08 (B08). DOMEM itself has no FSM, no address register
and no clock: CLK drives B08's and 07's registers, not the cells.

---

## 2. Organization and row mapping

| Item | Value |
|---|---|
| Size | 16 rows × 16 bits = 256 bits |
| Contents | 8 results (slots), signed 32-bit each |
| Slot | s = 4g + j, with g = input group 0–1, j = output channel 0–3 |
| Low half | row 2s = `raw_sum[s][15:0]` |
| High half | row 2s + 1 = `raw_sum[s][31:16]` |
| Address | `{slot[2:0], half}`: the row number itself |

Example: g = 1, j = 2 → slot 6 → rows 12 and 13. A result of −6 = `0xFFFFFFFA` is stored as
row 12 = `0xFFFA`, row 13 = `0xFFFF`.

**Rebuild a result as `{high, low}`.** Never sign-extend the low half on its own.

---

## 3. Operations

DOMEM sees only two commands, both from 07 through 08. They never overlap.

| Command (07 → 08) | Port | Phases (B08) | Clocks incl. 07 |
|---|---|---|---|
| DM WRITE (target `10`, op `01`) | A | PREP → GAP → ACCESS → RELEASE → RECOVER | 9 |
| DM READ (target `10`, op `00`) | B | PREP → GAP → ACCESS → SENSE → CAPTURE → RELEASE → RECOVER | 11 |

(Every phase 1 clock for now; the real counts come from DOMEM measurements, section 9.)

### Which DOMEM controls are on in each phase

| Phase | WRITE (port A) | READ (port B) |
|---|---|---|
| PREP | `dm_wdrv_en` (data onto BL_A/BLB_A) | `dm_pre` (precharge BL_B/BLB_B) |
| GAP | `dm_wdrv_en` | all off (precharge off before the WL rises) |
| ACCESS | `dm_wdrv_en`, `dm_wwl[row]` | `dm_rwl[row]` |
| SENSE | — | `dm_rwl[row]`, `dm_sae` |
| CAPTURE | — | `dm_rwl[row]`, `dm_sae`; 08 loads `dm_sensed` into `RET_HOLD[15:0]` on this edge |
| RELEASE | `dm_wdrv_en` (data held after the WL falls) | all off |
| RECOVER | all off | all off |

### DOMEM traffic in one job (from `CIMModel.job()`, every phase 1 clock)

| | Count | Clocks | Share of the 1,947-clock job |
|---|---|---|---|
| Writes (write-back, 2 per slot) | 16 | 144 | 7.4% |
| Reads (before post-processing, 2 per slot) | 16 | 176 | 9.0% |

Order inside a job: all eight slots are computed and written back (low, then high) first; only then
are the 16 rows read for post-processing.

---

## 4. Interface

Signals as on the current guide page (`domem.js`, `wl-driver.js`), which follow `periph_ctrl.v`.
The 10/26 drawing in `docs/architecture/12-domem/` still shows the older `dm_addr` + `dm_wwl_en` /
`dm_rwl_en` style; the guide page wins.

| Signal | Width | From → to | Meaning |
|---|---|---|---|
| `dm_wwl` | 16 | 08 → DOMEM | Port-A write wordline, one-hot0 (decoded in 08) |
| `dm_rwl` | 16 | 08 → DOMEM | Port-B read wordline, one-hot0 (decoded in 08) |
| `dm_wdrv_en` | 1 | 08 → DOMEM | Port-A write drivers on |
| `dm_pre` | 1 | 08 → DOMEM | Port-B precharge / equalize |
| `dm_sae` | 1 | 08 → DOMEM | Port-B sense enable |
| `dm_wdata` | 16 | 07 → DOMEM | Write data = 07's `m_wdata` (low or high half of ACC), wired straight to the write drivers at the top level |
| `dm_sensed` | 16 | DOMEM → 08 | Port-B sense output, valid only inside the characterized capture window |

Supply: VDD_CIM / VSS_CIM (custom domain). Reset does not erase DOMEM; it only invalidates the job.

---

## 5. The cell: `domem8t_cell` (chosen 11/15)

The paper's dual-port 8T (Fig. 4(b)): a 6T latch with a second access pair. Cadence library
`final_project_lib`; all L = 60 nm.

| Transistors | Type, W | Connection |
|---|---|---|
| MN0, MN1 | nch 240n | pull-down (cross-coupled, Q / QB) |
| MP0, MP1 | pch 120n | pull-up |
| MA0, MA1 | nch 120n | port A access: BL_A ↔ Q, BLB_A ↔ QB, gate WL_A |
| MB0, MB1 | nch 120n | port B access: BL_B ↔ Q, BLB_B ↔ QB, gate WL_B |

| Item | Value |
|---|---|
| Wordlines per row | 2: WL_A (write), WL_B (read) |
| Bitlines per column | 2 pairs: BL_A/BLB_A (write), BL_B/BLB_B (read) |
| Cell ratio | pull-down / access = 2 |
| Hierarchy | `domem8t_cell` → `domem8t_row16` (16 cells, shared WL_A / WL_B) → `domem8t_array16` (16 rows) |
| Array total | 256 cells × 8 = 2,048 transistors, periphery excluded |

In the paper, DOMEM is 128 × 128 and does two reads and one write within one clock cycle. Our chip
runs **one operation at a time**, so the second port is not needed for throughput; it separates the
write bitlines from the read bitlines. **Port B is not read-isolated**: both pairs touch the same
latch, so a port-B read can disturb the cell like a 6T read (read SNM still to be checked).

Port B reads differentially, so B08's differential sense amp fits directly. A read of Q = 1 keeps
BL_B high and discharges BLB_B. In the array, row and cell instance names are not in order (for
example `I11` is row 9), but every row and column is connected correctly (checked from the
`mem_dump.txt` text dump).

### Schematics

| File | What |
|---|---|
| `domem8t_cell.png` | The 8T cell with sizes |
| `domem8t_row16.png` | 16 cells sharing WL_A / WL_B, bitlines per column |
| `domem8t_array16.png` | 16 rows, buses `WL_A<15:0>`, `BL_B<15:0>`, … |

### Testbenches (lumped bitline capacitors `cbl`, ideal pulse sources, 40 ns)

| File | What it runs | Result |
|---|---|---|
| `tb_domem8t_cell.png`, `tb_domem8t_cell_waveform.png` | One cell with `bl_precharge` on port B: write 1 (BL_A high) via WL_A, precharge, read via WL_B; then write 0 and read again | First read: BLB_B discharges, BL_B stays high (Q = 1). Second read: BL_B discharges (Q = 0). Both values written and read correctly |
| `tb_domem8t_array16.png`, `tb_domem8t_array16_waveform.png` | The 16 × 16 array, row 0 active (other WLs held at 0), all 16 columns | Same sequence; columns 0 and 15 shown, both read back correctly |

Not done yet: read SNM and read disturb, write margin, retention, corners, real bitline loads
(the AMS testbench uses the drawn array but still no layout parasitics).

---

## 6. Internal hardware

| Element | Size / role |
|---|---|
| Cells (`domem8t_cell`) | 16 × 16; 256 bits |
| Row decode | One 4 → 16 decode inside 08's `periph_ctrl` (of the address 07 holds); no DOMEM address register |
| Port-A write-WL drivers | 16 `wl_buffer` (2 inverters, 1u/0.5u → 4u/2u), each loaded by 16 port-A access gates + wire |
| Port-B read-WL drivers | 16 `wl_buffer`, each loaded by 16 port-B access gates + wire |
| Port-A write drivers | 16 `write_driver` (tri-state, BL_A = DIN, BLB_A = NOT DIN), full-row writes |
| Port-B precharge | 16 `bl_precharge` (3 PMOS 1u), PRE_B from one inverting `cutb_driver` |
| Port-B sense | 16 `sense_amp` (StrongARM latch; outputs reset to 0 when SAE is low) |
| WE / SAE buffers | one `wl_buffer` each |
| Periphery total | 622 transistors (`reports/tb_mem_ams/README.md`) |
| First capture | 08's `RET_HOLD[15:0]`, before cleanup |
| 32-bit assembly | 07: low in `LO16`, high in `DATA_REG[15:0]` |

Not needed in this design: port-A sense amps, port-B write drivers. Total analog nets: 64 bitlines
(2 pairs × 16 columns) and 32 wordlines.

---

## 7. Rules

1. **Port A and port B never on together**, even at different rows. (08 guarantees this: one
   command is either a read or a write.)
2. **A result is not one atomic 32-bit write.** Between the low write and the high write, the memory
   holds new-low + old-high. The controller protects this: no DOMEM read until all eight pairs have
   committed; a fault or reset invalidates the job.
3. `dot_commit` comes only after the high write has physically completed (08's response accepted).
4. ACC and the slot number stay held through both writes of a pair.
5. Every successful job overwrites all 16 rows, so no preload, clear sweep or extra host command.
6. "Done" means the timed sequence ran: no write-verify, read-back check or ECC.

---

## 8. Agreements with other blocks

| With | Agreement |
|---|---|
| 08 periph_ctrl (Hans, Irene) | 08 decodes the row and drives `dm_wwl` / `dm_rwl` / `dm_pre` / `dm_sae` / `dm_wdrv_en`; DOMEM's measured windows set `T_DM_WR` and `T_DM_RD` |
| 07 CIM interface (Ana) | Holds the command and `m_wdata` stable through the whole transaction; assembles `{high, low}` |
| 11 CCU (Ana) | ACC stays held through both writes; write-back timing E+1 / E+10 / E+18 on the CCU page |
| 03 controller (Jiawei) | Writes low then high per slot; no reads before all eight commits |
| 13 post-processing (Jiawei) | Receives the 32-bit raw result `{high, low}` |

---

## 9. Layout work and measurements

DOMEM is a custom (layout) block. The order below follows the guide's tasks.

1. **Decide the cell** (section 5). Done on 11/15.
2. **Single cell** (task 2), partly done on 11/16 (writes and reads of both values): both states; port-A writes 0→1 and 1→0; port-B reads; read SNM and
   read disturb; write margin; retention; include the loading of the idle access pair.
3. **Periphery** (task 3; schematic done on 11/17 in `tb_mem_ams`), shared with B08 (`reports/periph_ctrl/README.md` section 7): 16 + 16 WL
   drivers, 16 write-driver pairs, 16 precharge and 16 sense channels.
4. **Loaded slices and patterns** (task 4): one full row (16 cells + wire) and one full column
   (16 cells + parasitics); `0x0000` / `0xFFFF`, checkerboards, walking bits, overwrite and neighbour
   checks; low ≠ high halves and negative 32-bit values.
5. **Layout** (task 6): pitch-match the periphery to the cell; 64 separate bitlines and 32 wordlines;
   DRC and LVS; extraction.
6. **Re-measure after extraction** and hand the windows to B08.
7. **Deliverables**: GDS, LEF, SPICE and the needed timing views; the 16 × 16 behavioural model
   (never synthesized next to the custom macro); measured write/read windows and the sense →
   `RET_HOLD` setup/hold.

### Measurement table (to fill in; feeds B08's parameters)

| What to measure | Phase | B08 parameter |
|---|---|---|
| Write drivers settle BL_A/BLB_A before the WL rises | PREP, GAP | `T_DM_WR` [3:0], [7:4] |
| Write WL on long enough to flip the cell (worst corner) | ACCESS | `T_DM_WR` [11:8] |
| Data held after the write WL falls | RELEASE | `T_DM_WR` [19:16] |
| Nodes settled before the next command | RECOVER | `T_DM_WR` [23:20], `T_DM_RD` [23:20] |
| Precharge restores BL_B/BLB_B to VDD | PREP | `T_DM_RD` [3:0] |
| Gap between precharge off and read WL on | GAP | `T_DM_RD` [7:4] |
| Read WL on, enough bitline difference for the sense amp | ACCESS | `T_DM_RD` [11:8] |
| Sense output settled | SENSE | `T_DM_RD` [15:12] |
| Sense output still valid at the CAPTURE edge (hold) | CAPTURE | — (check, not a count) |
| Read WL and sense off without disturbing the cell | RELEASE | `T_DM_RD` [19:16] |

Convert each with `N = ceil(minimum time / Tclk)`, check `N × Tclk` against any maximum window, and
update the defaults in `rtl/periph_ctrl.v` (see `reports/periph_ctrl/README.md` section 2).

---

## 10. Open items

1. Read SNM / read disturb on port B at the chosen sizing (pull-down / access = 2), write margin and
   retention, at corners.
2. Record the DOMEM part of the transistor-level `tb_mem_ams` run (its DOMEM reads start at 12.98 µs).
3. Every phase count for `T_DM_WR` and `T_DM_RD` (measurement table above).
4. Layout, DRC/LVS and extraction.
5. Where the 16 × 16 behavioural model lives (`models/` is the natural place) and who uses it at chip
   level. `tb/periph_ctrl/ams/mem_arrays.v` already contains one for the AMS testbench.

DOMEM does not need the PUF BL = BLB = 0 pull-downs; those are for the Weight SRAM only.
