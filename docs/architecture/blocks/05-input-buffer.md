# 05 — Input ping-pong register buffer

Hardware proposal v1, October 25, 2026. This expands the original input buffer; no top-level block is added. Two input vectors of16 U8 values and sequential loading/computation are confirmed user choices. The exact bank size, ownership logic and ports below are implementation proposals for that scope.

[Hardware SVG](05-input-buffer-v1.svg) · [PNG](05-input-buffer-v1.png) · [AGU](04-agu.md) · [Controller](03-controller.md)

![Input-buffer hardware](05-input-buffer-v1.svg)

## 1. Purpose and source boundary

The buffer holds a complete activation batch after serial loading and keeps it unchanged while the formatter fills DAMEM. The original proposal explicitly calls for two synthesized single-clock register banks, not another custom SRAM or asynchronous FIFO (DOCX§4). DAMEM is the separate SRAM compute array downstream.

Each proposed bank holds **both** input vectors:32 bytes=256 bits. Bank0 is not vector0 and bank1 is not vector1. A complete job occupies one bank; the other is the alternate bank for the next job.

We preserve both original banks but use them in sequence: load bank0→compute→release; load bank1→compute→release; repeat. No loading during computation, pending-job queue, extra host bank-selection command or simultaneous-bank arbitration is required for the MVP. Overlapped ping-pong operation is a later extension, not demonstrated by mere presence of two banks.

## 2. Hardware and storage

| Element | Proposed implementation | Bits stored |
|---|---|---:|
| X0[0…31][7:0] |32 byte-enabled8-bit registers |256|
| X1[0…31][7:0] |32 byte-enabled8-bit registers |256|
| X_COUNT[5:0] |Number of accepted bytes in selected bank,0…32 |6|
| BANK_SEL |Selected bank for this sequential batch/job; reset0 |1|
| LOCKED |Selected bank belongs to current job; reset0 |1|
| Total |Payload plus metadata |520|

Combinational logic: full-address range/order checking;5-to-32 byte decoder; bank write-enable masks; count+1/clear/hold logic; bank toggle/hold and lock set/clear logic; two32:1 byte read muxes followed by one2:1 bank mux; read-valid/data masking. No extra output-read register or payload staging bank is required. Synthesis may optimize mux structure; this is a logical architecture, not a cell/area estimate.

Every byte register implements `D = WE ? host_x_data : Q`, on the existing rising-edge CLK. Decode+bank mask generates distinct `WE0[31:0]` and `WE1[31:0]`; one accepted write enables exactly one byte. Use clock enables/D muxes rather than RTL-generated gated clocks.

Metadata resets synchronously on active-low RST_N. Payload registers need not reset: metadata makes old bits inaccessible until all32 bytes have been overwritten. The read output is masked when invalid, preventing stale/uninitialized bytes from being consumed. Actual scan insertion and timing remain later work.

## 3. Inputs and outputs

Unless ranged, signals are one bit.

| Direction / peer | Signal | Meaning |
|---|---|---|
| Input / infrastructure |CLK,RST_N,TEST_SCAN|Shared clock; synchronous metadata reset; mask normal operation in test |
| Input / controller routing |in_write_valid|Selected LOAD_X request, gated by controller's legal load phase |
| Input / serial routing |host_x_addr[7:0]|Full command address; never truncate before validation |
| Input / serial routing |host_x_data[7:0]|Serial DATA[7:0]; unused upper payload bits ignored |
| Output / controller |in_write_ready|Buffer can accept a write in this cycle; separate from address legality |
| Output / controller |in_write_error|Presented address is out of range/order; no write on error |
| Output / controller and CSR via controller |input_bank_ready|Selected bank contains all32 bytes and is unlocked |
| Input / controller |input_lock|Accepted START edge reserves the complete selected bank |
| Input / controller |input_release|Successful FINISH edge releases/consumes this job's bank |
| Input / controller |invalidate_job|Fault: invalidate metadata without publishing or advancing a job |
| Input / AGU |in_addr[4:0]|Read byte index `{fmt_group,k}` in locked selected bank |
| Input / formatter |fmt_rd_en|Formatter requests the addressed byte for a rising-edge capture |
| Output / formatter |fmt_rdata[7:0]|Combinational selected byte, zero when not valid |
| Output / formatter |fmt_rvalid|Read enabled and bank locked in normal operation |

No `fmt_ready` input is needed: the buffer is a combinational register-file read, not a one-cycle read-response producer. The formatter chooses when to enable/capture it. There is no asynchronous clock-domain crossing; combinational means no additional read pipeline register, not an asynchronous FIFO.

`normal = RST_N && !TEST_SCAN && !invalidate_job`. Proposed qualification:

```verilog
in_write_ready = normal && !LOCKED;
x_addr_ok = (host_x_addr[7:5] == 3'b000) &&
            ((host_x_addr[4:0] == 5'd0) ||
             ((X_COUNT < 6'd32) &&
              (host_x_addr[4:0] == X_COUNT[4:0])));
in_write_error = !x_addr_ok;
write_fire = in_write_valid && in_write_ready && !in_write_error;
input_bank_ready = normal && !LOCKED && (X_COUNT == 6'd32);
fmt_rvalid = normal && LOCKED && fmt_rd_en;
fmt_rdata = fmt_rvalid ? selected_bank[in_addr] : 8'd0;
```

These equations are a proposed contract, not delivered RTL. Controller must suppress writes outside IDLE and prioritize its BUSY rejection over a meaningless address check during computation/service busy. `in_write_error` describes command legality, not a physical memory failure; a rejected host command does not itself place the accelerator in FAULT. Keep status/error routing distinct from controller `error_event` for failed accepted services.

Controller maps the buffer's readiness/error to the existing `host_x_ready/host_x_error`. LOAD_X is accepted at the serial interface's single acceptance edge49, and the selected register byte is written on that same edge. Unlike custom Weight SRAM writes, there is no later physical completion response or HOST_X_WAIT state.

`input_lock`, `input_release`, `invalidate_job` and `write_fire` must not conflict during legal controller operation. Reset has priority; TEST_SCAN holds normal state and disables payload writes; invalidation overrides ordinary events. Lock requires input_bank_ready; release requires LOCKED and successful FINISH. Defensive implementation should assert those conditions in simulation, not silently count a partial bank as complete.

## 4. Loading and ownership transitions

| Event | Payload action | Metadata action |
|---|---|---|
|Reset|None; old bits ignored|count0,bank0,locked0|
|Accepted LOAD_X address0|Write selected bank byte0|count1; preserve bank;unlocked|
|Accepted legal address1…31|Write exactly that selected-bank byte|count←count+1; final31 gives32|
|Rejected/blocked/unaccepted write|None|Hold all metadata|
|Accepted START/input_lock|None|locked1;hold bank/count32|
|Formatter read / stall|No payload writes|Hold bank/count/lock|
|Successful FINISH/input_release|None|locked0,count0,bank←~bank|
|Fault/invalidate_job|None; old bits ignored|locked0,count0,bank0; controller stays FAULT until reset|
|TEST_SCAN|Normal writes disabled|Hold normal metadata;actual scan shifting deferred|

Address0 restarts an idle batch even if it was previously complete. Because this storage is a register bank, byte0 and count1 update together. Do not copy Weight SRAM's request/reply count0→later count1 timing into this block. A merely presented or rejected address0 must not clear anything.

The same count can track both banks because the MVP never has two pending batches: all metadata describes BANK_SEL only. A separate valid/count per bank would be required for overlapped independent jobs, which is outside this schedule. The unselected bank's old payload has no validity.

Input data stays locked through the whole job, even after the final DAMEM row load. This is conservative and makes ownership simple. The controller releases it on FINISH, so after DONE the host must load32 fresh bytes for the next job. Existing weights can remain valid. On a failed job, reset/reload remains required.

## 5. Byte mapping and formatter boundary

In either bank:

| Address | Meaning |
|---|---|
|0…15|A[0,0]…A[0,15]|
|16…31|A[1,0]…A[1,15]|

AGU supplies `in_addr={fmt_group,k}`. For k12, fmt_group0 selects byte12 and fmt_group1 selects byte28. Formatter reads the two bytes on separate capture edges and constructs DAMEM row `{A[1,12],A[0,12]}`. This buffer outputs only8 bits; it does not serialize products, multiply weights or directly drive the DAMEM wordline.

The bank and payload cannot change while LOCKED. If the formatter holds the read address/enable during a stall, the byte/valid remain stable. Read-valid does not acknowledge that DAMEM was written; controller row_step still waits for successful CI physical-write completion. Formatter's `row_accept` releases its own assembled row when CI captures it; it does not release/toggle this input bank. [Block06](06-formatter.md) now defines the two byte registers/three-state sequencer and successive capture edges;hardware timing remains unverified.

## 6. Implementation and validation plan

**Verilog:** two explicit32×8 register banks, metadata next-state logic, byte-write decode, mux-based combinational read and the declared ports. Code payload writes in a rising-edge process with byte enable. Avoid synthesis inference of an unimplemented SRAM macro: preserve the proposal's register implementation in the chosen synthesis flow and inspect the mapped cells.

**Testbench:** drive sequential LOAD_X bytes through the serial/controller path; check accepted-edge payload write, byte ordering and status; START only after all32; read addresses from both vectors; verify frozen payload during stalls/computation; release toggles only after FINISH; next job uses the alternate bank with fresh data. Boundary cases: missing/duplicate/out-of-order byte, upper address bits, restart while partially/full loaded, count31→32, attempted write while locked, reset/fault/test, and an aborted serial request before acceptance.

**Timing/synthesis:** report the32:1+2:1 read-mux path through formatter capture, write-decode setup/hold, clock fanout, inferred flip-flops/muxes and cell area. No frequency/area claim follows from520 logical stored bits. If read timing fails, revisit mux organization and the formatter schedule before adding a pipeline stage that would change the interface contract.

No RTL, synthesis, circuit simulation or physical design was run for this draft. Local diagram/XML/link checks and visual review establish documentation consistency only.

## 7. Regeneration and manual version

From the team checkout:

```sh
node docs/architecture/blocks/render-05-input-buffer.cjs
```

Manual review: open DOCX§4 and this SVG/PNG. Trace host data to both banks, byte/bank enable to one selected register, read address to both byte muxes, bank select to final mux, and read data/valid to formatter. Trace CLK to both banks and all three metadata registers; follow metadata Q→next-state→D feedback. On paper write bytes0…31, check count32 and INPUT_READY; START locks bank0; compare bytes12/28; insert a stalled formatter read; FINISH clears count and selects bank1. Repeat with address0 restart, illegal address32 and a rejected write while locked. Source reading, automated local rendering and image inspection were executed; no Cadence/GUI design edit was performed.

## Sources

- [`without_security.docx`](</Users/ireneli/Library/Mobile Documents/com~apple~CloudDocs/School/Ece1388/without_security.docx>),§4 “Path3—Activation Input,” specifically “Input Ping-Pong Buffer” and “Bit Serializer & Data Formatter”;§8 clock/reset/test;§10 job sequence. No stable DOCX page numbering. These establish the original register-based double buffer, not this exact capacity/ownership implementation.
- User-confirmed two-input/sixteen-term/U8 mapping and sequential load→compute→read policy, recorded in [project context](../project-context.md).
- [Block01 serial accepted-edge contract](01-serial.md), [Block03 controller ownership/guards](03-controller.md), [Block04 AGU byte addressing](04-agu.md).
