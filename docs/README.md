# docs/

規格、架構圖、介面時序、register map、分工。

## Current SRAM-CIM MVP draft — October 25, 2026

- [Step-by-step hardware review](architecture/blocks/README.md): current interactive work;[serial block](architecture/blocks/01-serial.md), [configuration/status block](architecture/blocks/02-config-status.md),and [controller](architecture/blocks/03-controller.md) now have hardware drafts. Review each original component before integration.
- [Current original-block hardware view](architecture/original-plan-hardware.md): no added N1/N2 blocks; SRAM internals, original-unit inputs/outputs and clock/reset/power/test connections. Supersedes the added-block drawings below for current architecture review.
- [Editable block diagrams and interfaces](architecture/mvp-block-diagram.md): current16x16 DAMEM /16x16 DOMEM /one-CCU review draft; recommendations are marked.
- [Block build structure: inputs,outputs and controller bits](architecture/block-build-structure.md): same grouping as the original without_security picture.
- [Digital hardware diagrams with signal widths](architecture/hardware-interface-diagram.md): system I/O view and register/mux/adder CCU schematic,matching the user's hardware-reference style.
- [Implementation and integration workflow](architecture/implementation-workflow.md): original-layout drawing annotated with build/test/join/pass work and W1–W7 operating steps;G0–G5 integration gates.
- [Project context and decisions](architecture/project-context.md): current choices, unresolved details and older conflicting material.
- [Final-project requirement map](requirements/final-project.md): exact source sections/pages, requirements versus recommendations and tentative schedule.
- [Project assistant skill](assistant-skill/ece1388-cim-project/SKILL.md): repository/source routing for future Codex work.

The discussion documents below are earlier alternatives; they do not override the current user decisions.

## discussion/

選題階段的團隊討論文件（主論文尚未確定），可直接交給各自的 LLM 參考：

- `discussion/discussion_brief_en.md`：英文版（兩版有出入時以英文版為準）
- `discussion/discussion_brief_zh.md`：中文版
