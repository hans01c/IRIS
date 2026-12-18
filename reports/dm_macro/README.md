# dm_macro (DOMEM) after layout extraction (PEX)

[← IRIS overview](../../README.md) · [All reports](../README.md)

Owner: Kuan-Yu Chang. Started 2026-12-14. This is the experiment log. When the results are final, they go into
[reports/full_chip/](../full_chip/). Scripts and steps: [scripts/dm_macro/](../../scripts/dm_macro/).

## Why

- The macro timing in the chip's `.lib` (`macros_v8_*.lib`) comes from the **stage-2 macro schematics**
  in `AL_top`. `make_lib_v8.py` only replaced the areas with the layout sizes. The final macros
  (`AL_periph`, array + periphery, step 2 of the full-chip flow) were never characterized, and no
  layout parasitics are in it.
- The chip's setup slack at SS is +0.024 ns. Its worst path ends at a write word-line input of the
  DOMEM macro (`u_dm`). The input pin capacitances in the `.lib` set that path's last stage, so
  `dm_macro` goes first.
- In STA the macros are black boxes: everything about them comes from the `.lib`.

## Plan and status

The macro is Ana's: `AL_periph/dm_macro` around `AL_1388_final_project/domem_array16` (not Hans's
earlier `final_project_lib` DOMEM cells). Steps in [scripts/dm_macro/README.md](../../scripts/dm_macro/README.md).

| Step | What | Status |
|---|---|---|
| 0 | Hierarchical copy of `dm_macro` into Hans's library `dm_pex`; `dmHierLibs`: original only Ana's libraries, copy only `dm_pex` | done 2026-12-17 (references fixed with `dm_localize.il`) |
| A | PEX (R + C + CC), calibre view; no floating pins | done 2026-12-17: LVS CORRECT, calibre view 0 errors / 0 warnings, 0 "Not creating terminal", 0 floating nets |
| B4 | Testbench `dm_tb`, schematic, TT nominal | done 2026-12-18: 43 / 43 checks pass, [dm_tb_tt.md](dm_tb_tt.md) |
| B5 | Same on the calibre view | run 2026-12-18: 38 / 43 pass; R3 (row 1, only written by the all-rows init) reads 0x0006: under investigation |
| B6 | Cell nodes found (`dm_nodes.py`), write time and read disturb added | optional |
| B7 | Corners TT, SS, FF, SF, FS (0 / 125 °C), schematic and calibre | to do |
| C1-C2 | `.lib` of the calibre view (Ana's step 3) and comparison tables | to do |
| C3 | Chip STA with the new `.lib` (after Ana's next APR run) | to do |
| D | Hand-off to Ana: `.lib` files and [dm_macro_handoff.md](dm_macro_handoff.md) filled in | to do |

**Ana, 2026-12-18 (group chat, not in the repo yet):** all three macros now have PEX in her power
run; macro energy Weight SRAM 0.87 -> 1.37 pJ, CIM array + Group MUX 0.54 -> 1.78 pJ (about 6.9 pF of
parasitic C), output memory 0.28 -> 0.48 pJ; the macros are 1.5 % of the chip energy (most is the
clock tree), so the chip changes by +0.16 %. So the C + CC netlist for her power run is no longer
needed from here. Still open, and not covered by a power run: the macro `.lib` (timing) from the
extracted view with the chip STA (C), and the function and margins of `dm_macro` at corners (B).

`ws_macro`: Alex extracted `AL_periph/ws_macro` with his post-stub array
([../weight_sram/](../weight_sram/)): PUF uniformity 48.9 %, sense-amp readout, every phase within one
clock. On 12-14 he handed its LEF, GDS and C+CC PEX netlist to Ana for a new APR run
([../weight_sram/ws_macro_handoff.md](../weight_sram/ws_macro_handoff.md)).

**Step C3 depends on Ana's next APR run.** With the new `ws_macro` the core is placed and routed
again, and the signoff numbers below (and the database that `sta_pex.csh` uses) change.

## What is measured

**Testbench (part B)**, `scripts/dm_macro/tb/dm_plan.md`: the phase sequence of `rtl/periph_ctrl.v`
at a 5 ns clock, one phase per clock. All rows start at 0xAAAA; W 0x5555 row 0, read row 0, read row 1,
W 0xAAAA row 0, read row 0. Columns 0 and 15 of row 0 (far end of the bitlines and of the word lines)
are measured in detail:

| Output | Meaning | Pass if |
|---|---|---|
| `W*_t_wl`, `R*_t_rwl` | input pin to internal word line | within the clock |
| `W*_t_bl_c*`, `W*_Vbl_c*` | write driver pulls the bitline low before the WL rises | < 2 clocks, < 100 mV |
| `W*_t_write_c*` (B6) | cell flips after the WL rises | within ACCESS |
| `R*_Vpre_c*` | port-B bitlines restored when precharge ends | < 10 mV below VDD |
| `R*_dV_c*`, `R*_t50mV_c*` | bitline difference when SAE fires; time to 50 mV | > 50 mV (assumed sense-amp need) |
| `R*_word`, `R*_nerr` | read word at the capture edge | the expected word |
| `R*_setup_c*`, `R*_hold_c*` | `dm_sensed` valid before / after the capture edge | > 0 |
| `R*_bump_c*` (B6) | rise of the 0 node during a read (read disturb) | < 0.3 V (assumed) |
| `*_E`, `*_Edyn`, `P_leak` | energy per command, leakage | recorded |

**Characterization (part C)**: the stimulus and measurements of Ana's step 3 (`char_gen.py`),
unchanged, so the numbers compare directly with the chip's `.lib`.

| Corner | Process | Supply | Temperature | Use |
|---|---|---|---|---|
| wc | SS | 0.9 V | 125 °C | `.lib` for STA (setup) |
| tc | TT | 1.0 V | 25 °C | `.lib` for STA |
| bc | FF | 1.1 V | 0 °C | `.lib` for STA (hold) |
| sf, fs | SF, FS | 1.0 V | 25 °C | check only |

Per corner and input transition (0.02, 0.08, 0.20 ns): write 0x5555 into row 0, precharge, read row 0;
`dm_sae` -> `dm_sensed` delay and output transition at 4 loads (2, 8, 20, 50 fF); input capacitance of
each input bus; leakage.

## Results

**PEX summary** (`pex_summary.py`): pending.

**Testbench, schematic vs calibre view, corners** (`dm_tb_report.py`): pending.

**Schematic → PEX, and the chip's `.lib` → PEX** (`pex_lib.py compare`): pending.

**Chip timing with the PEX `.lib`** (`sta_pex.csh`): pending. The base run with the old `.lib` must
reproduce the signoff numbers first:

| Corner | Setup slack | Hold slack |
|---|---|---|
| SS | +0.024 ns | +0.054 ns |
| TT | +0.493 ns | +0.019 ns |
| FF | +0.679 ns | +0.002 ns |

## Log

| Date | Step | Result |
|---|---|---|
| 2026-12-14 | Scripts written (`scripts/dm_macro/`); Python parts tested on Windows with stand-in netlists and results | OCEAN, Calibre and Innovus parts not yet run on UG |
| 2026-12-18 | B5: `dm_tb` on the calibre view, TT 27 °C, 1.0 V ([dm_tb_tt.md](dm_tb_tt.md)) | Rows written one at a time are fine: R2 and R5 read row 0 correctly (0x5555, 0xAAAA). R3 reads row 1 as 0x0006 (8 wrong bits, col 15 with the full -1.0 V of the wrong sign): row 1 only holds the init write, which turns all 16 word lines on at once (not a chip operation); suspect the 16-row write fails with the extracted R / C (supply drop or a loaded write driver), to be checked on the waveforms of cycles 0-3. Schematic -> pex: wwl / rwl 27 -> 46 ps; BL write 66-70 -> 150-173 ps; 50 mV read signal 3-6 -> 18-26 ps, still about 1.0 V at SAE; SAE to `dm_sensed` 87 -> 145-156 ps; setup 9.3 ns, hold 0.66 ns; energy per op without leakage, write 313-333 -> 653-695 fJ, read 382-396 -> 745-808 fJ (about 2x); leakage 5.7 -> 5.1 uW |
| 2026-12-18 | B4: `dm_tb` on the schematic, TT 27 °C, 1.0 V ([dm_tb_tt.md](dm_tb_tt.md)) | All 3 reads return the written words (0x5555, 0xAAAA, 0xAAAA; 0 wrong bits); internal wwl / rwl 27 ps after the pin; write driver takes the BL to 10 % VDD in 66-70 ps; 50 mV of read signal 3-6 ps after rwl, and about 1.0 V by SAE (the BL fully discharges in the 5 ns ACCESS phase); SAE to `dm_sensed` 87 ps; `dm_sensed` valid 9.4 ns before and 0.61 ns after the capture edge; energy per op without leakage: write 313-333 fJ, read 382-396 fJ; leakage 5.7 uW. ADE exports 4 digits, so `dm_tb_report.py` now compares a word within that resolution (`_nerr` is the bit-exact check). Schematic only: no wire capacitance yet |
| 2026-12-18 | `dm_tb` schematic, `config` and `config_pex` drawn by `dm_make_tb.il` on UG | Check and Save 0 errors, 14 warnings (the floating pins / nets that `dm_stim.scs` drives); all 9 pins labelled with their own names |
| 2026-12-18 | Alex's `ws_macro` handoff to Ana (12-14) read | Chip STA waits for Ana's next APR run |
| 2026-12-17 | `dm_macro` hierarchy copied into `dm_pex` (references fixed with `dm_localize.il`, 18 masters); first PEX upper-cased the pins (rules file was the plain deck); rerun with `pex_case.rules`, R + C + CC, flat, ground `VSS`, view type schematic, Arrayed | LVS CORRECT; calibre view 0 errors / 0 warnings; no unconnected pin; netlist 24 MB, about 371 k statements |
| 2026-12-18 | Folder renamed to `dm_macro`; testbench files (`gen_dm_tb.py`, `tb/`), `dm_nodes.py`, `dm_tb_report.py`, `dm_hier_libs.il` added; tested on Windows with stand-in netlists and results | Not run on UG yet |
