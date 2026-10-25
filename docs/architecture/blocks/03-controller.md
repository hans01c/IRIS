# 03 — Accelerator controller / command sequencer

Hardware proposal v1, October 25, 2026. Internal expansion of the original controller block. User has confirmed reset/reload recovery after an error and sequential host loading. No RTL, circuit or timing verification has run.

[Hardware SVG](03-controller-v1.svg) · [PNG](03-controller-v1.png) · [Detailed 25-state table](03-controller-state-table.md) · [State-table data](03-controller-states.json)

![Controller hardware](03-controller-v1.svg)

## 1. Responsibility and fixed job

The controller decides which operation happens and when. The AGU owns indices/addresses, the CIM Interface owns the logical memory transaction, and custom periphery owns physical wordline/precharge/sense/write timing. The controller does not generate analog pulse widths or duplicate the datapath arithmetic.

Agreed job: two unsigned8 activation vectors, four signed8 weight vectors, sixteen terms per dot product, eight signed32 sums. Compute one dot product at a time with the single CCU; store all eight sums in DOMEM before final-only postprocessing. No continuation from a previous reduction pass.

The following bit-plane packing/schedule is a concrete proposal for the next AGU review, not a measured paper reproduction:

- DAMEM rowk stores `{A[1,k],A[0,k]}`; selected column is8g+p.
- Weight row8j+q supplies bitq of sixteen weights for channelj. The logical working set is32 rows of16 used bits; user now confirms physical Weight SRAM32×16,withaddress5/data16.
- Slot s=4g+j uses DOMEM rows2s and2s+1 for low/high16.
- Outer slot order is g0/j0…3, then g1/j0…3. Within a slot, q0…7 and p0…7. For signed weights, q7 subtracts the shifted count; other q add. The CCU performs this arithmetic.

This simple schedule has512 accepted bit-plane updates,64 weight-plane reads,16 DAMEM row writes,16 DOMEM writes and16 DOMEM reads per successful job, followed by8 processed output bytes. These are operation counts, not clock counts or achieved latency. It deliberately does not add an interleaved dual-accumulator weight-reuse schedule.

## 2. Actual controller hardware

- **STATE_REG[4:0]:** binary-coded25-state proposal, reset toIDLE. Synthesis may re-encode it.
- **Next-state combinational logic:** reads the current state, accepted events and AGU terminal flags.
- **Control-output combinational logic:** generates request-valid/response-ready, target/op, accumulator enable/clear, loop advances and publication controls.
- **Access guard logic:** qualifies START and host writes using state, completeness, sequential addresses and target readiness.
- **Event qualification:** combines valid/ready and error into exactly-once acceptance/completion events.
- **IRQ combinational logic:** `DONE_IRQ=(done_flag || error_flag) && !TEST_SCAN`, using the existing CSR sticky flags. The host reads STATUS to distinguish success/fault; there is no duplicate IRQ storage register.

The controller itself has the proposed5 state bits. Counters are in AGU/CSR, readiness metadata is in the owning buffers/AGU, payload registers are in the serial/CIM/datapath units. This is a logical state count, not a silicon-area result.

## 3. Inputs

Unless ranged, signals are1bit.

| Source | Inputs | Meaning |
|---|---|---|
| Shared nets | CLK,RST_N,TEST_SCAN | Same clock; synchronous active-low state reset; test masks normal actions |
| CSR | start_fire,done_flag,error_flag | Accepted START command and sticky completion/fault reporting |
| Serial command routing | host_w_valid,host_w_addr[7:0];host_x_valid,host_x_addr[7:0] | Selected weight-row/input-byte write request; payload goes directly to its existing target path |
| AGU | weights_complete,w_load_addr_ok,last_row,last_p,last_q,last_slot | Completed working-set validity,legal sequential address and terminal comparisons |
| Input buffer | input_bank_ready,in_write_ready,in_write_error | Complete activation bank versus ability to accept the next host byte |
| Formatter | fmt_row_valid | Both activation bytes captured for current DAMEM row;qualifies its CI write request in DA_REQ |
| Output buffer | out_can_start,out_publish_ready | Free job storage/no unread prior job; complete new bank ready to publish |
| CIM Interface | ci_req_ready,ci_rsp_valid,ci_rsp_error,ci_idle,raw_valid | Logical transaction acceptance,held response,no outstanding work,andcomplete final-word availability for POST_REQ |
| CCU | ccu_prod_ready,mac_fire | Ability to consume a valid product vector and actual one-time arithmetic update |
| Postprocessor | post_req_ready,post_rsp_valid,post_rsp_error | Input acceptance and response only after output byte storage |

Payloads such as activation words,weight bits,products and32-bit sums do not pass through STATE_REG. They travel along the original data paths.

## 4. Outputs and destinations

| Destination | Outputs | Meaning |
|---|---|---|
| CSR / serial | start_ready,host_w_ready,host_w_error,host_x_ready,host_x_error | Same-edge acceptance/error qualification,not queued commands |
| CSR | job_active,service_busy,job_done,error_event,dot_commit,wait_tick,state_code[7:0] | Live intervals,one-shot events and zero-extended state code |
| CSR | input_ready,weights_ready,output_ready | Forward owning blocks' current-job validity to STATUS |
| CIM Interface | ci_req_valid,ci_target[1:0],ci_op[1:0],ci_rsp_ready | One logical memory operation at a time |
| AGU / CIM Interface | half_sel |0low16/1high16 in paired DOMEM accesses; derived from state,not a separate counter |
| AGU | host_w_sel,host_out_sel | Address mux controls added explicitly in block04:select accepted host weight-load/read-output command paths;otherwise use compute/postprocess indices;combinational decode,no extra state |
| AGU | job_init,row_step,plane_init,p_step,q_step,slot_step,post_init | Initialize or advance the existing index registers on defined events |
| AGU | w_load_restart,w_load_step,invalidate_job | Restart/complete sequential weight loading and invalidate metadata after fault |
| Formatter / input buffer | format_en,row_accept,input_lock,input_release | Produce/accept activation rows and preserve the selected bank during the job |
| CCU via CIM control routing | acc_clear,mac_en,ccu_sub | Clear per dot product;permit one accepted update; q7 signed-weight subtraction |
| Postprocess | post_req_valid,post_rsp_ready | Present held raw sum and await stored output-byte completion |
| Output buffer | out_begin_job,out_publish_valid,out_invalidate | Reserve an empty job bank,publish all8 outputs,or invalidate an incomplete job |
| Pad routing | DONE_IRQ | Completion or error indication derived from CSR flags |

Target encoding:00Weight SRAM,01DAMEM,10DOMEM,11reserved. Operation encoding:00READ,01WRITE,10COMPUTE,11reserved. Memory addresses come from AGU. Target/op determine the existing data source:Weight WRITE uses host payload,DAMEM WRITE uses formatter,DOMEM WRITE uses the selected CCU half. No additional data-source register or standalone bridge is required.

The group labels on the drawing represent separate named wires,not wired-ORs. The full port names here define the bundles.

## 5. Requests, responses and no repeated work

`ci_req_fire=ci_req_valid && ci_req_ready`. Each request state holds its command,address and payload stable until this edge,then exits. No WAIT state reasserts the request.

`ci_rsp_fire=ci_rsp_valid && ci_rsp_ready`. The CIM Interface holds a response/error and its associated read data stable until accepted. This handles a response arriving early or late without losing it. Response acknowledgement means the physical operation has completed; request acceptance does not.

- Ordinary memory WAIT states assertci_rsp_ready and transition only onrsp_fire.
- **MAC_WAIT** receives the product response directly into the CCU. Forward product-valid only for a successful response. `ci_rsp_ready=ci_rsp_error || ccu_prod_ready` while inMAC_WAIT. On success,mac_fire is the same acceptance edge as the product response; advance p/q exactly once. On error,acknowledge the error and enterFAULT without arithmetic.
- Block07 refines product retention:existing macro/periphery capture presents the correctly restored16-bit vector at a safe completion edge;the shared CI DATA_REG captures it andholds it through CCU backpressure. This does not require uncharacterized3T dynamic nodes toholdindefinitely oradd a standalone capture bank. Physical capture/polarity/window remain unverified.
- Postprocess uses the same held-response convention. post_rsp_valid means its processed byte has actually been accepted into the output bank,not merely calculated combinationally.

A response must not depend on ready being asserted before valid. No response may be produced without an accepted request. These protocol properties require later RTL/AMS verification.

## 6. Job sequence and index events

The complete state encoding is in the linked table. Codes0…24 fit5bits; export `state_code={3'b000,state_Q}` to the existing8-bit CSR field.

| Phase | Operation | Advance / finish condition |
|---|---|---|
|IDLE|Accept sequential host loads,or START if all data/storage ready|START edge initializes job/indices,locks input bank and invalidates only the reserved new output bank|
|DA_REQ/DA_WAIT|Write16 packed activation rows into DAMEM|row_step only after successful physical write; formatter releases each row when CI captures its request|
|DOT_INIT|Clear CCU accumulator;reset p/q to0|One state cycle per new result slot|
|W_REQ/W_WAIT|Read current channel/bit-plane weights|Successful read response; existing periphery holds that plane for eight p values|
|P_REQ/MAC_WAIT|Evaluate selected DAMEM column;consume16 product bits|On mac_fire,p<7 advancesp; p7/q<7 resets p and advancesq; p7/q7 begins writeback|
|LO_WREQ/WAIT,HI_WREQ/WAIT|Save stable CCU low/high halves|dot_commit only after the high-half write completes successfully|
|DOT_NEXT|Advance result slot or finish all eight sums|No accumulator clear or slot change before both writes finish|
|POST_INIT|Reset shared result-slot index to0|Reuse AGU slot counter for readout;no duplicate post slot counter|
|LO_RREQ/WAIT,HI_RREQ/WAIT|Read a stored final32-bit sum|Existing CIM Interface assembles two16-bit halves;this is final-result readback,not continuation|
|POST_REQ/WAIT,POST_NEXT|Postprocess selected final sum and store one output byte|Hold channel/slot until stored-byte completion;advance through all8 slots|
|PUBLISH|Publish the complete output bank with valid/ready|No partial output publication|
|FINISH|One job_done pulse;last counted job cycle|ReturnIDLE;CSR retains DONE,counters and settings|
|FAULT|No new memory requests,MAC updates or publication|OnlyRST_N returns toIDLE;reload required|

The last mac_fire updates the accumulator at edgeE. The controller entersLO_WREQ afterE,so the earliest low-word request is accepted atE+1 and sees the updated sum. Do not sample/write the old accumulator on its last arithmetic edge. Hold it throughout both word writes and their responses. [Block11](11-ccu.md) now defines the user-confirmed synthesizedCCU:oneACC32,combinational16-bit popcount/shift/add-sub,64 accepted updates per dot. mac_en is the MAC_WAIT state permission;ready=run&&mac_en&&!acc_clear,independent of valid. No CCUfinish/valid register orold-sum seed path is needed in the16-only MVP;the controller owns final-result timing.

At ordinary read/write response errors,the error transition overrides success/index advance. Never issue dot_commit for a partially completed pair.

## 7. Sequential load tracking and ownership

Required weight working set:32 logical plane rows. Put `W_LOAD_COUNT[5:0]` in the AGU,not another copy in the controller. It represents0…32 completed rows.

- Host address0 may start/restart a new batch while idle;on accepted request,w_load_restart resets the count and removes weights_complete immediately.
- Otherwise require address==completed count,with count<32. Out-of-order/out-of-range addresses return ERROR with no memory request.
- CI captures the host row/payload on that same acceptance edge. Controller entersHOST_W_WAIT,so further loads and START are blocked while the physical write runs.
- Only a successful write response emitsw_load_step. Once32 rows finish,weights_complete1. Request acceptance alone must not advance the count.
- The input-buffer block similarly owns sequential32-byte loading/validity,not a controller bitmap. It handles two16-element vectors in one256-bit input bank. Proposed byte layout is16g+k;formatter reads the two bytes for each packed row.

`start_ready = IDLE && RST_N && !TEST_SCAN && ci_idle && weights_complete && input_bank_ready && out_can_start`. The first MVP requires the previous output job to be consumed before starting another;original ping-pong banks remain,but there is no overlapped multi-job queue.

Host LOAD_W is accepted inIDLE only when its address is legal and CI is ready. Its CI request is issued combinationally from the selected host request,so the serial acceptance edge captures the payload into CI without a new controller payload buffer. LOAD_X is similarly accepted by the input register bank directly and needs no controller wait state for a combinational-ready register write. Host input writes and START are mutually exclusive selected serial operations.

Weights can remain valid for another job;input bank data is consumed/released and must be reloaded for the next job. Exact bank swap/write-count implementation is deferred to the original buffer reviews. User subsequently selects physical Weight SRAM32×16;the32-row working set fills it. Cell topology/timing remain open.

Block05 now defines the input-buffer peer contract: `input_lock` pulses on accepted START;hold the selected bank for the whole job;`input_release` pulses on successful FINISH,clearing its byte count andtoggling the selected bank for the next sequential batch. `invalidate_job` clears buffer metadata on fault instead. `row_accept` releases only the formatter's assembled row,not the input bank. Input register writes andtheir count updates complete on the LOAD_X acceptance edge;range/order errors reject the command without a physical-service FAULT. See [input-buffer ports/ownership](05-input-buffer.md).

Block06 defines the formatter's two-byte/three-state peer: forward job_init/invalidate_job to its state control;assert format_en only in DA_REQ;qualify the DAMEM-write ci_req_valid with fmt_row_valid. `row_accept = in_DA_REQ && ci_req_valid && ci_req_ready` is one accepted event. CI captures the16-bit word andaddress at that edge andretains themthroughphysicalcompletion. Formatter then returns to its first-read state,but DA_WAIT disables reads until the successful response advances k. See [formatter edges/hold contract](06-formatter.md). No additional controller state or standalone capture unit is introduced.

Block07 fixes the CI peer proposal:capturedcommand/address,shared16-bit write/product/high-word register,16-bit low-word register,held completion andsafe macro acknowledgement. Gate `post_req_valid` in POST_REQ with raw_valid andci_idle;issue noCI request during POST_REQ/POST_WAIT so shared high/low word remainsstable untilthe output byte is stored. AGUslot/p/q staystable throughtheir relevant response acceptance. job_init clearsCIlow/rawvalidity onlywhenidle;faultinvalidation synchronouslyhaltsCI aftersafeerrorack. Do notcombinationallymaskci_rsp_validbyinvalidate_job,whichisgeneratedfromthatresponse. ExistingCCUclear/mac/subintentspass throughCIcontrolroutingwithoutnewstate. See [CI register/handshake contract](07-cim-interface.md).

## 8. Status,counters,error and reset

- `service_busy=HOST_W_WAIT`;this is pre-START load service and does not increment job counters.
- `job_active` is true for codes2…23,includingFINISH. START clears counters atS;FINISH atF produces finalCYCLE_COUNT=F−S,matching block02. It is false inIDLE,HOST_W_WAIT andFAULT.
- `dot_commit` is the successfulHI_WWAIT response event;8 events increment MAC_COUNT by8×16=128. Bit-plane arithmetic updates are a different event.
- `wait_tick` is true during job request states blocked on readiness/formatter data,MAC_WAIT without an accepted response,ordinary memory/post WAIT states without completion,andPUBLISH while blocked. It excludes deliberate init/advance/FINISH cycles. For request acceptance or response-completion edges it is0. Host-write waits are outside job_active and excluded by CSR gating.
- Successful publication precedesFINISH/job_done. Output-ready is forwarded from the output bank;it is not inferred from entering a compute state.
- On an accepted CI/post error,emit oneerror_event,do not perform the success update,invalidate current-job/input/weight metadata and enterFAULT. A CI error response may be acknowledged only after its physical periphery is quiescent;that is an interface/circuit requirement to verify.
- InFAULT,normal loads and START are rejected. CLEAR_STATUS only acknowledges CSR flags;it does not recover the controller. Reset the chip,thenreload configuration,weights and activations. An IRQ can be cleared by flag acknowledgement while STATE remainsFAULT.
- If a service never returns valid,the controller remains waiting. No automatic retry or hardware watchdog is added;the host/testbench can apply a timeout/reset. Timeout limits and physical reset behaviour remain uncharacterized.
- RST_N synchronously resets STATE toIDLE;owning blocks clear their validity/load metadata. SRAM contents are not erased or assumed valid. Reset during a physical operation may leave an incomplete word;periphery reset/disable sequencing still needs circuit verification.
- TEST_SCAN masks normal requests,updates andIRQ. Scan-mode state loading/hold belongs to the later test review. Reset before normal operation after arbitrary scan loading. Illegal state codes decode to safe inactive controls and transition toFAULT with error_event.

## 9. Planned checks and manual review

No RTL/EDA run has occurred. Diagram/XML/state-table/link checks are documentation verification only.

Planned future behavioural tests: legal and rejected loads;completion-count accuracy;START with missing inputs;arbitrary request/response delays;response held until accepted;no duplicate MAC/index/commit during stalls;last arithmetic update before low-word write;low/high partial failure;all8 result commits;postprocess after complete sums;publish only after8 output bytes;counter boundaries;FAULT/reset/reload;test masking;no stray responses. Actual product-valid windows,read capture and physical write completion must be checked with characterized macros.

Regenerate from repository root:

```sh
node docs/architecture/blocks/render-03-controller.cjs
```

Manual version:open the controllerSVG/PNG and state table next to DOCX§§2–8,10. Trace inputs into guards/next-state logic,STATE_Q feedback and output decoder,CLK/RST_N/TEST_SCAN,then each destination bundle. Walk one dot product by hand:clear→eight q planes×eight p accepts→low write→high write→commit. Insert a stalled response and check no index/MAC advance. Walk the eighth result through postprocessing/publication/DONE. Insert one service error,checkFAULT and reset/reload. Local automated generation and visual/XML/link checks ran;no manualGUI or Cadence actions were performed.

## Sources

- [`without_security.docx`](</Users/ireneli/Library/Mobile Documents/com~apple~CloudDocs/School/Ece1388/without_security.docx>),§2controller/AGU responsibilities;§§3–5loading/CIM/periphery;§6final postprocess;§§7–8status/clock/reset/test;§10job sequence. No stable DOCX pages.
- [`01-serial.md`](01-serial.md),accepted-request versus physical completion contract; [`02-config-status.md`](02-config-status.md),register/counter/IRQ source flags.
- Lecture1,`1388_lect1_CMOS_review.pdf`,pp.40–43,flip-flop/sequencing/FSM concepts. Exact25 states/ports/mapping/counts are our implementation proposal,not lecture-specified values.
- Team [`sequencer.js`](../../discussion/cim-chip-guide/blocks/sequencer.js) is an older combined/security-oriented proposal;we do not restore its PUF/ASCON flow or move postprocessing into the controller.
- User confirms16-only,U8/S8/S32,two-input/four-output mapping,sequential loading andreset/reload error recovery.
