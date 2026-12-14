# Whole-chip simulation: from the repo to Virtuoso AMS

Owner: Jiawei. Written 2026-11-24. Everything named here is in the repo.

The goal: one simulation of the whole chip in Virtuoso. The synthesized logic is in Verilog, the memories are at transistor level (Spectre), and a host model talks to the chip only through its 7 signal pins. It reuses Hans's `mem_arrays` cell and his AMS setup (`tb/periph_ctrl/ams/README.md`, `reports/tb_mem_ams/`).

## 0. What the pieces are

| Piece | File | In Virtuoso | Goes to layout? |
|---|---|---|---|
| Digital top: 01–07, 08's `periph_ctrl`, 11, PUF + ASCON, two 2-FF synchronizers, one scan flop | `rtl/digital_top.v` (+ the other RTL files) | cell `digital_top`, view `verilog` (text from `tb/full_chip_ams/ams/digital_top_ams.v`) | **Yes**: synthesized and placed/routed as **one block** in the course flow (DC + Innovus), then imported into Virtuoso as a schematic and a layout |
| Memories + custom periphery (09, 10 + Group MUX, 12, 08's drivers) | Hans's cell `final_project_lib/mem_arrays` (`schematic` = transistors, `verilog` = ideal model `tb/periph_ctrl/ams/mem_arrays.v`) | already there | Yes (custom layout by the cell owners) |
| Host (the "board") | `tb/full_chip_ams/ams/chip_host_driver.v` | cell `chip_host_driver`, view `verilog` | No (testbench only) |
| Core = digital top + memories | — | cell `cim_core`, schematic | Yes: this is what goes inside the padframe |
| Testbench | `tb/full_chip_ams/ams/tb_chip_top.v` (all digital) | cell `tb_chip_ams`, schematic + config | No |

```
 tb_chip_ams
 ├── I_HOST  chip_host_driver (verilog)      CLK RST_N TEST_SCAN CS_N MOSI -> ; <- MISO DONE_IRQ
 ├── I_CORE  cim_core (schematic)
 │     ├── I_DIG  digital_top (verilog)      7 chip pins + ~315 memory-side pins
 │     └── I_ARR  mem_arrays  (verilog = ideal, or schematic = transistors)
 └── V0      vdc 1 V on VDD! / gnd!
```

The memory-side pins of `digital_top` have exactly the names of `mem_arrays`'s pins (`ws_wl<31:0>`, `ccu_in<127:0>`, `m_wdata<15:0>`, ...), so `cim_core` connects them by name.

### What the test does (`chip_host_driver.v`)

1. **Enrollment.** The host holds TEST_SCAN high through reset. Then it reads the 32 PUF rows with RD_PUF. The rows come from the arrays in this same run.
2. **Helper data.** The host computes it like the off-chip enrollment software, from a fixed secret S.
3. **Normal boot.** The host sends 64 LOAD_H words and waits until the chip has made its key from the PUF.
4. **Weights.** The host writes NONCE and TAG and sends the 32 ASCON-encrypted LOAD_W words. The chip decrypts them and checks the tag.
5. **One job.** LOAD_X, BIAS/SHIFT, START, DONE_IRQ, then the 8 READ_OUT bytes are checked against a golden model inside the driver.

The key is K = KDF(S), so it doesn't depend on the PUF bits. That's why the encrypted weights (made by `tb/full_chip_ams/ams/gen_chip_data.py`) work with both the ideal and the transistor arrays.

Every check writes an `AMS ...` line (time in ns) to the simulator log and to `chip_ams.log`, and the last line is `AMS PASS` or `AMS FAIL`. At 5 ns the whole run takes **148.85 µs**, or 101.7 µs with `DO_ENROLL = 0` (see 3.8).

## 1. On your own computer (repo)

1. In VS Code: switch to your branch, merge `main` into it, unzip the package into the repo root.
2. Run `SIM=iverilog sh scripts/jiawei/sim_all.sh` (or ModelSim on UG). Expect 18 lines with PASS; the last one is `chip_top`, which is the same test as in Virtuoso, all digital.
3. Commit and push (don't commit `sim_out/` or `chip_ams.log`).

## 2. Course flow for `digital_top` (UG machine): needed for layout

This is Tutorial 4 with `DESIGN_NAME = digital_top`. It isn't needed before the first Virtuoso run (step 3 uses the RTL), but it is needed for layout and it checks timing.

1. Unzip a fresh `ece1388_digital_flow_tsmcN65`, then run `sh <repo>/scripts/digital_top/install.sh <flow>`. Then `cd <flow>` and `source setup.csh`; the prompt should show `[ece1388_digital_top]`.
2. `cd sim; make compile_rtl; make sim_rtl` → the transcript ends with `AMS PASS` (`chip_ams.log` is also written in `sim/`).
3. `cd ../synth; make synth; make shallow_clean`. Check:
   - `digital_top_setup.rpt`: slack MET.
   - `_hold.rpt`: hold violations of a few tens of ps on paths that start at the memory-side input ports (`ws_sensed`, `ccu_in`, `dm_sensed`) are expected. Their minimum input delay is a conservative 0 ns, and Innovus fixes hold after clock-tree synthesis (Hans saw the same in the `periph_ctrl` block run). Any other hold violation needs a look.
   - `_constraints.rpt`: "no violated constraints".
   - `_area.rpt`: note the area for the floorplan.
4. `cd ../sim; make compile_post_synth; make sim_post_synth` → `AMS PASS`.
5. `cd ../apr; make all`. Check the four reports of Tutorial 4 §6.8. The pins come from `apr/user_scripts/pin_placement.tcl`: memory-side pins on the LEFT edge (facing the CIM core), the 7 chip pins on the RIGHT edge. The block is twice as tall as it is wide (`floorplan.tcl`).
   - Since 11-24, `install.sh` also turns on three Innovus plug-ins (`scripts/digital_top/plug/`) and sets `fix_hold_allow_tns_degradation FALSE` in `apr/innovus_config.tcl`. Each plug-in file explains its reason. In short:
     - `pre_cts.tcl` stops CTS from shifting the clock source latency. In the first two runs, the reports after routing applied that shift to the launching flop but not to the capturing one. Hold then looked 75 ps worse (2,000+ false violations, 3,000 delay cells), and setup looked 150 ps better.
     - `pre_postcts_hold.tcl` and `pre_postroute.tcl` stop hold fixing from adding delay on setup-critical paths, and make the optimization aim for +50 ps setup and +30 ps hold.
     - `pre_postroute.tcl` also makes the post-route optimization extract wire coupling the same way signoff does, and aims for +150 ps setup. Signoff's crosstalk analysis is more exact than the optimizer's: in run 4, one `CS_N` → ASCON path through two weakest cells (`XOR3D0` → `XNR3D0`) was +65 ps after post-route and −28 ps at signoff. The larger target makes the optimizer strengthen such cells.
   - Results of every run and the final numbers: [reports/digital_top/README.md](../../reports/digital_top/README.md).
   - Routing stops at M8 (`vars(max_route_layer) 8` in `apr/setup.tcl`, set by `install.sh`). The course Calibre deck has an ultra-thick M9 that the Innovus LEF doesn't describe, so any M9 routing fails DRC. M9 stays free above the block for chip-level routing.
   - If you installed before, run `install.sh` again on the same flow, then `cd apr; make clean; make all`. Synthesis does not need to run again.
   - Check that it worked: `grep "Executing: set_clock_latency" LOG/cts.log` must print nothing. In `RPT/signoff_hold.tarpt.gz`, the launching and capturing flops of a flop-to-flop path must start from the same CLK time.
   - Expected and safe to ignore:
     - metal-density violations on M7–M10 (Tutorial 4 §6.9);
     - in synthesis, about 150 hold violations of 10–30 ps at `RET_HOLD`, `W_HOLD` and the synchronizer flops (the clock is still ideal there; Innovus fixes hold after CTS).
   - Check in Calibre: `signoff.geometry.rpt` may list one M1 "short" between a via and a standard-cell blockage while `verify_drc` (`digital_top.geom.rpt`) is clean. Calibre DRC after the import decides.
6. `cd ../sim; make compile_post_apr; make sim_post_apr` → `AMS PASS`.
7. Tutorial 4 §8: create a library for the imported block, e.g. `JWY_DIG_IMPORT`, attached to `tsmcN65`. Import `apr/outputs/digital_top_apr_for_virtuoso.v` (schematic + symbol, with DVDD/DVSS pins) and `digital_top.gds` (layout). Run Calibre DRC and LVS on it.
   - Run Calibre DRC and LVS from the imported layout window (Calibre menu, Inputs: "Export from layout viewer"), not on `apr/outputs/digital_top.gds`. That file holds only the routing and refers to the standard cells by name, so Calibre stops with "Cell … is referenced but not defined". The import links them to `tcbn65gplus` through `virtuoso_import.liblist` (XStream In → More Options → Mapping → Ref Lib File Name).
   - Run 6 (11-25) is DRC and LVS clean this way: `reports/digital_top/README.md`.
   - Keep this separate from the simulation cell of step 3. The two `digital_top` cells have different pins: the imported one has power pins.

## 3. Virtuoso AMS (UG machine)

### 3.1 Environment (once)

Do Hans's `tb/periph_ctrl/ams/README.md` step 1 exactly:

- the `source` lines and `startCds`;
- the `~/bin/irun` wrapper that calls `xrun` (without it ADE's AMS fails on UG with `VACOMP-2353 ... GCC version mismatch`);
- in `cds.lib`: the `SOFTINCLUDE ... connect_lib/cds.lib` line and the `DEFINE` lines for `SJ_1388_final_project`, `IL_1388_final_project`, `AL_1388_final_project` and `final_project_lib`, with **exactly** those names.

Your Library Manager already shows those libraries, so only the SOFTINCLUDE line and the wrapper may be missing.

### 3.2 The text files

Copy two files from the repo to UG:

- `tb/full_chip_ams/ams/digital_top_ams.v`: all digital RTL in one file. The sub-modules are renamed `dt_*`, so nothing clashes with Ana's `ccu` / `cim_if` / `puf_ascon_top` cells or Hans's `periph_ctrl` cell.
- `tb/full_chip_ams/ams/chip_host_driver.v`

If any RTL file or the driver changes, rerun `python3 scripts/digital_top/make_virtuoso_files.py` and paste again.

### 3.3 Two Verilog cells in `JWY_FINAL_PROJECT_WORK`

Hans found that a `verilog` view made by copying files has no `netlist.oa` and AMS then fails (`OSSHNL-381`). So make both views in Virtuoso:

1. Library Manager: select `JWY_FINAL_PROJECT_WORK`, then File → New → Cell View. Cell `chip_host_driver`, View `verilog`, Type **Verilog**, OK.
2. In the editor: select all, delete, paste the whole `chip_host_driver.v`, File → Save. Fix anything the parser reports.
3. Make the symbol: Create → Cellview → From Cellview, From View `verilog`, To View `symbol`, OK. The default pin placement is fine.
4. Check in the CIW: `ddGetObj("JWY_FINAL_PROJECT_WORK" "chip_host_driver" "verilog")~>files~>name` must list `netlist.oa`.
5. Repeat 1–4 for cell `digital_top` with `digital_top_ams.v`.
   - The file holds 19 modules. Only `digital_top` matters for the symbol. If Virtuoso warns about the other modules, that's expected.
   - The symbol gets about 322 pins, mostly buses: `ws_wl<31:0>`, `ccu_in<127:0>` and so on.

### 3.4 Cell `cim_core` (schematic + symbol) in `JWY_FINAL_PROJECT_WORK`

This is the core that later goes inside the padframe, and it's what the core layout is checked against.

1. New cellview `cim_core`, schematic.
2. Place `JWY_FINAL_PROJECT_WORK/digital_top/symbol` as `I_DIG` and `final_project_lib/mem_arrays/symbol` as `I_ARR`.
3. Connect every memory pin of `I_DIG` to the pin of `I_ARR` with the same name. Put a short wire on each pin and a wire name equal to the pin name, including the bus range: `ws_wl<31:0>`, `ws_fbcut<31:0>`, `ws_sensed<15:0>`, `da_wwl<15:0>`, `weight_lines<15:0>`, `ccu_in<127:0>`, `dm_wwl<15:0>`, `dm_rwl<15:0>`, `dm_sensed<15:0>`, `m_wdata<15:0>`, plus the 1-bit ones (`ws_pre ws_sae ws_wdrv_en puf_eval da_wdrv_en da_pre da_eval grp_sel dm_pre dm_sae dm_wdrv_en`). Same names = connected; no long wires needed.
4. Add pins:
   - inputs: `CLK RST_N TEST_SCAN CS_N MOSI`;
   - outputs: `MISO DONE_IRQ`.
   - Connect them to `I_DIG`. `CLK` also goes to `I_ARR`'s `CLK` pin.
5. Check and Save: 0 errors.
6. Create → Cellview → From Cellview, to `symbol`.

Supplies: for now `mem_arrays` uses the global nets `VDD!` / `gnd!` (Hans's choice), and the Verilog view has none. For layout and LVS, `cim_core` will need explicit `VDD_CIM`, `VSS_CIM`, `VDD_DIG`, `VSS_DIG` pins (see section 4).

### 3.5 Cell `tb_chip_ams` (schematic) in `JWY_FINAL_PROJECT_WORK`

1. Place `chip_host_driver/symbol` as `I_HOST` and `cim_core/symbol` as `I_CORE`. Connect the 7 nets by name (`CLK RST_N TEST_SCAN CS_N MOSI MISO DONE_IRQ`).
2. Place `analogLib/vdc` as `V0`: DC voltage 1, PLUS on net `VDD!`, MINUS on `gnd!`. This is the same as `tb_mem_ams`.
3. Check and Save.

Can you just reuse `tb_mem_ams`? Reuse its parts, not its schematic. In `tb_mem_ams`, `I_STIM` plays block 07 and `I_CTRL` is `periph_ctrl` on its own. In the whole chip, both live inside your `digital_top`, and the stimulus is the host on the 7 pins. The `mem_arrays` cell, the config settings, the ADE settings and the environment all carry over unchanged. Don't edit Hans's cells; build in your own library.

### 3.6 Config

1. Library Manager → `tb_chip_ams` → File → New → Cell View, View `config`, Type config, Use Template **AMS**.
   - Top cell: `JWY_FINAL_PROJECT_WORK tb_chip_ams schematic`.
   - Library List: `JWY_FINAL_PROJECT_WORK final_project_lib SJ_1388_final_project IL_1388_final_project AL_1388_final_project analogLib basic`.
   - View List: `schematic verilog veriloga spectre`.
   - Stop List: `verilog veriloga spectre`.
   - This is Hans's list with your library first.
2. In the Hierarchy Editor check the bindings:
   - `I_HOST` → `verilog`;
   - `I_CORE` → `schematic`;
   - inside it, `I_DIG` → `verilog` and `I_ARR` → **`verilog`** (ideal arrays) for the first run.
   - Save.

### 3.7 First run: ideal arrays (minutes)

1. Open the config, then Launch → ADE L. Setup → Simulator `ams`; Design view `config`.
2. Copy Hans's step-4 settings:
   - Netlister and Run Options: OSS-based netlister with irun;
   - Connect Rules: Supply **1**, Advanced tr **10p**;
   - Analyses: tran, stop **150u**.
3. Outputs: save only a few nets: `CLK RST_N TEST_SCAN CS_N MOSI MISO DONE_IRQ`. Optionally add `/I_CORE/ws_wl<0>`, `/I_CORE/ws_sae`, `/I_CORE/da_eval`, `/I_CORE/dm_sae`.
4. Netlist and Run. Then open `chip_ams.log`. It's in the folder xrun runs in, usually `~/simulation/tb_chip_ams/ams/config/netlist/`; otherwise run `find ~/simulation/tb_chip_ams -name chip_ams.log`. The last line must be `148850 AMS PASS ...`. This run checks the Virtuoso setup, not the circuits.

### 3.8 Main run: transistor-level arrays

1. In the Hierarchy Editor set `I_ARR` (inside `I_CORE`) to **`schematic`** and save. In ADE: Accuracy **liberal**, tran **150u**, save only the nets above.
2. Run. It covers 150 µs against the 14 µs of Hans's `tb_mem_ams`, but Spectre's time goes into the memory operations, not into the idle serial frames between them. This run has 464 memory transactions: 256 PUF_EVAL (7 per row at boot for the majority vote, plus 32 for enrollment) and 208 others. Hans's run has about 275, and it took 2–6 h. So plan for roughly 2× that: start it in the evening.
   - Every AMS line is written to `chip_ams.log` and flushed at once, so stopping early still keeps what was done.
   - The driver stops by itself after the first fatal stage (no key, or tag failed), so a failing run ends early.
3. Expected log: 32 `AMS PUF row` lines, then the key, the weights, 8 `AMS slot` lines, then `AMS PASS`.
   - Hans's nominal transistor run gave rows that are all `ffff` or `0000`. That is normal without mismatch, and the key is still made, because the helper data are computed from those same rows.
4. Optional, to save time on later runs: copy the 32 rows from the log into the driver's `PUF_ROWS` parameter and set `DO_ENROLL = 0`. Both are at the top of the `chip_host_driver` verilog view. Save the view; the run is then 101.7 µs. This only holds while the array schematic, corner and supply stay the same.

### 3.9 If it fails

| `chip_ams.log` | First thing to check |
|---|---|
| Fails already with ideal arrays (3.7) | Setup: config bindings, `netlist.oa` in both verilog views, a bus name typo in `cim_core` (a missing `<31:0>` connects only one bit). Compare with the `chip_top` test of `sim_all.sh`, which must pass |
| `E: ENROLL_MODE not set` | TEST_SCAN not reaching `I_DIG`, or the connect rules |
| `E: PUF_RAW ... X bits` | Sense amp not settled at capture, or CUTB / PUF order: Hans's `tb_mem_ams` step-5 table |
| `B: KEY_VALID` with PUF_ERROR | The PUF read through 07 returned an error, or the rows changed between enrollment and boot. The 7 TMV evaluations must agree, so look at `ws_sensed` during PUF_EVAL |
| `W: AUTH_ERROR` | A Weight SRAM write or read problem changes the plaintext, or the key is different. Run Hans's `tb_mem_ams` with the same `mem_arrays` |
| `J: slot ...` wrong | DAMEM / Group MUX / CCU path: check `ccu_in` during `da_eval`, then the DOMEM read (`dm_sensed`). Hans's table again |
| No log line for a long time | Something stuck: look at `CS_N`, `MISO`, `DONE_IRQ` |

## 4. Later: layout of the core

These steps aren't part of the simulation, but the simulation cells are built so they can be reused for layout.

- **Digital top**: one Innovus block (section 2), imported into `JWY_DIG_IMPORT`. DRC/LVS clean on its own first.
- **Core layout** (`cim_core` layout): the `digital_top` layout to the right of the `mem_arrays` layout (owners: Alex, Irene, Ana, Hans).
  - About 315 connections run between them. They are plain buses, so the easy layout is straight horizontal wires. For that, the LEFT-edge pin order and pitch of `digital_top` must match the macro's pin order and pitch.
  - `pin_placement.tcl` groups them now (Weight SRAM, DAMEM + Group MUX, DOMEM, write data, top to bottom) and spreads them evenly. Once the macro's pin positions are known, set the order and spacing in that file to match and rerun APR.
- **Supplies**: the digital block brings DVDD/DVSS (power ring), and the arrays use `VDD!`/`gnd!`. For core LVS, make a version of `cim_core` with the imported `digital_top` schematic (from `JWY_DIG_IMPORT`) and explicit `VDD_DIG`/`VSS_DIG`/`VDD_CIM`/`VSS_CIM` pins, as the padframe page lists.
- **Post-layout**: run 3.8 again with the extracted view of `mem_arrays`. Use the post-APR netlist (section 2, step 6) for the digital side.
