# Block build structure — matching without_security.docx

October 25, 2026. This is an interface/build proposal, not RTL or measured hardware. Keep the original picture's positions, colours and arrow conventions. Use DAMEM16x16,DOMEM16x16 and one CCU as requested. [Current drawing](diagrams/proposal-aligned.svg).

For how to build,join and check these blocks in order,see the [implementation workflow](implementation-workflow.md),including its original-layout workflow drawing and integration gates.

## 1. How to read the interfaces

- `[15:0]` means16 wires/bits; an unmarked enable/flag below is1bit.
- **Data** is the numbers being stored/computed. **Address/selection** chooses where or which bits. **Control** starts,holds or finishes an operation. Status returns completion/availability to the controller.
- All sequential digital blocks share `CLK` and `RST_N`. Reset clears validity/control state; it does not imply SRAM contents are cleared.
- At a digital request boundary,use `req_valid/req_ready`; at completion,use `rsp_valid/rsp_ready` plus `error`. Acceptance occurs only on a clock edge with both valid and ready. Hold data/metadata until accepted. Completion must reflect physical operation and recovery,not just request acceptance. One outstanding transaction initially.
- Physical WL/precharge/sense/write/compute pulses are generated within the custom periphery from these logical requests. Their polarity and duration must be verified; the top controller does not directly drive transistor wordlines.
- Proposed widths use unsigned8 activations,signed8 weights,signed32 raw sums,two input vectors and four output channels. These are working assumptions pending acceptance.

## 2. Top padframe — original position

| Item to build/integrate | Inputs | Outputs | Control / notes |
|---|---|---|---|
| Padframe,clock/reset,power and test selection | `CLK,RST_N,CS_N,MOSI,TEST_SCAN`,supplies/grounds | `MISO,DONE_IRQ`;legal internal signals | Use verified pad cells; named global clock/reset to digital blocks. `TEST_SCAN` is a mode bit,not proof a scan chain exists. |
| Off-chip host,not part of chip hardware | Returned `MISO,DONE_IRQ` | Drives chip inputs and payloads | First implement as testbench; no additional CPU/FPGA required. |

## 3. Upper-left control area — same four blocks

| Original block | Inputs | Outputs | Control bits / fields needed | Build |
|---|---|---|---|---|
| B01 Single-Clock Serial Host Interface | `CS_N,MOSI`;configuration/status read data;output bytes | `MISO`;decoded configuration writes/reads;weight/activation write streams | `cfg_wr,cfg_rd`;stream valid/ready;bit counter and word framing. All use systemCLK;not standard SPI. | RTL + testbench |
| B02 Configuration & Status Register File,including counters | Host config writes;controller state/events;CCU accepted-update pulse | Job settings to controller;status/counter words to B01 | Stored `CONTINUE,LAST`;START is a command pulse. Read-only `BUSY,PASS_DONE,DONE,ERROR,OUTPUT_READY`. Counter `clear,run,snapshot` controls from B03. | RTL |
| B03 Accelerator Controller / Command Sequencer | START/settings;bank/memory validity;macro responses;`mac_fire`;sum commit;output-ready;errors | Sequencing enables,ownership,operation requests;status updates;`DONE_IRQ` | `count_clear,load_w,load_a,compute_enable,acc_clear,acc_load,mac_enable,sum_save,post_enable,output_publish,count_run,count_snapshot`;derived requests may be mutually exclusive rather than independent stored bits. | RTL FSM |
| B04 Address Generator (AGU) | Current operation;initialization;accepted/completed events | Weight/DAMEM/DOMEM addresses;buffer indices;column selection and held p/q/slot metadata | `loop_init,loop_advance`;g1bit,j2bits,p3bits,q3bits,slot3bits;DAMEM/DOMEM row4bits;weight row5or6bits. Advance on consumed/completed operations,not every clock. | RTL counters/address logic |

`g` selects an activation vector;`j` an output channel;`p` an activation bit;`q` a weight bit. For the proposed mapping,`column=8g+p`,`weight_row=8j+q`,`slot=4g+j`. Addresses are fields,not1bit enables. Exact FSM state encoding is an implementation choice,not an additional external control interface.

## 4. Upper-right CIM macro — same arrangement

Weight SRAM stays at upper-left of the macro,DAMEM upper-right,WL/Pulse Generator between them and the lower compute row,CCU lower-left and DOMEM lower-right. Two previously discussed gray functions fit at their boundaries.

| Block / position | Inputs | Outputs | Control bits / fields needed | Build |
|---|---|---|---|---|
| B09 Weight SRAM | Write word;row address;read/write timing from B08 | Selected weight plane `[15:0]` to DAMEM row broadcasts;read response | Logical `ws_read,ws_write`,held address. Actual WL/BL/sense/driver signals belong to B08. No weight writes while compute owns it. | Custom cell,array,read/write periphery |
| B10 DAMEM16x16 | Activation write row `[15:0]`;row address `[3:0]`;weight plane `[15:0]`;load/compute timing | Independent one-bit multiplication results to N1 | `da_write,compute_eval`;column select `[3:0]` for boundary selection. Compute holds stored activations and weight plane stable. Existing NAND multiplication is retained. | Custom9T cells/array |
| B08 WL Drivers & Pulse Generator | B07 operation,address,write data and enables | Decoded wordlines,bitline/precharge/sense/write timing;compute/capture timing;completion/error to B07 | Logical read/write/compute request and target;internal `precharge_en,sense_en,write_driver_en,compute_eval,capture_en` as required by each verified cell. These names do not specify unverified transistor-level polarities. | Custom periphery + local timing control |
| Gray N1 / B11 selection and product capture | DAMEM results;column `[3:0]`;capture timing | Held `product_data[15:0],product_valid` to CCU | `capture_en` from periphery;`product_ready` from CCU. Hold until accepted. Reuse existing selection/capture if it already performs this function. | Boundary selection/restoration + one capture bank |
| B12 CCU×1 | Captured products;p/q metadata;old sum `[31:0]` from N2 | Accumulator/result `[31:0]`;`mac_fire` to B03/B04/counters | `acc_clear,acc_load,mac_enable`;hold when disabled. Clear/load/update are mutually exclusive. `mac_fire=product_valid && product_ready` causes exactly one update. | RTL reduction/shift/add/subtract/register |
| Gray N2 / B13 DOMEM word/commit bridge | CCU32-bit result or read request;slot `[2:0]`;owner selection;DOMEM responses |16-bit read/write commands through B07/B08;assembled32-bit old/final sum;commit/error | `sum_req_valid,sum_write`;`owner_sel[1:0]` chooses CCU/postprocess/host;one client at a time. Save result only after accumulator's final update;commit only after both writes complete. | RTL sequencing/assembly;may live inside B07 |
| B14 DOMEM16x16 | Physical row `[3:0]`,write word `[15:0]`,read/write timing | Read word `[15:0]` to N2;stores partial/final sums | Logical `dom_read,dom_write`;physical timing from B08. Paired rows2s/2s+1 hold low/high halves. It stores results;it does not add. | Custom proposed8T dual-port array/periphery |

**Weight size is unresolved:** DOCX picture64x32 versus team guide32x16 feedback-cut8T. Parameterize physical write/read word width and row address accordingly:32x16→16data bits/5address bits;64x32→32data bits/6address bits. Both can supply the16 selected weight bits. Four channels×16 elements×8bits=512working-set bits,so32x16 fits that mapping. Do not silently reinterpret `8T` as an8-bit word or assume this feedback-cut cell is identical to DOMEM's dual-port8T cell.

## 5. Bottom row — same five blocks and left-to-right placement

| Original block | Inputs | Outputs | Control bits / fields needed | Build |
|---|---|---|---|---|
| B05 Input Ping-Pong Buffer | Host activation bytes `[7:0]`;write index | Selected bank bytes `[7:0]` to B06;bank-ready status | `in_wr_en,in_rd_en,in_bank_sel`;byte index `[4:0]` per32-byte bank;bank ownership/valid flags. First operation may remain sequential. | RTL registers,two256-bit banks proposed |
| B06 Bit Serializer & Data Formatter | Input bytes;row/bit selection from AGU | Packed DAMEM write row `[15:0]` and load-valid to B07 | `format_enable,row_advance`;hold output until accepted. For fixed8-bit MVP,this is packing/ordering;no extra floating-point quantizer or multiplier. | RTL |
| B07 CIM Interface | Controller requests,AGU addresses,activation rows,N2 requests;macro responses | Stable memory commands to B08;responses/status back;final raw sums to B15 | `req_valid/ready,rsp_valid/ready,error`;target2bits selects weight/DAMEM/DOMEM;operation2bits selects read/write/compute. These are proposed internal fields,not original-paper opcodes. | RTL interface/subsequencer |
| B15 DNN Post-Processing | Completed final raw sum `[31:0]`;channel bias `[31:0]`;shift `[4:0]` | Processed byte `[7:0]` and valid to B16 | `post_enable`;input/output valid/ready;channel index `[1:0]`. Operates only when LAST and final slot commits are complete. | RTL bias/ReLU/shift/saturation |
| B16 Output Ping-Pong Buffer | Postprocessed bytes;write index | Selected published bytes to B01;output-ready to B03 | `out_wr_en,out_rd_en,out_bank_sel,output_publish`;byte index `[2:0]` per8-byte bank;ownership/valid flags. | RTL registers,two64-bit banks proposed |

The bottom diagram's B07→B15 arrow carries final DOMEM read data. It must not forward an incoming activation row to postprocessing. B07 has distinct load and result-return channels even when drawn as one block.

## 6. Controller bits: minimum meaning

These are logical functions;they need not each become a separate software-visible register bit.

| Control | Width | Meaning / destination |
|---|---|---|
| START |1command pulse | Accept job when required weights/inputs and memory ownership are valid. |
| CONTINUE |1latched config bit |0:seed zero;1:read a valid previous raw sum from DOMEM. FIRST is its complement,not another required bit. |
| LAST |1latched config bit |0:save partial sums and report PASS_DONE;1:permit final postprocessing/output. |
| load_w / load_a |1each logical mode | Route host writes to the appropriate memory/buffer. No compute conflict. |
| acc_clear / acc_load / mac_enable |1each | Clear accumulator,load old sum,or accept products. No simultaneous operations. |
| sum_save |1request function | Hold32-bit result while N2 commits two16-bit writes. |
| post_enable / output_publish |1each | Process completed final sums;publish output bank only after all expected bytes. |
| loop_init / loop_advance |1each | Initialize metadata or advance after accepted/completed work. |
| count_clear / count_run / count_snapshot |1each | Manage connected elapsed/update counters in the original B02 block. |
| in_bank_sel / out_bank_sel |1each | Select one of two owned banks;do not overwrite an unread bank. |
| target / operation / owner_sel |2each | Select macro resource,operation or DOMEM client. Not SRAM data. |

Local valid flags,an outstanding-request flag and state registers are also required. They are internal implementation state,not all new top-level pins. Memory pulse generators and N2 need local substates;the main controller should coordinate their completion instead of duplicating their timing logic.

Counter signals are connected as follows: `B03 count_clear/run/snapshot → B02`;`B12 mac_fire → B02 update counter`;`B02 read data → B01 → MISO`. Proposed elapsed32/update16 counts are per accepted command;bit-plane updates are not whole8-bit MAC counts. B16 output-ready→B03→DONE_IRQ/status.

## 7. One understandable operating sequence

`LOAD WEIGHTS → LOAD ACTIVATIONS → CLEAR/LOAD ACCUMULATOR → READ WEIGHT PLANE → CAPTURE PRODUCTS → CCU UPDATE → REPEAT BIT PLANES → SAVE SUM → NEXT OUTPUT → FINAL POSTPROCESS → OUTPUT READY`.

For CONTINUE,load the old sum before new arithmetic. For non-LAST,stop after saving raw partial sums;do not postprocess. Increment p/q only when the captured products are consumed. Wait for a completed sum write before changing the result. These are the central contracts between blocks.

## 8. Optional PUF reuse,not an additional mandatory array

The repository's8T feedback-cut proposal time-shares Weight SRAM: startup PUF evaluation/reconstruction→key held outside array→normal weight writes→inference. If security is restored later,add `ws_mode,puf_fbcut,puf_eval` and PUF sampling/control paths;these are not required by current without-security baseline. Re-evaluation can destroy weights. Raw-cell count does not by itself prove reliable key capacity. User asking about reuse does not freeze a PUF scope change.

## 9. Sources and manual review

- `without_security.docx` embedded picture and§§2–8: block names,placement and original hierarchy;no stable DOCX page numbers.
- Repo `docs/discussion/cim-chip-guide/blocks/weight-sram.js` lines8–28,51–66:32x16 feedback-cut8T,possible64x32 enlargement,bit-plane layout and mode signals.
- `getPDF.jsp.pdf` §II-A/B/C journal1502/PDF3 and Figs.3–6 journal1503/PDF4: cells,DOUT and readback;Fig.8 journal1504/PDF5:CCU accumulation. Exact named signals/widths above are engineering proposals.
- `Final+Project.pdf` §5.2 pp.4–5 and§5.3 p.5:quantitative input/output interfaces and timing/format compatibility.

Manual review: open this table beside the original picture;trace each listed block in the same position,then trace data forward and completion/status back. Check each control has one responsible driver and each destination waits for completion. Use gray only for N1/N2 additions. No RTL or circuit generation/simulation was performed for this specification.
