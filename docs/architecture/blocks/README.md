# Block-by-block hardware design review

October25,2026. User requests sequential discussion: ask about ambiguities, design each original proposal component using hardware/register-transfer diagrams, then assemble them. Do not finalize every block or the integration before the relevant answers arrive. No added standalone units.

For each block: purpose → source-established ports → unresolved choices → internal hardware and exact signals → operating sequence and boundary checks → review status. Keep chat concise and limit questions to the block under discussion. Internal logic may be drawn inside its original parent; this does not authorize duplicate storage or new top-level blocks.

## Review queue

| Step | Original component | Status |
|---|---|---|
|1|Single-clock serial host interface|[Hardware v1 defined](01-serial.md);byte/sequential choices resolved;peer contracts await later blocks|
|2|Configuration/status/counters|[Hardware v1 defined](02-config-status.md);16-only andtwo-input/four-output mapping confirmed|
|3|Accelerator controller|[Hardware v1 defined](03-controller.md);25-state plan;sequential loading andreset/reload confirmed|
|4|AGU|[Hardware v1 defined](04-agu.md);five counters/19 bits;address packing mathematically checked;no RTL yet|
|5|Input register ping-pong buffer|[Hardware v1 defined](05-input-buffer.md);two32-byte banks;8 metadata bits;sequential ownership;no RTL yet|
|6|Bit serializer/formatter|[Hardware v1 defined](06-formatter.md);fixed8 row packer;two byte registers/three-state FSM;18 stored bits;no RTL yet|
|7|Synthesized CIM Interface|[Hardware v1 defined](07-cim-interface.md);one pending command;shared16-bit data/16-bit low word;47 stored bits;custom timing/RTL unverified|
|8|WL Drivers & Pulse Generator / memory periphery|[Hardware v1 defined](08-memory-periphery.md);clock-counted-first confirmed;registered phase strobes/weight andreturn capture;cell timing/counts unverified|
|9|Weight SRAM|[Hardware v1 defined](09-weight-sram.md);32×16 and8T feedback-cut normal mode confirmed;actual transistor schematic/sense/timing unverified|
|10|DAMEM16×16|[Hardware v1 defined](10-damem.md);independent256 DOUTs,one16:1 selector per row,normalized16-bit product path to existing capture;actual9T circuit/restoration/routing/timing unverified|
|11|CCU×1|[Hardware v1 defined](11-ccu.md);synthesized Verilog confirmed;16-bit popcount/significance/add-sub/oneACC32;64 updates per dot;held paired writeback;RTL/timing unverified|
|12|DOMEM16×16|[Hardware v1 proposed](12-domem.md);paper8T A-write/B-read cell choice still open;shareddecode,gatedwordlines,paired32-bit write/read andexistingcapture defined;electrical/RTL/timing unverified|
|13|Final-only bias/ReLU/requantization|Not reviewed|
|14|Output register ping-pong buffer|Not reviewed|
|15|Original pads,CLK,RST_N,power,TEST/SCAN,DONE/IRQ|Dedicated connection/implementation review;signals already appear on each applicable block|
|16|Integrate agreed blocks|Later:match ports,widths,timing and ownership;preserve proposal placement/colours|

Early block diagrams may remain provisional until dependent interfaces are settled. Clock/reset appear from the first applicable block rather than being left disconnected until step15. SRAM review must include bitcell plus decoder,drivers,sensing and capture within the existing memory/periphery units.

After the sequential reviews andintegration,combine all blocks/diagrams/interfaces/control details/validation into one `.docx`,as requested by the user. See [consolidated document plan](../consolidated-document-plan.md);the Word deliverable remains outstanding until all reviewed sections are assembled andrender-verified.

Source:[without_security.docx](</Users/ireneli/Library/Mobile Documents/com~apple~CloudDocs/School/Ece1388/without_security.docx>),embedded picture/§§2–8;the review sequence is our proposed organization,not a course requirement.
