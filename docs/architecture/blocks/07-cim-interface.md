# 07 — Synthesized CIM Interface

Hardware proposal v1, October25,2026. This expands the original CI block without adding standalone capture/bridge units. The user-confirmed MVP remains Weight SRAM32×16,DAMEM16×16,DOMEM16×16,one CCU,U8/S8/S32,sixteen terms,two inputs×four outputs,and sequential jobs. Exact registers,protocols and packing below are engineering proposals; no RTL or custom-memory implementation has been verified.

[Hardware SVG](07-cim-interface-v1.svg) · [PNG](07-cim-interface-v1.png) · [Controller](03-controller.md) · [AGU](04-agu.md) · [Formatter](06-formatter.md)

![CIM interface hardware](07-cim-interface-v1.svg)

## 1. Purpose

The controller decides the operation and AGU supplies its address. CI captures those fields and any write data, holds them while the existing custom periphery performs the operation, and returns a response that cannot be lost if the controller/CCU stalls.

CI is synthesized digital hardware. It does not generate transistor-level precharge/wordline/sense pulse widths, multiply operands or add the dot product. Original DOCX§4 explicitly separates CI from “WL Drivers & Pulse Generator.” That physical periphery is the next component to review.

[Block08](08-memory-periphery.md) now defines the periphery draft:the user selects clock-counted phases first,with registered control strobes,BOOT/recovery guards,a retained16-bit weight plane and16-bit return capture. CI must retain its fields throughmacrocompletion. Periphery CAPTURE precedes RELEASE/RECOVER,so its held response can be acknowledged only after the physical sequence is safe. Counts/clock/cell timing remain unverified.

There is one outstanding operation and no queue. CI request acceptance, custom-periphery acceptance, physical completion and controller-response consumption are four distinct events. None is assumed to happen in one clock.

## 2. Internal hardware and shared storage

|Register|Bits|Contents / ownership|
|---|---:|---|
|CMD_REG|9|TARGET2,OP2,ADDR5;held through the transaction and response|
|DATA_REG|16|Write payload,or captured product bits,or DOMEM high word;these uses never overlap in this schedule|
|LO_REG|16|Captured DOMEM low word for final-result reconstruction|
|STATE_REG|3|IDLE,ISSUE,WAIT,RESP,HALT|
|ERROR_REG|1|Held response success/error|
|LOW_PENDING|1|A successful low-word read is available for the next high read|
|RAW_VALID|1|DATA_REG high16 + LO_REG low16 form one complete raw result|
|Total|47|Proposed logical stored bits,not mapped cell area|

Combinational hardware: address selection/zero extension,write-source/CCU-half selection,DATA capture/hold muxes,command legality decode,FSM/enable logic,response/product qualification and32-bit concatenation. Logical hold muxes are implied by register enables. No separate product bank or32-bit assembled-result register is needed.

**Why sharing works:** only one memory transaction runs at once. Write data is no longer needed after the physical write completes. A product response stays in DATA_REG until CCU accepts it. During final-result readback,LO_REG holds the first word and DATA_REG holds the second. The controller issues no new memory request while postprocessing that result. A later overlapping schedule would invalidate this reuse assumption and require redesign.

State,ERROR_REG,LOW_PENDING andRAW_VALID reset synchronously;CMD/data/LO payload need not reset because all valid outputs are masked until initialized. Reset does not erase SRAM arrays. job_init clears low/raw validity only;it is legal only when CI is idle. A fault invalidation enters HALT and clears validity. TEST_SCAN holds normal state and masks actions;reset before returning from arbitrary scan loading.

## 3. Controller-side ports

Unless ranged, signals are one bit. Bundles are separate named fields,not wired-OR connections.

|Direction / peer|Signal|Meaning|
|---|---|---|
|Input / infrastructure|CLK,RST_N,TEST_SCAN|Shared rising-edge clock and synchronous reset/test control|
|Input / controller|job_init,invalidate_job|Clear final-word metadata at START;halt on acknowledged service/postprocess fault|
|Input / controller|ci_req_valid,ci_target[1:0],ci_op[1:0]|One logical array request|
|Output / controller|ci_req_ready,ci_idle|Can capture a new request;no outstanding transaction and periphery idle|
|Input / AGU|ws_addr[4:0],da_row[3:0],da_col[3:0],dm_addr[3:0]|Binary addresses selected by target/operation into ADDR_REG|
|Input / serial data path|host_w_data[15:0]|Low16 serial payload bits for Weight SRAM writes|
|Input / formatter|fmt_row_data[15:0]|Packed activation row;controller already qualifies request with fmt_row_valid|
|Input / CCU|ccu_acc[31:0]|Stable raw accumulator for low/high DOMEM writes|
|Output / controller|ci_rsp_valid,ci_rsp_error|Held physically completed status,or locally rejected internal command|
|Input / controller|ci_rsp_ready|Accept held response exactly once|
|Controller→CCU routing|acc_clear,mac_en,ccu_sub|Existing controller intents pass through CI control routing with reset/test/HALT masking;no duplicated arithmetic/control registers|
|Output / CCU through existing routing|ci_prod_data[15:0],ci_prod_valid|Held normalized product vector for a successful DAMEM COMPUTE response|
|Output / postprocess path|raw_data[31:0],raw_valid|Complete DOMEM readback word;availability indication gated by controller POST_REQ|

Target codes00=Weight SRAM,01=DAMEM,10=DOMEM,11reserved. Op codes00=READ,01=WRITE,10=COMPUTE,11reserved.

|Legal operation|Address captured|Write data captured|Successful response action|
|---|---|---|---|
|Weight WRITE|ws_addr5|host_w_data16|Status only;controller advances completed-weight count|
|Weight READ|ws_addr5|None|Periphery retains selected16-bit weight plane for DAMEM;CI returns status|
|DAMEM WRITE|{0,da_row4}|fmt_row_data16|Status only;controller advances row index|
|DAMEM COMPUTE|{0,da_col4}|None|Capture selected normalized16 product bits in DATA_REG|
|DOMEM WRITE|{0,dm_addr4}|dm_addr[0]?ccu_acc[31:16]:ccu_acc[15:0]|Status only;controller commits dot only after high write|
|DOMEM READ low|{0,dm_addr4},LSB0|None|Capture LO_REG16,set LOW_PENDING|
|DOMEM READ high|{0,dm_addr4},LSB1|None|Requires LOW_PENDING;capture DATA_REG16,set RAW_VALID,clear LOW_PENDING|

The low/high DOMEM reads are the same READ opcode;address bit0 identifies the half. High-read-without-low is rejected locally. The existing controller guarantees the same slot for the pair;there is no extra slot-tag register in this minimal CI. Assert matching `{dm_addr[3:1]}` across the pair in simulation. This is a controller/CI scheduling invariant,not protection against arbitrary independent memory clients.

Unsupported target/op combinations return an error response without issuing a macro command. Host command range/order checks happen before CI as already defined in controller/AGU;do not confuse those rejected host commands with a failed accepted CI service. Narrow addresses come from AGU;their zero-extension must not alias larger host addresses.

## 4. Custom-periphery boundary

These are proposed synchronous logical ports around the original custom memory/periphery,not raw transistor pins or evidence of characterized cells.

|Direction|Signal|Required meaning|
|---|---|---|
|CI→periphery|m_req_valid|Held command offered while ISSUE|
|Periphery→CI|m_req_ready|Can accept command once|
|CI→periphery|m_target[1:0],m_op[1:0],m_addr[4:0],m_wdata[15:0]|Captured stable fields;write data meaningful only for WRITE|
|Periphery→CI|m_idle|No outstanding macro operation/response;ready for a new CI transaction|
|Periphery→CI|m_rsp_valid,m_rsp_error|Held logical completion/error;not an unqualified narrow analog pulse|
|Periphery→CI|m_rdata[15:0]|Read word or normalized product vector valid through completion acceptance|
|Periphery→CI|m_quiescent|Physical drive/evaluation sequence safely finished;no active unsafe pulse. A response can still be pending|
|CI→periphery|m_rsp_ready|CI accepts/captures the held completion when WAIT and quiescent|

m_idle differs from m_quiescent: the physical array can be quiet while a logical response is held. The periphery must return to idle after CI acknowledges its response,before CI exposes a new idle acceptance opportunity. A completion may arrive before CI enters WAIT,but it must remain valid/data-stable until accepted. Do not implement a valid pulse that depends on ready already being high.

For writes,success means the addressed word was physically written and the sequence is safe to end. For reads/products,success means the correctly captured/restored bits meet the CI capture edge's setup/hold. Error completion must also wait until safe/quiescent. A timer reaching its nominal terminal count by itself does not prove these conditions;characterization and RTL/AMS integration must establish them.

Block08 makes the detection limit explicit:the MVP has no analog write-success detector/ECC/read-verify circuitry. Its completion reports execution of a characterized timed sequence;it cannot independently diagnose every physical wrong bit orfailed write. m_rsp_error covers supported logical/protocol conditions (including compute without valid weights);testbench error injection exercises recovery. Circuit andend-to-end checks must establish actual memory correctness.

The weight16 latch/buffer already belongs to the selected Weight SRAM/periphery path and drives DAMEM directly as in the original proposal. It must retain the selected plane across eight p operations. CI's DATA_REG is reused for products and therefore is **not** that persistent weight-plane latch. Weight-plane validity/reset/overwrite checks belong in the periphery/memory review.

For COMPUTE,m_rdata16 is the selected column's16 logical products. [Block10](10-damem.md) defines per-row16:1 selection andNAND-to-product normalization inside DAMEM's existing edge/localperiphery;256 cell outputs remain independent until selection. B08 RET_HOLD captures normalized16 before cleanup,thenCI captures heldsafecompletion. Actual9T transistor connections,restoration/output loading andphysicalvalidwindow remain unverified. CI isolates consumer backpressure from raw nodes;no extra standalone capture/bridge or256-bitregister is added.

## 5. FSM and handshake equations

|Code|State|Main action|Next|
|---|---|---|---|
|000|IDLE|Accept one controller request when periphery idle;capture fields/write payload|Legal→ISSUE;illegal/high-without-low→RESP with error|
|001|ISSUE|Offer stable captured fields with m_req_valid|m_req_fire→WAIT|
|010|WAIT|Wait for valid andquiescent macro completion;capture appropriate response bits|m_rsp_fire→RESP|
|011|RESP|Hold status/products until controller acceptance|Success ack→IDLE;error ack/invalidation→HALT|
|100|HALT|No requests,captures,response or raw/product valid|RST_N only→IDLE|
|101…111|Illegal|Safe inactive outputs;no macro issue|HALT;simulation assertion|

Proposed control contract,not delivered RTL:

```verilog
run = RST_N && !TEST_SCAN;
ci_idle = run && (STATE_Q == IDLE) && m_idle;
ci_req_ready = ci_idle;
ci_req_fire = ci_req_valid && ci_req_ready;
m_req_valid = run && (STATE_Q == ISSUE);
m_req_fire = m_req_valid && m_req_ready;
m_rsp_ready = run && (STATE_Q == WAIT) && m_quiescent;
m_rsp_fire = m_rsp_valid && m_rsp_ready;
ci_rsp_valid = run && (STATE_Q == RESP);
ci_rsp_error = ERROR_REG;
ci_rsp_fire = ci_rsp_valid && ci_rsp_ready;
ci_prod_valid = ci_rsp_valid && !ERROR_REG && cmd_is_DAMEM_COMPUTE;
ci_prod_data = ci_prod_valid ? DATA_REG : 16'd0;
raw_valid = run && RAW_VALID && (STATE_Q != HALT);
raw_data = raw_valid ? {DATA_REG,LO_REG} : 32'd0;
```

Capture registers only on the relevant accepted event. No WAIT reissues a command;no held RESP recaptures/recomputes. No new controller request is accepted in RESP,even on its acknowledgement edge;this simple design deliberately has no zero-bubble simultaneous replacement.

**Do not put invalidate_job into the combinational ci_rsp_valid equation.** Controller generates fault invalidation from an accepted error response;masking valid by that same event would create a feedback loop. Invalidation synchronously changes CI to HALT and clears low/raw metadata after the error is accepted. Controller must only invalidate a live CI transaction after safe/quiescent completion. Postprocess faults occur while CI is idle. Reset during active analog pulses still requires the later periphery reset/disable design;logical FSM reset alone cannot prove safe physical abort.

job_init does not clear a live command or shared data;it is permitted only in idle and clears low/raw validity for the new job. Reset overrides test;test holds normal state;fault invalidation overrides normal transitions. HALT cannot be cleared by job_init,CLEAR_STATUS or a new command.

## 6. Response routing and one CCU update

A successful COMPUTE completion captures m_rdata into DATA_REG while entering RESP. The periphery can then release its temporary result after its own response handshake;CI retains the product vector until controller/CCU consumes it.

In controller MAC_WAIT:

```verilog
ccu_prod_valid = in_MAC_WAIT && ci_prod_valid;
ci_rsp_ready = ci_rsp_error || ccu_prod_ready; // only in MAC_WAIT
mac_fire = ccu_prod_valid && ccu_prod_ready;
```

Success response acceptance and mac_fire must be the same edge. p/q stay unchanged until that edge and supply the CCU shift/sign metadata;no duplicate p/q registers are added to CI. On error,acknowledge the response without product-valid or arithmetic. Other memory WAIT states consume status-only responses normally.

The original controller→CI→CCU control path remains: forward acc_clear/mac_en/ccu_sub with reset/test/HALT masking. acc_clear is allowed in controller DOT_INIT even though no memory request occurs;do not require a new CI request to clear the CCU. [Block11](11-ccu.md) defines mac_en as MAC_WAIT state permission,not mac_fire itself;ccu_prod_ready=run&&mac_en&&!acc_clear independently of product-valid. Only successful valid/ready produces mac_fire andarithmetic. Do not derive mac_en from mac_fire,whichwouldform a ready/fire loop. These are combinational control routes,not additional state in the47-bit count. CCUholds oneACC32 through both DOMEMwordwrites;no extra resultregister is required.

This refines the earlier requirement to hold products through stalls: temporary physical capture is still required at the macro edge,while prolonged CCU backpressure is absorbed by the existing shared CI transaction register. It does not require raw9T dynamic nodes to remain valid indefinitely.

## 7. DOMEM low/high assembly without another32-bit bank

On **any accepted new CI request**,clear RAW_VALID. Clear LOW_PENDING unless the request is a legal matching-sequence DOMEM high read. A low read starts a fresh pair;its successful macro completion loads LO_REG andsets LOW_PENDING. A following high read captures DATA_REG andsets RAW_VALID only on successful completion. Errors clear both validity bits;they must never expose an old high word with a new low word.

Controller consumes the high-read status response before POST_REQ. During POST_REQ/POST_WAIT it issues no memory command;DATA_REG andLO_REG therefore retain the raw32-bit sum. Gate post_req_valid with raw_valid andci_idle. The postprocessor's own acceptance/state prevents repeated processing.

raw_valid is a held availability flag,not an autonomous stream with an implied enqueue each clock. It need not clear when postprocessing accepts;the next CI request or job/reset/fault clears it. The controller must not issue that next request until the current output byte is stored. This is the accepted sequential schedule's lifetime contract. If later overlapped memory/postprocessing is added,this sharing must be revisited.

Example: low read0xBEEF→LO_REG=0xBEEF,raw_valid0. High read0xFFFF→DATA_REG=0xFFFF,raw_valid1 andraw_data=0xFFFFBEEF (signed−16657). A failed high read leaves raw_valid0 andtriggers fault recovery;there is no publish of a partial pair.

[Block12](12-domem.md) now defines the DOMEM draft:16×16 bits hold exactlyeight32-bit sums;row2s low,row2s+1 high. Proposedpaper8T usesportAwrite/portBread sequentially,withshared4→16decode andseparategatedWL banks;cellchoiceisstillopen. The pairisnotanatomic32-bitwrite:controllerprotectsvisibilityuntilbothphysicalwritescomplete anddoesnotstartfinalreads untilalleightcommits. Correctlow/highslotmatchingisanassertedcontrollerinvariant,notanadditionalCIaddresstagcomparison. No extra32-bitbridge/DOMEMregisterbank is added.

## 8. Four edges, not one completion assumption

|Event|Stored/observed action|Who may change afterwards?|
|---|---|---|
|A:ci_req_fire|Capture command/address andwrite data|Formatter/host may release payload;CI owns its copy|
|B:m_req_fire|Periphery accepts captured command|CI still holds command/data throughout physical operation|
|C:m_rsp_fire|Safe physical completion;capture products/read word/error|Periphery may release its result;CI owns held response|
|D:ci_rsp_fire|Controller/CCU accepts completion exactly once|Controller may advance indices;CI returns idle orhalts|

A,B,C,D can be separated by arbitrary protocol stalls. The design uses separate ISSUE/WAIT/RESP phases;no latency/frequency is claimed. Actual physical safe sampling constraints limit how the periphery creates C,andmust be characterized before selecting clocks/pulse widths.

## 9. Implementation and validation plan

**Verilog:**47 proposed register bits,FSM,source/address muxes,low/high metadata,response/product/raw routing andport-level assertions. A behavioural periphery stub can exercise legal/delayed/error cases before circuit integration. Stub completion is not evidence that a real SRAM works.

**Custom/Cadence next:** characterize each memory write/read/compute operation andexisting capture/weight-hold circuitry;define target-specific pulse sequences,quiescence andsetup/hold windows;wrap them with the same logical handshake. No analog timing is assigned by this CI draft.

**RTL/AMS checks planned:** all six target/op combinations,invalid combinations,one outstanding request,field/payload stability after A,backpressure before B/C/D,no duplicated command/MAC,formatter release after A,weight-plane retention across eight products,success/error only after quiescence,low/high ordering andslot-pair invariant,no RAW_VALID before high success,raw lifetime through postprocess,write halves/commit timing,reset/test/HALT/invalidation andcomb-loop-free error acknowledgement. Randomize independent macro/controller stalls in the behavioural testbench;later replace stub with characterized macro models.

**Synthesis/timing:** check actual inferred register count,paths into DATA_REG from macro outputs,control/handshake feedback,CCU response path,output loads andmacro-boundary constraints.47 bits is not achieved area,power orspeed. No timeout/retry/hardware watchdog is added;missing completion waits for host/testbench timeout/reset.

Local diagram/XML/link/storage checks andvisual review are documentation checks only. No RTL,circuit,synthesis,DRC/LVS orphysical timing run has occurred for this draft.

## 10. Regeneration and manual version

From the team checkout:

```sh
node docs/architecture/blocks/render-07-cim-interface.cjs
```

Manual review: open DOCX§4 CI/periphery paragraphs andthe SVG/PNG. Trace target/op/address→CMD_REG→macro,three write sources→shared DATA_REG→macro,andmacro result→DATA_REG/LO_REG. Trace STATE/metadata feedback,clock/reset/test andthe four event enables. Walk a DAMEM write across A/B/C/D with formatter data changing after A;confirm the captured word remains held. Walk a compute with CCU stalled after C;confirm products remain held/no repeated update. Walk low0xBEEF/high0xFFFF andpostprocess,then failed high read. Verify no new CI request until postprocessing finishes;trace accepted error→synchronous HALT without a combinational valid/invalidation loop. These are supplied manual review steps;local automated generation/checks andimage inspection were executed,noCadence/GUI design edit.

## Sources

- [`without_security.docx`](</Users/ireneli/Library/Mobile Documents/com~apple~CloudDocs/School/Ece1388/without_security.docx>),§4 CI andWL/pulse hierarchy,§5 Weight→DAMEM→CCU↔DOMEM,§6 final-only postprocessing,§8 clock/reset/test,§10 sequence. No stable DOCX pages.47-bit architecture andprecise handshakes are engineering proposals.
- [`getPDF.jsp.pdf`](</Users/ireneli/Library/Mobile Documents/com~apple~CloudDocs/School/Ece1388/getPDF.jsp.pdf>),§II-A/B/C,journal1502/PDF3;Figs3–4,journal1503/PDF4,for source array/CCU relationships andper-cell product outputs. This reduced CI is not a claimed paper register implementation.
- [Block03](03-controller.md),one outstanding operation/held response/MAC_WAIT andpairedDOMEM states;[Block04](04-agu.md),address mapping;[Block06](06-formatter.md),CI captures accepted row before formatter release. Current user choices:[project context](../project-context.md).
