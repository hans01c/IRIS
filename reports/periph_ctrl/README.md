# B08 WL drivers, phase sequencing and memory periphery (periph_ctrl)

Owners: Hans, Irene (the guide says the split is still to be confirmed). Last updated: 2026-11-12.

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
| — | Synthesis (`scripts/periph_ctrl/`) | Not yet run on UG |
| — | Precharge, sense amps, weight-line buffers, CUTB driver | Not started |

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
| `reports/periph_ctrl/*.rpt` | Synthesis reports, once run on UG (area, constraints, setup, hold, power) |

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

### 4.1 Ports (34 ports, 415 bits)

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
| | `puf_fbcut` | out | 1 | 1 = cut the cell feedback (CUTB = 0); PUF_EVAL only |
| | `puf_eval` | out | 1 | 1 = write drivers pull BL and BLB both low; only while `puf_fbcut = 1` |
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
ws_wl  = (is_ws && (wwl || rwl || peval)) ? (32'd1 << m_addr) : 0;  // right array + CTRL_Q + address decode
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
overlapping a wordline, `puf_eval` only inside `puf_fbcut`, and the WL off before the feedback rejoins.
Synthesis scripts are in `scripts/periph_ctrl/`; **not yet run on UG**.

---

## 5. Agreements with other blocks

| With | Agreement |
|---|---|
| 07 CIM interface (Ana) | One command at a time; command fields held from ISSUE to the next command; the response is taken only while `m_quiescent` |
| 09 Weight SRAM (Alex) | `ws_sensed` valid only during SAE; PUF sequence as in weight-sram.js; write drivers need a BL = BLB = 0 mode |
| 10 DAMEM, Group MUX (Irene, Ana) | Cells output A AND W; the inverting Group MUX gives NAND bytes; `ccu_in` valid only during `da_eval` |
| 12 DOMEM (Hans) | Port A writes, port B reads, never at the same time; each result takes two rows (low 16, high 16) |
| Digital top (proposal) | periph_ctrl sits close to the memories so the WL decode, weight lines and the 128-bit `ccu_in` stay short |

---

## 6. Open items

1. **B08 split**: after merging Irene's wl-driver and Hans's pulse-gen, who builds which custom circuits (see 7.3).
2. **PUF_EVAL phase order** is Ana's proposal (the guide says "Hans and Irene to confirm").
3. **Every phase duration**: waits for the custom circuit measurements.
4. **Whether DAMEM compute needs a precharge**: depends on the 9T cell's compute path (`da_pre` kept for now).
5. **Digital top** and where periph_ctrl sits in it (proposal).
6. **Write driver PUF mode**: the Weight SRAM copy needs BL = BLB = 0 while `puf_eval` = 1; the 11/12
   schematic does not have it yet (section 9).
7. Digital (VDD_DIG) to custom (VDD_CIM) interface: both supplies are nominally 1.0 V, so no level
   shifters, but this must be confirmed with the PDK.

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
| **CUTB driver** | 1 line to all 512 FBC switches | — | — | `puf_fbcut` |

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
| CUTB | One line to 512 switches, so a heavy load; CUTB must stay low long enough (simulated about 1.4 ns); fixed at 1 in normal mode, never floating |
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
   16 cells plus wire and measure rise/fall time and delay. 11/12: write driver schematic done, see
   section 9.)
2. **Measure** the minimum time each phase needs and the maximum it may last (table below), across
   corners and mismatch.
3. **Convert to clock counts**, put them in the section 2 parameters, rerun RTL simulation and synthesis.
4. **Layout**: pitch-match to the cells; DRC and LVS.
5. **Re-measure after extraction**, and update the counts again.

### 7.5 Measurement table (to fill in)

| What to measure | Phase | Parameter |
|---|---|---|
| Precharge restoring the bitlines to VDD | PREP | [3:0] of `T_WS_RD`, `T_DM_RD`, `T_DA_CP` |
| Gap between precharge off and WL on | GAP | [7:4] |
| WL fully on and enough bitline difference developed | ACCESS | [11:8] |
| Sense amp output settled | SENSE | [15:12] |
| Write: overpowering the cell while the WL is on | ACCESS | [11:8] of `T_WS_WR`, `T_DA_WR`, `T_DM_WR` |
| Write: how long the data must be held after the WL falls | RELEASE | [19:16] |
| Nodes settled before the next command | RECOVER | [23:20] |
| DAMEM compute output settled through the Group MUX | ACCESS + SENSE | `T_DA_CP` |
| CUTB low, WL on, WL off first, settling after the feedback rejoins | PF_CUT … PF_JOIN | `T_WS_PF` |

These measurements are also the deliverable of guide B08 task 7 (Tclk and the clock count of each phase).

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
| BL tri-state inverter | `MP_BL_EN` (gate `WE_B`) + `MP_BL_DATA` (gate `DIN_B`) in series to VDD; `MN_BL_DATA` (gate `DIN_B`) + `MN_BL_EN` (gate `WE`) in series to VSS | P 2 µm each, N 1 µm each | `BL = DIN` while `WE` = 1 |
| BLB tri-state inverter | Same, with the data gates on `DIN` | Same | `BLB = DIN_B` while `WE` = 1 |

With `WE` = 0 both enable devices in each stack are off, so BL and BLB float (high-Z) and the precharge
and the cell can drive them during reads.

| Pin | Connects to (top level) |
|---|---|
| `WE` | `ws_wdrv_en`, `da_wdrv_en` or `dm_wdrv_en` from periph_ctrl (one line shared by the 16 columns of an array) |
| `DIN` | `m_wdata[k]` from 07, column k |
| `BL`, `BLB` | Column k bitline pair of the array |

![Write driver schematic](write_driver/write_driver.png)

### 9.1 Test 1: drive (WE = 1)

`tb_write_driver`: VDD = 1 V, `WE` = 1 V DC, `DIN` a 0 → 1 V pulse (50 ps edges, 5 ns period, 1 ns delay),
20 fF on each of BL and BLB.

![Write driver testbench](write_driver/tb_write_driver.png)

**Result**: BL follows DIN and BLB is its complement, full 0 to 1 V swing, over 15 ns.

![Drive waveform, WE = 1](write_driver/tb_write_driver_waveform_we1.png)

### 9.2 Test 2: high-Z (WE = 0)

Same sources with `WE` = 0 V; BL is held up by 100 kΩ to VDD and BLB held down by 100 kΩ to ground
(weak keepers standing in for a precharged line), plus the 20 fF loads.

![High-Z testbench](write_driver/tb_write_buffer_hi-z.png)

**Result**: the driver does not pull the lines: BL stays near 1 V and BLB near 0 V. On every DIN edge
there is a small spike (BL about 0.93 to 1.03 V, BLB about −25 to +50 mV, read off the plot) that
decays with τ = 100 kΩ × 20 fF = 2 ns. The likely cause is gate-drain coupling from the data
transistors, which sit next to BL/BLB in the stack.

![High-Z waveform, WE = 0](write_driver/tb_write_driver_waveform_hi-z_we0.png)

### 9.3 Test 3: write against the resting level, then release (DIN = 0)

`DIN` = 0 V DC; `WE` pulses high from 5 to 10 ns; same 100 kΩ keepers and 20 fF loads.

![Dynamic testbench, DIN = 0](write_driver/tb_write_driver_dynamic_din0.png)

**Result**: while WE = 1 the driver pulls BL from 1 V to 0 and BLB from 0 to 1 V, overpowering the keepers.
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
5. **Coupling** (suggestion): during a read, a changing `m_wdata` couples tens of mV into a precharged
   bitline (test 2). Either keep `m_wdata` stable while any read is in SENSE, or swap each stack so the
   enable transistors sit next to BL/BLB (their gate `WE` does not move during reads). Check against the
   sense amp margin once it exists.
6. **Sharing**: the `WE` → `WE_B` inverter can be one per array instead of one per column; size it for 16
   loads.
