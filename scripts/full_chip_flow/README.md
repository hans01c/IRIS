# Full chip flow

The scripts that built and checked the IRIS chip, in the order they were run.
Each folder is one step. The details of every script are in the comment at its top.
`WORKFLOW.md` explains how the chip is put together and why.

| Step | Folder | What it does | Main tools |
|---|---|---|---|
| 1 | `1_periphery_cells` | Draw the memory periphery cells | Virtuoso (SKILL) |
| 2 | `2_macros` | Build the three memory macros and their LEF | Virtuoso (SKILL), Python |
| 3 | `3_macro_timing` | Make timing files (.lib) for the macros | Spectre (OCEAN), Python |
| 4 | `4_synthesis` | Synthesize the digital core and simulate it | Design Compiler, ModelSim |
| 5 | `5_apr` | Place and route the core | Innovus |
| 6 | `6_padframe` | Add the pad frame and check the full chip | Virtuoso (SKILL), Python, Calibre |
| 7 | `7_ppa` | Measure power, area and timing | ModelSim, PrimePower, Spectre, Innovus |
| 8 | `8_mnist_tamper` | Run MNIST on the chip and the tamper test | Python, ModelSim, PrimePower |

Work folders used below: `~/CRN65GP` (Virtuoso, SKILL files in `~/CRN65GP/skill`) and
`~/ci_work/dtop_flow` (digital flow). Big runs use `/tmp/$USER`, not the home folder.

**Not in the repo.** Numbers that come from the 65 nm design rules are kept in local files.
Copy each `*_template` file to its local name and fill in the values from the rule deck:
`1_periphery_cells/pa_rules_template.il` -> `pa_rules_local.il`,
`2_macros/mb/tech_local_template.py` -> `tech_local.py`,
`6_padframe/tech_local_template.py` -> `tech_local.py`.
Dumps of library cells and generated files are not in the repo either (see `.gitignore`).

---

## Step 1: Draw the memory periphery cells

Seven cells, all drawn by SKILL (schematic, symbol, layout): `wl_buffer`, `weight_line_buffer`,
`cutb_driver`, `write_driver`, `bl_precharge`, `puf_pulldown`, `sense_amp`, plus `periph_chk`
(all seven side by side, for one DRC and one LVS run). Circuits and sizes follow the B08 periphery README.

1. Make the library `AL_periph` in `~/CRN65GP`, attached to `tsmcN65`.
2. Put `pa_cells.il` and `pa_rules_local.il` in `~/CRN65GP/skill`.
3. CIW: `load(simplifyFilename("~/CRN65GP/skill/pa_cells.il"))` then `paBuildAll()`.
4. Calibre DRC and LVS on `AL_periph/periph_chk`.

`plan.py` holds the device plan of each cell and checks it against the README circuits
(`python3 plan.py`). `gen_defs.py` turns the plans into the `paDefs` block inside `pa_cells.il`.

Result: all seven cells DRC clean and LVS correct.

## Step 2: Build the three memory macros

`ws_macro` (Weight SRAM 32 x 16), `dm_macro` (DOMEM 16 x 16) and `da_macro` (DAMEM + Group MUX),
each = the array + the periphery cells from step 1, wired by a Python generator.

1. CIW: `load(simplifyFilename("~/CRN65GP/skill/mac_dump.il"))`, then `macDump()` and `macDumpWin()`.
   CIW: `load(simplifyFilename("~/CRN65GP/skill/mac_m7.il"))`, then `macM7Dump()`.
   These only read the libraries and write `mac_dump.txt`, `mac_dump_da.txt`, `mac_dump_m7.txt`.
2. Copy the three dump files into `2_macros/data/`.
3. `cd 2_macros/mb ; python3 gen.py` builds the layouts, checks them (shorts, spacing, area, small jogs;
   open nets are reported) and writes `2_macros/out/mac_build.il` only if the checks are clean.
4. `python3 gen_lef.py` writes `2_macros/out/mac_v8.lef` (pins and blockages for APR).
5. CIW: load `mac_build.il`, then `macBuildAll()`. Then DRC and LVS on each macro.

Result: the three macros DRC clean and LVS correct.

## Step 3: Make timing files for the macros

1. CIW: `load("~/CRN65GP/pd_char/char_netlist.ocn")` netlists the three macros.
2. Terminal: `python3 char_gen.py` writes the stimulus and `char_run.ocn`.
3. CIW: `load("~/CRN65GP/pd_char/char_run.ocn")` runs Spectre at three corners.
4. Terminal: `python3 make_lib.py` writes `macros_wc.lib`, `macros_tc.lib`, `macros_bc.lib`.

`make_lib_v8.py` updates these files for the final macros (cell name `da_macro`, areas from the layouts).
Step 5 runs it by itself.

## Step 4: Synthesize the digital core

The core `cim_chip_core` = all digital blocks + the three macros as black boxes.
`rtl/cim_chip_core.v` is the top level; the block RTL is the repo's `rtl/` folder.

1. Put this folder in `~/ci_work/dtop_flow` and copy the block files from the repo `rtl/` into `rtl/`
   (`rtl/rtl.f` lists them).
2. `cd sim ; python3 gen_chip_vec_v2.py` writes the test vectors `chip_vec_v2.hex`.
3. `cd ~/ci_work/dtop_flow ; tcsh scripts/run_dtop.csh` runs: RTL sim, DC, netlist check, gate sim, summary.

Result: RTL sim PASS (1500 frames, 1652 checks), gate sim PASS (1058 frames, 1196 checks), netlist check clean.

## Step 5: Place and route the core

Start from the course flow (`ece1388_digital_flow_tsmcN65`, `apr` folder) in `~/ci_work/dtop_flow/apr`,
then copy the files of this folder over it (only these files are changed from the course flow;
every change is marked `[dtop]`). Copy `2_macros/out/mac_v8.lef` into `apr/pd_v8/`.

1. `cd ~/ci_work/dtop_flow/apr ; tcsh run_apr.csh`
   (macro LEF and .lib, netlist, then init / place / CTS / route / signoff, about 30-60 minutes)
2. `apr_summary.txt` has the timing, DRC and power summary; `block_map.py` writes where each block sits.
3. Bring the core into Virtuoso as in the course manual (stream in the GDS, Verilog-in the netlist),
   with the three macros from `AL_periph`, then Calibre DRC and LVS on the core.

What the scripts set up: floorplan (macros on the left and in the middle, logic on the right),
7 signal pins on the top edge, two supplies (VDD_DIG for logic, VDD_CIM for the macros, one VSS),
three corners (SS / TT / FF) with OCV derates and CPPR.

Result: signoff setup WNS +0.024 ns and hold +0.002 ns at 200 MHz, no geometry or connectivity errors;
core DRC clean and LVS correct with the real macro layouts.

## Step 6: Add the pad frame and check the full chip

Pad ring with 19 pads (7 signals, VDD_DIG / VSS_DIG, VDD_CIM / VSS_CIM, VDDIO / VSSIO), bond pads,
a PCLAMP for the VDD_CIM pads and two decap banks.

1. `bash pf_setup.sh` (once): checks the I/O libraries and adds them to `cds.lib`.
2. `pf_dump*.il` read the I/O cells and the core (CIW, read only). Their facts are written into the generators.
3. `python3 pf_dcap.py`: capacitance of the decap cells (Spectre), used to size the decap banks.
4. `python3 pf_gen.py` writes `pf_build.il`; CIW: load it, `pfBuild()` places everything in `AL_core/chip_top`.
5. `python3 pf_wire_gen.py` checks and writes `pf_wire.il`; CIW: load it, `pfWire()` draws the wires.
6. CIW: load `pf_sch.il`, `pfSch()` makes the chip schematic for LVS.
7. Calibre DRC and LVS on `AL_core/chip_top`.

Result: full-chip LVS correct (44,755 nets, 79,368 instances). DRC shows only two known kinds
(metal density gradient, and an ESD check inside the TSMC I/O cells); the course PadFrame example shows
the same ones, and both are waived for this course.

## Step 7: Measure power, area and timing

1. `python3 ppa_v8.py`: gate-level sim of the APR netlist with the TT SDF, PrimePower with SPEF,
   Spectre runs of the macros with their real pin activity, and one PPA table.
2. `python3 memdelay.py`: read delay of the weight SRAM and the output memory (Spectre, wire loads from SPEF).
3. `python3 cg_compare.py`: what clock gating would save (three synthesis versions, same test).

Results go to `~/ppa_v8_results/<date_time>/`.

## Step 8: Run MNIST on the chip and the tamper test

1. `python3 mnist_model.py`: trains and quantizes the 784-32-10 network (chip-path accuracy 97.13%).
   `mlp784_32_10_q.npz` is the model the chip ran; a new training run gives the same integer weights,
   but a few hidden-layer bytes can differ by float rounding.
2. `python3 mnist_vectors.py --images 100`: encrypted weights, activations and expected bytes
   (`mnist_vec.hex`, `mnist_expect.txt`).
3. `python3 tamper_sweep.py`: what one flipped ciphertext bit would do if nothing checked the tag
   (worst bit: load 396, bit 104, accuracy 97.1% -> 10.3%).
4. On the EECG machine, with `tb_mnist.v`, `mnist_vec.hex` and `mnist_expect.txt` next to `mnist_chip.py`
   (it reuses the TT SDF and SPEF from step 7, or has Innovus write them):
   - `python3 mnist_chip.py --mode check --images 100`: 100 digits on the 7 I/O pads + post-APR core
   - `python3 mnist_chip.py --mode tamper`: the same flipped bit on the chip
   - `python3 mnist_chip.py --mode power --images 8`: energy per image with PrimePower

Result: all 159,200 output bytes match the model (0 errors), 99 of 100 digits correct (the one miss is
also the model's miss). Tamper test PASS: the tag check fails, the weight SRAM is cleared, START and
READ_OUT are refused until RST_N.
