# mem_arrays layout: macro plans, the DOMEM and DAMEM macros

Owner: Hans (B08 periphery). Last updated: 2026-12-09.

This folder covers the layout of `mem_arrays`, the custom memory block next to `digital_top`. It
holds four memories with their B08 periphery: the Weight SRAM (09), the DAMEM with the Group MUX
(10, Ana's `dagm_macro`) and the DOMEM (12). The 7 periphery cells are already DRC / LVS clean one
by one (`reports/periph_ctrl/`). The work here places them around the arrays and routes them.

> **Status (12/09).**
>
> - **DOMEM macro (`final_project_lib/domem_macro`):** generated and built in Virtuoso.
>   **Calibre DRC: 0 results. Calibre LVS: CORRECT** (ports 69 / 69, nets 808 / 808, instances
>   1,635 / 1,635). PEX not run yet.
> - **DAMEM macro (`final_project_lib/damem_macro`):** Ana's `dagm_macro` (unchanged) with the B08
>   periphery, generated and built in Virtuoso. **Calibre DRC: 0 results. Calibre LVS: CORRECT**
>   (ports 180 / 180, nets 1,047 / 1,047, instances 2,179 / 2,179). PEX not run yet.
> - **Weight SRAM macro, whole `mem_arrays`:** plans only (figures below). Each plan passes the
>   generator's own spacing check; no SKILL is written for them yet.
> - Everything here is a **proposal** for the team. The design rules in the generators are generic
>   65 nm numbers with margin, not the deck; Calibre decides.

## 1. How it is built

The macros are not drawn by hand. Python generators place the cells, route them and check the
spacing between what they draw; a generated SKILL file then builds the layout and the schematic in
Virtuoso. Read-only SKILL probes measure what the generators need from the existing cells.

```
Virtuoso (UG)                            this repo (local)
-------------                            -----------------
mem_layout_probe.il  -> probeAll()   ->  mem_layout_probe.txt     cell sizes, pins
dagm_corridor_probe.il -> dcpAll()   ->  dagm_corridor_probe.txt  what lies around dagm_macro's pins
                     -> dcpBand()    ->  dagm_band_probe.txt      dagm_macro top band and side margins
                                         |
                                         v
                                         domem_macro_gen.py   -> domem_macro_build.il, fig/domem_*
                                         damem_macro_gen.py   -> damem_macro_build.il, fig/dagm_*
                                         macro_plans.py       -> fig/weight_sram_*, fig/mem_array_plan.png
                                         |
domem_macro_build.il:                    v
  dmMap()    (read-only)            ->   domem_macro_map.txt   metal around every pin used
  dmCheck()  (read-only)            ->   domem_macro_check.txt  RISK = other-net metal too close to a via
  dmLayout(), dmSchematic()         ->   domem_macro layout / schematic / symbol, then Calibre DRC, LVS
```

`domem_landing_fix.py` reads `domem_macro_map.txt` and designs each via landing inside a cell: an
M1 patch on the pin's own metal (no new short edge or narrow gap, clear of other nets and of the
cell's own VIA1 cuts), the VIA1 point and the M2 pad orientation and slide. Where no M1 patch fits,
the via goes as VIA2 straight onto the cell's own M2 of that net. The generators call it
automatically.

### Commands

```sh
# local, from the repo root (Windows: py -3)
py -3 scripts/mem_arrays/domem_macro_gen.py --fig     # DOMEM macro: SKILL + figures
py -3 scripts/mem_arrays/domem_landing_fix.py         # report of the moved via landings
py -3 scripts/mem_arrays/damem_macro_gen.py --fig     # DAMEM macro: SKILL + figures
py -3 scripts/mem_arrays/macro_plans.py               # Weight SRAM / mem_arrays plans
```

```
;; Virtuoso CIW on UG (copy the .il to ~/CRN65GP/; dmSchematic needs ~/CRN65GP/mem_ams/mem_ams_build.il)
load("~/CRN65GP/domem_macro_build.il")
dmMap()          ; after a cell changes: metal around every pin -> domem_macro_map.txt (copy back)
dmCheck()        ; must end with "0 RISK lines" before dmLayout()
dmLayout()
dmSchematic()
```

DRC results: do not copy the Calibre report or the results database into the repo; the rule text
in them comes from the TSMC deck (NDA). Shorten it on UG first, which keeps only the rule names,
the counts and the locations in our own layout:

```sh
python3 drc_summary.py domem_macro.drc.results     # -> domem_macro_drc_summary.txt
python3 lvs_summary.py domem_macro.lvs.report      # -> domem_macro_lvs_summary.txt (header, paths, LVS PARAMETERS removed)
```

Both summaries stay local too; only the totals go into this page.

## 2. Floorplan of mem_arrays (proposal)

![mem_arrays floorplan](fig/mem_array_plan.png)

- `digital_top` keeps every memory pin on its LEFT edge (`scripts/digital_top/pin_placement.tcl`).
  So `mem_arrays` sits to its left, and the DAMEM macro goes in the right column: its 128 `ccu_in`
  and `grp_sel` pins are on `dagm_macro`'s right edge.
- Left column: Weight SRAM macro on top, DOMEM macro below it, mirrored (MY) so its inputs face right.
- `dagm_macro` uses M1–M7. The Weight SRAM and DOMEM signals cross it on M8 to reach `digital_top`
  (proposal; M8 rules not checked).
- Size from the generators: about 260 × 316 µm. The pin order in `pin_placement.tcl` is provisional
  and should be redone to face these macro pins.

## 3. DOMEM macro (`domem_macro`)

![DOMEM macro plan](fig/domem_macro_plan.png)

About 129 × 111 µm, 84 instances. `domem8t_array16` (16 × 16, port A write, port B read) with:

| Where | What | Routing |
|---|---|---|
| Left | 32 `wl_buffer` (R90, two columns: write WL_A inner, read WL_B outer) | WL on M3 into the array's M4 WL pins; inputs on M4 to the macro edge; power on M2 straps and M3 rails |
| Above | 16 `bl_precharge`, 16 `sense_amp` (two staggered rows), 16 `write_driver` | Bitlines go up on M5 from the array pins, M4 jogs to each cell pin; M3 rails for VDD / VSS / PRE_B / SAE / WE |
| Top left | `cutb_driver` (PRE_B), two `wl_buffer` (SAE, WE) | M6 to the inputs, M7 tracks down to the M3 rails |
| Power | The array's M5 straps (VSS left, VDD right) extended to the top edge | |

Zooms: [drivers and columns 0–1](fig/domem_macro_plan_zoom.png), [wl_buffer strip](fig/domem_macro_plan_strip.png).

### Verification

| Check | Result |
|---|---|
| Calibre DRC | 0 results |
| Calibre LVS | CORRECT: ports 69 / 69, nets 808 / 808, instances 1,635 / 1,635 |

It took four DRC runs (12/09), each fixed in the generator, not by hand:

| Run | Results | Cause | Fix in the generator |
|---|---|---|---|
| 1 | 643 (G.4.M1i, M1.S.1) | A fixed 0.10 µm M1 pad on a 0.09 µm pin line leaves 5–45 nm steps and narrow notches | Each landing gets its own M1 patch, built from the pin's metal. Every edge is flush with that metal or at least 0.1 µm from it, and a 5 nm raster of the merged metal must show no new short edge or narrow gap |
| 1 | 64 (M5.EN.1) | M5 lines started at the VIA4 centre; BLB vias did not follow a moved landing | M5 extends past the via; a moved BLB landing jogs back to its track on M4 |
| 1 | 17 (VIA1.W.1) | A second VIA1 next to the sense amp's own VSS via merged with it | VIA2 straight onto the sense amp's M2 VSS rail |
| 1 | 68 (G.4.M3i / M6i / M7i) | 0.14 µm pads on 0.20 µm lines leave 0.03 µm steps | A pad under a wide line of the same net is dropped |
| 2 | 128 (G.4.M3i) | Read WL: a 0.01 µm M3 jog at the array pin, and the line running 0.03 µm past the M3 pad at the buffer | No jog when the line still covers the VIA3 cut; a line end that sticks out of a same-net pad by less than 0.1 µm is cut back to the pad |
| 2, 3 | 16 (M1.S.1) | Write driver BLB: its 0.09 µm M1 strip has other-net M1 0.115 µm below and 0.18 µm above, no room for a via | `dmMap()` looks 1.4 µm around this pin; the strip ends at the cell's own VIA1 to BLB on M2, and the landing is a VIA2 on that via's M2, 1.12 µm from the pin |
| 4 | 0 | | |

Before LVS: Calibre compares net names without case by default, so the internal net `DM_SAE`
(output of the SAE buffer) would have been the same net as the input port `dm_sae`. It is now
`DM_SAEB`, like `DM_PREB` and `DM_WWLB` (and `WS_SAEB` in the Weight SRAM plan).

## 4. Weight SRAM macro (plan)

![Weight SRAM macro plan](fig/weight_sram_array_macro_plan.png)

About 106 × 162 µm, 133 instances. Alex's `weight_sram_array` (32 rows at 2.68 µm, 16 columns
at 3.325 µm) is much finer than the periphery cells, so the cells are staggered:

| Where | What | Routing |
|---|---|---|
| Left | 32 `wl_buffer` (R0) in 4 columns, row r in column r mod 4 | WL on M3 into the array's WL line; IN up to M5 and across the array to the right edge |
| Right | 32 `cutb_driver` (MY) in 4 columns | CUTB on M3 into the array's CUTB line; FBCUT on M4 to the right edge |
| Below | `bl_precharge` (2 tiers), `puf_pulldown` (MY, 2 tiers), `sense_amp` (3 tiers), `write_driver` (2 tiers) | Bitlines down on M5 from M2 → M5 stacks under the array; M4 jogs to the cell pins; `ws_sensed` and `m_wdata` on M5 to the bottom edge |
| Bottom right | `cutb_driver` (PRE_B), three `wl_buffer` (SAE, WE, PEVAL) | M6 inputs to the right edge, M7 tracks to the M3 rails |
| Power | M2 / M4 straps in the strips, M3 rails above the array; VSS trunk left, VDD trunk right (M5 under the array, M6 beside it) | |

[Zoom on the tiers](fig/weight_sram_array_macro_plan_zoom.png).

ASSUMED, to be checked with Alex or a probe (the probe printed only the first 40 labels):

- BL / BLB are M2 lines over the full array height at x 0.60–0.70 / 2.575–2.675 in each column.
  This comes from the `fbc8t` pins.
- WL / CUTB are M3 lines across each whole row, so they can be reached from both edges.

## 5. DAMEM macro (`damem_macro`)

![DAMEM macro plan](fig/dagm_macro_plan.png)

About 123 × 312 µm, 50 instances. Ana's `dagm_macro` is placed as it is; nothing inside it changes.
Built by `damem_macro_gen.py` into `damem_macro_build.il`, the same flow as the DOMEM macro:

```
;; Virtuoso CIW on UG (copy the .il to ~/CRN65GP/)
load("~/CRN65GP/damem_macro_build.il")
daMap()          ; metal around every cell pin used        -> damem_macro_map.txt   (copy back)
daNear()         ; dagm_macro metal next to what we draw   -> damem_macro_near.txt  (copy back)
daCheck()        ; must end with "0 RISK lines"            -> damem_macro_check.txt
daLayout()
daSchematic()    ; uses dagm_macro's symbol if it has the expected pins, else damem_array16x16 + group_mux
```

`daNear()` flattens `dagm_macro` and lists its metal within 0.2 µm of every shape we draw over or
beside it; the generator then reports a `RISK` (other or unknown net closer than the rule), a
`SHORT` (one dagm shape touched by two of our nets) or an `OPEN` (a connection that touches no dagm
metal). Ports: `da_wwl<15:0>`, `weight_lines<15:0>`, `da_wdrv_en` (M8, right edge), `m_wdata<15:0>`
(M7, top), `grp_sel`, `ccu_in<127:0>` (M3, `dagm_macro`'s pins extended 1 µm to the right edge),
`VDD` / `VSS` (M6, top right).

| What | How it connects to `dagm_macro` |
|---|---|
| 16 `wl_buffer` (left, inner column) | M2 at the WL height straight into each row's `wl<r>` M2 line (it starts at x 17.08; the path from the left is free on M2). The line ends inside the M2 pad of cell c0, flush with the row line below and the pad above, so the joint adds no short edge |
| 16 `weight_line_buffer` (left, outer column) | M2 to x 16.3, VIA1, then M1 into the `weight<r>` M1 line (it starts at x 18.18; M1 is free to its left). The M1 is 0.125 µm high like the M1 pad of cell c0 it ends in |
| Power of both columns | M4 straps (the cells use only M1 / M2) up to the driver-row M3 rails |
| 16 `write_driver` (one row above `dagm_macro`) | The DAMEM array already brings each bitline to an M4 spine: `bl<c>` at x = 15 − c on the left, `blb<c>` at x = 100 − c on the right. Each spine goes up out of the top band on M4 to M5 track c, and an M6 drop goes to the driver. Column c sits in slot 15 − c, so `bl<c>` and `blb<c>` share one track |
| WE buffer (`wl_buffer`) | Above the driver row, WL down on M4 to the WE rail |
| Inputs `da_wwl`, `weight_lines`, `da_wdrv_en` | M8 across `dagm_macro` to its right edge (proposal) |
| `m_wdata` | M7 to the top edge |
| Power | `dagm_macro`'s M6 VDD / VSS pins (top right), extended up to the driver rails |

[Zoom on the bitline channel](fig/dagm_macro_plan_zoom.png). The spine positions come from
`dagm_band_probe.txt`. All 16 `wl` and `weight` entries were checked against
`dagm_corridor_probe.txt`, and `daNear()` found no `RISK`, `SHORT` or `OPEN` (195 of our shapes
next to `dagm_macro` metal; the closest other net is the next `ccu_in` line, 0.16 µm away).

### Verification

| Check | Result |
|---|---|
| Calibre DRC | 0 results |
| Calibre LVS | CORRECT: ports 180 / 180, nets 1,047 / 1,047, instances 2,179 / 2,179 |

Two DRC runs (12/09); the first one's results were all fixed in the generators, not by hand:

| Run | Results | Cause | Fix in the generator |
|---|---|---|---|
| 1 | 192 (G.4.M1i 128, M1.S.1 64) | `weight_line_buffer`'s pin shapes (0.2 µm squares, purpose pin) are larger than the M1 under them. `daMap()` lists them as metal; the DRC shows that Calibre does not. Landings designed on them left 0.01 µm gaps (W_IN, W_OUT) and 0.045 µm steps (VDD) | The landing fix drops a pin shape that sticks out of the metal listed with it (not for `domem_macro_map.txt`, whose landings are clean as they are). The VDD and W_OUT patches now line up with the real M1 |
| 1 | 161 (M2.EN 80, VIA1.EN 64, VIA1.W.1 17) | `weight_line_buffer` VSS: our VIA1 merged with the lower cut of the cell's own two-cut VIA1; the landing fix had taken that via as one cut at its centre | A cell via counts with its whole area less the enclosure. VSS and W_IN (whose M1 ends right at the cell's own VIA1) land as a VIA2 on the cell's own M2 line, at least 0.10 µm from its VIA1 cuts |
| 1 | 66 (VIA7.EN.2 33, M8.EN.2 33) | The M7 / M8 pads enclosed the 0.36 µm VIA7 by only 0.05 / 0.07 µm | M7 and M8 pads 0.56 µm (0.10 µm a side) |
| 1 | 35 (VIA6.R 33, VIA5.R 2) | One cut under wide metal: the M7 pad of each M8 stack, and the 0.8 µm M6 supply lines | Two VIA6 cuts in every M8 stack; four VIA5 cuts in a row under the M6 supply |
| 2 | 0 | | |

The schematic for LVS comes from `daSchematic()`: the periphery (`wl_buffer`, `weight_line_buffer`,
`write_driver`) with the same nets
as the DAMEM part of `mem_ams_build.il`, plus `dagm_macro` (or its two parts) unchanged.

## 6. Open items

1. DOMEM and DAMEM macros: done (DRC 0, LVS CORRECT). PEX next.
2. The SKILL builder for the Weight SRAM macro, then the `mem_arrays` top level (macro placement, M8
   crossings, pins in `pin_placement.tcl` order).
3. Confirm with Alex: the BL / BLB / WL / CUTB geometry of `weight_sram_array` (section 4). Also
   confirm the 4 + 4 staggered strips.
4. Confirm with Ana and Irene: tapping `bl` / `blb` at the top of the M4 spines, and the M8 crossings
   over `dagm_macro`.
5. M8 rules: the DAMEM macro passes DRC with M8 lines 0.40 µm wide, VIA7 enclosed 0.10 µm by M7
   and M8, and two VIA6 cuts per stack. The same stack is used in the Weight SRAM plan; the M8
   crossings at the top level are not checked yet. Well spacing: the 1 µm between our cells and
   `dagm_macro` passes DRC.
6. `da_pre` / `da_eval` (in `digital_top`'s pin list) have no periphery in `mem_arrays` yet
   (`reports/periph_ctrl/README.md`, open item 4).
7. PEX of each macro, then `tb_mem_ams` with the extracted `mem_arrays`
   (`reports/periph_ctrl/README.md`, section 4, step 7).

## 7. Files

| File | What | In git |
|---|---|---|
| `README.md`, `fig/*.png` | This page and the plans | yes |
| `mem_layout_probe.txt`, `dagm_corridor_probe.txt`, `dagm_band_probe.txt` | Raw probe output (coordinates of every shape around the pins, device names) | no, stays local |
| `domem_macro_map.txt`, `domem_macro_check.txt`, `damem_macro_map.txt`, `damem_macro_near.txt`, `damem_macro_check.txt` | `dmMap()` / `dmCheck()` / `daMap()` / `daNear()` / `daCheck()` output | no, stays local |
| `domem_macro_drc_summary.txt`, `domem_macro_lvs_summary.txt`, `damem_macro_drc_summary.txt`, `damem_macro_lvs_summary.txt` | Shortened Calibre results | no, stays local (totals above) |
| `../../scripts/mem_arrays/*.py`, `*.il` | Generators, probes, `drc_summary.py`, `lvs_summary.py` | yes |
