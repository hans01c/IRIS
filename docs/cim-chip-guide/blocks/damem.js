// Current word-parallel contract plus completed DAMEM layout signoff, circuit overview and integration handoff.
CIM.block({
  "id": "damem",
  "owner": [
    "irene"
  ],
  "ownerFrom": {
    "zh": "沿用；舊 group-mux.js（Irene + Ana）併進來成為 DAMEM 邊緣的選擇器",
    "en": "Unchanged; the old group-mux.js (Irene + Ana) is folded in as the DAMEM-edge selectors"
  },
  "kind": "layout",
  "stage": "verify",
  "updated": "2026-12-05",
  "ref": {
    "no": "10",
    "diagram": "arch/10-damem.svg",
    "src": "docs/architecture/10-damem/",
    "status": {
      "zh": "16 × 16 DAMEM 已通過 DRC／LVS。獨立 DAMEM 與 DAMEM + Group MUX 均已完成寄生萃取。獨立 DAMEM 的 extracted suites 4、5、7 均為零 checker errors（TT、1.0 V、27 °C）。12/06 重跑獨立 DAMEM extracted Suite 7，checker errors 為零。DAGM 的兩組選擇均已通過 nominal PEX 測試。",
      "en": "The 16 × 16 DAMEM passed DRC/LVS. Parasitic extraction is complete for both standalone DAMEM and DAMEM + Group MUX. Standalone extracted Suites 4, 5, and 7 passed with zero checker errors at TT, 1.0 V, 27 °C. A December 6 replay of standalone extracted Suite 7 also passed with zero checker errors. Both Group MUX settings passed the nominal DAGM PEX trial."
    }
  },
  "changed": [
    {
      "zh": "12/06（Irene）：完整 9T schematic 在 TT、1.0 V、27 °C 下，hold／read SNM 分別為 338.84／170.26 mV，雙向 DC write trip 為 341–342 mV。WL 拉低時切換 WEIGHT，兩種狀態均保持，最大儲存節點擾動為 28.73 mV。",
      "en": "12/06 (Irene): Full 9T schematic at TT, 1.0 V, 27 °C measured 338.84 mV hold SNM, 170.26 mV read SNM, and 341–342 mV DC write trip in both directions. Both states retained when WEIGHT toggled with WL low. Peak storage-node disturbance was 28.73 mV."
    },
    {
      "zh": "12/05（Irene）：DAGM PEX 兩組選擇共通過 4,608／4,608 檢查，在 TT、1.0 V、27 °C、每個輸出負載 5 fF 下，每組量測全部 128 個輸出。最慢 WEIGHT 到 CCU_IN 延遲為 121.55 ps。實際 latch／driver、CCU 負載及 PVT 驗證尚待完成。",
      "en": "12/05 (Irene): The extracted DAGM trial passed all 4,608 checks across both Group MUX settings and timed all 128 outputs per group at TT, 1.0 V, 27 °C, with 5 fF per output. The longest measured WEIGHT-to-CCU_IN propagation delay was 121.55 ps. Verification with the actual weight latch, driver, CCU load, and PVT corners is pending."
    },
    {
      "zh": "獨立 DAMEM 的 PEX view 位於 `IL_1388_final_project/damem_array16x16/calibre`。",
      "en": "Standalone DAMEM PEX view in Library Manager: `IL_1388_final_project/damem_array16x16/calibre`."
    },
    {
      "zh": "DAMEM + Group MUX（DAGM）的 PEX 使用 Ana 的 `AL_1388_final_project/dagm_macro`。我們將其 layout 與 schematic 複製到 `IL_1388_final_project/dagm_macro_pexcopy_20261201`，並在副本上執行萃取。PEX view 位於 `IL_1388_final_project/dagm_macro_pexcopy_20261201/calibre`。",
      "en": "For DAMEM + Group MUX (DAGM) PEX, we copied the layout and schematic from Ana’s `AL_1388_final_project/dagm_macro` into `IL_1388_final_project/dagm_macro_pexcopy_20261201` and ran extraction on the copy. The extracted view is `IL_1388_final_project/dagm_macro_pexcopy_20261201/calibre`."
    },
    {
      "zh": "11/23（Irene）：在實作 cellview gallery 前加入整合式 9T DAMEM circuit overview 與 16 × 16 logical array diagram；repo 同時保存網站 PNG、精確可編輯 SVG，以及 Mermaid sources。",
      "en": "11/23 (Irene): added an integrated 9T DAMEM circuit overview and a 16 × 16 logical-array diagram ahead of the implementation cellview gallery; the repository now keeps the website PNGs, the exact editable SVG and the Mermaid sources."
    },
    {
      "zh": "11/22（Irene）：完成 `damem_array16x16/layout`；row DRC／LVS、array DRC／LVS 均通過。Array 有 322 個 ports、2304 顆 MOS，16 個 `damem_row16` 以 17.60 µm pitch 疊放；目前 routed envelope 約 103.18 × 281.59 µm。",
      "en": "11/22 (Irene): completed `damem_array16x16/layout`; row DRC/LVS and array DRC/LVS all pass. The array has 322 ports and 2304 MOS devices, with sixteen `damem_row16` instances stacked on a 17.60 µm pitch; the current routed envelope is approximately 103.18 × 281.59 µm."
    },
    {
      "zh": "11/22（Irene／Ana interface）：Group MUX 舊假設是約 53 µm 寬、≤22 µm 高、3.3 µm column pitch，直接放在 DAMEM 下方，256 DOUT 用垂直 M4 往下。53 µm 是暫定 MUX／DOUT interface 寬度，不是量過的 DAMEM macro 尺寸；目前 DAMEM routing 較寬，MUX 端需調整 escape routing 或 placement。",
      "en": "11/22 (Irene/Ana interface): the original Group MUX assumption was about 53 µm wide, no more than 22 µm tall, on a 3.3 µm column pitch directly below DAMEM, with all 256 DOUTs descending on vertical M4. The 53 µm figure was a provisional MUX/DOUT-interface width, not a measured DAMEM macro size; the current DAMEM routing is wider, so the MUX escape routing or placement must adapt."
    },
    {
      "zh": "11/17（Irene）：完成 DAMEM 16 × 16 schematic nominal regression。Verilog-A tester 逐 row 寫入、套用 weight，並檢查 256 個 DOUT；suites 0–9 均回報零 checker errors。加入 suites 3–9 的 ViVA 圖。",
      "en": "11/17 (Irene): completed the nominal DAMEM 16 × 16 schematic regression. The Verilog-A tester writes each row, applies weights and checks all 256 DOUT nodes; suites 0–9 report zero checker errors. ViVA plots for suites 3–9 are included below."
    },
    {
      "zh": "11/11（Ana）：照 Hans 11/10 的 periph_ctrl.v，DAMEM 的寫入 WL 由 08 解碼好再給（`da_wwl[15:0]`），不再給 row 位址；運算視窗叫 `da_eval`。",
      "en": "11/11 (Ana): as in Hans’s 11/10 periph_ctrl.v, 08 decodes the DAMEM write WL and drives `da_wwl[15:0]` instead of sending a row address; the compute window is `da_eval`."
    },
    {
      "zh": "10/26：恢復 raw256 → Group MUX128 → 16×8-bit CCU；其他新介面保留。",
      "en": "10/26: restore raw256 → Group MUX128 → 16×8-bit CCU; preserve compatible newer interfaces."
    }
  ],
  "name": {
    "zh": "10 DAMEM 16 × 16",
    "en": "10 DAMEM 16 × 16"
  },
  "short": {
    "zh": "10 DAMEM",
    "en": "10 DAMEM"
  },
  "oneLine": {
    "zh": "256 independent AND outputs (1-bit products); two activation vectors resident; no per-bit column serializer.",
    "en": "256 independent AND outputs (1-bit products); two activation vectors resident; no per-bit column serializer."
  },
  "tasks": [
    {
      "zh": "以獨立 Verilog-A tester 對完整 16 × 16 transistor schematic 跑 nominal suites 0–9，檢查全部 256 個 DOUT。",
      "en": "Run nominal suites 0–9 on the complete transistor-level 16 × 16 schematic with a separate Verilog-A tester and check all 256 DOUT nodes.",
      "done": true
    },
    {
      "zh": "驗證 6T storage + paper 3T compute 組成的 9T cell。",
      "en": "Verify the paper-derived 6T storage + 3T compute cell: write/hold, AND truth table, voltage levels and storage disturb.",
      "done": true
    },
    {
      "zh": "4→16 寫入解碼在 08 的 periph_ctrl（給 `da_wwl[15:0]`）；這裡建 16 條寫入 WL driver 和 16 組 BL/BLB 驅動（和 08 同一組實體）；MVP 全 row 寫入。",
      "en": "The 4→16 write decode lives in 08’s periph_ctrl (driving `da_wwl[15:0]`); build the 16 write-WL drivers and sixteen differential write drivers here (one physical set with 08); MVP writes full rows.",
      "done": false
    },
    {
      "zh": "每個 cell 的 DOUT 獨立，256 條連到 Group MUX。",
      "en": "Keep all 256 DOUTs independent and route them to the Group MUX.",
      "done": false
    },
    {
      "zh": "兩個 group / 所有 row / 每個 bit 做逐 bit 驗證。",
      "en": "Verify both groups, all rows, every source bit, write isolation, finite load and extracted timing.",
      "done": false
    },
    {
      "zh": "確認 Group MUX → 128-bit capture 的有效視窗。",
      "en": "Agree loaded Group MUX output validity and the 128-bit capture window with periphery/CCU owners.",
      "done": false
    }
  ],
  "deliver": [
    {
      "zh": "完成的 Cadence hierarchy：9T cell、16-cell row、16 × 16 array schematic／symbol／layout；fresh row 與 array Calibre DRC／LVS pass。",
      "en": "Completed Cadence hierarchy: 9T cell, sixteen-cell row and 16 × 16 array schematic/symbol/layout, with fresh row and array Calibre DRC/LVS passes."
    },
    {
      "zh": "Nominal schematic regression：suites 0–9 零 checker errors；本頁保存 suites 3–9 的 ViVA 圖。",
      "en": "Nominal schematic regression: suites 0–9 with zero checker errors; this page archives the available ViVA plots for suites 3–9."
    },
    {
      "zh": "Schematic/layout、DRC/LVS/PEX、SPICE/GDS/LEF 和有條件的 timing。",
      "en": "Schematic/layout, DRC/LVS/PEX evidence, SPICE/GDS/LEF and characterized timing conditions."
    }
  ],
  "questions": [
    {
      "zh": "和 Ana 凍結實際的 DAMEM↔Group MUX placement、256-pin boundary order／pitch／layer、power-rail 對齊和 obstruction map；不可假設舊 53 µm interface 和現在 103.18 µm routed envelope 自動對齊。",
      "en": "Freeze the actual DAMEM-to-Group-MUX placement, 256-pin boundary order/pitch/layer, power-rail alignment and obstruction map with Ana; do not assume that the old 53 µm interface automatically aligns with the current 103.18 µm routed envelope."
    },
    {
      "zh": "仍需量測 minimum BL/BLB setup/hold、WL pulse width、weight-to-DOUT delay、loaded voltage margin、PVT／mismatch、功耗，以及 layout PEX 行為。",
      "en": "Still characterize minimum BL/BLB setup/hold, WL pulse width, weight-to-DOUT delay, loaded voltage margin, PVT/mismatch, power and post-layout PEX behavior."
    }
  ],
  "floorplan": {
    "w": 440,
    "h": 260,
    "boxes": [
      {
        "x": 60,
        "y": 0,
        "w": 320,
        "h": 28,
        "k": "periph",
        "t": "16 write drivers"
      },
      {
        "x": 0,
        "y": 40,
        "w": 54,
        "h": 160,
        "k": "io",
        "t": "weight16"
      },
      {
        "x": 60,
        "y": 40,
        "w": 320,
        "h": 160,
        "k": "array",
        "grid": [
          16,
          16
        ],
        "t": "9T 16×16"
      },
      {
        "x": 386,
        "y": 40,
        "w": 54,
        "h": 160,
        "k": "periph",
        "t": "4→16"
      },
      {
        "x": 60,
        "y": 215,
        "w": 320,
        "h": 45,
        "k": "io",
        "t": "raw DOUT256 → Group MUX"
      }
    ],
    "pins": [
      {
        "side": "top",
        "at": 0.4,
        "t": "da_wdata[15:0]",
        "dir": "in"
      },
      {
        "side": "left",
        "at": 0.5,
        "t": "weight_lines[15:0]",
        "dir": "in"
      },
      {
        "side": "right",
        "at": 0.4,
        "t": "da_wwl[15:0] / da_wdrv_en / da_eval",
        "dir": "in"
      },
      {
        "side": "bottom",
        "at": 0.5,
        "t": "dout[255:0]",
        "dir": "out"
      }
    ]
  },
  "tables": [
    {
      "title": {
        "zh": "Cadence library、DUT 與 verification testbench 結構",
        "en": "Cadence library, DUT and verification-testbench structure"
      },
      "open": true,
      "head": [
        { "zh": "層級", "en": "Level" },
        { "zh": "Cell／cellview 與作用", "en": "Cell / cellview and role" }
      ],
      "rows": [
        [
          { "zh": "Library", "en": "Library" },
          "`IL_1388_final_project`"
        ],
        [
          { "zh": "DAMEM implementation", "en": "DAMEM implementation" },
          { "zh": "`sram_inv` → `sram6t_core` + `compute3t_and` → `damem9t_cell` → `damem_row16` → `damem_array16x16`；各 production level 有需要的 schematic／symbol／layout。Nominal regression 的 DUT 是最上層 `damem_array16x16/schematic`；physical signoff DUT 是 `damem_array16x16/layout`。", "en": "`sram_inv` → `sram6t_core` + `compute3t_and` → `damem9t_cell` → `damem_row16` → `damem_array16x16`, with the required schematic/symbol/layout views at each production level. The nominal-regression DUT is `damem_array16x16/schematic`; the physical-signoff DUT is `damem_array16x16/layout`." }
        ],
        [
          { "zh": "Verilog-A tester", "en": "Verilog-A tester" },
          { "zh": "`damem_array16x16_tester/veriloga` 是 stimulus generator 和 self-checking monitor；`damem_array16x16_tester/symbol` 將它的 analog vector ports 暴露給 schematic。它不取代 DAMEM 電晶體電路。", "en": "`damem_array16x16_tester/veriloga` is the stimulus generator and self-checking monitor; `damem_array16x16_tester/symbol` exposes its analog-vector ports to a schematic. It does not replace the transistor-level DAMEM circuit." }
        ],
        [
          { "zh": "Verification testbench", "en": "Verification testbench" },
          { "zh": "`verify_damem_array16x16_va/schematic` 同時 instantiate `damem_array16x16/symbol` 和 tester symbol，並提供 1.0 V supply、ground 和共用 buses。DAMEM symbol 仍綁定到 transistor-level `damem_array16x16/schematic`。", "en": "`verify_damem_array16x16_va/schematic` instantiates both `damem_array16x16/symbol` and the tester symbol, with the 1.0 V supply, ground and shared buses. The DAMEM symbol remains bound to the transistor-level `damem_array16x16/schematic`." }
        ],
        [
          { "zh": "Signal flow", "en": "Signal flow" },
          { "zh": "Tester 以 finite-rise/fall analog voltages 驅動 `bl<0:15>`、`blb<0:15>`、`wl<0:15>` 和 `weight<0:15>`；真正的 DAMEM symbol 接收這些 signals 並產生 `dout<0:255>`。Tester 再讀回 256 個 analog DOUT，依 expected activation AND weight 自動判斷 pass／mismatch／mid-level。", "en": "The tester drives `bl<0:15>`, `blb<0:15>`, `wl<0:15>` and `weight<0:15>` with finite-rise/fall analog voltages. The real DAMEM symbol receives those signals and produces `dout<0:255>`. The tester then observes all 256 analog DOUT nodes and checks them against the expected activation AND weight result, reporting pass, mismatch or a mid-level voltage." }
        ]
      ],
      "note": {
        "zh": "一般結構是：suite／case data helpers → timer-driven analog state machine → `transition()` voltage contributions → DAMEM symbol／transistor schematic → elaborated `genvar` DOUT checkers → per-case 與 final error totals。",
        "en": "The general structure is: suite/case data helpers → timer-driven analog state machine → `transition()` voltage contributions → DAMEM symbol/transistor schematic → elaborated `genvar` DOUT checkers → per-case and final error totals."
      }
    },
    {
      "title": {
        "zh": "9T DAMEM circuit overview（實作 cellviews 之前）",
        "en": "9T DAMEM circuit overview (before implementation cellviews)"
      },
      "open": true,
      "figGrid": true,
      "figs": [
        {
          "src": "img/damem-cells/damem-9t-cell-overview.png",
          "clear": true,
          "caption": {
            "zh": "整合式 9T DAMEM：6T SRAM storage 與 3T compute 共用 VDD／VSS；storage node Q 直接控制 compute stack，DOUT 送往 Group MUX。點圖可看原尺寸。",
            "en": "Integrated 9T DAMEM: the 6T SRAM storage and 3T compute path share VDD/VSS; storage node Q directly controls the compute stack, and DOUT feeds the Group MUX. Click for the full-size image."
          }
        },
        {
          "src": "img/damem-cells/damem-array-overview.png",
          "caption": {
            "zh": "16 × 16 logical array：每 row 儲存 A0、A1 各 8 bits；W[k] 是 compute 時由 weight latch／driver 廣播到 row k 的 input，不儲存在 DAMEM。256 條 DOUT 保持獨立並送往 Group MUX。",
            "en": "16 × 16 logical array: every row stores eight A0 bits and eight A1 bits. W[k] is an input broadcast to row k by the weight latch/driver during compute, not a value stored in DAMEM. All 256 DOUT lines remain independent and feed the Group MUX."
          }
        }
      ],
      "head": [
        { "zh": "Repo artifact", "en": "Repository artifact" },
        { "zh": "用途", "en": "Purpose" }
      ],
      "rows": [
        ["`img/damem-cells/damem-9t-cell-overview.png`", { "zh": "網站顯示用 PNG。", "en": "PNG displayed on this page." }],
        ["`img/damem-cells/damem-9t-cell-overview.svg`", { "zh": "與上圖完全一致的可編輯 vector source，也是 PNG 的實際 rendering source。", "en": "Editable vector source that exactly matches the figure and is the actual rendering source for the PNG." }],
        ["`img/damem-cells/damem-9t-cell-overview.mmd`", { "zh": "可編輯 Mermaid functional-connectivity source。Mermaid 沒有原生 MOS schematic symbols，因此它保留 circuit relationship，但不是上圖的逐像素來源。", "en": "Editable Mermaid functional-connectivity source. Mermaid has no native MOS schematic symbols, so it preserves the circuit relationships but is not the pixel-identical source of the figure above." }],
        ["`img/damem-cells/damem-array-overview.svg`", { "zh": "16 × 16 array overview 的精確可編輯 vector source。", "en": "Exact editable vector source for the 16 × 16 array overview." }],
        ["`img/damem-cells/damem-array-overview.mmd`", { "zh": "同一介面的 Mermaid functional source。", "en": "Mermaid functional source for the same interface." }],
        ["`img/damem-cells/damem-array-overview.png`", { "zh": "由 SVG 產生、與 9T cell 並排顯示的 array PNG。", "en": "Array PNG rendered from the SVG and displayed beside the 9T cell." }]
      ],
      "note": {
        "zh": "這張 overview 先說明整體 9T electrical structure；下方 gallery 才是 Cadence 中實際保存並完成 verification 的 schematic、symbol 與 layout cellviews。",
        "en": "This overview introduces the complete 9T electrical structure first; the gallery below then shows the actual Cadence schematic, symbol and layout cellviews used for implementation and verification."
      }
    },
    {
      "title": { "zh": "`sram_inv` cellviews", "en": "`sram_inv` cellviews" },
      "open": true,
      "figs": [
        { "src": "img/damem-cells/sram-inv-schematic.png", "caption": { "zh": "`sram_inv/schematic`：SRAM storage inverter。", "en": "`sram_inv/schematic`: SRAM storage inverter." } },
        { "src": "img/damem-cells/sram-inv-symbol.png", "caption": { "zh": "`sram_inv/symbol`：hierarchical symbol。", "en": "`sram_inv/symbol`: hierarchical symbol." } },
        { "src": "img/damem-cells/sram-inv-layout.png", "caption": { "zh": "`sram_inv/layout`：TSMC 65 nm custom layout。", "en": "`sram_inv/layout`: TSMC 65 nm custom layout." } }
      ],
      "head": [{ "zh": "Views", "en": "Views" }, { "zh": "狀態", "en": "Status" }],
      "rows": [["schematic / symbol / layout", { "zh": "已保存於 `IL_1388_final_project`", "en": "Saved in `IL_1388_final_project`" }]]
    },
    {
      "title": { "zh": "`sram6t_core` cellviews", "en": "`sram6t_core` cellviews" },
      "open": true,
      "figs": [
        { "src": "img/damem-cells/sram6t-core-schematic.png", "caption": { "zh": "`sram6t_core/schematic`：cross-coupled storage 與 access devices。", "en": "`sram6t_core/schematic`: cross-coupled storage and access devices." } },
        { "src": "img/damem-cells/sram6t-core-symbol.png", "caption": { "zh": "`sram6t_core/symbol`：6T storage hierarchy symbol。", "en": "`sram6t_core/symbol`: 6T storage hierarchy symbol." } },
        { "src": "img/damem-cells/sram6t-core-layout.png", "caption": { "zh": "`sram6t_core/layout`：6T SRAM custom layout。", "en": "`sram6t_core/layout`: 6T SRAM custom layout." } }
      ],
      "head": [{ "zh": "Views", "en": "Views" }, { "zh": "狀態", "en": "Status" }],
      "rows": [["schematic / symbol / layout", { "zh": "已保存於 `IL_1388_final_project`", "en": "Saved in `IL_1388_final_project`" }]]
    },
    {
      "title": { "zh": "`compute3t_and` cellviews", "en": "`compute3t_and` cellviews" },
      "open": true,
      "figs": [
        { "src": "img/damem-cells/compute3t-and-schematic.png", "caption": { "zh": "`compute3t_and/schematic`：3T compute path，產生 storage Q 與 WEIGHT 的 AND。", "en": "`compute3t_and/schematic`: 3T compute path producing storage-Q AND WEIGHT." } },
        { "src": "img/damem-cells/compute3t-and-symbol.png", "caption": { "zh": "`compute3t_and/symbol`：3T compute hierarchy symbol。", "en": "`compute3t_and/symbol`: 3T compute hierarchy symbol." } },
        { "src": "img/damem-cells/compute3t-and-layout.png", "caption": { "zh": "`compute3t_and/layout`：3T compute custom layout。", "en": "`compute3t_and/layout`: 3T compute custom layout." } }
      ],
      "head": [{ "zh": "Views", "en": "Views" }, { "zh": "狀態", "en": "Status" }],
      "rows": [["schematic / symbol / layout", { "zh": "已保存於 `IL_1388_final_project`", "en": "Saved in `IL_1388_final_project`" }]]
    },
    {
      "title": { "zh": "`damem9t_cell` cellviews", "en": "`damem9t_cell` cellviews" },
      "open": true,
      "figs": [
        { "src": "img/damem-cells/damem9t-cell-schematic.png", "caption": { "zh": "`damem9t_cell/schematic`：6T storage + 3T compute。", "en": "`damem9t_cell/schematic`: 6T storage plus 3T compute." } },
        { "src": "img/damem-cells/damem9t-cell-symbol.png", "caption": { "zh": "`damem9t_cell/symbol`：9T DAMEM cell symbol。", "en": "`damem9t_cell/symbol`: 9T DAMEM cell symbol." } },
        { "src": "img/damem-cells/damem9t-cell-layout.png", "caption": { "zh": "`damem9t_cell/layout`：integrated 9T custom layout。", "en": "`damem9t_cell/layout`: integrated 9T custom layout." } }
      ],
      "head": [{ "zh": "Views", "en": "Views" }, { "zh": "狀態", "en": "Status" }],
      "rows": [["schematic / symbol / layout", { "zh": "已保存於 `IL_1388_final_project`", "en": "Saved in `IL_1388_final_project`" }]]
    },
    {
      "title": { "zh": "`damem_row16` cellviews", "en": "`damem_row16` cellviews" },
      "open": true,
      "figs": [
        { "src": "img/damem-cells/damem-row16-schematic.png", "caption": { "zh": "`damem_row16/schematic`：16 個 9T cells 的 row hierarchy。", "en": "`damem_row16/schematic`: row hierarchy containing sixteen 9T cells." } },
        { "src": "img/damem-cells/damem-row16-symbol.png", "caption": { "zh": "`damem_row16/symbol`：row-level bus interface。", "en": "`damem_row16/symbol`: row-level bus interface." } },
        { "src": "img/damem-cells/damem-row16-layout.png", "caption": { "zh": "`damem_row16/layout`：DRC／LVS-passing 16-cell row layout。", "en": "`damem_row16/layout`: DRC/LVS-passing sixteen-cell row layout." } }
      ],
      "head": [{ "zh": "Views", "en": "Views" }, { "zh": "狀態", "en": "Status" }],
      "rows": [["schematic / symbol / layout", { "zh": "fresh Calibre DRC／LVS pass", "en": "Fresh Calibre DRC/LVS pass" }]]
    },
    {
      "title": { "zh": "`damem_array16x16` cellviews", "en": "`damem_array16x16` cellviews" },
      "open": true,
      "figs": [
        { "src": "img/damem-cells/damem-array16x16-schematic.png", "caption": { "zh": "`damem_array16x16/schematic`：完整 16 × 16 transistor hierarchy。", "en": "`damem_array16x16/schematic`: complete 16 × 16 transistor hierarchy." } },
        { "src": "img/damem-cells/damem-array16x16-symbol.png", "caption": { "zh": "`damem_array16x16/symbol`：322-port top-level DAMEM interface。", "en": "`damem_array16x16/symbol`: 322-port top-level DAMEM interface." } },
        { "src": "img/damem-cells/damem-array16x16-layout.png", "caption": { "zh": "`damem_array16x16/layout`：DRC／LVS-passing routed 16 × 16 macro。", "en": "`damem_array16x16/layout`: DRC/LVS-passing routed 16 × 16 macro." } }
      ],
      "head": [{ "zh": "Views", "en": "Views" }, { "zh": "狀態", "en": "Status" }],
      "rows": [["schematic / symbol / layout", { "zh": "fresh Calibre DRC／LVS pass", "en": "Fresh Calibre DRC/LVS pass" }]]
    },
    {
      "title": {
        "zh": "已實作 transistor sizing（TSMC 65 nm）",
        "en": "Implemented transistor sizing (TSMC 65 nm)"
      },
      "open": true,
      "head": [
        { "zh": "Block／device", "en": "Block / device" },
        { "zh": "尺寸與作用", "en": "Size and role" }
      ],
      "rows": [
        ["`sram_inv` pull-down nMOS", "W/L = 240/60 nm, nf = 1"],
        ["`sram_inv` pull-up pMOS", "W/L = 120/60 nm, nf = 1"],
        ["`sram6t_core`", { "zh": "兩個 cross-coupled `sram_inv` 加兩個 access nMOS；access W/L = 120/60 nm、nf = 1。Storage width ratio PD:access:PU = 2:1:1。", "en": "Two cross-coupled `sram_inv` cells plus two access nMOS devices; access W/L = 120/60 nm, nf = 1. Storage width ratio PD:access:PU = 2:1:1." }],
        ["`compute3t_and`", { "zh": "一個 pass nMOS、一個 pass pMOS、一個 pull-down nMOS；三顆皆 W/L = 120/60 nm、nf = 1。Transmission gate 在 Q=1 時把 WEIGHT 傳到 DOUT；Q=0 時 pull-down 令 DOUT=0，所以 DOUT = Q AND WEIGHT。", "en": "One pass nMOS, one pass pMOS and one pull-down nMOS; all three use W/L = 120/60 nm, nf = 1. The transmission gate passes WEIGHT to DOUT for Q=1; for Q=0 the pull-down forces DOUT low, giving DOUT = Q AND WEIGHT." }],
        ["`damem9t_cell`", { "zh": "6T storage + 3T compute = 9 MOS。尺寸是已實作且 LVS-matched 的 engineering selection，不是 paper 規定的 optimum；仍需 full SNM、write-margin、mismatch、PVT 和 PEX loading qualification。", "en": "6T storage + 3T compute = 9 MOS. These are implemented, LVS-matched engineering selections rather than paper-mandated optimum sizes; full SNM, write-margin, mismatch, PVT and PEX-loading qualification remains." }]
      ]
    },
    {
      "title": {
        "zh": "Physical dimensions 與 array interface（2026-11-22）",
        "en": "Physical dimensions and array interface (2026-11-22)"
      },
      "open": true,
      "head": [
        { "zh": "項目", "en": "Item" },
        { "zh": "目前值", "en": "Current value" }
      ],
      "rows": [
        ["`damem9t_cell` master", "11.05 × 3.675 µm; rotated row footprint 3.675 × 11.05 µm"],
        ["`damem_row16`", { "zh": "68.40 × 12.60 µm；ports = BL<0:15>、BLB<0:15>、DOUT<0:15>、WEIGHT_SHARED、WL_SHARED、VDD、VSS。", "en": "68.40 × 12.60 µm; ports are BL<0:15>, BLB<0:15>, DOUT<0:15>, WEIGHT_SHARED, WL_SHARED, VDD and VSS." }],
        ["Row stacking", { "zh": "16 rows，vertical pitch 17.60 µm；row 間 routing gap 5.00 µm；row core 約 68.40 × 276.60 µm。", "en": "Sixteen rows on a 17.60 µm vertical pitch, with a 5.00 µm inter-row routing gap; row core is approximately 68.40 × 276.60 µm." }],
        ["`damem_array16x16` routed envelope", { "zh": "約 x = -50.09…53.09 µm、y = 0…281.59 µm，即約 103.18 × 281.59 µm；這是目前 routing envelope，最後 abstract／top-level placement 前仍應重新匯出精確 OA bbox。", "en": "Approximately x = -50.09…53.09 µm and y = 0…281.59 µm, or about 103.18 × 281.59 µm. This is the current routing envelope; export the exact OA bbox again before freezing the final abstract/top-level placement." }],
        ["Array ports", { "zh": "322 total：16 BL inputOutput、16 BLB inputOutput、16 WL input、16 WEIGHT input、256 DOUT output、VDD／VSS inputOutput。", "en": "322 total: sixteen BL inputOutput, sixteen BLB inputOutput, sixteen WL inputs, sixteen WEIGHT inputs, 256 DOUT outputs and VDD/VSS inputOutput." }],
        ["Transistor count", "256 × 9T = 2304 MOS; fresh Calibre DRC and LVS pass"]
      ],
      "note": {
        "zh": "外圍 routing 的確把 macro 從 68.40 µm row-core width 擴到約 103.18 µm。這不是 connectivity 問題，但會影響 Group MUX placement、chip floorplan、wire length 和 area；整合時應以 routed envelope／abstract 為準。",
        "en": "Peripheral routing expands the macro from the 68.40 µm row-core width to approximately 103.18 µm. This is not a connectivity error, but it affects Group MUX placement, chip floorplan, wire length and area; integration must use the routed envelope/abstract rather than the core width."
      }
    },
    {
      "title": { "zh": "DAMEM 功耗、效能與面積（PPA）", "en": "DAMEM power, performance, and area (PPA)" },
      "open": true,
      "head": [{ "zh": "項目", "en": "Measurement" }, { "zh": "結果", "en": "Result" }],
      "rows": [
        [{ "zh": "面積（Area）｜獨立陣列佈局", "en": "Area — standalone array layout" }, { "zh": "含陣列周邊走線，約 103.18 × 281.59 µm = 29,054 µm²（0.0291 mm²）。不含 Group MUX 與外部驅動器。", "en": "Routed bounding rectangle, including peripheral array wiring: approximately 103.18 × 281.59 µm = 29,054 µm² (0.0291 mm²). Excludes the Group MUX and external drivers." }],
        [{ "zh": "獨立陣列 PEX 功能驗證", "en": "Standalone extracted functional checks" }, { "zh": "TT、1.0 V、27 °C：Suite 4、5、7 均零功能錯誤，分別量測 256、128、1 個切換的輸出。", "en": "TT, 1.0 V, 27 °C: Suites 4, 5, and 7 each reported zero functional errors, with timing on 256, 128, and 1 switching outputs, respectively." }],
        [{ "zh": "效能（Performance）｜WEIGHT → DOUT", "en": "Performance — WEIGHT → DOUT" }, { "zh": "Suite 7 DOUT[0]：上升 7.27 ps、下降 7.75 ps。Suite 4 的 DOUT[30] 下降 8.69 ps，是這三組測試中最慢的一次。", "en": "Suite 7 DOUT[0]: 7.27 ps rising and 7.75 ps falling. Suite 4 DOUT[30] had the slowest observed transition across these runs, at 8.69 ps falling." }],
        [{ "zh": "功耗（Power）", "en": "Power" }, { "zh": "待量測。需記錄陣列與權重驅動器的供電電流，再計算指定運算區間的平均功耗與能量。", "en": "Measurement pending. Record supply currents for the array and weight driver to calculate average power and energy over a defined compute interval." }]
      ],
      "note": { "zh": "延遲取同一列 WEIGHT 與 DOUT 的 50% 交越時間差；結果採用獨立陣列測試負載。實際接收負載及 PVT 尚待驗證。", "en": "Delays use the matching 50% crossings of row WEIGHT and DOUT under the saved standalone testbench load. Timing with the final receiver load and across PVT remains to be verified." }
    },
    {
      "title": {
        "zh": "效能（Performance）｜DAMEM 佈局延遲計算",
        "en": "Performance — DAMEM layout delay calculations"
      },
      "open": true,
      "head": [
        {
          "zh": "路徑",
          "en": "Path"
        },
        {
          "zh": "上升延遲",
          "en": "Rising delay"
        },
        {
          "zh": "下降延遲",
          "en": "Falling delay"
        },
        {
          "zh": "DOUT 上升時間（10–90%）",
          "en": "DOUT rise time (10–90%)"
        },
        {
          "zh": "DOUT 下降時間（90–10%）",
          "en": "DOUT fall time (90–10%)"
        }
      ],
      "rows": [
        [
          "WEIGHT[1] → DOUT[30]",
          "6.67 ps",
          "8.69 ps",
          "33.49 ps",
          "25.16 ps"
        ],
        [
          "WEIGHT[15] → DOUT[254]",
          "7.61 ps",
          "8.45 ps",
          "33.60 ps",
          "22.37 ps"
        ],
        [
          "WEIGHT[13] → DOUT[222]",
          "7.13 ps",
          "8.57 ps",
          "33.74 ps",
          "23.72 ps"
        ],
        [
          "WEIGHT[0] → DOUT[0]",
          "5.65 ps",
          "7.61 ps",
          "30.89 ps",
          "22.59 ps"
        ]
      ],
      "figs": [
        {
          "src": "img/damem-cells/damem-pex-suite4-delay-detail.png",
          "caption": {
            "zh": "WEIGHT[1] → DOUT[30]，最慢下降延遲。",
            "en": "WEIGHT[1] → DOUT[30], the slowest observed falling propagation delay."
          }
        },
        {
          "src": "img/damem-cells/damem-pex-suite4-delay-dout254.png",
          "caption": {
            "zh": "WEIGHT[15] → DOUT[254]，最慢上升延遲。",
            "en": "WEIGHT[15] → DOUT[254], the slowest observed rising propagation delay."
          }
        },
        {
          "src": "img/damem-cells/damem-pex-suite4-delay-dout222.png",
          "caption": {
            "zh": "WEIGHT[13] → DOUT[222]，最長 10–90% 上升時間。",
            "en": "WEIGHT[13] → DOUT[222], the longest observed 10–90% output rise time. The plot markers show propagation delay."
          }
        },
        {
          "src": "img/damem-cells/damem-pex-suite4-delay-dout0.png",
          "caption": {
            "zh": "WEIGHT[0] → DOUT[0]，參考路徑。",
            "en": "WEIGHT[0] → DOUT[0], the reference path."
          }
        },
        {
          "src": "img/damem-cells/damem-pex-suite4-delay-overview.png",
          "caption": {
            "zh": "DOUT[30] 全段瞬態波形（0–300 ns）。約 5 ns 的高電位區間是測試脈衝。",
            "en": "DOUT[30] full transient (0–300 ns). The approximately 5 ns high interval is the testbench pulse width."
          }
        }
      ],
      "note": {
        "zh": "獨立 DAMEM PEX，TT／1.0 V／27 °C。Verilog-A 測試台逐列寫入 activation，再驅動各列權重並核對全部輸出。Suite 4 寫入全 1、脈衝驅動全部 16 條 WEIGHT；256 個輸出皆切換且功能檢查零錯誤。傳播延遲是同一邊緣 DOUT 與 WEIGHT 的 0.500 V 交越時間差；上升／下降時間量測 DOUT 自身的 0.1 V 與 0.9 V 交越。表格採用內插值；圖中時間為顯示用的四捨五入值。最大觀測傳播延遲為 8.69 ps，適用於本次測試條件。",
        "en": "Standalone DAMEM PEX at TT, 1.0 V and 27 °C. The Verilog-A testbench writes activations row by row, applies the weights, and checks all outputs. Suite 4 writes all ones and pulses all 16 WEIGHT lines. All 256 outputs switch and the checker reports zero functional errors. Propagation delay is the time from WEIGHT to DOUT at the matching 0.500 V crossings. Rise and fall times use the 0.1 V and 0.9 V crossings of DOUT itself. The table uses interpolated crossings; the plots round their timestamps. The largest observed propagation delay was 8.69 ps under these test conditions."
      }
    },
    {
      "title": {
        "zh": "Group MUX handoff 與剩餘 top-level connections",
        "en": "Group MUX handoff and remaining top-level connections"
      },
      "open": true,
      "head": [
        { "zh": "介面／工作", "en": "Interface / work" },
        { "zh": "詳細 contract", "en": "Detailed contract" }
      ],
      "rows": [
        ["DAMEM → Group MUX", { "zh": "256 條 DOUT 必須保持獨立。對 k=0…15、p=0…7：D0[8k+p] = DOUT[16k+p]；D1[8k+p] = DOUT[16k+8+p]。不可 bundle 或短接。", "en": "All 256 DOUTs must remain independent. For k=0…15 and p=0…7: D0[8k+p] = DOUT[16k+p], and D1[8k+p] = DOUT[16k+8+p]. They must not be bundled or shorted." }],
        ["Group MUX → CCU", { "zh": "128 個 output 接 `ccu_in<127:0>`；`ccu_in[8k+p] = NOT DOUT[16k + 8*grp_sel + p]`。", "en": "Route 128 outputs to `ccu_in<127:0>`; `ccu_in[8k+p] = NOT DOUT[16k + 8*grp_sel + p]`." }],
        ["Select", { "zh": "Controller 的 `grp_sel` 接 `grp_sel_drv`；S／SB 在 Group MUX 內產生，不是 DAMEM ports。", "en": "Connect controller `grp_sel` to `grp_sel_drv`; S/SB are generated inside the Group MUX and are not DAMEM ports." }],
        ["Write／weight side", { "zh": "接 16 組 differential BL／BLB write drivers、16 條 decoded WL controls、16 條 weight-driver outputs；並接共用 VDD／VSS rails。", "en": "Connect sixteen differential BL/BLB write-driver pairs, sixteen decoded WL controls, sixteen weight-driver outputs and the shared VDD/VSS rails." }],
        ["Original MUX assumption", { "zh": "約 53 µm wide、≤22 µm tall、3.3 µm column pitch、放在 DAMEM 下方、DOUT 用 vertical M4。因 16 × 3.3 = 52.8 µm，這代表約 53 µm 的 provisional pin field，不是 DAMEM 的完整 measured bbox。", "en": "Approximately 53 µm wide, no more than 22 µm tall, on a 3.3 µm column pitch below DAMEM, with DOUT on vertical M4. Since 16 × 3.3 = 52.8 µm, this describes an approximately 53 µm provisional pin field, not a complete measured DAMEM bbox." }],
        ["Final verification", { "zh": "完成 macro placement／routing 後再做 top-level DRC、LVS、PEX、loaded timing，並交付 final bbox、boundary pins、obstructions、power rails 和 extracted interface load。", "en": "After macro placement/routing, repeat top-level DRC, LVS, PEX and loaded timing, and deliver the final bbox, boundary pins, obstructions, power rails and extracted interface load." }]
      ]
    },
    {
      "title": {
        "zh": "Nominal schematic verification（2026-11-17）",
        "en": "Nominal schematic verification (2026-11-17)"
      },
      "open": true,
      "head": [
        { "zh": "項目", "en": "Item" },
        { "zh": "設定／結果", "en": "Setup / result" }
      ],
      "rows": [
        [
          { "zh": "DUT", "en": "DUT" },
          { "zh": "`verify_damem_array16x16_va/schematic` 內的 `damem_array16x16/symbol`，綁定到實際 transistor-level `damem_array16x16/schematic`；tester 使用獨立的 `damem_array16x16_tester/veriloga` cellview。", "en": "The `damem_array16x16/symbol` inside `verify_damem_array16x16_va/schematic`, bound to the real transistor-level `damem_array16x16/schematic`; the tester uses the separate `damem_array16x16_tester/veriloga` cellview." }
        ],
        [
          { "zh": "Nominal 條件", "en": "Nominal conditions" },
          { "zh": "VDD = 1.0 V；slot = 5 ns；rise/fall = 20 ps；VIL = 0.2 × VDD；VIH = 0.8 × VDD。Suites 0、3–9 跑 300 ns；suites 1–2 跑 4.2 µs。", "en": "VDD = 1.0 V; slot = 5 ns; rise/fall = 20 ps; VIL = 0.2 × VDD; VIH = 0.8 × VDD. Suites 0 and 3–9 run for 300 ns; suites 1–2 run for 4.2 µs." }
        ],
        [
          { "zh": "方法", "en": "Method" },
          { "zh": "Tester 的 data helpers 先選 suite／case activation 和 weight words；timer-driven Verilog-A state machine 再用 `transition()` 驅動 tester symbol ports。每個 case 依序寫 16 rows：設定 BL/BLB、拉高選定 WL、拉低 WL 完成 write/hold；全部 rows 完成後套用 weight。DAMEM symbol 的 transistor schematic 產生 DOUT，tester 最後 sample 並檢查 256 個 nodes。", "en": "Tester data helpers first select the suite/case activation and weight words; a timer-driven Verilog-A state machine then uses `transition()` to drive the tester-symbol ports. Each case writes all sixteen rows in sequence: set BL/BLB, assert the selected WL, then deassert WL to complete write/hold. After all rows are programmed, weights are applied. The transistor schematic behind the DAMEM symbol produces DOUT, and the tester samples and checks all 256 nodes." }
        ],
        [
          { "zh": "Checker", "en": "Checker" },
          { "zh": "每個 output 的 expected = stored activation bit AND row weight。低於 VIL 為 0，高於 VIH 為 1，中間電壓視為 invalid。", "en": "For every output, expected = stored activation bit AND row weight. Below VIL is 0, above VIH is 1 and a mid-level voltage is invalid." }
        ],
        [
          { "zh": "結果", "en": "Result" },
          { "zh": "使用者確認 suites 0–9 全部完成且零 checker errors。Suite 3 曾由助理在 ViVA 直接檢查；其餘 suite completion 依使用者確認記錄。", "en": "The user confirmed that suites 0–9 completed with zero checker errors. Suite 3 was also inspected directly in ViVA by the assistant; completion of the other suites is recorded from the user's confirmation." }
        ],
        [
          { "zh": "重要限制", "en": "Important limit" },
          { "zh": "這是 nominal schematic functional verification。5 ns slot 是保守 test interval，不是量測出的 setup、hold、WL width 或 compute delay。尚未證明 PVT、Monte Carlo、功耗、loaded margin、layout 或 PEX。", "en": "This is nominal schematic functional verification. The 5 ns slot is a conservative test interval, not a measured setup, hold, WL-width or compute-delay limit. It does not establish PVT, Monte Carlo, power, loaded margin, layout or PEX signoff." }
        ]
      ],
      "note": {
        "zh": "Tester 使用固定展開的 genvar 檢查 256 個 analog DOUT，避免 Cadence 對 runtime electrical-vector index 的 extraction 限制。Verilog-A 與 tester symbol 的 buses 已對齊成明確 ascending ranges：`wl<0:15>`、`weight<0:15>`、`bl<0:15>`、`blb<0:15>`、`dout<0:255>`。",
        "en": "The tester uses elaborated genvar checks for the 256 analog DOUT nodes, avoiding Cadence's restriction on runtime electrical-vector indices. The Verilog-A declarations and tester symbol were aligned to explicit ascending ranges: `wl<0:15>`, `weight<0:15>`, `bl<0:15>`, `blb<0:15>` and `dout<0:255>`."
      }
    },
    {
      "title": { "zh": "Directed suites 0–9", "en": "Directed suites 0–9" },
      "head": [
        "Suite",
        { "zh": "Activation pattern", "en": "Activation pattern" },
        { "zh": "Weight pattern", "en": "Weight pattern" },
        { "zh": "預期 DOUT", "en": "Expected DOUT" },
        { "zh": "目的", "en": "Purpose" },
        { "zh": "狀態", "en": "Status" }
      ],
      "rows": [
        ["0", {"zh": "自訂 16-row contents", "en": "User-defined sixteen-row contents"}, {"zh": "自訂", "en": "User-defined"}, {"zh": "各 cell 的儲存位元 AND 該列權重。", "en": "Stored bit AND row weight, for every cell."}, {"zh": "Debug／directed patterns", "en": "Custom debugging and directed patterns"}, {"zh": "完成；零 errors", "en": "Complete; zero errors"}],
        ["1", {"zh": "Walking activation column", "en": "Walking activation column"}, {"zh": "全部 weights enabled", "en": "All weights enabled"}, {"zh": "選定欄的 16 個輸出為 1，其餘為 0。", "en": "The 16 outputs in the selected column are high. All others are low."}, {"zh": "驗證每個 activation column", "en": "Verify every activation column"}, {"zh": "完成；零 errors", "en": "Complete; zero errors"}],
        ["2", {"zh": "Diagonal data", "en": "Diagonal activation data"}, {"zh": "Walking one-hot weight", "en": "Walking one-hot weight"}, {"zh": "選定列的對角線 cell 輸出為 1，其餘為 0。", "en": "The diagonal output in the enabled row is high. All others are low."}, {"zh": "驗證 row-to-weight 和 diagonal mapping", "en": "Verify row-to-weight and diagonal mapping"}, {"zh": "完成；零 errors", "en": "Complete; zero errors"}],
        ["3", {"zh": "全 0", "en": "All zeros"}, {"zh": "全部 enabled", "en": "All enabled"}, {"zh": "全部 256 個輸出為 0。", "en": "All 256 outputs are low."}, {"zh": "確認沒有 false-high output", "en": "Check that no false-high output occurs"}, {"zh": "完成；ViVA 直接檢查", "en": "Complete; directly inspected in ViVA"}],
        ["4", {"zh": "全 1", "en": "All ones"}, {"zh": "全部 enabled", "en": "All enabled"}, {"zh": "全部 256 個輸出為 1。", "en": "All 256 outputs are high."}, {"zh": "確認 256 compute paths 為 high", "en": "Check all 256 compute paths high"}, {"zh": "完成；零 errors", "en": "Complete; zero errors"}],
        ["5", "0x5555 checkerboard", {"zh": "全部 enabled", "en": "All enabled"}, {"zh": "每列偶數欄為 1、奇數欄為 0，共 128 個高輸出。", "en": "Even columns are high and odd columns are low in every row (128 highs)."}, {"zh": "驗證 alternating columns", "en": "Verify alternating columns"}, {"zh": "完成；零 errors", "en": "Complete; zero errors"}],
        ["6", "0xAAAA checkerboard", {"zh": "全部 enabled", "en": "All enabled"}, {"zh": "每列奇數欄為 1、偶數欄為 0，共 128 個高輸出。", "en": "Odd columns are high and even columns are low in every row (128 highs)."}, {"zh": "驗證 complementary alternating columns", "en": "Verify complementary alternating columns"}, {"zh": "完成；零 errors", "en": "Complete; zero errors"}],
        ["7", {"zh": "row 0, column 0 = 1", "en": "One at row 0, column 0"}, {"zh": "只有 weight 0 enabled", "en": "Only weight 0 enabled"}, {"zh": "只有 DOUT[0] 隨 WEIGHT[0] 切換，其餘為 0。", "en": "Only DOUT[0] follows WEIGHT[0]. All other outputs stay low."}, {"zh": "驗證第一個 array corner 和修正後 bus mapping", "en": "Verify the first array corner and corrected bus mapping"}, {"zh": "介面修正後完成", "en": "Complete after interface correction"}],
        ["8", {"zh": "row 15, column 15 = 1", "en": "One at row 15, column 15"}, {"zh": "只有 weight 15 enabled", "en": "Only weight 15 enabled"}, {"zh": "只有 DOUT[255] 隨 WEIGHT[15] 切換，其餘為 0。", "en": "Only DOUT[255] follows WEIGHT[15]. All other outputs stay low."}, {"zh": "驗證相反 corner", "en": "Verify the opposite corner"}, {"zh": "完成；零 errors", "en": "Complete; zero errors"}],
        ["9", {"zh": "全 1（suite definition）", "en": "All ones (suite definition)"}, {"zh": "全部 disabled", "en": "All disabled"}, {"zh": "全部 256 個輸出為 0。", "en": "All 256 outputs are low."}, {"zh": "驗證 weight-off isolation", "en": "Verify weight-off isolation"}, {"zh": "完成；零 errors", "en": "Complete; zero errors"}]
      ],
      "note": {
        "zh": "預期輸出使用邏輯 DOUT 索引，表示施加表中權重時的結果。目前只有 suites 3–9 有 PNG plots；suites 0–2 仍應補 archive plot／checker excerpt。Plots 只顯示 representative nodes，完整 256-output pass 來自 self-checker。",
        "en": "Expected outputs use logical DOUT indices and refer to the interval when the listed weights are applied. PNG plots are currently available only for suites 3–9; suites 0–2 still need archived plots/checker excerpts. The plots show representative nodes; the complete 256-output pass comes from the self-checker."
      }
    },
    {
      "title": { "zh": "Suite 3 — 全 0、weights on", "en": "Suite 3 — all zeros, weights on" },
      "figs": [{
        "src": "img/damem-suite3-all-zero.png",
        "caption": { "zh": "Suite 3 ViVA：逐 row WL pulses、BL=0，compute weights 打開；representative output 保持 low，與沒有 false-high 的預期一致。點圖看原尺寸。", "en": "Suite 3 ViVA: row-by-row WL pulses, BL=0 and compute weights enabled; the representative output stays low, consistent with no false-high result. Click for full size." }
      }],
      "head": [{ "zh": "檢查", "en": "Check" }, { "zh": "結果", "en": "Result" }],
      "rows": [[{ "zh": "Checker", "en": "Checker" }, "`DAMEM_CASE_RESULT suite=3 case=0 errors=0`; `DAMEM_VA_TEST_DONE suite=3 total_errors=0`"]]
    },
    {
      "title": { "zh": "Suite 4 — 全 1、weights on", "en": "Suite 4 — all ones, weights on" },
      "figs": [{
        "src": "img/damem-suite4-all-one.png",
        "caption": { "zh": "Suite 4 ViVA：全 1 storage 和 enabled weights。圖中的 representative output 在 compute window 拉到約 1 V；完整 256-path pass 由 checker 判定。", "en": "Suite 4 ViVA: all-one storage with weights enabled. The representative output reaches about 1 V in the compute window; the checker establishes the complete 256-path pass." }
      }],
      "head": [{ "zh": "目的", "en": "Purpose" }, { "zh": "狀態", "en": "Status" }],
      "rows": [[{ "zh": "全部 compute paths 為 high", "en": "All compute paths high" }, { "zh": "完成；零 checker errors", "en": "Complete; zero checker errors" }]]
    },
    {
      "title": { "zh": "Suite 5 — 0x5555 checkerboard", "en": "Suite 5 — 0x5555 checkerboard" },
      "figs": [{
        "src": "img/damem-suite5-checkerboard-5555.png",
        "caption": { "zh": "Suite 5 ViVA：0x5555 alternating activation pattern、weights enabled；用來檢查交錯 columns 與代表性 row/bit signals。", "en": "Suite 5 ViVA: 0x5555 alternating activation pattern with weights enabled, checking alternating columns and representative row/bit signals." }
      }],
      "head": [{ "zh": "目的", "en": "Purpose" }, { "zh": "狀態", "en": "Status" }],
      "rows": [[{ "zh": "Alternating columns", "en": "Alternating columns" }, { "zh": "完成；零 checker errors", "en": "Complete; zero checker errors" }]]
    },
    {
      "title": { "zh": "Suite 6 — 0xAAAA checkerboard", "en": "Suite 6 — 0xAAAA checkerboard" },
      "figs": [{
        "src": "img/damem-suite6-checkerboard-aaaa.png",
        "caption": { "zh": "Suite 6 ViVA：與 suite 5 互補的 0xAAAA pattern；representative output response 也互補。", "en": "Suite 6 ViVA: the complementary 0xAAAA pattern relative to suite 5; the representative output response is complementary as well." }
      }],
      "head": [{ "zh": "目的", "en": "Purpose" }, { "zh": "狀態", "en": "Status" }],
      "rows": [[{ "zh": "Complementary alternating columns", "en": "Complementary alternating columns" }, { "zh": "完成；零 checker errors", "en": "Complete; zero checker errors" }]]
    },
    {
      "title": { "zh": "Suite 7 — corner (0,0)", "en": "Suite 7 — corner (0,0)" },
      "figs": [{
        "src": "img/damem-suite7-corner-00.png",
        "caption": { "zh": "Suite 7 ViVA：只寫入 logical row 0／column 0，且只 enable weight 0。這個 case 在 Verilog-A／symbol bus ranges 對齊後通過。", "en": "Suite 7 ViVA: only logical row 0/column 0 is written and only weight 0 is enabled. This case passed after aligning the Verilog-A and symbol bus ranges." }
      }],
      "head": [{ "zh": "目的", "en": "Purpose" }, { "zh": "狀態", "en": "Status" }],
      "rows": [[{ "zh": "第一個 logical corner／bus mapping", "en": "First logical corner / bus mapping" }, { "zh": "介面修正後完成", "en": "Complete after interface correction" }]]
    },
    {
      "title": { "zh": "Suite 8 — corner (15,15)", "en": "Suite 8 — corner (15,15)" },
      "figs": [{
        "src": "img/damem-suite8-corner-1515.png",
        "caption": { "zh": "Suite 8 ViVA：只寫入 logical row 15／column 15，且只 enable weight 15，驗證相反 array corner。", "en": "Suite 8 ViVA: only logical row 15/column 15 is written and only weight 15 is enabled, verifying the opposite array corner." }
      }],
      "head": [{ "zh": "目的", "en": "Purpose" }, { "zh": "狀態", "en": "Status" }],
      "rows": [[{ "zh": "相反 logical corner", "en": "Opposite logical corner" }, { "zh": "完成；零 checker errors", "en": "Complete; zero checker errors" }]]
    },
    {
      "title": { "zh": "Suite 9 — weights off isolation", "en": "Suite 9 — weight-off isolation" },
      "figs": [{
        "src": "img/damem-suite9-weight-off.png",
        "caption": { "zh": "Suite 9 ViVA：weights 為 0，representative output 保持 low。注意：PNG title 寫 `Store 0`，但已記錄的 suite definition／完成表是「全 1 storage、weights disabled」；因此圖的 storage title metadata 尚需用 archived checker/log 再核對，不把這張圖單獨當成全 1 storage 證據。", "en": "Suite 9 ViVA: weights are zero and the representative output remains low. Note that the PNG title says `Store 0`, while the recorded suite definition/completion table is all-one storage with weights disabled. The plot's storage-title metadata therefore still needs confirmation against the archived checker/log; this image alone is not treated as evidence of all-one storage." }
      }],
      "head": [{ "zh": "目的", "en": "Purpose" }, { "zh": "狀態", "en": "Status" }],
      "rows": [[{ "zh": "Weight-off isolation", "en": "Weight-off isolation" }, { "zh": "完成；零 checker errors；plot title 待核對", "en": "Complete; zero checker errors; plot title needs confirmation" }]]
    }
  ],
  "about": [
    {
      "zh": "row k = {A1[k],A0[k]}；每 row 共用一條權重線。",
      "en": "Row k = {A1[k],A0[k]}; all sixteen cells of row k share weight_lines[k]."
    },
    {
      "zh": "dout[16*k+8*g+p]=A[g][k][p]&weight_lines[k]。",
      "en": "dout[16*k+8*g+p]=A[g][k][p]&weight_lines[k]."
    },
    {
      "zh": "DAMEM 邊緣不加反相；反相 Group MUX 把 AND 變成 NAND byte，修正由 CCU 做。",
      "en": "No inverter at the DAMEM edge; the inverting Group MUX turns AND into NAND bytes and the CCU does the matching correction."
    },
    {
      "zh": "16:1 selectors 和 bit p 迴圈不在此版本。",
      "en": "The per-row 16:1 selectors and activation-bit p loop are superseded. Physical buffering must preserve raw logical polarity."
    }
  ],
  "widgets": [
    "cell-9t",
    "bitmap-damem"
  ],
  "signals": [
    {
      "name": "dout",
      "w": "256",
      "from": "damem",
      "to": "group-mux",
      "zh": "256 個獨立 AND outputs。",
      "en": "256 independent AND outputs; no output shorting."
    }
  ],
  "params": {}
});
