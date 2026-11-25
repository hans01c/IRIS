# SRAM-CIM Accelerator

ECE1388 final project: an SRAM compute-in-memory accelerator in 65 nm (TSMC CRN65GP). Team: Alex,
Irene, Ana, Hans, Jiawei.

## Project

The chip computes dot products of U8 activations and S8 weights inside the memories:

- The weights are stored as bit planes in the Weight SRAM.
- The activations are stored in the DAMEM, where each cell computes activation AND weight.
- The Group MUX inverts those results into NAND bytes, and the CCU sums them, accumulates MSB first
  and applies the correction, giving a signed dot product.
- The results are kept in the DOMEM and then go through post-processing (bias, ReLU,
  requantization) before they are sent out.

A host drives the chip through a single-clock serial interface.

**Security (approved 10/30)**:

- At power-up the Weight SRAM itself serves as an SRAM PUF and produces a 128-bit key.
- The host sends encrypted weights. They are decrypted with Ascon-AEAD128 and written into the Weight
  SRAM. If the final tag check fails, all weights are cleared to 0 (zeroize) and computing cannot
  start.
- The key never leaves the chip.

## Architecture

**Where the truth lives.** The architecture changes week to week; this README is only a summary.

- [docs/cim-chip-guide/](docs/cim-chip-guide/): the team website, with every block's tasks, interface
  signals, owners and current status. Open `index.html`; no server is needed.
- [docs/architecture/](docs/architecture/): the block hardware drawings. Where a drawing conflicts with
  `blocks/*.js`, the block file wins.
- Arithmetic reference: `mac()` in `docs/cim-chip-guide/site/model.js`. Testbenches compare against it.

Datapath: raw256 (AND) → inverting Group MUX128 → sixteen NAND bytes → CCU; result = A − 4080.

| # | Block | Owner |
|---|---|---|
| 01 | Serial host interface | Jiawei |
| 02 | Configuration and status registers | Jiawei |
| 03 | Controller | Jiawei |
| 04 | Address generator (AGU) | Jiawei |
| 05 | Input ping-pong buffer | Jiawei |
| 06 | Formatter | Jiawei |
| 07 | CIM interface | Ana |
| 08 | WL drivers, phase sequencing and memory periphery (`periph_ctrl`) | Irene, Hans |
| 09 | Weight SRAM 32 × 16 (8T FBC, PUF at power-up) | Alex |
| 10 | DAMEM 16 × 16 | Irene |
| — | Group MUX 128 × 2:1 | Irene, Ana |
| 11 | CCU | Ana |
| 12 | DOMEM 16 × 16 | Hans |
| 13 | Post-processing | Jiawei |
| 14 | Output ping-pong buffer | Jiawei |
| 15 | Padframe, clock, reset, power and test | Hans |
| — | PUF control and key, ASCON decryption | Alex |

## Status (2026-11-18)

The guide has each block's detailed status. The repo currently holds:

| Block | RTL | Testbench / scripts | Report |
|---|---|---|---|
| 07 CIM interface | `rtl/cim_if.v` | `tb/cim_if/`, `scripts/cim_if/` | [reports/cim_if/](reports/cim_if/) |
| 08 periph_ctrl | `rtl/periph_ctrl.v` | `tb/periph_ctrl/`, `scripts/periph_ctrl/` | [reports/periph_ctrl/](reports/periph_ctrl/) |
| 11 CCU | `rtl/ccu.v` | `tb/ccu/`, `scripts/ccu/` | [reports/ccu/](reports/ccu/) |
| Group MUX | (custom circuit) | — | [reports/group_mux/](reports/group_mux/) |
| 09 Weight SRAM | (custom circuit) | `scripts/weight_sram/` | [reports/weight_sram/](reports/weight_sram/) |
| 12 DOMEM | (custom circuit) | — | [reports/domem/](reports/domem/) |
| SRAM-PUF cell (single-cell simulation) | (custom circuit) | `scripts/puf/` | [reports/puf/](reports/puf/) |
| PUF + ASCON | `rtl/puf_ascon_top.v` | — | [reports/puf_ascon_top/](reports/puf_ascon_top/) |
| Memory AMS integration | `periph_ctrl` + transistor-level 09 / 10 / Group MUX / 12 | `tb/periph_ctrl/ams/` | [reports/tb_mem_ams/](reports/tb_mem_ams/) |

Cadence views of the custom circuits live in each member's Cadence library on EECG, not in git.

Schedule (from the course outline; see
[docs/requirements/final-project.md](docs/requirements/final-project.md); course announcements
override it):

| Date | Milestone |
|---|---|
| 11/20 | First presentation, complete schematic |
| 11/27 | Cell layout |
| about 12/4 (tentative) | Complete layout and padframe, second presentation |
| about 12/22 (tentative) | Final report, full-chip DRC + LVS |

## How to run

- **Team website**: double-click `docs/cim-chip-guide/index.html`. After changing anything in
  `docs/cim-chip-guide/`, run `node tools/check.js` in that folder; it must pass.
- **Digital blocks**: each block's testbench is in `tb/<block>/` and its synthesis scripts are in
  `scripts/<block>/`. The commands are in each block's report.
- **Memory AMS simulation**: the steps are in `tb/periph_ctrl/ams/README.md`. Pack it on Windows with
  `scripts/periph_ctrl/pack_ams.sh`, copy it to UG, and build the testbench in Virtuoso. Without
  Virtuoso, the plain-Verilog version (`tb_mem_ams_digital`) runs in Questa or xrun.
- **Architecture drawings**: edit `docs/architecture/<block>/render.cjs`, run `node render.cjs` (needs
  `sharp`), then run `node tools/sync-arch.js` in `docs/cim-chip-guide/`.

## Working together

- Each block's owner is the `owner` field in `docs/cim-chip-guide/blocks/<block>.js`. Ask the owner
  before changing another owner's block file, drawing or RTL.
- Push straight to `main`: fetch first, and rebase if `main` has moved. Stage specific files, not
  `git add -A`.
- **Never commit sensitive data**:
  - TSMC / PDK material: model files, the insides of standard cells or PDK cells, Calibre reports,
    layout screenshots of TSMC cells;
  - personal data: account names, home-directory paths, email addresses;
  - raw simulator output with paths: netlists, `psf/`, full logs.

  Crop the path out of the status bar in screenshots.

## Directory layout

| Path | Contents |
|---|---|
| `README.md` | Project, architecture, status, how to run (this file) |
| `docs/cim-chip-guide/` | Team website: one `blocks/<block>.js` per block |
| `docs/architecture/` | Block hardware drawings (PNG, SVG and the `render.cjs` that draws them) |
| `docs/requirements/` | Final-project requirement map and schedule |
| `docs/discussion/`, `docs/paper/`, `docs/floorplan/` | Topic-selection discussion, reference papers, floorplan drafts |
| `rtl/` | Synthesizable RTL: `cim_if.v`, `periph_ctrl.v`, `ccu.v`, `puf_ascon_top.v` |
| `tb/` | Testbenches, test data, reference models (one folder per block; `tb/periph_ctrl/ams/` is the AMS integration) |
| `scripts/` | Simulation, synthesis and packing scripts (one folder per block) |
| `constraints/` | SDC and other design constraints |
| `models/` | Behavioural memory models (planned) |
| `custom/` | Material for the custom circuits |
| `physical/` | Physical integration settings and the macro views that may be stored |
| `sw/` | Register definitions, examples or drivers |
| `reports/` | Selected verification results and write-ups per block, not every raw output |
