// 2026-10-30: RTL verified (RTL, post-synthesis and post-APR simulation PASS); APR at 5 ns with no violations; Calibre DRC/LVS pending.
CIM.block({
  "id": "ccu",
  "owner": [
    "ana"
  ],
  "kind": "rtl",
  "stage": "verify",
  "updated": "2026-10-30",
  "ref": {
    "no": "11",
    "diagram": "arch/11-ccu.svg",
    "src": "docs/architecture/11-ccu/",
    "status": {
      "zh": "10/30：APR 完成（5 ns；setup、hold 都沒有違規；DRC、連線檢查乾淨；APR 後模擬 PASS）。下一步：匯入 Virtuoso、Calibre DRC／LVS。",
      "en": "10/30: APR done (5 ns; no setup or hold violations; DRC and connectivity clean; post-APR simulation PASS). Next: import into Virtuoso, Calibre DRC/LVS."
    }
  },
  "changed": [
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
    "zh": "Sum sixteen raw NAND bytes; q7 loads A=S, q6..0 update A=2A-S; corrected S32 result=A-4080.",
    "en": "Sum sixteen raw NAND bytes; q7 loads A=S, q6..0 update A=2A-S; corrected S32 result=A-4080."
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
    }
  ],
  "deliver": [
    {
      "zh": "在 branch `ana`：`rtl/ccu.v`、`tb/ccu/`、`constraints/ccu.sdc`、`scripts/ccu/`、`reports/ccu/`。說明、詳細數字和重跑步驟都在本頁的細節表。",
      "en": "On branch `ana`: `rtl/ccu.v`, `tb/ccu/`, `constraints/ccu.sdc`, `scripts/ccu/`, `reports/ccu/`. Notes, detailed numbers and rerun steps are in the detail tables on this page."
    },
    {
      "zh": "介面和範本相同：12 個訊號，名稱、寬度、握手都沒有改。",
      "en": "Ports match the template: 12 signals, with no change to names, widths or handshake."
    },
    {
      "zh": "給晶片 floorplan：block 79.0 × 78.6 µm；`ci_prod_data` 接腳在上緣、`ccu_acc` 在下緣、控制訊號在右緣；`CLK` 接腳直接接 32 顆正反器，負載 0.049 pF。",
      "en": "For the chip floorplan: block 79.0 × 78.6 µm; `ci_prod_data` pins on the top edge, `ccu_acc` on the bottom edge, control signals on the right edge; `CLK` drives the 32 flip-flops directly, load 0.049 pF."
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
      "zh": "**CI（負責人未定）**：(1) `ci_prod_data` 在 clock 之後多久穩定（取代目前暫定的 30%）；APR 後最緊的路徑就是從 `ci_prod_data` 進來的，CCU 內部還有約 1.9 ns 餘裕；(2) 先寫 `ccu_acc[15:0]`、再寫 `ccu_acc[31:16]`；(3) 輸出正反器最快的 clock-to-Q 不要小於 0.05 ns。",
      "en": "**CI (owner TBD)**: (1) how long after the clock `ci_prod_data` is stable (to replace the 30% placeholder); after APR the tightest path starts at `ci_prod_data`, while paths inside the CCU have about 1.9 ns to spare; (2) write `ccu_acc[15:0]` first, then `ccu_acc[31:16]`; (3) the fastest clock-to-Q of the output flops should not be below 0.05 ns."
    },
    {
      "zh": "**Hans（top／padframe）**：在 top 放一個 reset 同步器（2 顆正反器），`RST_N` 從那裡出來再給各區塊。",
      "en": "**Hans (top/padframe)**: put one reset synchronizer (2 flip-flops) at the top and feed `RST_N` to the blocks from it."
    },
    {
      "zh": "**Irene**：10/29 我改了你的 11-ccu 圖（12 bit）和 CIM 總圖（加上 `TEST_SCAN`），請看一下。",
      "en": "**Irene**: on 10/29 I updated your 11-ccu drawing (12 bits) and the full CIM diagram (added `TEST_SCAN`). Please take a look."
    },
    {
      "zh": "**全隊**：時脈目標？CCU 在 5 ns 合成和 APR 都沒有違規；更短的時脈等掃頻後再回報。",
      "en": "**All**: clock target? The CCU has no violations at 5 ns in synthesis and APR; shorter clocks will be reported after the period sweep."
    }
  ],
  "tables": [
    {
      "title": {
        "zh": "結果（2026-10-30）",
        "en": "Results (2026-10-30)"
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
            "zh": "模擬",
            "en": "Simulation"
          },
          {
            "zh": "RTL、合成後、APR 後模擬都 PASS（10,025 個 dot，0 個錯）",
            "en": "RTL, post-synthesis and post-APR simulation PASS (10,025 dots, 0 errors)"
          }
        ],
        [
          {
            "zh": "反向測試",
            "en": "Negative tests"
          },
          {
            "zh": "故意送錯控制訊號、截短向量檔，兩個都被抓到",
            "en": "Wrong control order and a cut vector file are both caught"
          }
        ],
        [
          {
            "zh": "合成（5 ns）",
            "en": "Synthesis (5 ns)"
          },
          {
            "zh": "沒有違規；setup 0.00 ns、hold +0.01 ns",
            "en": "No violations; setup 0.00 ns, hold +0.01 ns"
          }
        ],
        [
          {
            "zh": "APR（5 ns）",
            "en": "APR (5 ns)"
          },
          {
            "zh": "沒有違規；setup +0.007 ns、hold +0.018 ns；DRC、連線檢查乾淨",
            "en": "No violations; setup +0.007 ns, hold +0.018 ns; DRC and connectivity clean"
          }
        ],
        [
          {
            "zh": "面積",
            "en": "Area"
          },
          {
            "zh": "APR 後 block 79.0 × 78.6 µm（0.0062 mm²），cell 3,179 µm²、670 個（合成時 3,123 µm²、633 個）",
            "en": "After APR: block 79.0 × 78.6 µm (0.0062 mm²); cells 3,179 µm², 670 (synthesis: 3,123 µm², 633)"
          }
        ],
        [
          {
            "zh": "還沒做",
            "en": "Not done yet"
          },
          {
            "zh": "匯入 Virtuoso、Calibre DRC／LVS",
            "en": "Import into Virtuoso, Calibre DRC/LVS"
          }
        ]
      ],
      "note": {
        "zh": "細節見下面的「詳細數字」和「怎麼重跑」。5 ns 是工作點，不是頻率宣稱。",
        "en": "Details in \"Detailed numbers\" and \"How to rerun\" below. 5 ns is a working point, not a frequency claim."
      }
    },
    {
      "title": {
        "zh": "詳細數字（合成、APR）",
        "en": "Detailed numbers (synthesis, APR)"
      },
      "head": [
        {
          "zh": "項目",
          "en": "Item"
        },
        {
          "zh": "合成（DC）",
          "en": "Synthesis (DC)"
        },
        {
          "zh": "APR 後（Innovus）",
          "en": "After APR (Innovus)"
        }
      ],
      "rows": [
        [
          {
            "zh": "Setup WNS",
            "en": "Setup WNS"
          },
          {
            "zh": "0.00 ns；`ci_prod_data[33]` → `acc_q_reg[31]`，4.83 ns 到達",
            "en": "0.00 ns; `ci_prod_data[33]` → `acc_q_reg[31]`, arrives at 4.83 ns"
          },
          {
            "zh": "+0.007 ns；`ci_prod_data[81]` → `acc_q_reg_31_`；CCU 內部（reg2reg）+1.913 ns",
            "en": "+0.007 ns; `ci_prod_data[81]` → `acc_q_reg_31_`; inside the CCU (reg2reg) +1.913 ns"
          }
        ],
        [
          {
            "zh": "Hold WNS",
            "en": "Hold WNS"
          },
          {
            "zh": "+0.01 ns；從輸入出發 +0.03 ns",
            "en": "+0.01 ns; from inputs +0.03 ns"
          },
          {
            "zh": "+0.018 ns；沒有插 hold buffer",
            "en": "+0.018 ns; no hold buffers added"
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
            "zh": "cell 3,178.8 µm²、670 個；block 79.0 × 78.6 µm；使用率 71.2%",
            "en": "cells 3,178.8 µm², 670; block 79.0 × 78.6 µm; utilization 71.2%"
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
            "zh": "0.661 mW（最快角落 1.1 V，固定 20% 切換率）",
            "en": "0.661 mW (fast corner 1.1 V, fixed 20% activity)"
          }
        ],
        [
          {
            "zh": "實體檢查",
            "en": "Physical checks"
          },
          "—",
          {
            "zh": "DRC、連線、antenna、DRV 都 0 個違規；129 個上層金屬低密度視窗（課程說可忽略）",
            "en": "DRC, connectivity, antenna and DRV: 0 violations; 129 low-density windows on upper metals (ignorable per the course)"
          }
        ],
        [
          {
            "zh": "模擬",
            "en": "Simulation"
          },
          {
            "zh": "RTL、合成後 PASS；兩個反向測試都抓到錯",
            "en": "RTL and post-synthesis PASS; both negative tests catch errors"
          },
          {
            "zh": "APR 後 PASS",
            "en": "Post-APR PASS"
          }
        ]
      ],
      "note": {
        "zh": "合成後、APR 後模擬只檢查功能（零延遲、沒有 SDF）。I/O 延遲是暫定值（週期的 30%）；input min delay 0.05 ns 是區塊層級的假設；Innovus 的檢查以 Calibre 為準。APR log 的 `IMPCTE-290` 應該來自 SDC 的 `set_driving_cell -library`，hold 分析偏保守，之後把 `-library` 拿掉。",
        "en": "Post-synthesis and post-APR simulation check function only (zero delay, no SDF). I/O delays are placeholders (30% of the period); the 0.05 ns input min delay is a block-level assumption; Calibre, not Innovus, is the final physical check. `IMPCTE-290` in the APR logs most likely comes from `set_driving_cell -library` in the SDC; hold analysis is pessimistic; remove `-library` later."
      }
    },
    {
      "title": {
        "zh": "怎麼重跑（EECG 課程流程，csh）",
        "en": "How to rerun (EECG course flow, csh)"
      },
      "head": [
        {
          "zh": "步驟",
          "en": "Step"
        },
        {
          "zh": "指令 → 預期結果",
          "en": "Commands → expected result"
        }
      ],
      "rows": [
        [
          {
            "zh": "1 準備",
            "en": "1 Setup"
          },
          {
            "zh": "`cp -r ece1388_digital_flow_tsmcN65 ccu_flow`；照「檔案與位置」表把 repo 的檔案複製進去；`setup.csh` 的 `DESIGN_NAME` 改成 `\"ccu\"`；`source setup.csh` → 預期：印出 `DESIGN_NAME = ccu`",
            "en": "`cp -r ece1388_digital_flow_tsmcN65 ccu_flow`; copy the repo files as in \"Files and locations\"; set `DESIGN_NAME` to `\"ccu\"` in `setup.csh`; `source setup.csh` → Expected: Prints `DESIGN_NAME = ccu`"
          }
        ],
        [
          {
            "zh": "2 測試向量（`sim/`）",
            "en": "2 Test vectors (`sim/`)"
          },
          {
            "zh": "`python3 ccu_golden.py` → 預期：`wrote 10025 dots (80200 planes); model vs sum(a*w) mismatches: 0`；`ccu_planes.hex` md5 `786a8177cb3a7c8942b041b88b982464`，`ccu_expected.hex` md5 `d71b00da0bf144857a5f97cd30c74279`",
            "en": "`python3 ccu_golden.py` → Expected: `wrote 10025 dots (80200 planes); model vs sum(a*w) mismatches: 0`; md5 `786a8177cb3a7c8942b041b88b982464` (`ccu_planes.hex`), `d71b00da0bf144857a5f97cd30c74279` (`ccu_expected.hex`)"
          }
        ],
        [
          {
            "zh": "3 RTL 模擬",
            "en": "3 RTL simulation"
          },
          {
            "zh": "`make compile_rtl`; `make sim_rtl | tee sim_rtl.log`; `grep \"PASS: 10025 dots, 80231 accepted planes, 0 errors\" sim_rtl.log` → 預期：印出一行 PASS。Makefile 不存 log，所以用 `tee`；vsim 一律回傳 0，所以用 grep 判斷",
            "en": "`make compile_rtl`; `make sim_rtl | tee sim_rtl.log`; `grep \"PASS: 10025 dots, 80231 accepted planes, 0 errors\" sim_rtl.log` → Expected: One PASS line. The Makefile does not save logs, hence `tee`; vsim always returns 0, hence grep"
          }
        ],
        [
          {
            "zh": "4 反向測試：控制訊號",
            "en": "4 Negative test: control"
          },
          {
            "zh": "`vsim -c work_rtl.testbench +ccu_bad_ctrl -do \"run -all; quit -f\" | tee sim_rtl_negative.log` → 預期：PASS 之後多兩行 `ERROR ccu`（只對 RTL）",
            "en": "`vsim -c work_rtl.testbench +ccu_bad_ctrl -do \"run -all; quit -f\" | tee sim_rtl_negative.log` → Expected: Two `ERROR ccu` lines after the PASS line (RTL only)"
          }
        ],
        [
          {
            "zh": "5 反向測試：向量檔",
            "en": "5 Negative test: vectors"
          },
          {
            "zh": "把 `ccu_expected.hex` 截成 10000 行再跑一次；跑完用 `python3 ccu_golden.py` 重產 → 預期：`FAIL: 2 errors (10000 dots run)`",
            "en": "Cut `ccu_expected.hex` to 10000 lines and run again; then rerun `python3 ccu_golden.py` → Expected: `FAIL: 2 errors (10000 dots run)`"
          }
        ],
        [
          {
            "zh": "6 合成（`synth/`）",
            "en": "6 Synthesis (`synth/`)"
          },
          {
            "zh": "`make synth` → 預期：`This design has no violated constraints.`；`logs/synth.log` 裡 `acc_q_reg` 是 AR = N、SR = Y",
            "en": "`make synth` → Expected: `This design has no violated constraints.`; `acc_q_reg` shows AR = N, SR = Y in `logs/synth.log`"
          }
        ],
        [
          {
            "zh": "7 合成後模擬（`sim/`）",
            "en": "7 Post-synthesis simulation (`sim/`)"
          },
          {
            "zh": "`make compile_post_synth`; `make sim_post_synth | tee sim_post_synth.log` → 預期：和 RTL 一樣的 PASS",
            "en": "`make compile_post_synth`; `make sim_post_synth | tee sim_post_synth.log` → Expected: Same PASS line as RTL"
          }
        ],
        [
          {
            "zh": "8 APR（`apr/`）",
            "en": "8 APR (`apr/`)"
          },
          {
            "zh": "第一次先 `ls SCRIPTS/gen_flow.tcl || ln -s gen_innovus_flow.tcl SCRIPTS/gen_flow.tcl`（課程 kit 少了這個 symlink）；`make clean`；`make all`。不要用 `UPDATE=no`：kit 現成的 `FF/vars.tcl` 寫死的是 multiplier → 預期：`LOG/*.log` 沒有 `**ERROR`；`RPT/signoff.summary`、`signoff_hold.summary` 的 WNS ≥ 0；geometry `No DRC violations were found`；connectivity `Found no problems or warnings.`",
            "en": "First time only: `ls SCRIPTS/gen_flow.tcl || ln -s gen_innovus_flow.tcl SCRIPTS/gen_flow.tcl` (the course kit lacks this symlink); `make clean`; `make all`. Do not use `UPDATE=no`: the kit's `FF/vars.tcl` is hard-coded for the multiplier → Expected: No `**ERROR` in `LOG/*.log`; WNS ≥ 0 in `RPT/signoff.summary` and `signoff_hold.summary`; geometry `No DRC violations were found`; connectivity `Found no problems or warnings.`"
          }
        ],
        [
          {
            "zh": "9 APR 後模擬（`sim/`）",
            "en": "9 Post-APR simulation (`sim/`)"
          },
          {
            "zh": "`make compile_post_apr`; `make sim_post_apr | tee sim_post_apr.log` → 預期：和 RTL 一樣的 PASS",
            "en": "`make compile_post_apr`; `make sim_post_apr | tee sim_post_apr.log` → Expected: Same PASS line as RTL"
          }
        ]
      ],
      "note": {
        "zh": "`make all` 最後會刪掉 `apr/` 底下的 `*.log`；各步驟的 log 在 `apr/LOG/`。Layout 在 `apr/DBS/signoff.enc`（`innovus` → File → Restore Design）。",
        "en": "`make all` deletes `*.log` in `apr/` at the end; per-step logs are in `apr/LOG/`. The layout is in `apr/DBS/signoff.enc` (`innovus` → File → Restore Design)."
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
          "zh": "複製到課程流程",
          "en": "Copy to the course flow"
        },
        {
          "zh": "內容",
          "en": "Contents"
        }
      ],
      "rows": [
        [
          "`rtl/ccu.v`",
          "`rtl/ccu.v`",
          {
            "zh": "CCU RTL（同步 reset；內含只在模擬時執行的控制訊號檢查）",
            "en": "CCU RTL (synchronous reset; simulation-only control checks)"
          }
        ],
        [
          "`scripts/ccu/rtl.f`",
          "`rtl/rtl.f`",
          {
            "zh": "RTL 檔案清單",
            "en": "RTL file list"
          }
        ],
        [
          "`tb/ccu/testbench.v`, `tb/ccu/ccu_golden.py`",
          "`sim/`",
          {
            "zh": "自我檢查 testbench、Python 參考模型。向量用 seed 1388 產生，每次都一樣，不放 git",
            "en": "Self-checking testbench and Python reference model. Vectors come from seed 1388, are always the same and are not in git"
          }
        ],
        [
          "`constraints/ccu.sdc`",
          "`synth/sdc/constraints.sdc`",
          {
            "zh": "5 ns、I/O 預算 30%（暫定）、input min delay 0.05 ns",
            "en": "5 ns, 30% I/O budget (placeholder), input min delay 0.05 ns"
          }
        ],
        [
          "`scripts/ccu/synth.tcl`",
          "`synth/synth.tcl`",
          {
            "zh": "課程版多一行：寫出 `ccu_hold_inputs.rpt`",
            "en": "Course script plus one line: writes `ccu_hold_inputs.rpt`"
          }
        ],
        [
          "`scripts/ccu/pin_placement.tcl`",
          "`apr/user_scripts/pin_placement.tcl`",
          {
            "zh": "接腳：資料在上、結果在下、控制在右",
            "en": "Pins: data on top, results at the bottom, control on the right"
          }
        ],
        [
          "`reports/ccu/*.rpt`",
          "—",
          {
            "zh": "合成報告：area、constraints、setup、hold、hold_inputs、power",
            "en": "Synthesis reports: area, constraints, setup, hold, hold_inputs, power"
          }
        ],
        [
          "`reports/ccu/apr/`",
          "—",
          {
            "zh": "APR signoff 報告：setup／hold 摘要、最緊路徑（`signoff_all.tarpt`、`signoff_all_hold.tarpt` 的第 1 條）、geometry、connectivity、antenna、時脈 skew",
            "en": "APR signoff reports: setup/hold summaries, worst paths (path 1 of `signoff_all.tarpt` and `signoff_all_hold.tarpt`), geometry, connectivity, antenna, clock skew"
          }
        ]
      ],
      "note": {
        "zh": "模擬 log 不放 git（repo 的 `.gitignore` 忽略 `*.log`）。",
        "en": "Simulation logs are not in git (the repo `.gitignore` ignores `*.log`)."
      }
    },
    {
      "title": {
        "zh": "對應論文：GPCIM 的 CCU（DNN 模式）",
        "en": "Paper: the GPCIM CCU (DNN mode)"
      },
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
            "zh": "JSSC 2025 [1] Fig. 8 上半「CCU in DNN Mode: Adder Trees」；同一個電路在 VLSI 2023 [2] Fig. 4 左半有標位寬",
            "en": "JSSC 2025 [1] Fig. 8, top: \"CCU in DNN Mode: Adder Trees\"; the same circuit with bit widths in VLSI 2023 [2] Fig. 4, left"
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
