# docs/

規格、架構圖、需求與參考論文。架構以 Irene 在 `architecture/` 的區塊圖為準（最新 10/26）；`cim-chip-guide/` 是照這些圖做的互動導覽頁。

Specs, architecture drawings, requirements and reference papers. Irene's drawings in `architecture/` are the baseline (latest 10/26); `cim-chip-guide/` is the interactive guide built on them.

| 路徑 ｜ Path | 內容 ｜ Contents |
|---|---|
| [architecture/](architecture/) | 區塊硬體圖，每個區塊一個資料夾，另有 CIM 總圖<br>Block hardware drawings, one folder per block, plus the CIM overview |
| [cim-chip-guide/](cim-chip-guide/) | 互動導覽頁：每個區塊要做的事、介面訊號、layout 草圖、要交的檔案<br>Interactive guide: tasks, interface signals, layout sketch and deliverables per block |
| [requirements/final-project.md](requirements/final-project.md) | Final project 需求對照：來源頁碼、必要 vs 建議、暫定時程<br>Requirement map: source pages, requirements vs. recommendations, tentative schedule |
| [discussion/](discussion/) | 選題階段（10/13）的團隊討論文件，早於目前架構<br>Topic-selection brief from 10/13, older than the current architecture |
| [paper/](paper/) | 參考論文 PDF<br>Reference papers (PDF) |

## Current CIM integration — October 26, 2026

- [CIM-only final diagram (SVG)](architecture/cim-block-diagram/cim-block-diagram.svg) · [PNG](architecture/cim-block-diagram/cim-block-diagram.png) · [renderer](architecture/cim-block-diagram/cim-block-diagram.cjs).
- [DAMEM and Group MUX](architecture/10-damem/10-damem.svg): raw256 → Group MUX128; all eight activation bits per row in parallel.
- [CCU](architecture/11-ccu/11-ccu.svg): sixteen NAND bytes → sum → MSB-first accumulation → correction.
- [Current interface contract and manual regeneration](implementation/cim-top-template.md):128-bit capture, handshakes, ownership, arithmetic, open questions and validation.
- [Irene's cell-to-array implementation plan](implementation/irene-cim-plan.md).
- [Team website](cim-chip-guide/index.html).
- [Final-project requirement map](requirements/final-project.md).
- [Historical complex reference](architecture/13-cim-top-complex/13-cim-top-complex.svg): older wrapper interfaces; use the simple final view for the current CIM core.

Each `architecture/<block>/` folder contains only its PNG, SVG and `render.cjs`. Node renderers need `sharp`; set `CIM_NODE_MODULES` to an existing node_modules directory if needed. Run website `tools/sync-arch.js` after rendering to refresh its copies.

Older03/04/07/08 drawings contain superseded bit-serial loops/widths. They are historical and are not displayed as current website block diagrams. The new descriptions/code templates supersede those interfaces. All diagrams remain design drafts, not verified circuitry.

## architecture/

要改圖就改那個資料夾的 `render.cjs`，再執行 `node render.cjs`（需要 `sharp`），然後在 `cim-chip-guide/` 跑 `node tools/sync-arch.js` 更新網站上的圖。標 † 的圖有部分介面已過時，見上一節。

To change a drawing, edit `render.cjs` in its folder and run `node render.cjs` (needs `sharp`), then run `node tools/sync-arch.js` in `cim-chip-guide/` to refresh the website copy. Drawings marked † are partly superseded; see the section above.

| # | 區塊 ｜ Block | 圖的內容 ｜ What the drawing shows |
|---|---|---|
| — | [cim-block-diagram](architecture/cim-block-diagram/cim-block-diagram.png) | 目前的 CIM 總圖：各區塊的輸入、輸出和控制<br>Current CIM overview: block inputs, outputs and controls |
| 01 | [serial](architecture/01-serial/01-serial.png) | 單時脈 serial host 介面，8-bit byte protocol<br>Single-clock serial host interface, 8-bit byte protocol |
| 02 | [config-status](architecture/02-config-status/02-config-status.png) | 設定、狀態暫存器與計數器<br>Configuration, status and counters |
| 03 † | [controller](architecture/03-controller/03-controller.png) | 加速器控制器<br>Accelerator controller |
| 04 † | [agu](architecture/04-agu/04-agu.png) | 位址產生器（計數器／暫存器）<br>Address generator (counters/registers) |
| 05 | [input-buffer](architecture/05-input-buffer/05-input-buffer.png) | 輸入 ping-pong 暫存器 buffer<br>Input ping-pong register buffer |
| 06 | [formatter](architecture/06-formatter/06-formatter.png) | Fixed8 formatter：兩個 byte 暫存器＋三狀態 sequencer<br>Fixed8 formatter: two byte registers and a three-state sequencer |
| 07 † | [cim-interface](architecture/07-cim-interface/07-cim-interface.png) | 合成的 CIM 介面：command、共用 data、low-word 與控制<br>Synthesized CIM interface: command, shared data, low word and control |
| 08 † | [wl-driver](architecture/08-wl-driver/08-wl-driver.png) | 數 clock 的記憶體 phase 控制與 WL／weight driver<br>Clock-counted memory phase control and WL/weight drivers |
| 09 | [weight-sram](architecture/09-weight-sram/09-weight-sram.png) | Weight SRAM 32×16，8T feedback cell 與 local periphery<br>Weight SRAM 32×16 with 8T feedback cells and local periphery |
| 10 | [damem](architecture/10-damem/10-damem.png) | DAMEM 16×16 與 Group MUX：raw256 → 128，每列 8 個 activation bit 並行<br>DAMEM 16×16 and Group MUX: raw256 → 128, all eight activation bits per row in parallel |
| 11 | [ccu](architecture/11-ccu/11-ccu.png) | CCU：16 個 NAND byte → word sum → 32-bit 累加<br>CCU: sixteen NAND bytes → word sum → 32-bit accumulation |
| 12 | [domem](architecture/12-domem/12-domem.png) | DOMEM 16×16：論文的 8T cell、循序讀寫、成對 32-bit 和<br>DOMEM 16×16: paper 8T cell, sequential writes/reads, paired 32-bit sums |
| 13 | [cim-top-complex](architecture/13-cim-top-complex/13-cim-top-complex.png) | 舊的 wrapper 介面，只當歷史參考<br>Older wrapper interfaces, historical reference only |

## cim-chip-guide/

雙擊 [index.html](cim-chip-guide/index.html) 就能開，不需要伺服器。共 16 個區塊：01–12、Group MUX、output-buffer、postproc、padframe；PUF 和 ASCON 是另外的安全選項。詳細用法見 [cim-chip-guide/README.md](cim-chip-guide/README.md)。

Double-click [index.html](cim-chip-guide/index.html) to open it; no server needed. It has 16 blocks: 01–12, Group MUX, output-buffer, postproc and padframe. PUF and ASCON are a separate security option. See [cim-chip-guide/README.md](cim-chip-guide/README.md) for details.

在 `cim-chip-guide/` 裡執行 ｜ Run inside `cim-chip-guide/`:

| 指令 ｜ Command | 做什麼 ｜ What it does |
|---|---|
| `node tools/check.js` | 檢查所有區塊檔和模型測試<br>Checks every block file and runs the model tests |
| `node tools/build.js` | 產生可以寄給別人的單一檔案 `dist/cim-guide.html`<br>Writes one shareable file, `dist/cim-guide.html` |
| `node tools/sync-arch.js` | 把 `architecture/` 的 SVG 複製到 `arch/`（改圖後執行）<br>Copies the SVGs from `architecture/` into `arch/` (run after a drawing changes) |

`tools/guide-pages.yml` 是 GitHub Pages workflow 範本，要複製到 `.github/workflows/` 才會啟用。

`tools/guide-pages.yml` is a GitHub Pages workflow template; it takes effect only after it is copied to `.github/workflows/`.

## requirements/, discussion/, paper/

- [requirements/final-project.md](requirements/final-project.md)：10/25 對照課程 handout、outline 和 syllabus 整理的需求表 ｜ Requirement map checked on 10/25 against the handout, outline and syllabus.
- [discussion/discussion_brief_en.md](discussion/discussion_brief_en.md)、[discussion_brief_zh.md](discussion/discussion_brief_zh.md)：選題階段的討論文件，可直接交給各自的 LLM 參考；兩版有出入時以英文版為準，不覆蓋目前的架構決定 ｜ Topic-selection brief, fine to hand to your LLM; the English version wins where the two differ. It does not override current architecture decisions.
- `paper/`：
  - *A 65 nm General-Purpose Compute-in-Memory Processor Supporting Both General Programming and Deep Learning Tasks*
  - *A General-Purpose Compute-in-Memory Processor Combining CPU and Deep Learning with Elevated CPU Efficiency and Enhanced Data Locality*
