# IRIS: In-memory Multiply–Accumulate with a Root-of-trust In SRAM

ECE1388 final project: a secure SRAM compute-in-memory (CIM) accelerator in TSMC 65 nm GP CMOS.
Team: Alex, Irene, Ana, Hans, Jiawei.

All results come from layout and simulation. The chip was not fabricated.

![Full chip layout](reports/full_chip/1_layout/chip_layout.png)

## What the chip does

IRIS computes signed dot products of 16 unsigned 8-bit activations and 16 signed 8-bit weights
inside its memories:

- The **Weight SRAM** (32 × 16, 8T feedback-cut cell) stores the weights as bit planes.
- The **DAMEM** (16 × 16, 9T cell) stores the activations. Each cell computes activation AND weight.
- The **Group MUX** selects one of two activation groups and inverts the result into 16 NAND bytes.
- The **CCU** sums the bytes, accumulates MSB first and applies one correction: Y = A − 4080.
- The **DOMEM** (16 × 16, dual-port 8T) stores the 32-bit results. Post-processing (bias, ReLU,
  shift, clip) runs before they are read out.

**Security.** The Weight SRAM also serves as an SRAM PUF. At power-up the chip reads it and derives a
128-bit key with helper data (dark-bit mask, 7× majority vote, 3× repetition code). The host sends
the weights encrypted with Ascon-AEAD128. The chip decrypts them and checks the tag. If the tag
check fails, the chip clears the weights and refuses to compute. The key never leaves the chip.

A host drives the chip through a serial interface on 7 signal pins: CLK, RST_N, TEST_SCAN, CS_N,
MOSI, MISO and DONE_IRQ.

## Final results

Full details, run IDs and figures: [reports/full_chip/](reports/full_chip/).

### Chip summary

| Item | Value |
|---|---|
| Technology | TSMC 65 nm GP CMOS, 1P9M |
| Die (with bond pads) | 1327.8 × 1118.8 µm = 1.486 mm² |
| Core | 476 × 316.6 µm = 0.151 mm² |
| Cell + macro area | 104,304 µm² (macros 56,469, standard cells 47,834; standard-cell density 62.6 %) |
| Pads | 19: 7 signal, 12 supply |
| Supplies | VDD_DIG and VDD_CIM 1.0 V, I/O 2.5 V |
| On-chip SRAM | 1024 bits: Weight SRAM 512, DAMEM 256, DOMEM 256 |
| Precision | 8-bit unsigned activation × 8-bit signed weight → 32-bit signed result |
| Clock target | 200 MHz |
| Maximum frequency | 203 MHz (SS 0.9 V 125 °C), 328 MHz (TT), 471 MHz (FF) |
| Power at peak compute | 4.69 mW (TT, 1.0 V, 200 MHz) |
| Peak throughput | 0.0364 GOPS |
| Energy efficiency | 0.0078 TOPS/W (whole chip), 0.250 TOPS/W (CIM datapath only) |

### Physical verification

| Check | Core (`cim_chip_core`) | Full chip (`chip_top`) |
|---|---|---|
| Calibre LVS | CORRECT (43,417 nets) | CORRECT (44,755 nets) |
| Calibre DRC | 0 | 72, of two kinds (below) |

The 72 full-chip DRC results:

- 8 are a metal-density gradient between the dense core and the empty die area. Dummy fill at
  tape-out removes them.
- 64 are one ESD check inside a TSMC I/O sub-cell, which each signal pad contains.

None come from our own wiring.

### Timing

Innovus signoff after place and route: 5 ns clock, OCV derates. All three corners pass setup and
hold.

| Corner | Setup slack | Hold slack | Critical path | Max frequency |
|---|---|---|---|---|
| SS | +0.024 ns | +0.054 ns | 4.713 ns | 203 MHz |
| TT | +0.493 ns | +0.019 ns | 2.896 ns | 328 MHz |
| FF | +0.679 ns | +0.002 ns | 2.008 ns | 471 MHz |

### Area and power by function

Power at TT, 200 MHz, peak compute.

| Function | Blocks | Area (µm²) | Power (mW) |
|---|---|---|---|
| Control | serial interface, registers, controller, buffers, AGU, post-processing, CIM interface, periphery control | 23,818 | 3.12 |
| Compute | DAMEM + Group MUX macro, CCU | 38,074 | 0.10 |
| Memory | Weight SRAM and DOMEM macros | 21,530 | 0.06 |
| Security | PUF control + Ascon | 20,881 | 1.42 |

The clock network takes 90.5 % of the digital power, because no register is clock gated. A
synthesis estimate with clock gating in every block gives 0.94 mW (−80 %). Clock gating is not
in the layout.

### Application: MNIST on the chip

The test network is an MLP 784-32-10 with 8-bit inputs and weights. Its weights are loaded
encrypted, in 398 loads of 64 bytes.

| Result | Value |
|---|---|
| Accuracy on 10,000 test images | 97.23 % float, 97.22 % bit-exact integer model, 97.13 % chip readout path |
| Gate-level run (pads + post-APR core) | 100 images; every output byte matches the bit-exact model (0 errors in 1,014,969 checks) |
| Energy and time per image | 27.37 µJ and 5.85 ms (weight loads shared over a large batch) |

### Security results

| Test | Result |
|---|---|
| Tamper test (gate level) | One flipped ciphertext bit: the tag check fails, the chip clears the weights and gives no output. PASS. |
| Tamper sweep (model) | Without the tag check, the worst single-bit flip drops MNIST accuracy to 10.26 %. The tag check rejected every flipped load. |
| PUF cell, post-layout Monte Carlo | Uniformity 51.6 %, raw bit-error rate under noise 1.08 %, error rate after enrollment 1.7 × 10⁻⁴ |
| Weight SRAM macro, post-layout Monte Carlo (800 cells) | Uniformity 48.9 % |
| Enrollment | 6.4 % of bits masked, about 479 stable bits left; the 128-bit key needs 384 |

PUF details: [reports/puf/](reports/puf/), [reports/weight_sram/](reports/weight_sram/).

### Limitations

- Layout and simulation only; no silicon.
- The macro timing files come from the macro schematics, not from extracted layouts. The paths
  inside the macros and the pad delays are not in the static timing analysis.
- The macro energy comes from schematic simulation, without layout parasitics.
- I/O pad power is not in the power numbers. IR drop and electromigration were not analyzed.
- Peak throughput assumes jobs run back to back; the serial I/O time is not counted.

## Blocks and owners

| # | Block | Owner | Results |
|---|---|---|---|
| 01–06, 13, 14 | Serial interface, registers, controller, AGU, input buffer, formatter, post-processing, output buffer (`digital_ctrl`) | Jiawei | [reports/digital_ctrl/](reports/digital_ctrl/) |
| 07 | CIM interface | Ana | [reports/cim_if/](reports/cim_if/) |
| 08 | Memory periphery and phase control (`periph_ctrl`) | Irene, Hans | [reports/periph_ctrl/](reports/periph_ctrl/) |
| 09 | Weight SRAM 32 × 16 (PUF) | Alex | [reports/weight_sram/](reports/weight_sram/) |
| 10 | DAMEM 16 × 16 | Irene | — |
| — | Group MUX 128 × 2:1 | Irene, Ana | [reports/group_mux/](reports/group_mux/) |
| 11 | CCU | Ana | [reports/ccu/](reports/ccu/) |
| 12 | DOMEM 16 × 16 | Hans | [reports/domem/](reports/domem/) |
| 15 | Padframe | Hans | [reports/full_chip/](reports/full_chip/) |
| — | PUF and Ascon (`puf_ascon_top`) | Alex | [reports/puf/](reports/puf/), [reports/puf_ascon_top/](reports/puf_ascon_top/) |

The final chip (memory macros, place and route, padframe, signoff, power, MNIST) was built with the
flow in [scripts/full_chip_flow/](scripts/full_chip_flow/); `WORKFLOW.md` there explains each step.
The team website [docs/cim-chip-guide/](docs/cim-chip-guide/) has the specification of every block
(open `index.html`, no server needed).

## Repository layout

| Folder | Contents |
|---|---|
| [docs/](docs/) | Team website, block drawings, floorplans, requirements, reference papers |
| [rtl/](rtl/) | Synthesizable Verilog of all digital blocks |
| [tb/](tb/) | Testbenches, test data and reference models |
| [scripts/](scripts/) | Simulation, synthesis, layout and analysis scripts, including the full-chip flow |
| [constraints/](constraints/) | Timing constraints (SDC) for the block-level synthesis runs |
| [reports/](reports/) | Results and write-ups per block and for the full chip |
| [sw/](sw/) | Register and command definitions for the host |
| `custom/`, `models/`, `physical/` | Placeholders; their contents live in `tb/`, `scripts/full_chip_flow/` and the Cadence libraries |

Cadence views (schematics, layouts) are in the team members' Cadence libraries on the EECG
servers, not in git.

## How to run

- **Block testbenches** (all digital blocks and the system tests): `sh scripts/jiawei/sim_all.sh`
  (ModelSim) or `SIM=iverilog sh scripts/jiawei/sim_all.sh`.
- **Full chip**: follow [scripts/full_chip_flow/README.md](scripts/full_chip_flow/README.md), steps 1–8.
- **Memory AMS simulation**: [tb/periph_ctrl/ams/README.md](tb/periph_ctrl/ams/README.md); whole-chip
  AMS: [tb/full_chip/ams/README.md](tb/full_chip/ams/README.md).
- **Team website**: after changing `docs/cim-chip-guide/`, run `node tools/check.js` in that folder.

## Contributing

Rules for people and coding agents are in [AGENTS.md](AGENTS.md); the sensitive-data checklist
is in [CLAUDE.md](CLAUDE.md). In short: ask a block's owner before changing their files, and never
commit TSMC/PDK material (model files, standard-cell internals, Calibre reports), personal data or
raw simulator output.
