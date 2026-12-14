# Full chip: padframe, top-level assembly, DRC / LVS / PEX, corners

Block 15 Padframe (owner Hans, `docs/cim-chip-guide/blocks/padframe.js`). This page is the plan and
the runbook for joining the three memory macros and the APR'd `digital_top` into `cim_core`
(Innovus, section 3), putting `cim_core` into a padframe, and taking `chip_top` through Calibre DRC,
LVS and PEX and the post-PEX corner simulations. The scripts are in
[`scripts/full_chip/`](../../scripts/full_chip/README.md).

> **Status (12/13).** The three memory macros are DRC / LVS clean. `cim_core` is placed and routed
> in Innovus, clean in Innovus's own checks (section 3). `digital_top` is in `final_project_lib`
> (layout, schematic, symbol), and so is the imported `cim_core` layout (`ccCheck()` clean,
> `ccPower()` done); its schematic (B4) and Calibre have not run yet. The pad list is a **proposal**. The pad cells are **TBD** until the TA's example
> padframe is probed. The chip plan below uses **ASSUMED** pad sizes and an ASSUMED `digital_top`
> size. The generator `chip_gen.py` was tested only on made-up probe data.
>
> Schedule (`docs/requirements/final-project.md`, course announcements override it): layout and
> padframe were due about 12/4; the final report with full-chip DRC + LVS is due about 12/22 (TBD).

| Item | Owner | Status | Notes |
|---|---|---|---|
| `digital_top` (APR run 6) | Jiawei | **Done** | Calibre DRC clean and LVS correct on the Virtuoso import; signoff setup +0.005 ns, hold +0.029 ns; about 191 × 367 µm; M1–M8 only, so M9 / AP are free above it (`reports/digital_top/README.md`) |
| `domem_macro` | Hans | **Done** | DRC 0, LVS CORRECT; 127.0 × 111.4 µm (LEF); PEX not run (`reports/mem_array/README.md`) |
| `damem_macro` (Ana's `dagm_macro` + B08 periphery) | Hans; `dagm_macro`: Ana, Irene | **Done** | DRC 0, LVS CORRECT; 121.9 × 311.8 µm (LEF); PEX not run |
| `weight_sram_macro` (Alex's array + B08 periphery) | Hans; array: Alex | **Done** (12/10) | DRC 0, LVS CORRECT; 110.1 × 159.5 µm (LEF); PEX not run |
| `mem_arrays` top level (3 macros in one layout) | Hans | **Dropped** (12/10) | the three macros go straight into `cim_core` (`reports/mem_array/README.md`, section 2) |
| `digital_top` in `final_project_lib` (Hans's run of the flow) | Hans | **Imported** (12/13) | layout (via cells copied with it), schematic (13 742 instances, `basic` + `tcbn65gplus` only) and symbol (30 terminals with `DVDD` / `DVSS`); Calibre on this import not run yet |
| `cim_core` = `digital_top` + the 3 macros, routed by Innovus + supply pins | Hans (with Jiawei for `digital_top`) | **Imported** (12/13) | section 3: 499.6 × 366.6 µm; Innovus connectivity and `verify_drc` clean; in `final_project_lib` with `ccCheck()` clean and `ccPower()` done; next: Verilog In of `cim_core.v` (B4), Calibre |
| Pad list, pin assignment | Hans | Proposal | `scripts/full_chip/pad_list.csv`, section 2 |
| Pad cells (names, terminals) | Hans | Not started | `pad_cells.csv`: TBD until `chProbePads()` has run |
| `chip_padframe` + `chip_top` generator | Hans | Written | `chip_gen.py`; tested on a synthetic probe only |
| Full-chip DRC / LVS | Hans | Not started | section 5, steps 7–8 |
| PEX: macros, then `chip_top` | Hans; macro owners for their arrays | Not started | `group_mux` block PEX was done on 11/24 (`reports/group_mux/README.md`) |
| Post-PEX corners | each block owner, Hans for the chip | Not started | Weight SRAM array schematic corners are done (`reports/weight_sram/`) |

## 1. Chip plan (draft)

![chip_top plan, draft](fig/chip_plan_draft.png)

`py -3 scripts/full_chip/chip_gen.py --draft`. The pad width (60 µm) is **ASSUMED**. The ring depth
(237.1 µm left / right, 194.4 µm top / bottom) is the team's measurement of the TA's DigAna example
(`docs/floorplan/floorplan-chip.png`). The core is the `cim_core` plan of section 3
(`scripts/full_chip/cim_core/cim_core_plan.json`), with `digital_top` at its run-5 size
(191 × 367 µm, ASSUMED).

| | Draft value |
|---|---|
| Die | 1050.2 × 831.8 µm = **0.87 mm²** (handout: about 4 mm² including the padframe, so it fits) |
| Opening inside the ring | 576 × 443 µm = core + 2 × (18 µm supply bus + 20 µm gap) |
| Core (`cim_core`) | 499.9 × 367 µm, centred; CIM / DIG boundary 293.9 µm from its left edge (middle of the gap between `damem_macro` and `digital_top`) |
| Pads | 17 pads + 2 PRCUTA cuts + 4 corners (the 11/02 draft had 20 pads: 7 signal, 10 supply, 3 NC) |

The DigAna opening (355 × 270 µm, `docs/floorplan/floorplan-core.png`) is **too small** for this
core. The ring has to grow; the generator sizes the die from the core, the bus and the pads.

Hierarchy (library in brackets):

```
chip_top                     [final_project_lib]
├── XPADFRAME  chip_padframe [final_project_lib]: 4 corners, 17 pads, 2 PRCUTA, fillers, 17 bond pads
├── XCORE      cim_core      [final_project_lib] (or digital_top alone, for a first flow test)
│   ├── U_DIG  digital_top          [final_project_lib: Hans's APR run, imported 12/13 (A3)]
│   ├── U_WS   weight_sram_macro    [final_project_lib]
│   ├── U_DM   domem_macro          [final_project_lib]
│   ├── U_DA   damem_macro          [final_project_lib]
│   └── Innovus signal routing + ccPower() supply wires and pins
└── wires      supply buses, pad stubs, core straps, 7 signal routes, a label + pin on every bond pad
```

## 2. Pad ring (proposal)

Two domains, as in TUT05:

- **DIG** (right side, right parts of top and bottom): digital I/O pads (`tpfn65gpgv2od3`) with level
  shifters, 1 V core supply `VDD_DIG`, 2.5 V I/O supply `VDDIO` / `VSSIO`. TUT05 2.2: the supply pads
  of both voltages and their grounds must be in the digital domain. **The 11/02 draft
  (`docs/floorplan/padframe-draft.png`) had `VDDIO` / `VSSIO` in the CIM part; this proposal moves
  them.**
- **CIM** (left side, left parts of top and bottom): `VDD_CIM` / `VSS` pads for the memory macros
  (`tpan65gpgv2od3`), the analog ESD rails `VDD_ESD` / `VSS_ESD` (TUT05 4.1; VSS for ESD is bonded to
  GND), between two `PRCUTA` cuts (TUT05 4.3) that sit above and below the CIM | DIG boundary of the
  core.
- **All grounds are one net, `VSS`**: PRCUTA cuts the VDD rails but keeps VSS connected (TUT05 4.3),
  so separate ground names would be shorted in LVS anyway. The two VDDs stay separate, so CIM and
  digital currents can still be measured apart (padframe.js). TO CONFIRM (open question 2).
- Signal pads on the right, in `digital_top`'s right-edge pin order (`pin_placement.tcl`);
  `DONE_IRQ` at the bottom right.
- One `VDDIO` / `VSSIO` pair. The draft had two pairs and 3 NC pads. Add a pair (role `io_vdd` /
  `io_vss` in `pad_list.csv`) if the app note's simultaneous-switching rule asks for it (open
  question 5).

`py -3 scripts/full_chip/chip_gen.py --pinout` (cells: `pad_cells.csv`, TBD until probed):

| Side | # | Pad | Net on bond pad | Role | Domain | Dir | Core net | Cell |
|---|---|---|---|---|---|---|---|---|
| T | 1 | VDD_CIM_T | VDD_CIM | cim_vdd | CIM | inputOutput | VDD_CIM | tpan65gpgv2od3/TBD |
| T | 2 | VSS_CIM_T | VSS | cim_vss | CIM | inputOutput | VSS | tpan65gpgv2od3/TBD |
| T | 3 | CUT_T | - | cut | - | - | - | tpan65gpgv2od3/PRCUTA |
| T | 4 | VDD_DIG_T | VDD_DIG | core_vdd | DIG | inputOutput | VDD_DIG | tpfn65gpgv2od3/TBD |
| T | 5 | VSS_DIG_T | VSS | core_vss | DIG | inputOutput | VSS | tpfn65gpgv2od3/TBD |
| R | 1 | CLK | CLK | dig_in | DIG | input | CLK | tpfn65gpgv2od3/TBD |
| R | 2 | RST_N | RST_N | dig_in | DIG | input | RST_N | tpfn65gpgv2od3/TBD |
| R | 3 | TEST_SCAN | TEST_SCAN | dig_in | DIG | input | TEST_SCAN | tpfn65gpgv2od3/TBD (pull-down, if the library has one) |
| R | 4 | CS_N | CS_N | dig_in | DIG | input | CS_N | tpfn65gpgv2od3/TBD |
| R | 5 | MOSI | MOSI | dig_in | DIG | input | MOSI | tpfn65gpgv2od3/TBD |
| R | 6 | MISO | MISO | dig_out | DIG | output | MISO | tpfn65gpgv2od3/TBD |
| B | 1 | VDD_CIM_B | VDD_CIM | cim_vdd | CIM | inputOutput | VDD_CIM | tpan65gpgv2od3/TBD |
| B | 2 | VSS_CIM_B | VSS | cim_vss | CIM | inputOutput | VSS | tpan65gpgv2od3/TBD |
| B | 3 | CUT_B | - | cut | - | - | - | tpan65gpgv2od3/PRCUTA |
| B | 4 | VDDIO | VDDIO | io_vdd | DIG | inputOutput | - | tpfn65gpgv2od3/TBD |
| B | 5 | VSSIO | VSSIO | io_vss | DIG | inputOutput | - | tpfn65gpgv2od3/TBD |
| B | 6 | DONE_IRQ | DONE_IRQ | dig_out | DIG | output | DONE_IRQ | tpfn65gpgv2od3/TBD |
| L | 1 | VDD_ESD | VDD_ESD | esd_vdd | CIM | inputOutput | - | tpan65gpgv2od3/TBD (bond to the VDD_CIM supply, ASSUMED) |
| L | 2 | VSS_ESD | VSS | esd_vss | CIM | inputOutput | - | tpan65gpgv2od3/TBD |

Support cells (TUT05 2.3): 4 corner cells, fillers so that the ring rails are continuous, the two
cut cells, and one bond pad (`tpbn65v`) on every I/O cell. `chip_gen.py` copies how the example
places them.

## 3. `cim_core`: the macros and `digital_top`, routed by Innovus (decided 12/10)

The three memory macros and `digital_top` are fixed hard macros in one standalone Innovus run.
Innovus routes only the signal nets between them (about 315 memory-side pins of `digital_top`,
M2–M8). There are no standard cells, no timing and no power routing, and `periph_ctrl` stays inside
`digital_top`, so nothing in Jiawei's RTL or flow changes. There is no separate `mem_arrays`
layout; the reasons are in `reports/mem_array/README.md`, section 2.

![cim_core plan](fig/cim_core_plan.png)

`py -3 scripts/full_chip/cim_core_gen.py`. **PROPOSAL**; `cim_core_apr.tcl` places the blocks again
with the same rules, using the real LEF sizes.

| Instance | Cell [library] | Orient | At (µm) | Size (µm) | Pins |
|---|---|---|---|---|---|
| `U_WS` | `weight_sram_macro` [final_project_lib] | R0 | (16.9, 207.5) | 110.1 × 159.5 | right: `ws_wl`, `ws_fbcut`, controls (M5); bottom: `m_wdata` (M5), `ws_sensed` (M6); `VDD` / `VSS` on the core's top edge (M6) |
| `U_DM` | `domem_macro` [final_project_lib] | R180 | (0, 12) | 127.0 × 111.4 | right: `dm_wwl`, `dm_rwl` (M4), controls (M6); bottom: `dm_sensed`, `m_wdata`, `VDD`, `VSS` (M5) |
| `U_DA` | `damem_macro` [final_project_lib] | R0 | (157.0, 25.2) | 121.9 × 311.8 | right: `ccu_in`, `grp_sel` (M3), `da_wwl`, `weight_lines`, `da_wdrv_en` (M8); top: `m_wdata` (M7), `VDD` / `VSS` (M6) |
| `U_DIG` | `digital_top` [final_project_lib] | R0 | (309, 0) | 191 × 367 (run 5, **ASSUMED**) | left: memory side (M3); right: the 7 chip pins (M3) |

Core about 500 × 367 µm. Rules: `weight_sram_macro` at the top left, `domem_macro` 12 µm above the
bottom, both right-aligned; `damem_macro` 30 µm to their right and 30 µm below the top; `digital_top`
30 µm further right, in the top right corner, so its chip pins and its top supply ring sit on the
core edge where `chip_gen.py` looks for them. `m_wdata` goes to all three macros. `da_pre` and
`da_eval` of `digital_top` stay open: `damem_macro` has no such pins.

**Supplies.** Innovus keeps a lane free from each memory macro's `VDD` / `VSS` pin to the core edge
(route blockage on the pin's layer, 0.5 µm on each side of the pin). After the import into
Virtuoso, `ccPower()` (`cim_core_post.il`) draws the wire in that lane and puts pins on the core
edge: `VDD_CIM` / `VSS` for the macros, `VDD_DIG` / `VSS` on `digital_top`'s `DVDD` / `DVSS` labels,
and `CLK` … `DONE_IRQ` on `digital_top`'s pin labels. `chip_gen.py`'s straps join them to the ring
bus. Inside `cim_core` the `VSS` pieces are not joined, so the `cim_core` LVS needs "connect nets by
name".

Other route blockage: over `digital_top` on M1–M8 (1 µm short of its left and right edges, where
its pins are). A 1 µm ring along the core edge was dropped after the first run: it covered
`digital_top`'s end pins (`m_wdata[15]` sits 0.15 µm below the top) and gave shorts. `chip_gen.py`
lands only on pins that Innovus already keeps its space to. The macro LEFs block M1–M8 over the
whole macro except a slot from each pin to the macro edge, so nothing is routed over a macro
(Weight SRAM PUF symmetry).

**Checked locally (12/10, `cim_core_gen.py`: 0 problems).**
- Every macro pin has a clear way to its macro edge: no metal of another net within 0.1 µm of it.
- Every macro bus matches the `digital_top` port of the same name in width and direction.
- No signal pin is within 0.7 µm of a supply lane on its layer. The first plan used 1.0 µm
  lanes, and `dm_sensed<15>` sits 0.875 µm from `domem_macro`'s `VDD`, so the lanes are 0.5 µm.
- Every signal pin faces at least 2 µm of free core.
- A dry run of `cim_core_apr.tcl` with the Innovus commands stubbed out gave the same placement.

**Run on UG (12/10).**
- `digital_top`, from Hans's run of the flow (A1): 190.6 × 366.6 µm, 324 pins: 315 on the left,
  9 on the right (the 7 chip pins, `DVDD`, `DVSS`), on M3 and M5.
- `cim_core`: 499.6 × 366.6 µm, 320 nets. The blocks sit where the plan puts them: `U_WS` at
  (16.915, 207.055), `U_DM` at (0, 12), `U_DA` at (157.02, 24.83), `U_DIG` at (309, 0).
- Run 1: 9 `verify_drc` violations. They came from a 1 µm route blockage along the core edge,
  which covered `digital_top`'s end pins (`m_wdata[15]` sits 0.15 µm below the top). The ring was
  removed.
- Run 2: `verifyConnectivity` found no problems, `verify_drc` found no violations, and
  `out/cim_core.gds` was written. The bus netlist was accepted (no fallback needed).
- The one error in the log, `setDesignMode -topRoutingLayer` (IMPTCM-48), was caught by the script;
  that line is removed.

**Imported into Virtuoso (12/13).**
- XStream In of `out/cim_core.gds` straight into `final_project_lib` (B2): one new cell,
  `cim_core`; the 4 instances bound to the blocks already there; 1241 standard vias; 0 errors.
  Instance names are `I__0` … (GDS has none); the scripts find blocks by cell name.
- `ccCheck()`: the three macros sit exactly where Innovus put them (diff 0.000 µm), so the LEF
  origin convention (`ORIGIN -x0 -y0`, `FOREIGN cell x0 y0`) is right. `digital_top` at (309, 0),
  R0. The first call showed `digital_top` as a point because its 260 k-shape layout was not loaded
  yet; the second call was clean.
- `ccPower()` ran without errors.

### Runbook

UG shell is tcsh. The package is `full_chip.tar.gz`, unpacked in `~/CRN65GP` (section 5, step 1).
Its `cim_core_apr/` folder holds `cim_core_apr.tcl`, `digital_top_lef.tcl` and `cim_core/` (macro
LEFs, netlists, `cim_core_post.il`, `cim_core_import.liblist`). `digital_top_src/` holds what
`install.sh` reads.

**Phase A: `digital_top`.** Skip A1 if you already have a finished APR run of `digital_top`.

| # | Where | Step |
|---|---|---|
| A1 | UG | Unzip the course flow (`ece1388_digital_flow_tsmcN65.zip`, Tutorial 3 / 4) into a new folder: `unzip ece1388_digital_flow_tsmcN65.zip -d ~/dig_top_flow`. The flow is then `~/dig_top_flow/ece1388_digital_flow_tsmcN65` (`install.sh` stops with its usage line if the folder has no `setup.csh`). Run `sh ~/CRN65GP/full_chip/digital_top_src/scripts/digital_top/install.sh ~/dig_top_flow/ece1388_digital_flow_tsmcN65`, then `cd` there and `source setup.csh`. Then `cd synth; make synth`, then `cd ../apr; make all`. The checks are those of `docs/jiawei/full_chip_sim.md`, section 2 |
| A2 | UG, `apr/` of the A1 flow | `innovus -no_gui -files ~/CRN65GP/full_chip/cim_core_apr/digital_top_lef.tcl`. It writes `outputs/digital_top.lef` and copies it to `~/CRN65GP/full_chip/cim_core_apr/`, and prints the size and the pins per side: expect about 191 × 367 µm, 7 pins on the right, the memory side on the left. It stops without writing if the design there is not `digital_top` (the Tutorial 4 example in `~/CRN65GP/ece1388_digital_flow_tsmcN65` is a 31.8 × 30 µm multiplier) |
| A3 | Virtuoso | Tutorial 4 §8, ending in `final_project_lib` (done 12/13). (a) New scratch library `DIG_IMPORT` attached to `tsmcN65`; XStream In of `apr/outputs/digital_top.gds` into it (layer map `apr/map_files/streamIn.map`, Ref Lib File `apr/map_files/virtuoso_import.liblist`, "Replace [] with <>", text scale 0.1). (b) CIW: load `cim_core_post.il` (B3), then `ccCopyCell("DIG_IMPORT" "digital_top" "final_project_lib")`: it copies the layout and its `digital_top_VIA*` cells and points the vias at the copies. (c) Verilog In of `apr/outputs/digital_top_apr_for_virtuoso.v` straight into `final_project_lib` (Reference Libraries `basic tsmcN65 tcbn65gplus`, "Full Place and Route" off), **in the Verilog In environment below**. Check: the schematic uses only `basic` and `tcbn65gplus`; the symbol has 30 terminals with `DVDD` / `DVSS` |
| A4 | laptop | Optional: copy `digital_top.lef` to `reports/full_chip/local/` and run `cim_core_gen.py` again. The figure and `cim_core_plan.json` then use the real size; `chip_gen.py --draft` uses the new split |

**Verilog In environment (A3c, B4).** In a Virtuoso started by `startCds`, File → Import → Verilog
fails with `VERILOGIN-540: visadev load failed` (12/13). `ihdl` uses the `xmvlog` that comes with
IC 6.1.7, but takes its library path from the INCISIVE that `startCds` loads, and that INCISIVE has no
`libvisadev.so`. Start Virtuoso for the import from a clean shell instead:
`sh ~/CRN65GP/full_chip/virtuoso_clean.sh &` does it; by hand it is

```
env -i HOME=$HOME USER=$USER LOGNAME=$USER DISPLAY=$DISPLAY TERM=$TERM CDS_LIC_FILE=$CDS_LIC_FILE PATH=/usr/local/bin:/usr/bin:/bin tcsh -f
source /CMC/tools/CSHRCs/Cadence.IC617
source /CMC/tools/CSHRCs/Mentor.Calibre
setenv CMC_TECH /CMC/kits/tsmc_65nm/CRN65GP-OA/PDK_OA
setenv CMCcdsTech ic6-crn65gp
cd ~/CRN65GP
virtuoso &
```

`CMC_TECH` is what `startCds -t ic6-crn65gp` sets; without it the first line of `~/CRN65GP/cds.lib`
(`INCLUDE $CMC_TECH/cds.lib.orig`) is skipped, `basic` and `tsmcN65` are missing, and Verilog In
makes its own `ipin` / `opin` / `iopin` cells in the target library (VERILOGIN-19 in the log) and
writes a default `tech.db` into it (45 layers, no `M1`), which then overrides the library's
`tsmcN65` attachment (TECH-2000203; XStream In fails with XSTRM-79). That happened on 12/13; the fix
is to close Virtuoso and move `final_project_lib/tech.db` out of the library.
Use this session for Verilog In only; everything else (XStream In, layout, Calibre) stays in the
`startCds` session.

**Phase B: `cim_core`.**

| # | Where | Step |
|---|---|---|
| B1 | UG | `cd ~/CRN65GP/full_chip/cim_core_apr`, then `setenv CC_FLOW ~/dig_top_flow/ece1388_digital_flow_tsmcN65` (the flow of A1; Innovus takes the tech LEF and the GDS map from it). Then `innovus -files cim_core_apr.tcl`. The run log is `out/cim_core_apr.log`; `out/conn.rpt` and `out/drc.rpt` should be clean. If `init_design` fails on the macro bus ports, `setenv CC_NETLIST cim_core_apr_bits.v` and run again |
| B2 | UG, then Virtuoso (`startCds`) | Straight into `final_project_lib`, so check first that the GDS creates no cell that is already there. Back up the library: `tar czf ~/final_project_lib_backup.tgz -C ~/CRN65GP final_project_lib`. Then `python3 ~/CRN65GP/full_chip/gds_cells.py out/cim_core.gds`: it lists the cells the GDS defines and the ones it only references, and prints a CIW line; paste it, it must print no `CLASH`. 12/13 run: 10 defined (`cim_core` and 9 via structures named after the tech LEF's vias, `VIA23_1cut` … `VIA78_1cut`, `VIA67_2cut_W` / `_E`), 4 referenced (the four blocks). XStream In made only one cell, `cim_core`: it turned the via structures into 1241 standard vias of the tech file (no via cells), and bound the 4 instances to the blocks in `final_project_lib`; 0 errors, 3 warnings (12/13). Then XStream In of `out/cim_core.gds` into `final_project_lib`, top cell `cim_core`, with the layer map that A3 used. Under More Options, set Ref Lib File Name to `cim_core/cim_core_import.liblist` (`final_project_lib`, `tcbn65gplus`), tick "Replace [] with <>", and use the same text scaling as A3. TO CONFIRM: XStream In accepting its own target in the Ref Lib File; if it refuses, take `final_project_lib` out of that file. To import again later, delete `cim_core` and the via cells `gds_cells.py` lists first |
| B3 | CIW | `load("~/CRN65GP/full_chip/cim_core_apr/cim_core/cim_core_post.il")`, then `ccCheck()`; it must report 0 problems (`ccCheck(t)` fixes an offset macro). Then `ccPower()` once; it saves the layout |
| B4 | Virtuoso (Verilog In environment) | File → Import → Verilog: `cim_core/cim_core.v` into `final_project_lib` (schematic and symbol), Reference Libraries `final_project_lib basic tsmcN65`, "Full Place and Route" off. The four blocks come from their symbols in `final_project_lib` (the macro builders write them; `digital_top`'s from A3c) |
| B5 | Calibre | DRC and LVS on `final_project_lib/cim_core`, from the layout window, set up like `digital_top`'s (Tutorial 4). For LVS, turn on "connect nets by name" (`VSS`, `VDD_CIM`, `VDD_DIG`). Copy back the summaries only (`drc_summary.py`, `lvs_summary.py`) |
| B6 | | Then the padframe: section 5 from step 2, with `chProbeBlock("final_project_lib" "cim_core")` in step 4. `DIG_IMPORT` can be deleted once B5 is clean |

## 4. Top-level assembly (what `chip_gen.py` builds)

- **Ring.** Corners, pads, cuts, fillers and bond pads are placed like the TA's example padframe:
  same orientation and offset per side, corners copied by position, bond pads at the same spot on
  their pad, fillers chosen to close every gap exactly. Pads are spread evenly between anchors; the
  cuts are anchored at the CIM | DIG boundary.
- **Die size** = core + bus + gap on each side + ring depth, grown if a side is too short for its
  pads, rounded to the filler grid.
- **Supply bus** inside the ring, one per domain, C-shaped and open at the cuts: outer track
  `VDD_CIM` or `VDD_DIG`, inner track `VSS`; M7 along top / bottom, M6 along left / right, 4 µm wide,
  2 µm apart (ASSUMED). The `digital_top` ring is also M6 / M7 (Tutorial 4 App. B.4).
- **Stubs** from each supply pad's core pin and from each tie terminal (e.g. a disabled output
  driver of an input pad; terminals and levels from the example's schematic, TO CONFIRM) to the bus
  track of its net.
- **Straps** from every supply label at the core's edge (`DVDD` / `DVSS` stripe ends of
  `digital_top`, the `VDD_CIM` / `VSS` pins that `ccPower()` puts on `cim_core`) to the bus. A strap that would
  come too close to another net is dropped and listed in `chip_gen_check.txt`; a supply with no strap
  at all stops the run.
- **Signal routes** from the pads to the core's pins: M3 horizontal, M4 vertical, 0.5 µm wide, 2 µm
  channel pitch, 2 × 2 vias at bends; every route leaves its cell for 1 µm on the pin's own layer,
  and all via stacks sit outside the cells.
- **Labels**: a label and pin with the pad's net on every bond pad, on the layer the example uses.
  These are the chip's LVS ports.
- **Self-check**: shapes of different nets closer than 0.5 µm, or wires that enter a cell, are
  errors. This is our own conservative check, not the deck; Calibre DRC decides. The via groups
  under wide metal (2 × 2 cuts, 0.5 µm apart) follow the `group_mux` lesson ("vias must come in small
  close groups").

## 5. Runbook

UG shell is tcsh. `<utorid>` and `<ug-host>` are yours. Files that come back from UG go to
`reports/full_chip/local/` (git-ignored).

| # | Where | Step | Command / action |
|---|---|---|---|
| 0 | UG | Environment (VLSI_USER_MANUAL 2.1, 2.13) | `source /CMC/tools/CSHRCs/Cadence.IC617`, `source /CMC/tools/CSHRCs/Mentor.Calibre`, `cd ~/CRN65GP`, `startCds -t ic6-crn65gp` (Verilog In only: the clean session of section 3). Add the DEFINE lines of TUT05 1.2 to `~/CRN65GP/cds.lib` (`tpfn65gpgv2od3`, `tpan65gpgv2od3`, `tpbn65v`) and the TA's `ExamplePadframe` library (Quercus) |
| 1 | laptop | Package | `py -3 scripts/full_chip/cim_core_gen.py` (must end with `problems: 0`), `sh scripts/full_chip/pack_full_chip.sh`, then `scp -O ../full_chip.tar.gz <utorid>@<ug-host>:CRN65GP/` and on UG `cd ~/CRN65GP && tar xzf full_chip.tar.gz` |
| 2 | CIW | Probe the example ring (read-only) | `load("~/CRN65GP/full_chip/chip_probe.il")`, then `chProbePads("ExamplePadframe" "<analog + digital example cell>")`. If a cell we need is not used by the example (e.g. an input pad with pull-down), add it: `chProbePads("ExamplePadframe" "<cell>" '(("tpfn65gpgv2od3" "<cell>")))` |
| 3 | laptop | Pad cells | `scp -O <utorid>@<ug-host>:CRN65GP/padframe_probe.txt reports/full_chip/local/`. Fill every TBD of `scripts/full_chip/pad_cells.csv` from its MASTER / MPIN / SCONN lines and the TSMC app notes (TUT05 1.3). Cell and terminal names may be committed; the probe file may not |
| 4 | CIW | Probe the core (read-only) | `chProbeBlock("final_project_lib" "cim_core")`, after section 3, Phase B. Flow test before `cim_core` exists: `chProbeBlock("final_project_lib" "digital_top")` |
| 5 | laptop | Generate | `scp -O` the `*_probe.txt` to `reports/full_chip/local/`, then `py -3 scripts/full_chip/chip_gen.py` (or `--core digital_top`). Read `local/chip_gen_check.txt` and `local/chip_plan.png`. Then `sh scripts/full_chip/pack_full_chip.sh` and `scp -O` again (now with `chip_build.il`) |
| 6 | CIW | Build | `load("~/CRN65GP/full_chip/chip_build.il")`, then `chPadframe()`, `chTop()`, `chSchematic()` |
| 7 | UG | DRC (manual 4.6.1) | `sh full_chip/calibre_setup.sh chip_padframe` and run nmDRC on `chip_padframe` first (block deck: ring abutment only), then `sh full_chip/calibre_setup.sh chip_top` and nmDRC on `chip_top` with the full deck. Summary: `python3 full_chip/drc_summary.py calibre_chip_top/drc/chip_top.drc.results` |
| 8 | UG | LVS (manual 4.6.2) | nmLVS on `chip_top`, layout and netlist both exported from the viewers. Summary: `python3 full_chip/lvs_summary.py calibre_chip_top/lvs/chip_top.lvs.report` |
| 9 | UG | PEX (manual 4.6.3) | macros first (`domem_macro`, `damem_macro`, `weight_sram_macro`), then `chip_top` hierarchical. Settings: section 6. Summary: `python3 full_chip/pex_summary.py <cell>.pex.netlist*` |
| 10 | UG | Repeat runs without the GUI | after saving each runset: `sh full_chip/calibre_batch.sh drc chip_top` (also `lvs`, `pex`). TO CONFIRM |
| 11 | ADE / CIW | Post-PEX corners | section 7 |
| 12 | Innovus | Digital corners | `innovus -no_gui -files <repo>/scripts/full_chip/sta_corners.tcl` in the APR folder, then `python3 sta_summary.py RPT/sta_corners/summary.txt` |
| 13 | UG | Deliverables | stream out `chip_top` (manual 4.4) for the final GDS; the pin list (section 2); the DRC / LVS summaries (totals in this page, not the reports); a dimensioned floorplan with the pads (handout 5.2, padframe.js) |

## 6. Signoff notes

**DRC.** For `chip_top` the deck runs as it is: `FULL_CHIP` and `CHECK_LOW_DENSITY` stay on.
VLSI_USER_MANUAL 4.6.1 comments them out only for smaller designs, and `calibre_setup.sh` does that
in a block copy of the deck for any other cell. Expect density results (the opening, the core gaps).
Tutorial 4 6.9 says the high-metal density violations of Innovus can be ignored for this course;
ask the TA whether the same holds for full-chip Calibre density, before adding any fill.

**LVS.**
- The ports are the labels on the bond pads; the schematic is `chSchematic()`'s: pins, pads with
  their ring and tie terminals, and the core symbol.
- One `VSS` net. Several pads carry the same net, connected through the ring and the bus.
- `digital_top` is compared against its imported schematic (`digital_top_apr_for_virtuoso.v`), as in
  its own LVS. Run Calibre on the Virtuoso layout ("Export from layout viewer"), never on the raw APR
  GDS (`reports/digital_top/README.md`).
- Do the TSMC pad cells have schematics or symbols that LVS can use? The example's schematic shows
  this (SINST lines of the probe).

**PEX** (manual 4.6.3, plus the `group_mux` lessons):
- Transistor level, R + C + coupling C, no inductance, CALIBREVIEW, names from the schematic;
  hierarchical for `chip_top`.
- Rules: `calibre_<cell>/pex/pex_rules` (case-sensitive names, then the TSMC deck).
- Ground node: `VSS`.
- Calibre View Setup: Arrayed, with the cellmap that `calibre_setup.sh` prints.
- `group_mux`'s first PEX showed a 23–44 % IR drop from thin power trunks. Check the supply buses
  and straps the same way (`pex_summary.py` gives C per net; IR by hand: Weste & Harris 13.3.2).

## 7. Corners (post-PEX)

Corner values: [`scripts/full_chip/corners.csv`](../../scripts/full_chip/corners.csv).

| Set | Corners | Used by |
|---|---|---|
| `std5` | TT 1.0 V 25 °C, SS 0.9 V 125 °C, FF 1.1 V 0 °C, SF and FS 1.0 V 25 °C | the team's corners ("same PVT as the std-cell libs") |
| `array085` | REF tt 1.0 V 27 °C; tt and ss at 0.85 V, 27 and 85 °C | the Weight SRAM array timing; SS / 0.85 V / 27 °C is the worst read |

What to run (PROPOSAL):

| Simulation | Views | Corners | Pass |
|---|---|---|---|
| `tb_mem_ams` (`periph_ctrl` + `mem_arrays`, `tb/periph_ctrl/ams/`) | macros bound to `calibre` in the config (manual 5.8) | `std5`, then `array085` | `AMS PASS` |
| `tb_chip_ams` (whole chip, `tb/full_chip_ams/`, owner Jiawei) | `digital_top` as Verilog, macros `calibre` | TT, SS, FF | `AMS PASS` |
| `digital_top` STA | Innovus signoff database | every analysis view (`sta_corners.tcl`) | slack ≥ 0 |
| Pad ring | not simulated (TSMC cells, ESD) | none | DRC / LVS only |

How:
- **GUI**, as the team does: ADE Explorer → Setup → Corners (`reports/weight_sram/setup/corner_mc_setup.md`).
  Uncheck `stat_mis`, because a corner section replaces the FIRST entry of the model file.
- **Batch**: `py -3 scripts/full_chip/corner_ocean.py --cell tb_mem_ams --set std5`, then load the
  `.ocn` in CIW and run `corner_summary.py` on the logs. AMS from OCEAN is TO CONFIRM; use the TUT06
  environment (`LD_PRELOAD`, connect-lib `SOFTINCLUDE`).

## 8. Open questions

1. **Pad cells** (all TBD): which cell for each role, and their terminal names. Is `VDD_CIM`
   brought in through an analog power pad with a core pin, or through an analog I/O pad used as a
   direct wire (TUT05 2.1)? Decide from the example.
2. **One `VSS` net** (this proposal) or `VSS_CIM` / `VSS_DIG` as padframe.js lists them? It
   follows from how PRCUTA treats VSS (TUT05 4.3).
3. **`VDD_ESD`**: bonded to the `VDD_CIM` supply (ASSUMED) or a separate supply?
4. **Corner cells inside the CIM domain.** In this proposal, the CIM domain covers the left side, so
   two corners are in it. Is that allowed, or must the analog domain sit within one side between two
   cuts? Check how DigAna does it.
5. **Supply pad count.** One `VDD_DIG` pad for about 11 mW (Innovus estimate 10.98 mW, about 11 mA
   at 1 V). The I/O supply count for simultaneous switching, and whether the digital ring needs a
   power-on-control cell, come from the TSMC Standard I/O app note (TUT05 1.3).
6. **`TEST_SCAN` pull-down**: does the library have an input pad with a pull-down? If not, ground it
   on the board (padframe.js).
7. **Seal ring**: needed? Which cell? Ask the TA.
8. **Full-chip density** results: waived for the course, or fill needed?
9. **Die size**: the draft uses ASSUMED pad widths; the probe gives the real size. It is far below
   the 4 mm² budget either way.
10. **Bus width / IR drop**: 4 µm M6 / M7 tracks (ASSUMED). M9 / AP are free above `digital_top`
    for wider straps if needed.
11. **`cim_core`** (decided 12/10: Innovus, section 3). Still open:
    - Does the course Innovus accept the macro LEFs as written (origin convention, bus ports)?
      `ccCheck()` and the fallback netlist cover both.
    - Is a 0.3 µm M5 supply wire enough for `domem_macro`? It is that macro's own pin width. Check
      after PEX.
    - Are the 30 µm channels wide enough for Innovus? If routing fails, widen `GAP_*` in
      `cim_core_gen.py` (it writes `ccGap` into `cim_core_data.tcl` for `cim_core_apr.tcl`).
12. **Libraries** (settled 12/13): `digital_top`, `cim_core`, the macros, `chip_padframe` and
    `chip_top` are all in `final_project_lib`; `cim_core.gds` is imported straight into it (B2,
    after the clash check). `DIG_IMPORT` was only the XStream In target of `digital_top`;
    `ccCopyCell()` moved it out (section 3, A3b).

## 9. What each teammate hands over

| Who | Hand over | For |
|---|---|---|
| Jiawei | the final `digital_top` RTL and flow settings (Hans runs the flow again in his account, section 3 Phase A) or the run-6 database; the left-edge pin order can stay as it is, Innovus routes to wherever the pins are; `sta_corners.tcl` table; `tb_chip_ams` with a config that can bind the macros to `calibre` | `cim_core`, LVS, corners |
| Alex | final `weight_sram_array` (edge geometry, dummy ring yes / no); its schematic corner results (done) and PEX of the array if it changes | `weight_sram_macro`, PEX |
| Ana | final `dagm_macro`; `group_mux` PEX state (done 11/24) | `damem_macro` |
| Irene | `damem_array16x16` final; `wl-driver` cells (shared with Hans) final; corner results of the DAMEM path | `damem_macro`, corners |
| Hans | probes, `pad_cells.csv`, the `digital_top` flow run and import, `cim_core`, `chip_top`, every full-chip Calibre run, the pin list | everything above |

Anything that changes a teammate's block file, drawing or RTL goes through its owner
(`docs/cim-chip-guide/blocks/*.js`).

## 10. References

Lecture folder (`ECE1388/Lecture`):
- `tsmc65nm Padframe TUT05_JunyuNotes_2026.pdf` (TUT05)
  - 1.2: pad libraries in `cds.lib`
  - 1.3: TSMC app notes (`Standard_IO_App_Note.pdf`, `Standard_IO_App_Note_Addendum.pdf`,
    `Analog_IO_App_Note.pdf` under `/CMC/kits/tsmc65nm/TSMC_Application_Notes/`)
  - 2.1: analog pads
  - 2.2: digital pads, 2.5 V / 1 V, supply pads in the digital domain
  - 2.3: corners, fillers, cuts, bond pads
  - 4.1: VDD / VSS for ESD
  - 4.3: PRCUTA
- `VLSI_USER_MANUAL_2023_revised.pdf`
  - 2.1 and 2.13: environment, `cds.lib`
  - 4.4: stream in / out
  - 4.6.1–4.6.3: Calibre DRC, LVS, PEX
  - 5.7: parametric runs
  - 5.8: post-layout simulation through a config view
  - chapter 8: Innovus
- `ECE1388_Tutorial4_2026.pdf`
  - 6.2–6.9: the APR flow and its signoff reports; 6.9: density
  - 8: import into Virtuoso
  - App. B.4: power ring and stripes
- `TUT06 - Mixed signal simulations.pdf`: the AMS setup.
- `TUT02a - Virtuoso Layout Editor.pdf`: double vias, wide long wires.
- Weste & Harris, *CMOS VLSI Design* 4th ed.:
  - 13.6 I/O (13.6.1 pads p. 591, 13.6.2 ESD p. 593, 13.6.4 mixed-voltage I/O p. 596)
  - 13.3 power distribution (13.3.2 IR drop p. 557)
  - 13.2.2 chip-to-package p. 551
  - 14.6.2 pinout p. 655
  - 3.5 DRC and extraction pp. 131–132
  - 3.6.2 density rules p. 134
  - 7.2.4 / 8.3.5 design corners pp. 244 / 302

Repo:
- `reports/digital_top/README.md`
- `reports/mem_array/README.md`
- `reports/group_mux/README.md` (PEX lessons)
- `reports/weight_sram/setup/corner_mc_setup.md`
- `docs/jiawei/full_chip_sim.md`
- `docs/floorplan/`

## 11. Files

| File | What | In git |
|---|---|---|
| `README.md` | this page | yes |
| `fig/chip_plan_draft.png` | draft chip plan (ASSUMED sizes, no TSMC data) | yes |
| `fig/cim_core_plan.png` | `cim_core` plan from `cim_core_gen.py` (our macros only, no TSMC data) | yes |
| `local/digital_top.lef` | abstract of `digital_top` from `digital_top_lef.tcl` (optional, for the real size) | no |
| `local/padframe_probe.txt`, `local/*_probe.txt` | probe outputs: TSMC pad-cell sizes and pins | no (`.gitignore`) |
| `local/chip_build.il`, `local/chip_plan.png`, `local/chip_gen_check.txt` | generator outputs with pad-cell positions | no |
| `local/corner_*.ocn`, Calibre summaries, corner logs | working files | no; copy the totals into this page |
