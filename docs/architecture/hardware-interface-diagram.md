# Digital hardware diagrams: signals,registers and arithmetic

**Superseded added-block view:** Irene rejected standalone N1/N2 hardware. Use [original-plan-hardware.md](original-plan-hardware.md) for the current structure, SRAM internals and clock infrastructure. Exact registers/handshakes below are unaccepted implementation alternatives.

October 25, 2026. The user's reference is a register-transfer hardware diagram,not a manufacturing/design-process flowchart. These drawings show the actual proposed data/control paths. They are a design draft,not generated RTL or electrical verification.

- [Whole-system hardware interfaces](diagrams/digital-hardware-overview.svg),[PNG](diagrams/digital-hardware-overview.png),[editable drawio](diagrams/digital-hardware-overview.drawio): preserves original without_security block positions/colours;all original functions retained;new N1/N2 gray.
- [Expanded CCU register-transfer schematic](diagrams/ccu-register-datapath.svg),[PNG](diagrams/ccu-register-datapath.png): real selector/register/adder/mux symbols and feedback wires,following the supplied example's diagram style.

![CCU register-transfer hardware](diagrams/ccu-register-datapath.svg)

## 1. Widths and notation

`[15:0]` means16 parallel bits;all enables/flags without ranges are1bit. `CLK` and `RST_N` are shared named nets for sequential logic. Proposed unsigned8 activations,signed8 weights,signed32 raw sums,two activation vectors and four output channels are unchanged working assumptions.

`AW,DW` describe physical Weight SRAM address/data widths:original64x32 givesAW6,DW32;team guide32x16 givesAW5,DW16. The hardware overview retains original capacity pending a decision and shows a selected16-bit weight plane. Do not read8T as8stored bits or assume every8T cell has the same topology.

The repository's earlier `blocks/ccu.js`/`group-mux.js` describe a128-bit word-parallel input variant. These drawings deliberately use the discussed16-bit bit-plane proposal;they cannot be mixed without changing the tree,selection and arithmetic schedule. This choice remains to be frozen with the team.

## 2. Whole-system block inputs and outputs

These are **logical interfaces**,not claims about final transistor pins. Black/green/red/blue shared routes can carry named bundles;separate fields are not shorted together.

| Block | Inputs,with origin | Outputs,with destination |
|---|---|---|
| B01 Serial interface | Pads:`CS_N,MOSI,CLK,RST_N`;B02:`cfg_rdata[31:0]`;B16:`tx_byte[7:0],tx_valid` | Pad:`MISO`;B02:`cfg_wr,cfg_rd,cfg_addr[7:0],cfg_wdata[31:0]`;B09:assembled`ws_wdata[DW-1:0],word_valid`;B05:`rx_byte[7:0],in_wr`;byte-accept events to sequencing. |
| B02 Config/status/counters | B01 config request;B03 status and`count_clear,count_run,count_snapshot`;B12:`mac_fire`;B04:`j[1:0]` for selected channel configuration | B01:`cfg_rdata[31:0]`;B03:`START,CONTINUE,LAST`;B15:`bias[31:0],scale_shift[4:0]`. Contains proposed CYCLE_REG32 and UPDATE_REG16;counter values are selected onto cfg_rdata. |
| B03 Controller | B02 job settings;B07:`macro_busy,macro_done,macro_error`;N2:`sum_done,sum_error`;B05/B16 bank-ready;B12:`mac_fire` | B04 initialization/step controls;B07 commands and CCU/post controls;bank ownership/publication controls;B02 status/counter controls;pad`DONE_IRQ`. |
| B04 AGU | Controller initialization,load/issue/slot advance events | B07 memory addresses,column/slot/p/q metadata;buffer byte addresses/bank selection;B02 channel`j[1:0]`. `g:1,j:2,p:3,q:3`;`col_sel={g,p}`;`slot={g,j}` in proposed mapping. |
| B05 Input banks | B01:`rx_byte[7:0],in_wr`;AGU:`byte_addr[4:0],bank_sel`;ownership/read controls | B06:`act_byte[7:0]`;controller:`bank_ready`. Each proposed bank is256bits. |
| B06 Formatter | B05 byte data;AGU row index;controller/CI format/accept controls | B07:`da_wdata[15:0],row_valid`. PACK_REG16 holds the assembled activation row. |
| B07 CIM interface | B03 request/operation/target;B04 addresses/metadata;B06 activation row;N2 word requests;B08 completion/error | B08 stable operation/address/request;B10 activation data;N1 column selection;B12 p/q and enable/load/clear controls;N2 ownership/slot request;B15 final-result data/valid;B03 completion/error. |
| B08 Memory periphery | B07 target/op/address/request;required write values at memory drivers | Weight read/write/address timing;DAMEM load/evaluate and`cap_en`;DOMEM read/write/address/sense timing;`macro_busy,macro_done,macro_error` back through B07. Pulse polarity/duration is not determined by logical names. |
| B09 Weight SRAM | Host write word,AGU-derived address and B08 read/write timing | Selected`weight_plane[15:0]` to16 DAMEM row broadcasts. Read value must settle/capture before evaluation. |
| B10 DAMEM | B07:`da_wdata[15:0]`;B08:`da_addr[3:0],da_wr,compute_eval`;B09:`weight_plane[15:0]` | N1:`cell_products[255:0]`,one internal product node per stored cell. Activations stay unchanged during compute. |
| Gray N1 / B11 | DAMEM products;B07:`col_sel[3:0]`;B08:`cap_en`;CCU:`mac_fire` clears consumed valid | CCU:`prod[15:0],prod_valid`. Selector/restoration makes AND-equivalent selected bits before capture. |
| B12 CCU | N1 products/valid;AGU-derived`p[2:0],q[2:0]`;N2:`old_sum[31:0]`;B07:`acc_clear,acc_load,mac_en` | N2:`result[31:0]` continuously from ACC_REG;controller/AGU/update counter/N1:`mac_fire`. Result is held stable during save. |
| Gray N2 / B13 | CCU32-bit result;B07 sum request/write/read/slot/client owner;DOMEM read words and operation completion | Memory-service16-bit write/read requests;CCU`old_sum[31:0]`;B07/B15 final32-bit sum/valid;controller`sum_done,sum_error`. |
| B14 DOMEM | Logical`dom_addr[3:0],dom_wdata[15:0],dom_rd,dom_wr` via actual periphery | N2:`dom_rdata[15:0]` after completed read. Rows2s/2s+1 store the low/high halves of slot s. No addition inside memory. |
| B15 Postprocess | B07:`final_sum[31:0],final_valid`;B02:`bias[31:0],scale_shift[4:0]`;controller:`post_en`;output capacity/acceptance | B16:`out_byte[7:0],out_valid`. Add bias with33-bit intermediate,ReLU,agreed shift/saturation. Partial sums are excluded. |
| B16 Output banks | B15 output bytes/valid;AGU byte address`[2:0]`;bank ownership,publish/read-accept controls | B01:`tx_byte[7:0],tx_valid`;B03:`bank_ready/output_ready`. Each proposed bank holds8bytes. |

The overview adds explicit configuration-to-postprocess,channel-selection,input-ready and core-metadata wires that were not individually drawn earlier. These clarify existing functions;no CPU/security/extra-memory block is added. Short unlabelled connecting segments inherit the adjacent named interface;full port definitions are above.

## 3. Expanded hardware in the CCU sheet

1. **Column MUX:** select one column's16 row results from256 cell nodes using`col_sel[3:0]={g,p}`. Restore NAND polarity as required. This is16 parallel16-to-1 selections logically,not an added multiplier.
2. **PROD_REG16 + VALID_REG1:** capture products on`cap_en`,set valid,then hold until accepted. `mac_fire` clears consumed valid. Do not overwrite a pending product;one transaction is outstanding initially.
3. **Reduction tree:** `count=sum(prod[15:0])`,range0…16,so5bits.
4. **Shift-amount adder:** zero-extend p and q to4bits before adding;shift amount0…14. Zero-extend count to32bits before shifting.
5. **ADD/SUB:** `delta=count << (p+q)`;q7 subtracts,other q add. The other operand is ACC_REG feedback.
6. **4:1 accumulator-input MUX:** select hold,next_sum,old_sum or zero. Code00=hold,01=next_sum,10=old_sum,11=zero. Priorityclear>load>accepted product>hold.
7. **ACC_REG32:** edge-triggered32-bit signed state;its Q output is both feedback and result. Controller keeps it unchanged through the paired writeback.
8. **N2 WORD_FSM + half selector:** send low16 then high16 through CIM/periphery;wait for completion of each before reporting sum_done. On reads,capture two16-bit words into READ_REG32;CONTINUE uses the assembled signed value.

The schematic's arrows through the right-hand service block are **logical** read/write/address paths serviced by the CIM interface/periphery,not direct WORD_FSM-to-transistor wordline connections. `macro_done/error` returns from that service.

### One-bit control definitions

| Signal | Exact proposed role |
|---|---|
| cap_en | Capture a new stable selected product vector;set product valid. |
| acc_clear | Choose zero into ACC_REG for a new sum;figure abbreviation`clear`. |
| acc_load | Choose valid assembled old_sum into ACC_REG;figure abbreviation`load`. |
| mac_en | Permit product consumption;zero while waiting/saving. |
| ready | `mac_en && !acc_clear && !acc_load`. |
| mac_fire | `prod_valid && ready`;one accumulator update,one count increment,one product consumption. |
| sum_req / sum_wr | Request a sum operation;sum_wr1 saves,sum_wr0 reads. Accept only when N2 can own the operation. |
| half_sel |0 selects low16,1 selects high16. Remains local to N2's sequencer. |
| rd_capture | Capture a completed read into the selected READ_REG half. |
| sum_done / error | Notify controller after the complete paired operation or error. Never means only the first half finished. |

If cap_en and mac_fire could coincide,the valid-register set/clear priority must be specified. This first non-overlapped controller disallows that case. Illegal simultaneous clear/load/update is likewise prevented,with the depicted priority as defined behaviour. The drawing does not establish physical clock,setup/hold,SRAM voltage or pulse timing.

## 4. Edit/repeat manually

Executed:local drawing generation/inspection and documentation only. No RTL,circuit or EDA simulation ran.

- Overview:edit `diagrams/hardware-overlay.json` to change signal labels;shared placement is in `proposal-layout.json`. Run `node docs/architecture/render-proposal-layout.cjs --hardware` from the checkout. Or edit the generated drawio visually and save it separately before regeneration overwrites it.
- Detailed schematic:edit shape/net coordinates or labels in `render-ccu-hardware.cjs`;run `node docs/architecture/render-ccu-hardware.cjs`;open its SVG/PNG and trace every feedback/control wire.
- Manual review:compare the original proposal's block arrangement with the overview,then compare the supplied example's register/mux/adder style with the CCU sheet. Check each signal's width and source/destination against the table before RTL implementation.

## 5. Sources

- User's attached digital-hardware reference image:visual style only;its TAU/NCO functionality and12/20-bit widths are not copied into this accelerator.
- `without_security.docx`,embedded picture and§§2–8:system blocks,positions and original data/control hierarchy.
- `getPDF.jsp.pdf` §II-A/B/C journal1502/PDF3,Figs.3–6 journal1503/PDF4 and§III-B/Fig.8 journal1503–1504/PDF4–5:per-cell compute/readback and accumulation concepts. This precise16-bit schedule/port naming is a proposed derivative.
- `1388_lect1_CMOS_review.pdf` pp.37–43:register/latch/flip-flop and sequencing concepts.
- `Final+Project.pdf` §5.2 pp.4–5 and§5.3 p.5:quantitative block inputs/outputs and interface timing/format.
