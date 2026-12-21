<div align="center">

# IRIS

### In-memory Multiply–Accumulate with a Root-of-trust In SRAM

A secure SRAM compute-in-memory (CIM) accelerator in TSMC 65 nm GP CMOS,<br>
taken from RTL and transistor-level cells to a DRC/LVS-checked full-chip layout with a pad ring.

![Process](https://img.shields.io/badge/process-TSMC%2065%20nm%20GP-1f3864)
![Clock](https://img.shields.io/badge/clock-200%20MHz-2e8b57)
![LVS](https://img.shields.io/badge/full--chip%20LVS-correct-2e8b57)
![Status](https://img.shields.io/badge/status-layout%20%2B%20simulation%2C%20not%20fabricated-lightgrey)

</div>

<table>
  <tr>
    <td align="center" width="40%"><img src="reports/full_chip/1_layout/chip_layout.png" alt="Full-chip layout with the pad ring" width="100%"><br><sub>Full chip with 19 pads: 1.33 × 1.12 mm</sub></td>
    <td align="center" width="60%"><img src="reports/full_chip/1_layout/core_blocks.png" alt="Chip core coloured by block" width="100%"><br><sub>Core, 476 × 317 µm: three custom memory macros (left) and the synthesized logic (right)</sub></td>
  </tr>
</table>

> ECE1388 final project, University of Toronto, fall 2026. All results come from layout and
> simulation; the chip was not fabricated.

## Highlights

- **Compute in memory.** 9T SRAM cells compute *activation AND weight bit* where the activations
  are stored. An adder tree and an MSB-first accumulator turn eight weight bit-planes into a signed
  dot product of 16 terms (8-bit unsigned activation × 8-bit signed weight → 32-bit result).
- **Hardware root of trust.** The Weight SRAM doubles as an SRAM PUF: at power-up the chip rebuilds
  its 128-bit key from the cells' start-up values and public helper data, so no key is stored on the
  chip. Weights arrive encrypted and authenticated with Ascon-AEAD128; if the tag check fails, the
  chip clears the weights and does not compute.
- **Three custom memory macros** designed at transistor level: Weight SRAM 32 × 16 (8T feedback-cut
  cell), DAMEM 16 × 16 (9T compute cell) with a 128 × 2:1 Group MUX, and DOMEM 16 × 16 (dual-port 8T
  cell).
- **Signed off.** Calibre LVS is correct for the core and for the full chip, core DRC is clean, and
  setup and hold pass in the SS, TT and FF corners at 200 MHz (203 MHz maximum at SS, 0.9 V, 125 °C).
- **Verified end to end.** A model of the chip's readout path scores 97.13 % on MNIST (10,000 test
  images). A gate-level run of 100 images with pads matches the bit-exact model in all 1,014,969
  checks, and a single flipped ciphertext bit is caught by the tag check.

## Contents

- [How IRIS works](#how-iris-works)
- [Architecture](#architecture)
- [Results](#results)
- [Layout gallery](#layout-gallery)
- [Verification](#verification)
- [Repository structure](#repository-structure)
- [Getting started](#getting-started)
- [Documentation](#documentation)
- [Team](#team)
- [Report and presentations](#report-and-presentations)
- [Notes](#notes)

## How IRIS works

<p align="center"><img src="docs/images/iris_dataflow.png" alt="How data moves through IRIS" width="900"></p>

A host (a PC or an FPGA) drives the chip through a serial interface on 7 signal pins: CLK, RST_N,
TEST_SCAN, CS_N, MOSI, MISO and DONE_IRQ.

1. **Key.** At power-up the host sends public helper data made once at enrollment: a mask of stable
   cells and an offset for each row. The chip evaluates its Weight SRAM as a PUF 7 times, takes a
   majority vote per cell, applies the helper data and decodes a 3× repetition code into a 128-bit
   key.
2. **Weights.** The host sends the weights encrypted with Ascon-AEAD128. The chip decrypts them with
   the PUF key, writes them to the Weight SRAM as bit-planes (64 signed 8-bit weights: 4 output
   channels × 16) and checks the tag. A wrong tag clears the weights.
3. **Activations.** The input buffer and the formatter write two activation vectors of 16 × 8 bits
   into the DAMEM. Each of its 16 rows holds one activation of each vector.
4. **Compute.** For each weight bit-plane, every DAMEM row receives one weight bit and its cells
   compute *x AND w*. The Group MUX selects one of the two vectors and inverts it, and the CCU adds
   the 16 bytes and accumulates.
5. **Results.** Each 32-bit result goes to the DOMEM in two 16-bit writes. Post-processing (bias,
   ReLU, shift, clip) runs before the host reads the outputs.

The CIM interface (block 07) and the memory periphery (block 08) sit between the logic and the
macros; the figure leaves them out.

### One dot product, step by step

<p align="center"><img src="docs/images/iris_mac.png" alt="One dot product computed bit-plane by bit-plane" width="900"></p>

The DAMEM gives NAND bytes instead of products, so the adder tree sees `S = 4080 − Σ x·w[q]` for each
plane. Accumulating MSB first with `A ← 2A − S` makes the 4080 offsets cancel except for one, which
is removed once at the end: `Y = A − 4080`. The reference for this arithmetic is `mac()` in
[`docs/cim-chip-guide/site/model.js`](docs/cim-chip-guide/site/model.js); the testbenches compare the
RTL results against it.

## Architecture

<p align="center"><img src="docs/architecture/block-diagram/block-diagram.svg" alt="IRIS block diagram" width="900"></p>

The numbers in the drawing are the block numbers used everywhere in this repository.

| # | Block | Built as | People | Write-up |
|---|---|---|---|---|
| 01–06, 13, 14 | Serial interface, configuration and status registers, controller, address generator, input buffer, formatter, post-processing, output buffer (`digital_ctrl`) | RTL | Jiawei Yang | [reports/digital_ctrl](reports/digital_ctrl/) |
| 07 | CIM interface (`cim_if`) | RTL | Ana Liu | [reports/cim_if](reports/cim_if/) |
| 08 | Memory periphery and phase control (`periph_ctrl` and 7 custom periphery cells) | RTL + custom | Kuan-Yu Chang, Irene Li | [reports/periph_ctrl](reports/periph_ctrl/) |
| 09 | Weight SRAM 32 × 16, 8T feedback-cut cell, SRAM PUF | Custom | Shenghao Jin | [reports/weight_sram](reports/weight_sram/), [reports/puf](reports/puf/) |
| 10 | DAMEM 16 × 16, 9T compute cell | Custom | Irene Li | [figures](docs/cim-chip-guide/img/damem-cells/); write-up on the website |
| — | Group MUX 128 × 2:1, inverting | Custom | Irene Li, Ana Liu | [reports/group_mux](reports/group_mux/) |
| 11 | CCU: adder tree and accumulator | RTL | Ana Liu | [reports/ccu](reports/ccu/) |
| 12 | DOMEM 16 × 16, dual-port 8T cell | Custom | Kuan-Yu Chang | [reports/domem](reports/domem/) |
| 15 | Pad frame, 19 pads | TSMC I/O cells | Kuan-Yu Chang (plan), Ana Liu (layout) | [reports/full_chip](reports/full_chip/) |
| — | PUF key recovery and Ascon-AEAD128 (`puf_ascon_top`) | RTL | Ana Liu (RTL), Shenghao Jin (security requirements) | [reports/puf_ascon_top](reports/puf_ascon_top/) |

The digital blocks are synthesized with standard cells; the memories are custom circuits that enter
place and route as hard macros. Ana Liu built the three memory macros and took the core and the full
chip through place and route and signoff, with the flow in
[scripts/full_chip_flow/](scripts/full_chip_flow/). The specification of every block (ports, tasks,
status) is on the team website in [`docs/cim-chip-guide/`](docs/cim-chip-guide/): open `index.html`
in a browser, no server is needed.

## Results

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

Of the 72 full-chip DRC results, 8 are a metal-density gradient between the dense core and the empty
die area, which dummy fill at tape-out removes. The other 64 are one ESD check inside a TSMC I/O
sub-cell that every signal pad contains. None come from our own wiring.

### Timing

Innovus signoff after place and route, 5 ns clock, OCV derates. All three corners pass setup and hold.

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

The clock network takes 90.5 % of the digital power because no register is clock gated. A synthesis
estimate with clock gating in every block gives 0.94 mW (−80 %); clock gating is not in the layout.

### Application: MNIST on the chip

The test network is an MLP 784-32-10 with 8-bit inputs and weights. Its weights are loaded encrypted,
in 398 loads of 64 bytes.

| Result | Value |
|---|---|
| Accuracy on 10,000 test images | 97.23 % float, 97.22 % bit-exact integer model, 97.13 % chip readout path |
| Gate-level run (pads + post-APR core) | 100 images; every output byte matches the bit-exact model (0 errors in 1,014,969 checks) |
| Energy and time per image | 27.37 µJ and 5.85 ms (weight loads shared over a large batch) |

### Security

| Test | Result |
|---|---|
| Tamper test (gate level) | One flipped ciphertext bit: the tag check fails, the chip clears the weights and gives no output. PASS. |
| Tamper sweep (model) | Without the tag check, the worst single-bit flip drops MNIST accuracy to 10.26 %. The tag check rejected every flipped load. |
| PUF cell, post-layout Monte Carlo | Uniformity 51.6 %, raw bit-error rate under noise 1.08 %, error rate after enrollment 1.7 × 10⁻⁴ |
| Weight SRAM macro, post-layout Monte Carlo (800 cells) | Uniformity 48.9 % |
| Enrollment | about 7 % of bits masked, about 476 stable bits left; the 128-bit key needs 384 |

PUF details: [reports/puf/](reports/puf/) and [reports/weight_sram/](reports/weight_sram/).

### Limitations

- Layout and simulation only; no silicon.
- The macro timing files come from the macro schematics, not from extracted layouts. The paths
  inside the macros and the pad delays are not in the static timing analysis.
- The macro energy comes from schematic simulation, without layout parasitics.
- I/O pad power is not in the power numbers. IR drop and electromigration were not analyzed.
- Peak throughput assumes jobs run back to back; the serial I/O time is not counted.

## Layout gallery

<table>
  <tr>
    <td align="center" width="33%"><a href="reports/full_chip/"><img src="reports/full_chip/1_layout/core_layout.png" alt="Core in Virtuoso" width="100%"></a><br><sub>Core in Virtuoso: macros left, logic right</sub></td>
    <td align="center" width="33%"><a href="reports/full_chip/"><img src="reports/full_chip/1_layout/core_routed.png" alt="Core after routing in Innovus" width="100%"></a><br><sub>The same core after routing (Innovus)</sub></td>
    <td align="center" width="33%"><a href="reports/full_chip/"><img src="reports/full_chip/4_drc_lvs/chip_lvs.png" alt="Calibre LVS of the full chip: CORRECT" width="100%"></a><br><sub>Full-chip LVS: CORRECT, 44,755 nets</sub></td>
  </tr>
  <tr>
    <td align="center"><a href="reports/weight_sram/"><img src="reports/weight_sram/ws_macro/ws_macro_layout.png" alt="Weight SRAM macro" width="100%"></a><br><sub>Weight SRAM macro: array, row drivers, column periphery</sub></td>
    <td align="center"><a href="reports/group_mux/"><img src="reports/group_mux/gm_macro_layout.png" alt="DAMEM and Group MUX macro" height="260"></a><br><sub>DAMEM + Group MUX macro</sub></td>
    <td align="center"><a href="reports/cim_if/ccu_ci_merge.md"><img src="reports/cim_if/ccu_ci_layout.png" alt="CCU and CIM interface placed and routed as one block" width="100%"></a><br><sub>CCU + CIM interface as one block (place-and-route study)</sub></td>
  </tr>
</table>

Custom memory-periphery cells and the DOMEM cell (reduced resolution; schematics, DRC and LVS in
[reports/periph_ctrl](reports/periph_ctrl/) and [reports/domem](reports/domem/)):

<p align="center">
  <img src="reports/periph_ctrl/wl_buffer/wl_buffer_layout.png" alt="wl_buffer" height="170">
  <img src="reports/periph_ctrl/cutb_driver/cutb_driver_layout.png" alt="cutb_driver" height="170">
  <img src="reports/periph_ctrl/write_driver/write_driver_layout.png" alt="write_driver" height="170">
  <img src="reports/periph_ctrl/sense_amp/sense_amp_layout.png" alt="sense_amp" height="170">
  <img src="reports/periph_ctrl/weight_line_buffer/weight_line_buffer_layout.png" alt="weight_line_buffer" height="170">
  <img src="reports/domem/domem8t_cell/domem8t_cell_layout.png" alt="domem8t_cell" height="170">
</p>
<p align="center"><sub>wl_buffer · cutb_driver · write_driver · sense_amp (StrongARM latch) · weight_line_buffer · DOMEM 8T cell</sub></p>

## Verification

The tests build up from single blocks to the whole chip; every testbench checks its own results.

| Level | What runs | Where |
|---|---|---|
| Block RTL | One self-checking testbench per digital block | [tb/](tb/); all of them with [scripts/digital_ctrl/sim_all.sh](scripts/digital_ctrl/sim_all.sh) |
| System | Blocks 01–08, 11, 13 and 14 with memory models, plain and secure modes; a stub stands in for PUF + Ascon | [tb/system/](tb/system/) |
| Whole digital chip | `tb_chip_real`: the real PUF + Ascon, helper data, encrypted weights, jobs | [tb/full_chip/](tb/full_chip/) |
| Whole chip through its pins | `tb_chip_top`: the digital top with memory models, driven only through the 7 pins: enrollment, helper data, encrypted weights, one job; all 8 outputs match. The same folder has the steps for a Virtuoso AMS run with transistor-level memories | [tb/full_chip/ams/](tb/full_chip/ams/) |
| Memories at transistor level | Block 08 RTL with the Weight SRAM, DAMEM, Group MUX and DOMEM at transistor level (Virtuoso AMS): PUF, weight writes and reads, all 8 dot products and the DOMEM correct | [reports/tb_mem_ams/](reports/tb_mem_ams/) |
| Gate level with SDF | Post-APR core with pads: 100 MNIST images and the tamper test | [reports/full_chip/](reports/full_chip/), scripts in [scripts/full_chip_flow/](scripts/full_chip_flow/) |
| Post-layout circuits | Extracted (PEX) simulations: the PUF cell and the Weight SRAM macro with Monte Carlo, the Group MUX at 5 corners, the DAMEM and the DAMEM + Group MUX macro at TT | [reports/puf/](reports/puf/), [reports/weight_sram/](reports/weight_sram/), [reports/group_mux/](reports/group_mux/), DAMEM on the website |

<p align="center"><img src="reports/tb_mem_ams/fig/mem_timeline.png" alt="Test sequence of the whole-memory AMS testbench" width="900"><br><sub>The whole-memory AMS test: PUF evaluation, weight writes and reads, 8 dot products, DOMEM read-back</sub></p>

## Repository structure

```text
sram-cim-accelerator/
├── rtl/                 Synthesizable Verilog of every digital block
├── tb/                  Self-checking testbenches, golden models, AMS testbenches
├── constraints/         SDC constraints for the block-level synthesis runs
├── scripts/             Simulation, synthesis, layout and analysis scripts
│   └── full_chip_flow/  The 8-step flow that built and checked the final chip
├── reports/             Results and write-ups, one folder per block
│   ├── full_chip/       Final results: layout, area, timing, DRC/LVS, power, MNIST, tamper test
│   └── final_report/    Final report: LaTeX source, figures and HTML version
├── sw/                  Host-side command codes and register map
└── docs/
    ├── cim-chip-guide/  Specification website (open index.html)
    ├── architecture/    Block drawings and their sources
    ├── images/          Figures of this README and their source
    ├── presentation/    Final report and presentation slides (PDF)
    ├── requirements/    Course requirement map
    ├── paper/           Reference papers (citations and DOI links)
    └── archive/         Topic-selection brief and early floorplan drafts
```

Schematics and layouts live in the team members' Cadence libraries, not in git. What git has about
them: the scripts that build and check them, their simulation models, and the results.

| Looking for | Where it is |
|---|---|
| Behavioural models of the memories | [scripts/full_chip_flow/4_synthesis/sim/macro_models.v](scripts/full_chip_flow/4_synthesis/sim/macro_models.v) (chip core), [tb/periph_ctrl/ams/mem_arrays.v](tb/periph_ctrl/ams/mem_arrays.v) (AMS), [tb/puf_ascon/puf_array_model.v](tb/puf_ascon/puf_array_model.v) (PUF) |
| Macro LEF and timing files | Generated by [scripts/full_chip_flow/](scripts/full_chip_flow/) steps 2 and 3, not stored |
| Top level of the final core | [scripts/full_chip_flow/4_synthesis/rtl/cim_chip_core.v](scripts/full_chip_flow/4_synthesis/rtl/cim_chip_core.v) |
| Host programs for MNIST and the tamper test | [scripts/full_chip_flow/8_mnist_tamper/](scripts/full_chip_flow/8_mnist_tamper/) |

## Getting started

The digital testbenches need only a Verilog simulator: ModelSim / Questa, or Icarus Verilog 11+.

```sh
git clone https://github.com/hans01c/sram-cim-accelerator.git
cd sram-cim-accelerator
sh scripts/digital_ctrl/sim_all.sh                 # ModelSim / Questa
SIM=iverilog sh scripts/digital_ctrl/sim_all.sh    # Icarus Verilog
```

The script prints one `PASS` or `FAIL` line per test; the full logs go to `sim_out/`.

The physical flow (macros, place and route, pad frame, signoff, power) needs Cadence Virtuoso,
Spectre and Innovus, Synopsys Design Compiler and PrimePower, Siemens Calibre and the TSMC 65 nm
design kit, none of which is in this repository. Follow
[scripts/full_chip_flow/README.md](scripts/full_chip_flow/README.md), steps 1–8; its `WORKFLOW.md`
explains how the chip is put together.

## Documentation

| To | Read |
|---|---|
| See every final number | [reports/full_chip/README.md](reports/full_chip/README.md) |
| Understand one block in depth | [reports/README.md](reports/README.md), then the block's folder |
| Read the specification of a block | [docs/cim-chip-guide/](docs/cim-chip-guide/) (open `index.html`) |
| Rebuild the chip | [scripts/full_chip_flow/README.md](scripts/full_chip_flow/README.md) |
| Run or extend a testbench | [tb/README.md](tb/README.md) |
| Find a script | [scripts/README.md](scripts/README.md) |
| Browse all documents | [docs/README.md](docs/README.md) |

## Team

| Member | Main contributions |
|---|---|
| **Irene Li** | DAMEM 16 × 16 compute array (10): 9T cell, array layout and extraction; Group MUX with Ana Liu; memory periphery (08) with Kuan-Yu Chang; the first architecture drawings and block specifications |
| **Ana Liu** | CIM interface (07); CCU (11) and the 16T full-adder study; Group MUX circuit and layout with Irene Li; PUF key-recovery and Ascon-AEAD128 RTL (`puf_ascon_top`); full-chip physical flow: periphery-cell and memory-macro layout, macro timing, synthesis, place and route, pad ring, signoff, power, and the MNIST and tamper runs |
| **Jiawei Yang** | Digital control, blocks 01–06, 13 and 14 (serial interface, registers, controller, address generator, buffers, formatter, post-processing); `digital_top` with its synthesis and place and route in the course flow; whole-chip testbenches (`tb_chip_real`, `tb_chip_top` and its AMS version) and the regression script |
| **Shenghao Jin** | Weight SRAM 32 × 16 with the 8T feedback-cut PUF cell (09): cell and array design, macro verification after extraction; PUF characterization: Monte Carlo, voltage and temperature, enrollment rule; security requirements of the PUF and Ascon blocks |
| **Kuan-Yu Chang** | DOMEM 16 × 16 (12); memory periphery (08) with Irene Li: `periph_ctrl` RTL and the seven custom periphery circuits; whole-memory transistor-level AMS testbench (`tb_mem_ams`); pad-frame plan (15); extraction of the DOMEM macro (`dm_macro`) |

## Report and presentations

| Document | Contents |
|---|---|
| **Final report** (December 2026): [PDF](docs/presentation/ECE1388_final_report.pdf) · [HTML](reports/final_report/ECE1388_final_report.html) | Two pages of text, then figures and tables: what the chip does and why, architecture and data flow, circuit and physical design, verification and results, who did what. Source: [reports/final_report/](reports/final_report/) |
| [Final presentation](docs/presentation/Final_presentation.pdf) (December 2026) | Motivation, architecture, PUF key reliability, layout, timing, power, MNIST and tamper results; appendix with waveforms, DRC/LVS and block layouts |
| [Progress presentation](docs/presentation/IRIS_presentation.pdf) (November 2026) | Motivation, block diagram, DAMEM and PUF cells, first whole-chip simulation, floorplan plan |

## Notes

- **No foundry data.** This repository holds no TSMC model files, standard-cell internals, rule
  decks or library characterization data; numbers that come from the design rules stay in local
  files. Paths to the design kit in scripts are pointers only.
- **Status.** The project is complete. Some block write-ups keep their working notes and dated
  status lines; [reports/full_chip/](reports/full_chip/) has the final state of the chip. Work after
  the final presentation, the extraction of the DOMEM macro, is logged in
  [reports/dm_macro/](reports/dm_macro/).
- **Acknowledgements.** ECE1388 teaching team, Department of Electrical and Computer Engineering,
  University of Toronto. The cell designs build on the papers in [docs/paper/](docs/paper/).
