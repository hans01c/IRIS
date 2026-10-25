# Block integration and implementation workflow

October 25, 2026. **Engineering plan, not completed implementation or proven timing.** This follows the embedded `without_security.docx` picture: same existing block positions,colours and connections; gray N1/N2 are the previously discussed boundary functions. Confirmed scale: DAMEM16x16,DOMEM16x16,one CCU. Numeric mapping and Weight SRAM capacity remain proposals.

[Workflow drawing](diagrams/implementation-workflow.svg) · [Editable drawing](diagrams/implementation-workflow.drawio) · [PNG](diagrams/implementation-workflow.png) · [Detailed signal specification](block-build-structure.md).

![Implementation workflow in the original block arrangement](diagrams/implementation-workflow.svg)

**Reading the drawing:** green=data,blue=AGU address/timing and the original old-sum readback,red=control,black=status/events/host I/O. BUILD/TEST/JOIN/PASS inside a block describes work to perform and its acceptance check;it does not claim that work has passed. W1–W7 annotate the operating sequence. The physical layout/floorplan must later be estimated separately.

## 1. Operating workflow: how the existing blocks work together

| Step | Blocks and handoff,following original paths | What must be implemented | Condition to advance / main failure to prevent |
|---|---|---|---|
| **W1: Reset and configure** | Testbench→B01 Serial Interface→B02 Config/Status→B03 Controller;B03→B04 AGU | Fixed-frame single-clock RX/TX,config registers,status readback,reset and job-state checks. Define words/endianness before writing modules. | Status reads work after reset;invalid/partial commands do not start compute. Configuration is fixed during a running job. START compute is accepted after W2/W3 readiness. |
| **W2: Load weights** | Green B01→B09 Weight SRAM;red/blue requests follow B03/B04→B07 CIM Interface→B08 Periphery→B09 | Host word assembler;one write request at a time;row decode,write drivers and real write timing. Weight payload does not pass through the activation buffer. | Acknowledge each accepted write only after physical completion/recovery. Mark required weight rows loaded only when all complete. Reject compute/write conflicts. |
| **W3: Load activations** | B01→B05 Input Buffer→B06 Formatter→B07→B10 DAMEM;B08 performs its physical write | Register-bank ownership,byte-to-row packing,row sequencer and DAMEM load timing. Proposed row contains two8-bit activation values for one element. | Distinguish input-bank-full from DAMEM-loaded. All16 array rows must be written successfully before compute. No activation writes during evaluation. |
| **W4: Multiply and accumulate** | B09 weight-plane read→B10 NAND products→gray N1/B11 capture→B12 CCU;B03/B04/B07/B08 coordinate | Hold selected16 weight bits;select one activation column;allow loaded compute path to settle;capture16 products;reduce/shift/add/subtract into32-bit accumulator. | Capture precedes consumption. `mac_fire` occurs once per accepted vector;only then advance p/q and count an update. Stalls cannot repeat arithmetic. |
| **W5: Save or continue sums** | B12→gray N2/B13→B14 DOMEM;blue B14→N2→B12 supplies old sums when needed | Paired16-bit write/read sequencing,slot address generation,completion/error handling and valid-slot bookkeeping. FIRST clears the accumulator;CONTINUE loads a valid old sum before W4. | Finish the last accumulator update before save. Hold result through low/high writes. Commit only after both finish;prohibit reads of half-written slots. Repeat W4/W5 for all outputs/chunks. |
| **W6: Final postprocessing** | Completed B14 sum→N2→B07 result-return channel→B15 Postprocess→B16 Output Buffer | Final-sum reads,bias/ReLU/defined shift/saturation and output write indexing. B07's activation and result-return paths are separate. | LAST must be true and all required final slots committed. No partial sum or incoming activation row may enter postprocessing. |
| **W7: Publish,read results,status** | B16→B01→MISO;B16 ready→B03→B02/DONE_IRQ;B12 events→B02 counters→B01 readback | Output-bank publication,byte readback,DONE/status synchronization,counter clear/run/snapshot and readout. | Publish only a complete bank. Values match reference;DONE and counter snapshot describe that same completed command. No floating support/counter box. |

The simplest host pacing is **one word transaction,then wait/poll its completion before the next payload**. Busy/completion can be read back over the existing serial interface;do not invent an unconnected ready pad. Define that transaction protocol explicitly and test it. This sacrifices overlap but avoids an unplanned deep FIFO or silent dropped words.

### W4,expanded: the critical integration boundary

1. Controller asks for Weight SRAM row8j+q using AGU address;B07/B08 return a completed read.
2. Hold the selected16-bit weight plane and p/q/slot metadata. Select DAMEM column8g+p.
3. Periphery permits the characterized compute/restore/select interval. Do not assume the independent NAND path follows ordinary bitline-read timing.
4. N1 captures16 usable product bits. If the output is NAND-polarity,apply the verified interpretation/restoration before arithmetic.
5. On a subsequent consumption edge,the CCU computes count0…16 (5bits),extends it before shifting,and adds/subtracts the correct contribution. For proposed unsigned8 activations/signed8 weights,q7 is negative.
6. `mac_fire` increments the update counter and advances the logical bit indices once. Repeat64 accepted updates per dot product;this does not mean64 total clocks.

An existing macro capture register can be N1;do not instantiate a duplicate bank. The accumulator itself holds the result during writeback;N2 is primarily sequencing/assembly,not a mandatory duplicate full output register.

## 2. Build workflow: what to implement in each original block

Implement and check local functions first,then join the indicated neighbour. File/module names below are proposed deliverables,not claims those files already exist.

| Original block / implementation | Build and verify locally | Join to / required evidence before integration |
|---|---|---|
| **B01 Serial Interface — Verilog** | RX shift register,bit counter,frame decoder,TX shift register;testbench sends known commands,aborted frames and delayed payloads. | First B02 write/read loop;then weight/input streams and output readback. Match exact frame/clock setup/hold contract;do not assume standard SPI. |
| **B02 Config/Status — Verilog** | Settings/status registers and proposed elapsed32/update16 counters. Verify reset,locked settings,per-command clear and final snapshot. | B03 control/events,B12 `mac_fire`,B01 readback. Testbench independently counts accepted updates and elapsed edges. |
| **B03 Controller — Verilog** | One-clock FSM and one-outstanding-operation bookkeeping;stimulate it with deliberately delayed/error responses before attaching circuitry. | B04 and B07 first;then CCU/bridge and buffers. Demonstrate one complete command plus safe wait/error/reset behaviour. |
| **B04 AGU — Verilog** | Address and p/q/g/j/slot counters,with enables rather than unconditional clock increments. | B03 acceptance/completion events→B07/N1 and buffer indices. Check first,last and every row/slot mapping with recognizable data. |
| **B09 Weight SRAM — Virtuoso/Spectre/custom layout** | Choose exact cell and capacity. Verify one cell and a loaded column;add row decoder,precharge/sense/write circuitry;tile the chosen array. | B08 physical operation→B07 read response and16 weight broadcasts to B10. Verify read/write under declared loads/corners and array routing;cell/tile DRC/LVS before full replication. |
| **B10 DAMEM — Virtuoso/Spectre/custom layout** | Existing9T NAND cell:storage read/write,all four bit-product inputs,output polarity and retention during compute. Build a small tile before16x16. | B08 load/evaluate control,B09 row weight drive,N1 product selection. Prove loaded compute settling and no storage disturbance;each active cell output has a valid routed destination. |
| **B08 WL/Pulse Periphery — custom circuitry plus bounded local sequencing** | Decode/drive/sense/write paths for each array and required compute/capture control. Determine timing from actual cells/loading. | B07 logical request→physical action→completed response. Provide interface waveforms and capture/recovery windows;not an unexplained ideal pulse generator. |
| **Gray N1 — array-edge selection/restoration + capture RTL/circuit** | Select required16 bits,verify polarity,hold response and metadata through a stall. | B10→B12 with no duplicate consumption. Check capture setup/hold,drive/load and any added mux path. Reuse existing functionality where available. |
| **B12 CCU — Verilog/synthesis** |16-input reduction,significance/shift,32-bit add/subtract/accumulator;test clear,seed,hold and signed boundary cases against reference. | First model-generated products;then N1;then N2 old-sum/writeback. One full dot product must match before doing all eight slots. |
| **Gray N2 — Verilog,possibly inside B07** | Serialize32-bit sum into low/high16-bit operations;assemble reads;hold slot/client ownership and track incomplete writes. | B12 result/seed,B14 memory service,B15/host reads. Delay each half independently;reset between halves must invalidate the slot rather than expose corrupted data. |
| **B14 DOMEM — Virtuoso/Spectre/custom layout** | Verify chosen8T cell's actual port behaviour,read/write periphery and small array,then16x16. | B08 physical timing and N2 paired-word protocol. Read back saved signed raw sums exactly;define idle levels for unused ports. Do not infer ports merely from “8T.” |
| **B05 Input Buffer — Verilog registers** | Two banks,byte write/read counters,ownership and full/consumed flags. Start without concurrent loading/compute. | B01 fills one complete bank;B06 consumes it. Verify no stale/partial bank is read or unread data overwritten. Retaining two banks still costs their full area. |
| **B06 Formatter — Verilog** | Fixed-format byte packing/row ordering;test row and column identity patterns. No configurable-precision engine needed initially. | B05→B07→B10. Each complete row has the intended bits;hold it until acceptance and track actual write completion separately. |
| **B07 CIM Interface — Verilog + timed behavioral macro models** | Hold request fields,serialize clients,delay response until modeled completion and distinguish activation-load/final-read channels. | B03/B04 first;then B08 characterized boundary,N2 and B15. No second request or early done while macro is busy. |
| **B15 Postprocess — Verilog/synthesis** | Implement the agreed bias/ReLU/shift/clip formula and numeric extension;test negative,zero,maximum and saturation cases. | N2/B07 final sum→B16. Match reference postprocessing and prove no enable on non-LAST partial sums. |
| **B16 Output Buffer — Verilog registers** | Two output banks,write index,complete-bank publication and host read ownership. | B15→B01;ready→B03. Final bytes,publication,status and DONE must agree. |
| **Original padframe/clock/reset/test** | Inspect provided pad cells and dimensions early;budget pins/core area;define clock/reset/test and supply domains. | Integrate real custom/synthesized views under the same hierarchy. Final pin/net names,power/clock connections,DRC/LVS and timing evidence must close. A scan mux alone is not a verified scan chain. |

Custom artifacts belong in approved project locations and repository-safe exports under `custom/`/`physical/`;RTL under `rtl/`,behavioral models under `models/`,reference/tests under `tb/`,selected evidence under `reports/`. Do not commit NDA PDK data. These folder roles reflect existing repository organization. No remote directory authorization is implied by this plan.

## 3. Integration gates: implementation order that limits rework

| Gate | Work in the smallest useful scope | Advance only when | Feasibility benefit |
|---|---|---|---|
| **G0: Freeze one contract** | Pick Weight SRAM size/cell,one operand format/packing,host word format and required raw outputs. Inspect pad library/pin budget now. Write a direct-arithmetic reference and macro port contract. | All owners agree on addresses,widths,polarity/valid conventions,ownership and expected example data. | Avoids incompatible blocks and physically impossible top-level assumptions. The current documents are drafts,not that agreement. |
| **G1A: Custom feasibility** | Weight,DAMEM,DOMEM single cells→loaded columns/small tiles plus required periphery. Begin cell layout/DRC/LVS alongside simulations. | Correct memory/product operations,credible loaded timing,repeatable cell/tile verification. | Finds the highest-risk problem before completing large arrays. Full-array wiring/PVT/PEX remain later work. |
| **G1B: Digital feasibility** | In parallel,reference model,behavioral arrays,B07/N1/N2 and one CCU. Testbench drives the internal contract initially. | A single dot product and paired-word save/read pass with variable latency/stalls. | Digital progress does not wait for full custom layout. Internal testbench drive is a verification harness,not a new on-chip bypass. |
| **G2: Core job** | B03/B04 + behavioral memories + N1/CCU/N2. Start one slot,then all eight proposed slots and optional continuation. | Raw sums match reference;no lost/duplicate operations;reset/errors do not publish half results. | Isolates arithmetic/mapping/handshake faults before serial and postprocess complexity. |
| **G3: Original end-to-end path** | Add real B01/B02→buffers/formatter,final B15/B16 and connected counters. Preserve every original block. | One serially loaded job returns exact raw/final values with correct status/DONE and counter readback. | Gives an explainable complete architecture before adding overlap/extra modes. |
| **G4: Characterized custom integration** | Finish arrays/periphery,replace behavioral boundaries with real views or documented characterized timing models;check representative transistor-level boundaries and integrated operation. | Loaded/PVT timing supports selected clock;custom and digital interfaces agree;actual custom hierarchy is verified. | A correct behavioral simulation is not mistaken for a completed CIM chip. Use AMS only if configured/available;separate simulations still need explicit boundary-consistency evidence. |
| **G5: Physical closure** | Synthesize/P&R digital logic,integrate hard macros and padframe,power/clock/reset/test routes;run hierarchical and whole-chip verification. | Complete-chip DRC/LVS and declared timing/functional evidence;achieved specs compared with targets. | Satisfies the full-chip methodology goal. Plan this early;do not leave first top-level integration until final reporting. |

G1A and G1B are parallel **team workstreams**,not instructions to launch agents. Start an early top-level shell and floorplan at G0/G1;G4/G5 refer to closure,not the first attempt to connect the chip.

## 4. Feasibility decisions for a part-time team

- **Highest uncertainty:** custom memory stability,9T compute path,output routing,sense/write periphery and extraction. Reducing CCUs does not eliminate these tasks. If G1A cannot demonstrate a credible tile,revise the cell/periphery/scope explicitly before adding wrapper features.
- **Use the small digital path first:** one CCU,one outstanding transaction,fixed precision and sequential transfers. This reduces verification/scheduling complexity;it is not proof of timing closure or a smaller physical ping-pong buffer.
- **Keep the original blocks but implement their smallest defined function:** formatter packs bits;CIM interface holds/acknowledges requests;postprocess uses one fixed formula;AGU supports the agreed loops. No APB,CPU,security engine or autonomous DMA is added by this workflow.
- **Weight size:** team guide32x16 holds512working-set bits for4channels×16elements×8bits. Original picture64x32 holds2048bits. The smaller choice reduces bitcells by75%,not necessarily macro/chip area by75%;it must be selected before full custom array replication. Existing verified cell work may be worth retaining even if its capacity shrinks.
- **PUF:** no-security flow does not require a PUF stage. If later restored,the same feedback-cut Weight SRAM can be evaluated at boot then overwritten with weights;key reconstruction/retention is separate work. Do not silently add it to W1 or assume enough raw entropy from array size.
- **Timing/performance:**512 accepted updates for eight proposed16-element outputs is arithmetic work,not elapsed cycles. Measure accepted operations,macro waits,serial transfer cost and achieved loaded timing separately. Choose clock only after maximum/minimum paths and custom timing are credible.
- **Completion priority:** get one real compute path,all original block interfaces and full-chip verification working before simultaneous ping-pong overlap,extra precisions or optional CPU functions. No guaranteed completion time follows from this plan;weekly availability and existing cell progress are unknown.

## 5. Concrete evidence to keep for every handoff

For each joined boundary,save a waveform showing request/data/address,acceptance,physical or modeled wait,response/data,consumption and returned status. Include an inserted wait so a false same-cycle assumption becomes visible. For custom boundaries,record supply,load,device corner,stimulus,capture/recovery interval and extracted versus schematic view. For final results,save the exact input/weight file,reference output,raw DOMEM words and host-returned bytes.

Counter proof is part of integration: independently count testbench `mac_fire` events and elapsed edges;compare to B02 readback through B01. Exclude aborted transactions from completed-update count. Define command/pass versus multi-pass job scope before presenting latency.

## 6. Sources and claim boundaries

- **Original workflow/layout:** course `without_security.docx` embedded diagram and§§2–8,10;no stable DOCX page numbering.
- **Paper circuitry:** `getPDF.jsp.pdf` §II-A/B/C journal1502/PDF3,Figs.3–6 journal1503/PDF4,§III-B/Fig.8 journal1503–1504/PDF4–5. Do not apply its vector-CPU timing blindly to independent DAMEM product output.
- **Course benchmark:** `Final+Project.pdf` §5.2 pp.4–5 requires quantitative interfaces/system response;§§5.3–5.4 p.5 require circuit simulations and integrated hierarchy;§§5.5–5.7 pp.5–6 require layouts,padframe and final DRC/LVS.
- **Digital-flow precedent:** `ECE1388_Project3_2026.pdf` §1 p.1 and§§2–3 pp.1–2:RTL/testbench,synthesis,physical checks,timing and netlist verification. Its1ns and arithmetic-operator restrictions are specific to Project3,not imported here.
- **Weight-source conflict:** repo `docs/discussion/cim-chip-guide/blocks/weight-sram.js` lines8–28,51–66 versus DOCX figure.
- **Engineering inference:** W1–W7 sequencing,G0–G5 gates,artifact suggestions and feasibility choices are this plan. No RTL,circuit,layout,timing or power result was generated by writing it.

## 7. Manual review/edit version

Open the original DOCX picture beside the workflow SVG. Match each existing block's location and colour;new N1/N2 stay gray. Trace W1 through W7 and identify both the outgoing work and returning completion for each step. Review the per-block table to assign actual owners and artifacts.

For visual editing,open `diagrams/implementation-workflow.drawio` in a compatible editor,edit blocks in place,save and export SVG/PNG. For source-controlled regeneration,edit `implementation-overlay.json` (work descriptions/phase labels) or the shared `proposal-layout.json` (geometry/connections),save,then run `node docs/architecture/render-proposal-layout.cjs --implementation` from the checkout. Regeneration overwrites the generated drawio;preserve separately edited revisions first. No external editor,Cadence session,remote tool flow or publication was operated for this plan.
