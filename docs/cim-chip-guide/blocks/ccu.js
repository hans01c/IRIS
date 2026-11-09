// 2026-11-09: laid out with the CIM interface as one block (ccu_ci): three corners, ECO, DRC 0, LVS CORRECT.
CIM.block({
  "id": "ccu",
  "owner": [
    "ana"
  ],
  "kind": "rtl",
  "stage": "verify",
  "updated": "2026-11-09",
  "ref": {
    "no": "11",
    "diagram": "arch/11-ccu.svg",
    "src": "docs/architecture/11-ccu/",
    "status": {
      "zh": "11/09：上晶片的版本是和 07 CIM interface 合成的一塊 `ccu_ci`：APR、三個 corner、ECO、APR 後模擬都過，Calibre DRC 0、LVS CORRECT。CCU 單獨的版本（11/08，DRC 0、LVS CORRECT）留著做比較。",
      "en": "11/09: the version on the chip is one block with the 07 CIM interface, `ccu_ci`: APR, three corners, ECO and post-APR simulation pass, Calibre DRC 0, LVS CORRECT. The CCU-alone version (11/08, DRC 0, LVS CORRECT) is kept for comparison."
    }
  },
  "changed": [
    {
      "zh": "11/09（Ana）：`ccu_ci`（07 + CCU）做完 APR 和 signoff：88.2 × 87.6 µm、260 個接腳、std cell 4,479 µm²；三個 corner 的 setup、hold 都 ≥ 0，DRV 0；ECO 只加 89 µm²（+2.0%）；APR 後模擬 488 個 dot product 0 錯；Calibre DRC 0、LVS CORRECT（ports 262、nets 4,039）。和 07、CCU 分開做的比較表在 07 頁。",
      "en": "11/09 (Ana): `ccu_ci` (07 + CCU) finished APR and signoff: 88.2 × 87.6 µm, 260 pins, std cell 4,479 µm²; setup and hold ≥ 0 at all three corners, DRV 0; the ECO added only 89 µm² (+2.0%); post-APR simulation 488 dot products, 0 errors; Calibre DRC 0, LVS CORRECT (ports 262, nets 4,039). The comparison with 07 and the CCU done separately is on the 07 page."
    },
    {
      "zh": "11/08（Ana）：和 07 CIM interface 合成同一塊 `ccu_ci`（`rtl/ccu_ci.v`）。DC：4,023 µm²、191 個正反器，動態功耗 218 µW，比 CCU 單獨（249 µW）低 12%；最差路徑不再從 `ci_prod_data` 開始。整條路徑 488 個 dot product 在 RTL 和合成後都 0 錯。數字見 07 頁。",
      "en": "11/08 (Ana): synthesized as one block with the 07 CIM interface, `ccu_ci` (`rtl/ccu_ci.v`). DC: 4,023 µm², 191 flip-flops, 218 µW dynamic power, 12% below the CCU alone (249 µW); the worst path no longer starts at `ci_prod_data`. 488 dot products through the whole path: 0 errors in RTL and post-synthesis. Numbers on the 07 page."
    },
    {
      "zh": "11/08（Ana）：補 SS（0.9 V、125 °C）、TT（1.0 V、25 °C）、FF（1.1 V、0 °C）三個 corner 的 setup、hold、DRV、功耗。TT／FF 的 max_transition 上限比 SS 嚴，`RST_N`、`ccu_first` 各接約 32 個 gate 而超過 → 用同一份 SDC 做 ECO，工具加了 2 顆 CKBD1 分擔負載。ECO 後三個 corner 的 DRV 都是 0；SS setup +0.007 → +0.006 ns，FF hold +0.018 ns 不變。APR 後模擬 PASS；Calibre DRC 0、LVS CORRECT（nets 3,214、instances 3,951、ports 172）。ECO 前的資料庫保留，可以退回。 前因後果和 ECO 的意思見細節表「11/08 改版」。",
      "en": "11/08 (Ana): added three corners, SS (0.9 V, 125 °C), TT (1.0 V, 25 °C) and FF (1.1 V, 0 °C): setup, hold, DRV and power. The TT/FF libraries have a tighter max_transition than SS, and `RST_N` and `ccu_first` (about 32 gates each) went over it, so an ECO with the same SDC added 2 CKBD1 cells to split the load. After the ECO, DRV is 0 in all three corners; SS setup +0.007 → +0.006 ns; FF hold +0.018 ns unchanged. Post-APR simulation PASS; Calibre DRC 0, LVS CORRECT (3,214 nets, 3,951 instances, 172 ports). The pre-ECO database is kept for rollback. Background and what an ECO is: see the \"11/08 update\" table."
    },
    {
      "zh": "10/31（Ana）：匯入 Virtuoso（Verilog-In 產生 schematic、Stream-In 匯入 GDS）。Calibre DRC 0 個錯（區塊層級，密度檢查關閉）；LVS CORRECT：nets 3,212、instances 3,949、ports 172，layout 和 schematic 完全一樣。",
      "en": "10/31 (Ana): imported into Virtuoso (schematic from Verilog-In, layout from GDS Stream-In). Calibre DRC 0 errors (block level, density checks off); LVS CORRECT: 3,212 nets, 3,949 instances, 172 ports, identical in layout and schematic."
    },
    {
      "zh": "10/30（Ana）：APR 完成：Innovus 5 ns，setup +0.007 ns、hold +0.018 ns，0 條違規；DRC、連線檢查乾淨；APR 後模擬 PASS。",
      "en": "10/30 (Ana): APR done: Innovus at 5 ns, setup +0.007 ns, hold +0.018 ns, 0 violations; DRC and connectivity clean; post-APR simulation PASS."
    },
    {
      "zh": "10/29（Ana）：RTL 驗證完成：同步 reset（照團隊規格）、加法樹 12 bit、input min delay 0.05 ns；RTL 和合成後模擬 PASS，反向測試抓得到錯，5 ns 合成沒有違規。",
      "en": "10/29 (Ana): RTL verified: synchronous reset (team spec), 12-bit adder tree, input min delay 0.05 ns; RTL and post-synthesis simulation PASS, negative tests catch errors, no violations at 5 ns."
    },
    {
      "zh": "10/29（Ana）：11-ccu 圖的加法樹改成 8 → 12 bit、S[11:0]、12 → 32；CIM 總圖的 CCU 補上 `TEST_SCAN`；網頁的加法樹元件改成 12 bit。",
      "en": "10/29 (Ana): 11-ccu drawing: adder tree 8 → 12 bits, S[11:0], 12 → 32; full CIM diagram: `TEST_SCAN` added at the CCU; site adder-tree widget: 12 bits."
    },
    {
      "zh": "10/26：恢復 raw256 → Group MUX128 → 16×8-bit CCU；其他新介面保留。",
      "en": "10/26: restore raw256 → Group MUX128 → 16×8-bit CCU; preserve compatible newer interfaces."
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
      "zh": "在 branch `ana`：`rtl/ccu.v`、`tb/ccu/`、`constraints/ccu.sdc`、`scripts/ccu/`、`reports/ccu/`。說明和結果在本頁的細節表。",
      "en": "On branch `ana`: `rtl/ccu.v`, `tb/ccu/`, `constraints/ccu.sdc`, `scripts/ccu/`, `reports/ccu/`. Notes and results are in the detail tables on this page."
    },
    {
      "zh": "介面和範本相同：12 個訊號，名稱、寬度、握手都沒有改。",
      "en": "Ports match the template: 12 signals, with no change to names, widths or handshake."
    },
    {
      "zh": "給晶片 floorplan：上晶片的是 `ccu_ci`，88.2 × 87.6 µm（使用率 0.70；放進 floorplan 時可以改長寬比，例如約 79 × 98 µm）。接腳：左 `m_*` 160 個（往 08）、上 controller／AGU／Fmt／host 和 CCU 控制 64 個、下 `raw_data`／`raw_valid` 33 個（往後處理）、右 `CLK`／`RST_N`／`TEST_SCAN`。CCU 單獨的 79.0 × 78.6 µm 只做比較。",
      "en": "For the chip floorplan: the chip uses `ccu_ci`, 88.2 × 87.6 µm (utilization 0.70; the aspect ratio can change to fit the floorplan, for example about 79 × 98 µm). Pins: left `m_*` 160 (to block 08), top controller/AGU/Fmt/host and CCU control 64, bottom `raw_data`/`raw_valid` 33 (to post-processing), right `CLK`/`RST_N`/`TEST_SCAN`. The CCU-alone 79.0 × 78.6 µm is only for comparison."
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
      "zh": "**Jiawei（CI）**：(1) `ci_prod_data` 在 clock 之後多久穩定（取代目前暫定的 30%）；APR 後最緊的路徑就是從 `ci_prod_data` 進來的，CCU 內部還有約 1.9 ns 餘裕；(2) 先寫 `ccu_acc[15:0]`、再寫 `ccu_acc[31:16]`；(3) 輸出正反器最快的 clock-to-Q 不要小於 0.05 ns。",
      "en": "**Jiawei (CI)**: (1) how long after the clock `ci_prod_data` is stable (to replace the 30% placeholder); after APR the tightest path starts at `ci_prod_data`, while paths inside the CCU have about 1.9 ns to spare; (2) write `ccu_acc[15:0]` first, then `ccu_acc[31:16]`; (3) the fastest clock-to-Q of the output flops should not be below 0.05 ns."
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
        "zh": "11/08 改版：前因後果（corner 檢查與 ECO）",
        "en": "11/08 update: why and how (corner checks and the ECO)"
      },
      "head": [
        {
          "zh": "項目",
          "en": "Item"
        },
        {
          "zh": "說明",
          "en": "Details"
        }
      ],
      "rows": [
        [
          {
            "zh": "起因",
            "en": "Why"
          },
          {
            "zh": "原本的 flow 只在 SS 檢查 setup 和 DRV、在 FF 檢查 hold，TT 沒有報告。為了和 Group MUX 一樣有完整的 corner 表，用同一個資料庫、同一份 SDC，把 SS／TT／FF 三個 view 都打開重新檢查。",
            "en": "The original flow checked setup and DRV only at SS and hold only at FF, with no TT report. To get a full corner table like the Group MUX, all three views (SS/TT/FF) were turned on and checked again, on the same database with the same SDC."
          }
        ],
        [
          {
            "zh": "發現",
            "en": "Finding"
          },
          {
            "zh": "時序三個 corner 都通過，但 TT、FF 出現 max_transition 違規：`RST_N`、`ccu_first` 兩條輸入各接約 32 個 gate，SDC 假設推它們的是一顆 INVD1，上升邊 0.58／0.48 ns，超過 TT／FF lib 的上限 0.372 ns。SS 的上限比較寬，所以 10/30 只看 SS 時沒抓到。功能和時序都沒有失敗，但 DRV 是 lib 的設計規則，每個 corner 都要乾淨。",
            "en": "Timing passed in all three corners, but TT and FF showed max_transition violations: the inputs `RST_N` and `ccu_first` each drive about 32 gates, the SDC assumes an INVD1 drives them, and their rising edges took 0.58 / 0.48 ns, over the TT/FF limit of 0.372 ns. The SS limit is looser, so the SS-only check on 10/30 missed it. Function and timing did not fail, but DRV is a library design rule and must be clean in every corner."
          }
        ],
        [
          {
            "zh": "ECO 是什麼",
            "en": "What an ECO is"
          },
          {
            "zh": "ECO（Engineering Change Order）＝在已經擺好、繞好線的設計上做小範圍修改，只動需要改的地方，不重跑整個 flow。好處：其他 cell 和走線維持原樣，已經驗證過的時序幾乎不變；代價：改完仍要重新檢查時序、DRC／LVS 和模擬。業界在 tape-out 前修小問題通常用 ECO。",
            "en": "An ECO (Engineering Change Order) is a small, local change to a design that is already placed and routed: only what needs to change is touched, and the full flow is not re-run. The other cells and wires stay as they are, so the verified timing barely moves; the cost is that timing, DRC/LVS and simulation must still be checked again. Industry usually fixes small problems before tape-out this way."
          }
        ],
        [
          {
            "zh": "做法",
            "en": "What was done"
          },
          {
            "zh": "從 signoff 資料庫開始，三個 view 都打開，執行 `optDesign -postRoute -drv`（只修 DRV）：拿掉 filler → 加 buffer、局部繞線 → 放回 filler。工具加了 2 顆 CKBD1，把兩條線的負載各分一半。存成新的資料庫 `signoff_eco`，原本的保留。",
            "en": "Starting from the signoff database with all three views on, `optDesign -postRoute -drv` (DRV fixing only): remove fillers → add buffers and route locally → put fillers back. The tool added 2 CKBD1 cells, each taking about half the load of one net. Saved as a new database, `signoff_eco`; the original is kept."
          }
        ],
        [
          {
            "zh": "檢查",
            "en": "Checks"
          },
          {
            "zh": "前後用同一組指令比較：max_tran 2 → 0；SS setup +0.007 → +0.006 ns（最緊那條不經過新 buffer，只差 1 ps）；FF hold +0.018 ns 不變；從 `RST_N` 出發的 hold +0.116 → +0.060 ns（邊緣變快、hold 變緊，仍為正）。APR 後模擬 PASS；Calibre DRC 0、LVS CORRECT。",
            "en": "Before and after compared with the same commands: max_tran 2 → 0; SS setup +0.007 → +0.006 ns (the tightest path does not pass through the new buffers; 1 ps change); FF hold +0.018 ns unchanged; hold from `RST_N` +0.116 → +0.060 ns (faster edge, tighter hold, still positive). Post-APR simulation PASS; Calibre DRC 0, LVS CORRECT."
          }
        ],
        [
          {
            "zh": "還要注意",
            "en": "Still open"
          },
          {
            "zh": "SDC 裡的 INVD1 只是假設；ECO 後 CCU 裡 `RST_N` 仍直接接 18 個腳、`ccu_first` 14 個。上游確定後要更新 SDC、重跑時序。之後如果重跑 APR，flow 也要改成三個 view 都檢查。",
            "en": "The INVD1 in the SDC is only an assumption; after the ECO, `RST_N` still drives 18 pins directly inside the CCU and `ccu_first` 14. Once the upstream cells are known, update the SDC and re-run timing. If APR is re-run later, the flow should check all three views too."
          }
        ]
      ]
    },
    {
      "title": {
        "zh": "結果（2026-11-08）",
        "en": "Results (2026-11-08)"
      },
      "figs": [
        {
          "src": "img/ccu-layout-pins.png",
          "clear": true,
          "caption": {
            "zh": "APR 後的 CCU layout（Innovus 截圖）。上緣 `ci_prod_data[127:0]`：128 條輸入（M2）；下緣 `ccu_acc[31:0]`：32 條輸出（M2）；右緣：10 條控制訊號（M3）。白色叉叉是上層金屬的低密度視窗，課程說可以忽略。點圖看原尺寸。",
            "en": "CCU layout after APR (Innovus screenshot). Top edge `ci_prod_data[127:0]`: 128 inputs (M2); bottom edge `ccu_acc[31:0]`: 32 outputs (M2); right edge: 10 control signals (M3). The white crosses are low-density windows on the upper metals, which the course says to ignore. Click for full size."
          }
        }
      ],
      "head": [
        {
          "zh": "項目",
          "en": "Item"
        },
        {
          "zh": "合成（DC，5 ns）",
          "en": "Synthesis (DC, 5 ns)"
        },
        {
          "zh": "APR + ECO 後（Innovus，5 ns）",
          "en": "After APR + ECO (Innovus, 5 ns)"
        }
      ],
      "rows": [
        [
          {
            "zh": "模擬",
            "en": "Simulation"
          },
          {
            "zh": "RTL、合成後 PASS（10,025 個 dot，0 個錯）",
            "en": "RTL and post-synthesis PASS (10,025 dots, 0 errors)"
          },
          {
            "zh": "APR 後 PASS（ECO 版也重跑：10,025 個 dot，0 個錯）",
            "en": "Post-APR PASS (rerun on the ECO version: 10,025 dots, 0 errors)"
          }
        ],
        [
          {
            "zh": "反向測試",
            "en": "Negative tests"
          },
          {
            "zh": "故意送錯控制訊號、截短向量檔，兩個都被抓到（只對 RTL）",
            "en": "A wrong control order and a cut vector file are both caught (RTL only)"
          },
          "—"
        ],
        [
          "Setup",
          {
            "zh": "0.00 ns，沒有違規；最緊：`ci_prod_data[33]` → `acc_q_reg[31]`，4.83 ns 到達",
            "en": "0.00 ns, no violations; tightest: `ci_prod_data[33]` → `acc_q_reg[31]`, arrives at 4.83 ns"
          },
          {
            "zh": "+0.006 ns（SS），0 條違規；最緊：`ci_prod_data[81]` → `acc_q_reg_31_`；CCU 內部（reg2reg）+1.916 ns；三個 corner 見下一張表",
            "en": "+0.006 ns (SS), 0 violations; tightest: `ci_prod_data[81]` → `acc_q_reg_31_`; inside the CCU (reg2reg) +1.916 ns; all three corners in the next table"
          }
        ],
        [
          "Hold",
          {
            "zh": "+0.01 ns；從輸入出發 +0.03 ns",
            "en": "+0.01 ns; from inputs +0.03 ns"
          },
          {
            "zh": "+0.018 ns（FF）；沒有插 hold buffer",
            "en": "+0.018 ns (FF); no hold buffers added"
          }
        ],
        [
          {
            "zh": "面積",
            "en": "Area"
          },
          {
            "zh": "3,122.64 µm²、633 個 cell（32 × DFKCNQD1）",
            "en": "3,122.64 µm², 633 cells (32 × DFKCNQD1)"
          },
          {
            "zh": "block 79.0 × 78.6 µm（0.0062 mm²）；cell 3,178.8 µm²、670 個（ECO 前），ECO 加 2 顆 CKBD1；使用率 71.2% → 71.3%",
            "en": "block 79.0 × 78.6 µm (0.0062 mm²); cells 3,178.8 µm², 670 (before the ECO), plus 2 × CKBD1 from the ECO; utilization 71.2% → 71.3%"
          }
        ],
        [
          {
            "zh": "時脈",
            "en": "Clock"
          },
          {
            "zh": "理想時脈，uncertainty 0.05 ns",
            "en": "Ideal clock, uncertainty 0.05 ns"
          },
          {
            "zh": "`CLK` 直接接 32 顆正反器，skew 0.002 ns，負載 0.049 pF",
            "en": "`CLK` drives the 32 flip-flops directly; skew 0.002 ns; load 0.049 pF"
          }
        ],
        [
          {
            "zh": "功率（只能參考）",
            "en": "Power (rough only)"
          },
          {
            "zh": "0.281 mW（WC 0.9 V，DC 預設切換率）",
            "en": "0.281 mW (WC 0.9 V, DC default activity)"
          },
          {
            "zh": "SS 0.379、TT 0.441、FF 0.659 mW（固定 20% 切換率）",
            "en": "SS 0.379, TT 0.441, FF 0.659 mW (fixed 20% activity)"
          }
        ],
        [
          {
            "zh": "實體檢查（Innovus）",
            "en": "Physical checks (Innovus)"
          },
          "—",
          {
            "zh": "DRC、連線 0 個違規；DRV（max_tran、max_cap）三個 corner 都是 0（ECO 後）；129 個上層金屬低密度視窗（課程說可忽略）",
            "en": "DRC and connectivity: 0 violations; DRV (max_tran, max_cap) 0 in all three corners (after the ECO); 129 low-density windows on upper metals (ignorable per the course)"
          }
        ],
        [
          {
            "zh": "Calibre（Virtuoso）",
            "en": "Calibre (Virtuoso)"
          },
          "—",
          {
            "zh": "DRC 0 個錯（區塊層級，密度檢查關閉）；LVS CORRECT：nets 3,214、instances 3,951、ports 172（170 條訊號 + 2 條電源）；ECO 前是 3,212、3,949",
            "en": "DRC 0 errors (block level, density checks off); LVS CORRECT: 3,214 nets, 3,951 instances, 172 ports (170 signals + 2 power); 3,212 and 3,949 before the ECO"
          }
        ],
        [
          {
            "zh": "下一步",
            "en": "Next"
          },
          "—",
          {
            "zh": "CI 時序和晶片時脈定了之後重跑時序；整合模擬；接進 top 後跑全晶片 DRC（打開密度檢查、加 metal fill）",
            "en": "Re-run timing once the CI timing and the chip clock are fixed; integration simulation; full-chip DRC after the CCU is in the top (density checks on, metal fill added)"
          }
        ]
      ],
      "note": {
        "zh": "5 ns 是工作點，不是頻率宣稱。合成後、APR 後模擬只檢查功能（零延遲、沒有 SDF）。I/O 延遲是暫定值（週期的 30%）；input min delay 0.05 ns 是區塊層級的假設。最後的實體檢查以 Calibre 為準，Innovus 的檢查只當參考；區塊層級的 DRC 關掉密度檢查，因為金屬密度要等整顆晶片加了 metal fill 才有意義。APR log 的 `IMPCTE-290` 應該來自 SDC 的 `set_driving_cell -library`，hold 分析偏保守，之後把 `-library` 拿掉。 ECO 用同一份 SDC（輸入的 driving cell 仍假設 INVD1）。",
        "en": "5 ns is a working point, not a frequency claim. Post-synthesis and post-APR simulation check function only (zero delay, no SDF). I/O delays are placeholders (30% of the period); the 0.05 ns input min delay is a block-level assumption. Calibre, not Innovus, is the final physical check; block-level DRC runs with density checks off, because metal density only means something once the whole chip has metal fill. `IMPCTE-290` in the APR logs most likely comes from `set_driving_cell -library` in the SDC; hold analysis is pessimistic; remove `-library` later. The ECO uses the same SDC (inputs still assume an INVD1 driver)."
      }
    },
    {
      "title": {
        "zh": "三個 corner（2026-11-08，APR + ECO 後）",
        "en": "Three corners (2026-11-08, after APR + ECO)"
      },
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
            "zh": "Lib／RC",
            "en": "Library / RC"
          },
          "tcbn65gpluswc · rc_worst",
          "tcbn65gplustc · rc_typical",
          "tcbn65gplusbc · rc_best"
        ],
        [
          "Setup",
          {
            "zh": "+0.006 ns（`ci_prod_data[81]` → `acc_q_reg_31_`）",
            "en": "+0.006 ns (`ci_prod_data[81]` → `acc_q_reg_31_`)"
          },
          {
            "zh": "+1.347 ns（同一條）",
            "en": "+1.347 ns (same path)"
          },
          {
            "zh": "+1.557 ns（`RST_N` → `mac_fire`）",
            "en": "+1.557 ns (`RST_N` → `mac_fire`)"
          }
        ],
        [
          "Hold",
          {
            "zh": "+0.083 ns（`acc_clear` → `ccu_prod_ready`）",
            "en": "+0.083 ns (`acc_clear` → `ccu_prod_ready`)"
          },
          {
            "zh": "+0.048 ns（`acc_q_reg_2_` → `ccu_acc[2]`）",
            "en": "+0.048 ns (`acc_q_reg_2_` → `ccu_acc[2]`)"
          },
          {
            "zh": "+0.018 ns（同一條）",
            "en": "+0.018 ns (same path)"
          }
        ],
        [
          "DRV",
          "0",
          {
            "zh": "0（ECO 前 2 條 max_tran）",
            "en": "0 (2 max_tran nets before the ECO)"
          },
          {
            "zh": "0（ECO 前 2 條 max_tran）",
            "en": "0 (2 max_tran nets before the ECO)"
          }
        ],
        [
          {
            "zh": "功率",
            "en": "Power"
          },
          "0.379 mW",
          "0.441 mW",
          "0.659 mW"
        ]
      ],
      "note": {
        "zh": "原本的 flow 只在 SS 檢查 setup 和 DRV、在 FF 檢查 hold；這次三個 view 都打開（tt 用 `create_analysis_view` 加上）。三個 corner 和標準元件 lib 一致（wc／tc／bc），Group MUX 也用同樣的 PVT。TT／FF 的 lib max_transition 是 0.372 ns：`RST_N`（33 個負載）上升 0.578 ns、`ccu_first`（31 個）0.477 ns，超過。ECO（`optDesign -postRoute -drv`）加了 2 顆 CKBD1 分擔負載。ECO 前後：SS setup +0.007 → +0.006 ns；從 `RST_N` 到 CN 的 hold +0.116 → +0.060 ns（邊緣變快，hold 變緊）；FF 功率 0.665 → 0.659 mW。功率是 vectorless 估計（20% 切換率），只能參考。",
        "en": "The original flow checked setup and DRV only at SS and hold only at FF; this time all three views are on (tt added with `create_analysis_view`). The three corners match the standard-cell libraries (wc/tc/bc), and the Group MUX uses the same PVT. The TT/FF max_transition is 0.372 ns: `RST_N` (33 loads) rose in 0.578 ns and `ccu_first` (31 loads) in 0.477 ns, over the limit. The ECO (`optDesign -postRoute -drv`) added 2 CKBD1 cells to split the load. Before → after the ECO: SS setup +0.007 → +0.006 ns; hold from `RST_N` to CN +0.116 → +0.060 ns (faster edge, tighter hold); FF power 0.665 → 0.659 mW. Power is a vectorless estimate (20% activity), rough only."
      }
    },
    {
      "title": {
        "zh": "ccu_ci（07 + CCU，上晶片的版本）：APR + ECO 後（2026-11-09）",
        "en": "ccu_ci (07 + CCU, the chip version): after APR + ECO (2026-11-09)"
      },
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
          "`scripts/ccu/rtl.f`",
          {
            "zh": "RTL 檔案清單",
            "en": "RTL file list"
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
          "`constraints/ccu.sdc`",
          {
            "zh": "時序限制：5 ns、I/O 預算 30%（暫定）、input min delay 0.05 ns",
            "en": "Timing constraints: 5 ns, 30% I/O budget (placeholder), input min delay 0.05 ns"
          }
        ],
        [
          "`scripts/ccu/synth.tcl`",
          {
            "zh": "合成腳本（課程的版本，多寫出一份 `ccu_hold_inputs.rpt`）",
            "en": "Synthesis script (the course version, plus one more report: `ccu_hold_inputs.rpt`)"
          }
        ],
        [
          "`scripts/ccu/pin_placement.tcl`",
          {
            "zh": "APR 接腳位置：資料在上、結果在下、控制在右（見「結果」的 layout 圖）",
            "en": "APR pin placement: data on top, results at the bottom, control on the right (see the layout in Results)"
          }
        ],
        [
          "`reports/ccu/*.rpt`",
          {
            "zh": "合成報告：area、constraints、setup、hold、hold_inputs、power",
            "en": "Synthesis reports: area, constraints, setup, hold, hold_inputs, power"
          }
        ],
        [
          "`reports/ccu/apr/`",
          {
            "zh": "APR signoff 報告（10/29，ECO 前）：setup／hold 摘要、最緊路徑（`signoff_all.tarpt`、`signoff_all_hold.tarpt` 的第 1 條）、geometry、connectivity、antenna、時脈 skew",
            "en": "APR signoff reports (10/29, before the ECO): setup/hold summaries, worst paths (path 1 of `signoff_all.tarpt` and `signoff_all_hold.tarpt`), geometry, connectivity, antenna, clock skew"
          }
        ],
        [
          "EECG `~/ccu_work/ccu_flow/apr/`",
          {
            "zh": "ECO：腳本在 `eco/`，前後報告在 `RPT/eco_before/`、`RPT/eco_after/`；ECO 後的資料庫 `DBS/signoff_eco.enc`、`outputs/ccu_eco.gds`、`outputs/ccu_eco_apr.v`（ECO 前的 `signoff.enc`、`ccu.gds` 保留）",
            "en": "ECO: scripts in `eco/`, before/after reports in `RPT/eco_before/` and `RPT/eco_after/`; ECO database `DBS/signoff_eco.enc`, `outputs/ccu_eco.gds`, `outputs/ccu_eco_apr.v` (the pre-ECO `signoff.enc` and `ccu.gds` are kept)"
          }
        ],
        [
          "`docs/cim-chip-guide/img/ccu-*.png`",
          {
            "zh": "本頁的圖：layout（標出接腳）、論文 Fig. 8",
            "en": "Figures on this page: layout with pins, paper Fig. 8"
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
        ]
      ],
      "note": {
        "zh": "模擬 log 不放 git（repo 的 `.gitignore` 忽略 `*.log`）。Calibre 報告也不放 git：裡面有 TSMC 規則檔的內容，依保密協議不能拷出 ECE 的電腦；報告留在 EECG 的 `~/CRN65GP/CalibreDRC_ccu/`、`~/CRN65GP/CalibreLVS_ccu/`，結果記在上面的「結果」表。",
        "en": "Simulation logs are not in git (the repo `.gitignore` ignores `*.log`). Calibre reports are not in git either: they contain TSMC rule-deck content, which the confidentiality agreement keeps on the ECE computers; they stay on EECG in `~/CRN65GP/CalibreDRC_ccu/` and `~/CRN65GP/CalibreLVS_ccu/`, and the results are in the Results table above."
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
