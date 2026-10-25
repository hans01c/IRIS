# 01 — Single-clock serial host interface

Status: **hardware proposal v1, with the two initial user decisions resolved**. Irene delegates framing to the simplest implementation and approves sequential load→compute→readback with status polling. We therefore use8-bit bytes,one command perCS_N transaction. The exact packet/opcodes/timing below are our concrete implementation proposal;they are not requirements from the DOCX or verified RTL. Neighbouring controller/config/buffer contracts remain to be reviewed. The user also confirms fixed8-bit operands/32-bit sums for block02;the serial32-bit payload can carry a weight word,register value or padded input/output byte independently of operand signedness.

## Purpose and source boundary

Receive configuration,plaintext model weights and activations;return status and completed results. `without_security.docx`§2 uses the same systemCLK as the core,with no separateSCLK;§8 includes normal/scan selection onMOSI/MISO. The older team `spi.js` describes separateSCLK/CDC/security and does not define this baseline's protocol.

[Current SVG](01-serial-v1.svg) · [PNG](01-serial-v1.png). The earlier `01-serial-draft.svg` is a historical unresolved sketch.

![Serial interface hardware v1](01-serial-v1.svg)

## 1. Pins and internal connections

All single-bit flags have width1. The proposed internal interface is routed within the original unit to the appropriate existing config/controller/input/output path;it is not a new bus subsystem.

|Direction|Signal|Meaning / destination|
|---|---|---|
|Input|CLK,RST_N,CS_N,MOSI,TEST/SCAN|Original pads;active-low select/reset|
|Input|req_ready|Selected destination can accept this request now;controller must also enforce the allowed job phase|
|Input|req_error|Invalid address/argument or forbidden operation;asserting this prevents a side effect|
|Input|rd_data[31:0]|Combinational selected config/status or output-register read value,valid at an accepted read edge|
|Input|scan_out|From selected digital scan chain|
|Output|MISO|Normal TX serial bit or scan_out,selected byTEST/SCAN|
|Output|req_valid,req_op[7:0],req_addr[7:0],req_wdata[31:0]|One request to the existing target path|
|Output|scan_in|MOSI in scan mode|

Acceptance is `req_fire = req_valid && req_ready && !req_error`. There must be no memory/control side effect when this is false. `req_valid` is issued only on the first TURN clock for a recognized command,in normal mode,with reset inactive andCS_N low. The selected destination must capture accepted write fields at that edge;the serial block does not hold them until the eventual SRAM write finishes.

`req_ready`/`req_error`/`rd_data` form a proposed same-clock acceptance/read contract. CSR and output-buffer register readback must be combinationally selectable before the acceptance edge. A custom SRAM operation is accepted into existing controller/CIM sequencing;it is not read or completed combinationally. If a later block needs registered read latency,this fixed response contract must be revised explicitly rather than returning stale data.

## 2. Small fixed transaction

Every transaction uses the same length,so no burst-length register or variable-length frame parser is needed:

|Phase|Clocks / bytes|Content|
|---|---|---|
|Request|48clocks /6bytes|OP8,ADDR8,DATA31:24,DATA23:16,DATA15:8,DATA7:0|
|Turnaround|8clocks /1byte time|Host sends dummy zeros;chip accepts or rejects the request and snapshots a reply|
|Reply|40clocks /5bytes|STATUS8,RDATA31:24,RDATA23:16,RDATA15:8,RDATA7:0|

Total96activeCLK edges per transaction,plus at least one complete deselected clock between transactions. This is a protocol count,not a measured frequency or inference latency. Every byte and the32-bit payload use most-significant bits/bytes first. For reads,the requestDATA field is ignored and the host sends zero. No checksum,burst,automatic address increment or additional serial pin is proposed.

ReplySTATUS00=OK,01=BUSY/retry,02=ERROR. Successful writes returnRDATA0. Successful reads return the selected value. Rejected requests returnRDATA0. The separate status byte distinguishes an error from valid read data equal to0,1or2. A read of an8-bit output register zero-extends that value to32bits.

Proposed opcodes:

|OP|Operation|ADDR / DATA meaning|
|---|---|---|
|01|WR_CSR|Register index;32-bit write value. START will be a control-register write,with its bit position defined in block02.|
|02|RD_CSR|Register index;read snapshot into reply|
|03|LOAD_W|Weight row index;16-bit weight word inDATA15:0 (Weight SRAM32×16 is now confirmed)|
|04|LOAD_X|Input-buffer byte index;activation byte inDATA7:0|
|05|READ_OUT|Output-buffer byte index;returns a zero-extended byte from the published bank|

These values are proposed encodings. ADDR8 does not enlarge a memory:the selected target must validate the actual row/buffer range. Unused payload bits on narrow writes are ignored. Controller review now restricts LOAD_W and LOAD_X to sequential addresses,with address0 restarting a batch;out-of-order writes getERROR. Target-side range/order checks are specified in block03/AGU/buffer review. No PUF/ASCON/CPU command or direct raw-DOMEM read is added. Whether later debug readback exposes raw sums is a separate decision,not silently covered by READ_OUT.

## 3. Internal hardware

|Element|Width|Action|
|---|---|---|
|RX_SHIFT|8|ShiftMOSI into a byte on selected request edges|
|BIT_COUNT|3|Count0…7;terminal compare marks each complete byte|
|BYTE_COUNT|3|Request bytes0…5;reply bytes0…4;reuse by state|
|OP_REG|8|Latch request byte0|
|ADDR_REG|8|Latch request byte1|
|DATA_REG|32|Append request bytes2…5,most-significant byte first|
|STATE_REG|3|Five states:IDLE,RX,TURN,RESP,HOLD|
|Reply selector|40combinational bits|Choose{OK,read-data},{OK,0},{BUSY,0}or{ERROR,0}|
|TX_SHIFT|40|Capture reply once,then serialize STATUS8+RDATA32|
|Decode/control|Combinational|Field loads,request routing,accept/reject,shift/count enables|
|Normal/scan mux|1-bit2:1|Select TX_SHIFT39 orscan_out|

The drawn state/register budget is105bits before synthesis,excluding downstream register banks/scan chains and gates. It is a planning count,not area. The40-bit TX register is the read snapshot and serializer;no duplicate32-bit reply buffer or FIFO is proposed.

On the eighth input bit,use the completed byte `{old_RX_SHIFT[6:0],MOSI}` for field capture. Capturing the oldRX register would lose the last bit. OP/ADDR/DATA remain stable through the request-acceptance edge.

## 4. Clock-by-clock behaviour

Host provides continuously runningCLK. Host changesMOSI/CS_N on falling edges. Chip registers use rising edges;host samplesMISO on falling edges after the chip's rising-edge update. This avoids a falling-edge chip register path while providing a half-cycle launch/sample interval;actual pad/setup/hold timing still requires verification.

Number selected rising edges1…96:

1. **1–48:** receive six request bytes. IDLE withCS_N low captures the first bit immediately;there is no hidden IDLE dummy bit. Field captures occur at8,16,24,32,40,48.
2. **49:** first TURN edge. For an unknown opcode,returnERROR withoutreq_valid. For a recognized opcode,returnERROR ifreq_error,otherwiseBUSY if!req_ready,otherwise accept once. Snapshot the chosen40-bit reply intoTX_SHIFT at this edge. Read data is sampled here,so counters/status cannot tear across reply bits.
3. **50–56:** finish the turnaround byte time;do not shiftTX. Physical memory service may continue independently.
4. **57:** first response bit is already held inTX_SHIFT39;do not shift before its first host sample. Host samples the statusMSB on the following falling edge.
5. **58–96:** shift once per rising edge;host samples the next bit on each following falling edge. Edge96 supplies the finalRDATA bit. EnterHOLD but keep the finalTX bit unchanged until deselection.
6. **After the final sample:** host raisesCS_N and holds it high through at least one fullCLK before another frame. HOLD discards extraMOSI bits and cannot issue a second request.

NormalMISO is simply the heldTX serial output whenTEST/SCAN0;outside the specified response window its value is ignored. No high-impedance pad behaviour is assumed or extra output-enable hardware implied.

## 5. Sequential-job policy and completion

LOAD_W andLOAD_X are allowed only in the load/idle phase. WR_CSR is allowed only when the controller permits configuration changes. While a memory write or inference is busy,mutating commands must getBUSY and have no side effects. RD_CSR remains available for status polling. READ_OUT requires a published completed output bank and no conflicting computation;otherwise returnBUSY.

OK acknowledges acceptance into the selected existing target,not physical completion or successful inference. The controller must keep the appropriate busy status asserted while servicing accepted memory loads and computation. Host polls status before another dependent load/start/read. Configuration/status distinguishes service busy,job completion and errors;see [block02](02-config-status.md) for the register bits and [block03](03-controller.md) for controller events. A reported service fault requires reset andconfiguration/data reload;CLEAR_STATUS alone does not recover the controller.

No simultaneous host writes/compute are required,even though original ping-pong banks remain. No pulse timing or one-cycle SRAM completion is assumed by the96-clock serial packet.

## 6. Reset,abort,scan and constraints

- Proposed reset is synchronous active-low for this interface. HoldRST_N low across at least two rising edges;release on a falling edge. Reset state,counters and serial field/TX registers;gate requests off while reset is active. This does not specify reset circuitry for every other project block or erase SRAM.
- CS_N high before edge49 aborts the unaccepted frame with no target side effect. Once the edge49 request has been accepted,deselection does not undo it;poll status. Reset/abort of the custom operation itself belongs to controller/periphery design.
- TEST/SCAN1 disables normal command issue and selects the existing scan path. Switch test mode withCS_N high and the accelerator idle;reset before returning to normal traffic after arbitrary scan loading. Detailed scan coverage belongs to the original test review.
- Internal peer-ready/read timing,CSR map,bank ownership and memory bounds must be checked when those blocks are reviewed. No new clock domain,pulse generator,memory bridge or external CPU is added here.

## 7. Verification and manual repetition

No RTL,circuit,setup/hold,DRC/LVS or power simulation has run. Diagram/XML/link and register/count arithmetic checks are documentation checks only. Planned future testbench cases:all five commands;read values0,1,2andnontrivial patterns;byte/bit order;exact one-shot acceptance;BUSY/error side-effect suppression;abort before/after edge49;response first/last bits;reset;extra clocks;status snapshots;normal/scan selection.

Regenerate from repository root:

```sh
node docs/architecture/blocks/render-01-serial.cjs
```

Manual version:open currentSVG/PNG;traceMOSI→RX→OP/ADDR/DATA→request destination,thenread/ack→reply mux→TX→normal/scan mux→MISO. Check every register'sCLK connection. On paper,label rising edges1…96 and the following falling-edge samples using§4;check that frame49 is the sole request edge and response57/96 are first/last bits. Compare originalDOCX§§2,3,7,8. Record interface changes here before changing the renderer. Only local automated document generation/inspection ran;no manualGUI/EDA actions were performed.

## Sources

- [`without_security.docx`](</Users/ireneli/Library/Mobile Documents/com~apple~CloudDocs/School/Ece1388/without_security.docx>),§2host interface,§3plaintext loading,§7readback,§8clock/reset/test;no stableDOCX pages.
- [`spi.js`](../../discussion/cim-chip-guide/blocks/spi.js),tasks/code/signals:older conflicting standardSPI/security proposal.
- Lecture1,`1388_lect1_CMOS_review.pdf`,pp.37–43:storage/flip-flop/sequencing concepts. This packet protocol is not specified by the lecture.
- User replies:choose whatever framing is simpler;approve load→compute→read results with status polling. Exact implementation details above are our proposed engineering choices.
