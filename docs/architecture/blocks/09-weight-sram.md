# 09 — Weight SRAM32×16 in normal8T mode

Hardware proposal v1,October25,2026. The user confirms the teammate's **8T feedback-cut cell,used only as normal SRAM with feedback enabled**. Capacity32 rows×16 bits was previously confirmed. This retains the proposed cell type;the repository's functional illustration is not a verified transistor schematic. No PUF sequence orsecurity subsystem is reinstated.

[Hardware SVG](09-weight-sram-v1.svg) · [PNG](09-weight-sram-v1.png) · [Periphery](08-memory-periphery.md) · [AGU](04-agu.md)

![Weight SRAM hardware](09-weight-sram-v1.svg)

## 1. What it stores and achieves

Store the four channels' sixteen signed8 weights:4×16×8=512 bits=64 bytes. The array has32 words of16 bits. It is ordinary model storage;the NAND multiplication remains in DAMEM.

The host/testbench packs the weights into bit planes before loading:

```text
Weight row = 8*j + q          j=0…3 channel; q=0…7 weight bit
Word bit k = (W[j,k] >> q)&1  k=0…15 term; W encoded as two's-complement8
```

Read one row to obtain the16 weight bits needed by the16 DAMEM rows. The existing B08 W_HOLD/buffers retain that plane across all eight p operations. Weight SRAM does not shift the weight word,interpret its sign,orperform a MAC;the AGU/CCU handle q7's negative significance.

All32 rows are occupied by the working set. No additional weight staging SRAM orper-cell metadata bitmap is required. AGU W_COUNT tracks32 completed sequential writes;the SRAM core stores only the512 model bits.

## 2. Macro local periphery and array boundaries

The drawing includes the array andits physically adjacent decoder,wordline drivers,precharge/write/sense circuits. They are the **same local periphery described in block08**,not a second set to instantiate. B08's clocked phase controller generates the timing requests;this sheet shows where those requests act on Weight SRAM.

Two equivalent boundaries must not be mixed:

- **Whole local macro:** binary address5 + wordline enable + precharge/sense/write controls + write word16 → sensed word16. Decoder anddrivers are inside this local boundary.
- **Array core:** decoded physical `ws_wl[31:0]`,sixteen BL/BLB pairs,power andfixed feedback controls. There is no second decoder orbinary address pin at each cell.

Use the whole-macro boundary when building the top hierarchy/LEF,andthe array-core boundary when assembling bitcells. B08's signal `ws_wl[31:0]` is the internal decoder/driver result on this sheet. Document pin placement/ownership consistently during integration.

## 3. Inputs outputs and control bits

Unless ranged,signals are1bit. Names are active-high logical requests;translate physical transistor polarity locally after choosing the actual circuit.

|Direction / source|Signal|Purpose|
|---|---|---|
|Input / CI→B08 address route|ws_addr[4:0]|Select one of32 word rows;held throughout the operation|
|Input / B08 registered phases|ws_wl_en|Enable the selected row for a read orwrite;combines target-qualified RWL/WWL requests|
|Input / B08|ws_pre|Precharge/equalize the16 bitline pairs with wordlines/write drivers off|
|Input / B08|ws_sae|Enable/read-sense phase for the chosen sense circuit|
|Input / B08|ws_wdrv_en|Enable16 write-driver channels;assert before write WL andhold after WL falls|
|Input / CI data route|ws_wdata[15:0]|Full-word data for the selected row;no byte masks in MVP|
|Output / local sense path→B08|ws_sensed[15:0]|Restored read word,valid only within the characterized read/capture window|
|Local constant / bitcell|FBC_RUN|Fixed setting that keeps cell feedback enabled;exact control count/polarity depends on verified8T schematic|
|Power|VDD_CIM,VSS_CIM|Array/custom-circuit supplies;nominal source-plan voltage is not a substitute for PDK verification|

`ws_wl_en` is not a chip-clock input anddoes not mean write by itself:ws_wdrv_en distinguishes data driving during writes. B08 must never present an illegal overlap of precharge andwrite/access on a shared path. `ws_wl_en` produces onehot0 physical rows through decoder/driver gating.

No dedicated SRAM BUSY/DONE/error state machine is added here. B08 owns the operation sequence andCI handshake. There is no512-bit reset/clear line,PUF mode register,feedback-cut command,zeroize sweep orextra serial opcode in this baseline.

The existing system CLK clocks B08's phase/capture registers,including W_HOLD. It **does not directly clock the512 SRAM cells**. RST_N disables/reinitializes peripheral control/validity;it does not erase the stored model oropen the feedback switches. Uninitialized/preserved array contents are not valid weights until AGU's load protocol establishes completeness.

## 4. Internal hardware

|Element|Size / responsibility|
|---|---|
|8T feedback-cut array|32×16 bitcells;512 stored bits|
|Address decode|One5→32 row decode;combinational,not32 address registers|
|Wordline drivers|32 row-driver channels;each loaded by16 cells' actual WL input capacitance plus wiring|
|Write channels|16 complementary BL/BLB driver pairs;full16-bit row write|
|Precharge/equalization|16 bitline-pair conditioning channels|
|Read sensing/restoration|16 read channels matching the actual cell/bitline signal form|
|Feedback setting|Local nonfloating normal-mode constant/control distribution|
|Output retention|Existing B08 W_HOLD16 andweight buffers;**no additional Weight SRAM output-register bank**|

The cell-only transistor count is512×8=4096 **if the final cell is indeed8T**. This excludes every peripheral/buffer/tie/rail/layout structure anddoes not predict area orspeed. Decoder topology,precharge/equalizer transistor arrangement,SA circuit,driver stages anddevice sizes are not frozen by these channel counts.

Each column has one BL/BLB pair connecting its32 rows' access paths. All sixteen columns are read/written together;there is no column-address mux. Do not confuse this with the256 independent DAMEM compute DOUTs:Weight SRAM uses conventional column readout,not the DAMEM NAND product path.

## 5. What keeping8T normal mode means

The team guide states8T feedback-cut SRAM andprovides a function-only picture of two inverters/access paths andan interruptible feedback loop. The implementation still needs a checked transistor-level netlist:which two additional transistors exist,where they connect,how control complements are supplied,andhow they affect stability/writability.

Keep the feedback path enabled during normal hold/read/write,reset andscan. Derive FBC_RUN's fixed electrical levels from that actual schematic;do not blindly assume “0=closed” orleave a feedback control floating. If complementary controls are required,both need valid fixed settings. Follow the PDK's legal tie/rail practices when implemented;no specific tie-cell name orpin is assumed here.

Do not silently substitute a standard read-isolated8T cell orDOMEM's dual-port8T cell:the same transistor count does not make those topologies equivalent. The selected Weight8T cell is an ordinary model store in this MVP. PUF bias/BER/key-generation tests are outside scope;normal-memory SNM,writability andloaded timing are still required.

Keeping feedback permanently enabled preserves the proposal butalso preserves its extra circuit work. It is not proven simpler than6T;the user's choice prioritizes retaining the teammate's8T structure. If the actual feedback network prevents reliable normal memory operation,the design must be revisited explicitly.

## 6. Read write and hold workflows

### Hold

All wordlines off,write drivers off,feedback enabled. Stored Q/QB remain retained by the actual static latch. Bitline/sense nodes need not encode a valid output during idle. W_HOLD downstream preserves the last captured weight plane independently of ongoing bitline precharge.

### Write one16-bit plane row

1. CI captures host row/data;B08 selects Weight WRITE. Hold ws_addr/ws_wdata stable.
2. PREP/GAP:precharge off,all WL off,write drivers establish complementary BL/BLB values.
3. ACCESS:assert only the selected row WL with write drivers enabled for the characterized write window.
4. RELEASE:deassert WL first;retain data/driver enable for required hold time.
5. RECOVER:disable drivers;wait for safe recovery;then report completion through B08/CI.
6. Only successful logical completion advances AGU W_COUNT. Host request acceptance alone does not establish physical completion.

No half-row write is required. Verify0→1 and1→0 overwrites andthat all unselected rows retain their bits. The feedback switches stay in their normal enabled setting throughout.

### Read one16-bit weight plane

1. PREP:all WL/write drivers off;precharge/equalize16 BL pairs.
2. GAP:stop precharge andallow required nonoverlap.
3. ACCESS:assert selected WL;allow cell-dependent bitline development.
4. SENSE:enable restoration/amplification only after adequate signal has developed. Whether WL stays asserted is set by actual cell/sense characterization.
5. CAPTURE:B08 loads ws_sensed into W_HOLD at its defined capture edge.
6. RELEASE/RECOVER:turn off access/sensing,finish recovery,then report completion. W_HOLD remains stable throughCI stalls andthe eight p operations.

The sense circuit's output may cease to be valid during cleanup/precharge;that is why the existing retention register is separate from the SRAM bitline. An8-bit operand does not imply an8-bit memory port:each read returns16 weights' same-significance bits in parallel.

## 7. Verilog versus custom implementation

**Verilog/synthesis:** surrounding CI/B08 controls andvalidity;optional combinational decoder model;behavioural32×16 memory model for protocol verification. A behavioural register array is a simulation aid,not proof of an8T implementation orpermission to synthesize a second512-FF memory beside the custom macro.

**Custom schematic/layout:** actual8T cell withfixed feedback setting,abutted32×16 array,loaded row/column wiring,WL/write/precharge/sense circuits andthe appropriate macro interfaces. Keep hierarchy so cell andperipheral DRC/LVS can be checked before macro/full-chip checks.

**Models/integration:** export verified schematic/SPICE,layout/extraction,andrequired LEF/timing models for the chosen physical flow. Preserve custom hard-macro ownership in top-level synthesis/P&R. Do not blanket-disable timing checks to hide analog capture constraints;provide measured interface setup/hold/validity assumptions.

## 8. Verification procedure and risks

1. **Freeze actual8T schematic:** verify transistor terminal/control connections,normal feedback settings andsupply legality against the selected PDK. The function-only guide cannot pass LVS as a transistor definition.
2. **Single-cell normal operation:** both retained states,0→1/1→0 writes,hold/read SNM orother justified margins,write margin,read disturb,andfeedback-switch influence. Textbook6T principles guide the analysis butdo not supply dimensions for this8T cell.
3. **Loaded row/column slices:**16-cell WL load and32-cell BL-pair load plus parasitics;precharge residuals,sense correctness/write overdrive andunselected-cell retention. Include actual column/row routing assumptions.
4. **Complete logical macro:** all32 addresses,all-zero/all-one/checkerboard/inverse/walking-bit androw-dependent patterns,overwrite andneighbor/half-select checks. Verify word/bit order against host plane packing.
5. **Timing/PVT:** determine precharge,WL/write/read exposure,sense/capture setup/hold,release/recovery andany maximum valid windows at supported conditions. Match block08's common-clock/count feasibility constraints;do not invent numeric frequency orcorner results.
6. **Layout/extraction:** cell/peripheral/macro DRC/LVS,then extracted read/write margins/delays andwordline/bitline loads. Check that sense/capture andweight-buffer fanout remain compatible after routing.
7. **CI/controller integration:**32 completed sequential writes establish weights_ready;Weight READ captures W_HOLD;later DAMEM operations use the same plane across eight p values. Reset/fault clears validity andrequires reload without assuming SRAM erase.

Risks remain the unknown feedback-cut transistor network,read/write margins,SA offset/validity,loaded decode/line delay,normal-mode control levels,array routing,andreset/phase sequencing. On-chip ERROR does not independently detect every failed cell/write;no ECC/read-verify hardware has been added. Bit-exact end-to-end comparison andelectrical characterization remain necessary.

No transistor schematic,layout,RTL orEDA test was created/run for this draft. Local source,packing/count,diagram/XML/link andvisual checks are documentation evidence only.

## 9. Regeneration and manual review version

From the team checkout:

```sh
node docs/architecture/blocks/render-09-weight-sram.cjs
```

Manual review: open `without_security.docx`§§3–5 andteam `weight-sram.js`;compare the guide's function-only feedback sketch with the chosen8T normal-mode setting. Open this SVG/PNG. Trace address→decoder→32 WL drivers→one selected row;write16→drivers→16 BL pairs;read BL pairs→16 senses→existing B08 W_HOLD/buffers. Confirm CLK goes to the existing capture register,not the512 cells,andreset does not open feedback orerase the array. On paper map j2,q5→row21,andtrace bit k12 throughwrite/read into weight_lines[12]. Repeat read/write phases with precharge/access separation anddata hold after WL falls. These are supplied review steps;local automated editing/rendering/checks andimage inspection were executed,noGUI/Cadence edits.

## Sources

- [`without_security.docx`](</Users/ireneli/Library/Mobile Documents/com~apple~CloudDocs/School/Ece1388/without_security.docx>),§3 host weight loading,§4 CI/periphery,§5 normal Weight→DAMEM broadcast,§8 clock/reset;embedded picture's64×32 capacity is superseded by the user's32×16 choice. No stable DOCX pages.
- [`weight-sram.js`](../../discussion/cim-chip-guide/blocks/weight-sram.js),oneLine/tasks/pins/about/signals:32×16 feedback-cut8T proposal andbit-plane packing;[`index.html`](../../discussion/cim-chip-guide/index.html),widget `w-cell-fbc`,explicitly “function only.” Historical PUF/ASCON/zeroize signals are excluded from current MVP.
- User replies:32×16 capacity;October25 confirmation“Keep proposed8T cell;normal SRAM mode.” [Blocks04](04-agu.md),[07](07-cim-interface.md),[08](08-memory-periphery.md) define current addressing/capture/phase ownership.
- [`CMOS VLSI Design,4th edition`](</Users/ireneli/Library/Mobile Documents/com~apple~CloudDocs/School/Ece1388/CMOS VLSI Design_ A Circuits and Systems Perspective.pdf>),§12.2.1.1–3,printed500–501/PDF527–528,read/write/stability;§12.2.3.1–3,printed511–513/PDF538–540,conditioning/sensing/timing. General principles,not a verified design of the team's8T FBC cell.
