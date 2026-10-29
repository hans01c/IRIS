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
      "zh": "在 branch `ana`：`rtl/ccu.v`、`tb/ccu/`、`constraints/ccu.sdc`、`scripts/ccu/`、`reports/ccu/`。結果先看 `reports/ccu/summary.md`。",
      "en": "On branch `ana`: `rtl/ccu.v`, `tb/ccu/`, `constraints/ccu.sdc`, `scripts/ccu/`, `reports/ccu/`. For results, start with `reports/ccu/summary.md`."
    },
    {
      "zh": "介面和範本相同：12 個訊號，名稱、寬度、握手都沒有改。",
      "en": "Ports match the template: 12 signals, with no change to names, widths or handshake."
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
      "zh": "**CI（負責人未定）**：(1) `ci_prod_data` 在 clock 之後多久穩定（取代目前暫定的 30%）；(2) 先寫 `ccu_acc[15:0]`、再寫 `ccu_acc[31:16]`；(3) 輸出正反器最快的 clock-to-Q 不要小於 0.05 ns。",
      "en": "**CI (owner TBD)**: (1) how long after the clock `ci_prod_data` is stable (to replace the 30% placeholder); (2) write `ccu_acc[15:0]` first, then `ccu_acc[31:16]`; (3) the fastest clock-to-Q of the output flops should not be below 0.05 ns."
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
      "zh": "**全隊**：時脈目標？CCU 在 5 ns 沒有違規；更短的時脈等掃頻後再回報。",
      "en": "**All**: clock target? The CCU has no violations at 5 ns; shorter clocks will be reported after the period sweep."
    }
  ],
  "tables": [
    {
      "title": {
        "zh": "結果（2026-10-29）",
        "en": "Results (2026-10-29)"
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
            "zh": "RTL 和合成後模擬都 PASS（10,025 個 dot，0 個錯）",
            "en": "RTL and post-synthesis simulation PASS (10,025 dots, 0 errors)"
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
            "zh": "面積",
            "en": "Area"
          },
          {
            "zh": "3,123 µm²（633 個 cell）",
            "en": "3,123 µm² (633 cells)"
          }
        ],
        [
          {
            "zh": "還沒做",
            "en": "Not done yet"
          },
          {
            "zh": "APR（Innovus）",
            "en": "APR (Innovus)"
          }
        ]
      ],
      "note": {
        "zh": "細節見 `reports/ccu/summary.md`。5 ns 是工作點，不是頻率宣稱。",
        "en": "Details in `reports/ccu/summary.md`. 5 ns is a working point, not a frequency claim."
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
