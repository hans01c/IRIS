# 02 — Configuration, status and counters

Hardware proposal v1, October 25, 2026. This expands the original Configuration & Status Register File; it adds no standalone top-level unit. No RTL or circuit implementation has run.

## Confirmed scope and source

User confirms fixed 8-bit activations/weights, 32-bit sums, 16-element dot products, two input vectors and four output channels: eight results per job. Transfers/computation/readout are sequential. User also confirms unsigned activations0…255 and signed weights−128…127;raw sums therefore use signed32 representation. The proposal places control/status and counters in this block (§2), final bias/ReLU/requantization after accumulation (§6), and serial status/counter readback (§7). Our exact addresses, fields, event definitions and reset choices below are design proposals.

[Hardware SVG](02-config-status-v1.svg) · [PNG](02-config-status-v1.png)

![Configuration/status hardware](02-config-status-v1.svg)

## 1. Numerical purpose

One job computes `S[g,j] = sum(A[g,k] * W[j,k], k=0…15)`, with `g=0,1` and `j=0…3`. Bias and scale settings belong to output channel j, so four bias values and four shift values serve both input vectors. This is a proposed economical parameter organization consistent with learned per-channel bias; four separate settings are not copied eight times.

The sixteen terms are not sixteen clock cycles. The single CCU still performs the required bit-plane reduction and shift accumulation. No continuation/LAST or programmable precision/vector-length state is needed for the agreed first MVP. Multi-pass DOMEM→CCU accumulation is deferred. DOMEM still stores final sums and provides final-result reads for postprocessing.

## 2. Hardware inside this original block

| Element | Hardware | Purpose |
|---|---|---|
| Address/access decoder | Combinational comparisons and gates | Recognize addresses, distinguish reads/writes, qualify access and select the read word |
| CONTROL command decode | Combinational logic | Produce accepted START / CLEAR_STATUS pulses; not a stored START bit |
| Bias bank | Four 32-bit registers | Per-output-channel bias bit patterns; proposed signed32 bias interpretation;postprocess formula remains to be reviewed |
| Shift bank | Four 5-bit registers | Per-channel shift 0…31; no additional scale multiplier is introduced |
| Channel selection | Two 4:1 muxes, widths32 and5 | Select bias[j] and shift[j] for postprocessing |
| Sticky flags | DONE_Q and ERROR_Q, one bit each | Preserve completion/fault evidence for slow serial polling |
| Status assembly | Combinational concatenation | Combine sticky flags, live controller flags and state into one word |
| Three counters | Three 32-bit enabled register/adders | Job cycles, completed useful MACs and waiting clocks |
| Read mux | One logical 32-bit selection network | Return a selected register, counter, status word or constant to serial TX |

Planned stored state: `4*32 + 4*5 + 2 + 3*32 = 246 bits`, before synthesis and excluding any later scan implementation. Read-only constants and the assembled status word do not consume duplicate register banks. There is no FIFO, command queue or new SRAM in this block.

## 3. Inputs and outputs

| Direction / source | Signal | Meaning |
|---|---|---|
| Input / shared nets | CLK, RST_N, TEST_SCAN | Same clock/reset convention as serial; normal updates disabled in scan mode |
| Input / serial routing | csr_valid, csr_write | Request selected for this block; write1/read0 |
| Input / serial routing | csr_addr[7:0], csr_wdata[31:0] | Register index and write value |
| Output / serial routing | csr_ready, csr_error | Acceptance qualification; error suppresses side effects |
| Output / serial TX | csr_rdata[31:0] | Combinational selected read word, snapshotted at serial acceptance |
| Input / controller | job_active, service_busy, start_ready | Compute-job interval, outstanding load/memory service, legal START readiness |
| Input / controller | input_ready, weights_ready, output_ready | Validity/ownership flags for required data and published output |
| Input / controller | job_done, error_event | Completion pulse after all outputs publish; job/load fault pulse |
| Input / controller | state_code[7:0] | Zero-extended controller state encoding; exact codes follow in block03 |
| Input / controller | dot_commit | One pulse after a completed dot product's two DOMEM word writes finish |
| Input / controller | wait_tick | One clock waiting for required memory/interface completion; exact state classification follows block03 |
| Input / AGU/controller | channel_sel[1:0] | Channel of the final sum entering postprocessing |
| Output / controller | start_fire | One accepted START pulse; controller captures it on the same edge |
| Output / controller | done_flag, error_flag | Sticky flags;block03 defines DONE_IRQ=(done_flag OR error_flag) AND !TEST_SCAN |
| Output / postprocess | bias[31:0], shift[4:0] | Selected per-channel settings; channel_sel must match the result data |

`busy = job_active || service_busy`. Service busy includes an accepted weight write still awaiting physical completion. It is not inferred from whether the serial frame has finished.

The generic serial bundle maps `req_valid/op/addr/wdata` to this CSR interface for opcodes WR_CSR and RD_CSR. B01 selects these CSR ready/error/read outputs when it routes a CSR command. Other opcodes remain routed to their original controller/data paths. No new protocol state or serial opcode is needed.

## 4. Register map

ADDR is an 8-bit register index, not a byte offset multiplied by four. Every read response has32 data bits.

| Index | Name | Access | Value / fields |
|---|---|---|---|
|00|CONTROL|W1 command, read0|bit0 START; bit1 CLEAR_STATUS; other write bits ignored|
|01|STATUS|Read only|Fields below|
|02|FORMAT|Read only constant|`0x00200808`: activation width8, weight width8, sum width32; top byte0|
|03|CYCLE_COUNT|Read only|Elapsed core-job clocks, modulo2^32|
|04|MAC_COUNT|Read only|Completed useful scalar MACs, modulo2^32|
|05|STALL_COUNT|Read only|Defined memory/interface wait clocks, modulo2^32|
|06|SHAPE|Read only constant|`0x08040210`: terms16, input vectors2, output channels4, result count8|
|10|BIAS0|Read/write|32-bit bias for output channel0|
|11|SHIFT0|Read/write|Bits4:0; reads zero-extend to32|
|12|BIAS1|Read/write|32-bit bias for channel1|
|13|SHIFT1|Read/write|Bits4:0|
|14|BIAS2|Read/write|32-bit bias for channel2|
|15|SHIFT2|Read/write|Bits4:0|
|16|BIAS3|Read/write|32-bit bias for channel3|
|17|SHIFT3|Read/write|Bits4:0|

Indices are hexadecimal. Unlisted addresses return ERROR, with no side effect. Writes to read-only words return ERROR. Upper bits of SHIFT writes are ignored. We do not assume a programmable MODE/precision/length register for this fixed DNN configuration; any later postprocess-mode control must be reviewed rather than implied by an unused address. Bias/shift reset values are zero; the host programs nonzero scaling before START when needed.

STATUS fields:

| Bits | Meaning | Source |
|---|---|---|
|0|BUSY|job_active OR service_busy|
|1|DONE|Sticky DONE_Q|
|2|ERROR|Sticky ERROR_Q|
|3|INPUT_READY|Controller's chosen compute-bank validity|
|4|WEIGHTS_READY|Required working-set weights loaded/valid, not necessarily every physical SRAM row|
|5|OUTPUT_READY|Completed output bank published|
|6|JOB_ACTIVE|Controller|
|7|SERVICE_BUSY|Controller|
|15:8|STATE|Controller state_code8|
|31:16|0|Reserved|

FORMAT reports the fixed widths. Operand interpretation is now confirmed:unsigned8 activation,signed two's-complement8 weight,signed32 raw sum. BIAS signed32 interpretation and shift-only postprocessing remain our concrete implementation choices for later postprocess review.

## 5. Access and pulse logic

- `csr_fire = csr_valid && csr_ready && !csr_error && RST_N && !TEST_SCAN`.
- Valid reads are ready even while busy. They have no side effects. Read data must settle before the serial acceptance edge, matching block01's same-clock contract. It reflects pre-edge register state; a counter tick or DONE update occurring on that same edge appears in a later read.
- Writes are ready only while `!busy`. A CONTROL write containing START additionally requires `start_ready`; otherwise it returns the serial BUSY status and does not queue a command.
- `start_fire = csr_fire && csr_write && addr==CONTROL && wdata[0]`.
- `clear_status_fire` uses CONTROL bit1 in the same way. Writing both bits issues one start and one clear, not two starts. Writing zero is an accepted no-op.
- Bias/shift write enables qualify csr_fire with their decoded address. Each channel is written independently. Bias and shift enables are distinct nets.
- Invalid addresses/read-only writes set csr_error and cannot trigger START, modify a setting or change flags/counters. Host command errors appear in the serial reply; they are not job-fault events.

`start_ready` must include the controller's legal-idle and required-input/weight checks. This preserves acceptance-at-serial-edge49 without accepting an unusable START. Controller/data-valid generation is specified in [block03](03-controller.md),with physical/buffer details still subject to review.

## 6. Sticky flags and counter priorities

On accepted START, clear DONE/ERROR and all three counters for the new job. CLEAR_STATUS clears only DONE/ERROR and preserves measured counters and output-bank contents. Hardware sets dominate software clear on the same edge:

```text
clear_flags = start_fire OR clear_status_fire
DONE_next  = job_done    OR (DONE_Q  AND NOT clear_flags)
ERROR_next = error_event OR (ERROR_Q AND NOT clear_flags)
```

Reset dominates all updates. Outside reset/test, counter clear on START dominates increment; otherwise hold when disabled. Flags do not clear on reads. The controller must not issue job_done before all eight final outputs have been published. A fault stops the job without DONE;ERROR remains visible until acknowledged/reset. Block03 entersFAULT,which cannot accept a newSTART until reset/reload. CLEAR_STATUS only acknowledges flags;it does not recover the controller.

Counter definitions:

- **CYCLE_COUNT:** increment by1 on every edge with job_active1. START clears at edgeS; if completion deasserts job_active after edgeF, the final count isF−S. Include internal activation loading/formatting after START, weight reads, bit-serial compute, DOMEM writes, postprocess and publication. Exclude pre-START host loading and post-DONE serial readout.
- **MAC_COUNT:** increment by16 on each `job_active && dot_commit`. There are8 dot products, hence128 useful 8-bit multiply-accumulates for a successful job. dot_commit occurs after both16-bit DOMEM writes finish. This is not the number of bit-plane CCU updates, and this counter alone does not prove arithmetic correctness.
- **STALL_COUNT:** increment by1 on `job_active && wait_tick`. Define wait_tick for controller WAIT states while awaiting a required memory/interface response. It includes intentional multi-cycle service waits; it is a wait-time measure, not proof of avoidable pipeline loss. Normal bit-plane arithmetic issue cycles do not count as waiting. [Block03](03-controller.md) now classifies blocked request,MAC,response andpublication states for wait_tick.

Counters hold after job_active drops, so reading all three after DONE gives a stable set without shadow banks. Separate live reads during execution are not a coherent simultaneous snapshot; each serial read snapshots just its selected word. Counters wrap modulo2^32; measurements must remain within that range or explicitly handle wrapping.

## 7. Clock/reset/test and feasibility

All stored state uses the system rising edge and clock enables. Adopt the serial proposal's synchronous active-low reset for this block; hold reset through two rising edges and release on a falling edge in the practice testbench. This does not claim a chip-wide physical reset network is characterized. Reset does not erase SRAM.

During TEST_SCAN, suppress normal CSR requests and normal counter/flag updates. Selected scan loading and exact scan coverage remain the existing test infrastructure's later review. No separate clock generator or asynchronous FIFO is added.

The counter incrementers and muxes are ordinary synthesizable digital logic. Actual critical paths, fanout, reset routing, area and scan insertion still need RTL/synthesis/physical checks. The246-bit count is a design bookkeeping figure, not a measured silicon result. No raw-sum capture bank is silently added: all eight raw sums are available to future verification at the CCU/DOMEM boundaries; optional serial raw readback is a separate interface decision.

## 8. Planned verification and manual version

Planned RTL checks: all15 map entries; invalid/RO access; independent bias/shift writes and channel selection; read during busy; rejected START/busy writes with no side effects; START clears once; sticky set-over-clear; no clear-on-read;8 dot commits give128 MACs; stalled cycles do not duplicate commits; counters stop at completion; reset/test gating; serial acceptance snapshot timing. No RTL/circuit/testbench run occurred here.

Regenerate from repository root:

```sh
node docs/architecture/blocks/render-02-config.cjs
```

Manual version:open the SVG/PNG and original DOCX§§2,6–8. Trace serial address/write-data→decoder→selected register; trace register/status/counter readback→READ_MUX32→serial TX. Trace START to controller and all counter clears; trace job_active/dot_commit/wait_tick to their counters. Check CLK triangles, the separate bias/shift enables, and reset/test notes. On paper write a bias value to index10 and read10 back; select channel0; reject a busy write; issue START only when ready; mark8 commits and verify128 MACs. Local automated generation/visual/XML/link checks were executed; no manual GUI/EDA actions were performed.

## Sources

- [`without_security.docx`](</Users/ireneli/Library/Mobile Documents/com~apple~CloudDocs/School/Ece1388/without_security.docx>),§2 Configuration & Status Register File;§6 final postprocessing;§7 observability/counters;§8 clock/reset/test. No stable DOCX page numbers.
- [`01-serial.md`](01-serial.md),§§1–6, proposed same-clock acceptance and32-bit CSR read response.
- Lecture1,`1388_lect1_CMOS_review.pdf`,pp.31–43,mux/latch/flip-flop/sequencing concepts. It does not specify this register map.
- User confirms16-only continuation scope,8/8/32 widths andtwo-input/four-output eight-result mapping. Exact settings organization,map,counter boundaries and246-bit implementation are our engineering proposals.
