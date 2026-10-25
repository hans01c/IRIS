# 10 — DAMEM: activation storage and bit products

Hardware proposal v1, October 25, 2026. This expands the original DAMEM and its existing local periphery. User-confirmed scope: 16×16 cells, proposed 9T cell with its existing NAND multiplication, one CCU, two U8 activation vectors, S8 weights and sixteen terms. The selection circuit, packing and signal contract below are engineering proposals. No transistor/RTL implementation or measured timing is claimed.

[Hardware SVG](10-damem-v1.svg) · [PNG](10-damem-v1.png) · [AGU](04-agu.md) · [Periphery](08-memory-periphery.md) · [CI](07-cim-interface.md)

![DAMEM hardware](10-damem-v1.svg)

## 1. Purpose: what goes in and what comes out

DAMEM stores **activations**, not weights or accumulated sums. Each of its 256 cells holds one activation bit in a 6T SRAM storage latch. The proposed additional 3T NAND path combines that stored bit with one externally supplied weight bit. Weight SRAM supplies the weight bits through the already-defined B08 W_HOLD and buffers.

The whole block has two operating jobs:

1. **LOAD:** accept sixteen 16-bit row writes, filling both activation vectors.
2. **COMPUTE:** select one activation bit position/vector and produce sixteen bit products for the single CCU. These are sixteen 1-bit values, not sixteen completed 8-bit multiplications.

CCU later counts/reduces these products and accumulates their bit significance. DAMEM does not perform addition, interpret the sign of weights, or write results directly into DOMEM. The original diagram's red DAMEM/DOMEM route is control distribution; the arithmetic data path remains DAMEM → CCU → DOMEM.

## 2. Source facts versus this implementation

| Item | Basis / treatment |
|---|---|
| 6T storage plus 3T NAND | Original proposal §5; paper §II-A and Fig.4(a) |
| Independent DOUT for each cell | Paper §II-A, journal p.1502/PDF p.3; Fig.3, journal p.1503/PDF p.4 |
| 16×16 array, one CCU | User-confirmed reduction from the original 32×32/four-CCU proposal |
| Two activation vectors, columns 0…7 and 8…15 | Existing team DAMEM guide; detailed packing carried into our AGU/formatter proposal |
| Sixteen selected products per CCU update | Our serialized-one-CCU implementation proposal; differs from the guide's older 128-bit half-array group MUX |
| Exact transistor sizing, output restoration, timing | Unverified; must be characterized using the chosen PDK |

Use the actual paper Fig.4(a) as the baseline cell schematic to reproduce. The team HTML's “9T cell (function only)” picture is a logic illustration, not a transistor netlist. Fig.4(a) does not show a separate precharge/evaluate clock input to its 3T path. Do not infer such a pin merely from the word NAND, or replace the 3T circuit with a conventional 4T NAND while calling it the same 9T cell. Verify every transistor connection and the resulting electrical behaviour before deciding whether any extra conditioning is necessary. B08's conditional da_pre/da_eval hooks are not permission to invent cell transistors.

The DOCX diagram's “one DOUT per column” loses the paper's per-cell distinction. Keep all cell outputs independent until deliberate selection. The paper's 32-output-per-column routing example does not supply a ready layout for this 16×16 derivative or guarantee spare routing tracks in the course PDK.

## 3. Storage layout

```text
row k = 0…15:  [ A[1,k][7:0] | A[0,k][7:0] ]
column c       15 ………… 8       7 ………… 0

cell[k, 8*g+p] = activation A[g,k], bit p
g = 0 or 1; p = 0…7
weight_lines[k] = W[j,k], bit q
```

Each row contains both vectors' byte at term k. The physical drawing keeps group1 on the left and group0 on the right, as in the team guide. Numbering must remain identical in the netlist, host packing, behavioural model and layout pins.

Example: row12 containing A0=0x35 and A1=0xA2 is written with 0xA235. For g1,p3, select column11. That cell stores bit3 of 0xA2, which is 0; its logical product is 0 for either weight bit. Column13 instead selects bit5, which is 1, so its product equals weight_lines[12].

## 4. Inputs, outputs and control bits

These are the **whole local macro** ports. Decode/write circuits are the same physical instances discussed in B08, not a second set. The CI holds the accepted address/data throughout the physical transaction. All un-ranged logical signals are 1 bit; active-high names describe requests, with electrical polarity translated locally.

| Direction / source | Signal | Function |
|---|---|---|
| Input / CI via B08 | da_row_addr[3:0] | Storage row to write; meaningful during WRITE |
| Input / CI | da_wdata[15:0] | Complete row: {A1[k],A0[k]} |
| Input / B08 | da_wwl_en | Enable the decoded write wordline during the write window |
| Input / B08 | da_wdrv_en | Enable complementary BL/BLB write drivers; precedes WL and remains after WL falls |
| Input / retained B08 weight buffers | weight_lines[15:0] | One weight bit for each row/term; each drives sixteen NAND inputs plus wiring |
| Input / CI via B08 | da_col_sel[3:0] | Select column {g,p}; held through product capture |
| Input / B08 | da_compute | Qualifies the selected/restored product output in the compute window; does not write storage |
| Output / local selector/restorer → B08 | da_product_selected[15:0] | Normalized products; output bit k represents term k |
| Power | VDD_CIM, VSS_CIM | Cell and custom peripheral supplies |

No separate array CLK, RST_N, ready/valid or DONE pins are added. CLK operates the existing B08 capture/phase registers and CI; SRAM latches retain their own state. B08 owns operation completion and error handling. Reset suppresses access, invalidates loaded-data metadata and requires reload; it does not clear the 256 stored bits.

CI uses one captured 5-bit address field: WRITE interprets its low4 bits as row, COMPUTE interprets them as column, and bit4 must be zero. The two logical address names above need not become two independent address registers or two separate 4-bit macro pin bundles: the local wrapper may share da_addr[3:0], steering it according to the stable operation.

The team guide's optional da_be[1:0] half-row enables are unnecessary for full-row loading. If retained in a cell wrapper, tie both logically enabled (2'b11); no byte-enable CSR, register or controller loop is required. Do not reset the array by writing zeros behind the controller.

**Conditional controls:** only if the verified compute circuit actually needs them, map B08 PRE/EVAL/SAE to characterized local conditioning/restoration. For the baseline Fig.4(a), no extra physical precharge/evaluate pin is established by the figure. da_compute can simply qualify a settled logical output and its capture window. It does not imply an added switch inside every bitcell.

## 5. Internal hardware and the single-CCU selection

| Element | Size / role | State / ownership |
|---|---|---|
| 9T array | 16 rows × 16 cells; 256 activation bits | SRAM state; 6T storage plus proposed 3T compute per cell |
| Write row decoder | One 4→16 decoder, gated by da_wwl_en | Combinational, no local address register |
| Wordline drivers | Sixteen rows, each with sixteen cell loads | Existing distributed periphery |
| Write drivers | Sixteen complementary BL/BLB column pairs | Full-row write; no ordinary DAMEM read port needed by this MVP |
| Weight distribution | Sixteen independent row lines | Existing B08 W_HOLD16 and buffers; not duplicated here |
| Compute DOUT wiring | 256 independent cell outputs | Combinational/electrical nodes, not 256 flip-flops |
| Product selectors | Sixteen 16:1 selections, one per row; common column select4 | Newly detailed internal combinational logic, gray in diagram |
| Polarity/restoration | Normalize selected NAND result to positive product | Exact electrical implementation needs characterization |
| Capture | Existing B08 RET_HOLD16, then CI DATA16 | Already budgeted for distinct capture/hold lifetimes; no new bank |

Logical relationships, with electrical validity established separately:

```text
dout_n[k,c] = NOT (cell[k,c] AND weight_lines[k])
selected_n[k] = dout_n[k, da_col_sel]
da_product_selected[k] = da_compute ? NOT selected_n[k] : 0
```

| Stored activation bit | Weight bit | NAND DOUT | Normalized product |
|---:|---:|---:|---:|
|0|0|1|0|
|0|1|1|0|
|1|0|1|0|
|1|1|0|1|

For every k, select exactly one of that row's sixteen DOUTs. The sixteen selected results collectively form the CCU input vector. **Do not short the sixteen cells in a column or a row onto one common output.** The selected vector has sixteen separately numbered bits; it is not an analog sum or a wired-AND.

The logical selector is four levels of 2:1 selection: sixteen rows × fifteen mux equivalents = 240 2:1 mux equivalents. This is a topology accounting aid, not a transistor count, synthesis area or timing result. A staged group0/group1 and p selection is equivalent; place it near the respective DOUT wires. This is the cost of serializing the wide array into one small CCU.

Selection and normalization remain inside the original DAMEM edge/local-periphery boundary. They do not create a new top-level group-MUX block, another multiplier, or a 256-bit capture register. In the ideal full-swing model, selecting NAND and then inverting sixteen outputs is sufficient logically. **Do not assume it is electrically sufficient:** pass-device thresholds, weak-high/low states, fanout, leakage and mux loading may require restoration before/within selection. Characterize the complete path before choosing custom pass logic versus standard-cell muxes. If per-cell restoring buffers become necessary, include their actual 256-channel area/energy and revisit feasibility; do not hide them in the 9T count.

256×9=2304 cell transistors **conditional on an actual 9T implementation**, excluding all decoders/drivers/muxes/restorers/capture/rail structures. The mux/routing overhead can be substantial; fewer CCUs does not automatically yield proportionally smaller or faster hardware.

## 6. Operating sequence and transitions into CI/CCU

### Load one row

1. Formatter captures A0[k], then A1[k], and presents the complete word.
2. On controller/CI request acceptance, CI captures row/data. Formatter can release its word; CI must retain its copy.
3. B08 disables compute capture and every write WL, establishes complementary BL/BLB values with da_wdrv_en, and waits the write-data setup interval.
4. Assert only decoded row k during ACCESS; satisfy the measured write window. All other rows retain data.
5. Lower the WL first, hold data/drivers for RELEASE, then disable drivers and finish RECOVER.
6. Safe completion returns through CI. Only that completion advances k. Repeat for all sixteen rows before computing.

Writes can change raw NAND outputs, so never consume products during loading. No separate DAMEM readback command was agreed; transistor tests and a hierarchical simulation scoreboard must verify writes/retention. Do not silently add host debug opcodes.

### Produce one sixteen-bit product vector

1. Read Weight SRAM row8j+q and capture it in existing W_HOLD16. It supplies one bit per term k, not one common weight bit for all rows.
2. CI accepts DAMEM COMPUTE with column8g+p; B08 holds that column and W_HOLD stable. Storage write WLs and write drivers remain off.
3. Let cell outputs, selection and restoration settle. The baseline NAND may respond continuously to stored/weight values; changing da_compute alone does not imply switching the 3T transistors. Conditional conditioning is only for an actual verified circuit that requires it.
4. During CAPTURE, existing B08 RET_HOLD16 samples normalized selected products. Capture within the characterized valid window, including mux/restorer delay, setup/hold and clock skew.
5. Release active compute qualifiers, finish RECOVER, then expose the held macro response. CI captures this digital word after safe completion.
6. CI holds DATA16 while CCU is stalled. The physical DOUTs need not retain an analog evaluation indefinitely.
7. One successful ci_prod_valid/ready acceptance triggers one CCU arithmetic update; controller advances p/q afterwards. No simultaneous storage write or next CI command is allowed in the current schedule.

W_HOLD remains unchanged for eight p operations for one (g,j,q). The controller's current slot-first loop reads it again for the other g; it does not reuse a plane across both vectors automatically. Per complete job: 8 outputs × 8 q × 8 p = **512 product-vector updates**, representing 128 useful scalar 16-term MAC contributions across the eight full dot products. The 512 is a bit-plane operation count, not elapsed clock cycles or 512 useful full-precision MACs. Weight reads: 8×8=64; DAMEM row writes:16.

[Block11](11-ccu.md) now defines the CCU peer:four-level popcount0…16,32-bit zero-extended count shifted by p+q,andoneACC32 with q7 subtraction. User chooses synthesized Verilog CCU;there is no additional multiplier orNAND correction constant. This block fixes the meaning and order of its incoming sixteen product bits;the CCU/controller own arithmetic acceptance and final-sum timing.

## 7. Verilog, custom circuitry and tools

| Work | Implementation / evidence |
|---|---|
| Address/op routing, timing/validity | Verilog in original CI/B08/controller; assertions and handshake simulation |
| Functional DAMEM model | Verilog 16×16 stored-bit model plus the exact packing/NAND/selection equations; exclude this behavioural memory from synthesis when binding the hard macro |
| Cell | Custom Virtuoso schematic/layout reproducing verified paper connections with actual PDK devices; Spectre write/hold/NAND/loading tests |
| Array/write periphery | Custom layout, decoder/drivers and correct physical pin/rail connections; transistor netlist and extraction |
| Selection/restoration | Standard-cell Verilog/mapped muxes only if electrical interfaces permit; otherwise custom characterized circuitry inside the same macro boundary |
| Verification/export | Fresh DRC/LVS, extracted simulations, and required GDS/LEF/timing views for the selected physical flow |

Do not instantiate both a synthesized 256-FF DAMEM model and the custom 256-cell macro. Do not count an illustrative Python or RTL truth-table result as evidence for transistor margins or layout feasibility.

## 8. Build/validation gates and principal risks

1. **Cell definition:** transcribe Fig.4(a), check every terminal, shared stored-node loading and transistor count. Resolve supply/body connections and output polarity. The figure is an architectural source, not a PDK-ready schematic with dimensions.
2. **Single-cell circuit:** both stored states, all four NAND cases, transitions of W in either stored state, 0→1/1→0 writes, hold and unselected retention. Measure DOUT levels, source/sink capability, storage disturb and whether any state requires extra conditioning.
3. **Loaded slice:** one row's sixteen compute-input loads on its weight buffer, sixteen cells loading each storage WL/BL, realistic DOUT wire/mux input load. Include the full sixteen-way selection/restoration path before capture. Check unselected-path leakage and select-transition hazards.
4. **Logical mapping:** every row/column, both vector halves, walking bits, 0x00/0xFF/checkerboards/row-dependent bytes, signed-weight plane encodings and one-hot weights. Compare selected vector bit-by-bit; wrong group/p/k ordering must fail even when popcounts happen to match.
5. **Protocol:** no write during compute; onehot0 write WL; stable captured column/weight through physical capture; no capture during loading; held RET/CI response; exactly one accepted vector/update under stalls. Invalid/failed memory transactions must follow the existing reset/reload contract.
6. **Layout:** preserve independent DOUT wiring; floorplan selection near rows/column exits; check metal tracks, vias, antenna/DRC rules and PDK-supported layers. Paper's M4/M6 route is a reference, not a mandate to use unavailable layers. Fresh cell/array/periphery DRC/LVS followed by extraction is required.
7. **Extracted timing/energy:** measure weight-buffer→NAND→routing→selector/restorer→capture and write setup/access/hold/recovery across supported conditions. Select B08 clock/counts against all applicable min/max bounds. Include selector/restorer and buffer energy; do not report cell-only delay as complete product latency.
8. **System integration:** all sixteen loaded rows, 512 accepted product vectors, 128 useful MAC contributions and eight sums per job. Arithmetic/reference, controller and circuit timing are separate validation layers.

The largest open risks are the unverified 3T electrical implementation, loading on stored SRAM nodes, output voltage/restoration, 256 DOUT routes, mux overhead and loaded timing. No on-chip analog-error detector is added; a control-level successful completion does not detect every marginal cell/output. Keep this block's physical validation on the critical path before adding precision modes, pipelining or wider parallelism.

## 9. Reproduction and manual review

From the team checkout:

```sh
node docs/architecture/blocks/render-10-damem.cjs
```

Manual Version (review procedure; no Cadence GUI actions executed): open the original DOCX §5, paper PDF p.4 Fig.4(a), team damem.js and this SVG/PNG. Trace formatter word → CI retained payload → write drivers → selected storage row. Trace sixteen W_HOLD bits → sixteen distinct weight lines → cell NANDs → one selector per row → polarity/restoration → existing RET_HOLD → CI → CCU. Check row12/0xA235 at columns11 and13 using the example above. Verify write WLs stay off during compute, CLK only reaches existing capture/control registers, and reset does not erase cells. Walk a product response with CCU stalled: physical evaluation ends after capture while the held CI word remains unchanged. For regeneration without the script, edit the SVG in a vector editor, preserving parent fills and arrow colours; save SVG and export a same-size PNG. No editor-specific menu names are claimed as verified.

Executed checks: SVG XML/local links, final PNG visual inspection, 1,024 directed row/column NAND cases, and 120 packed-array jobs/960 U8×S8 dot products using the selected-bit equations all passed. These are document/mathematical checks, not RTL, transistor, timing or layout verification. Proposed transistor/RTL/EDA validation above remains future work. PDF source rendering required a temporary writable font-cache configuration; that changes no design or system font setting.

## Sources

- [without_security.docx](</Users/ireneli/Library/Mobile Documents/com~apple~CloudDocs/School/Ece1388/without_security.docx>), §4 CI/periphery, §5 Weight→DAMEM→CCU/DOMEM, §8 clock/reset and §10 sequence. No stable DOCX page numbering; original 32×32/four CCUs superseded by user choice.
- [getPDF.jsp.pdf](</Users/ireneli/Library/Mobile Documents/com~apple~CloudDocs/School/Ece1388/getPDF.jsp.pdf>), §II-A, journal p.1502/PDF p.3: 9T structure and per-cell independent DOUT; Fig.3 and Fig.4(a), journal p.1503/PDF p.4: cell/routing architecture. The paper does not prescribe our sixteen-way selection or 512-update schedule.
- [Team damem.js](../../discussion/cim-chip-guide/blocks/damem.js), oneLine/tasks/floorplan/about/signals: 16×16, two vector halves, shared row weight, independent DOUT, unresolved conditioning/timing and older half-array MUX. [Team index.html](../../discussion/cim-chip-guide/index.html), widget w-cell-9t explicitly “function only”.
- Peer contracts: [04 AGU](04-agu.md) §§3–4; [06 formatter](06-formatter.md); [07 CI](07-cim-interface.md) §§4–6; [08 periphery](08-memory-periphery.md) §§2–7. Detailed interfaces, selection and validation gates are engineering proposals; dimensions/formats/sequential scope come from user replies.
