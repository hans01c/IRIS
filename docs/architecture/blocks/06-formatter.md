# 06 — Bit Serializer & Data Formatter: fixed8 row packer

Hardware proposal v1, October25,2026. This expands the original formatter inside its existing block. No new top-level unit is added. U8 activations, sixteen terms, two input vectors and sequential loading/computation are user-confirmed. The precise registers, state encoding and timing below are engineering proposals, not a course/paper-supplied implementation.

[Hardware SVG](06-formatter-v1.svg) · [PNG](06-formatter-v1.png) · [Controller](03-controller.md) · [AGU](04-agu.md) · [Input buffer](05-input-buffer.md)

![Formatter hardware](06-formatter-v1.svg)

## 1. Job and relationship to bit-serial computation

Read A[0,k] and A[1,k] from the locked input-buffer bank, then present one16-bit word `{A[1,k],A[0,k]}` to the existing CI→DAMEM load path. Repeat for k0…15. DAMEM then contains all activation bits needed for the job.

The original proposal names this block “Bit Serializer & Data Formatter” and describes configurable precision/alignment/quantization (§4). In this fixed8 MVP, it serves as a **row packer**. During computation the AGU's p index selects activation bit columns already stored in DAMEM; q selects the weight plane. Therefore a second shift register, bit counter or configurable quantizer is unnecessary here. Retaining the original block name does not mean we have reproduced all of its originally suggested modes.

This block does not perform multiplication, reduction, weight transposition, final-result quantization or physical wordline timing. Those functions remain in their existing owners.

## 2. Actual hardware

| Element | Width | Purpose |
|---|---|---|
|A0_REG|8|Hold vector0 byte for current row k|
|A1_REG|8|Hold vector1 byte for current row k|
|STATE_REG|2|Three-state byte-read/row-hold sequencer|
|Total storage|18|No separate valid bit, row counter or assembled-word register|

Each byte register has a2:1 D mux: capture input byte when its enable is true, otherwise feed Q back to D. Both use rising-edge CLK. Packing is wiring: high8 bits from A1_REG, low8 from A0_REG. Output masking supplies zero while no complete row is valid. A small combinational next-state/output decoder produces capture enables, read controls and valid; STATE_Q feeds back to it.

Payload bytes need not reset. Reset/init invalidates them by setting STATE_REG to READ_A0, so both bytes are overwritten before row-valid becomes true. State reset is synchronous active low. Priority: RST_N reset → TEST_SCAN normal-state hold → invalidate_job/job_init initialize → ordinary state transition. Normal capture/output enables are masked during reset/test/invalidation/init. Test scan shifting itself is deferred to the original test review.

## 3. Ports and exact ownership

Unless ranged, ports are one bit.

|Direction / peer|Signal|Meaning|
|---|---|---|
|Input / infrastructure|CLK,RST_N,TEST_SCAN|Same system clock, synchronous reset, normal-operation mask|
|Input / controller|job_init|Accepted START initializes formatter for row0; same existing event as AGU init|
|Input / controller|invalidate_job|Discard any partial/held row on fault|
|Input / controller|format_en|Read/prepare the current DAMEM row while controller is in DA_REQ|
|Input / controller|row_accept|Exactly-once successful CI DAMEM-write request acceptance; not physical completion|
|Input / input buffer|fmt_rdata[7:0],fmt_rvalid|Combinational selected input byte and validity|
|Output / AGU|fmt_group|0 selects A0[k];1 selects A1[k] through `in_addr={fmt_group,k}`|
|Output / input buffer|fmt_rd_en|Enable the combinational byte read in a read state|
|Output / CI data routing|fmt_row_data[15:0]|Packed word; held stable while row-valid waits for acceptance|
|Output / controller / CI qualification|fmt_row_valid|Both bytes have been captured; request may use the packed word|

There is no separate formatter `row_ready` input: controller returns the existing accepted-event pulse row_accept. There is no second copy of k; controller/AGU must keep it unchanged until the current DAMEM write physically completes. There is no compute p/q counter here.

## 4. Three-state sequencer

|Code|State|Outputs/actions|Transition|
|---|---|---|---|
|00|READ_A0|fmt_group0; when format_en, enable input read; capture A0_REG only on valid byte|Successful byte capture→READ_A1; otherwise hold|
|01|READ_A1|fmt_group1; when format_en, enable input read; capture A1_REG only on valid byte|Successful byte capture→ROW_HOLD; otherwise hold|
|10|ROW_HOLD|Disable buffer read; assert row-valid;hold both bytes|Accepted row→READ_A0; otherwise hold|
|11|Reserved/illegal|No captures/read/row-valid;hold state|Require reset/init/invalidation;assert illegal state in simulation|

No automatic watchdog is added for an illegal/stuck state. The existing host/testbench timeout/reset path remains the recovery mechanism; arbitrary scan loading requires reset before normal operation. This is a defensive plan, not evidence of fault-tolerant hardware.

Proposed logic contract, not delivered RTL:

```verilog
normal = RST_N && !TEST_SCAN && !invalidate_job && !job_init;
fmt_rd_en = normal && format_en &&
            ((STATE_Q == READ_A0) || (STATE_Q == READ_A1));
fmt_group = normal && (STATE_Q == READ_A1);
capture_A0 = fmt_rd_en && fmt_rvalid && (STATE_Q == READ_A0);
capture_A1 = fmt_rd_en && fmt_rvalid && (STATE_Q == READ_A1);
fmt_row_valid = normal && (STATE_Q == ROW_HOLD);
fmt_row_data = fmt_row_valid ? {A1_REG,A0_REG} : 16'd0;
```

State transition on row_accept is additionally qualified by fmt_row_valid. Unexpected acceptance in a read state must not consume a partial row; assert the protocol violation in the testbench. fmt_rd_en does not depend on fmt_rvalid, so the buffer's `fmt_rvalid=read_enable && locked && normal` does not create a combinational control loop.

Row-valid is independent of format_en and CI ready: once built, a row stays valid until accepted or explicitly invalidated. This prevents data loss when the consumer stalls. format_en controls reads only. There is no new one-cycle completion pulse that a stalled CI could miss.

## 5. Integration sequence and edges

Controller DA_REQ gates the shared CI request:

```verilog
ci_req_valid = in_DA_REQ && fmt_row_valid; // for the DAMEM-write phase
row_accept = in_DA_REQ && ci_req_valid && ci_req_ready;
```

Actual top-level logic must also apply the controller's existing reset/test/fault masks and select the correct target/op. The controller diagram's CI request path remains shared with weight, compute and DOMEM operations.

For a locked bank/current row k, assuming valid byte reads and CI ready:

|Edge|Before edge|Action at edge|After edge|
|---|---|---|---|
|E1|READ_A0; address k|Capture A0[k]|READ_A1; address16+k|
|E2|READ_A1; address16+k|Capture A1[k]|ROW_HOLD; packed row valid|
|E3 or later|ROW_HOLD; CI request presented|CI captures address/data;row_accept consumes formatter row|Formatter READ_A0;controller DA_WAIT|
|Later physical completion|Controller DA_WAIT; formatter reads disabled|Successful CI response advances k, or ends row15 load|Next DA_REQ reads the next k, or DOT_INIT begins computation|

E1/E2/E3 describe local capture/acceptance order, not measured latency or an assumed three-clock SRAM write. The existing input buffer's address→mux→formatter-register setup/hold path must meet the chosen clock. No two byte captures happen on one edge and the second byte is not exposed as valid before its capture edge.

At E3, CI must sample the **pre-edge** packed word into its existing transaction storage. The formatter may drop row-valid/mask its output after that edge. CI must then retain its captured payload/address through the physical write. Periphery cannot continue relying on a live formatter output after acceptance. This is a binding requirement for the next CI review, not permission to add a standalone capture block.

[Block07](07-cim-interface.md) now implements this planning contract with CMD_REG9 andsharedDATA_REG16 inside the original CI block. Its request/physical-completion/response stages are separate;no physical timing result is implied.

Controller stays DA_WAIT after acceptance, so format_en becomes0. Formatter returning to READ_A0 cannot reload the same k while awaiting physical completion. Only a successful response advances k; row_accept itself never advances it. A failed physical write invalidates formatter/input metadata and goes to reset-only controller FAULT, rather than automatically retrying the dropped row.

If the byte read is invalid, remain in the current read state with its group/address held. If format_en pauses midway, preserve the first byte and resume the second read later. If CI stalls in ROW_HOLD, both byte registers and word/valid remain unchanged.

## 6. Concrete example

For k12, input-buffer address12 returns A0[12]=0x35;address28 returns A1[12]=0xA2. Formatter presents **0xA235** to DAMEM row12. DAMEM columns0…7 hold0x35's bits;columns8…15 hold0xA2's bits. For g1,p3, AGU selects column11; it reads bit3 of0xA2, which is0. This is bit selection during later computation, not another formatter byte transfer.

## 7. Implementation and validation plan

**Verilog:** two byte registers with capture/hold enables,2-bit state, combinational next-state/read-enable/valid logic and concatenation/output masking. No transistor-level formatter design, multiplier, quantizer, asynchronous clock or new top-level block is needed.

**RTL checks planned:** correct A0/A1 order over all16 rows; no valid before second capture; no capture on invalid read; pause between reads; multiple-cycle CI backpressure with stable packed word/valid; one acceptance per row; no same-row reload during DA_WAIT; k advances only on physical success; row15 finish; reset/init/fault/test during each phase; illegal state detection; CI payload retention after formatter release. Use distinct bytes for both vectors/rows so swaps and stale-byte reuse are visible.

**Timing/synthesis:** inspect the input-buffer read-mux path into byte registers; STATE/read-control path through AGU and input buffer; packed-word/valid setup into CI transaction registers; reset/test masking. Bit-serial arithmetic and custom write timing are validated in their owning units.18 logical stored bits is not a mapped area/timing result.

Local XML/link/storage/state-table/diagram checks establish documentation consistency only. No RTL/EDA simulation or measured latency has been produced for this draft.

## 8. Regeneration and manual version

From the team checkout:

```sh
node docs/architecture/blocks/render-06-formatter.cjs
```

Manual review: open DOCX§4 and this SVG/PNG. Trace input byte through each capture/hold mux into its8-bit register;follow Q feedback and concatenation into the CI word. Trace CLK to both bytes and STATE_REG;follow STATE_D/Q, format_en/valid→capture enables, row-valid and row_accept. On paper step the0x35/0xA2 example through E1/E2/E3;insert a missing byte and three stalled CI clocks;verify no partial/changed row and no k advance on acceptance. Follow DA_WAIT to successful completion before the next row. These are supplied review steps; local source editing/rendering/checks and visual inspection were executed, with no Cadence or GUI design edits.

## Sources

- [`without_security.docx`](</Users/ireneli/Library/Mobile Documents/com~apple~CloudDocs/School/Ece1388/without_security.docx>),§4 “Path3—Activation Input,” specifically formatter and input buffer;§5 DAMEM bit computation;§8 shared clock/reset/test;§10 job sequence. No stable DOCX page numbering. Exact three-state packing implementation is our reduced-MVP proposal.
- [Block03](03-controller.md),§§4–7 format_en/row_accept/DA_REQ/DA_WAIT;[Block04](04-agu.md),§§3–4 `{fmt_group,k}` andDAMEM column mapping;[Block05](05-input-buffer.md),§§3–5 byte-read contract andbank ownership.
- User-confirmed fixedU8 operands,two input vectors/sixteen terms andsequential traffic, recorded in [project context](../project-context.md).
