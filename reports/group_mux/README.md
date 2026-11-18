# Group MUX

The Group MUX sits between DAMEM and the CCU. DAMEM gives 256 outputs, `dout[16k + 8g + p]` = A AND W, for two activation groups (g = 0, 1). The Group MUX picks one group with `grp_sel` and inverts it, so the CCU gets 16 NAND bytes:

```
ccu_in[8k+p] = NOT( grp_sel ? dout[16k+8+p] : dout[16k+p] ),   k = 0..15, p = 0..7
```

Why invert: the 9T cell gives AND. With an inverting mux the CCU receives NAND bytes, so the CCU does not change (it removes the 4080 offset at the end). An inverting mux is also the smallest mux that can drive its output (one gate stage).

Status (11/18):

- Schematic done and checked at 5 corners.
- The 8T mux is kept after a 6T comparison with the real DAMEM row (11/15).
- Bit-cell layout done (11/10): DRC 0, LVS CORRECT, PEX re-simulated.
- 08's custom cell `final_project_lib/b08_arrays` already uses `AL_1388_final_project/group_mux`.
- Next: the full block layout.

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

A Verilog-A block (`custom/group_mux/grp_mux_tbgen.va`) drives all 256 inputs and checks all 128 outputs. Each input gets its own pattern (its index in binary, plus all-0 and all-1 phases), so a swapped wire or a wrong polarity shows up as an error. 37 phases × 128 bits = 4736 checks. Each output has 5 fF.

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

We also tried a 6T mux (two transmission gates and an inverter, lecture 11, slide 26). It has 25% less gate width and is faster with ideal inputs. Then we tested both with the real DAMEM row (`damem_row16`) driving 8 mux bits (one CCU byte), with separate supplies for the weight-line driver, the cells and the muxes, and 192 self-checks per run (`custom/group_mux/gm_byte_tbgen.va`).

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

What is left is mostly wire capacitance. The full study is on the `ana` branch (`reports/experiments/group_mux_wpe/`).

**S/SB load.** S and SB have 1.1–1.4 fF of wire per bit (mostly S–SB coupling), so about 145–185 fF more on S and SB over 128 bits than the first estimate. `grp_sel` switches in PREP, not in the compute path, so this only slows S/SB edges. It will be re-checked with the block PEX.

## Files

| File | What |
|---|---|
| `custom/group_mux/group_mux.v` | Behavioural model for RTL simulation |
| `custom/group_mux/grp_mux_tbgen.va` | Stimulus and checker for `tb_group_mux` |
| `custom/group_mux/gm_byte_tbgen.va` | Stimulus and checker for the 6T vs 8T test with the real DAMEM row |

## Next

- Full block layout (128 bits + `grp_sel_drv`) by about 12/04, then DRC, LVS and PEX re-runs.
- Re-run the 8T corners with the final DAMEM cell before the final report.
