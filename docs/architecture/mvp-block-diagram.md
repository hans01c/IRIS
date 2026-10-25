# Editable MVP block diagram — proposal-aligned draft 2

**Superseded architecture drawing:** Irene subsequently requested no added hardware blocks. Use [original-plan-hardware.md](original-plan-hardware.md) for the current original-block system and SRAM/clock detail. N1/N2 and detailed numeric mapping below remain historical proposals, not accepted hardware.

October 25, 2026. **Review draft, not frozen RTL or proven timing.** Based on `without_security.docx`, adjusted to the user's16x16 DAMEM,16x16 DOMEM and one CCU. See [project context](project-context.md) and [course requirement map](../requirements/final-project.md).

For the block-by-block build structure with inputs,outputs and controller bits,read [block-build-structure.md](block-build-structure.md). It follows the original picture's grouping and distinguishes one-bit enables from addresses/data/state.

For actual hardware-symbol diagrams with named wires/bus widths,read [hardware-interface-diagram.md](hardware-interface-diagram.md). This is the clarified requested view;the earlier design-process flowchart did not match the user's intent.

For the block-by-block build/test/integration sequence,read [implementation-workflow.md](implementation-workflow.md). Its drawing preserves this same layout and annotates operating steps W1–W7.

The main drawing follows the embedded picture in `without_security.docx`: same relative placement, existing block colours and arrow conventions. Added functions are gray. Green=data; blue=AGU address/timing, plus the original blue DOMEM-to-CCU old-sum readback; red=control; black=status/interrupt/events and external host I/O as in the source. The source uses blue for that readback even though it is arithmetic data, so its label explicitly says old sum. No invisible edge stands in for a real status connection.

The maintained drawing source is fixed-position JSON; generated SVG/PNG and a drag-editable diagrams.net `.drawio` file are provided. Existing B01–B16 identifiers match the interface tables. Gray N1=B11 and gray N2=B13 are newly explicit boundary functions, not extra multipliers. The earlier rearranged Graphviz draft is superseded for architecture review.

## 1. Goal and limits

Compute raw integer dot products `S[g,j]=sum(A[g,k]*W[j,k])`, retain partial sums across optional chunks, optionally apply bias/ReLU/scaling, and return results. Demonstrate a real SRAM compute path and a complete hierarchical IC flow including padframe and DRC/LVS. DNN-only scope does not reproduce the paper's CPU-mode processor or its end-to-end latency improvement.

First implementation: sequential LOAD → COMPUTE → READBACK. Retain the proposed ping-pong storage organization, but defer simultaneous load/compute traffic until ownership/arbitration are verified. One outstanding memory/product transaction, no speculative issue and no multi-lane CCU.

No frequency, energy, area or pulse-width claim is made by this drawing. Feasibility depends especially on the custom SRAM cells, product-output routing and physical verification completing early. One CCU reduces arithmetic duplication; it does not remove the work of three memories and their periphery.

## 2. Original-layout system diagram

![Proposal-aligned system diagram](diagrams/proposal-aligned.svg)

Edit visually: [proposal-aligned.drawio](diagrams/proposal-aligned.drawio). Source geometry/labels/connections: [proposal-layout.json](diagrams/proposal-layout.json). [PNG preview](diagrams/proposal-aligned.png). The original block arrangement is preserved; missing activation-load, product, final-result, buffer-readback and counter/status paths are now explicit. The original ambiguous red DAMEM-to-DOMEM line is represented as periphery-to-DOMEM timing control. This is a functional diagram, not a transistor-level wiring schematic.

| ID / block | Inputs | Outputs and purpose | Implementation |
|---|---|---|---|
| B01 serial host interface | CLK,RST_N,CS_N,MOSI; status/readback bytes | MISO; decoded config operations and payload streams; accepts/results bytes one bit per clock | RTL, shared clock; explicitly not standard SPI |
| B02 config/status | Host config writes; controller/counter updates | START,job mode,bias/shift values; BUSY/DONE/ERROR and counter readback | RTL; settings locked during job |
| B03 controller | START,bank-valid,product/memory completion,error | Load/compute/continue/final/postprocess sequence, enables,bank ownership,DONE | RTL FSM |
| B04 AGU/loop state | Operation selection, accepted/completed events | Weight row[5:0],DAMEM/DOMEM row[3:0],column[3:0],p/q/g/j/slot,pass/final metadata | RTL; counters advance only on the defined event |
| B05 input ping-pong | Host activation bytes and write index | One complete selected tile to formatter; bank-ready/owned state | RTL; proposed2x256 data bits |
| B06 formatter/row loader | Two8-bit activation vectors and row index |16-bit DAMEM write row `{A[1,k],A[0,k]}`; stable until completed | RTL; no floating-point quantizer in first MVP |
| B07 CIM request interface | Controller/AGU operation,address,data | Held array requests; busy/completion/error returned | RTL; logical protocol boundary |
| B08 physical memory periphery | B07 enables/addresses; write values | Decodes,WLs,write drivers,ordinary-read sensing,capture enables and compute drive timing | CUSTOM; characterized separately per operation |
| B09 Weight SRAM | Host plane-row writes,physical row address[5:0],32-bit physical write word | Selected low16 weight-plane bits to DAMEM row broadcasts; upper16 unused in initial mapping | CUSTOM; retain original64x32 capacity pending explicit resize decision |
| B10 DAMEM |16-bit row writes,address[3:0],weight plane[15:0],compute controls | Independent cell-level NAND multiplication nodes | CUSTOM9T,16x16; stored activation data held during computation |
| B11 product selection/capture | DAMEM products,column[3:0],capture enable | Selected16-bit AND-equivalent product vector plus valid | Selection at array edge; capture can be RTL boundary flops; polarity/restoration must be verified |
| B12 CCU | Captured products,p/q metadata,clear/old-sum seed | Signed32 accumulator/raw result, held through writeback | RTL16-input reduction + shift/add/subtract + accumulator |
| B13 DOMEM bridge/arbiter | CCU result or CCU/post/raw read request,slot[2:0] | Serial16-bit commands to DOMEM; assembled32-bit read value; commit/error | RTL; part of memory service, not another compute unit |
| B14 DOMEM | Logical read/write,row[3:0],write_data[15:0],physical timing |16-bit read response; stores eight32-bit raw sums in paired rows | CUSTOM16x16; preserve proposed8T dual-port cell, service one logical operation at a time initially |
| B15 final postprocessing | Final raw sum[31:0],channel bias[31:0],shift[4:0] | One unsigned8 result; raw readback bypass available through B13 | RTL; final-only, fixed formula below |
| B16 output ping-pong | Eight postprocessed bytes,write index,bank ownership | Completed output bytes to host | RTL; proposed2x64 data bits |
| Counters/status, inside B02/B03 | CLK,RST_N,start_clear,run_enable,snapshot from B03;accepted_update from B12 | Elapsed[31:0],update_count[15:0] held in B02 for host reads;DONE_IRQ from B03 | Existing proposal function; not a separate floating support block |
| Original padframe/clock/reset/power/test | External supplies and signals | Legal on-chip signal levels,named global CLK/reset,test selection,DONE_IRQ pad | Original top pad row; provided/verified pad cells and integration |

`valid/ready` means the sender holds data stable until an acceptance edge. A physical memory request being accepted is **not** the same as a completed write/read. B07/B13 wait for a completion indication produced only after the operation's characterized timing and recovery are satisfied; no assumption of an existing self-timed SRAM done pin is made.

## 3. Concrete proposed mapping — review before freezing

These values make every bus quantitative; they are not all user-approved or paper specifications.

| Item | Draft choice |
|---|---|
| Numbers | Unsigned8 activation, signed8 weight, signed32 raw sum |
| Work per tile | Two input vectors g=0,1, each16 elements; four output channels j=0…3 |
| DAMEM | Cell[k,8g+p]=A[g,k][p]; row k0…15,activation bit p0…7 |
| Weight SRAM | Retain original64x32 physical array; rows8j+q0…31 store W[j,0…15][q] in low16 bits,high16 zero. Rows32…63 reserved. The earlier32x16 resize is unapproved. |
| Selected product |16 row results from column8g+p, paired with the corresponding16 weight bits |
| CCU reduction | Count0…16 needs5 bits; extend to signed32 before shifting by p+q |
| Signed weight plane | q7 subtracts count×2^(p+7); other q add count×2^(p+q) |
| DOMEM slot | s=4g+j; row2s=sum[15:0],row2s+1=sum[31:16] |
| First job |16 elements, clear accumulator for each slot; all eight slots produced |
| Optional continuation | Add another16-element chunk using valid old sums, supporting total N32; FIRST/CONTINUE and LAST are explicit |

One dot product requires64 accepted bit-plane arithmetic updates, giving512 for eight slots per16-element pass. **This is not512 elapsed cycles**: weight reads, setup/settle/capture, consumption, writes and stalls add time. The state machine may use multiple clocks per phase.

Host stimulus prepares transposed Weight SRAM plane rows; this avoids an unplanned on-chip weight-transpose engine. A physical32-bit weight word is sent low-byte-first,with unused high16 zero; DAMEM/DOMEM16-bit words use two bytes. B06 packs two activation bytes into one DAMEM row. During compute,p/q sequencing selects bit planes; a second streaming serializer does not independently overwrite stored activations. Keeping the original Weight SRAM capacity preserves the source configuration but costs more layout/verification than the unapproved resize; review that tradeoff explicitly.

Proposed numeric limits: N≤32; dot-product magnitude≤1,044,480 for these operand ranges, safely within signed32. Bias addition uses33-bit signed intermediates. A simple draft postprocess is `u8=clip((max(0,sign_extend33(raw)+sign_extend33(bias))) >> shift,0,255)`, shift0…31, with truncation after ReLU and no rounding. Four channel bias/shift settings are held fixed during a job. Different quantization semantics require a deliberate spec/model change.

## 4. Into and out of the CCU

In the main diagram, gray N1 captures selected product bits; gray N2 assembles/commits DOMEM words. Existing CCU and DOMEM retain their original positions. The original 32-bit accumulator can hold writeback data; gray N2 is sequencing/assembly rather than a compulsory additional full output-register bank.

### Into the CCU

1. Read/capture Weight SRAM row8j+q. Hold its16 weight bits stable.
2. Select DAMEM column8g+p and allow actual NAND/restoration/selection paths to settle. Ordinary SRAM bitline precharge is not automatically the product-path timing recipe.
3. Capture the16 selected products and assert their response valid. Hold p/q/slot stable with the operation.
4. On a later acceptance edge, CCU consumes the captured vector once. Compute5-bit count, signed32 significance, and add/subtract into the accumulator.
5. Advance p only after consumption; after all p, advance q/read the next weight plane. No second request while one remains outstanding.

FIRST seeds accumulator zero. CONTINUE first reads DOMEM row2s,then2s+1, waits for each complete response and loads `signed32({high16,low16})`. Do not sign-extend each half separately or use an invalid/previous-job slot.

### Out of the CCU

1. Let the final accepted update reach the accumulator; do not capture the previous value on that same update edge.
2. Hold the accumulator stable. It is the writeback holding register; no duplicate full output bank is automatically required.
3. B13 writes low16 to row2s and waits for physical completion, then high16 to row2s+1 and waits again.
4. Mark the slot committed only after both halves finish. Block other readers of the slot while either half is pending.
5. Process the next slot. After all eight final slots commit, B15 may read/postprocess them and B16 publishes the complete output bank.

If a reset/abort interrupts a paired write, invalidate the slot and restart/recompute; SRAM contents are not assumed restored or erased. The first implementation serializes CCU continuation, postprocess and host raw reads. Dual-port capability does not imply these clients may bypass ownership.

## 5. Control distribution and external I/O

Red/blue operation paths and black completion/event paths are shown on the main drawing, so they can be reviewed beside the original layout. A shared black status route denotes a bundle of separate update,commit and error fields,not a wired-OR of unrelated signals.

| Boundary | Proposed signal contract | Completion/ownership rule |
|---|---|---|
| External host | Inputs CLK,RST_N,CS_N,MOSI; output MISO,DONE_IRQ; optional input TEST_SCAN |7 logical signal pins if test enabled; supply/ground pads additional and counts not fixed. Shared CLK means host still obeys setup/hold. |
| Serial payload | tx/rx data[7:0],valid/ready; assembled config data[31:0] |Suggested frame fields opcode8,address16,length16 plus bytes; exact opcodes/turnaround pending review. CS_N abort must discard incomplete staged words. |
| Weight word |req_valid/ready,write,row[5:0],wdata[31:0];rsp_valid/ready,rdata[31:0],error;select low16 for compute |Word held through acceptance; operation completes separately. No host writes while compute owns memory. |
| DAMEM load |req_valid/ready,row[3:0],wdata[15:0];done/error |Commit bank-loaded status after all16 complete writes. Compute excludes loading same array. |
| Product operation |request column[3:0],stable weight plane[15:0];response product_data[15:0],valid/ready |One outstanding; p/q/slot held in controller. Capture and arithmetic acceptance are distinct. |
| DOMEM physical service |req_valid/ready,write,row[3:0],wdata[15:0];read response[15:0] or write complete/error |B13 owns paired access; inactive physical ports held in verified safe states. |
| CCU/raw bridge |result[31:0],slot[2:0],valid/ready;seed[31:0],seed_valid |CCU holds result until both-half commit; accumulator seed loaded once. |
| Post/output |raw[31:0],bias[31:0],shift[4:0];output[7:0],valid/ready |Final-only; output-bank ownership commits when all expected bytes are present. |

B03 issues operation intent; B04 supplies addresses and loop metadata; B07 passes explicit requests; B08 performs electrical operations. B08 includes required decoders,read/precharge/sense and write circuits for each memory and the DAMEM-specific compute controls. It does not supply an unexplained autonomous DAMEM→DOMEM data path. An apparent direct red line in the original proposal is represented here as control from periphery, while computed data goes through CCU.

All logic uses one system clock; use clock enables initially. Reset release, external timing, pulse-generation timing and memory recovery still require verification. Do not copy the paper's vector-CPU phase schedule as an unverified DAMEM compute schedule.

Power: original proposal suggests equal1.0V nominal VDD_CIM/VDD_DIG with separate measurement rails and VDDIO/VSSIO for pads. Treat these as proposals until PDK/library operating ranges, I/O cells and power intent are checked. Equal nominal core supplies alone do not prove reset/isolation/I/O compatibility. Pad locations,physical dimensions and total chip area remain TBD; diagrams show function, not a floorplan.

## 6. End-to-end states and expected behavior

`IDLE → LOAD_WEIGHTS/LOAD_ACTIVATIONS → CHECK → SEED → WEIGHT_READ → PRODUCT_SETUP/WAIT/CAPTURE → MAC_UPDATE → ADVANCE → WRITE_LOW/WAIT → WRITE_HIGH/WAIT → COMMIT/NEXT_SLOT → PASS_DONE or FINAL_POST → OUTPUT_READY/DONE`.

For a continuation job, preserve/validate prior slot ownership, load the next input/weight chunk, then seed old sums; FIRST invalidates old job metadata. LAST controls when postprocessing is permitted. In the first sequential implementation, NEXT chunk loading and CONTINUE are explicit host commands. Expected behavior: final raw result equals the reference dot product over exactly the declared chunks, independent of inserted response stalls.

Raw debug readback from B13 returns low-byte-first32-bit sums after PASS_DONE/FINAL_DONE with compute idle; output readback returns eight postprocessed bytes. Distinguish compute/job counters (START acceptance through defined DONE) from host transfer costs, and report both if benchmarking end-to-end behavior. Counter definitions must be finalized before RTL.

## 7. Feasible build order and evidence

| Gate | Build/verify | Exit evidence |
|---|---|---|
| A: contract/model | Agree mapping,numeric ranges,host ownership; Python reference and behavioral arrays | Directed mapping/sign/packing/continuation examples match direct arithmetic. |
| B: custom feasibility, in parallel with digital work |9T cell/product path,8T DOMEM,Weight SRAM and periphery; small repeated tile before full arrays | Correct read/write/compute under declared loads and available corners; DRC/LVS-clean key cells and believable capture timing. |
| C: one working path | RTL B01–B07/B11–B13 with behavioral memories; first one slot,then eight | End-to-end raw sums; stalls cannot duplicate updates; no half-written reads; reset/abort invalidates partial results. |
| D: integration | Replace behavioral boundaries with characterized custom views; synthesize/P&R digital; close interconnect/timing | Loaded boundary simulation,top hierarchy and integrated job evidence. |
| E: final chip | Actual floorplan,padframe,power/clock/test integration,DRC/LVS and final target-versus-achieved evidence | Complete verified layout and report evidence per requirement map. |

Gate B must resolve the memory risk early; if custom timing/layout is not credible, revise scope explicitly before spending time on overlap or extra features. Do not substitute flop-based Weight/DOMEM silently. Five owners can cover (1)DAMEM, (2)Weight/DOMEM, (3)periphery/integration, (4)CCU/reference/verification, (5)host/control/top flow, but balance by available skills rather than assuming equal effort.

Validation focus: all-zero/all-one products; count16; signed weight−128; row/column selection; final accumulator update; low/high reconstruction; FIRST/CONTINUE/LAST; delayed read/write responses; no repeated consume during stall; reset between half-writes; output not visible early; raw and postprocess results. Circuit tests additionally verify read disturb,writeability,product polarity,load/slew and setup/hold. Diagrams and arithmetic checks do not establish these results.

## 8. Open decisions for the next edit

1. Accept unsigned8/signed8, two vectors/four channels, or choose another mapping.
2. Decide whether to retain original Weight SRAM64x32 or explicitly resize it; confirm DOMEM paired16-bit service and cell ports.
3. Keep ping-pong banks for future overlap or simplify their physical storage for the first chip.
4. Freeze host framing,postprocess formula and raw-read semantics.
5. Characterize physical timings before choosing the system clock and numeric performance targets.

## 9. Sources and scope of claims

- Original proposal `without_security.docx` §§2–8 and10–11, in course directory: architecture paths and infrastructure; diagram legend red=control. No stable DOCX page numbers.
- `getPDF.jsp.pdf` §II-A/B/C journal1502/PDF3; Figs.3–6 journal1503/PDF4: per-cell DOUT,9T DAMEM,8T DOMEM and CCU/readback architecture. §III-B/Fig.8 journal1503–1504/PDF4–5: CCU reduction/accumulation. The narrower proposed mapping and handshakes are ours.
- `Final+Project.pdf` §5.2 pp.4–5 requires quantitative interfaces; §§5.3–5.7 pp.5–6 require simulations/hierarchy/layout/verification. See [requirement map](../requirements/final-project.md).
- Course `output/reviews/gpcim-16x16-ccu-handoff-plan.md`: prior detailed handoff recommendation. Arithmetic audit1200 cases verifies only mathematics/packing; no hardware results.

## 10. External host and counter feasibility

**Host is outside the chip.** The original picture already has “From host” and “To host” arrows. For the first MVP,the host is the Verilog/SystemVerilog testbench driving CLK,RST_N,CS_N,MOSI and sampling MISO/DONE_IRQ. It sends numbers/commands and checks returned results. It is simulation infrastructure,not an on-chip CPU and not an additional required FPGA-board project.

This is a feasible extension of the course flow: `ECE1388_Project3_2026.pdf` §1.1–1.2 p.1 uses registered RTL I/O and exhaustive testbench verification; §2 and §3 pp.1–2 cover synthesis/P&R and repeated netlist simulation. Lecture1 pp.37–43 explains latch/flip-flop storage and sequencing/FSMs. A serial receiver/transmitter uses shift registers,a bit counter and an FSM; this particular protocol is our design,not a course-provided or already-proven interface. Build a small fixed-frame single-clock interface and test it before adding overlapping streams. Project3's1ns target/operator restrictions are not imported into the final project. [Final handout §5.2 pp.4–5,§5.3 p.5 requires interface/waveform definition.]

**Counter connections and definitions:**

| Source → destination | Signal / behavior |
|---|---|
| Controller B03 → status/counters B02 | start_clear resets per-command counters;run_enable counts busy intervals;snapshot holds final values;RST_N resets metadata. |
| CCU B12 → update counter in B02 | accepted_update pulses once for a consumed bit-plane vector. It counts bit-plane updates,not whole8-bit MACs. |
| Bridge B13 → controller B03 | write_commit/error determines slot completion and safe advancement. Separate event field from accepted_update. |
| Periphery B08 → CIM interface B07 → B03 | Operation busy/complete/error gates state advancement. No direct bypass of the protocol interface. |
| Output B16 → B03 | output_ready allows final DONE;B03 drives the DONE_IRQ pad and status bits. |
| B02 → B01 → external MISO | Counter snapshots/status are addressed readback data. |

Proposed32-bit elapsed counter: clear on START acceptance,increment on subsequent rising edges while run_enable is true,including the terminating DONE edge,then hold;document overflow behavior. Proposed16-bit update counter: reset per accepted command,increment on accepted_update. A two-pass job can report each pass separately and sum offline. Stalls must not increment update_count. Validate both with inserted waits and an independent testbench edge count. Stall counters are optional; there is no standalone “support” box.

## 11. Edit/render manually or with the helper

Executed: local source review,documentation and fixed-position SVG/PNG/drawio generation. No RTL,schematic,remote Cadence,publication or Git push was performed.

Verification: rendered PNG visually compared with the original embedded picture; new nodes gray; connections inspected against the interface tables. Geometry/connectivity checks are documented in the learning log. These verify planning artifacts,not electrical or RTL operation. The earlier Graphviz draft remains historical and is superseded by this source-aligned view.

Manual version: open `diagrams/proposal-aligned.drawio` in diagrams.net or a compatible local editor; edit existing blocks in place,keep their colours,and use gray for added blocks. Save the drawio file and export SVG/PNG through that editor. Alternatively,open `diagrams/proposal-layout.json` in a text editor,edit block labels/coordinates or edge endpoints/waypoints,save,and run `node docs/architecture/render-proposal-layout.cjs` from the checkout. This regenerates SVG,PNG and drawio from JSON. **Choose one source:** drawio edits do not flow back into JSON; running the helper overwrites generated drawio. Copy a visually edited file to a new revision before regenerating. Check colour meanings,all node connections and status readback after each edit. No external editor was operated or file uploaded for this revision.
