# dm_macro after PEX: hand-off to Ana (TEMPLATE, fill in after the runs)

Hans, <date>. Object: Ana's `AL_periph/dm_macro` (DOMEM 16 x 16 dual-port 8T array
`AL_1388_final_project/domem_array16` + periphery), copied hierarchically into Hans's `dm_pex`
library without any change; Calibre xRC R + C + CC, calibre view. Steps: `scripts/dm_macro/README.md`.

**Layout, cell names and pins are unchanged.** Your GDS, LEF (`mac_v8.lef`) and LVS stay as they are;
only the timing and the power netlist of `dm_macro` change.

## Delivered (folder `<folder in Hans's account>`)

| File | Content | Check |
|---|---|---|
| `macros_pex_wc.lib`, `macros_pex_tc.lib`, `macros_pex_bc.lib` | your `macros_v8_*.lib` with the `dm_macro` cell from the calibre view (step-3 stimulus, unchanged); area kept from `macros_v8` | pins identical to `macros_v8`; `make_lib_report.txt` "PROBLEMS: none" |
| `dm_macro.pex.netlist` + `.pxi` | Calibre xRC C + CC, HSPICE, ground `VSS`, case-sensitive rules; keep both in one folder | <n> pins, <n> devices, total C <x> pF |
| this note | results and steps | |

## What you do

1. Use `macros_pex_{wc,tc,bc}.lib` in place of `pd_v8/macros_v8_{wc,tc,bc}.lib` in the APR / STA
   setup (the cell set is the same; only `dm_macro` changed).
2. Rerun `run_apr.csh` (together with Alex's new `ws_macro`) and the signoff timing.
3. Power: after Alex's `ws_macro` splice, splice this one on its output:
   `python3 splice_srcnet_pex.py <srcnet with ws_macro> dm_macro.pex.netlist <out> --cell dm_macro`,
   then `ppa_v8.py --srcnet <out>`.

## Results

| Check | Result |
|---|---|
| PEX: LVS inside the run; floating pins in the calibre view | <CORRECT / 0> |
| Testbench `dm_tb`, every read word correct, schematic and calibre, all corners | <PASS / FAIL> |
| Worst read margin (bitline difference at SAE), corner | <mV, corner> |
| Worst setup / hold of `dm_sensed` at the capture edge, corner | <ps / ps, corner> |
| Every phase within one 5 ns clock | <yes / no: which> |
| `.lib` wc: `dm_sae` -> `dm_sensed` delay, chip `.lib` -> PEX | <ps -> ps> |
| Chip STA with the new `.lib` (on the current database), SS setup / FF hold | <ns / ns> |

Status: <date> handed to Ana.
