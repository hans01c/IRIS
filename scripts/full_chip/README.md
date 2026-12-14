# scripts/full_chip

Scripts for `cim_core` (the three memory macros and `digital_top`, routed by Innovus), the
padframe, the top level (`chip_top`) and its signoff: Calibre DRC / LVS / PEX and the post-PEX
corners. The plan, the status and the step-by-step runbook are in
[`reports/full_chip/README.md`](../../reports/full_chip/README.md).

All of this is untested on UG (12/10). `chip_gen.py` has run locally, in `--draft` mode and on a
made-up probe. `cim_core_gen.py` runs locally with 0 problems. `cim_core_apr.tcl` and
`digital_top_lef.tcl` have had dry runs only, with the Innovus commands stubbed out. The whole-chip AMS testbench packer is in `scripts/full_chip_ams/`, not here.

| File | Runs on | What it does |
|---|---|---|
| `cim_core_gen.py` | laptop | Builds the three macros from their generators (`scripts/mem_arrays/`) and writes `cim_core/`: a LEF per macro (pins, OBS on M1–M8 with a slot from each pin to the edge), the netlists (`cim_core_apr.v` for Innovus, `cim_core_apr_bits.v` bit-level fallback, `cim_core.v` with supplies for the Verilog import), `cim_core_data.tcl`, `cim_core_post.il`, `cim_core_plan.json` (for `chip_gen.py`), `cim_core_import.liblist`; and `reports/full_chip/fig/cim_core_plan.png`. Checks pin access, bus widths and supply lanes; must print `problems: 0` |
| `cim_core/` | (generated) | Output of `cim_core_gen.py`; do not edit, run the generator again |
| `cim_core_apr.tcl` | Innovus | `cim_core` APR: places the 4 blocks fixed, route blockages (supply lanes, over `digital_top`), signal routing only, checks, `out/cim_core.gds` + `out/cim_core_place.txt`. TO CONFIRM |
| `digital_top_lef.tcl` | Innovus | In the digital flow's `apr/`: `write_lef_abstract` of the finished `digital_top` → `outputs/digital_top.lef`, copied next to the script; prints its size and pins per side. Stops if the restored design is not `digital_top` |
| `pad_list.csv` | (data) | Pad ring order (PROPOSAL): side, name, net on the bond pad, role, domain, direction, core net, anchor. All grounds are net `VSS` |
| `pad_cells.csv` | (data) | Which TSMC cell plays each role, with its pad / core / tie / ring terminals. **TBD** until filled from the probe |
| `chip_probe.il` | Virtuoso CIW | Read-only probes. `chProbePads(lib cell [extraCells])` on the TA's example padframe → `padframe_probe.txt`; `chProbeBlock(lib cell)` on the core → `<cell>_probe.txt` |
| `chip_gen.py` | laptop | `--draft`: chip plan with ASSUMED pad sizes → `reports/full_chip/fig/chip_plan_draft.png`. Default: from the probes → `reports/full_chip/local/chip_build.il` (`chPadframe()`, `chTop()`, `chSchematic()`), `chip_plan.png`, `chip_gen_check.txt`. `--pinout`: the pin list. `--core digital_top`: flow test without `cim_core` |
| `calibre_setup.sh` | UG | Run folders `calibre_<cell>/{drc,lvs,pex}`: full deck for `chip_top`, block copy (`FULL_CHIP`, `CHECK_LOW_DENSITY` off) for other cells, case-sensitive `pex_rules`. Prints the Calibre Interactive settings |
| `calibre_batch.sh` | UG | Repeats a DRC / LVS / PEX run from a runset saved in the GUI (strmout, `calibre -gui -<tool> -batch`), then the summary. TO CONFIRM |
| `pex_summary.py` | UG / laptop | Counts and C per net from a PEX netlist (no paths, no device parameters) |
| `corners.csv` | (data) | Corner sets `std5` (team) and `array085` (Weight SRAM array) |
| `corner_ocean.py` | laptop | Writes an OCEAN script (`local/corner_<tb>.ocn`) that runs one testbench at a corner set |
| `corner_summary.py` | UG / laptop | Per-corner table from the simulator logs (`AMS PASS` / `AMS FAIL`) |
| `sta_corners.tcl` | Innovus | Setup and hold of `digital_top` in every analysis view → `RPT/sta_corners/summary.txt`. TO CONFIRM |
| `sta_summary.py` | UG / laptop | Markdown table from that summary (design-level totals only) |
| `gds_cells.py` | UG / laptop | Lists the cells a GDS defines and the ones it only references, and prints a CIW line that reports every defined cell already in `final_project_lib` (an XStream In into that library would overwrite it). Run before B2 |
| `virtuoso_clean.sh` | UG | Starts Virtuoso with only IC617 + Calibre loaded and `CMC_TECH` set, for File → Import → Verilog (in a `startCds` session it fails with VERILOGIN-540 "visadev load failed"). `sh ~/CRN65GP/full_chip/virtuoso_clean.sh &` |
| `pack_full_chip.sh` | laptop | `full_chip.tar.gz` with Unix line endings for `scp -O` to UG: the UG-side scripts, `drc_summary.py` / `lvs_summary.py` (from `scripts/mem_arrays/`), `mem_ams_build.il`, `local/chip_build.il` / `corner_*.ocn` if present, `cim_core_apr/` (the two Tcl scripts and `cim_core/`), and `digital_top_src/` (what `scripts/digital_top/install.sh` reads, in the repo's layout) |

Short version (details: the report, section 3 for `cim_core`, section 5 for the padframe):

```sh
py -3 scripts/full_chip/cim_core_gen.py                 # cim_core/ + figure; must print problems: 0
py -3 scripts/full_chip/chip_gen.py --draft             # chip plan only
sh scripts/full_chip/pack_full_chip.sh                  # -> ../full_chip.tar.gz, scp -O to ~/CRN65GP
# UG, digital flow apr/:  innovus -no_gui -files ~/CRN65GP/full_chip/cim_core_apr/digital_top_lef.tcl
# UG:  cd ~/CRN65GP/full_chip/cim_core_apr ; setenv CC_FLOW <flow> ; innovus -files cim_core_apr.tcl
# UG:  python3 ~/CRN65GP/full_chip/gds_cells.py out/cim_core.gds   (paste its CIW line: no CLASH)
# Virtuoso: XStream In out/cim_core.gds into final_project_lib (Ref Lib File cim_core/cim_core_import.liblist)
# CIW: load("~/CRN65GP/full_chip/cim_core_apr/cim_core/cim_core_post.il")  ccCheck()  ccPower()
# UG: sh ~/CRN65GP/full_chip/virtuoso_clean.sh &   then Verilog In cim_core/cim_core.v into final_project_lib
# CIW: load("~/CRN65GP/full_chip/chip_probe.il")
#      chProbePads("ExamplePadframe" "<example cell>")  chProbeBlock("final_project_lib" "cim_core")
# copy the *_probe.txt back to reports/full_chip/local/, fill pad_cells.csv
py -3 scripts/full_chip/chip_gen.py                     # -> reports/full_chip/local/chip_build.il
# CIW: load("~/CRN65GP/full_chip/chip_build.il")  chPadframe()  chTop()  chSchematic()
sh full_chip/calibre_setup.sh chip_top                  # on UG, then Calibre Interactive
```

Rules for what goes into git (CLAUDE.md):
- Commit: scripts, the CSVs, `cim_core/` (our own macros' LEFs and netlists, no TSMC data), the
  figures, and totals (DRC count, LVS result, worst slack).
- Keep local in `reports/full_chip/local/` or on UG: the probe outputs, `chip_build.il` (TSMC
  pad-cell sizes and pins), `digital_top.lef` and the Innovus outputs (`out/`), copies of the Calibre decks, Calibre reports and results, PEX netlists,
  timing reports and simulator logs.

Geometry constants in `chip_gen.py` marked ASSUMED are starting values, not TSMC rules.
