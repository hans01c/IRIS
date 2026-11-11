// 2026-11-09: laid out with the CIM interface as one block (ccu_ci): three corners, ECO, DRC 0, LVS CORRECT.
CIM.block({
  "id": "ccu",
  "owner": [
    "ana"
  ],
  "kind": "rtl",
  "stage": "verify",
  "updated": "2026-11-11",
  "ref": {
    "no": "11",
    "diagram": "arch/11-ccu.svg",
    "src": "docs/architecture/11-ccu/",
    "status": {
      "zh": "11/11：CCU 的 RTL 驗證、合成、APR 都完成。和 07 CIM interface 合成一塊 `ccu_ci` 的實驗（APR、三個 corner、ECO、APR 後模擬都過，Calibre DRC 0、LVS CORRECT）比分開做小 29%、接腳少 56%，是 11/11 提案「整顆晶片的數位部分合成一個 digital top、一起 APR」的根據（待全組確認）。確定的話，CCU 交 RTL 和 schematic，APR 在 digital top 做。",
      "en": "11/11: CCU RTL verification, synthesis and APR are done. The experiment of laying it out with the 07 CIM interface as one block, `ccu_ci` (APR, three corners, ECO and post-APR simulation pass, Calibre DRC 0, LVS CORRECT), came out 29% smaller with 56% fewer pins than two separate blocks; it is the basis of the 11/11 proposal to synthesize and place and route all digital logic on the chip as one digital top (team to confirm). If agreed, the CCU hands over RTL and a schematic, and APR happens on the digital top."
    }
  },
  "changed": [
    {
      "zh": "10/26：恢復 raw256 → Group MUX128 → 16×8-bit CCU；其他新介面保留。",
      "en": "10/26: restore raw256 → Group MUX128 → 16×8-bit CCU; preserve compatible newer interfaces."
    },
    {
      "zh": "10/29（Ana）：11-ccu 圖的加法樹改成 8 → 12 bit、S[11:0]、12 → 32；CIM 總圖的 CCU 補上 `TEST_SCAN`；網頁的加法樹元件改成 12 bit。",
      "en": "10/29 (Ana): 11-ccu drawing: adder tree 8 → 12 bits, S[11:0], 12 → 32; full CIM diagram: `TEST_SCAN` added at the CCU; site adder-tree widget: 12 bits."
    },
    {
      "zh": "10/29（Ana）：RTL 驗證完成：同步 reset（照團隊規格）、加法樹 12 bit、input min delay 0.05 ns；RTL 和合成後模擬 PASS，反向測試抓得到錯，5 ns 合成沒有違規。",
      "en": "10/29 (Ana): RTL verified: synchronous reset (team spec), 12-bit adder tree, input min delay 0.05 ns; RTL and post-synthesis simulation PASS, negative tests catch errors, no violations at 5 ns."
    },
    {
      "zh": "10/30（Ana）：APR 完成：Innovus 5 ns，setup +0.007 ns、hold +0.018 ns，0 條違規；DRC、連線檢查乾淨；APR 後模擬 PASS。",
      "en": "10/30 (Ana): APR done: Innovus at 5 ns, setup +0.007 ns, hold +0.018 ns, 0 violations; DRC and connectivity clean; post-APR simulation PASS."
    },
    {
      "zh": "10/31（Ana）：匯入 Virtuoso（Verilog-In 產生 schematic、Stream-In 匯入 GDS）。Calibre DRC 0 個錯（區塊層級，密度檢查關閉）；LVS CORRECT：nets 3,212、instances 3,949、ports 172，layout 和 schematic 完全一樣。",
      "en": "10/31 (Ana): imported into Virtuoso (schematic from Verilog-In, layout from GDS Stream-In). Calibre DRC 0 errors (block level, density checks off); LVS CORRECT: 3,212 nets, 3,949 instances, 172 ports, identical in layout and schematic."
    },
    {
      "zh": "11/08（Ana）：補 SS（0.9 V、125 °C）、TT（1.0 V、25 °C）、FF（1.1 V、0 °C）三個 corner 的 setup、hold、DRV、功耗。TT／FF 的 max_transition 上限比 SS 嚴，`RST_N`、`ccu_first` 各接約 32 個 gate 而超過 → 用同一份 SDC 做 ECO，工具加了 2 顆 CKBD1 分擔負載。ECO 後三個 corner 的 DRV 都是 0；SS setup +0.007 → +0.006 ns，FF hold +0.018 ns 不變。APR 後模擬 PASS；Calibre DRC 0、LVS CORRECT（nets 3,214、instances 3,951、ports 172）。ECO 前的資料庫保留，可以退回。 前因後果和 ECO 的意思見細節表「11/08 改版」。",
      "en": "11/08 (Ana): added three corners, SS (0.9 V, 125 °C), TT (1.0 V, 25 °C) and FF (1.1 V, 0 °C): setup, hold, DRV and power. The TT/FF libraries have a tighter max_transition than SS, and `RST_N` and `ccu_first` (about 32 gates each) went over it, so an ECO with the same SDC added 2 CKBD1 cells to split the load. After the ECO, DRV is 0 in all three corners; SS setup +0.007 → +0.006 ns; FF hold +0.018 ns unchanged. Post-APR simulation PASS; Calibre DRC 0, LVS CORRECT (3,214 nets, 3,951 instances, 172 ports). The pre-ECO database is kept for rollback. Background and what an ECO is: see the \"11/08 update\" table."
    },
    {
      "zh": "11/08（Ana）：和 07 CIM interface 合成同一塊 `ccu_ci`（`rtl/ccu_ci.v`）。DC：4,023 µm²、191 個正反器，動態功耗 218 µW，比 CCU 單獨（249 µW）低 12%；最差路徑不再從 `ci_prod_data` 開始。整條路徑 488 個 dot product 在 RTL 和合成後都 0 錯。數字見 07 頁。",
      "en": "11/08 (Ana): synthesized as one block with the 07 CIM interface, `ccu_ci` (`rtl/ccu_ci.v`). DC: 4,023 µm², 191 flip-flops, 218 µW dynamic power, 12% below the CCU alone (249 µW); the worst path no longer starts at `ci_prod_data`. 488 dot products through the whole path: 0 errors in RTL and post-synthesis. Numbers on the 07 page."
    },
    {
      "zh": "11/09（Ana）：`ccu_ci`（07 + CCU）做完 APR 和 signoff：88.2 × 87.6 µm、260 個接腳、std cell 4,479 µm²；三個 corner 的 setup、hold 都 ≥ 0，DRV 0；ECO 只加 89 µm²（+2.0%）；APR 後模擬 488 個 dot product 0 錯；Calibre DRC 0、LVS CORRECT（ports 262、nets 4,039）。和 07、CCU 分開做的比較表在 07 頁。",
      "en": "11/09 (Ana): `ccu_ci` (07 + CCU) finished APR and signoff: 88.2 × 87.6 µm, 260 pins, std cell 4,479 µm²; setup and hold ≥ 0 at all three corners, DRV 0; the ECO added only 89 µm² (+2.0%); post-APR simulation 488 dot products, 0 errors; Calibre DRC 0, LVS CORRECT (ports 262, nets 4,039). The comparison with 07 and the CCU done separately is on the 07 page."
    },
    {
      "zh": "11/11（Ana）：`ccu_ci` 改寫成 digital top 的根據，不再寫成「上晶片的版本」：區塊切開做，邊界要付接腳、時序預算和 hold buffer 的代價；全部數位電路一起合成、APR 就沒有這些邊界。CCU 的資料進出都經過 07，控制直接來自 03（和新的方塊圖一致）。",
      "en": "11/11 (Ana): `ccu_ci` is now presented as the case for a digital top, not as the chip version: cutting blocks apart costs pins, timing budget and hold buffers at every boundary, and synthesizing and placing and routing all digital logic together removes those boundaries. The CCU’s data goes in and out through 07 and its controls come straight from 03 (matching the new block diagram)."
    }
  ],
  "name": {
    "zh": "11 CCU · 16 × 8-bit adder tree",
    "en": "11 CCU · 16 × 8-bit adder tree"
  },
  "short": {
    "zh": "11 CCU",
    "en": "11 CCU"
  },
  "oneLine": {
    "zh": "Sum sixteen NAND bytes (from the inverting Group MUX); q7 loads A=S, q6..0 update A=2A-S; corrected S32 result=A-4080.",
    "en": "Sum sixteen NAND bytes (from the inverting Group MUX); q7 loads A=S, q6..0 update A=2A-S; corrected S32 result=A-4080."
  },
  "tasks": [
    {
      "zh": "以 Verilog 合成 16×8-bit 加法樹和 ACC32。",
      "en": "Synthesize the sixteen-byte adder tree and ACC32; extend operands before addition.",
      "done": true
    },
    {
      "zh": "每個 dot：q7 到 q0，成功接受一次才更新一次。",
      "en": "Accept q7..q0 exactly once; hold all data and first/sub metadata during stalls.",
      "done": true
    },
    {
      "zh": "C=-4080 只修正一次，不可先反轉 NAND。",
      "en": "Apply C=-4080 once at the output; never pre-invert the NAND inputs.",
      "done": true
    },
    {
      "zh": "驗證隨機/極值、stalls、reset、低/高寫回保持。",
      "en": "Verify independent random/extreme references, stalls/reset and stable corrected low/high writeback.",
      "done": true
    },
    {
      "zh": "檢查 sum→shift/sub→ACC 及 corrected result→CI 的 STA。",
      "en": "Check STA for sum/shift/sub to ACC and corrected-result to CI capture; no frequency claim before characterization.",
      "done": true
    },
    {
      "zh": "三個 corner（SS／TT／FF）的 setup、hold、DRV 都通過。",
      "en": "Pass setup, hold and DRV in all three corners (SS/TT/FF).",
      "done": true
    },
    {
      "zh": "APR 後匯入 Virtuoso，Calibre DRC／LVS 通過。",
      "en": "Import the APR result into Virtuoso; pass Calibre DRC/LVS.",
      "done": true
    },
    {
      "zh": "和 07 一起做 APR、三個 corner、DRC／LVS、匯入（`ccu_ci`）。",
      "en": "APR, three corners, DRC/LVS and import together with block 07 (`ccu_ci`).",
      "done": true
    }
  ],
  "deliver": [
    {
      "zh": "在 branch `ana`：`rtl/ccu.v`、`rtl/ccu_ci.v`、`constraints/ccu_ci.sdc`、`scripts/ccu_ci/`、`scripts/apr/`、`tb/ccu/`、`tb/ccu_ci/`。結果在本頁的「結果」表。",
      "en": "On branch `ana`: `rtl/ccu.v`, `rtl/ccu_ci.v`, `constraints/ccu_ci.sdc`, `scripts/ccu_ci/`, `scripts/apr/`, `tb/ccu/`, `tb/ccu_ci/`. Results are in the \"Results\" table on this page."
    },
    {
      "zh": "介面和範本相同：12 個訊號，名稱、寬度、握手都沒有改。",
      "en": "Ports match the template: 12 signals, with no change to names, widths or handshake."
    },
    {
      "zh": "給晶片 floorplan（11/11：如果改成 digital top，這一條就不需要，CCU 會和其他數位區塊一起擺）：目前的版本是 `ccu_ci`，88.2 × 87.6 µm，照實際大小放（見 Floor plan 的「合併後」）。接腳：左 `m_*` 160 個（往 08）、上 controller／AGU／Fmt／host 和 CCU 控制 64 個、下 `raw_data`／`raw_valid` 33 個（往後處理）、右 `CLK`／`RST_N`／`TEST_SCAN`。",
      "en": "For the chip floorplan (11/11: with a digital top this item goes away; the CCU is placed with the other digital blocks): the current version is `ccu_ci`, 88.2 × 87.6 µm, placed at its real size (see \"After merge\" in the Floor plan). Pins: left `m_*` 160 (to block 08), top controller/AGU/Fmt/host and CCU control 64, bottom `raw_data`/`raw_valid` 33 (to post-processing), right `CLK`/`RST_N`/`TEST_SCAN`."
    }
  ],
  "questions": [
    {
      "zh": "**Jiawei（controller）**：每個 dot 先送 1 個 q7 plane（`ccu_first`=1），再送 7 個 q6～q0 plane（`ccu_sub`=1），兩條永遠相反。送錯時模擬會印 `ERROR ccu`。要不要把兩條合成一條？",
      "en": "**Jiawei (controller)**: each dot is one q7 plane (`ccu_first`=1), then seven q6..q0 planes (`ccu_sub`=1); the two are always opposite. A wrong order prints `ERROR ccu` in simulation. Merge the two into one signal?"
    },
    {
      "zh": "**Jiawei（controller）**：最後一次 `mac_fire` 之後，到 `dot_commit`（最快 E+18）之前，不要拉 `acc_clear` 或 `mac_en`，`ccu_acc` 才會保持不變。`model.js` 目前已經是這樣。",
      "en": "**Jiawei (controller)**: after the last `mac_fire`, keep `acc_clear` and `mac_en` low until `dot_commit` (E+18 at the earliest), so `ccu_acc` stays stable. `model.js` already does this."
    },
    {
      "zh": "**已解決（11/08）**：原本問 Jiawei（CI）的三點——(1) `ci_prod_data` 多久穩定、(2) 先寫 `ccu_acc[15:0]` 再寫 `[31:16]`、(3) 輸出正反器的 clock-to-Q——07 改由 Ana 負責、和 CCU 合成 `ccu_ci` 後都定了：`ci_prod_data` 變成內部線，直接從 07 的 DATA_REG 出來，不用再假設 30%；`cim_if.v` 先低半、再高半。",
      "en": "**Resolved (11/08)**: the three points once asked of Jiawei (CI) — (1) when `ci_prod_data` is stable, (2) writing `ccu_acc[15:0]` before `[31:16]`, (3) the output flops' clock-to-Q — were settled when 07 moved to Ana and was merged with the CCU as `ccu_ci`: `ci_prod_data` is now an internal net straight from 07's DATA_REG, so the 30% assumption is gone, and `cim_if.v` writes the low half before the high half."
    },
    {
      "zh": "**Hans（top／padframe）**：在 top 放一個 reset 同步器（2 顆正反器），`RST_N` 從那裡出來再給各區塊。",
      "en": "**Hans (top/padframe)**: put one reset synchronizer (2 flip-flops) at the top and feed `RST_N` to the blocks from it."
    },
    {
      "zh": "**全隊**：時脈目標？CCU 在 5 ns 合成和 APR 都沒有違規；更短的時脈等掃頻後再回報。",
      "en": "**All**: clock target? The CCU has no violations at 5 ns in synthesis and APR; shorter clocks will be reported after the period sweep."
    },
    {
      "zh": "**Jiawei／Hans**：SDC 假設推 `ccu_first`、`RST_N` 的是 INVD1。ECO 後 CCU 裡 `RST_N` 仍直接接 18 個腳、`ccu_first` 14 個。請告訴我實際的上游 cell 和走線，我再更新 SDC、重跑時序。",
      "en": "**Jiawei/Hans**: the SDC assumes an INVD1 drives `ccu_first` and `RST_N`. After the ECO, `RST_N` still drives 18 pins directly inside the CCU and `ccu_first` 14. Please tell me the real upstream cells and wiring, so I can update the SDC and re-run timing."
    }
  ],
  "tables": [
    {
      "title": {
        "zh": "結果：ccu_ci（07 + CCU 合成一塊，digital top 的小規模驗證），APR + ECO 後（2026-11-09）",
        "en": "Results: ccu_ci (07 + CCU as one block, a small-scale test of the digital top), after APR + ECO (2026-11-09)"
      },
      "figs": [
        {
          "src": "img/ccu-ci-layout-regions.png",
          "clear": true,
          "caption": {
            "zh": "合併版 `ccu_ci` 的 layout（Innovus，APR + ECO 後，88.2 × 87.6 µm）。左邊 `m_*` 160 個接腳（M3）接 08；上面 64 個（M2）接 controller、AGU、Fmt、host 和 CCU 控制；下面 `raw_data[31:0]`、`raw_valid` 33 個（M2）往後處理；右邊 `CLK`、`RST_N`、`TEST_SCAN`。藍色是 07 的 cell、橘色是 CCU 的 cell（Innovus 依每顆 cell 的連線分類，16 × 16 格；07 2,428 µm²、CCU 1,986 µm²）：07 靠近自己的接腳，圍在左、上、下三邊，CCU 的加法樹在中間偏右。白色叉叉是上層金屬的低密度視窗，可以忽略。點圖看原尺寸。",
            "en": "Merged `ccu_ci` layout (Innovus, after APR + ECO, 88.2 × 87.6 µm). Left: `m_*`, 160 pins (M3) to block 08; top: 64 pins (M2) for the controller, AGU, Fmt, host and CCU control; bottom: `raw_data[31:0]`, `raw_valid`, 33 pins (M2) to post-processing; right: `CLK`, `RST_N`, `TEST_SCAN`. Blue = 07 cells, orange = CCU cells (Innovus sorts every cell by what it drives, 16 × 16 tiles; 07 2,428 µm², CCU 1,986 µm²): 07 sits near its own pins on the left, top and bottom, and the CCU adder tree is in the middle-right. The white crosses are low-density windows on the upper metals and can be ignored. Click for full size."
          }
        }
      ],
      "head": [
        {
          "zh": "項目",
          "en": "Item"
        },
        "SS · 0.9 V · 125 °C",
        "TT · 1.0 V · 25 °C",
        "FF · 1.1 V · 0 °C"
      ],
      "rows": [
        [
          {
            "zh": "setup slack",
            "en": "Setup slack"
          },
          "+0.134 ns",
          "+1.112 ns",
          "+1.361 ns"
        ],
        [
          {
            "zh": "最差 setup 路徑",
            "en": "Worst setup path"
          },
          "`ccu_first` → `u_ccu_acc_q_reg_31_/D`",
          "`RST_N` → `mac_fire`",
          "`RST_N` → `mac_fire`"
        ],
        [
          {
            "zh": "hold slack",
            "en": "Hold slack"
          },
          "+0.091 ns",
          "+0.009 ns",
          "+0.000 ns"
        ],
        [
          "DRV",
          "0",
          "0",
          "0"
        ],
        [
          {
            "zh": "功耗",
            "en": "Power"
          },
          "0.636 mW",
          "0.760 mW",
          "1.092 mW"
        ]
      ],
      "note": {
        "zh": "die 88.2 × 87.6 µm、core 76.2 × 75.6 µm；std cell 4,479.1 µm²（合成 4,023.4）、密度 77.75%、線長 25,597 µm；ECO 加 89.3 µm²。功耗是 vectorless，只能看趨勢。DRC 0、LVS CORRECT。和 07、CCU 分開做的比較見 07 頁。",
        "en": "Die 88.2 × 87.6 µm, core 76.2 × 75.6 µm; std cell 4,479.1 µm² (synthesis 4,023.4), density 77.75%, wire length 25,597 µm; the ECO added 89.3 µm². Power is vectorless, so it shows only the trend. DRC 0, LVS CORRECT. The comparison with 07 and the CCU done separately is on the 07 page."
      },
      "open": true
    },
    {
      "title": {
        "zh": "驗證（2026-11-09）",
        "en": "Verification (2026-11-09)"
      },
      "head": [
        {
          "zh": "項目",
          "en": "Item"
        },
        {
          "zh": "結果",
          "en": "Result"
        }
      ],
      "rows": [
        [
          {
            "zh": "CCU 單元",
            "en": "CCU unit"
          },
          {
            "zh": "`tb/ccu/`：RTL、合成後 PASS，10,025 個 dot product，0 錯；故意送錯控制訊號、截短向量檔，兩個都被抓到",
            "en": "`tb/ccu/`: RTL and post-synthesis PASS, 10,025 dot products, 0 errors; a wrong control signal and a cut vector file are both caught"
          }
        ],
        [
          {
            "zh": "ccu_ci 整條",
            "en": "ccu_ci, whole path"
          },
          {
            "zh": "`tb/ccu_ci/`：RTL、合成後、APR + ECO 後 PASS，488 個 dot product，0 錯",
            "en": "`tb/ccu_ci/`: RTL, post-synthesis and post-APR + ECO PASS, 488 dot products, 0 errors"
          }
        ],
        [
          "Calibre",
          {
            "zh": "`AL_1388_final_project` 裡的 `ccu_ci`：DRC 0（區塊層級，密度檢查關閉）；LVS CORRECT，ports 262、nets 4,039",
            "en": "`ccu_ci` in `AL_1388_final_project`: DRC 0 (block level, density checks off); LVS CORRECT, ports 262, nets 4,039"
          }
        ]
      ],
      "note": {
        "zh": "APR 後模擬只檢查功能（零延遲、沒有 SDF）。Calibre 報告留在 EECG（依保密協議不拷出）。",
        "en": "Post-APR simulation checks function only (zero delay, no SDF). The Calibre reports stay on EECG (NDA)."
      }
    },
    {
      "title": {
        "zh": "對應論文：GPCIM 的 CCU（DNN 模式）",
        "en": "Paper: the GPCIM CCU (DNN mode)"
      },
      "figs": [
        {
          "src": "img/ccu-paper-fig8.png",
          "caption": {
            "zh": "論文原圖：JSSC 2025 [1] Fig. 8 上半「CCU in DNN Mode: Adder Trees」。我們的 CCU 對應虛線框裡的加法樹，加上 `<<`（移位）、32b 加法器和 Reg 32b；論文有 4 個（4X），每個 32 × 8b 輸入；我們 1 個，16 × 8b 輸入。",
            "en": "Original figure: JSSC 2025 [1] Fig. 8, top, \"CCU in DNN Mode: Adder Trees\". Our CCU matches the adder tree in the dashed box plus the `<<` shifter, the 32b adder and Reg 32b; the paper has 4 of them (4X), each with 32 × 8b inputs; we have 1, with 16 × 8b inputs."
          }
        }
      ],
      "head": [
        {
          "zh": "項目",
          "en": "Item"
        },
        {
          "zh": "論文",
          "en": "Paper"
        },
        "ccu.v"
      ],
      "rows": [
        [
          {
            "zh": "對應的圖",
            "en": "Figure"
          },
          {
            "zh": "JSSC 2025 [1] Fig. 8 上半（上圖）；同一個電路在 VLSI 2023 [2] Fig. 4 左半有標位寬",
            "en": "JSSC 2025 [1] Fig. 8, top (above); the same circuit with bit widths in VLSI 2023 [2] Fig. 4, left"
          },
          {
            "zh": "11-ccu 圖、`rtl/ccu.v`",
            "en": "11-ccu drawing, `rtl/ccu.v`"
          }
        ],
        [
          {
            "zh": "CCU 數量",
            "en": "Number of CCUs"
          },
          {
            "zh": "4 個（圖上 4X）",
            "en": "4 (4X in the figure)"
          },
          "1"
        ],
        [
          {
            "zh": "每次輸入",
            "en": "Input per plane"
          },
          "32 × 8b",
          {
            "zh": "16 × 8b（128 b）",
            "en": "16 × 8b (128 b)"
          }
        ],
        [
          {
            "zh": "加法樹",
            "en": "Adder tree"
          },
          {
            "zh": "5 層（8b～12b 加法器），和最大 13 bit",
            "en": "5 levels (8b to 12b adders); sum up to 13 bits"
          },
          {
            "zh": "4 層（8b～11b 加法器），和 12 bit（S[11:0]）",
            "en": "4 levels (8b to 11b adders); 12-bit sum S[11:0]"
          }
        ],
        [
          {
            "zh": "累加",
            "en": "Accumulate"
          },
          {
            "zh": "Shifter + 32b 加法器 + 32b 暫存器",
            "en": "Shifter + 32b adder + 32b register"
          },
          {
            "zh": "同樣結構：q7 A = S；q6～q0 A = 2A − S",
            "en": "Same parts: q7 A = S; q6..q0 A = 2A − S"
          }
        ],
        [
          {
            "zh": "論文沒寫的",
            "en": "Not in the paper"
          },
          {
            "zh": "位元順序、正負號處理、修正值、握手、reset、測試模式",
            "en": "Bit order, sign handling, correction, handshake, reset, test mode"
          },
          {
            "zh": "MSB-first；結果 = A − 4080；ready/valid 握手；同步 reset；`TEST_SCAN`",
            "en": "MSB-first; result = A − 4080; ready/valid handshake; synchronous reset; `TEST_SCAN`"
          }
        ],
        [
          {
            "zh": "CPU 模式",
            "en": "CPU mode"
          },
          {
            "zh": "有：加法器重用成 VMul、VBoolean、VShift（多 8.8% 面積）",
            "en": "Yes: adders reused for VMul, VBoolean, VShift (+8.8% area)"
          },
          {
            "zh": "沒有",
            "en": "No"
          }
        ],
        [
          {
            "zh": "全加器",
            "en": "Full adder"
          },
          {
            "zh": "自訂 16T（Fig. 9，比 28T 省 28% 功耗）",
            "en": "Custom 16T (Fig. 9; 28% less power than 28T)"
          },
          {
            "zh": "標準元件合成",
            "en": "Synthesized standard cells"
          }
        ],
        [
          {
            "zh": "不用的邏輯",
            "en": "Unused logic"
          },
          {
            "zh": "Input／clock gating（圖上 Gated Unused Logic）",
            "en": "Input/clock gating (\"Gated Unused Logic\")"
          },
          {
            "zh": "沒有 gating（之後可對 A 暫存器做）",
            "en": "No gating (possible later on the A register)"
          }
        ],
        [
          {
            "zh": "部分和",
            "en": "Partial sums"
          },
          {
            "zh": "可從 DOMEM 讀回再累加",
            "en": "Can be read back from DOMEM and accumulated"
          },
          {
            "zh": "不需要：16 項一次做完",
            "en": "Not needed: 16 terms in one pass"
          }
        ],
        [
          {
            "zh": "時脈",
            "en": "Clock"
          },
          {
            "zh": "量測：DNN 200 MHz，最高 245 MHz",
            "en": "Measured: DNN 200 MHz, max 245 MHz"
          },
          {
            "zh": "200 MHz（5 ns）合成和 APR 都通過；是估計，不是量測，也不是上限",
            "en": "200 MHz (5 ns) passes synthesis and APR; an estimate, not a measurement and not the limit"
          }
        ]
      ],
      "note": {
        "zh": "[1] Y. Ju, Y. Wei, J. Gu, IEEE JSSC, vol. 60, no. 4, 2025。[2] Y. Ju et al., VLSI Symp. 2023。兩篇都在 `docs/paper/`。",
        "en": "[1] Y. Ju, Y. Wei, J. Gu, IEEE JSSC, vol. 60, no. 4, 2025. [2] Y. Ju et al., VLSI Symp. 2023. Both are in `docs/paper/`."
      }
    },
    {
      "title": {
        "zh": "檔案與位置",
        "en": "Files and locations"
      },
      "head": [
        {
          "zh": "repo 檔案",
          "en": "Repo file"
        },
        {
          "zh": "內容",
          "en": "Contents"
        }
      ],
      "rows": [
        [
          "`rtl/ccu.v`",
          {
            "zh": "CCU RTL（同步 reset；內含只在模擬時執行的控制訊號檢查）",
            "en": "CCU RTL (synchronous reset; simulation-only control checks)"
          }
        ],
        [
          "`tb/ccu/testbench.v`, `tb/ccu/ccu_golden.py`",
          {
            "zh": "自我檢查 testbench、Python 參考模型。向量用 seed 1388 產生，每次都一樣，不放 git",
            "en": "Self-checking testbench and Python reference model. Vectors come from seed 1388, are always the same and are not in git"
          }
        ],
        [
          {
            "zh": "`rtl/ccu_ci.v`、`constraints/ccu_ci.sdc`、`scripts/ccu_ci/`",
            "en": "`rtl/ccu_ci.v`, `constraints/ccu_ci.sdc`, `scripts/ccu_ci/`"
          },
          {
            "zh": "07 + CCU 合成一塊：外殼、時序限制、合成腳本",
            "en": "07 + CCU as one block: wrapper, constraints, synthesis scripts"
          }
        ],
        [
          {
            "zh": "`tb/ccu_ci/`",
            "en": "`tb/ccu_ci/`"
          },
          {
            "zh": "合併版 testbench（整個 job，RTL 和合成後共用）",
            "en": "Merged testbench (whole jobs; shared by RTL and post-synthesis)"
          }
        ],
        [
          {
            "zh": "`scripts/apr/`",
            "en": "`scripts/apr/`"
          },
          {
            "zh": "三個 corner 報告（`three_corners.tcl`）、post-route ECO（`eco.tcl`），07 和 `ccu_ci` 共用",
            "en": "Three-corner reports (`three_corners.tcl`) and post-route ECO (`eco.tcl`), shared by 07 and `ccu_ci`"
          }
        ],
        [
          {
            "zh": "`docs/cim-chip-guide/img/ccu-ci-layout-regions.png`、`ccu-paper-fig8.png`",
            "en": "`docs/cim-chip-guide/img/ccu-ci-layout-regions.png`, `ccu-paper-fig8.png`"
          },
          {
            "zh": "本頁的圖：`ccu_ci` 的 layout（接腳、07／CCU 的區域）、論文 Fig. 8",
            "en": "Pictures on this page: the `ccu_ci` layout (pins, 07 / CCU regions) and paper Fig. 8"
          }
        ]
      ],
      "note": {
        "zh": "模擬 log 不放 git（repo 的 `.gitignore` 忽略 `*.log`）。Calibre 報告也不放 git：裡面有 TSMC 規則檔的內容，依保密協議不能拷出 ECE 的電腦；報告留在 EECG 的 `~/CRN65GP/CalibreDRC_ccu_ci_final/`、`~/CRN65GP/CalibreLVS_ccu_ci_final/`，結果記在上面的表。",
        "en": "Simulation logs are not in git (the repo `.gitignore` skips `*.log`). Calibre reports are not in git either: they contain TSMC rule-deck content that may not leave the ECE machines (NDA); they stay on EECG in `~/CRN65GP/CalibreDRC_ccu_ci_final/` and `~/CRN65GP/CalibreLVS_ccu_ci_final/`, and the results are in the tables above."
      }
    }
  ],
  "code": "// ccu.v (verified 2026-10-29): RTL + post-synthesis simulation PASS; DC 5 ns, no violations. Full file with header: rtl/ccu.v\n`timescale 1ns/1ps\n`default_nettype none   // a typo in a net name becomes a compile error\n\nmodule ccu #(\n    // Accumulator width. 20 bits is the verified minimum for 16 x (U8 x S8):\n    // A stays in [-518160, 522240]. 32 matches the paper and the team contract.\n    parameter integer ACC_W = 32\n)(\n    input  wire                CLK,\n    input  wire                RST_N,          // synchronous, active-low (team spec)\n    input  wire                TEST_SCAN,      // 1 = test mode: no arithmetic update\n    input  wire [127:0]        ci_prod_data,   // 16 raw NAND bytes, byte k = ci_prod_data[8k+7:8k]\n    input  wire                ci_prod_valid,  // data valid, held by CI until accepted\n    input  wire                mac_en,         // controller permits an update\n    input  wire                acc_clear,      // synchronous clear of A\n    input  wire                ccu_first,      // plane q7\n    input  wire                ccu_sub,        // planes q6..q0\n    output wire signed [31:0]  ccu_acc,        // corrected result A - 4080\n    output wire                ccu_prod_ready, // CCU can accept this cycle\n    output wire                mac_fire        // accepted: A updates on this clock edge\n);\n\n    localparam integer N_ROWS = 16;\n    localparam integer CORR   = N_ROWS * 255;  // 4080, NAND correction constant\n\n    // ------------------------------------------------------------------\n    // 1. Handshake: one accepted plane = exactly one update of A\n    // ------------------------------------------------------------------\n    wire run = RST_N & ~TEST_SCAN;\n    assign ccu_prod_ready = run & mac_en & ~acc_clear;\n    assign mac_fire       = ci_prod_valid & ccu_prod_ready;\n\n    // ------------------------------------------------------------------\n    // 2. Adder tree, minimum widths (paper Fig. 4 style: 8b->9b->10b->11b->12b)\n    //    Bytes are summed as unsigned raw NAND values; no pre-inversion.\n    // ------------------------------------------------------------------\n    wire [8:0]  l1 [0:7];   // 8 sums,  max  510\n    wire [9:0]  l2 [0:3];   // 4 sums,  max 1020\n    wire [10:0] l3 [0:1];   // 2 sums,  max 2040\n    wire [11:0] sum_s;      // 1 sum,   max 4080\n\n    genvar i;\n    generate\n        for (i = 0; i < 8; i = i + 1) begin : g_l1\n            assign l1[i] = {1'b0, ci_prod_data[16*i +: 8]} + {1'b0, ci_prod_data[16*i+8 +: 8]};\n        end\n        for (i = 0; i < 4; i = i + 1) begin : g_l2\n            assign l2[i] = {1'b0, l1[2*i]} + {1'b0, l1[2*i+1]};\n        end\n        for (i = 0; i < 2; i = i + 1) begin : g_l3\n            assign l3[i] = {1'b0, l2[2*i]} + {1'b0, l2[2*i+1]};\n        end\n    endgenerate\n    assign sum_s = {1'b0, l3[0]} + {1'b0, l3[1]};\n\n    // ------------------------------------------------------------------\n    // 3. MSB-first shift accumulation (paper: shifter + adder + register)\n    // ------------------------------------------------------------------\n    wire signed [ACC_W-1:0] s_ext  = $signed({{(ACC_W-12){1'b0}}, sum_s});\n    wire signed [ACC_W-1:0] s_term = ccu_sub ? -s_ext : s_ext;\n    reg  signed [ACC_W-1:0] acc_q;\n    wire signed [ACC_W-1:0] acc_d  = ccu_first ? s_term : ((acc_q <<< 1) + s_term);\n\n    // Synchronous active-low reset (team spec): A clears at the next rising\n    // edge of CLK. The directive below tells Design Compiler that RST_N is a\n    // synchronous reset, so it keeps the reset gate right at each flop's D\n    // input instead of mixing it into the adder logic.\n    // synopsys sync_set_reset \"RST_N\"\n    always @(posedge CLK) begin\n        if (!RST_N) begin\n            acc_q <= 0;\n        end else if (!TEST_SCAN) begin\n            if (acc_clear)     acc_q <= 0;\n            else if (mac_fire) acc_q <= acc_d;\n            // otherwise hold: stalls, the two DOMEM writebacks, idle\n        end\n    end\n\n    // ------------------------------------------------------------------\n    // 4. Correction, applied once at the output (combinational).\n    //    acc_q and CORR are signed, so acc_q is sign-extended to 32 bits.\n    // ------------------------------------------------------------------\n    assign ccu_acc = acc_q - CORR;\n\n    // ------------------------------------------------------------------\n    // 5. Simulation-only checks (ignored by Design Compiler)\n    //    a) ACC_W range.\n    //    b) Controller contract, checked on every accepted plane:\n    //       - ccu_first and ccu_sub are opposite (never both 1 or both 0);\n    //       - a dot is one ccu_first plane (q7) followed by seven ccu_sub\n    //         planes (q6..q0); a reset or acc_clear starts a new dot.\n    //       A broken controller makes the CCU compute a wrong result with\n    //       no other sign, so these checks print \"ERROR ccu ...\" in any\n    //       testbench, including integration tests with the real controller.\n    // ------------------------------------------------------------------\n    // synopsys translate_off\n    initial begin\n        if (ACC_W < 20 || ACC_W > 32)\n            $display(\"ERROR ccu: ACC_W=%0d is outside the safe range 20..32\", ACC_W);\n    end\n\n    integer chk_plane;      // planes accepted so far in the current dot\n    initial chk_plane = 0;\n    always @(posedge CLK) begin\n        if (RST_N !== 1'b1 || (acc_clear === 1'b1 && TEST_SCAN === 1'b0)) begin\n            chk_plane = 0;\n        end else if (mac_fire === 1'b1) begin\n            if (ccu_first === ccu_sub)\n                $display(\"ERROR ccu %0t: ccu_first=%b and ccu_sub=%b must be opposite\",\n                         $time, ccu_first, ccu_sub);\n            if (ccu_first === 1'b1) begin\n                if (chk_plane != 0 && chk_plane != 8)\n                    $display(\"ERROR ccu %0t: new q7 plane after only %0d planes of the last dot\",\n                             $time, chk_plane);\n                chk_plane = 1;\n            end else begin\n                if (chk_plane == 0 || chk_plane >= 8)\n                    $display(\"ERROR ccu %0t: q6..q0 plane without a q7 plane first (plane %0d of the dot)\",\n                             $time, chk_plane + 1);\n                chk_plane = chk_plane + 1;\n            end\n        end\n    end\n    // synopsys translate_on\n\nendmodule\n\n`default_nettype wire",
  "about": [
    {
      "zh": "8 次 accepted plane update / dot；64 次 / job；MAC_COUNT 仍為128 scalar MAC。",
      "en": "Eight accepted plane updates per dot; 64 per job; MAC_COUNT remains 128 scalar MACs."
    },
    {
      "zh": "ccu_acc 是 A-4080 的組合輸出，最後一次更新後才可寫回。",
      "en": "ccu_acc is the combinational corrected A-4080 output; writeback begins no earlier than the cycle after the final update. Hold A through both writes."
    },
    {
      "zh": "Reset 是同步、低電位有效（團隊規格）。DC 指令 sync_set_reset 讓 `RST_N` 直接接到 DFKCNQD1 的 CN 腳。",
      "en": "Reset is synchronous active-low (team spec). The DC directive sync_set_reset maps `RST_N` straight to the CN pin of DFKCNQD1."
    },
    {
      "zh": "`ccu.v` 內建只在模擬時執行的檢查：每次 `mac_fire` 時 `ccu_first`／`ccu_sub` 要互補，而且 q7 先、再 7 個 q6～q0；違規會印 `ERROR ccu`，和 controller 整合模擬時也會自動檢查。",
      "en": "`ccu.v` has simulation-only checks: on every `mac_fire`, `ccu_first`/`ccu_sub` must be opposite and the order must be q7 then seven q6..q0 planes; a violation prints `ERROR ccu`, also in integration tests with the controller."
    },
    {
      "zh": "寫回：最後一次 `mac_fire` 在 E；CI 一次只做一筆交易，照 `model.js` 最短 phase，低半字請求 E+1、高半字請求 E+10、`dot_commit` E+18。`ccu_acc` 保持到 `dot_commit`。",
      "en": "Writeback: last `mac_fire` at E; CI does one transaction at a time, so with the shortest phases in `model.js` the low-half request is at E+1, the high-half request at E+10 and `dot_commit` at E+18. `ccu_acc` holds until `dot_commit`."
    }
  ],
  "widgets": [
    "ccu-math",
    "stepper"
  ],
  "signals": [
    {
      "name": "ccu_acc",
      "w": "32",
      "from": "ccu",
      "to": "cim-interface",
      "zh": "修正後的結果 A-4080；成對寫入期間保持。",
      "en": "Corrected result A-4080; stable through paired writeback."
    },
    {
      "name": "ccu_prod_ready / mac_fire",
      "w": "1 / 1",
      "from": "ccu",
      "to": "controller",
      "zh": "一次成功接受更新一次。",
      "en": "One arithmetic update per accepted successful response."
    }
  ],
  "params": {}
});
