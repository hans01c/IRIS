# docs/

規格、架構圖、介面時序、register map、分工。

## Current CIM integration — October 26, 2026

- [CIM-only final diagram (SVG)](architecture/cim-block-diagram/cim-block-diagram.svg) · [PNG](architecture/cim-block-diagram/cim-block-diagram.png) · [renderer](architecture/cim-block-diagram/cim-block-diagram.cjs).
- [DAMEM and Group MUX](architecture/10-damem/10-damem.svg): raw256 → Group MUX128; all eight activation bits per row in parallel.
- [CCU](architecture/11-ccu/11-ccu.svg): sixteen NAND bytes → sum → MSB-first accumulation → correction.
- [Current interface contract and manual regeneration](implementation/cim-top-template.md):128-bit capture, handshakes, ownership, arithmetic, open questions and validation.
- [Irene's cell-to-array implementation plan](implementation/irene-cim-plan.md).
- [Team website](discussion/cim-chip-guide/index.html).
- [Final-project requirement map](requirements/final-project.md).
- [Historical complex reference](architecture/13-cim-top-complex/13-cim-top-complex.svg): older wrapper interfaces; use the simple final view for the current CIM core.

Each `architecture/<block>/` folder contains only its PNG, SVG and `render.cjs`. Node renderers need `sharp`; set `CIM_NODE_MODULES` to an existing node_modules directory if needed. Run website `tools/sync-arch.js` after rendering to refresh its copies.

Older03/04/07/08 drawings contain superseded bit-serial loops/widths. They are historical and are not displayed as current website block diagrams. The new descriptions/code templates supersede those interfaces. All diagrams remain design drafts, not verified circuitry.

## discussion/

選題階段的團隊討論文件（主論文尚未確定），可直接交給各自的 LLM 參考：

- `discussion/discussion_brief_en.md`：英文版（兩版有出入時以英文版為準）
- `discussion/discussion_brief_zh.md`：中文版
