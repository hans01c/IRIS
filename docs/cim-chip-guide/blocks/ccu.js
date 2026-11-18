// 2026-11-18: Cadence cell AL_1388_final_project/ccu (synthesized netlist, used by the top schematic); report page reports/ccu/README.md.
CIM.block({
  "id": "ccu",
  "owner": [
    "ana"
  ],
  "kind": "rtl",
  "stage": "verify",
  "updated": "2026-11-18",
  "ref": {
    "no": "11",
    "diagram": "arch/11-ccu.svg",
    "src": "docs/architecture/11-ccu/",
    "status": {
      "zh": "11/15：CCU 的 RTL 驗證和合成完成（11/13 用和其他數位區塊同一套流程重新合成，netlist 已匯入 Virtuoso 給 top schematic）。晶片用 digital top，CCU 和其他數位區塊一起做 APR。報告頁：`reports/ccu/README.md`。 11/17：Virtuoso 的 cell 在 `AL_1388_final_project/ccu`（合成版 netlist，沒有電源腳），組員可以讀；怎麼加到自己的 cds.lib 見 `reports/cadence_libs/README.md`。",
      "en": "11/15: CCU RTL verification and synthesis are done (re-synthesized on 11/13 with the same flow as the other digital blocks; the netlist is in Virtuoso for the top schematic). The chip uses one digital top, so the CCU is placed and routed with the other digital blocks. Report page: `reports/ccu/README.md`. 11/17: the Virtuoso cell is `AL_1388_final_project/ccu` (synthesized netlist, no power pins), readable by the team; how to add it to your cds.lib: `reports/cadence_libs/README.md`."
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
      "zh": "11/13：照其他數位區塊的流程重新合成（netlist 攤平）：RTL 和合成後模擬 PASS，10,025 個 dot product；整顆數位晶片用這份 netlist 模擬 PASS（755 frames、853 checks）；DC 3,122.64 µm²、setup 0.00 ns（MET）、hold +0.01 ns；匯入 Virtuoso（`AL_ccu`）給 top schematic。",
      "en": "11/13: re-synthesized with the same flow as the other digital blocks (flattened netlist): RTL and post-synthesis simulation PASS, 10,025 dot products; the whole digital chip passes with this netlist (755 frames, 853 checks); DC 3,122.64 µm², setup 0.00 ns (met), hold +0.01 ns; imported into Virtuoso (`AL_ccu`) for the top schematic."
    },
    {
      "zh": "11/15：新增報告頁 `reports/ccu/README.md`；區塊單獨 APR 的檔案拿掉（晶片改用 digital top）。",
      "en": "11/15: report page `reports/ccu/README.md` added; the block-level APR files are removed (the chip uses a digital top)."
    },
    {
      "zh": "11/17：合成版 `ccu` 搬進 `AL_1388_final_project`（舊的私人 library `AL_ccu` 刪掉），top schematic 的 u_ccu 指向這裡。組員在 cds.lib 加一行 DEFINE 就能讀（`reports/cadence_libs/README.md`）。",
      "en": "11/17: the synthesized `ccu` moved into `AL_1388_final_project` (the old private library `AL_ccu` is deleted), and u_ccu in the top schematic points there. Add one DEFINE line to your cds.lib to read it (`reports/cadence_libs/README.md`)."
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
      "zh": "和其他數位區塊一起在 digital top 做 APR、corner、DRC／LVS。",
      "en": "APR, corners and DRC/LVS together with the other digital blocks in the digital top.",
      "done": false
    }
  ],
  "deliver": [
    {
      "zh": "在 branch `ana`：`rtl/ccu.v`、`tb/ccu/`、`constraints/ccu.sdc`、`scripts/ccu/`；報告頁 `reports/ccu/README.md`。",
      "en": "On branch `ana`: `rtl/ccu.v`, `tb/ccu/`, `constraints/ccu.sdc`, `scripts/ccu/`; report page `reports/ccu/README.md`."
    },
    {
      "zh": "介面和範本相同：12 個訊號，名稱、寬度、握手都沒有改。",
      "en": "Ports match the template: 12 signals, with no change to names, widths or handshake."
    },
    {
      "zh": "給晶片 floorplan：晶片用 digital top，CCU 和其他數位區塊一起擺，不需要自己的區塊大小。",
      "en": "For the chip floorplan: the chip uses one digital top, so the CCU is placed with the other digital blocks and needs no block size of its own."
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
      "zh": "**已解決（11/08）**：07 這邊原本待定的三點——(1) `ci_prod_data` 多久穩定、(2) 先寫 `ccu_acc[15:0]` 再寫 `[31:16]`、(3) 輸出正反器的 clock-to-Q——在寫 `cim_if.v` 時都定了：`ci_prod_data` 直接從 07 的 DATA_REG 出來，在 digital top 裡是內部線，不用再假設 30%；`cim_if.v` 先低半、再高半。",
      "en": "**Resolved (11/08)**: the three open points on the 07 side — (1) when `ci_prod_data` is stable, (2) writing `ccu_acc[15:0]` before `[31:16]`, (3) the output flops' clock-to-Q — were settled when `cim_if.v` was written: `ci_prod_data` comes straight from 07's DATA_REG and is an internal net in the digital top, so the 30% assumption is not needed, and `cim_if.v` writes the low half before the high half."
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
        "zh": "驗證（2026-11-13）",
        "en": "Verification (2026-11-13)"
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
            "zh": "合成（11/13，DC，WC，5 ns）",
            "en": "Synthesis (11/13, DC, WC, 5 ns)"
          },
          {
            "zh": "3,122.64 µm²；setup 0.00 ns（MET）；hold +0.01 ns；netlist 匯入 Virtuoso（`AL_ccu`）",
            "en": "3,122.64 µm²; setup 0.00 ns (met); hold +0.01 ns; netlist imported into Virtuoso (`AL_ccu`)"
          }
        ],
        [
          {
            "zh": "整顆數位晶片",
            "en": "Whole digital chip"
          },
          {
            "zh": "用合成後的 CCU netlist（其他區塊用 RTL）：PASS，755 frames、853 checks",
            "en": "With the post-synthesis CCU netlist (other blocks in RTL): PASS, 755 frames, 853 checks"
          }
        ]
      ],
      "note": {
        "zh": "模擬只檢查功能（零延遲、沒有 SDF）。",
        "en": "Simulation checks function only (zero delay, no SDF)."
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
          "`constraints/ccu.sdc`, `scripts/ccu/`",
          {
            "zh": "限制檔和合成腳本（和其他數位區塊同一套流程）",
            "en": "Constraints and synthesis scripts (same flow as the other digital blocks)"
          }
        ],
        [
          "`reports/ccu/README.md`",
          {
            "zh": "報告頁",
            "en": "Report page"
          }
        ],
        [
          "`docs/cim-chip-guide/img/ccu-paper-fig8.png`",
          {
            "zh": "本頁的圖：論文 Fig. 8",
            "en": "Picture on this page: paper Fig. 8"
          }
        ]
      ],
      "note": {
        "zh": "模擬 log 不放 git（repo 的 `.gitignore` 忽略 `*.log`）。Calibre 報告也不放 git（依保密協議留在 EECG）。",
        "en": "Simulation logs are not in git (the repo `.gitignore` skips `*.log`). Calibre reports are not in git either (NDA: they stay on EECG)."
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
