# docs/

[← IRIS overview](../README.md)

Specifications, drawings, slides and background material. The final results of the chip are in
[../reports/full_chip/](../reports/full_chip/); the overview is the [top-level README](../README.md).

| Folder | Contents |
|---|---|
| [cim-chip-guide/](cim-chip-guide/) | Team website: one page per block with its interface, tasks, owners and status, plus interactive walk-throughs of the block diagram and the controller. Open `index.html`; no server is needed |
| [architecture/](architecture/) | Block drawings: the whole-chip block diagram, the CIM overview and one folder per block |
| [images/](images/) | Figures of the top-level README and the script that draws them |
| [presentation/](presentation/) | Final and progress presentation slides (PDF) |
| [requirements/](requirements/) | Course requirement map: sources, requirements versus recommendations, schedule |
| [paper/](paper/) | The reference papers the design builds on |
| [archive/](archive/) | Material from before the architecture was fixed: topic-selection brief, first floorplan drafts |

## cim-chip-guide/

The website has 18 block pages. Details in [cim-chip-guide/README.md](cim-chip-guide/README.md).
Run these inside `cim-chip-guide/`:

| Command | What it does |
|---|---|
| `node tools/check.js` | Checks every block file and runs the model tests. Run it after every change; it must pass |
| `node tools/build.js` | Writes one shareable file, `dist/cim-guide.html` |
| `node tools/sync-arch.js` | Copies the SVGs from `architecture/` into `arch/` (run after a drawing changes) |

The arithmetic reference is `mac()` in [cim-chip-guide/site/model.js](cim-chip-guide/site/model.js);
the testbenches compare against it.

## architecture/

Each block folder holds a PNG, an SVG and the `render.cjs` that draws them. To change a drawing,
edit `render.cjs`, run `node render.cjs` (needs `sharp`; set `CIM_NODE_MODULES` to an existing
`node_modules` if it is not installed locally), then run `node tools/sync-arch.js` in
`cim-chip-guide/`. The drawings are design drafts, not verified circuits. Where a drawing conflicts
with the block page in `cim-chip-guide/blocks/`, the block page wins.

| Folder | What the drawing shows |
|---|---|
| [block-diagram](architecture/block-diagram/block-diagram.svg) | The whole chip: host interface, control, CIM interface, periphery, memories, CCU, security (drawn by `block-diagram.py`) |
| [cim-block-diagram](architecture/cim-block-diagram/cim-block-diagram.png) | CIM overview: inputs, outputs and controls of the CIM blocks |
| [01-serial](architecture/01-serial/01-serial.png) | Single-clock serial host interface, 8-bit byte protocol |
| [02-config-status](architecture/02-config-status/02-config-status.png) | Configuration, status and counters |
| [03-controller](architecture/03-controller/03-controller.png) † | Accelerator controller |
| [04-agu](architecture/04-agu/04-agu.png) † | Address generator (counters and registers) |
| [05-input-buffer](architecture/05-input-buffer/05-input-buffer.png) | Input ping-pong register buffer |
| [06-formatter](architecture/06-formatter/06-formatter.png) | Fixed 8-bit formatter: two byte registers and a three-state sequencer |
| [07-cim-interface](architecture/07-cim-interface/07-cim-interface.png) † | CIM interface: command, shared data, low word and control |
| [08-wl-driver](architecture/08-wl-driver/08-wl-driver.png) † | Clock-counted memory phase control, word-line and weight drivers |
| [09-weight-sram](architecture/09-weight-sram/09-weight-sram.png) | Weight SRAM 32 × 16 with 8T feedback-cut cells and local periphery |
| [10-damem](architecture/10-damem/10-damem.png) | DAMEM 16 × 16 and Group MUX: 256 raw outputs → 128, all eight activation bits per row in parallel |
| [11-ccu](architecture/11-ccu/11-ccu.png) | CCU: sixteen NAND bytes → word sum → 32-bit accumulation |
| [12-domem](architecture/12-domem/12-domem.png) | DOMEM 16 × 16: 8T cell, sequential writes and reads, paired 32-bit sums |
| [13-cim-top-complex](architecture/13-cim-top-complex/13-cim-top-complex.png) | Older wrapper interfaces; historical reference only |

† Partly superseded: these drawings still show older bit-serial loops or widths. The block pages in
`cim-chip-guide/blocks/` have the current interfaces.

## images/

`iris_dataflow` (how data moves through the chip) and `iris_mac` (one dot product, plane by plane)
are drawn by [images/render.cjs](images/render.cjs): `node render.cjs` writes the SVG and the PNG of
each. It uses `sharp` if it can load it and headless Chrome or Edge otherwise.

## paper/

- *A 65 nm General-Purpose Compute-in-Memory Processor Supporting Both General Programming and Deep
  Learning Tasks* (the base design of the CIM array and the adder).
- *A General-Purpose Compute-in-Memory Processor Combining CPU and Deep Learning with Elevated CPU
  Efficiency and Enhanced Data Locality*.
- *Digital In-Memory Compute for Machine Learning Applications With Input and Model Security* (the
  source of the 8T feedback-cut PUF cell).
