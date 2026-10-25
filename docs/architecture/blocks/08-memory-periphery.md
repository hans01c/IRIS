# 08 — WL drivers, pulse sequencing and memory periphery

Hardware proposal v1, October25,2026. The user selects **clock-counted phases first**, adding short pulse shaping only if circuit simulation requires it. This replaces the older team's proposed delay chains/trim settings for the MVP; it does not prove that whole-clock windows suit the eventual cells. No new top-level unit,PLL,clock domain or trim CSR is added.

[Hardware SVG](08-memory-periphery-v1.svg) · [PNG](08-memory-periphery-v1.png) · [CIM Interface contract](07-cim-interface.md)

![Memory periphery hardware](08-memory-periphery-v1.svg)

## 1. What this block does

CI supplies a stable target,operation,address and write word. This block generates the properly ordered array controls,drives the loaded lines,captures read/products before their valid window closes,then reports a held completion to CI.

It contains two kinds of implementation inside the original periphery boundary:

|Part|Implementation work|
|---|---|
|Phase FSM,counter,constant duration lookup,registered control strobes,handshake/valid/error logic|Verilog plus synthesis/timing checks|
|Wordline/weight-line buffers,write drivers,precharge/equalization,sensing,physical capture/restoration circuits|Custom schematic/layout and transistor/post-layout simulation|
|Binary decoders and output selection|Digital logic physically near the arrays;choose standard/custom implementation during macro integration|

The cells themselves remain in the original Weight SRAM,DAMEM andDOMEM units. Decoders/sense/write circuits described here and on their memory sheets are the **same distributed periphery**,not duplicate hardware. Physical placement should keep each driver/sense circuit near the lines it serves.

The two meanings of “WL” must stay distinct: a **wordline** selects an SRAM storage row; a **weight line** supplies a weight bit to the16 NAND inputs across one DAMEM row. Applying weights for multiplication must not assert DAMEM's storage-write wordline.

## 2. Digital storage and clocks

|Register/group|Bits|Purpose|
|---|---:|---|
|PH_STATE|4|Eleven phase/handshake states below|
|PH_COUNT|CW|Counts0…Nphase−1;clears on each phase entry|
|CTRL_Q|7|Registered logical PRE,WDRV,WWL,RWL,SAE,EVAL,CAP qualifiers|
|W_HOLD|16|Retained selected weight plane;capture only after a Weight READ|
|RET_HOLD|16|Captured DOMEM read or selected DAMEM products;hold through recovery/response|
|W_VALID|1|Weight plane available for COMPUTE|
|ERROR_Q|1|Held logical operation error|
|Total|45+CW|Logical storage model;actual sensing/latch implementation may change physical count|

`CW=max(1,ceil(log2(NMAX)))`,where NMAX is the largest nonzero configured phase duration. Counts represent0…N−1;no wrap is used to signal completion. Phase durations are compile-time constants selected by target/op/phase,not new software-programmable registers. CAPTURE is one capture state;all other used timed phases have positive integer durations chosen after characterization. A disabled/nonapplicable phase is explicitly skipped or holds safe controls,not a zero-count underflow.

Validate every configured count fits1…2^CW at elaboration. Invalid target/op codes use a separately defined safe recovery profile;they must not index an undefined duration entry orproduce X controls.

Use the existing system CLK. PH_STATE,PH_COUNT andCTRL_Q use edge-triggered registers. W_HOLD/RET_HOLD are described behaviourally as clock-enabled16-bit capture registers;the physical sense/latch/FF implementation must provide the same capture-and-hold contract. CAP is a clock enable,not a new RTL-generated clock.

**Registered strobes matter:** raw binary state/counter decode must not directly drive sensitive wordlines. Register the next phase's qualifiers in CTRL_Q,then qualify them with a stable target/address and buffer them. Keep CI fields stable throughout the macro transaction. Precharge-to-access transitions include a dedicated GAP;write-driver release includes a separate hold phase. Verify physical skew/glitches after layout rather than assuming registration alone removes every hazard.

## 3. CI-side inputs and outputs

The logical handshake matches block07. Widths without ranges are1bit.

|Direction|Signals|Meaning|
|---|---|---|
|Input|CLK,RST_N,TEST_SCAN|Common clock/reset/test;enter test only while idle|
|Input|m_req_valid,m_target[1:0],m_op[1:0],m_addr[4:0],m_wdata[15:0]|Stable captured CI command;write data meaningful for WRITE|
|Output|m_req_ready,m_idle|Normal operation and IDLE;one request can be accepted|
|Input|m_rsp_ready|CI accepts held completion/data|
|Output|m_rsp_valid,m_rsp_error,m_rdata[15:0]|Held completion,logical error andcaptured result|
|Output|m_quiescent|Recovery has finished andall active control qualifiers are off;may be true while a response is held|

No second target/address/write-data register is required here: CI already captures them andholds them from its request acceptance through macro completion/response. Assert this lifetime in the integration testbench. A future independent macro client would need its own capture/arbitration contract.

`m_idle` is true only in IDLE. `m_quiescent` is true in IDLE,RESP orHALT only after recovery andwith CTRL_Q inactive. A nonzero retained weight line is allowed: quiescent means no unsafe access/write/evaluation sequence,not every electrical node at0V. These signals describe the characterized control sequence;they are not analog voltage monitors.

## 4. Array-facing ports and driver ownership

Names below are **active-high logical requests**. Translate polarity locally if the selected transistor circuit uses active-low PRE/SAE,etc. Bitlines are analog nets within each macro;do not treat BL/BLB as ordinary top-level digital data ports.

|Array/path|Digital inputs received here|Driven controls/data toward array|Data returned from array edge|
|---|---|---|---|
|Weight SRAM32×16|addr5,write data16|ws_wl[31:0],ws_pre,ws_sae,ws_wdrv_en,ws_wdata[15:0]|ws_sensed[15:0] into W_HOLD|
|DAMEM16×16 storage write|addr4,write data16|da_wwl[15:0],da_wdrv_en,da_wdata[15:0];full-row write|No ordinary DAMEM read required by this MVP|
|DAMEM computation|column4,retained weight16|weight_lines[15:0],da_col_sel[3:0],optional da_pre/da_eval requests if cell needs them|da_product_selected[15:0],already selected/restored logical products|
|DOMEM16×16|addr4,write data16|dm_wwl[15:0],dm_rwl[15:0],dm_pre,dm_sae,dm_wdrv_en,dm_wdata[15:0];logicalenables maptoarray-localdrivergating|dm_sensed[15:0] into RET_HOLD|

Weight SRAM is provisionally shown with a shared normal-access WL;its exact8T port/feedback topology is reviewed in block09. [Block12](12-domem.md) now proposespaperFig4(b)8T forDOMEM,restrictedtoportAwrite/portBread;theuserhasnotconfirmedthatcellchoice. Logicaldm_wwl_en/rwl_en gateone shared4→16decode into physicalWL_A/WL_B;dm_pre/senseapplytoBreadpath,dm_wdrvtoAwritepath. Array-localdecoder/driversarethesameinstances,nottwoadditionalsets. NoA/Baccessoverlapissupported,evenfordifferentaddresses. Theteamguide's1R/1Wdescriptiondoesnotverifyaread-isolated8Tnetlistorequivalencewiththepaper. No same-address simultaneous read/write behaviour is required.

[Block09](09-weight-sram.md) now retains the team's8T feedback-cut cell in normal mode by user choice;the transistor netlist is still unverified. Its whole local macro uses ws_addr5 plusws_wl_en (target-qualified RWL OR WWL),write/precharge/sense controls anddata16. The resulting ws_wl32 is internal to that macro's decoder/driver boundary. These are two views of the same distributed periphery,not two decoder/driver instances. FBC feedback stays enabled withverified fixed electrical levels;noPUF controls oradditional capture register are added.

One5→32 Weight row decode andone4→16 decode per16-row array supply target-qualified driver banks. DOMEM can share the decoded row index andgate separate read/write driver banks because operations are sequential. No decoded row from one array may enable another array. The actual driver transistor dimensions,stages andline capacitances remain uncharacterized.

[Block10](10-damem.md) places sixteen16:1 product selectors andpolarity/restoration inside the existing DAMEM edge/localperiphery. For each row k,select its cell at column `8g+p`;do not tie independent DOUTs together. The resulting da_product_selected16 feeds the already-budgeted RET_HOLD16 during CAPTURE,before cleanup. The paper Fig.4(a) doesnot show a separate3T precharge/evaluate clock pin;conditional da_pre/eval requests do not establish added cell transistors. Actual output levels/restoration,loadedselection delay andvalid window remain unverified.

## 5. Weight latch and buffer workflow

1. Weight READ precharges/activates/senses the selected Weight SRAM row.
2. In CAPTURE,load its16 sensed bits into W_HOLD andset W_VALID.
3. Sixteen physical buffer channels drive `weight_lines[k]`. Each drives the16 DAMEM NAND inputs in row k,plus wire/parasitic load.
4. Keep W_HOLD unchanged through all eight p operations for the current q. The existing controller then reads the next weight plane.
5. An accepted Weight WRITE invalidates W_VALID;reset/error also invalidates it. COMPUTE without W_VALID returns an error without evaluation.

Weights remain stable during each compute precharge/evaluate/capture interval. The old team note “two cycles for two inputs” is from another schedule;the present one-CCU schedule holds a plane for **eight successful p operations**,including their stalls. It does not assert that eight operations take eight clocks.

W_HOLD is independent of CI's shared DATA_REG. RET_HOLD is also physically necessary in this contract: capture read/products **before** disabling evaluation/sensing,then hold through cleanup andCI acceptance. CI subsequently retains its own digital copy through CCU stalls. These serve different lifetimes;neither is an added standalone top-level bank.

## 6. Phase FSM

|Code|State|Action / exit|
|---|---|---|
|0|BOOT|All controls off;wait characterized reset-release/recovery interval,then IDLE|
|1|IDLE|Controls off;accept one macro request;legal→PREP,invalid→RECOVER with error|
|2|PREP|READ:precharge selected read path;WRITE:set write data/enable with WL off;COMPUTE:prepare only the selected cell's required path|
|3|GAP|Precharge off andwordlines off;allow nonoverlap. WRITE keeps data drivers enabled|
|4|ACCESS|WRITE:assert selected write WL;READ:assert selected read WL;COMPUTE:allow selected product path to settle/evaluate|
|5|SENSE|READ:enable selected sensing after sufficient development;COMPUTE:maintain valid product conditions;WRITE skips this state|
|6|CAPTURE|One capture edge into W_HOLD orRET_HOLD while source is still valid;WRITE skips|
|7|RELEASE|Lower WL/evaluation/sense controls;WRITE still holds drivers/data for required hold time|
|8|RECOVER|All active controls off;wait for line/driver recovery,then RESP|
|9|RESP|Assert held completion/quiescence;CI acknowledgement→IDLE,orHALT after error|
|10|HALT|Controls off,weight invalid;reset required|
|11…15|Illegal|Safe inactive requests;HALT plus simulation assertion;physical fault safety still needs verification|

Read/compute:PREP→GAP→ACCESS→SENSE→CAPTURE→RELEASE→RECOVER→RESP. Write:PREP→GAP→ACCESS→RELEASE→RECOVER→RESP. Every timing phase holds until its selected positive duration expires;PH_COUNT resets on entry. CAPTURE's departing edge loads its selected register exactly once.

CTRL_Q fields are `{CAP,EVAL,SAE,RWL,WWL,WDRV,PRE}`. The target/op decode determines which array receives each registered qualifier. Useful nominal phase patterns:

|Operation / phase|PRE|WDRV|WWL|RWL|SAE|EVAL|CAP|
|---|---:|---:|---:|---:|---:|---:|---:|
|READ PREP|1|0|0|0|0|0|0|
|READ GAP|0|0|0|0|0|0|0|
|READ ACCESS|0|0|0|1|0|0|0|
|READ SENSE|0|0|0|H|1|0|0|
|READ CAPTURE|0|0|0|H|1|0|1|
|WRITE PREP/GAP|0|1|0|0|0|0|0|
|WRITE ACCESS|0|1|1|0|0|0|0|
|WRITE RELEASE|0|1|0|0|0|0|0|
|COMPUTE PREP|D|0|0|0|0|0|0|
|COMPUTE GAP|0|0|0|0|0|0|0|
|COMPUTE ACCESS/SENSE|0|0|0|0|0|E|0|
|COMPUTE CAPTURE|0|0|0|0|0|E|1|
|RECOVER/RESP/IDLE/BOOT/HALT|0|0|0|0|0|0|0|

H is a compile-time,cell-specific choice of whether read WL must remain asserted through sensing/capture. D/E are present only if the chosen3T/output path requires precharge/evaluate control;they are not permission to add transistors silently. For a static path,the equivalent compute phases provide settling/capture qualification without inventing a cell clock. Source selection andoutput isolation must match the real schematic.

Single-ended sensing may use a restoring inverter instead of a clocked differential SA. The logical SENSE phase still reserves settling time,while the unused physical SAE pin can be absent in that circuit adapter. Do not select a sense topology solely because the arrays are small;verify it under extracted loading andvariation.

## 7. Timing feasibility and what must be measured

Clock-counted timing is feasible only if **one common Tclk plus integer phase counts** satisfies all minimum **and maximum** windows across the supported conditions. Slowing the clock is not automatically safe for dynamic/leaky nodes.

For each target/op,characterize at least:

|Measurement|Use in phase selection|
|---|---|
|Precharge/equalization settling andresidual pattern error|Minimum PREP duration|
|Precharge-off→WL/evaluation separation including skew|GAP/nonoverlap bound|
|Write bitline setup,minimum write WL width andany maximum safe exposure|PREP/ACCESS bounds|
|Write data hold after actual WL falls|RELEASE bound;drivers remain active|
|Read bitline development/sense offset andread-disturb exposure|ACCESS/SENSE min/max bounds|
|Sense/restorer/output-mux delay andcapture setup/hold|SENSE/CAPTURE placement|
|Dynamic DOUT valid/retention window,if applicable|Upper bound on time before capture andon evaluate phase|
|WL/SAE/eval deassertion andline recovery|RELEASE/RECOVER before m_quiescent|
|Weight latch/buffer delay under16 input loads per line|Time allowed before product sampling|

Examples of **constraints**,not supplied timing values:

```text
Nprep*Tclk >= required precharge or write-data setup, including margin
Ngap*Tclk >= required nonoverlap plus physical skew allowance
Naccess*Tclk meets both the characterized minimum and maximum access exposure
t_capture is inside the valid output window, with capture setup/hold margin
Nrelease*Tclk >= write-data hold after actual WL deassertion
Nrecover*Tclk >= physical return-to-safe time
```

Include clock/driver/sense skew andextracted wires in those inequalities. Find a jointly feasible clock/count set before claiming the selected architecture works. If none exists,add the smallest necessary local pulse shaping orrevisit the cell/sense circuit;the user has authorized that contingent path. Do not force a slower clock andignore a maximum dynamic evaluation window.

The paper's subcycle CPU timing(Fig6) andteam guide's illustrative `tcim=1` do not establish MVP pulse widths. No target frequency,process-corner list,trim values or achieved latency is invented here.

## 8. Completion,error,reset andtest

Normal completion is generated after the **characterized sequence** captures any required data andfinishes RECOVER. m_rdata selects W_HOLD for Weight READ,RET_HOLD for DOMEM READ/COMPUTE,andzero for writes/errors. Hold response/data until `m_rsp_valid && m_rsp_ready`;do not leave analog evaluation active while waiting.

ERROR_Q can flag illegal target/op,address high bit on a16-row target,orCOMPUTE without valid retained weights. There is **no analog failure detector/ECC/read-verify circuit** in this MVP:the logic cannot automatically detect every marginal cell,wrong bit orfailed physical write. Correctness comes from circuit characterization andend-to-end comparison;simulation may inject additional errors to test CI recovery. Earlier “successful write completion” contracts therefore mean a validated timed write sequence,not proof from an on-chip write-success sensor.

Reset forces logical controls inactive andreturns state to BOOT,clears ERROR/W_VALID,andinvalidates responses. BOOT waits before accepting work. Asserting reset during a write can truncate it andleave an uncertain word;require reset/reload as already agreed. The physical shutoff order,output polarities andsupply/pad behaviour must be checked in transistor simulation. A logical reset mask is not a verified safe analog abort.

Enter TEST_SCAN only with the macro idle,orunder reset. Freezing a live ACCESS state could stretch WL/evaluation past its valid window;do not use normal scan hold as a way to pause an analog operation. Scan/test coverage of these registers andhard-macro observation is reviewed later.

## 9. Build and validation procedure

1. **Behavioural Verilog:** implement phase/state/counter/control-enable model with symbolic compile-time durations andshared CI ports. Use array stubs only for sequencing tests;do not label their fixed delays as measured cell timing.
2. **Single cells andminimum peripherals:** in the later Weight/DAMEM/DOMEM reviews,freeze actual cell topologies/polarities andsense/capture circuits. Verify basic reads/writes/NAND truth table andstorage retention. Build driver loads from actual pin/wire capacitance,not guessed zero-load nodes.
3. **Loaded transistor simulations:** exercise worst transition directions,data patterns,selected/unselected rows,weight-line16-cell fanout andproduct selection. Measure the timing entries above under the available PDK corners/supply/temperature andmismatch methodology. Record what was actually simulated.
4. **Choose clock/counts:** solve the combined min/max timing constraints;set constants/CTRL_Q profiles. If pulse shaping is necessary,document its target/path andcharacterize it before integration.
5. **RTL assertions:** legal/state paths;one request/one completion;one capture;no PRE with active write/access on a shared path;onehot0 WL per target;inactive nonselected arrays;write-data hold;stable W_HOLD across p operations;response held with all access controls off;reset/BOOT/test/HALT;no compute before weight capture.
6. **Macro integration:** bind the digital phase controller to characterized circuits/models;run end-to-end CI/controller jobs andbackpressure tests. Demonstrate captures happen within valid windows andquiescent follows actual deassert/recovery.
7. **Layout andpost-layout:** DRC/LVS for custom circuits,extract loaded nets,reread measured timing/settling andupdate cycle constants/clock constraints. Report failures andtiming margins;do not infer full-chip success from an isolated latch orcell.

No Cadence design orremote command was executed in this review. No numerical timing is available yet. Current checks are source/diagram/interface consistency only. Exact GUI instructions will use the applicable manual/installed forms once a particular circuit/library is chosen.

## 10. Regeneration and manual review version

From the team checkout:

```sh
node docs/architecture/blocks/render-08-memory-periphery.cjs
```

Manual review: open DOCX§4 andthe SVG/PNG,then the team's `pulse-gen.js`/`wl-driver.js`. Trace CI fields into phase selection/address decode;trace PH_STATE/PH_COUNT feedback into registered CTRL_Q;follow each target's WL/PRE/write/sense/evaluation request. Trace Weight sensed16→W_HOLD→16 buffers→DAMEM weight lines,andselected product/DOMEM sensed16→RET_HOLD→held CI response. On paper walk one read andone write through the phase table,then eight p operations with one unchanged weight plane. Verify no storage-write WL during COMPUTE,precharge/access nonoverlap,capture before release,write-driver hold after WL falls,andquiescent only after RECOVER. These are repetition steps;local automated source/PDF rendering anddiagram checks/inspection ran,noGUI/Cadence design edits.

## Sources

- [`without_security.docx`](</Users/ireneli/Library/Mobile Documents/com~apple~CloudDocs/School/Ece1388/without_security.docx>),§4 CI→WL/pulse hierarchy,§5 arrays/compute,§8 single-clock/reset/test,§10 sequence;no stable DOCX pages.
- [`pulse-gen.js`](../../discussion/cim-chip-guide/blocks/pulse-gen.js),tasks/floorplan/signals:older delay-chain+3-bit-per-pulse trim proposal;[`wl-driver.js`](../../discussion/cim-chip-guide/blocks/wl-driver.js),tasks/signals:16 retained weights,16 NAND loads per line;[`damem.js`](../../discussion/cim-chip-guide/blocks/damem.js),tasks/about/signals:unresolved dynamic/static3T timing and256 independent outputs. Clock-counted-first approach is the user's current choice;old two-cycle reuse/trim/tcim examples are not current timing facts.
- [`getPDF.jsp.pdf`](</Users/ireneli/Library/Mobile Documents/com~apple~CloudDocs/School/Ece1388/getPDF.jsp.pdf>),§II-A,journal1502/PDF3;Figs3–4,journal1503/PDF4 show pulse/sense/latch/buffer support;Fig6 is CPU-mode subcycle timing,not this MVP's schedule.
- [`CMOS VLSI Design,4th edition`](</Users/ireneli/Library/Mobile Documents/com~apple~CloudDocs/School/Ece1388/CMOS VLSI Design_ A Circuits and Systems Perspective.pdf>),§12.2.1/§12.2.1.1–2,printed500/PDF527 andprinted501/PDF528,read/write andstability;§12.2.3.1–3,printed511–512/PDF538–539,conditioning,sensing andlatching before precharge. Pages500 and512 visually inspected directly;additional pages read from existing local extraction. Textbook principles support the method,not numerical timing for these cells.
- User reply October25,2026:clock-counted phases first,contingent pulse shaping if necessary. [Block07](07-cim-interface.md),§§4–8 macro completion/retention contract. All precise state/count/control definitions here are engineering proposals.
