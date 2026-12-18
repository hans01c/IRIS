# scripts/dm_macro/

Post-layout (PEX) verification of `dm_macro` (DOMEM: the 16 x 16 dual-port 8T array with its
periphery; Ana's version, `AL_periph/dm_macro` with `AL_1388_final_project/domem_array16`), done the way Alex did it for `ws_macro` (`reports/weight_sram/results_ws_macro_pex.md`),
plus its `.lib` and the chip's signoff timing with it. Owner: Hans. Results and the experiment log:
[reports/dm_macro/](../../reports/dm_macro/).

Status: the Python scripts were tested on Windows with stand-in netlists and results. Nothing here has
run on UG yet (TO CONFIRM).

| Part | What | Result |
|---|---|---|
| A | Calibre PEX of `dm_macro` (your copy in `dm_pex`) -> calibre view, and a C + CC netlist for Ana | the extracted macro |
| B | Testbench `dm_tb`, schematic vs calibre view, then corners | every phase fits its 5 ns clock; read margin; energy |
| C | Ana's step-3 characterization on the calibre view, merged `.lib`, signoff STA | chip slack with the extracted macro |

| File | What it does |
|---|---|
| `dm_localize.il` | CIW: points every instance in `dm_pex` to the copies in `dm_pex` (dry run first) |
| `dm_make_tb.il` | CIW: draws the testbench `dm_tb` (schematic) and its `config` / `config_pex` views |
| `dm_hier_libs.il` | CIW: lists every library / cell under `dm_macro`: Ana's original, and your copy in `dm_pex` |
| `pex_case.rules` | Case-sensitive wrapper of the xRC deck (Alex's; without it the calibre view's pins float) |
| `gen_dm_tb.py` | Writes the tb files: `tb/dm_stim.scs`, `dm_save.scs`, `dm_outputs.csv`, `dm_plan.md/json` |
| `tb/` | Those files, ready to use (default sequence, start state written by the tb itself) |
| `dm_nodes.py` | Optional: finds the Q / QB nodes of all 256 cells in the tb netlists, for write time and read disturb |
| `dm_tb_report.py` | ADE result export(s) -> markdown table with PASS / FAIL against the plan |
| `pex_summary.py` | Shortens the PEX netlist to device counts and the capacitance of our nets |
| `pex_netlist.ocn`, `char_gen_pex.py`, `pex_lib.py` | Part C: netlist, characterization and `.lib` merge |
| `sta_pex.csh`, `sta_pex.tcl` | Part C: signoff timing of Ana's routed core with the new `.lib` |

## How the macro is driven (what the testbench copies)

`rtl/periph_ctrl.v` runs one DOMEM command at a time, one clock (5 ns at 200 MHz) per phase:

| Command | PREP | GAP | ACCESS | SENSE | CAPTURE | RELEASE | RECOVER |
|---|---|---|---|---|---|---|---|
| WRITE (port A) | `dm_wdrv_en` | `dm_wdrv_en` | `dm_wdrv_en`, `dm_wwl[row]` | - | - | `dm_wdrv_en` | - |
| READ (port B) | `dm_pre` | - | `dm_rwl[row]` | `dm_rwl`, `dm_sae` | `dm_rwl`, `dm_sae` | - | - |

`m_wdata` is held through the whole command. On a read, `dm_sensed` is captured at the clock edge that
ends CAPTURE, and `dm_sae` falls just after that edge, so the sense output has to stay valid a little
past it (hold). Inside the macro, `dm_pre` goes through an inverting driver to `preb`, the other
controls through non-inverting buffers to `we`, `wwl<r>`, `rwl<r>`, `sae`. Port A has write drivers
on `bla<c>` / `blba<c>`; port B has precharge and a StrongARM sense amp on `blr<c>` / `blbr<c>`.

The default sequence (`tb/dm_plan.md`): every row is first written with 0xAAAA (all word lines at once),
then W 0x5555 into row 0, read row 0, read row 1, W 0xAAAA into row 0, read row 0, two idle cycles for
leakage. 185 ns in all. Row 0 is at the far end of the bitlines from the column periphery, and column
15 at the far end of the word lines from the row drivers, so columns 0 and 15 of row 0 are measured.

## 0. Set up (once)

1. **Files.** From the repo on your PC: `scp -r scripts/dm_macro <utorid>@<UG host>:~/CRN65GP/`
   (the files have Unix line endings). Big runs go to `/tmp/$USER`. UG's shell is tcsh.
2. **Read access to Ana's libraries.** Her design is in `AL_1388_final_project` (arrays), `AL_periph`
   (periphery cells and the final macros), `AL_core` and `AL_top`. Your `cds.lib` needs `DEFINE` lines
   to her folders for at least `AL_periph` and `AL_1388_final_project`; check in the CIW with
   `ddGetObj("AL_periph")~>readPath`. You only read them: nothing is written into her libraries.
3. **Your own library.** Library Manager -> File -> New -> Library: name `dm_pex`, folder
   `~/CRN65GP/dm_pex`, "Attach to an existing technology library" -> the same one as `AL_periph`
   (CIW: `techGetTechFile(ddGetObj("AL_periph"))~>libName`, normally `tsmcN65`).
4. **Copy `dm_macro` with everything under it.** Library Manager: right-click `AL_periph` / `dm_macro`
   -> Copy...
   - To library `dm_pex`, same cell name `dm_macro` (the `.lib`, LEF and netlists use this name);
   - **Copy Hierarchical** on; skip the PDK and `analogLib` / `basic` (Exclude Libraries);
   - views: all (`layout`, `schematic`, `symbol`, ...);
   - Update Instances: **of new copies only**, so the copies point to each other and not back to
     Ana's libraries.

   Do not skip `AL_1388_final_project` or `IL_1388_final_project`, and copy all views: the bit cell's
   layout view is `layout_8t_draft`. Ten cells come over: `dm_macro`, `wl_buffer`, `cutb_driver`,
   `bl_precharge`, `sense_amp`, `write_driver` (`AL_periph`), `domem_array16`
   (`AL_1388_final_project`), `domem8t_row16`, `domem8t_cell`, `sram_inv` (`IL_1388_final_project`).
   If the wizard reports two cells with the same name from different libraries, stop and check which
   one `dm_macro` really uses.
5. **Check the copy.** In the CIW:
   ```
   load("~/CRN65GP/dm_macro/dm_hier_libs.il")
   dmHierLibs("AL_periph" "dm_macro")      ; Ana's original
   dmHierLibs("dm_pex" "dm_macro")         ; your copy
   ```
   - Ana's original (checked 2026-12-18): layout 11 cells, schematic 12. `AL_periph` (macro and
     periphery), `AL_1388_final_project/domem_array16`, Irene's `IL_1388_final_project` row and cell
     layout (`domem8t_row16`, `domem8t_cell` `layout_8t_draft`, `sram_inv`) and the cell schematic,
     `basic` pins, `tsmcN65`. The array schematic places the cells directly (no row level). Hans's
     earlier `final_project_lib` cells must not appear.
   - Your copy must list only `dm_pex`, `basic` and `tsmcN65` (nothing points back to `AL_*` or
     `IL_*`), with the same counts. If it still lists `AL_*` / `IL_*` (it did on 2026-12-18: the
     Library Manager copy kept the references), fix the references with `dm_localize.il`:
     ```
     load("~/CRN65GP/dm_macro/dm_localize.il")
     dmLocalize("dm_pex" nil)     ; dry run: cells in dm_pex, what changes, what is missing
     dmLocalize("dm_pex" t)       ; apply (close the dm_pex windows first)
     ```
     Copy any cell it reports missing into `dm_pex` (that cell, all views), run it again, then
     `dmHierLibs("dm_pex" "dm_macro")` once more.
   - Open `dm_pex/dm_macro` layout and schematic: no red (unbound) instances.

## A. PEX of `dm_macro` (Calibre Interactive xRC)

Course manual (VLSI User's Manual 2023, 4.6.3) plus two changes from the team's runs, marked below.
Open `dm_pex/dm_macro` layout, then Calibre -> Run PEX (cancel the Load Runset dialog).

| Tab | Setting |
|---|---|
| Rules | PEX Rules File = `pex_case.rules` (**team change 1**: the manual uses the PDK's `Calibre/rcx/calibre.rcx` directly; the wrapper adds `LAYOUT CASE YES` / `SOURCE CASE YES` and includes that deck, so the lower-case pins stay connected). Run directory: a new folder, e.g. `~/CRN65GP/ResultPEX/dm_macro` |
| Inputs | Layout: export from layout viewer. Netlist: export from schematic viewer (`dm_pex/dm_macro` schematic) |
| Outputs | Extraction type **Transistor Level** (flat), **R + C + CC** (**team change 2**: the manual says R + C; the coupling between neighbouring bitlines matters here, as in Alex's runs), No Inductance; format **CALIBREVIEW**; use names from **SCHEMATIC**. Setup -> PEX Options -> Netlist: ground node `VSS` |

Run. When it finishes, the Calibre View Setup window opens:

- output library `dm_pex`, cell `dm_macro`, view `calibre`, **Calibre View Type `schematic`** (manual);
- Device Placement **Arrayed** (Layout Location stacks the multi-finger device symbols on each other
  and shorts their pins: Alex got 4111 errors this way);
- OK.

Check before going on:

1. The LVS step inside the PEX run is CORRECT.
2. The CIW shows **no** `Not creating terminal` and **no** `Floating net` for the pins. If it does,
   the case-sensitive rules were not used: Calibre upper-cased the names and the control inputs of
   the calibre view are not connected. LVS does not catch this.
3. The calibre view has the 69 pins of the symbol, in lower case (`dm_wwl<0>` ... `VDD`, `VSS`).
4. **Netlist for Ana's power run.** Run PEX a second time into another run directory
   (`/tmp/$USER/pex_dm_macro_cc`) with extraction type **C + CC** (no R) and output format **HSPICE**,
   ground node `VSS`, same rules file. It writes `dm_macro.pex.netlist` and `.pxi` (keep both in one
   folder). This is what Alex gave Ana for `ws_macro`: `splice_srcnet_pex.py ... --cell dm_macro` puts it
   into the full-chip netlist for `ppa_v8.py --srcnet` (the subckt becomes `pex_dm_macro`, so it does
   not clash with `pex_ws_macro`).
   Then `python3 pex_summary.py <run dir>/dm_macro.pex.netlist > pex_dm_macro.md` (device count,
   total C, C on the pins; this summary may go into the repo). `pex_summary.py` reads SPICE / HSPICE
   only: the CALIBREVIEW netlist of the first run is Calibre's own format (`;` comments,
   `mgc_rve_device_template` lines, no `.subckt`) and gives an empty summary.

## B. Testbench at corners

### B1. Files

`tb/` already holds the files for the default sequence. To change the sequence or the clock:

```csh
python3 gen_dm_tb.py --out tb                                   # defaults
python3 gen_dm_tb.py --out tb --ops W0:5555,R0,W15:0F0F,R15 --tclk 5e-9
```

Read `tb/dm_plan.md`: the cycle table, the expected read words, the transient stop time and every
check. The design variable `vdd` sets every source level, so supply corners also scale the inputs.

### B2. Testbench schematic `dm_tb` (in your own library)

`dm_make_tb.il` draws B2 and B3 for you:

```
load("~/CRN65GP/dm_macro/dm_make_tb.il")
dmMakeTb()                 ; dm_pex; stops if dm_tb already exists
dmMakeTb("dm_pex" t)       ; redraw (close the dm_tb window first)
```

It prints each pin and the net it got, then the Check and Save counts (errors must be 0). Open the
schematic once to look at it, and `config_pex` in the Hierarchy Editor to see `dm_macro` -> `calibre`.
By hand, the steps are:

1. Place `dm_pex` `dm_macro` `symbol`, instance name **`IDM`**.
2. From each pin draw a short wire and label it with the pin's own name: `dm_wwl<15:0>`,
   `dm_rwl<15:0>`, `m_wdata<15:0>`, `dm_sensed<15:0>`, `dm_pre`, `dm_sae`, `dm_wdrv_en`, `VDD`.
   The stimulus file drives the nets by these names: a typo leaves an input floating.
3. `VSS` to an `analogLib` `gnd`.
4. `analogLib` `vdc`, instance name **`V_VDD`**, from `VDD` to gnd, DC voltage `vdd`. The energy outputs
   integrate the current of `V_VDD`.
5. Check and Save. Warnings about nets with a single connection on the labelled pins are expected:
   their sources and loads are in `dm_stim.scs`.

### B3. Two configs: schematic and calibre

Hierarchy Editor, File -> New -> Cell View: cell `dm_tb`, view `config`, type `config`; template
`spectre`, top view `schematic`. Save. Then a second one, `config_pex`: same, and in its table
right-click the `dm_pex dm_macro` row -> Set Cell View -> `calibre`. Save.

### B4. Nominal run on the schematic

Open `config`, Launch -> ADE Explorer, new view `maestro_sch`.

| Setting | Value |
|---|---|
| Model Library | `crn65gplus_2d5_lk_v1d0.scs`, section `tt` only (no `stat_mis`: a corner replaces the *first* entry of this file, see Alex's `corner_mc_setup.md`) |
| Design Variables | Copy From Cellview -> `vdd` = 1.0 |
| Setup -> Simulation Files -> Definition Files | `<path>/tb/dm_stim.scs`, `<path>/tb/dm_save.scs` |
| Analysis | tran, stop = 185n (from `dm_plan.md`), accuracy conservative |
| Simulator | APS, 4 threads, errpreset conservative; **no** `++aps`, no post-layout optimization (it merges small parasitics) |
| Outputs -> Save All | select signals: **selected** (otherwise the calibre run saves every subnode: gigabytes) |
| Outputs | delete all, then Outputs -> Import -> `tb/dm_outputs.csv` |
| Project directory | `/tmp/$USER_sim` |

Run (minutes). Then look, in this order:

1. `R2_word`, `R3_word`, `R5_word` = 0x5555, 0xAAAA, 0xAAAA and every `_nerr` near 0. If the words come
   out inverted, the polarity assumed in `dm_plan.md` (data 1 -> Q = 1 -> `dm_sensed` = 1) is wrong;
   look at the write driver and sense amp before anything else.
2. The waveforms (`dm_outputs.csv` plots them): `we` / `wwl<0>` / `bla<0>` in the writes, `preb` /
   `rwl<0>` / `blr<0>` / `blbr<0>` / `sae` / `dm_sensed<0>` in the reads.
3. No `eval err`. One usually means the event did not happen in its window, which is a result.

### B5. The same on the calibre view

In `maestro_sch`: File -> Save As `maestro_pex`, then Setup -> Choose Design -> view `config_pex` (menu
names differ a little between versions; the point is the same tb with `config_pex`). Run. Expect it
to take much longer than the schematic (Alex: about 6 minutes for 35 ns of `ws_macro`; this is 185 ns).

If the words are wrong only here and every control looks dead, a pin of the calibre view is floating:
back to step A, check 2.

### B6. Optional: cell nodes (write time, read disturb)

ADE cannot pick nodes inside the calibre view, so they are found in the netlist. In each maestro view
Simulation -> Netlist -> Create, then (paths of the two `input.scs` files):

```csh
python3 dm_nodes.py <sch>/input.scs -o dm_nodes_sch.json
python3 dm_nodes.py <sch>/input.scs --pex <pex>/input.scs -o dm_nodes_pex.json
python3 gen_dm_tb.py --nodes dm_nodes_sch.json --init ic --sfx _sch --out tb
python3 gen_dm_tb.py --nodes dm_nodes_pex.json --init ic --sfx _pex --out tb
```

It must report 256 cells and, for the PEX netlist, 512 of 512 nodes. Then in each maestro view use
`dm_stim_<sfx>.scs`, `dm_save_<sfx>.scs` and `dm_ic_<sfx>.scs` as Definition Files and import
`dm_outputs_<sfx>.csv`. This adds `W*_t_write_c*` (cell flip time after the word line) and
`R*_bump_c*` (rise of the 0 node during a read), and starts from initial conditions instead of the
write of all rows (stop time in `dm_plan_<sfx>.md`).

### B7. Corners

On `maestro_pex` (then the same on `maestro_sch` for the comparison), Setup -> Corners. Proposed
set (TO CONFIRM): the three `.lib` corners plus the skewed ones, which decide SRAM write and read
margins:

| Corner | Model section | Temperature | `vdd` | Runs |
|---|---|---|---|---|
| TT | `tt` | 27 | 1.0 | 1 |
| SS | `ss` | 0 125 | 0.9 | 2 |
| FF | `ff` | 0 125 | 1.1 | 2 |
| SF | `sf` | 0 125 | 0.9 | 2 |
| FS | `fs` | 0 125 | 0.9 | 2 |

Run mode Single Run, Sweeps and Corners; Nominal off (TT covers it). When done, right-click the
results -> Export -> CSV, then:

```csh
python3 dm_tb_report.py tb/dm_plan.json sch=corners_sch.csv pex=corners_pex.csv > dm_tb_corners.md
```

Worst cases to read first: SS / 0.9 V for the read (`R*_dV_c15`, `R*_t50mV_c15`, `R*_setup_*`), FF for
`R*_hold_*`, SF and FS for the writes (`W*_t_write_*` with B6) and the read disturb (`R*_bump_*`).
The 50 mV limit on `R*_dV_*` is the B08 sense-amp test, not a measured offset; a Monte Carlo of the
sense amp (as in Alex's `results_ws_macro_sa.md`) would replace it.

## C. `.lib` and chip timing

### C1. Characterize the schematic and the calibre view (Ana's step 3)

```
CIW:      (top of pex_netlist.ocn: pexLib = "dm_pex"; pexView = "schematic")
          load("~/CRN65GP/dm_macro/pex_netlist.ocn")
terminal: cd ~/CRN65GP/dm_macro
          python3 char_gen_pex.py gen --macros dm_macro --lib dm_pex --view schematic --extra sf:sf:1.0:25,fs:fs:1.0:25
CIW:      load("~/CRN65GP/dm_macro/out_schematic/char_test.ocn")   (1-2 minutes; checks printed)
          load("~/CRN65GP/dm_macro/out_schematic/char_run.ocn")    (every corner)
terminal: python3 char_gen_pex.py lib --view schematic --lef mac_v8.lef
```

Then the same with `pexView = "calibre"` and `--view calibre` (output in `out_calibre/`). Needs, in this
folder: Ana's `char_gen.py` and `make_lib.py` (`scripts/full_chip_flow/3_macro_timing/`), `mac_v8.lef`
and her `macros_v8_{wc,tc,bc}.lib` (her `~/CRN65GP/pd_v8/`). `make_lib_report.txt` must end with
"PROBLEMS: none".

### C2. Compare

```
python3 pex_lib.py compare macros_v8_wc.lib out_calibre/macros_wc.lib --cell dm_macro --title "wc: chip .lib -> PEX"
python3 pex_lib.py compare out_schematic/macros_wc.lib out_calibre/macros_wc.lib --cell dm_macro --title "wc: schematic -> PEX"
```

Repeat for tc and bc. The tables go into `reports/dm_macro/`.

### C3. Chip timing with the new `.lib`

Wait for Ana's APR run with the new `ws_macro` (`reports/weight_sram/ws_macro_handoff.md`); the
routed database changes with it.

```
mkdir -p pd_pex_lib
foreach c ( wc tc bc )
  python3 pex_lib.py merge macros_v8_$c.lib out_calibre/macros_$c.lib pd_pex_lib/macros_pex_$c.lib --cell dm_macro
end
```

Copy Ana's APR folder (her `~/ci_work/dtop_flow/apr`) to your own work area, then in the copy:

```
tcsh ~/CRN65GP/dm_macro/sta_pex.csh base                        # old .lib: must reproduce her signoff slacks
tcsh ~/CRN65GP/dm_macro/sta_pex.csh ~/CRN65GP/dm_macro/pd_pex_lib
```

`RPT/pex_base/summary.txt` and `RPT/pex/summary.txt`: worst setup and hold slack per view, for all
paths and for the paths into and out of each macro.

## D. Hand-off to Ana

When B and C pass, put in one folder of your account (for example `~/CRN65GP/dm_macro_handoff/`) and
open it to the group as Alex did (`chmod -R go+rX`, folder `go+x`):

| File | From | What Ana does with it |
|---|---|---|
| `macros_pex_wc.lib`, `macros_pex_tc.lib`, `macros_pex_bc.lib` | C3 (`pex_lib.py merge`) | Replaces `pd_v8/macros_v8_*.lib` in APR / STA: same cells, `dm_macro` timing now from the calibre view |
| `dm_macro.pex.netlist` + `.pxi` | A, check 4 | `splice_srcnet_pex.py SRCNET dm_macro.pex.netlist OUT --cell dm_macro`, then `ppa_v8.py --srcnet OUT` (after the `ws_macro` splice, using its output as SRCNET) |
| `dm_macro_handoff.md` | `reports/dm_macro/dm_macro_handoff.md`, filled in | The results and the steps |

The layout and the cell names are Ana's, unchanged (only copied), so her GDS, LEF and LVS stay as they
are. Write the message from the filled-in hand-off note; numbers only from your runs.

## What may go into the repo

Summaries only: `pex_summary.py` output, `dm_tb_report.py` tables, `pex_lib.py compare` tables, the
STA `summary.txt`, PASS / FAIL of the checks, screenshots of the tb schematic and of waveforms. Not the
PEX netlists, calibre views, `input.scs`, `psf/`, the `.lib` files (their header comes from the TSMC
library), `make_lib_report.txt`, Innovus reports or logs. A screenshot of the macro layout or of the
calibre view shows transistor-level PDK geometry: ask first (CLAUDE.md).
