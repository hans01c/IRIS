# Consolidated hardware design document

User request,October25,2026:after the block-by-block reviews,combine everything into **one Word document**. This is an outstanding deliverable;no final DOCX has been generated yet. Continue the agreed sequential reviews rather than treating pending blocks as finalized.

Planned final file:`docs/architecture/sram-cim-hardware-design.docx`.

## Contents to consolidate

1. Project purpose,accepted MVP scope andwhat is deferred.
2. Original-proposal-aligned overall diagram andfull job workflow.
3. Every original functional block andinfrastructure review,in [review queue](blocks/README.md) order,with hardware diagram,purpose,inputs/outputs/control bits,storage,operating sequence,Verilog/custom/tool responsibilities,validation andopen issues.
4. Integrated interface/ownership tables:addresses,data widths,handshakes,clock/reset/test,power,weight retention,CCU/DOMEM low-high transitions andfinal postprocessing.
5. Validation/measurement plan andfeasibility risks,distinguishing proposed targets from actual evidence.
6. Exact source mapping andremaining implementation decisions.

## Assembly andquality requirements

- Use the latest reviewed block Markdown/SVG/PNG sources;remove superseded alternatives from the main narrative,preserving material uncertainty/source conflicts explicitly.
- Preserve the original proposal's block placement/fills andarrow meaning in system diagrams. Retain only original top-level units;do not restore rejected N1/N2 orsecurity.
- Make diagrams readable with dedicated/landscape pages orclear detail panels as needed;do not shrink dense diagrams until labels are unreadable. Retain editable text/tables anduse headings/navigation.
- Follow the documents skill with bundled dependencies,render the DOCX andinspect every page before delivery. Correct layout/link/content issues andrerender after changes.
- Deliver the single `.docx` requested;QA images/PDFs remain internal unless separately requested. Do not claim verified hardware orcompleted RTL/EDA based on architecture documents.

No publication,push,remote Cadence work orteammate messaging is authorized by this request.
