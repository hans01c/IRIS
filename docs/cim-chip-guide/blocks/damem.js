// Current word-parallel contract plus 2026-11-17 nominal transistor-schematic verification evidence.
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
  "updated": "2026-11-17",
  "ref": {
    "no": "10",
    "diagram": "arch/10-damem.svg",
    "src": "docs/architecture/10-damem/",
    "status": {
      "zh": "16 × 16 電晶體級 schematic 已在 1.0 V 通過 Verilog-A nominal suites 0–9（checker 零錯誤）；timing、PVT／Monte Carlo、功耗、layout／PEX 尚未 sign off。",
      "en": "The transistor-level 16 × 16 schematic passed nominal 1.0 V Verilog-A suites 0–9 with zero checker errors; timing, PVT/Monte Carlo, power, layout and PEX are not signed off."
    }
  },
  "changed": [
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
      "done": false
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
          { "zh": "`sram6t_cell/{schematic,symbol,layout}` → `compute3t_and/{schematic,symbol,layout}` → `damem9t_cell/{schematic,symbol,layout}` → `damem_row16/{schematic,symbol}` → `damem_array16x16/{schematic,symbol}`。Nominal regression 的 DUT 是最上層 `damem_array16x16/schematic`。", "en": "`sram6t_cell/{schematic,symbol,layout}` → `compute3t_and/{schematic,symbol,layout}` → `damem9t_cell/{schematic,symbol,layout}` → `damem_row16/{schematic,symbol}` → `damem_array16x16/{schematic,symbol}`. The nominal-regression DUT is the top-level `damem_array16x16/schematic`." }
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
        { "zh": "目的", "en": "Purpose" },
        { "zh": "狀態", "en": "Status" }
      ],
      "rows": [
        ["0", { "zh": "自訂 16-row contents", "en": "User-defined sixteen-row contents" }, { "zh": "自訂", "en": "User-defined" }, { "zh": "Debug／directed patterns", "en": "Custom debugging and directed patterns" }, { "zh": "完成；零 errors", "en": "Complete; zero errors" }],
        ["1", { "zh": "Walking activation column", "en": "Walking activation column" }, { "zh": "全部 weights enabled", "en": "All weights enabled" }, { "zh": "驗證每個 activation column", "en": "Verify every activation column" }, { "zh": "完成；零 errors", "en": "Complete; zero errors" }],
        ["2", { "zh": "Diagonal data", "en": "Diagonal activation data" }, { "zh": "Walking one-hot weight", "en": "Walking one-hot weight" }, { "zh": "驗證 row-to-weight 和 diagonal mapping", "en": "Verify row-to-weight and diagonal mapping" }, { "zh": "完成；零 errors", "en": "Complete; zero errors" }],
        ["3", { "zh": "全 0", "en": "All zeros" }, { "zh": "全部 enabled", "en": "All enabled" }, { "zh": "確認沒有 false-high output", "en": "Check that no false-high output occurs" }, { "zh": "完成；ViVA 直接檢查", "en": "Complete; directly inspected in ViVA" }],
        ["4", { "zh": "全 1", "en": "All ones" }, { "zh": "全部 enabled", "en": "All enabled" }, { "zh": "確認 256 compute paths 為 high", "en": "Check all 256 compute paths high" }, { "zh": "完成；零 errors", "en": "Complete; zero errors" }],
        ["5", "0x5555 checkerboard", { "zh": "全部 enabled", "en": "All enabled" }, { "zh": "驗證 alternating columns", "en": "Verify alternating columns" }, { "zh": "完成；零 errors", "en": "Complete; zero errors" }],
        ["6", "0xAAAA checkerboard", { "zh": "全部 enabled", "en": "All enabled" }, { "zh": "驗證 complementary alternating columns", "en": "Verify complementary alternating columns" }, { "zh": "完成；零 errors", "en": "Complete; zero errors" }],
        ["7", { "zh": "row 0, column 0 = 1", "en": "One at row 0, column 0" }, { "zh": "只有 weight 0 enabled", "en": "Only weight 0 enabled" }, { "zh": "驗證第一個 array corner 和修正後 bus mapping", "en": "Verify the first array corner and corrected bus mapping" }, { "zh": "介面修正後完成", "en": "Complete after interface correction" }],
        ["8", { "zh": "row 15, column 15 = 1", "en": "One at row 15, column 15" }, { "zh": "只有 weight 15 enabled", "en": "Only weight 15 enabled" }, { "zh": "驗證相反 corner", "en": "Verify the opposite corner" }, { "zh": "完成；零 errors", "en": "Complete; zero errors" }],
        ["9", { "zh": "全 1（suite definition）", "en": "All ones (suite definition)" }, { "zh": "全部 disabled", "en": "All disabled" }, { "zh": "驗證 weight-off isolation", "en": "Verify weight-off isolation" }, { "zh": "完成；零 errors", "en": "Complete; zero errors" }]
      ],
      "note": {
        "zh": "目前只有 suites 3–9 有 PNG plots；suites 0–2 仍應補 archive plot／checker excerpt。Plots 只顯示 representative nodes，完整 256-output pass 來自 self-checker。",
        "en": "PNG plots are currently available only for suites 3–9; suites 0–2 still need archived plots/checker excerpts. The plots show representative nodes; the complete 256-output pass comes from the self-checker."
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
