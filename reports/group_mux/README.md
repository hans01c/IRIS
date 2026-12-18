# Group MUX

[← IRIS overview](../../README.md) · [All reports](../README.md)

Owners: Irene Li, Ana Liu.

The Group MUX sits between DAMEM and the CCU. DAMEM gives 256 outputs, `dout[16k + 8g + p]` = A AND W, for two activation groups (g = 0, 1). The Group MUX picks one group with `grp_sel` and inverts it, so the CCU gets 16 NAND bytes:

```
ccu_in[8k+p] = NOT( grp_sel ? dout[16k+8+p] : dout[16k+p] ),   k = 0..15, p = 0..7
```

Why invert: the 9T cell gives AND. With an inverting mux the CCU receives NAND bytes, so the CCU does not change (it removes the 4080 offset at the end). An inverting mux is also the smallest mux that can drive its output (one gate stage).

Status (11/25):

- Schematic done and checked at 5 corners.
- The 8T mux is kept after a 6T comparison with the real DAMEM row (11/15).
- Bit-cell layout done (11/10): DRC 0, LVS CORRECT, PEX re-simulated.
- Full block layout done (11/24): `group_mux` DRC 0, LVS CORRECT.
- `dagm_macro` (DAMEM + Group MUX) layout done and connected, checked with the final `group_mux`: DRC 0, LVS CORRECT.
- Block PEX at 5 corners: 0 errors at every corner. A power-grid fix cut the VDD drop at the S/SB driver from about 0.23 V to 0.05 V (TT).
- The S/SB rising edges stay above our 100 ps target (up to 208 ps at SS). We keep the driver as it is; the reasons are in the PEX section.
- 08's custom cell `b08_arrays` already uses this `group_mux`.

## Circuit

| Cell (Virtuoso, `AL_1388_final_project`) | What it is |
|---|---|
| `grp_mux_bit` | 1 bit: 8T tristate inverting mux (lecture 1, slide 35). nch 200 nm, pch 400 nm, L = 60 nm |
| `grp_sel_drv` | Makes S and SB from `grp_sel` with standard cells: S = 4 inverters (INVD1, INVD3, INVD8, INVD24), SB = 3 inverters (INVD1, INVD4, INVD24) |
| `group_mux` | 128 × `grp_mux_bit` (iterated `I1<0:127>`) + `grp_sel_drv`. Ports: `dout<0:255>` and `grp_sel` in, `ccu_in<0:127>` out, VDD, VSS |

Virtuoso schematics:

| `grp_mux_bit` | `grp_sel_drv` |
|---|---|
| ![grp_mux_bit schematic](gm_bit_sch.png) | ![grp_sel_drv schematic](gm_seldrv_sch.png) |

![group_mux schematic](gm_top_sch.png)

The same 1-bit circuit, redrawn:

![8T mux bit](gm_bit_8t.png)

The data transistors (P1, N1, P3, N3) sit at the rails and the select transistors (P2, N2, P4, N4) sit next to Y. So the unselected input is cut off from Y, and DOUT only drives transistor gates.

The S chain (4 stages) and the SB chain (3 stages) have almost the same delay by logical effort, so S and SB switch together: skew is under 1.5 ps at every corner.

Sizing: a 1-bit sweep (nch 150 to 800 nm, pch = 2 × nch) showed that delay goes as a + b/W, so big devices give little. 200/400 nm was chosen: worst delay 52.6 ps at TT (about 1% of the 5 ns clock), half the gate load on each DOUT compared with 400/800 nm, and 20% less power.

## Verification: tb_group_mux

A Verilog-A block (`tb/group_mux/grp_mux_tbgen.va`) drives all 256 inputs and checks all 128 outputs. Each input gets its own pattern (its index in binary, plus all-0 and all-1 phases), so a swapped wire or a wrong polarity shows up as an error. 37 phases × 128 bits = 4736 checks. Each output has 5 fF.

The corners use the same PVT as the standard-cell libraries.

| | FF 1.1 V 0 °C | TT 1.0 V 25 °C | SS 0.9 V 125 °C | SF 1.0 V 25 °C | FS 1.0 V 25 °C |
|---|---|---|---|---|---|
| Errors | 0 | 0 | 0 | 0 | 0 |
| grp_sel → S / SB (ps) | 34.4 / 33.9 | 46.6 / 46.1 | 69.7 / 68.8 | 47.0 / 47.4 | 46.8 / 45.3 |
| S/SB skew (ps) | 0.53 | 0.48 | 0.92 | 0.40 | 1.46 |
| Data delay rise / fall (ps) | 37.9 / 31.8 | 52.6 / 47.1 | 82.0 / 79.5 | 46.6 / 56.1 | 59.6 / 40.2 |
| Power (µW) | 275.9 | 224.0 | 185.7 | 224.4 | 224.2 |

SF and FS were run with 33 phases (4224 checks). The worst data delay is 82 ps (SS), 1.6% of the 5 ns clock. The glitch on a steady output is under 3% of VDD at every corner (1-bit test).

TT run in Virtuoso: `grp_sel` rises at 16 ns, falls at 32 ns and rises again at 35 ns; S follows it and SB is the opposite. `ccu_in<0>` and `ccu_in<8>` show the patterns of the inputs they select (the last four phases are all-0 and all-1), and `err` stays at 0 for the whole run.

![tb_group_mux TT waveform](gm_tb_wave.png)

![tb_group_mux TT results](gm_tb_outputs.png)

## Why 8T and not 6T (11/15)

We also tried a 6T mux (two transmission gates and an inverter, lecture 11, slide 26). It has 25% less gate width and is faster with ideal inputs. Then we tested both with the real DAMEM row (`damem_row16`) driving 8 mux bits (one CCU byte), with separate supplies for the weight-line driver, the cells and the muxes, and 192 self-checks per run (`tb/group_mux/gm_byte_tbgen.va`).

![Test B testbench](testb_tb.png)

In the 6T, DOUT is wired through a TG to node X. At a group switch X still holds the old group's value, so charge flows from DOUT into X and DOUT drops until the weak cell refills it. In the 8T, DOUT only reaches gates, so nothing is taken from it.

| 8T: DOUT only reaches gates | 6T: DOUT is wired to X |
|---|---|
| ![8T](dout_8t.png) | ![6T](dout_6t.png) |

![DOUT disturbance at 5 corners](testb_dout.png)

| Corner | Worst W → Y, 8T / 6T (ps) | Total energy, 8T / 6T (fJ) | DOUT disturbance, 8T / 6T (% of VDD) |
|---|---|---|---|
| TT | 94.8 / 97.1 | 119.6 / 121.7 | 0.77 / 36.9 |
| SS | 155.6 / 169.3 | 99.6 / 101.4 | 0.66 / 36.6 |
| FF | 67.3 / 62.8 | 153.3 / 157.5 | 0.94 / 37.7 |
| SF | 103.0 / 103.8 | 120.5 / 122.8 | 0.63 / 34.2 |
| FS | 101.3 / 90.0 | 120.7 / 122.9 | 0.93 / 40.4 |

![Delay at 5 corners](testb_delay.png)

![Energy by supply](testb_energy.png)

Every run passed all 192 checks. The 6T fails our 10% DOUT limit at every corner (and still 32% at its smallest size), is 8.8% slower at SS, and uses 1.8–2.7% more total energy, because its mux saving moves to the weight-line driver. Both are far inside the 1.5 ns CCU input budget. Decision: keep the 8T.

## Layout: bit cell (11/10)

The layout is made by a SKILL script (change a parameter and run it again).

| Cell | Size | Check |
|---|---|---|
| `grp_mux_bit` | 2.540 × 2.620 µm | DRC 0, LVS CORRECT (against the schematic) |
| `gm_tap` (well and substrate tap, same height and rails) | 0.740 × 2.620 µm | DRC 0 |
| `grp_mux_bit_chk` (`gm_tap` + `grp_mux_bit`, for DRC/LVS/PEX) | 3.28 × 2.620 µm | DRC 0, LVS CORRECT |

![grp_mux_bit layout](gm_bit_layout.png)

The picture is the first DRC-clean version. The final version only moves the N-well bottom edge (see below); the transistors and wires are the same.

**PEX.** Calibre PEX (transistor level, R + C + coupling C), then `tb_grp_mux_bit` re-run through a config view (TT, 25 °C, 1.0 V, 5 fF load):

| Delay (ps) | Schematic | PEX, final layout with the array's N-well | Change |
|---|---|---|---|
| D → Y fall | 47.23 | 52.43 | +11.0% |
| D → Y rise | 52.59 | 59.58 | +13.3% |
| S → Y fall | 42.55 | 48.17 | +13.2% |
| S → Y rise | 46.90 | 54.30 | +15.8% |

![PEX results, final layout with the array's N-well](gm_bit_pex_tt.png)

Hold glitch is smaller after PEX (low side 26.5 → 16.4 mV), and power is 1.65 → 1.79 µW (the extra 0.6 fF on Y).

**N-well edge (well proximity effect).** In the first PEX the rise was 24.8% slower but the fall only 11.2%. The extra rise delay came from the PMOS being 0.22 µm from the N-well edge (WPE raises |Vth| near the edge). Two steps fixed most of it with no area cost:

1. Extract with the N-well of the neighbours, as in the array: rise loss 24.8% → 17.0%.
2. Move the N-well bottom edge to the middle between the PMOS and NMOS rows: rise loss 17.0% → 13.3%, fall only +0.3 ps.

What is left is mostly wire capacitance. The full study is on the `ana` branch (`reports/group_mux/wpe_study.md`).

**S/SB load.** S and SB have 1.1–1.4 fF of wire per bit (mostly S–SB coupling), so about 145–185 fF more on S and SB over 128 bits than the first estimate. `grp_sel` switches in PREP, not in the compute path, so this only slows S/SB edges. The block PEX below shows the real load is larger.

## Layout: full block and macro with DAMEM (11/23–24)

All cells are drawn by SKILL scripts. Small cells first, each with its own DRC and LVS, then the bigger ones, so an LVS error always has a small search area.

| Cell (`AL_1388_final_project`) | What | Size (µm) | DRC | LVS |
|---|---|---|---|---|
| `gm_slice8` | 8 bits + 4 taps (4 rows × 2 bits), one per DAMEM row | 5.820 × 10.480 | 0 | CORRECT |
| `grp_sel_drv` | The S/SB driver, 7 standard cells | 6.400 × 5.400 | 0 | CORRECT |
| `group_mux` | 16 × `gm_slice8` + `grp_sel_drv` + M6 power stripes | 8.420 × 281.590 | 0 | CORRECT (387 ports, 906 nets) |
| `dagm_macro` | `damem_array16x16` + `group_mux` | 112.000 × 281.590 | 0 | CORRECT (195 ports, 965 nets, 768 MOS) |

`dagm_macro` was re-run with the final `group_mux` (11/24): DRC 0, LVS CORRECT, and the VDD/VSS pins are now on the M6 stripes at the top edge.

**Pins** (macro coordinates, origin at the bottom left):

| Pins | Layer | Where |
|---|---|---|
| `ccu_in<0:127>` | M3 | Right edge (x = 112.0), y 2.78–273.64, 8 per slice. Inside a slice the order from bottom to top is p = 0, 1, 3, 2, 4, 5, 7, 6 |
| `grp_sel` | M3 | Right edge, y 137.71 |
| `wl<15:0>`, `weight<15:0>` | M2, M1 | The DAMEM pins, one per row at the left end of the row (x ≈ 18–21) |
| `bl<15:0>`, `blb<15:0>` | M3, M4 | The DAMEM pins, one per column near the top (y ≈ 276) |
| VDD, VSS | M6 | Top of the two stripes (VDD x 107.18–108.98, VSS x 109.58–111.78) |

The outputs face `digital_top`, so they can connect with straight M3 wires if its left-edge pins follow the same order and positions.

**Placement.** `group_mux` sits on the right of DAMEM, with one `gm_slice8` beside each DAMEM row (17.6 µm pitch) and the same bottom (y = 0). The 5 µm gaps between the DAMEM rows cannot be used: they are full of bitline routing. The other option was below DAMEM. It needs about half the area, but DOUT would be up to 264 µm long, with a different length in every row. DAMEM is used as an instance only; nothing inside it changes.

- **DOUT:** a via stack on the DAMEM DOUT (M4 → M6, two cuts each), M6 up to the input height, M7 across to the `group_mux` pin, then a via stack down to M3 at the slice input. DAMEM uses M1–M5 only, so M6/M7 are free over it.
- **Power:** the slice height is chosen so that the M5 vdd/vss lines of each DAMEM row pass through the gaps between the slice input lines. The mux power is these lines extended. Two M6 stripes (VDD, VSS) run the full height over the slices with via groups in every row (see PEX below); the VDD/VSS pins are on the stripes.
- **Driver:** `grp_sel_drv` sits in the middle, between slices 7 and 8, in a gap that was empty anyway. S/SB go half the length up and half down, so the wire RC is about 1/4 of driving from one end.
- **Schematic:** the `dagm_macro` schematic is also drawn by a script. The DOUT bus is `<255:0>` on the DAMEM symbol and `<0:255>` on `group_mux`. A bus wire between two pins connects by position and would reverse all 256 bits, which cannot be seen on screen, so the script labels each pin by name.
- **Lesson:** the DAMEM DOUT M4 is a thin L-shaped path, not a solid pad, even though its bounding box looks like a 1.2 × 1.6 µm pad. The first macro runs put some vias in the empty corner of the box (DRC and LVS errors). The script now splits the path into its straight parts and puts each via fully inside one part.

| `dagm_macro` (DAMEM left, `group_mux` right) | `group_mux`, one slice: DOUT on M7 at the left, via stacks, bit cells under the M6 stripes |
|---|---|
| ![dagm_macro layout](gm_macro_layout.png) | ![group_mux layout, one slice](gm_array_layout.png) |

## Post-layout: block PEX (11/24)

Calibre PEX of `group_mux` (transistor level, R + C + coupling C), then `tb_group_mux` re-run through the config view at TT (1.0 V, 25 °C). Two setup points:

- Calibre is not case-sensitive by default and writes all names in upper case, so the calibre view pins (`DOUT<0>`) do not match the symbol (`dout<0>`). The foundry PEX deck is not changed; a small control file turns on case-sensitive names and includes the foundry deck.
- The PEX ground node is set to VSS. With the default, the substrate capacitance goes to a floating node in the calibre view.

**First PEX: IR drop.** The function was correct (0 / 4736), but S/SB were 2.4–4.5× slower than the schematic and the S/SB skew went from under 1 ps to 49 / 100 ps. To find the cause, the select gates of all 128 bits were measured in the PEX run, and the PEX netlist was parsed with a Python script (nets, capacitance per net, shortest-path resistance from the driver).

- The spread across the 128 bits was under 10 ps, so it was not the wire RC along the array.
- The VDD at the driver dropped about 0.23 V while S/SB switched. Power came in only at the top of the thin M4 trunks, and the driver sits 140 µm down. A usual IR-drop budget is 5–10% of VDD; this was 23–44%.
- A bigger driver would make it worse (more current through the same path). The fix is the power grid.

**Fix.** Two M6 stripes over the slices with via groups in every row. Two more DRC rounds were needed for the via rules under wide metal (vias must come in small close groups, and a cut with many close neighbours needs more space). Final: DRC 0, LVS CORRECT.

| TT, 1.0 V, 25 °C | Schematic | PEX, first layout | PEX, with M6 stripes |
|---|---|---|---|
| Errors | 0 / 4736 | 0 / 4736 | 0 / 4736 |
| Data delay rise / fall (ps) | 52.6 / 47.1 | 88.9 / 63.9 | 65.7 / 60.9 |
| Power (µW) | 224.0 | 275 | 277.5 |
| grp_sel↑ → S / SB (ps) | 46.6 / 46.1 | 181.0 / 131.7 | 112.4 / 100.9 |
| S/SB skew, grp_sel↑ (ps) | 0.48 | 49.3 | 11.5 |
| grp_sel↓ → S / SB (ps) | 48.9 / 48.9 | 117.4 / 217.8 | 93.4 / 136.7 |
| S/SB skew, grp_sel↓ (ps) | 0.01 | 100.4 | 43.3 |
| 10–90% edge at the bit gates, worst (ps) | 21 | about 255 | about 150 |
| VDD drop at the driver while S/SB switch (mV) | — | 226–247 | 45–49 |
| Resistance, VDD pin → driver (Ω) | — | 119–188 | 37–106 |

Power stays the same (the capacitance is the same; IR drop does not change the energy taken from the supply). The data rise delay comes back from 88.9 to 65.7 ps because the PMOS no longer sees a low VDD.

![tb_group_mux PEX TT waveform](gm_pex_wave.png)

![tb_group_mux PEX TT results](gm_pex_outputs.png)

**Why the S/SB edges are still slow.** We measured the last-stage drivers (INVD24) themselves. When the output rises, the driver input switches fast (25–42 ps at TT), but the driver output already has the same edge as the bit gates (126 ps on S, 150 ps on SB). So the wire resistance adds almost nothing, and the limit is how fast the last stage can charge its load. The input edge only shows how fast the transistor turns on; the output edge is set by load C divided by drive current.

The load is much larger than in the schematic. Parasitic C is 178 fF on S and 266 fF on SB, plus about 77 fF of gates on each. The largest part is the S–SB coupling (98 fF), and most of it is inside the bit cells: each row has three M3 select lines side by side (SB, S, SB). S and SB switch in opposite directions, so the voltage across this coupling changes twice as much, and it counts twice (Miller effect). This gives about 350 fF on S and 440 fF on SB, against about 77 fF in the schematic (4.6× and 5.7×). The schematic edges scaled by these numbers, plus the 8% VDD drop at the driver (TT), are close to the measured edges.

PEX at 5 corners (`tb_group_mux`, same PVT as the schematic corners):

| PEX | FF 1.1 V 0 °C | TT 1.0 V 25 °C | SS 0.9 V 125 °C | SF 1.0 V 25 °C | FS 1.0 V 25 °C |
|---|---|---|---|---|---|
| Errors | 0 | 0 | 0 | 0 | 0 |
| Data delay rise / fall (ps) | 47.3 / 41.2 | 65.7 / 60.9 | 101.2 / 101.6 | 57.7 / 71.4 | 74.3 / 51.0 |
| Power (µW) | 340.3 | 277.5 | 228.8 | 275.5 | 275.4 |
| grp_sel↑ → S / SB (ps) | 82.2 / 72.9 | 112.4 / 100.9 | 164.0 / 151.8 | 103.8 / 107.1 | 124.3 / 95.9 |
| S/SB skew, grp_sel↑ (ps) | 9.2 | 11.5 | 12.2 | 3.3 | 28.4 |
| grp_sel↓ → S / SB (ps) | 67.6 / 100.6 | 93.4 / 136.7 | 139.5 / 198.9 | 96.5 / 126.4 | 91.9 / 147.2 |
| S/SB skew, grp_sel↓ (ps) | 33.0 | 43.3 | 59.4 | 29.9 | 55.3 |
| Slowest S/SB edge at the bit gates (ps) | 119 | 150 | 208 | 142 | 158 |
| VDD drop at the bits while S/SB switch (mV) | 73 | 50 | 31 | 53 | 47 |

Across the 128 bits, every delay and edge is within about 11 ps at every corner. The slowest edge is always SB rising (PMOS, heaviest line).

**Decision: keep the driver as it is.** The S/SB rising edges miss our own 100 ps target, but:

- The function is correct at every corner. In the 8T bit, the D0 branch pulls up when S = 0 and pulls down when SB = 1, and the D1 branch pulls up when SB = 0 and pulls down when S = 1. No S/SB combination opens a path from VDD to VSS, so a skew between S and SB cannot cause a fight.
- The worst case (SB rising at SS) reaches 50% at about 210 ps and 90% at about 0.31 ns. `grp_sel` changes in PREP, and this is well inside the 5 ns cycle.
- S/SB switch only when the group changes, so the extra crowbar current on a slow edge costs very little energy.

Ways to improve it later: space out the S and SB M3 lines inside the bit cell (this removes most of the Miller load), or a stronger SB last stage (SB rising is the slowest edge and causes most of the skew).

One more note for the chip: when all 128 outputs switch the same way, the bottom bits see up to 162 mV VDD drop at FF (122 mV at TT), because in this test the power enters only at the top of the M6 stripes. At chip level the stripes should be tied to the power grid at both ends.

## Files

| File | What |
|---|---|
| `tb/group_mux/group_mux.v` | Behavioural model for RTL simulation |
| `tb/group_mux/grp_mux_tbgen.va` | Stimulus and checker for `tb_group_mux` |
| `tb/group_mux/gm_byte_tbgen.va` | Stimulus and checker for the 6T vs 8T test with the real DAMEM row |

## Next

- Core layout with the team: `digital_top` sits to the right of the memories, so its left-edge pins should follow the `ccu_in` / `grp_sel` positions above (we have the full pin list sorted by y).
- Decide with the team where the DAMEM drivers go (word line and weight drivers on the left, write drivers on top, from the pin positions), and bring those pins to the macro edge.
- Re-run the 8T corners with the final DAMEM cell before the final report.
