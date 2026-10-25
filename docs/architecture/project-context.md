# Project context and decisions

Updated October 25, 2026. This is persistent project context, not evidence of a completed implementation.

## Locations and source priority

- Team checkout: `/Users/ireneli/Documents/Work/uoft/ece1388/sram-cim-accelerator`.
- GitHub identity recorded in existing guide configuration: `hans01c/sram-cim-accelerator`, branch `main`. This was read locally; no remote fetch or publication was performed.
- Course directory: `/Users/ireneli/Library/Mobile Documents/com~apple~CloudDocs/School/Ece1388`.
- Consult that directory's `AGENTS.md` and `LEARNINGS.md` before course work.
- Current official source > supplied final-project handout > paper for paper architecture > team proposal > older discussion material > our engineering recommendations.
- Detailed requirements and source/page map: [final-project.md](../requirements/final-project.md).

Irene explicitly describes this as practice rather than enrollment. The course documents are the desired engineering/deliverable benchmark, not an assertion that she has assessed-work obligations.

## User-confirmed choices

- GPCIM-inspired digital SRAM-CIM DNN datapath based on `without_security.docx` and `getPDF.jsp.pdf` in the course directory.
- Weight SRAM32×16 bits andthe team's8T feedback-cut cell in normal SRAM mode are user-confirmed. Feedback stays enabled;no PUF/security is reinstated. Actual transistor connections/control polarity/sensing/timing remain unverified.
- DAMEM 16x16 bitcells; DOMEM 16x16 bitcells; one CCU. These replace the original DOCX 32x32 arrays/four CCUs.
- User-confirmed MVP:unsigned8 activations,signed8 weights,signed32 raw sums;16terms per dot product;two activation vectors × four output channels = eight results per job. Single pass only;32-element continuation is deferred.
- Host weight/input loading is sequential by address for MVP. A reported memory fault stops the controller until RST_N andconfiguration/data reload;no software abort/recovery command.
- User chooses clock-counted memory phases first;add local short pulse shaping only if cell simulations require it. No delay-chain trim registers in the current MVP. Both minimum and maximum valid windows must be satisfied.
- DAMEM already includes NAND-based bit-serial multiplication. Do not propose another multiplier as a missing block.
- User confirms synthesized Verilog for the CCU popcount/adder tree,shifter andaccumulator;custom16T full-adder implementation is deferred for the MVP.
- Focus on an achievable MVP, explicit block interfaces and validation; review and edit the architecture together before implementing it.
- Five people, part-time, each with two courses; weekly availability is unknown. Hour estimates are planning scenarios.
- Keep conversational messages concise. Explain numerical purpose before detailed signals when understanding is uncertain.
- User requests one consolidated Word document after all block reviews/integration. Outstanding final file:docs/architecture/sram-cim-hardware-design.docx. Follow consolidated-document-plan.md;include all diagrams,interfaces/control/workflows/validation/source mapping;render/inspect before delivery. No finalWordfile exists yet.
- **Current collaboration:** review original components one at a time;ask the user about vague choices,draw each block's internal hardware/I/O,then integrate agreed blocks. Track [blocks/README.md](blocks/README.md). Serial initial answers resolved:choose simplest8-bit bytes/onecommandpertransaction,and sequentialload→compute→read with status polling. Hardwarev1 proposes a fixed6-byte request,1-byte-time turnaround and5-byte reply,MSB-first,single-edge chip registers;these exact details remain engineering proposals and peer contracts,not verified hardware. User subsequently confirms16-only scope,two-input/four-output eight-result jobs,andunsigned8 activations/signed8 weights. Block02 now has hardwarev1/register map,counters andsticky flags in blocks/02-config-status.md. Block03controller now has hardwarev1 and25-state sequencing in blocks/03-controller.md. Sequential load tracking belongs to AGU/input buffer;one pending operation;error→FAULT until reset/reload. Block04AGU now has hardwarev1/spec:five counters19bits,address concatenations/two muxes,range checks and120-job arithmetic packing audit (notRTL). Block05input buffer now has hardwarev1:two32-byte register banks,8 metadata bits,START lock/FINISH release,alternating sequential jobs andcombinationalbyte reads. Block06formatter now has hardwarev1:two8-bit capture registers,2-bit three-state sequencer,successive A0/A1 reads andheld16-bit row until CI request acceptance. CI must retain accepted data/address throughphysicalcompletion;DA_WAIT blocks reread. Block07CI now has hardwarev1:47 stored bits,one pending command,shared16-bit write/product/high-word register,16-bit low-word register,held safe completion,andpostprocess raw-word lifetime;no standalone capture/bridge. Block08periphery now has hardwarev1:clock-counted phases first (user-confirmed),registered7-bit control strobes,retainedweight16/return16 capture andBOOT/recovery;45+CW logical storage,count/clock/cell timing unverified. No delay-chaintrimCSR. Block09Weight SRAM now has hardwarev1:32×16/8Tfeedback-cutnormalmodeconfirmed;decoder/WL/BL/write/precharge/senseandB08captureownershipdefined;actualcellnetlist/physicaltimingunverified. Block10DAMEM now has hardwarev1:256 independent NAND outputs,one16:1 selector per row andNAND normalization inside existing DAMEM edge;selected16 captured by existing B08 RET_HOLD thenCI DATA. Paper Fig.4(a) has no separate3T precharge/eval clock pin;actualtransistorconnections/restoration/loading/routing/timing remain unverified. No new top-level mux/capture or256-bitregister. Block11CCU now has hardwarev1:synthesized Verilog confirmed;four-level16-bit popcount,count5 shifted by p+q4,32-bit add/sub andoneACC32. q7 subtracts;64 acceptedupdates/dot;holdACC throughphysicallycompletedlow/highwrites,noextraresultregister. mac_en is MAC_WAIT statepermission,notmac_fire;ready independentofvalid. Block12DOMEM has a hardwarev1 proposal:16×16/eightS32rowpairs,shared4→16decode withseparatelygatedA/BWLbanks,Awriteperiphery/Breadprecharge/sense andexistingRET/CIcapture. PaperFig4(b)8T A-write/B-read is proposed,notuserconfirmed. Useraskedwhat“guide”meant;clarifieditisrepo domem.js,notcoursehandout. Cellchoice remainsopen. Next logical review isblock13postprocessing;resolve cellchoicebeforephysicalimplementation. User has chosen Weight SRAM32×16,so weight rowaddress5/data16 are fixed. DOMEM cell choice remains open;no other new user decision is pending. Do not finalize a complete architecture or treat a suggested/default option as accepted.
- **Latest diagram constraint:** user rejects the added N1/N2 hardware and asks to follow the original DAMEM/DOMEM structure, including SRAM internals and clock/reset/test. Use [original-plan-hardware.md](original-plan-hardware.md), `original-blocks-hardware.svg` and `original-memory-internals.svg`. These retain only the14 original functional units plus original pads, with confirmed array/CCU resizing. Expand decoders,drivers,sense/latches within original units; do not add standalone capture/bridge/clock-generation units. Earlier gray-block system and expanded CCU drawings are unaccepted alternatives, not the current structure. Digital hardware diagrams still need explicit I/O, not a design-process flowchart.
- Diagram revisions must preserve the original DOCX picture's relative block placement,colours and arrow conventions. Newly defined blocks are gray. The first rearranged Graphviz drawing was rejected; use the proposal-aligned draft2 and its JSON/drawio sources.

## Proposed baseline carried from the original DOCX

These were in the teammate's plan; they are not all individually ratified implementation decisions:

- Single-system-clock serial host interface, config/status, controller and AGU.
- Direct plaintext host loading of Weight SRAM; selected weight bits supplied to DAMEM.
- Input/output register-based ping-pong buffers; formatter; synthesized CIM interface.
- Custom Weight SRAM, 9T DAMEM, 8T dual-port DOMEM and physical read/write/compute periphery.
- DAMEM products into CCU; CCU writes sums to DOMEM and reads old sums for continuation.
- Final-only bias/ReLU/requantization; counters and raw-result observability.
- Padframe, reset/clock, test support and separate equal-nominal-voltage CIM/digital supplies.

## New recommendations, not frozen decisions

The [diagram draft](mvp-block-diagram.md) proposes one concrete mapping to expose interfaces:

- U8/S8/S32 formats,two activation vectors,four output channels and16-term single-pass jobs are user-confirmed. Per-channel bias32/shift5 settings and detailed memory packing are implementation proposals.
- DAMEM cell[k,8g+p]=activation[g,k][p]. Select one column's 16 products at a time.
- User selects Weight SRAM32×16:rows8j+q0…31 each hold sixteen weight bits. The512-bit working set fills the array;physical address5/data16. The former64×32 capacity is superseded for current hardware drawings.
- Eight result slots s=4g+j; DOMEM row2s low16, row2s+1 high16.
- One outstanding compute/memory transaction; receive stable data before arithmetic consumption; hold accumulator through both physically completed result writes. Selection/capture and32↔16 word sequencing must be resolved inside existing DAMEM/CCU/CIM/periphery boundaries, not represented as new standalone blocks. No extra register bank is user-approved.
- Confirmed16-element single-pass jobs.32-element continuation/old-sum seeding and LAST controls are deferred;do not include them as first-MVP requirements.
- Retain ping-pong organization in the diagram but perform sequential LOAD/COMPUTE/READBACK first. Add simultaneous transfers only after ownership/arbitration are verified.
- Simple fixed-format postprocessing and raw readback; selectable precision, deep pipelines, CPU mode, extra CCUs, security and voltage scaling are outside this draft's first implementation.

## What this project demonstrates

The intended result is a complete small IC design that correctly computes dot products using genuine SRAM bitcell multiplication and nearby digital accumulation, with a reproducible design/verification flow and padframe integration. Practical application context is neural-network inference, such as small edge-device linear/convolution kernels; this does not establish commercial adoption of the exact paper architecture.

Useful evidence: bit-exact raw sums,safe interfaces,achieved custom/digital timing,area,andenergy for declared workloads if simulation supports it. Continuation correctness is a later extension,not required by the agreed16-only MVP. The handout does not mandate a particular pJ/MAC metric or reproduction of CPU speedup. DNN-only work cannot establish the paper's full-processor latency improvement.

## Existing material that must not silently override current decisions

- `docs/discussion/discussion_brief_en.md`, dated October 13, discusses DIMCA/Colonnade/6TP before paper selection. Some handout claims conflict with the actual supplied text: definition extras are optional, check marks are blue, and current outline dates control. Preserve the historical document but use the new requirements map.
- `docs/discussion/cim-chip-guide/content/config.js` still lists PUF/ASCON and an earlier guide. This is useful prior work, not authorization to restore security.
- Course `output/reviews/gpcim-feasibility-and-implementation-plan.md` contains earlier larger mappings. Its earlier 32x8 MVP and N32/N64 counts are superseded where incompatible with current dimensions.
- The apparent red DAMEM-to-DOMEM arrow in the original diagram is labelled control by the legend; its exact origin is ambiguous. DOCX §5 routes computed data through CCU. New diagrams show independent control distribution and no arithmetic bypass.
- Draft1's disconnected combined support node was a diagram error. Current counters are inside the original status-register file,with controller clear/enable/snapshot,CCU accepted-update events and serial readback. Output-ready returns to FSM,then DONE/IRQ/status. Black shared routes are event bundles,not wired-OR connections.
- Original “From host / To host” is retained as an external annotation. For practice verification,the host is the Verilog/SystemVerilog testbench; no external-board build is implied. The serial protocol is an unimplemented extension of lecture sequencing and Project3's registered-RTL/testbench flow.
- Source reread: DOCX picture's “one DOUT per column” conflicts with paper§II-A/Fig.3 per-cell DOUT. Do not tie independent outputs together; Block10 now proposes per-row16:1 selection andNAND-to-product normalization into oneCCU;physicalrestoration andvalid timing remain open. Team DOMEM guide's1R/1W description is not automatically the paper Fig.4(b) dual-port topology. Clock is externally provided; no extra SCLK/PLL/DCO in DOCX baseline. Reset does not erase SRAM cells. PRE/WE/SAE controls must be target/operation-specific.
- **Weight/PUF source clarification:** Team guide `blocks/weight-sram.js` lines8–28 already specifies a32x16 feedback-cut8T array reused for PUF at boot and weight storage afterward;64x32 is its open enlargement question. The DOCX drawing uses64x32. Thus32x16 is not merely our invented alternative; it is an existing team proposal and holds the512-bit draft weight working set. User now confirms32×16capacity;the main current diagram is resized accordingly. PUF/security remains outside the baseline;choosing capacity does not verify or reinstate its feedback-cutPUF circuitry. Feedback-cut8T Weight SRAM is not automatically the same cell as dual-port8T DOMEM.

## Verification status

- Block12 mathematical/document checks passed all16 rowaddresses,10,016 S32 half-packing cases and120 completeeight-result images/960 reconstructed sums;capacity/SVG/local links/finalPNGchecked. NoSRAM/RTL/circuit/timing/DRC/LVSresult.

- Block11 mathematical checks passed65,536 popcount inputs,120 jobs/960 dots/61,440 signed updates with width/range bounds,64 control-priority cases andsigned low/high reconstruction. SVG/local links/final PNG checked;noRTL/STA/circuit/layoutresults.

- Block10 local mathematical checks passed1,024 directed row/column NAND cases and120 packed-array jobs/960 U8×S8 dot products through the selected-bit equations. SVG/local links and final PNG were checked. This is not RTL/circuit/timing/DRC/LVS evidence.
- Block04 local arithmetic/packing audit checked120 jobs/960 single-pass dot products with extrema andseeded random data,includingpairedDOMEMreconstruction/fulladdresscoverage. A prior local arithmetic/packing audit checked 100 jobs and 1,200 slot/pass cases for the proposed 16x16 mapping. This is arithmetic-only, not RTL, handshake, circuit, timing, DRC or LVS evidence.
- At this review the checkout contains discussion material and implementation-directory README files; do not mark RTL/custom circuitry complete based on the guide's illustrative code or block descriptions.
- Current diagram assets are planning artifacts. No PDK, clock frequency, delay, layout size or power result has been newly characterized.
- Implementation review: `implementation-workflow.md` links the same-layout workflow drawing with W1–W7 operation labels and G0–G5 build/integration gates. BUILD/TEST/JOIN/PASS are planned tasks/criteria,not completed status. The workflow overlay shares all geometry and routing with the main drawing.

## Next decisions to review

1. ResolveDOMEMcellchoice:paperFig4(b)8T withsequentialA-write/B-read isproposed;theuseraskedwhat“guide”meansandhasnotchosenacell. Block12logicalpacking/ports/capture aredrafted;noimplementation. NextlogicalreviewisBlock13final-onlybias/ReLU/requantization.
2. VerifyactualWeightSRAMfeedback-cut8T,DAMEM9T andselectedDOMEM8T transistorconnections/physicaltiming;architecture drafts do not establish cell correctness.
3. Agree the custom-boundary signal contract and characterize loaded timing.
4. Freeze host framing, safe reset/abort and bank ownership.
5. Confirm postprocessing formula,bias/shift interpretation,numeric limits,target specifications andtask owners.

## Sources

- `without_security.docx`: embedded diagram and §§2–11; no stable DOCX page numbering.
- `getPDF.jsp.pdf`: §II-A/B/C journal1502/PDF3; Figs.3–6 journal1503/PDF4; §III-B/Fig.8 journal1503–1504/PDF4–5.
- `Final+Project.pdf`: §§1–5.7 pp.1–6; `outline_2026.pdf` p.1; current syllabus pp.1,3–4.
- User messages through October 25, 2026. New recommendations are explicitly marked above.
