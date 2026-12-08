# DOMEM 16 × 16 array layout

7 December 2026. The 16 × 16 bit-cell array of DOMEM (block 12) is laid out and passes Calibre DRC and LVS. The periphery (wordline buffers, write drivers, precharge, sense amps) is not placed next to the array yet; of these cells, only the sense amp had no layout on that day (it has one since 12/08).

## What it is

The array is the cell `AL_1388_final_project/domem_array16` (layout and schematic). It uses the 16-bit row `IL_1388_final_project/domem8t_row16` as it is: 16 rows stacked at a 4.475 µm pitch, all R0, with no gap between rows. The row is only referenced and not changed. All bitline routing, the supply straps and the pins are added at the array level.

| Item | Value |
|---|---|
| Size | 106.4 × 71.6 µm = 7,622 µm² |
| Bit cell | `domem8t_cell` (dual-port 8T), 6.58 × 4.475 µm |
| Rows, columns | 16 rows at 4.475 µm, 16 columns at 6.58 µm |
| Metal | rows use M1–M4; the array adds the bitline stacks (M1–M5) and M5 lines |

## Bitline routing

Each bit cell has four bitline pins on M1: BL_A and BL_B on its left contact column, BLB_A and BLB_B on its right one. The cell has its own M3 over both columns, and the row has four M4 lines (WL_B, VSS, WL_A, VDD) across every cell. So a via cannot go straight up from a pin.

Each bitline first moves on M2 to a free spot in the cell. Then it goes up to a vertical M5 line that runs through all 16 rows. All stacks sit at y = 1.885 µm in the row, between the VSS and WL_A lines on M4.

| Bitline | Route in each cell (row coordinates, cell origin at x = 0) | M5 line |
|---|---|---|
| BL_B | via1 at the pin, M2 up to y 1.52 and right, via2, M3 up to y 1.885 | x = −2.5 |
| BL_A | short M1 extension below the pin, via1 at y 1.885, M2 right, M3 pad | x = −2.0 |
| BLB_B | M1 extension, via1 at y 0.94, M2 left, via2, M3 up to y 1.885 | x = −1.0 |
| BLB_A | M1 extension, via1 at y 1.885, M2 right, M3 pad | x = +1.3 |

M2 and M3 wires are as wide as the via pads, so the metal outlines have no small steps. Every stack has an M4 pad (0.38 × 0.18 µm) for the minimum area. The plan was checked in a geometry model (three neighbouring cells, every obstacle in the row and the cell) before the first run.

## Pins and supplies

| Pins | Layer, place |
|---|---|
| `BL_A<15:0>`, `BLB_A<15:0>`, `BL_B<15:0>`, `BLB_B<15:0>` | M5, top edge |
| `WL_A<15:0>`, `WL_B<15:0>` | M4, left end of each row |
| `VDD`, `VSS` | M5 straps: VSS at the left end, VDD at the right end, one via to each row's line |

98 pins in total.

## Verification

The LVS source is the schematic `AL_1388_final_project/domem_array16`: 256 `domem8t_cell` symbols with a net label on every pin, made by a script.

| Check | Result |
|---|---|
| Calibre DRC | 0 results |
| Calibre LVS | CORRECT: ports 98 / 98, nets 610 / 610, instances 1,280 / 1,280 |

| DRC | LVS |
|---|---|
| ![DOMEM array DRC](domem8t_array16_drc.png) | ![DOMEM array LVS](domem8t_array16_lvs.png) |

The first DRC run had three kinds of errors, and all were in the added metal: the M1 extension at BL_A made a wide M1 shape that needs two vias, and the M3 and M4 at the stacks were below the minimum area. The generator was fixed (narrower M1 extension, M3 and M4 pads), and the second run was clean. Rows meet with no gap, and DRC found nothing where they meet.

## How it was made

The layout and the LVS schematic come from a SKILL generator (kept locally). Read-only probes of the row and the bit cell gave the exact pins, wires and vias. The cell and the row were not changed.

## Still to do

| Item | Notes |
|---|---|
| Periphery layout | 32 wordline buffers (`wl_buffer`), 16 port-A write drivers, 16 port-B precharges and 16 sense amps, WE / SAE buffers, PRE driver; reuse the B08 cells in `final_project_lib`; all have a layout view (the sense amp since 12/08), and none is placed next to the array yet |
| PEX of the array | then rerun the DOMEM tests with the extracted netlist |
| Full macro size | about 114 × 87–92 µm with the periphery (rough estimate) |
