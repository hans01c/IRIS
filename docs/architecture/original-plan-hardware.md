# Original-plan hardware: SRAM units, interfaces and infrastructure

October 25, 2026. Current review view. Irene requests **only the original `without_security.docx` blocks**, with her confirmed 16×16 DAMEM, 16×16 DOMEM and one CCU. The previous separate gray N1/N2 blocks are withdrawn from this view. Subsequent user decisions fixWeight SRAM32×16,U8/S8/S32,16terms andeightresults;current per-component details are in [blocks/README.md](blocks/README.md). This is a planning schematic, not verified RTL, transistor sizing or measured timing.

- [Whole-system diagram](diagrams/original-blocks-hardware.svg), [PNG](diagrams/original-blocks-hardware.png), [editable drawio](diagrams/original-blocks-hardware.drawio).
- [Existing memory internals and clock connections](diagrams/original-memory-internals.svg), [PNG](diagrams/original-memory-internals.png).

![Existing memories and infrastructure](diagrams/original-memory-internals.svg)

## 1. What “the SRAM unit” means

There are three distinct arrays. Weight SRAM, DAMEM and DOMEM are all SRAM-based, but have different purposes and cell interfaces. Input/output ping-pong banks are flip-flop/register storage, not additional custom SRAMs. An SRAM macro is more than the grid of cells: it also needs its decoder, line drivers, read/write circuits and timing connections. Drawing these inside the existing blocks is an expansion of the proposal, not a new top-level subsystem.

| Existing unit | What is stored / computed | Logical inputs | Logical outputs |
|---|---|---|---|
| Weight SRAM | Model weights; ordinary read/write operation | Host weight word, row address, read/write request and physical timing | Selected stored weight bits to DAMEM |
| DAMEM16×16 | 256 activation bits; one-bit NAND operation with externally supplied weight bits | Activation write row16, row address4, write control, selected weight bits, compute timing | 256 independent raw per-cell NAND nodes, following paper§II-A; grouping into the single CCU is unresolved |
| DOMEM16×16 | 256 bits of partial/final accumulated results; no addition inside the SRAM | Write word16, logical read/write addresses4, read/write timing | Read word16 to the CCU for continuation or to final postprocessing |

`[15:0]` denotes a16-bit bus; an enable without a range is one bit. These are proposed logical names/widths derived from array dimensions. Physical pulse polarity, number of phases and transistor pins require a cell-level specification.

### Weight SRAM: array and periphery

The DOCX picture originally specifies64×32 with8T cells. **The user now selects32×16**,matching the team's capacity proposal and the complete512-bit weight working set. Normal logical ports are address5,write-data16 andread-data16. Internally it needs a5→32 row decoder,wordline drivers,16 write-driver channels,read precharge/sense circuitry and read capture/output drive.

The team guide proposes a feedback-cut8T cell for startup PUF reuse,but selecting its32×16 capacity does not restore security or establish its transistor topology as verified. Keep ordinary weight loading/inference;exact8T cell choice,feedback handling and timing remain for the Weight SRAM block review.

### DAMEM: 6T storage plus3T NAND

The paper's9T cell uses a conventional6T SRAM storage portion and a3T NAND compute path. The6T portion contains two cross-coupled CMOS inverters and two access transistors. The access devices connect the stored state to the write bitlines when the write wordline is enabled. The extra compute path combines a stored activation bit with a supplied weight bit and exposes its NAND output separately from the ordinary bitline.

For the16×16 array, use16 rows and16 storage bits per row:4-bit row address,4→16 write decoder,16 write-driver channels and the associated wordline/bitline wiring. Activation writes change the stored data; applying weight bits for inference must leave the activation storage unchanged. The existing WL/periphery unit supplies weight-line drive and any required compute timing. Its internal latches/buffers hold and drive weights if the selected implementation needs them; no separate new top-level capture unit is mandated.

**DOUT source conflict:** the DOCX picture says “one DOUT per column,” but its§5 describes dedicated DOUT paths and the paper§II-A/Fig.3 explicitly specifies one output per cell. A16×16 paper-style array therefore has256 distinct raw output nodes. They must not be shorted into16 ordinary digital column wires. The document does not settle how these nodes are grouped/selected into one CCU. Implement any required grouping within the existing DAMEM edge/CCU boundary after agreeing the arithmetic schedule. Removing an extra box does not resolve this electrical/interface question. Also, a raw NAND bit needs the agreed inversion/correction before it represents a positive one-bit product; no extra multiplier is needed.

The plan does not establish the exact3T implementation, precharge requirement, device sizes, output-load limit or timing window. Choose and simulate the actual cell; do not assume every NAND output is clocked or always valid.

### DOMEM: result storage and readback

The DOCX proposes8T dual-port SRAM. For16 rows of16 bits, use4-bit row addresses,16-bit write/read words, decoding, write drivers, read precharge/sensing and latch/buffer circuitry inside the existing macro/periphery. The team guide describes one write port and one read port; the paper Fig.4(b) depicts a two-port cell with two wordlines and bitline pairs. Those descriptions do not by themselves establish identical transistor topology. Confirm the cell and port permissions before drawing the transistor schematic or assuming simultaneous same-address behaviour.

The proposal already uses32-bit accumulation. With the confirmed16-bit DOMEM row width, one32-bit sum occupies two rows. Existing CCU/CIM Interface sequencing can send the low half and high half as two writes, and assemble two reads for continuation. Hold the CCU accumulator until both writes complete; expose a final sum only after both halves are available. These are internal implementation responsibilities, not a separate word-bridge unit. The precise half-select/capture circuitry remains to be drawn inside the existing blocks. Initially serialize operations and avoid same-address read/write collisions; dual-port capability does not require overlapping clients.

## 2. All other original units: inputs and outputs

Exact framing, buffer depths, operand precision and index encodings are not fully fixed by the DOCX. The following records the required connections without inventing those values.

| Existing block | Inputs | Outputs / responsibility |
|---|---|---|
| Single-clock serial host interface | CLK,RST_N,CS_N,MOSI,TEST/SCAN; result/status data | MISO; configuration operations; plaintext weight words; activation data. Uses the system clock, not separate SPI SCLK. |
| Config/status register file | Host reads/writes; controller status and count events | START/mode/settings; status/counter readback. Contains the counters already present in the plan. |
| Accelerator controller | START/settings; buffer readiness; memory/arithmetic completion; error | Load/compute/postprocess commands; bank ownership; counter control; BUSY,DONE,ERROR,DONE/IRQ. |
| AGU | Controller start/mode/advance and configuration | Weight/DAMEM/DOMEM addresses, buffer indices and loop/bit indices. Sends array addresses through CIM Interface. |
| Input ping-pong buffer | Host activations, write index and bank control | Selected complete bank data to formatter; readiness/ownership status. Register implementation. |
| Serializer/formatter | Selected input-bank data, address/bit index and enable | Activation write/bit-stream format and validity to CIM Interface. Format must match how DAMEM stores activations. |
| CIM Interface | Controller operation, AGU addresses, payloads, memory status/readback | Stable logical array commands/data and address fields; completion/error to controller; final result to postprocess. Handles word sequencing with CCU; does not generate raw analog pulse shapes. |
| WL Drivers & Pulse Generator | System CLK, high-level operation/target, addresses and data-drive requirements | Array-specific decode/WL, precharge, write, sense/latch and compute timing. Drives all three memories as required. |
| CCU×1 | DAMEM outputs, significance/control, optional old DOMEM sum | Reduction and shift accumulation;32-bit sum; update/completion events. Input grouping and polarity remain open. Holds output during writes. |
| Bias/ReLU/requantization | Completed sum only, bias/scale and controller enable | Formatted final output and validity. No partial-sum accumulation here. |
| Output ping-pong buffer | Final data, indices and bank controls | Completed data to serial interface; output-ready to controller. Register implementation. |

## 3. Clock, reset, power, pads and test

- **CLK:** supplied externally through the existing CLK pad. It clocks the serial interface, configuration/status, controller, AGU, register banks, formatter, CIM Interface, CCU registers and postprocess. It also triggers the existing memory timing periphery. No PLL, oscillator, extra clock domain or separate serial clock is specified by this plan. Physical clock-tree buffers distribute this net; they are implementation of the existing connection.
- **Memory timing:** SRAM cells are not edge-triggered flip-flops. Their wordlines/bitlines respond to controlled read/write/compute pulses. Controller→CIM Interface→WL/pulse periphery→memory is the required hierarchy. PRE,WE,SAE and latch controls must be separately qualified for each target/operation. A shared system clock does not imply identical pulse widths or valid windows for all memories.
- **RST_N:** returns control to IDLE, clears completion/counters as specified, resets ownership/valid state and selected datapath state. It does not automatically erase SRAM cells. Disable unintended operations during reset and explicitly load memory before use. Reset assertion/release timing is not specified by the DOCX and remains an implementation decision.
- **DONE/IRQ:** controller output through the existing output pad after final output publication, not a free-running clock or direct SRAM signal.
- **TEST/SCAN:** existing top-level selection inside the host interface. Normal mode uses MOSI/MISO for commands/results; scan mode uses them for scan-in/out, with the same CLK shifting selected digital state. Detailed chain coverage is not specified; SRAM testing still needs actual memory operations.
- **Power/ESD/pads:** the proposal carries separate nominal1.0V CIM and digital rails plus the I/O supply. It does not request a voltage regulator or voltage-scaling subsystem. Equal nominal core voltages avoid a baseline core-to-core level-shifter requirement, but actual I/O/core pad interfaces and supply legality still depend on the selected PDK/pads.

## 4. What is established versus unfinished

Established by the proposal: the original unit list, ordinary weight loading, NAND-based DAMEM, CCU↔DOMEM accumulation, final-only postprocess, register ping-pong banks, one clock and the physical/test pad signals. User-confirmed overrides:16×16 DAMEM,16×16 DOMEM,one CCU,no added top-level units.

Still unfinished: Weight SRAM cell choice (capacity32×16 is now agreed); exact DOMEM8T topology; per-cell DOUT grouping/polarity into one CCU; operand format; internal32↔16 word sequencing; transistor dimensions and loading; pulse widths/order; clock/reset timing; serial protocol and scan details. These require design decisions and circuit/RTL verification. This reread does not establish a complete electrical design or achievable frequency.

## 5. Reproduce and review

Executed locally: source extraction, diagram generation, XML/geometry/link checks and visual inspection. No Cadence, RTL, DRC/LVS, timing or power simulation was run.

Commands in the team checkout:

```sh
node docs/architecture/render-proposal-layout.cjs --baseline
node docs/architecture/render-memory-internals.cjs
```

Manual version: open `without_security.docx` in Word; inspect its embedded picture and§§2–8. Open the linked whole-system and memory SVGs in a browser. Compare the14 original functional units and pad row, confirm that no N1/N2 blocks remain, trace Weight→DAMEM→CCU↔DOMEM and final-only readout, then trace CLK/reset/test against§8. For visual editing in diagrams.net, use File→Open From→Device, choose `original-blocks-hardware.drawio`, select a block and edit its label, then File→Save As to preserve a separate revision. No manual GUI/EDA actions were performed; this is the supplied repetition procedure.

## Sources

- [`without_security.docx`](</Users/ireneli/Library/Mobile Documents/com~apple~CloudDocs/School/Ece1388/without_security.docx>), embedded diagram and§§2–5,6–8,10. DOCX has no stable source page numbering; numbered sections identify the passages.
- [`getPDF.jsp.pdf`](</Users/ireneli/Library/Mobile Documents/com~apple~CloudDocs/School/Ece1388/getPDF.jsp.pdf>),§II-A–C, journal1502/PDFp.3;Figs.3–4, journal1503/PDFp.4. Fig.6 is a vector-CPU-mode sequence and does not establish our DNN timing schedule.
- Team guide: [`weight-sram.js`](../discussion/cim-chip-guide/blocks/weight-sram.js),description/tasks/open questions; [`damem.js`](../discussion/cim-chip-guide/blocks/damem.js),tasks/ports; [`domem.js`](../discussion/cim-chip-guide/blocks/domem.js),tasks/ports; [`wl-driver.js`](../discussion/cim-chip-guide/blocks/wl-driver.js),latch/buffer tasks; [`pulse-gen.js`](../discussion/cim-chip-guide/blocks/pulse-gen.js),pulse-generation proposal. These are plans, not completed/characterized cells. The guide's separateSCLK/PUF/ASCON material does not override the no-security single-clock DOCX baseline.
