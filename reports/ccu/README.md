# CCU (block 11)

[← IRIS overview](../../README.md) · [All reports](../README.md)

Owner: Ana Liu.

The CCU turns the 16 NAND bytes of each weight plane into one signed dot product. It is plain RTL and is synthesized with the other digital blocks (digital top).

![CCU block diagram](../../docs/architecture/11-ccu/11-ccu.png)

How it works:

- Each accepted plane brings 16 bytes from the Group MUX through 07: byte k = NOT(activation_k AND weight_k[q]).
- Adder tree: S = sum of the 16 bytes (0 to 4080, 12 bit).
- MSB first over the planes q7 to q0: q7 gives A <= S, and q6 to q0 give A <= 2A − S.
- Output: `ccu_acc` = A − 4080 = sum of activation_k × weight_k (U8 × S8, 16 terms).

Reference: Y. Ju, Y. Wei, J. Gu, JSSC 2025 (general-purpose CIM processor), Sec. III-B and Fig. 8. Our CCU is the DNN-mode part with 16 inputs instead of 32, one CCU instead of four, and standard cells instead of the paper's custom 16T full adder (see the [16T full adder study](#16t-full-adder-study) below).

## Ports

| Port | Dir | Width | Meaning |
|---|---|---|---|
| `CLK`, `RST_N`, `TEST_SCAN` | in | 1 | Clock, synchronous active-low reset, test mode (no update) |
| `ci_prod_data` | in | 128 | 16 NAND bytes, byte k = `ci_prod_data[8k+7:8k]` |
| `ci_prod_valid` | in | 1 | Data valid, held by 07 until accepted |
| `mac_en` | in | 1 | Controller allows an update |
| `acc_clear` | in | 1 | Clear A |
| `ccu_first` | in | 1 | Plane q7 |
| `ccu_sub` | in | 1 | Planes q6 to q0 |
| `ccu_acc` | out | 32 | Result A − 4080 (signed) |
| `ccu_prod_ready` | out | 1 | CCU can accept this cycle |
| `mac_fire` | out | 1 | Accepted: A updates on this clock edge |

## Verification

`tb/ccu/testbench.v` reads vectors from `tb/ccu/ccu_golden.py` and checks every dot product, including the extremes (−522,240 and 518,160).

| Run | Result |
|---|---|
| RTL | PASS: 10025 dot products, 80231 accepted planes |
| Post-synthesis netlist | PASS: 10025 dot products |
| Whole digital chip with this netlist | PASS: 755 frames, 853 checks |

Synthesis (11/13, Design Compiler, WC library, 5 ns): 3,122.64 µm², setup slack 0.00 ns (met), hold +0.01 ns. The netlist is flattened like the other digital blocks, and the same netlist is in Virtuoso (Verilog-In) for the top schematic.

## How to run (course flow)

```
source setup.csh; cd sim; python3 ccu_golden.py
make compile_rtl; make sim_rtl
cd ../synth; make synth
cd ../sim; make compile_post_synth; make sim_post_synth
```

## Files

| File | What |
|---|---|
| `rtl/ccu.v` | RTL |
| `tb/ccu/testbench.v`, `tb/ccu/ccu_golden.py` | Testbench and golden vectors |
| `tb/ccu/sim_rtl.f`, `tb/ccu/sim_post_synth.f` | File lists for the course flow |
| `constraints/ccu.sdc` | Timing constraints |
| `scripts/ccu/rtl.f`, `scripts/ccu/synth.tcl` | Synthesis |

## 16T full adder study

Does the paper's 16T full adder really save power? Spectre study on 15–16 November 2026; cell layout and a transistor-level run of the whole CCU on 7 December 2026. Study only: the CCU in the chip stays synthesized with standard cells (digital top).

### 1. Short answer

The base paper (Fig. 9) says a custom 16-transistor (16T) full adder saves 28% power in the CCU, compared with a conventional 28T adder. We built the 16T cell in 65 nm and tested it against FA1D0, the standard-cell full adder that our synthesized CCU uses.

| Result | Value |
|---|---|
| Energy | 38% less (single cell, DUT + drivers) to 60% less (whole lane); 56% less for an 8-bit ripple chain at TT |
| Delay | worst case 28% to 51% slower at TT, up to 74% slower at SS 0.9 V; average delay about the same |
| Correctness | 0 errors in every check (single cell at TT, 8-bit chain in all 5 corners), full swing |
| Sizing | minimum size is both the fastest and the lowest-energy 16T size |
| Area (layout, DRC and LVS clean) | 7.83 µm² vs. 9.00 µm² for FA1D0: 13% smaller |
| Whole CCU, transistor level, TT | 51% less power with input drivers (61% less for the CCU cells); 0 errors at a 10 ns and a 5 ns clock |

So the energy claim holds, and the saving is even larger than the paper says: 51% for the whole CCU with input drivers. The cell is also 13% smaller. But the 16T is slower in the worst case, and the gap grows with chain length and at slow corners. The paper does not report delay.

### 2. Why we looked at the adder

The synthesized CCU (`ccu_synth.v`) has 249 full adder cells (FA1D0 ×239, FA1D1 ×10), 180 inverters, 32 flip-flops and 16 half adders, plus a few other gates. So the CCU is mostly full adders, and the full adder choice drives most of its area and power.

The paper gives no transistor sizes, loads, corners or delay, and does not say if the 28% is for one cell or the whole CCU. So we had to check it ourselves.

### 3. The 16T circuit

The 16T adder has three parts (6 + 6 + 4 = 16 transistors). All pins are inverted (active-low).

| Part | Function | Structure |
|---|---|---|
| Stage 1, 6T XOR | H = A_N ⊕ B_N | inverter (B_N → B_P), a TG that passes A_N when B_N = 0, and a pass inverter powered from B_N / B_P |
| Stage 2, 6T XOR | S_N = H ⊕ CIN_N | same structure: inverter (H → HB), TG, pass inverter powered from H / HB |
| Carry mux, 2 TG | COUT_N = H ? CIN_N : B_N | two transmission gates |

Why inverted pins work: a full adder is self-dual. If all three inputs are inverted, both outputs are inverted too. So the cell can take the Group MUX NAND byte directly, and 16T cells can chain with no extra inverters.

In the paper figure, the label S_N sits next to the top-right TG. By the logic, the two right TGs are the carry mux (output COUT_N), and S_N is the stage 2 output. We drew it this way, and the truth table in simulation confirmed it.

![fa16t schematic](fa16t_sch.png)

Transistor table (cell `fa16t`; all nch 150 nm, all pch 300 nm, minimum length, 1 finger; pch body to VDD, nch body to VSS):

| Instance | Type | D | G | S |
|---|---|---|---|---|
| MP1 | pch | B_P | B_N | VDD |
| MN1 | nch | B_P | B_N | VSS |
| MN2 | nch | A_N | B_P | H |
| MP2 | pch | A_N | B_N | H |
| MP3 | pch | H | A_N | B_N |
| MN3 | nch | H | A_N | B_P |
| MP4 | pch | HB | H | VDD |
| MN4 | nch | HB | H | VSS |
| MN5 | nch | CIN_N | HB | S_N |
| MP5 | pch | CIN_N | H | S_N |
| MP6 | pch | S_N | CIN_N | H |
| MN6 | nch | S_N | CIN_N | HB |
| MN7 | nch | CIN_N | H | COUT_N |
| MP7 | pch | CIN_N | HB | COUT_N |
| MN8 | nch | B_N | HB | COUT_N |
| MP8 | pch | B_N | H | COUT_N |

### 4. What we compared

| | 16T (paper) | FA1D0 (standard cell) |
|---|---|---|
| Transistors | 16, TG and pass logic | 28, static CMOS (same count as the textbook mirror adder) |
| Source | drawn by us from Fig. 9 | standard-cell library; 239 of the 249 full adders in our CCU |
| Sizes | ours: nch 150 nm, pch 300 nm | vendor sizing (internal sizes stay on the ECE machines) |
| Pins | A_N B_N CIN_N in, S_N COUT_N out | A B CI in, S CO out (same interface, because of self-duality) |

The paper's "conventional 28T" is basically FA1D0. It is the real alternative for the CCU, and its sizing is already tuned. A same-size hand-drawn 28T mirror adder was planned only as an optional extra.

### 5. Test method

**Fair lanes.** Each lane is: ideal source → inverter drivers (one per input) → device under test (DUT) → load. The driver, DUT and load each have their own supply (V_DRV, V_DUT, V_LD). Pass logic has no drive of its own, so part of its current comes from the drivers. DUT-only energy would favor the 16T, so we report DUT + drivers and the whole lane too.

![tb_fa_cell](tb_fa_cell_sch.png)

**Single-cell test (`tb_fa_cell`).** The load is one more cell of the same type (S to its A, CO to its CI). The input sequence has 57 states of 5 ns each, so every one of the 56 state-to-state changes happens exactly once (285 ns).

![tb_fa_chain](tb_fa_chain_sch.png)

**8-bit chain test (`tb_fa_chain`).** Two 8-bit ripple adders (16T and FA1D0). Inputs come from a Verilog-A source (`chain_tbgen`) with 64 vectors: 13 chosen vectors (full carry ripple, generate, kill) and 51 random vectors (seed 1388). Each output drives one inverter as a load, like a flip-flop input (320 ns).

**Checks.** Waveforms and supply currents are exported to CSV. Python scripts check the truth table or sum, output levels, glitches, energy per change or vector, and delay. Delay is measured two ways: from the DUT input pin, and from the ideal source edge (driver included). The chain wiring was also checked from the netlist (74 of 74 instances correct).

**Settings.** ADE L, Spectre transient, accuracy conservative, all public nets and currents saved. Standard-cell netlist without parasitics, the same level as our pre-layout 16T. Corners are the same as in the Group MUX study:

| Corner | Model | VDD | Temp |
|---|---|---|---|
| TT | tt | 1.0 V | 25 °C |
| SS | ss | 0.9 V | 125 °C |
| FF | ff | 1.1 V | 0 °C |
| SF | sf | 1.0 V | 25 °C |
| FS | fs | 1.0 V | 25 °C |

### 6. Results

#### 6.1 Single cell, TT

| | 16T | FA1D0 | 16T ÷ FA1D0 |
|---|---|---|---|
| Truth table | 0 wrong / 114 | 0 wrong / 114 | |
| Output high / low | 1.000 / 0.000 V | 1.000 / 0.000 V | |
| S delay worst / mean (from pin) | 78.3 / 41.9 ps | 55.1 / 41.2 ps | 1.42 / 1.02 |
| CO delay worst / mean (from pin) | 68.7 / 26.1 ps | 53.7 / 35.1 ps | 1.28 / 0.74 |
| S delay worst / mean (from source) | 97.4 / 58.2 ps | 67.6 / 53.9 ps | 1.44 / 1.08 |
| CO delay worst / mean (from source) | 82.7 / 43.0 ps | 65.4 / 48.2 ps | 1.27 / 0.89 |
| Glitches | 18 | 14 | |
| Energy per change: DUT | 0.56 fJ | 6.64 fJ | 0.08 |
| Drivers | 4.43 fJ | 1.37 fJ | 3.2 |
| Load | 0.52 fJ | 5.73 fJ | |
| DUT + drivers | 4.99 fJ | 8.00 fJ | 0.62 |
| Whole lane | 5.51 fJ | 13.74 fJ | 0.40 |

![tb_fa_cell waveform, TT](tb_fa_cell_wave.png)

- The 16T cell itself uses only 0.56 fJ, but its drivers use more than three times as much. Pass logic takes its current from the previous stage, so DUT-only energy (×0.08) is misleading. DUT + drivers (×0.62) and the whole lane (×0.40) are the fair numbers. Both lanes see the same signals, so the whole-lane total is the fairest.
- Average delay is about the same (CO is even faster). The worst case is 28–42% slower. The slow path is when only B_N changes: H charges from B_N through a pass device, then S_N charges from H.
- Measuring from the ideal source gives almost the same ratios (1.44 and 1.27), so the drivers do not hide the gap.
- Energy × worst S delay: DUT + drivers ×0.89, whole lane ×0.57 (from source: ×0.90 and ×0.58).

#### 6.2 Sizing sweep (only the 16T DUT is scaled; drivers and load fixed)

| wn / wp | S worst (pin) | CO worst (pin) | S worst (source) | DUT + drivers | Whole lane |
|---|---|---|---|---|---|
| 150 / 300 nm | 78.3 ps | 68.7 ps | 97.4 ps | 4.99 fJ | 5.51 fJ |
| 225 / 450 nm | 81.0 ps | 66.1 ps | 104.5 ps | 6.22 fJ | 6.74 fJ |
| 300 / 600 nm | 86.5 ps | 65.7 ps | 114.2 ps | 7.46 fJ | 7.99 fJ |
| 450 / 900 nm | 100.5 ps | 66.8 ps | 136.4 ps | 10.06 fJ | 10.62 fJ |
| 600 nm / 1.2 µm | 115.2 ps | 73.6 ps | 159.3 ps | 12.85 fJ | 13.44 fJ |
| FA1D0 | 55.1 ps | 53.7 ps | 67.6 ps | 8.00 fJ | 13.74 fJ |

- The result is the opposite of what we expected: a bigger 16T is slower, and energy grows in a straight line. All five sizes are functionally correct.
- Why: in the worst case (000 → 010, only B_N rises), H is charged through MP3 from B_N, and S_N is charged through MP6 from H. Both are pass devices, so the driver supplies all the charge and no stage has its own supply. A bigger 16T only adds capacitance on the same driver.
- So the same delay as FA1D0 cannot be reached by sizing the 16T. Minimum size is best. To speed it up, the stage before it must drive harder.

#### 6.3 8-bit ripple chain, TT

| | 16T × 8 | FA1D0 × 8 | 16T ÷ FA1D0 |
|---|---|---|---|
| Sum check | 0 wrong / 576 | 0 wrong / 576 | |
| Output high / low | 0.999 / 0.001 V | 1.000 / 0.000 V | |
| Worst delay (from source) | 381.0 ps | 255.4 ps | 1.49 |
| Full carry ripple C8, worst / mean | 369.8 / 356.6 ps | 244.8 / 240.8 ps | 1.51 |
| Mean of all output edges | 90.2 ps | 88.7 ps | 1.02 |
| Glitches | 84 | 144 | 0.58 |
| Energy per vector: chain | 3.56 fJ | 47.29 fJ | 0.08 |
| Drivers | 18.42 fJ | 6.82 fJ | 2.7 |
| Loads | 2.77 fJ | 1.75 fJ | |
| Chain + drivers | 21.98 fJ | 54.11 fJ | 0.41 |
| Total | 24.74 fJ | 55.85 fJ | 0.44 |

Worst delay per output (from source, ps):

| Output | S0 | S1 | S2 | S3 | S4 | S5 | S6 | S7 | C8 |
|---|---|---|---|---|---|---|---|---|---|
| 16T | 77 | 83 | 137 | 195 | 250 | 301 | 345 | 381 | 370 |
| FA1D0 | 66 | 93 | 111 | 138 | 167 | 196 | 226 | 255 | 245 |

- Chained, the 16T is still always correct and saves even more: 56% less total energy, and fewer glitches.
- The cost is a 51% slower full carry ripple. FA1D0 adds about 27–30 ps per stage (each stage drives again, so delay grows linearly). The 16T carry is pushed by the driver through a chain of TGs (Elmore delay), so its delay grows faster than linear, roughly with N².
- Average delay is almost the same; the difference is in the long carry paths.

#### 6.4 Corners (8-bit chain)

| Corner | Sum check 16T / FA1D0 | C8 worst 16T / FA1D0 (ratio) | Worst delay (ratio) | Total energy 16T / FA1D0 (ratio) | Chain + drivers ratio | 16T lowest high / highest low | Glitches 16T / FA1D0 |
|---|---|---|---|---|---|---|---|
| TT 1.0 V 25 °C | 0 / 0 wrong | 369.8 / 244.8 ps (1.51) | 381.0 / 255.4 ps (1.49) | 24.74 / 55.85 fJ (0.44) | 0.41 | 0.999 / 0.001 V | 84 / 144 |
| SS 0.9 V 125 °C | 0 / 0 | 700.0 / 410.6 ps (1.71) | 741.0 / 426.6 ps (1.74) | 20.44 / 48.78 fJ (0.42) | 0.39 | 0.896 / 0.003 V | 70 / 144 |
| FF 1.1 V 0 °C | 0 / 0 | 227.3 / 164.1 ps (1.39) | 244.1 / 170.4 ps (1.43) | 44.91 / 86.11 fJ (0.52) | 0.46 | 1.093 / 0.005 V | 80 / 158 |
| SF 1.0 V 25 °C | 0 / 0 | 389.9 / 252.6 ps (1.54) | 400.4 / 261.8 ps (1.53) | 25.92 / 58.62 fJ (0.44) | 0.41 | 0.997 / 0.003 V | 68 / 152 |
| FS 1.0 V 25 °C | 0 / 0 | 364.2 / 237.5 ps (1.53) | 364.2 / 250.3 ps (1.46) | 25.98 / 56.90 fJ (0.46) | 0.42 | 0.998 / 0.001 V | 74 / 150 |

- All corners are correct. The 16T output is at most 4 mV below VDD (SS), so there is no level-loss problem.
- The energy saving holds in every corner: 48% (FF) to 58% (SS) less total energy. At FF both cells use much more energy than at TT (16T ×1.82, FA1D0 ×1.54, more than the 1.1² = 1.21 from VDD alone). We think the extra is short-circuit current and leakage, but we did not measure it separately.
- The delay cost is largest at SS 0.9 V (carry ×1.71) and smallest at FF (×1.39). TG logic suffers most at low voltage and slow corners.

#### 6.5 Cell layout (7 December)

The 16T cell is drawn by a SKILL script (kept locally). It has three groups from left to right: the stage 1 XOR, the two inverters, and the stage 2 XOR with the carry mux. The PMOS row is on top and the NMOS row below, with P and N gates in the same columns: 8 gates and 11 source/drain columns at a 0.26 µm gate pitch. Signals run on M2 in the channel between the rows and on M3 above the source/drain columns. Like the Group MUX bit, the check cell `fa16t_chk` adds a well and substrate tap cell (`fa16_tap`) on the left.

![fa16t_chk layout: tap cell (left) and fa16t](fa16t_layout.png)

| | 16T (`fa16t`) | FA1D0 |
|---|---|---|
| Transistors | 16 | 28 |
| Cell size | 3.170 × 2.470 µm | standard cell |
| Cell area | 7.830 µm² | 9.000 µm² |
| Area ratio | 0.87 (−13%) | 1 |

| Cell | Size |
|---|---|
| `fa16_tap` (N-well tap and substrate tap) | 0.740 × 2.470 µm |
| `fa16t_chk` (tap + fa16t) | 3.910 × 2.470 µm |

| Check | Result |
|---|---|
| Calibre DRC, `fa16t_chk` | 0 results |
| Calibre LVS, `fa16t_chk` vs. `fa16t` schematic | CORRECT: ports 7 / 7, nets 10 / 10, instances 12 / 12 |

| DRC | LVS |
|---|---|
| ![fa16t_chk DRC](fa16t_drc.png) | ![fa16t_chk LVS](fa16t_lvs.png) |

- The tap is not in the cell area. One tap serves a row of cells, as in a standard-cell row.
- The cell is 2.470 µm high, which is not the standard-cell row height. So it cannot go into the APR rows as it is. A CCU with 16T adders needs a hand-placed adder array, or the cell redrawn to the row height.
- The height is set by the five routing levels in the channel, so the cell can still shrink.
- The first DRC / LVS run failed for two reasons: the tap had no contact (the well and the substrate were floating), and the vias on the source/drain columns were too wide for the 0.26 µm column pitch. Both were fixed in the script, and the second run was clean.

#### 6.6 Whole CCU with 16T adders (transistor level, TT, 7 December)

The tests above use our own drivers. To see the effect in the real block, we simulated the whole CCU at transistor level in Spectre. We used the post-APR CCU netlist twice: once with its standard-cell full adders, and once with every full adder (FA1D0 and FA1D1) replaced by `fa16t`. All other cells stay the same standard cells. The stimulus is the CCU testbench itself: a gate-level simulation of the post-APR netlist, recorded at the CCU ports.

| Item | Value |
|---|---|
| Simulator, corner | Spectre APS 23.10, TT, 1.0 V, 25 °C |
| Netlist | post-APR CCU (`ccu_eco_apr.v`): 672 cells, 248 full adders (FA1D0 ×222, FA1D1 ×26) |
| Transistors in the CCU | 9,834 (standard) → 6,702 (16T): −32% |
| Cell netlists | 16T and FA1D0 from the chain test bench; other cells from the standard-cell SPICE netlist (no parasitics) |
| Stimulus | CCU testbench, 0–2000 ns; inputs through BUFFD1 (BUFFD4 for CLK); outputs loaded by INVD1 |
| Energy window | 450–2000 ns: 155 cycles, from 5 cycles after reset |
| Output check | all 34 output bits before every clock edge in the window: 5,270 checks |

| Run | Clock | Outputs wrong | Full adders | Other CCU cells | Input drivers | Total | Energy per cycle |
|---|---|---|---|---|---|---|---|
| Standard (FA1D0, FA1D1) | 10 ns | 0 / 5,270 | 137.3 µW | 28.2 µW | 13.5 µW | 179.1 µW | 1.791 pJ |
| 16T | 10 ns | 0 / 5,270 | 14.3 µW | 50.0 µW | 24.1 µW | 88.4 µW | 0.884 pJ |
| 16T, 2× clock | 5 ns | 0 / 5,270 | 26.7 µW | 93.0 µW | 45.4 µW | 165.1 µW | 0.826 pJ |

| 16T vs. standard, 10 ns clock | Change |
|---|---|
| Full adders only | −89.6% |
| CCU cells (full adders + other cells) | −61.1% |
| CCU cells + input drivers | −50.6% |

- The full adders alone drop by 90%, but for pass logic this number is misleading: the 16T takes its charge from the cells that drive it. So the other CCU cells go up from 28.2 to 50.0 µW, and the input drivers from 13.5 to 24.1 µW. The fair numbers are −61% for the CCU cells and −51% with the input drivers. The paper says −28%.
- The full adders are 82.9% of the CCU power in the standard run (the gate-level estimate for the whole CCU test was 75.5%), so the adder choice really sets the block power.
- The 16T CCU is also correct at a 5 ns clock, and the energy per cycle stays about the same (0.83 vs. 0.88 pJ).
- The output loads (INVD1) use 0.3–0.4 µW and are not in the totals.
- Limits of this run: pre-layout netlists for every cell in both versions (no wire or layout parasitics; the 16T layout in 6.5 is not extracted yet); TT only; one window of the CCU test, not the whole test; the same netlist for both versions (no re-synthesis, and no buffers added on the carry chains).

### 7. Paper vs this study

| | Paper (Fig. 9) | This study (65 nm, pre-layout) |
|---|---|---|
| Energy / power | −28% power vs. conventional 28T | −38% (single cell, DUT + drivers) to −60% (whole lane); −56% for the 8-bit chain at TT |
| Whole CCU power | not stated whether the 28% is for one cell or the CCU | −51% with input drivers, −61% for the CCU cells (TT, transistor level, pre-layout) |
| Area | not reported | −13% cell area (7.83 vs. 9.00 µm², layout DRC and LVS clean) |
| Delay | not reported | worst case +28% to +51% at TT, up to +74% at SS; average about the same |
| Test conditions | sizes, loads and corners not given | min-size 16T vs. standard cell; real drivers and loads; 5 corners |
| Correctness | not discussed | 0 errors in all checks; full swing in all corners |

Our saving is larger than the paper's. One possible reason: our 16T is minimum size, while FA1D0 has vendor sizing that favors speed.

### 8. Conclusions

1. **The energy claim holds.** With drivers counted, the 16T uses 38–60% less energy than FA1D0, and the saving holds in all 5 corners.
2. **But it is slower.** Worst delay is 28–51% higher at TT. The carry gap grows with chain length and is largest at SS 0.9 V.
3. **Keep it minimum size.** Upsizing only adds load on the driver.
4. **Smaller, and lower power in the real block.** The cell is 13% smaller than FA1D0, and the whole CCU uses 51% less power with input drivers at TT. The 16T CCU still works at a 5 ns clock at TT, but the slow-corner carry gap (6.4) is not checked at block level yet.

For the CCU: the 16T is a good energy choice where timing has slack. A 32-bit accumulator would need a buffer every few stages. By the N² trend, an unbuffered 32-bit 16T carry chain could pass 5 ns at SS (estimate only, not simulated).

### 9. Limits and open items

Limits:
- All simulations are pre-layout: no wire or layout parasitics. The cell layout exists now (6.5), but it is not extracted yet.
- The whole-CCU run (6.6) is TT only and covers one window (450–2000 ns) of the CCU test.
- Inputs are driven by our own inverters, not by the real Group MUX output.
- FA1D0 keeps its vendor sizing, so the two cells are not the same size.
- The chain is 8 bits; the CCU has longer carry paths.
- No same-size hand-drawn 28T, no buffered 16T chain.

Not done (optional, rough time):

| Item | What it adds | Time |
|---|---|---|
| PEX rerun | compare with FA1D0's extracted netlist | half to one day |
| Whole-CCU run at the other corners | block-level delay margin at SS 0.9 V | about 1 h |
| Smaller cell layout | lower cell height (fewer channel levels) | half a day |
| Same-size 28T mirror adder | pure architecture comparison (transistor table is ready in the log) | 3–4 h |
| Buffered 16T chain | a buffer every 4 stages, for a 32-bit accumulator | 2–3 h |

### 10. Study cells and scripts

| Item | What it is |
|---|---|
| `fa16t` | 16T full adder (schematic + symbol), private study library |
| `fa16t_sw` | fa16t with width parameters wn, wp = 2 × wn (sizing sweep) |
| `inv_drv` | inverter driver (pch 300 nm, nch 150 nm) |
| `tb_fa_cell`, `tb_fa_cell_sw` | single-cell test benches |
| `chain_tbgen` | Verilog-A vector source for the chain |
| `tb_fa_chain` | 8-bit chain test bench |
| `fa16_tap` | tap cell for the 16T row (layout) |
| `fa16t_chk` | check cell: `fa16_tap` + `fa16t`, for DRC and LVS (layout) |

The evaluation scripts (truth table / sum check, levels, delay from the pin and from the source, glitches, energy, netlist check of the chain), the layout script, the whole-CCU Spectre flow and the raw results are kept locally.
