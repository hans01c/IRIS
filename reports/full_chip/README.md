# Full chip results

[← IRIS overview](../../README.md) · [All reports](../README.md)

Flow and results: Ana Liu.

These are the numbers measured on the IRIS chip as it is now (December 2026).
IRIS is a 65 nm secure digital CIM accelerator. Everything here comes from layout and simulation, not from silicon.
The scripts that made these files are in [`scripts/full_chip_flow/`](../../scripts/full_chip_flow/), and the step numbers below refer to that folder.

| Folder | What is inside |
|---|---|
| `1_layout` | Pictures of the full chip, the core and the block map |
| `2_area` | Area of every block and sub-block (CSV) |
| `3_timing` | APR summary and the critical path in each corner |
| `4_drc_lvs` | DRC and LVS results, LVS screenshots |
| `5_power` | Power and energy per phase, per block and per bit-plane |
| `6_clock_gating` | What clock gating would save (estimate) |
| `7_mnist` | MNIST on the chip: accuracy, energy and time per image |
| `8_tamper` | Tamper test on the chip, and a sweep of single-bit flips |

---

## 1. The chip at a glance

![Full chip layout](1_layout/chip_layout.png)

| Item | Value |
|---|---|
| Technology | TSMC 65 nm GP CMOS, 1P9M |
| Die with bond pads | 1327.8 x 1118.8 µm = 1.486 mm² |
| Pad ring | 986 x 777 µm (0.766 mm²), inner opening 606 x 397 µm |
| Core | 476 x 316.6 µm = 0.1507 mm² |
| Pads | 19: 7 signal (RST_N, TEST_SCAN, CS_N, CLK, MOSI, MISO, DONE_IRQ) and 12 supply |
| Supplies | VDD_DIG and VDD_CIM 1.0 V, I/O 2.5 V |
| Clock target | 200 MHz (5 ns) |
| On-chip SRAM | 1024 b: weight SRAM 512 b, DAMEM 256 b, DOMEM 256 b |
| Precision | INT8 activation (unsigned) x INT8 weight (signed), INT32 accumulation |
| Decap | 260 x DCAP64 on VDD_CIM (30.5 pF) and 259 x DCAP64 on VDD_DIG (30.4 pF) |

The capacitance of each decap cell (Spectre, TT, 1 MHz, `6_padframe/pf_dcap.py`) stays local: it is characterization data of the TSMC library.

## 2. Layout and area

![Core by block](1_layout/core_blocks.png)

The core has three hard macros on the left and the synthesized logic on the right.
`core_layout.png` is the core in Virtuoso and `core_routed.png` is the same core in Innovus.

| Instance | What it is | Kind | Area (µm²) |
|---|---|---|---|
| u_dagm | DAMEM 16 x 16 + Group MUX + periphery | macro | 34,939.7 |
| u_sec | PUF + ASCON | std cells | 20,881.4 |
| u_dc | Digital control (SPI, CSR, buffers, AGU, post-processing) | std cells | 18,631.4 |
| u_ws | Weight SRAM 32 x 16 + periphery | macro | 10,799.4 |
| u_dm | DOMEM 16 x 16 + periphery | macro | 10,730.4 |
| u_ccu | CCU (adder tree + accumulator) | std cells | 3,134.5 |
| u_pctrl | Periphery control (logic part) | std cells | 2,573.3 |
| u_ci | CIM interface | std cells | 2,354.8 |
| top | Synchronizers, buffers | std cells | 258.8 |
| **Total** | | | **104,303.7** |

Macros take 56,469 µm² and standard cells 47,834 µm². The standard-cell density after routing is 62.6 %.
The area of each numbered block (01 to 14, PUF, ASCON) is in `2_area/area_by_block.csv`.

## 3. Timing

Signoff timing after APR, at a 5 ns clock, with OCV derates. All three corners pass setup and hold.

| Corner | Setup slack, all paths | Setup slack, reg to reg | Hold slack | Critical path (data) | Max frequency |
|---|---|---|---|---|---|
| SS | +0.024 ns | +0.083 ns | +0.054 ns | 4.713 ns | **203 MHz** |
| TT | +0.493 ns | +1.948 ns | +0.019 ns | 2.896 ns | 328 MHz |
| FF | +0.679 ns | +2.875 ns | +0.002 ns | 2.008 ns | 471 MHz |

SS is the corner that limits the chip. Its slowest reg-to-reg path goes from the reset synchronizer to the CCU accumulator.
Its smallest slack overall (+0.024 ns) is a path from the CIM interface to a write word line input of the output memory (DOMEM).
Geometry and connectivity checks in Innovus are clean.

Memory read (Spectre, with the routed wires from the APR SPEF): from sense enable to the output, the weight SRAM takes 101.9 ps at worst (94.9 ps median) and the output memory 102.0 ps (97.5 ps median). This is run 1208_115845 of `7_ppa/memdelay.py`; its raw output is not in this folder.

Not in the STA: the paths inside the macros (black boxes there) and the pad delays (pads were added later in Virtuoso).

## 4. DRC and LVS

| Check | Core (cim_chip_core) | Full chip (chip_top) |
|---|---|---|
| Calibre DRC | 0 | 72, two kinds, both explained below |
| Calibre LVS | CORRECT | CORRECT |
| Nets | 43,417 | 44,755 |
| Instances | 76,694 | 79,368 |
| Ports | 10 | 13 |

The 72 full-chip DRC results are of two kinds. 8 are a metal density gradient, because the dense core sits next to empty die area; dummy fill at tape-out removes them. 64 are one ESD check inside a TSMC I/O sub-cell that each of the 7 signal pads contains. None come from our wiring, decap rows or clamp cell. The course example pad frame gives the same two kinds.

Details: `4_drc_lvs/drc_lvs_summary.txt`, screenshots `core_lvs.png` and `chip_lvs.png`.

## 5. Power and energy

The digital part was simulated at gate level (post-APR netlist, TT SDF) and its power was measured with PrimePower (TT 1.0 V 25 °C, with SPEF).
The macros were simulated in Spectre with the same pin activity. Run 1208_104751.

**Energy per bit-plane** (TT, 200 MHz, one plane every 22 cycles; one plane = 4 ops)

| Part | pJ per plane |
|---|---|
| Digital logic | 508.652 |
| Weight SRAM | 5.256 |
| DAMEM + Group MUX | 1.276 |
| DOMEM | 0.926 |
| **Total** | **516.110** |

| Result | Value |
|---|---|
| Power at peak compute | 4.692 mW |
| Peak throughput | 0.0364 GOPS |
| Energy efficiency, whole chip | 0.0078 TOPS/W |
| Energy efficiency, CIM datapath only (weight SRAM + DAMEM / Group MUX + CCU, 15.983 pJ per plane) | 0.2503 TOPS/W |
| Innovus vectorless power at 200 MHz, SS / TT / FF | 4.16 / 5.01 / 7.54 mW |

**By function** (area from APR; power = energy per plane x 200 MHz / 22)

| Group | Blocks | Area (µm²) | Power (mW) |
|---|---|---|---|
| Control | u_dc, u_pctrl, u_ci, top | 23,818 | 3.12 |
| Memory | u_ws, u_dm | 21,530 | 0.06 |
| Compute | u_dagm, u_ccu | 38,074 | 0.10 |
| Security | u_sec | 20,881 | 1.42 |

The clock network is 90.5 % of the digital power (`5_power/power_by_type.txt`), because no register is clock gated.
The security logic (u_sec) is 43.7 % of the standard-cell area and 30.8 % of the digital energy during compute.

**By phase** (gate simulation, 100 MHz test clock)

| Phase | Time | Energy |
|---|---|---|
| Boot + key (PUF read, key derivation) | 97.19 µs | 233.56 nJ |
| Weight load (ASCON decrypt + tag) | 85.75 µs | 205.69 nJ |
| Compute (4 jobs, 256 planes) | 275.24 µs | 664.05 nJ |

More: `5_power/ppa_summary.txt`, `ppa_table.md`, `ppa_blocks.csv`, `phase_energy.csv`, `block_energy_nJ.csv`, `ppa_by_category.csv`.

## 6. Clock gating (estimate)

The chip has no clock gating now. To see what it would save, the digital top was synthesized three ways (no gating, only the security block gated, all blocks gated). Each version passed the same testbench. The change per block was then applied to the post-APR numbers above. Run 1208_121133.

| Case | Clock gates | Energy per plane | Power at 200 MHz | TOPS/W | Change |
|---|---|---|---|---|---|
| Now (no gating) | 0 | 516.1 pJ | 4.69 mW | 0.0078 | |
| Security block gated | 29 | 368.9 pJ | 3.35 mW | 0.0108 | −28.5 % |
| All blocks gated | 160 | 103.1 pJ | 0.94 mW | 0.0388 | −80.0 % |

This is an estimate, not a full run: the clock tree after CTS would change with the gates.
`6_clock_gating/clock_gating.txt` has the synthesis results and the full table.

## 7. MNIST on the chip

The network is an MLP 784-32-10 with 8-bit inputs and weights. The weights go into the chip in 398 encrypted loads of 64 B each (ASCON-AEAD128 with a tag). Each job runs 2 images.

| Model | Accuracy on 10,000 test images |
|---|---|
| Float | 97.23 % |
| Bit-exact integer model | 97.22 % |
| Chip readout path | 97.13 % |

**Gate-level check** (pads + post-APR core, TT SDF; run 1209_160250): 100 test images, 19,900 jobs, 159,200 output bytes. Every byte matched the bit-exact model, 0 errors in 1,014,969 checks. 99 of 100 images are right; image 8 (a 5) comes out as 6, the same as the model.

**Energy and time per image** (200 MHz TT; digital from the gate-level run with PrimePower, macros from Spectre; run 1208_144101)

| Case | Energy | Time | Images per second |
|---|---|---|---|
| Large batch (weight loads shared) | 27.37 µJ | 5.85 ms | 171 |
| Batch of 8 | 32.90 µJ | 7.03 ms | 142 |
| Weights reloaded for every image | 98.92 µJ | 21.15 ms | 47 |

Cycles: boot 9,409; one weight load 4,753; one job 5,876. Not included: weight SRAM write energy and the pads.

## 8. Tamper test

**On the chip** (gate level, run 1209_155442): one ciphertext bit of a weight load was flipped (load 396, bit 104). The tag check failed, the chip went to FAULT, the weight SRAM was cleared, and the chip did not accept LOAD_X or START, so no output came out. After a reset the untouched load gave all 32 output bytes right. 407 checks, 0 errors: PASS.

**Sweep** (bit-exact Python model): what the accuracy would be if a load with one flipped bit were accepted. The tag check rejected every one of these loads.

| Flips | Count | Lowest accuracy | Median accuracy |
|---|---|---|---|
| Layer 2, every bit of the 6 loads | 3,072 | 10.26 % | 87.78 % |
| Layer 1, random bits | 4,096 | 91.20 % | 97.12 % |

The worst single bit is the one used on the chip (load 396, bit 104). It changes 49 of the 64 weights in that load, 99.3 % of the images then come out as 6, and the accuracy falls to 10.26 %.

---

## Runs and tools

| Result | Run | Tools | Script |
|---|---|---|---|
| APR, area, timing | APR v8, run 3 | Innovus | `5_apr` |
| Core DRC / LVS | core signoff v8 | Calibre | `5_apr` (step 5 in its README) |
| Full-chip DRC / LVS | 2026-12-08 | Calibre | `6_padframe` |
| Power and energy | 1208_104751 | ModelSim, PrimePower, Spectre | `7_ppa/ppa_v8.py` |
| Memory read delay | 1208_115845 | Spectre | `7_ppa/memdelay.py` |
| Clock gating | 1208_121133 | Design Compiler, ModelSim, PrimePower | `7_ppa/cg_compare.py` |
| MNIST energy | 1208_144101 | ModelSim, PrimePower | `8_mnist_tamper/mnist_chip.py` |
| MNIST 100 images | 1209_160250 | ModelSim | `8_mnist_tamper/mnist_chip.py` |
| Tamper on the chip | 1209_155442 | ModelSim | `8_mnist_tamper/mnist_chip.py` |
| Tamper sweep | | Python | `8_mnist_tamper/tamper_sweep.py` |

## Limits

- Simulation and layout only, no silicon.
- Macro energy comes from Spectre on the schematic netlists, without layout parasitics.
- Peak numbers assume jobs back to back at the plane rate measured inside a job. The serial I/O time is not counted.
- The macros are black boxes in the STA, and the pads are not in the STA.
- The clock gating numbers are an estimate.
