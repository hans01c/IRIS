# scripts/

Simulation, synthesis, layout and analysis scripts. Each script explains its use in the comment at
its top; the folders with a README have the full steps.

## Final chip

| Folder | Contents |
|---|---|
| [full_chip_flow/](full_chip_flow/) | The flow that built and checked the final chip, steps 1–8: periphery cells, memory macros, macro timing, synthesis, place and route, padframe and signoff, power/area/timing, MNIST and tamper test. `WORKFLOW.md` explains how the chip is put together. Results: `reports/full_chip/` |
| [dm_macro/](dm_macro/) | In progress: PEX of `dm_macro` (DOMEM), its testbench at corners, its `.lib` with the step-3 scripts, and the chip's signoff timing with it. Results: `reports/dm_macro/` |

## Block level

| Folder | Block | Contents |
|---|---|---|
| `digital_ctrl/` | 01–06, 13, 14 | `sim_all.sh` runs every digital testbench and the system tests; `install.sh` puts one block into the course digital flow; `blocks.txt` lists the blocks and their testbenches |
| `cim_if/`, `ccu/` | 07, 11 | Block-level synthesis (`synth.tcl`, `rtl.f`) |
| [periph_ctrl/](periph_ctrl/) | 08 | Course flow for `periph_ctrl` (RTL sim, synthesis, post-synthesis sim); `pack_ams.sh` packs the memory AMS testbench for the UG machines |
| `digital_top/` | 01–08, 11, PUF + Ascon | Course flow for `digital_top` (synthesis, floorplan, pin placement, Innovus plug-ins); `make_virtuoso_files.py` writes the Verilog views for the AMS testbench |
| `full_chip/` | Whole chip | `pack_chip_ams.sh` packs the whole-chip AMS testbench for the UG machines |
| `mem_arrays/` | 08 periphery, 12 DOMEM | Layout plans of the memory macros, DOMEM macro generator, layout probes, short DRC/LVS summaries |
| [weight_sram/](weight_sram/) | 09 | Monte Carlo analysis (data remanence, PUF on the extracted macro); `ws_macro/` builds the Weight SRAM macro |
| [puf/](puf/) | PUF cell | Analysis of the PUF single-cell simulations (stages B–T, PEX); needs numpy |
