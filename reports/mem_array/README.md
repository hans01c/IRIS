# mem_arrays layout: the DOMEM, DAMEM and Weight SRAM macros

Owner: Hans (B08 periphery). Last updated: 2026-12-10.

This folder covers the layout of `mem_arrays`, the custom memory block next to `digital_top`. It
holds four memories with their B08 periphery: the Weight SRAM (09), the DAMEM with the Group MUX
(10, Ana's `dagm_macro`) and the DOMEM (12). The 7 periphery cells are already DRC / LVS clean one
by one (`reports/periph_ctrl/`). The work here places them around the arrays and routes them into
three macros. The three macros then go into `cim_core` next to `digital_top` (section 2).

> **Status (12/10).**
>
> - **DOMEM macro (`final_project_lib/domem_macro`):** generated and built in Virtuoso.
>   **Calibre DRC: 0 results. Calibre LVS: CORRECT** (ports 69 / 69, nets 808 / 808, instances
>   1,635 / 1,635). PEX not run yet.
> - **DAMEM macro (`final_project_lib/damem_macro`):** Ana's `dagm_macro` (unchanged) with the B08
>   periphery, generated and built in Virtuoso. **Calibre DRC: 0 results. Calibre LVS: CORRECT**
>   (ports 180 / 180, nets 1,047 / 1,047, instances 2,179 / 2,179). PEX not run yet.
> - **Weight SRAM macro (`final_project_lib/weight_sram_macro`):** Alex's `weight_sram_array`
>   (unchanged, his layout of 12/08) with the B08 periphery, generated and built in Virtuoso.
>   **Calibre DRC: 0 results. Calibre LVS: CORRECT** (ports 102 / 102, nets 2,378 / 2,378,
>   instances 3,492 / 3,492). Nothing is drawn over the array cells (PUF symmetry, section 4).
>   PEX not run yet.
> - **No single `mem_arrays` layout (decided 12/10).** The three macros go into the `cim_core` APR
>   as they are, as hard macros next to `digital_top`; Innovus routes the memory-side wires
>   (section 2, `reports/full_chip/README.md`).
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
                                         weight_sram_macro_gen.py -> weight_sram_macro_build.il, fig/weight_sram_*
                                         macro_plans.py       -> fig/mem_array_plan.png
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
py -3 scripts/mem_arrays/weight_sram_macro_gen.py --fig   # Weight SRAM macro: SKILL + figures
py -3 scripts/mem_arrays/macro_plans.py               # mem_arrays floorplan (all three macros)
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

## 2. From three macros to the core (decided 12/10)

There is no `mem_arrays` layout macro. `weight_sram_macro`, `damem_macro` and `domem_macro` are
each a finished block (DRC 0, LVS CORRECT). They are placed as hard macros, together with
`digital_top`, in one Innovus run that builds `cim_core`, and Innovus routes the memory-side wires
between `digital_top`'s LEFT edge and the macro pins (`reports/full_chip/README.md`, section 3).

Why not one `mem_arrays` macro first:

- A fourth generated layout (M8 crossings over `dagm_macro`, supply straps, pins in
  `digital_top`'s order) would need its own DRC / LVS rounds, for wiring that the router does anyway.
- The router connects each `digital_top` pin to its macro pin directly, so the pin order of the two
  sides no longer has to match.
- The macros can still move or turn (the DOMEM macro is turned, R180, so its inputs face right).

`mem_arrays` stays the name of the simulation cell in `tb_mem_ams` (`memBuild()`), which holds the
cells themselves, not these macros.

![mem_arrays floorplan](fig/mem_array_plan.png)

The figure above is the earlier `mem_arrays` proposal (about 260 × 316 µm). The `cim_core` plan
that replaces it is in `reports/full_chip/README.md`, section 3 (`fig/cim_core_plan.png` there,
from `scripts/full_chip/cim_core_gen.py`):

- Left column: Weight SRAM macro at the top, DOMEM macro below it, turned (R180) so its inputs face
  right and its outputs and supply pins face down.
- Next column: the DAMEM macro. Its 128 `ccu_in` and `grp_sel` pins are on `dagm_macro`'s right
  edge, facing `digital_top`.
- The macro LEFs block M1–M8 over each whole macro, so nothing is routed over a macro: the Weight
  SRAM and DOMEM wires go around the DAMEM macro, and nothing crosses the Weight SRAM array (PUF
  symmetry, section 4).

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
`DM_SAEB`, like `DM_PREB` and `DM_WWLB` (and `WS_SAEB` in the Weight SRAM macro).

## 4. Weight SRAM macro (`weight_sram_macro`)

![Weight SRAM macro plan](fig/weight_sram_array_macro_plan.png)

About 111 × 160 µm, 133 instances. Alex's `weight_sram_array` (32 rows at 2.68 µm, 16 columns at
3.325 µm, row 0 at the bottom) is placed as it is. Macro coordinates are those of the `fbc8t`
tiles: tile (row 0, column 0) at (0, 0). Alex's layout of 12/08 has its tiles at (0, 0.35) inside
`weight_sram_array`, so the instance `XWS_ARR` sits at (0, −0.35) (`ARR_Y0` in the generator).
Built by `weight_sram_macro_gen.py` into `weight_sram_macro_build.il`, the same flow as the other
two macros:

```
;; Virtuoso CIW on UG (copy the .il to ~/CRN65GP/)
load("~/CRN65GP/weight_sram_macro_build.il")
wsMap()          ; metal around every cell pin used            -> weight_sram_macro_map.txt   (copy back)
wsNear()         ; array metal next to what we draw at its edge -> weight_sram_macro_near.txt  (copy back)
wsCheck()        ; must end with "0 RISK lines"                -> weight_sram_macro_check.txt
wsLayout()
wsSchematic()    ; same cells and nets as the Weight SRAM part of mem_ams_build.il
;; read-only, when Alex's array may have changed (reopen Virtuoso first: a session keeps the copy it
;; opened): SJ library cell views by save time, weight_sram_array/layout in full
wsAlexCheck()    ;                                              -> weight_sram_alex_layout.txt
```

**PUF symmetry.** The PUF needs the Q / QB load mismatch of every cell below about 0.05 fF
(`reports/puf/results_stage_C.md`), and Alex asks for no routing over the array on M1–M4, better
M5 too (`reports/weight_sram/results_layout_pex.md`, 6.4). The macro is built around that:

- **Nothing is drawn over the fbc8t cells, on any layer.** The row drivers sit on the right, the
  side their inputs come from, so no input line crosses the array. The only shapes inside the cell
  area are 0.10 µm continuations of the array's own lines at its edge, with the same net and width
  (M2 bitlines at the bottom; M3 WL, CUTB and VSS at the right). The generator stops if anything
  else gets in.
- **The column periphery is the same for BL and BLB.** Each cell is centred on its column, so the
  BL and BLB via points are symmetric about the column middle and the M4 jogs have the same length.
  Both M5 tracks of a column cover the same height (the shorter one is extended). The array VDD
  rail crosses every bitline the same way, and DIN (M5) and DOUT (M6) come down column middles.
- **What is left**, per column (`weight_sram_macro_symmetry.txt`, from the generator). The write
  driver's BL lands with an M1 patch and VIA1, while its BLB lands as a VIA2 on the cell's own M2.
  So BL has 0.38 µm more M2 and one more VIA1, inside the cell. DIN's M4 jog runs next to BL's
  write-driver jog (0.78 µm of length per µm of spacing), and one 0.14 × 0.14 µm M4 / M5 crossing is
  on one side only. Rough estimate: below 0.01 fF per column, against about 10 fF per bitline. Not
  extracted. Bitline load does not move the PUF decision anyway: the cell decides after WL is off.

| Where | What | Routing |
|---|---|---|
| Right, inner | 32 `wl_buffer` (MY) in 4 columns, row r in column r mod 4 | WL on M3 into the row's WL line; `ws_wl` on M5 to the right edge |
| Right, middle | VSS and VDD trunks (M6, 0.8 µm) | Bottom to top; every M3 rail drops into them |
| Right, outer | 32 `cutb_driver` (MY) in 4 columns | CUTB on M3 into the row's CUTB line, over the `wl_buffer` columns; `ws_fbcut` on M5 to the right edge |
| Strip power | M4 straps per column up to two M3 rails above the strip | The drivers sit 0.34 µm (`wl_buffer`) and 0.15 µm (`cutb_driver`) off their row lines, with a short M3 jog. Then none of their via pads meets an M3 line passing over them (searched on a 5 nm grid; at least 0.155 µm left) |
| Gap (2 µm) | Array VSS | M3 stubs on the array's row-boundary VSS rails, M4 line up to the top VSS rail |
| Below | `bl_precharge` (2 tiers), `puf_pulldown` (MY, 2 tiers), `sense_amp` (3 tiers), `write_driver` (2 tiers) | The array's M2 bitlines go on down to M2 → M5 stacks, then M5 tracks; M4 jogs to the cell pins; M3 rails per tier; `m_wdata` (M5) and `ws_sensed` (M6) to the bottom edge |
| Array VDD | M3 down from the array's VDD pin to a rail across all 16 columns, above the bitline stacks | |
| Bottom right | `cutb_driver` (PRE_B), three `wl_buffer` (PEVAL, SAE, WE) | M7 tracks into their M3 rails; inputs on M5 to the right edge |

Zooms: [columns 0–3 and the first tiers](fig/weight_sram_array_macro_plan_zoom.png),
[right strip, rows 0–3](fig/weight_sram_array_macro_plan_strip.png).

The array edge, from `wsAlexCheck()` (12/10), in macro coordinates:

- BL / BLB are M2 lines at x 0.60–0.70 / 2.575–2.675 in each column, down to the array's bottom
  edge (y = −0.35).
- WL, CUTB and the row-boundary VSS rails are M3 lines that reach the right edge (x = 53.2).
- The M3 VDD line under the cells is at y −0.3 to −0.2, fed from M2 stubs and an `M3_M2` via in
  every column; the drop uses only its pin part (x 25.5–27.5).

`wsNear()` (12/10, Alex's 12/08 layout) confirms them: 128 of our shapes lie next to array metal,
with no `RISK`, `SHORT` or `OPEN`. The array's 512 `fbc8t` are one mosaic; `wsNear()` expands it
tile by tile (32 × 16, pitch 3.325 / 2.68 µm, R0). The closest other net is 0.14 µm from a WL
line, at the array's right edge.

### Verification

| Check | Result |
|---|---|
| Calibre DRC | 0 results |
| Calibre LVS | CORRECT: ports 102 / 102, nets 2,378 / 2,378, instances 3,492 / 3,492 |

Three DRC runs with results (12/09–12/10), each fixed in the generator, not by hand:

| Run | Results | Cause | Fix in the generator |
|---|---|---|---|
| 1 | 25 (VIA5.R.2_VIA5.R.3) | One VIA5 cut under the 0.8 µm M6 VDD / VSS trunks | An M5 pad 0.78 µm long and four VIA5 cuts in a row, as in the DAMEM macro |
| 1, 2 | 63 of the 95 M3.S.1, at the array's right edge | Alex saved `weight_sram_array` on 12/08 with its tiles 0.35 µm higher. The Virtuoso session that ran the probes still held the older copy (tiles at 0), while Calibre streamed the saved one | `XWS_ARR` at (0, −0.35); the probes run again after reopening Virtuoso |
| 1–3 | 32 M3.S.1, one per `cutb_driver` | Its output via sits 0.15 µm off the CUTB line: the M3 pad (0.38 × 0.14 µm) and the 0.10 µm line left a 0.025 µm notch in one net's metal. The spacing check skipped same-net pairs | The jog is as wide as the pad when the gap is under the space. The generator now also reports same-net gaps that no other shape fills |
| 4 | 0 | | |

LVS: the first schematic export stopped at `OSSHNL-109` (the `puf_pulldown` schematic had been
saved without Check and Save). After Check and Save, CORRECT.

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

1. DOMEM, DAMEM and Weight SRAM macros: done (DRC 0, LVS CORRECT). PEX next.
2. `cim_core` APR (`reports/full_chip/README.md`, section 3). The LEF of each macro is written
   (`scripts/full_chip/cim_core_gen.py`, from the same generator data as the `.il`). Next on UG:
   placement and routing in Innovus, import into Virtuoso, Calibre DRC / LVS of `cim_core`.
3. Confirm with Alex: the drivers on the right, and whether a dummy `fbc8t` ring goes in (his
   suggestion, not decided). His library has a new `ws_macro` (12/10): agree which Weight SRAM macro
   goes into `cim_core`. If `weight_sram_array` changes again, run `wsAlexCheck()` and update
   `ARR_Y0` / the edge positions in the generator, then `wsNear()`, DRC and LVS again.
4. Confirm with Ana and Irene: tapping `bl` / `blb` at the top of the M4 spines. Nothing crosses
   `dagm_macro` any more (the router goes around the macro).
5. M8 rules: the DAMEM macro passes DRC with M8 lines 0.40 µm wide, VIA7 enclosed 0.10 µm by M7
   and M8, and two VIA6 cuts per stack. The Weight SRAM macro uses no M8. In `cim_core` the router
   uses M1–M8 (`max_route_layer 8`, as in `digital_top`). Well spacing: the 1 µm between our cells
   and `dagm_macro` passes DRC.
6. `da_pre` / `da_eval` (in `digital_top`'s pin list) have no periphery in the DAMEM macro; they
   stay unconnected in `cim_core` (`reports/periph_ctrl/README.md`, open item 4).
7. PEX of each macro, then `tb_mem_ams` with the extracted `mem_arrays`
   (`reports/periph_ctrl/README.md`, section 4, step 7).

## 7. Files

| File | What | In git |
|---|---|---|
| `README.md`, `fig/*.png` | This page and the plans | yes |
| `mem_layout_probe.txt`, `dagm_corridor_probe.txt`, `dagm_band_probe.txt` | Raw probe output (coordinates of every shape around the pins, device names) | no, stays local |
| `domem_macro_map.txt`, `domem_macro_check.txt`, `damem_macro_map.txt`, `damem_macro_near.txt`, `damem_macro_check.txt`, `weight_sram_macro_map.txt`, `weight_sram_macro_near.txt`, `weight_sram_macro_check.txt` | `dmMap()` / `dmCheck()` / `daMap()` / `daNear()` / `daCheck()` / `wsMap()` / `wsNear()` / `wsCheck()` output | no, stays local |
| `weight_sram_macro_symmetry.txt` | BL vs BLB per column, written by `weight_sram_macro_gen.py` | no, stays local (summary in section 4) |
| `weight_sram_alex_layout.txt`, `weight_sram_macro_edge.txt`, `weight_sram_fbc8t_dump.txt`, `weight_sram_macro_gds.txt` | `wsAlexCheck()` / `wsEdge()` / `wsCellDump()` output and `gds_probe.py` on the streamed GDS (the M3.S.1 search) | no, stays local |
| `domem_macro_drc_summary.txt`, `domem_macro_lvs_summary.txt`, `damem_macro_drc_summary.txt`, `damem_macro_lvs_summary.txt`, `weight_sram_macro_drc_summary.txt`, `weight_sram_macro_lvs_summary.txt` | Shortened Calibre results | no, stays local (totals above) |
| `../../scripts/mem_arrays/*.py`, `*.il` | Generators, probes, `drc_summary.py`, `lvs_summary.py` | yes |
