# 12 — DOMEM: store and read back eight raw sums

Hardware proposal v1, October 25, 2026. User-confirmed scope is16×16 storage bits, eight signed32 sums, sequential operation and one CCU. This draft proposes the paper Fig.4(b)8T cell, using portA for writes and portB for reads; **that cell choice is not yet user-confirmed**. Logical capacity, packing and serial access contracts below are independent of the final transistor selection. No RTL, cell schematic/layout or timing result is claimed.

[Hardware SVG](12-domem-v1.svg) · [PNG](12-domem-v1.png) · [CCU](11-ccu.md) · [CI](07-cim-interface.md) · [Periphery](08-memory-periphery.md)

![DOMEM hardware](12-domem-v1.svg)

## 1. What it does

DOMEM stores the eight raw CCU results until final postprocessing reads them. It performs no addition, multiplication, bias, ReLU or scaling. SRAM does not interpret signed numbers; it preserves bits. The CI/postprocessor interprets the reconstructed32-bit word as signed.

Capacity:16×16=256 bits=32 bytes=**eight32-bit results exactly**. One result occupies two adjacent rows. The current16-term MVP writes a sum only after all64 CCU updates for that dot product; it does not store every bit-plane intermediate. No second result tile or spare32-bit word fits in this array.

```text
slot s = 4*g+j       g=0,1; j=0…3; s=0…7
row 2*s   = raw_sum[s][15:0]       low half
row 2*s+1 = raw_sum[s][31:16]      high half
dm_addr[3:0] = {slot[2:0],half_sel}
```

Example: g1,j2→slot6, rows12/13. Sum−6 is0xFFFFFFFA: row12=0xFFFA, row13=0xFFFF. Concatenating `{high,low}` yields the original signed32 value. Do not sign-extend the low16 before combining the halves.

## 2. Which source says what

“Team guide” here means the repository's existing interactive chip-planning material, particularly [domem.js](../../discussion/cim-chip-guide/blocks/domem.js), not a course handout or textbook.

| Source | Verified description | Implication |
|---|---|---|
| without_security.docx §5 | Dual-port result/intermediate memory; arithmetic is in CCU; controller/CI/periphery govern access | Preserve original DOMEM role and hierarchy |
| Paper §II-A and Fig.4(b) |8T cell with WL_A/WL_B and the figure's BL_A/BLB_A and BL_B/BLB_B | Two access-transistor pairs connect the same storage latch to separate port bitline pairs |
| Team domem.js tasks/floorplan | Calls for one write port/one read port, separate decoders,16 write drivers and16 sense amps | Port usage is clear, but the file does not define a verified transistor netlist; a read-isolated8T circuit would differ from Fig.4(b) |
| Current controller/CI/B08 | One pending operation, one captured row address, sequential writes then reads | Simultaneous ports, collision semantics and two-read/one-write-per-clock service are unnecessary for MVP |

The proposed baseline retains the **paper cell topology**, restricting how its ports are used: A-write, B-read, never simultaneous. This is an operating restriction, not evidence that portA is inherently write-only or portB is inherently read-only. The paper cell's B access connects to stored nodes; do not call it a read-isolated two-transistor discharge stack. Its read-disturb/stability must be characterized.

This is also distinct from Weight SRAM's user-selected8T feedback-cut cell. Equal transistor counts do not make the cells interchangeable. Do not copy that FBC normal-mode control into DOMEM. If a different1R/1W read-isolated topology is selected later, revise the bitlines/sensing/validation explicitly while keeping the logical contract where possible.

The paper's two reads and one write within one clock use specialized subcycle operation. This MVP does not reproduce that service rate; clock-counted phases may span multiple clocks. Capacity remains16×16; no32-bit-wide enlargement is required.

## 3. Inputs, outputs and control bits

Whole local macro boundary; widths without ranges are1bit. B08 owns timed phases, completion and response holding. CI holds its captured address/data throughout the operation. Logical controls are active-high requests; translate actual transistor polarities locally after circuit verification.

| Direction / source | Signal | Function |
|---|---|---|
| Input / CI via B08 | dm_addr[3:0] | Selected row0…15, from {slot,half_sel} |
| Input / CI DATA16 | dm_wdata[15:0] | Captured low or high half of held CCU ACC32 |
| Input / B08 | dm_wwl_en | Gate decoded portA wordline during WRITE |
| Input / B08 | dm_rwl_en | Gate decoded portB wordline during READ |
| Input / B08 | dm_wdrv_en | Enable portA's16 complementary write-driver pairs; data precedes WL and persists after WL falls |
| Input / B08 | dm_pre | Precharge/equalize the16 portB read bitline pairs, with wordlines inactive |
| Input / B08 | dm_sae | Enable chosen portB sensing/restoration after sufficient bitline development |
| Output / sense path→B08 | dm_sensed[15:0] | Restored read word, valid in the characterized capture window |
| Power | VDD_CIM,VSS_CIM | Cells/custom periphery supplies, using verified PDK/device connections |

There are five logical phase controls, one4-bit address, one16-bit input and one16-bit output. CLK/RST_N/TEST_SCAN are received by existing B08/CI digital control/capture; they are not additional SRAM bitcell pins. No independent DOMEM FSM, ready/valid flags, pair-valid bitmap or result buffer is added.

At array-core boundary, binary address is already decoded: physical WL_A[15:0],WL_B[15:0],sixteen A BL/BLB pairs,sixteen B BL/BLB pairs and power. There are64 separate analog bitline nets, not one electrically shared64-bit bus. Each row has two physical wordlines. Avoid confusing logical dm_wdata16 with either analog port's bitlines.

The shared4→16 decode feeds **two gated driver banks**,16 A-WL and16 B-WL channels. This is possible because only one address/access is active at once. The guide's separate read/write decoder boxes are an older independent-port option; do not instantiate two address registers/decoders by accident. Decoders/drivers/sense circuits shown here and in B08 are the same distributed periphery, instantiated once.

## 4. Internal hardware and storage ownership

| Element | Size / role |
|---|---|
| Proposed paper8T cells |16×16;256 latch bits;4 latch transistors+4 access transistors per cell |
| Shared row decoder | One4→16 combinational decode; no new local address register |
| A write-WL drivers |16 channels, each row loaded by16 cells' A access gates plus wire |
| B read-WL drivers |16 channels, each row loaded by16 cells' B access gates plus wire |
| A write bitlines/drivers |16 complementary BL_A/BLB_A pairs;full-row write |
| B read bitlines/conditioning |16 BL_B/BLB_B pairs with precharge/equalization |
| B sensing/restoration |16 differential read channels, topology/sizing not yet verified |
| Initial read capture | Existing B08 RET_HOLD16; capture before cleanup |
| Full32-bit assembly | Existing CI LO16 andshared DATA16 high half,with existing LOW_PENDING/RAW_VALID metadata |

Cell-only count256×8=2048 transistors **if the proposed paper8T is used**; every decoder/driver/precharge/sense/capture/tie/rail structure is additional. Do not infer area from this count. No A sense amplifiers or B write drivers are required by the restricted MVP port use; those are peripheral functions, not cell transistors to delete. Keep both access pairs in every8T cell.

All inactive wordlines must be driven to known inactive levels. Establish a characterized benign idle condition for each bitline port; do not leave unused control/gate inputs floating. During WRITE, B-WLs stay off and B sense/precharge are held in their characterized safe state. During READ, A-WLs/write drivers stay off. Actual storage-node/bitline loading remains part of circuit validation.

The existing capture registers serve different lifetimes: RET_HOLD samples valid electrical data before lines are released; CI keeps a digital copy after safe completion, assembling low/high words for downstream use. They are not extra DOMEM register banks.

## 5. Write one row, then commit a paired result

1. Complete the CCU dot product at edgeE. Earliest CI acceptance of its low-word write is E+1; CI captures updated ACC[15:0] and row2s.
2. B08 WRITE PREP/GAP: all wordlines off; portA drivers establish complementary data. Keep the portB read path inactive.
3. WRITE ACCESS: assert only decoded WL_A[row]. Maintain input data/drive for the characterized write window; all WL_B stay off.
4. RELEASE: lower WL_A first, hold write data/drivers for required post-WL time. Then disable drivers and finish RECOVER.
5. Return safe held completion through B08/CI. Only success permits the high-word request at row2s+1.
6. Capture ACC[31:16] and execute the second timed write. Hold ACC and slot through both writes and responses.
7. Successful physical high-word completion emits controller dot_commit. Only then may the next slot clear/reuse ACC. Error on either half enters FAULT; no dot_commit or partial-output publication.

**The pair is not a physical atomic32-bit SRAM write.** Correctness comes from sequencing and visibility rules. After a low write but before high completion, the memory can contain a new low half and old high half. No consumer may read/publish it then. There is no extra per-pair hardware valid tag: the sequential controller prohibits postprocessing until all eight pairs have completed. Fault/reset invalidates the job, preventing use of a torn pair; it does not repair/erase the cells.

All16 rows are overwritten by each successful job before final readback. No host DOMEM preload, custom clear sweep, additional serial opcode or simultaneous port conflict policy is needed in this MVP.

## 6. Read one row and reconstruct a complete signed32 sum

1. After all eight sums are committed, controller begins final readback at slot0. CI captures row2s for a low-half READ.
2. B08 READ PREP: all A/B WLs and A write drivers off; precharge/equalize portB's16 read pairs.
3. GAP: switch precharge off and satisfy nonoverlap. ACCESS: activate only WL_B[row] and allow adequate differential to develop.
4. SENSE: enable the chosen B sense circuit. Whether WL_B remains high through sensing/capture follows measured read-disturb/validity constraints, not an assumed phase diagram.
5. CAPTURE: existing RET_HOLD16 samples the restored word **before** RELEASE/RECOVER. Safe held completion transfers it to CI LO16 and sets LOW_PENDING for a successful low read.
6. Repeat for high row2s+1. Successful capture goes to CI DATA16, clears LOW_PENDING and sets RAW_VALID. raw_data32={DATA16,LO16}.
7. Controller consumes high-read completion and presents the stable raw32/channel metadata to postprocessing. Issue no new CI command until the processed byte is stored, because DATA16 also serves other transactions.
8. After output-byte completion, advance slot. Repeat through slot7, then publish the complete eight-byte output bank and FINISH as already defined.

LOW_PENDING prevents a high read without a preceding low. **Matching slot identity is presently a controller invariant/assertion, not a hardware address-tag comparison.** Verify no intervening request or slot change between the correct low/high reads. A new unrelated request clears the pending/RAW validity under the existing CI rules. No failed high read may expose a new low with stale high as valid.

No ordinary consumer may use dm_sensed during precharge/recovery or after the sense-valid window. CI RAW_VALID is held availability, not a command to enqueue the same result every clock. Postprocessing must process each slot once. Negative raw data retains its full32-bit two's-complement encoding; DOMEM itself has no sign-control pin.

The original DOMEM→CCU old-sum return remains a deferred extension because the user chose16 terms only. Current DOMEM→CI→postprocessing readback is fully required; do not add acc_load, continuation arithmetic or a CCU bypass as part of this block.

## 7. Clock, reset, test and safety limits

- CommonCLK clocks the existing B08 phase/capture andCI registers. Memory access uses generated,registered-and-buffered phase requests, not a directCLK pin on the8T latch.
- RST_N disables/reinitializes access/response validity; it does not erase DOMEM. Reset during a write may truncate it. BOOT recovery followed by complete job reload/recompute is required before using results; actual analog shutdown order remains unverified.
- TEST_SCAN entry is allowed only with the macro idle or under reset. Do not freeze an active WL indefinitely by stopping normal phase sequencing. Physical scan/test coverage is reviewed with infrastructure later.
- Enforce no A-write/B-read overlap anywhere, not merely no same-address conflict. Current shared address/one-request controller does not support independent concurrent addresses. The guide's simultaneous-read/write test is not a normal MVP feature; illegal-overlap injection may be used to check access suppression/assertions.
- Completion means a characterized timed sequence executed; this MVP has no analog write-success detector, ECC or automatic read-verify. Logical ERROR cannot detect every marginal SRAM bit/read.

## 8. Implementation and validation plan

**Verilog:** controller/AGU/CI/B08 already provide operation/address/paired-word sequence. Add a functional DOMEM16×16 model for protocol simulation and logical port gating/decode as appropriate for integration. Preserve the hard-macro boundary; do not synthesize a second256-FF memory beside the custom SRAM. No extra macro FSM,32-bit bridge or read-data bank is required.

**Custom Virtuoso/Spectre:** if the proposed paper cell is retained, transcribe and check Fig.4(b), size using the actual PDK, build cells/16×16 array with A-write/B-read periphery and characterize loaded behaviour. Keep bitcell/row/column/peripheral hierarchy. Export checked transistor/extracted views and the physical/timing abstracts required by the actual synthesis/P&R flow.

Build gates:

1. **Cell topology:** verify4 storage+4 access transistors,port labels,WL/BL connectivity,supply/body connections and data polarity. Resolve the pending cell choice before implementation; the guide prose is not a verified schematic.
2. **Cell operation:** both retained states,0→1/1→0 A-port writes,B-port reads,read SNM/disturb,write margin and retention. Include loading from the inactive access pair. Do not assume read isolation or safe arbitrary simultaneous access.
3. **Loaded slices:** sixteen cells per bitline pair andsixteen cells per wordline for each port;precharge residuals/bitline leakage,selected/unselected row retention,write drive,sense offset andsense-to-RET setup/hold. Use actual pin/wire capacitances.
4. **All addresses/patterns:**0x0000/FFFF,checkerboard/inverse,walking bits,row-dependent words,overwrite andneighbor retention;verify A-write then B-read data polarity/bit order. Pair tests must include low/high halves that differ and negative32-bit values.
5. **Protocol/ownership:** no overlapping A/B access;onehot0 WL in each bank;address/data held;capture before cleanup;physical completion before dot_commit;ACC/slot held through two writes;LOW_PENDING/RAW_VALID lifetime;no post-read until all eight sums committed;fault/reset/test andstale-array behaviour.
6. **Layout/extraction:** cell/periphery/array DRC/LVS,check64 separate analog bitline nets and32 wordlines,extract loaded paths andrerun retention/write/read/sense windows. Shared decode must not glitch/enable a wrong row;registered phases alone do not prove physical safety.
7. **Timing:** choose B08 clock/counts from measured min/max precharge,nonoverlap,write setup/WL/hold,read development/disturb,sense/capture andrecovery bounds at supported conditions. No numeric t_dw,frequency orone-clock32-bit result is established by the guide's illustrative tdw=1.
8. **End-to-end:** eight dot commits,16 completed DOMEMwordwrites,16 wordreads,eight correct signedraw32 reconstructions andeight postprocessed output bytes/job. Preserve independent raw/reference observation before postprocessing;no host raw-memory opcode is silently added.

Principal risks: unconfirmed cell topology, two-port storage-node disturb/loading, sense correctness/PVT, full-capacity packing, non-atomic low/high updates and stale sharedCI data if sequencing changes. Serial operation simplifies port arbitration; it does not remove transistor validation or the second port's physical load.

## 9. Regeneration, manual review and verification status

From the team checkout:

```sh
node docs/architecture/blocks/render-12-domem.cjs
```

Manual Version (review, not executed Cadence clicks): open paperPDFp.4 Fig.4(b),DOCX§5,the team's domem.js andthis SVG/PNG. Identify the latch andboth access pairs;trace captured row→shared decoder→separately enabled A/B WL drivers. Trace CCU32→existingCI half-select/capture→A write drivers→array;B bitlines→precharge/sense→existingRET_HOLD→CI low/high registers→raw32/postprocessing. Use slot6/−6:write0xFFFA at12,then0xFFFF at13;only after both successes allow commit. Read12then13 andcombine0xFFFFFFFA. Insert a high-write/read failure;confirm no valid result/publish. FollowCLKtoexistingcapture/CI registers andresettoaccess/validity control,not cells. No Cadence library/cell/view was selected/created;exact implementation dialog instructions require that later verified environment. SVG can be opened in a vector editor andsaved/exported toPNG;editor-specific menus are unverified.

Executed local checks passed all16 unique row addresses,10,016 directed/random signed32 low/high packing cases and120 complete eight-result memory images/960 reconstructed sums. Capacity,SVG XML,local Markdown links,whitespace andfinal PNG were checked. These are mathematical/document checks,not SRAM write/read,RTL handshake,analog,timing orlayout validation. Source crop was rendered using a temporary writable font cache with zero-byte error log;no systemfont settings changed. The proposed paper8T cell choice remains open after the user's terminology clarification;do not label it accepted.

## Sources

- [without_security.docx](</Users/ireneli/Library/Mobile Documents/com~apple~CloudDocs/School/Ece1388/without_security.docx>),§4CI/periphery,§5DOMEM/CCU read-write path,§6final-only postprocessing,§8clock/reset/test and§10sequence. No stable DOCX pages;original32×32 capacity superseded by user16×16.
- [getPDF.jsp.pdf](</Users/ireneli/Library/Mobile Documents/com~apple~CloudDocs/School/Ece1388/getPDF.jsp.pdf>),§II-A,journalp.1502/PDFp.3 andFigs3/4(b),journalp.1503/PDFp.4:8T cell,WL_A/WL_B andtwo access-port bitline pairs;two-read/one-write subcycle operation belongs to thepaper,not an MVP timing promise.
- [Team domem.js](../../discussion/cim-chip-guide/blocks/domem.js),oneLine/tasks/floorplan/about/signals/params:16×16,two rows perINT32,one-write/one-read intent,independent-port alternatives andunmeasuredtdw example. This is the “guide” referred to in conversation,not course material.
- Peer contracts:[03controller](03-controller.md)§§5–6,[04AGU](04-agu.md)§4,[07CI](07-cim-interface.md)§7,[08periphery](08-memory-periphery.md)§§4–8,[11CCU](11-ccu.md)§5. Exact mapping/shareddecoder/restrictedport use/validation gates are engineering proposals;array capacity,sequential traffic and16-only scope are user-confirmed.
