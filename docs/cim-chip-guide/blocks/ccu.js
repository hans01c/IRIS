// 2026-10-29: verified RTL (RTL + post-synthesis simulation PASS, DC 5 ns no violations); APR pending.
CIM.block({
  "id": "ccu",
  "owner": [
    "ana"
  ],
  "kind": "rtl",
  "stage": "verify",
  "updated": "2026-10-29",
  "ref": {
    "no": "11",
    "diagram": "arch/11-ccu.svg",
    "src": "docs/architecture/11-ccu/",
    "status": {
      "zh": "10/29：RTL 驗證完成（RTL＋合成後模擬 PASS），5 ns 合成無違規；APR 待做。",
      "en": "10/29: RTL verified (RTL + post-synthesis simulation PASS); 5 ns synthesis with no violations; APR pending."
    }
  },
  "changed": [
    {
      "zh": "10/29：RTL 完成並通過 RTL／合成後模擬；reset 是同步（照團隊規格）；加法樹 12 bit（11-ccu 圖已一起更新）；input min delay 0.05 ns；CIM 總圖補上 `TEST_SCAN`；網頁的加法樹元件改成 12 bit。",
      "en": "10/29: RTL done; RTL and post-synthesis simulation pass; synchronous reset (team spec); 12-bit adder tree (11-ccu drawing updated to match); input min delay 0.05 ns; `TEST_SCAN` added to the full CIM diagram; the site's adder-tree widget now shows 12 bits."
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
      "zh": "ccu.v、測試、合成/STA 報告。",
      "en": "ccu.v, testbench, synthesis/STA reports."
    },
    {
      "zh": "repo 位置：`rtl/ccu.v`、`tb/ccu/`（testbench、參考模型）、`constraints/ccu.sdc`、`scripts/ccu/`（流程腳本與步驟）、`reports/ccu/`（精選報告）。",
      "en": "In the repo: `rtl/ccu.v`, `tb/ccu/` (testbench, reference model), `constraints/ccu.sdc`, `scripts/ccu/` (flow scripts and steps), `reports/ccu/` (selected reports)."
    }
  ],
  "questions": [
    {
      "zh": "需要 pipeline 時要同時更新 metadata 和 handshake。",
      "en": "If pipelining is necessary, revise metadata and handshake together; this skeleton is not simulated RTL evidence."
    },
    {
      "zh": "`ccu_first` 和 `ccu_sub` 永遠相反，要不要合成一條？不合的話，controller 的 testbench 要檢查兩條不會同時為 1。（Jiawei）",
      "en": "`ccu_first` and `ccu_sub` are always opposite. Merge them? If not, the controller testbench should check they are never both 1. (Jiawei)"
    },
    {
      "zh": "`RST_N` 直接從 pad 進來：誰在 top 加 reset 同步器（2 顆正反器），讓所有區塊在同一個 clock 離開 reset？（Hans）",
      "en": "`RST_N` comes straight from the pad: who adds one reset synchronizer (2 flip-flops) at the top, so all blocks leave reset on the same clock? (Hans)"
    },
    {
      "zh": "時脈目標？CCU 目前用 5 ns；決定時脈的多半是記憶體 phase，不是 CCU。（全隊）",
      "en": "Clock target? The CCU uses 5 ns for now; the memory phases, not the CCU, will likely set it. (All)"
    },
    {
      "zh": "CI（負責人未定）：`ci_prod_data` 的實際輸出時間（取代 30% 預算）；`ccu_acc` 寫 DOMEM 時的高低半字選擇；CI 輸出正反器的 BC clock-to-Q 如果小於 0.05 ns 請告訴 Ana。",
      "en": "CI (owner TBD): real output timing of `ci_prod_data` (to replace the 30% budget); half select for the DOMEM writes of `ccu_acc`; tell Ana if the CI output flop has a BC clock-to-Q below 0.05 ns."
    }
  ],
  "tables": [
    {
      "title": {
        "zh": "驗證與合成結果（2026-10-29）",
        "en": "Verification and synthesis results (2026-10-29)"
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
          "Golden model",
          {
            "zh": "10,025 個 dot（25 個指定＋10,000 個隨機），0 個不符",
            "en": "10,025 dots (25 directed + 10,000 random), 0 mismatches"
          }
        ],
        [
          {
            "zh": "RTL 模擬（Questa 10.7c）",
            "en": "RTL simulation (Questa 10.7c)"
          },
          "PASS: 10025 dots, 80231 accepted planes, 0 errors; 0 warnings"
        ],
        [
          {
            "zh": "反向測試：控制訊號錯（+ccu_bad_ctrl）",
            "en": "Negative test: bad control signals (+ccu_bad_ctrl)"
          },
          {
            "zh": "照預期印出 2 行 `ERROR ccu`（first/sub 同時為 1；q6～q0 前沒有 q7）",
            "en": "Two `ERROR ccu` lines as expected (first and sub both 1; q6..q0 plane without q7)"
          }
        ],
        [
          {
            "zh": "反向測試：向量檔截短",
            "en": "Negative test: truncated vector file"
          },
          {
            "zh": "照預期 FAIL（少 25 個 dot、200 個 plane 都被抓到）",
            "en": "FAIL as expected (the 25 missing dots and 200 missing planes are both caught)"
          }
        ],
        [
          {
            "zh": "合成後模擬",
            "en": "Post-synthesis simulation"
          },
          {
            "zh": "PASS: 10025 dots, 80231 accepted planes, 0 errors; 0 warnings（只檢查功能：零延遲、沒有 SDF）",
            "en": "PASS: 10025 dots, 80231 accepted planes, 0 errors; 0 warnings (function only: zero delay, no SDF)"
          }
        ],
        [
          {
            "zh": "合成（DC，5 ns）",
            "en": "Synthesis (DC, 5 ns)"
          },
          {
            "zh": "沒有違規；setup 0.00 ns（MET）、hold +0.01 ns、從輸入出發的 hold +0.03 ns",
            "en": "No violations; setup 0.00 ns (MET), hold +0.01 ns, hold from inputs +0.03 ns"
          }
        ],
        [
          {
            "zh": "面積",
            "en": "Area"
          },
          {
            "zh": "633 cells，3,122.64 µm²（32 個 DFKCNQD1 同步 clear 正反器）",
            "en": "633 cells, 3,122.64 µm² (32 × DFKCNQD1 sync-clear flops)"
          }
        ],
        [
          {
            "zh": "關鍵路徑",
            "en": "Critical path"
          },
          {
            "zh": "ci_prod_data → 加法樹 → 27 級 ripple carry → acc_q[31]；區塊內約 3.3 ns",
            "en": "ci_prod_data → adder tree → 27-stage ripple carry → acc_q[31]; about 3.3 ns inside the block"
          }
        ],
        [
          {
            "zh": "功耗",
            "en": "Power"
          },
          {
            "zh": "0.281 mW（200 MHz、WC、DC 預設切換率，只能參考）",
            "en": "0.281 mW (200 MHz, WC, DC default activity; rough only)"
          }
        ],
        [
          {
            "zh": "SDC 假設",
            "en": "SDC assumptions"
          },
          {
            "zh": "I/O max delay = 週期 30%（暫定）；input min delay 0.05 ns（DFKCNQD1 的 BC clock-to-Q）",
            "en": "I/O max delay = 30% of the period (placeholder); input min delay 0.05 ns (DFKCNQD1 BC clock-to-Q)"
          }
        ]
      ],
      "note": {
        "zh": "細節見 `reports/ccu/summary.md`。5 ns 是工作點，不是頻率宣稱。",
        "en": "Details in `reports/ccu/summary.md`. 5 ns is a working point, not a frequency claim."
      }
    },
    {
      "title": {
        "zh": "和本頁範本程式的差異",
        "en": "Differences from the template code on this page"
      },
      "head": [
        {
          "zh": "項目",
          "en": "Item"
        },
        {
          "zh": "範本",
          "en": "Template"
        },
        "ccu.v"
      ],
      "rows": [
        [
          {
            "zh": "加法樹輸出",
            "en": "Adder-tree output"
          },
          "13 bit, sum[12:0]",
          "12 bit, sum_s[11:0]"
        ],
        [
          {
            "zh": "累加器寬度",
            "en": "Accumulator width"
          },
          {
            "zh": "固定 32",
            "en": "Fixed 32"
          },
          {
            "zh": "參數 ACC_W，預設 32（最少 20）",
            "en": "Parameter ACC_W, default 32 (minimum 20)"
          }
        ],
        [
          {
            "zh": "DC 指令",
            "en": "DC directive"
          },
          {
            "zh": "無",
            "en": "None"
          },
          "// synopsys sync_set_reset \"RST_N\""
        ],
        [
          {
            "zh": "編譯檢查",
            "en": "Compile check"
          },
          {
            "zh": "無",
            "en": "None"
          },
          "default_nettype none"
        ],
        [
          {
            "zh": "模擬時的檢查",
            "en": "Simulation checks"
          },
          {
            "zh": "無",
            "en": "None"
          },
          {
            "zh": "控制訊號順序檢查（translate_off，DC 不讀）",
            "en": "Control-order checks (translate_off; DC ignores them)"
          }
        ]
      ],
      "note": {
        "zh": "介面、握手、同步 reset、算法都和範本相同。",
        "en": "Ports, handshake, synchronous reset and math are the same as the template."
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
