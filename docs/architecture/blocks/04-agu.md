# 04 — Address generator (AGU)

Hardware proposal v1, October 25, 2026. This expands the original AGU; it adds no top-level unit. The user has confirmed Weight SRAM32×16, DAMEM16×16, DOMEM16×16, one CCU, U8/S8 operands, sixteen terms, and two inputs × four outputs. The packing, counters and precise signal contracts below are engineering proposals, not paper/course specifications or implemented hardware.

[Hardware SVG](04-agu-v1.svg) · [PNG](04-agu-v1.png) · [Controller contract](03-controller.md)

![AGU hardware](04-agu-v1.svg)

## 1. What it does

The controller decides **when** to read, write or compute. The AGU supplies **where**: which weight row, activation row/bit, result row or buffer byte. It also reports when a loop reaches its last index. It handles addresses, not activation/weight values or arithmetic sums.

Most address expressions below are concatenations of existing bits: wiring, not multiplication hardware. Physical binary-to-wordline decoders remain inside the custom memory/periphery units. The AGU is ordinary synthesizable Verilog: registers, small incrementers, muxes and comparators, all on the existing CLK. No new clock generator is needed.

## 2. Internal registers

| Register | Width / range | Purpose | Clear | Advance |
|---|---|---|---|---|
| W_COUNT | 6 / 0…32 | Completed weight-row writes; 32 means complete | Accepted new weight batch, reset or fault invalidation | Successful physical weight-write response |
| K_REG | 4 / 0…15 | DAMEM load row / term index k | job_init, reset or invalidation | row_step after successful DAMEM write |
| P_REG | 3 / 0…7 | Activation bit p | job_init, plane_init, q_step, reset or invalidation | p_step after successful product/CCU acceptance |
| Q_REG | 3 / 0…7 | Weight bit q | job_init, plane_init, reset or invalidation | q_step after accepted p7 of a nonfinal q |
| SLOT_REG | 3 / 0…7 | Current result s; reused for postprocessing | job_init, post_init, reset or invalidation | slot_step after the previous slot completes |

Total: **19 proposed storage bits**. Channel `j=slot[1:0]` and input-vector index `g=slot[2]` are wires; do not store duplicate j/g counters. There is no separate postprocessing slot counter.

Each register uses Q→incrementer→D mux plus Q→hold feedback, as drawn. The D mux selects zero, increment, or hold. Increment is enabled only below the terminal value; terminal indices hold rather than wrapping. Reset is synchronous active low. Priority is reset → TEST_SCAN normal-state hold → invalidation → the register's ordinary clear → permitted increment → hold. Physical scan shifting/replacement of this normal-state hold is deferred to the test review.

W_COUNT is **not** cleared by START/job_init: weights can be reused for another job. A weight batch restart is a distinct event. Metadata reset does not erase SRAM contents.

## 3. Input signals

Unless ranged, ports are one bit. Bundles in the diagram represent separate named wires, not electrically shorted signals.

| Source | Inputs | Meaning |
|---|---|---|
| Shared infrastructure | CLK, RST_N, TEST_SCAN | Clock, synchronous reset and normal-operation masking |
| Controller | job_init, row_step, plane_init, p_step, q_step, slot_step, post_init | Exactly-once initialization/loop events |
| Controller | w_load_restart, w_load_step, invalidate_job | Accepted address0 restart; successful write completion; fault invalidation |
| Controller | half_sel, host_w_sel, host_out_sel | DOMEM low/high half; host/computation address mux selects |
| Serial routing | host_w_addr[7:0], host_out_addr[7:0] | Original command addresses, checked before truncation |
| Formatter | fmt_group | Select A0 or A1 while constructing one DAMEM row |

The twelve-wire event/global bundle contains the ten controller event inputs plus RST_N and TEST_SCAN; CLK is drawn separately. The four address-selection controls are a separate bundle.

`fmt_group` is deliberately distinct from compute `g`. Both activation vectors must be loaded into **every** DAMEM row before computation. [Block06](06-formatter.md) now defines group0/group1 as successive byte reads through the single input-buffer port,using two byte registers and a three-state sequencer. It does not duplicate AGU k/p/q counters. This remains proposed hardware with unverified timing.

## 4. Outputs and exact addresses

| Output | Width | Expression | Destination / use |
|---|---|---|---|
| ws_addr | 5 | host_w_sel ? host_w_addr[4:0] : {j,q} | CI→Weight SRAM: row0…31 |
| da_row | 4 | k | CI→DAMEM: activation row to write |
| da_col | 4 | {g,p} | CI/periphery→DAMEM product selection, column0…15 |
| dm_addr | 4 | {slot,half_sel} | CI→DOMEM: low/high16 rows of a signed32 result |
| in_addr | 5 | {fmt_group,k} | Input buffer: byte0…31 in selected bank |
| out_addr | 3 | host_out_sel ? host_out_addr[2:0] : slot | Output buffer: host read or postprocess write slot |
| p, q | 3 each | Counter Q values | CCU shift p+q and signed-weight-plane selection |
| slot | 3 | SLOT_REG | Result identity / output destination |
| j, g | 2, 1 | slot[1:0], slot[2] | Bias/shift channel selection and input identity |

Bank ownership/select is managed by the original buffers/controller; bank bits are not added to the custom arrays' row addresses. CI captures the relevant binary address when it accepts a request, then retains the physical operation's address until completion. The AGU is not an extra memory transaction buffer.

### Proposed data packing

- Input buffer: byte `16g+k` contains U8 `A[g,k]`.
- DAMEM row k: `{A[1,k],A[0,k]}`. Column `8g+p` is activation bit p for vector g.
- Weight SRAM row `8j+q`: its bit k is bit q of signed8 `W[j,k]` represented in two's complement. The host/testbench packs these bit planes before loading the32 sixteen-bit rows; the AGU does not transpose weights.
- Result slot `s=4g+j`: DOMEM row2s stores sum[15:0], row2s+1 stores sum[31:16]. All16 DOMEM rows are used.
- Output byte slot s contains the postprocessed result; j selects the shared per-channel bias/shift settings.

Example: g1,j2 gives slot6. With p3,q5, select weight row21 and DAMEM column11. Store its final sum in DOMEM rows12/13 and its output in slot6. While loading DAMEM row12, the formatter reads input bytes12 and28.

`da_col` is a logical selection contract, not proof of the physical DOUT wiring. [Block10](10-damem.md) now defines one16:1 selector per row inside DAMEM's existing edge,then NAND-polarity normalization into16 logical products. All256 cell outputs remain independent until selection. Actual transistor restoration,route loading andvalid timing remain unverified;the single captured CI address serves row during WRITE andcolumn during COMPUTE.

## 5. Flags and address validation

| Output | Expression / meaning |
|---|---|
| last_row | k==15 |
| last_p | p==7 |
| last_q | q==7; also identifies signed weight plane for CCU subtraction |
| last_slot | slot==7 |
| weights_complete | W_COUNT==32 |
| w_load_addr_ok | Full8-bit address is within0…31, and it is either0 (restart) or the next uncompleted row |
| host_out_addr_ok | host_out_addr[7:3]==0; range check only, output validity/ownership checked by its buffer |

Precise weight rule:

```verilog
w_load_addr_ok = (host_w_addr[7:5] == 3'b000) &&
                 ((host_w_addr[4:0] == 5'd0) ||
                  ((W_COUNT < 6'd32) &&
                   (host_w_addr[4:0] == W_COUNT[4:0])));
```

Checking a request is not accepting it. Address0 clears W_COUNT only on controller `w_load_restart`, after the request is accepted. An idle/rejected/merely presented address0 does nothing. W_COUNT increments only on successful physical completion. One outstanding operation prevents another load from overtaking it. Restart and completion must not occur together; controller sequencing enforces this.

Six bits are needed to represent completed count32 even though a physical row address has five bits. Do not truncate32 to0 and accidentally accept a new row as if no weights had been loaded. The explicit address0 restart is the only exception to normal sequential order.

Input load completeness belongs to the input buffer, and output read-completion metadata belongs to the output buffer. Do not duplicate those counters here. `host_out_addr_ok` is an additional explicit AGU flag for the later output-buffer review.

## 6. Sequence with the controller

1. **Weight load:** accept row0→restart count0; successful response→count1. Repeat rows1…31→count32/weights_complete. A failed operation invalidates metadata and enters reset-only FAULT.
2. **START:** job_init sets k,p,q,slot0, preserving valid weights. The controller locks the complete input bank.
3. **DAMEM load:** formatter supplies the two bytes for k; CI captures the packed16-bit row. Advance k only after its successful physical write response. Row15 completion enters DOT_INIT without wrapping k.
4. **Dot product:** plane_init clears p/q for the current slot. Read weight row{j,q}; retain that weight plane for p0…7. Successful p0…6 updates pulse p_step. Successful p7 of q0…6 pulses q_step (increment q and clear p); q7,p7 is the final arithmetic update.
5. **Store:** hold slot/p/q and the CCU sum through both DOMEM writes. half_sel0/1 comes from the controller's low/high states, not another counter. Successful high-half completion commits the dot product; DOT_NEXT pulses slot_step when a next slot exists, then DOT_INIT clears p/q.
6. **Postprocess:** after all eight sums, post_init resets slot0. Read low/high rows, combine in the existing CI path and postprocess using channel j. Advance slot only after the output byte has been stored. After slot7, publish and DONE.

During a blocked request, controller events remain inactive, so its address is stable. A held response cannot repeatedly increment counters: only accepted successful events advance them. Fault acknowledgement must not also emit a success step. No arithmetic update occurs on error.

## 7. Implementation and validation boundary

**Implement in Verilog:** the five registers, saturating increment enables, address wiring/two2:1 muxes, comparators and range checks. Connect to existing controller, formatter, CI, CSR/postprocess and buffers. Synthesis maps this to standard cells; no custom transistor AGU schematic is required. Reset/test behaviour must match peer blocks.

**Host/testbench work:** pack S8 weights into32 sixteen-bit planes; load two activation vectors in byte order; compare bit-plane addresses and results against a direct signed dot-product model.

**Later RTL checks:** successful and rejected address0 restarts; rows0…31 counted only on successful responses; count32 held; START preserves weights;16 DAMEM rows loaded;512 successful bit-plane updates; no advance during stalls/errors; slot held through paired writes and postprocessing; no out-of-range aliases; reset/test/fault behaviour. Assert that clear/step events only occur in their designated controller states. No RTL or EDA validation has run.

A local arithmetic/packing audit checked address coverage and120 directed/random jobs (960 dot products), including negative weights and extrema. It reconstructed bit-plane sums and paired DOMEM words against direct integer dot products. This validates the proposed mathematical packing only; it does not validate hardware handshakes, SRAM cells, physical product routing or timing. See the course learning log for the executed audit details.

## 8. Regeneration and manual version

From the repository root:

```sh
node docs/architecture/blocks/render-04-agu.cjs
```

Manual review: open the original DOCX§2 and this SVG/PNG side by side. Trace each counter's D mux, incrementer, Q feedback, clock and event selector. On paper use the example above to form binary addresses. Walk a rejected address0, an accepted restart,32 completed weight writes, a stalled product response, the p7/q transition and both DOMEM halves. Verify all indices hold until the designated successful event, weights persist across START and post_init reuses slot. Open the controller state table to check each event source. These are repetition/review instructions; local generation and inspection were executed, with no Cadence/GUI design edits.

## Sources

- [`without_security.docx`](</Users/ireneli/Library/Mobile Documents/com~apple~CloudDocs/School/Ece1388/without_security.docx>),§2 AGU/controller roles;§§3–5 weight/input/CIM paths and explicit addresses;§§7–8 observability, shared clock/reset/test;§10 job sequence. DOCX has no stable page numbering. Exact counters, packing and port widths here are our proposed implementation of those roles.
- [`getPDF.jsp.pdf`](</Users/ireneli/Library/Mobile Documents/com~apple~CloudDocs/School/Ece1388/getPDF.jsp.pdf>),§II-A/B/C, journal1502/PDF3; Figs.3–4,journal1503/PDF4, for source DAMEM/CCU/DOMEM structure, not this reduced job mapping.
- [Block01](01-serial.md), [Block02](02-config-status.md), [Block03/state table](03-controller-state-table.md), and user-confirmed decisions in [project context](../project-context.md).
