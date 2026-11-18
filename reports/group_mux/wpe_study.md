# Group MUX study: N-well edge effect (WPE) in the bit cell

Date: 11/10. Result: moving one N-well edge, with no area cost, cuts the rise-delay loss after PEX from 17.0% to 13.3% (array conditions). Adopted in the layout script.

## Question

After the bit-cell layout and PEX, the rise delay was 24.8% slower than the schematic, but the fall delay only 11.2% slower. Wire capacitance explains only about 4 ps, so about 9 ps of the rise was left unexplained.

The cell is an 8T inverting tristate mux: 4 PMOS (W = 0.4 µm), 4 NMOS (W = 0.2 µm), L = 60 nm, and the cell is 2.54 × 2.62 µm.

![grp_mux_bit layout (first DRC-clean version)](gm_bit_layout.png)

## Background

When the N-well is implanted, some ions scatter off the edge of the resist and land near the well edge. Transistors close to the edge get a larger |Vth| and are slower. This is the well proximity effect (WPE). It can reach about 100 mV, works over about 1 µm, and is strongest within a few tenths of a µm from the edge (Hook et al., IEEE TED 2003). BSIM4 models it with three layout numbers per transistor (sca, scb, scc). PEX writes them into the netlist; a larger sca means closer to the well edge.

Our PMOS were only 0.22 µm from the N-well bottom edge.

## Hypotheses

- **H1.** The extra rise delay comes from WPE on the PMOS. In the first PEX, PMOS sca was 11.1–13.2 and NMOS sca only 4.3–6.4.
- **H2.** A single cell over-states WPE. In the array, the neighbours' N-wells join this cell's N-well above and to the right, so only the bottom edge stays close to the PMOS.
- **H3.** Moving the bottom edge away helps the PMOS more than it hurts the NMOS.

## Method

Calibre PEX of `grp_mux_bit_chk` (the bit + tap), transistor level, R + C + coupling C, then `tb_grp_mux_bit` through a config view. TT, 25 °C, 1.0 V, 5 fF load. One change per run:

| Run | Change | N-well bottom edge to PMOS / NMOS | Script parameter |
|---|---|---|---|
| 0 | single cell | 0.22 / 0.98 µm | default |
| A | neighbours' N-well added around the check cell; bit cell not changed | 0.22 / 0.98 µm | `gmChkArray = t` |
| B | A + bottom edge moved to the middle between the two rows | 0.60 / 0.60 µm | `gmNwDn = 0.6` |

The cell size does not change in B, and DRC is 0.

## Results

Delay (ps), with the change from the schematic:

| | Schematic | Run 0 | A | B | B − A |
|---|---|---|---|---|---|
| D → Y fall | 47.23 | 52.52 (+11.2%) | 52.13 (+10.4%) | 52.43 (+11.0%) | +0.30 |
| D → Y rise | 52.59 | 65.65 (+24.8%) | 61.55 (+17.0%) | 59.58 (+13.3%) | −1.97 |
| S → Y fall | 42.55 | 47.99 (+12.8%) | 47.92 (+12.6%) | 48.17 (+13.2%) | +0.25 |
| S → Y rise | 46.90 | 60.02 (+28.0%) | 56.14 (+19.7%) | 54.30 (+15.8%) | −1.84 |

sca in the netlist (range of the 4 devices, mean):

| | Run 0 | A | B |
|---|---|---|---|
| PMOS | 11.1–13.2 (11.8) | 7.95–8.31 (8.1) | 2.16–2.52 (2.3) |
| NMOS | 4.3–6.4 (5.1) | 3.82–4.18 (4.0) | 5.04–5.40 (5.2) |

Hold and power are the same in all three runs (hold low 16.4 mV, hold high 980.7 mV, power 1.79 µW).

| Schematic | Run 0 | A | B |
|---|---|---|---|
| ![schematic](wpe_sim_schematic.png) | ![run 0](wpe_pex_run0.png) | ![A](wpe_pex_runA.png) | ![B](wpe_pex_runB.png) |

The delay follows sca: PMOS sca 12 → 8 → 2.3, rise loss 24.8% → 17.0% → 13.3%; NMOS sca 5.1 → 4.0 → 5.2, fall loss 11.2% → 10.4% → 11.0%.

## Discussion

- **H2 holds.** With the neighbours' N-well, only the rise got faster (−4.1 ps), and the fall did not move. A single cell is too pessimistic.
- **H3 holds.** Moving the edge from 0.22 to 0.6 µm from the PMOS saved 2.0 ps on the rise and cost only 0.3 ps on the fall. WPE grows fast near the edge: the PMOS was in the strong region, while the NMOS moved from 0.98 to 0.6 µm, which is still in the weak region.
- **What is left is mostly wire capacitance.** About 4 ps of each loss is the extra 0.6 fF on Y (5 → 5.6 fF), so after B the rise loss is about 4 ps from capacitance plus about 3 ps from the devices. To go faster, reduce capacitance (spread the three S/SB M3 lines, shorten Y), not the N-well.
- **Limits.** Only TT 25 °C was run. A and B are one bit plus added N-well, not the real array; the final numbers come from the block PEX. The 4 ps capacitance part is an estimate.
- **Usual practice.** Standard cells put the N-well boundary about halfway between PMOS and NMOS, which is option B. Extraction should be done with the neighbours present.

## Decision

Use B. The layout script now defaults to `gmNwDn = 0.6`, and the check cell has array-like N-well (`gmChkArray = t`).
