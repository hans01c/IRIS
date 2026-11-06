// Word-parallel revision; all RTL remains a template pending implementation.
CIM.block({
  "id": "wl-driver",
  "owner": [
    "irene",
    "hans"
  ],
  "ownerFrom": {
    "zh": "合併舊 wl-driver.js（Irene）與 pulse-gen.js（Hans），待組內確認分工",
    "en": "Merges the old wl-driver.js (Irene) and pulse-gen.js (Hans); team to confirm the split"
  },
  "kind": "both",
  "stage": "design",
  "updated": "2026-10-26",
  "ref": {
    "no": "08",
    "diagram": null,
    "src": "docs/architecture/08-wl-driver/",
    "status": {
      "zh": "10/26 word-parallel revision；尚未完成 RTL／電路驗證。",
      "en": "10/26 word-parallel revision; RTL/circuit verification pending."
    }
  },
  "changed": [
    {
      "zh": "10/26：恢復 raw256 → Group MUX128 → 16×8-bit CCU；其他新介面保留。",
      "en": "10/26: restore raw256 → Group MUX128 → 16×8-bit CCU; preserve compatible newer interfaces."
    }
  ],
  "name": {
    "zh": "08 WL drivers, pulse sequencing and memory periphery",
    "en": "08 WL drivers, pulse sequencing and memory periphery"
  },
  "short": {
    "zh": "08 WL/周邊",
    "en": "08 WL / periphery"
  },
  "oneLine": {
    "zh": "Clock-counted periphery：W_HOLD16；RET_HOLD128 capture Group MUX words。",
    "en": "Clock-counted periphery: W_HOLD16 drives weight lines; RET_HOLD128 captures Group MUX words."
  },
  "tasks": [
    {
      "zh": "行為 Verilog：`PH_STATE[3:0]`（11 狀態）、`PH_COUNT[CW-1:0]`、暫存的 `CTRL_Q[6:0]` = {CAP, EVAL, SAE, RWL, WWL, WDRV, PRE}；duration 用符號常數，先接陣列 stub 測排序。",
      "en": "Behavioural Verilog: `PH_STATE[3:0]` (11 states), `PH_COUNT[CW-1:0]`, registered `CTRL_Q[6:0]` = {CAP, EVAL, SAE, RWL, WWL, WDRV, PRE}; symbolic durations and array stubs to test sequencing first.",
      "done": false
    },
    {
      "zh": "`W_HOLD[15:0]`＋`W_VALID`：Weight READ 的 CAPTURE 存入；16 個實體 buffer 驅動 `weight_lines[k]`（每條經 TG 推 16 個 cell 的 DOUT，加走線）。Weight WRITE、reset、錯誤會清 W_VALID。",
      "en": "`W_HOLD[15:0]` + `W_VALID`: loaded at the Weight READ CAPTURE; 16 physical buffers drive `weight_lines[k]` (each drives 16 cells’ DOUT through their TGs, plus wire). Weight WRITE, reset and errors clear W_VALID.",
      "done": false
    },
    {
      "zh": "`RET_HOLD[127:0]`：DOMEM READ／DAMEM COMPUTE 在**關掉 evaluation／sensing 之前** capture，保持到 cleanup 和 CI 接受。",
      "en": "`RET_HOLD[127:0]`: DOMEM READ / DAMEM COMPUTE capture **before** evaluation/sensing turns off, held through cleanup and CI acceptance.",
      "done": false
    },
    {
      "zh": "客製電路：WL buffer、寫入驅動、precharge／equalization、sense、capture／restoration；跟三塊記憶體的頁面對齊（同一組實體，不要做兩份）。",
      "en": "Custom circuits: WL buffers, write drivers, precharge/equalization, sensing, capture/restoration—aligned with the three memory sheets (one physical set, not two).",
      "done": false
    },
    {
      "zh": "量測下表每一項（含有負載的線、角落、mismatch），解出一個共同 Tclk＋整數 phase 數，**同時**滿足最小和最大視窗；解不出來再加最小的局部脈衝整形。",
      "en": "Measure every entry in the characterization plan (loaded lines, corners, mismatch) and solve one common Tclk + integer phase counts that meet **both** minimum and maximum windows; only if none exists, add the smallest local pulse shaping.",
      "done": false
    },
    {
      "zh": "RTL assertion：一個請求一個完成、一次 capture、共用路徑上 PRE 不和寫入／存取重疊、每個 target 的 WL onehot0、未選陣列不動、WL 降下後寫入資料還在、p 運算期間 W_HOLD 不變、回應保持時存取控制全關、權重 capture 前不能 COMPUTE。",
      "en": "RTL assertions: one request one completion, one capture, no PRE with active write/access on a shared path, onehot0 WL per target, non-selected arrays inactive, write data held after WL falls, W_HOLD stable through word capture/response, access controls off while a response is held, no COMPUTE before weight capture.",
      "done": false
    },
    {
      "zh": "Layout／post-layout：客製電路 DRC/LVS、抽出有負載的線，重新量時間並更新 phase 常數。",
      "en": "Layout/post-layout: DRC/LVS for the custom circuits, extract loaded nets, re-measure timing and update the phase constants.",
      "done": false
    },
    {
      "zh": "10/26：檢查128-bit資料與 group/q metadata、沒有bit p迴圈，NAND極性和修正只做一次。",
      "en": "10/26: verify128-bit data with group/q metadata, no bit-p loop, NAND polarity and exactly one correction.",
      "done": false
    }
  ],
  "deliver": [
    {
      "zh": "`periph_ctrl.v`（phase FSM、計數器、CTRL_Q、W_HOLD、RET_HOLD、握手）和測試平台。",
      "en": "`periph_ctrl.v` (phase FSM, counter, CTRL_Q, W_HOLD, RET_HOLD, handshake) and its testbench."
    },
    {
      "zh": "WL／寫入／precharge／sense 電路的 GDS、LEF、SPICE；量測表與選定的 Tclk 和 phase 數。",
      "en": "GDS, LEF, SPICE for the WL/write/precharge/sense circuits; the measurement table and the chosen Tclk and phase counts."
    }
  ],
  "questions": [
    {
      "zh": "RTL 仍有 TODO，不能當作已完成實作。",
      "en": "RTL retains TODOs and is an implementation template, not verified hardware."
    }
  ],
  "floorplan": {
    "w": 440,
    "h": 180,
    "boxes": [
      {
        "x": 0,
        "y": 0,
        "w": 140,
        "h": 180,
        "k": "logic",
        "t": "phase FSM"
      },
      {
        "x": 150,
        "y": 0,
        "w": 140,
        "h": 80,
        "k": "logic",
        "t": "W_HOLD16"
      },
      {
        "x": 150,
        "y": 90,
        "w": 290,
        "h": 90,
        "k": "logic",
        "t": "RET_HOLD128"
      },
      {
        "x": 300,
        "y": 0,
        "w": 140,
        "h": 80,
        "k": "periph",
        "t": "local drivers"
      }
    ],
    "pins": [
      {
        "side": "left",
        "at": 0.3,
        "t": "CI command/write16",
        "dir": "in"
      },
      {
        "side": "left",
        "at": 0.8,
        "t": "response128",
        "dir": "out"
      },
      {
        "side": "right",
        "at": 0.3,
        "t": "weight_lines16",
        "dir": "out"
      },
      {
        "side": "right",
        "at": 0.8,
        "t": "ccu_in128",
        "dir": "in"
      }
    ]
  },
  "tables": [],
  "code": "// periph_ctrl.v — clock-counted memory phases (Irene 10/25 hardware proposal v1; behavioural, not simulated)\nmodule periph_ctrl #(\n  parameter integer CW = 3                    // max(1, ceil(log2(NMAX))) after characterization\n)(\n  input  wire        CLK, RST_N, TEST_SCAN,   // enter TEST_SCAN only while idle\n  // CI side\n  input  wire        m_req_valid,\n  input  wire [1:0]  m_target, m_op,\n  input  wire [4:0]  m_addr,\n  input  wire [15:0] m_wdata,\n  output wire        m_req_ready, m_idle,\n  input  wire        m_rsp_ready,\n  output wire        m_rsp_valid, m_rsp_error, m_quiescent,\n  output wire [127:0] m_rdata,                 // W_HOLD (Weight READ), RET_HOLD (DOMEM READ / COMPUTE), 0 otherwise\n  // array side (logical, active-high requests; translate polarity locally)\n  output wire [15:0] weight_lines,            // from W_HOLD through 16 buffers\n  input wire [15:0] ws_sensed, dm_sensed,\n  input wire [127:0] ccu_in, // Group MUX output\n  output wire grp_sel // stable held command m_addr[0] during COMPUTE\n);\n  localparam BOOT=4'd0, IDLE=4'd1, PREP=4'd2, GAP=4'd3, ACCESS=4'd4, SENSE=4'd5,\n             CAPTURE=4'd6, RELEASE=4'd7, RECOVER=4'd8, RESP=4'd9, HALT=4'd10;\n  reg [3:0]    PH_STATE;\n  reg [CW-1:0] PH_COUNT;\n  reg [6:0]    CTRL_Q;                         // {CAP, EVAL, SAE, RWL, WWL, WDRV, PRE}\n  reg [15:0] W_HOLD; reg [127:0] RET_HOLD;\n  reg          W_VALID, ERROR_Q;\n  assign m_idle       = (PH_STATE == IDLE);\n  assign m_req_ready  = m_idle && RST_N && !TEST_SCAN;\n  assign m_quiescent  = ((PH_STATE == IDLE) || (PH_STATE == RESP) || (PH_STATE == HALT)) && (CTRL_Q == 7'd0);\n  assign weight_lines = W_HOLD;\n  assign grp_sel = m_addr[0]; // CI holds address through the transaction\n  // TODO 1: per target/op/phase compile-time durations; PH_COUNT counts 0..N-1 (no wrap as completion)\n  // TODO 2: register next-phase qualifiers into CTRL_Q; qualify with stable target/address; never drive WLs from raw decode\n  // TODO 3: CAPTURE loads W_HOLD (+W_VALID) or RET_HOLD exactly once; COMPUTE without W_VALID -> error, no evaluation\n  // TODO 4: RESP holds m_rsp_valid / data until m_rsp_ready; reset -> BOOT; errors -> HALT\nendmodule",
  "about": [
    {
      "zh": "RET_HOLD128 在 evaluation 關閉前 capture，RESP 保持到 CI 接受。",
      "en": "Capture RET_HOLD128 before evaluation cleanup; keep it stable until CI accepts RESP."
    },
    {
      "zh": "Weight/DOMEM READ只用低16位，其餘補0；COMPUTE保持全部128位。",
      "en": "For Weight/DOMEM READ, zero-fill upper112 bits; COMPUTE retains all128 bits."
    },
    {
      "zh": "W_HOLD 保持一個 plane 到該次 group word capture 和完成回應；沒有 p 迴圈。",
      "en": "W_HOLD retains a plane through group-word capture/completion; no p loop."
    },
    {
      "zh": "儲存成本157+CW bits；比原先多112 capture bits。",
      "en": "Logical storage157+CW bits, up112 capture bits; physical area and timing remain unmeasured."
    }
  ],
  "widgets": [
    "link-timing"
  ],
  "signals": [
    {
      "name": "m_req_ready / m_idle",
      "w": "1 / 1",
      "from": "wl-driver",
      "to": "cim-interface",
      "zh": "在 IDLE、可以收一個請求。",
      "en": "In IDLE; one request can be accepted."
    },
    {
      "name": "m_rsp_valid / m_rsp_error / m_rdata",
      "w": "1 / 1 / 128",
      "from": "wl-driver",
      "to": "cim-interface",
      "zh": "保持狀態和128-bit payload；一般讀值用低16。",
      "en": "Held status plus128-bit payload; ordinary reads use the low16."
    },
    {
      "name": "m_quiescent",
      "w": "1",
      "from": "wl-driver",
      "to": "cim-interface",
      "zh": "recovery 做完、所有控制 qualifier 都關；回應可能還在保持。",
      "en": "Recovery done and all qualifiers off; a response may still be held."
    },
    {
      "name": "ws_wl_en / ws_pre / ws_sae / ws_wdrv_en",
      "w": "1 each",
      "from": "wl-driver",
      "to": "weight-sram",
      "zh": "權重 SRAM 的 row 致能、precharge、sense、寫入驅動（解碼成 ws_wl[31:0]）。",
      "en": "Weight SRAM row enable, precharge, sense, write drivers (decoded to ws_wl[31:0])."
    },
    {
      "name": "ws_wdata",
      "w": "16",
      "from": "wl-driver",
      "to": "weight-sram",
      "zh": "整個 row 的寫入資料（沒有 byte mask）。",
      "en": "Full-row write data (no byte masks)."
    },
    {
      "name": "weight_lines",
      "w": "16",
      "from": "wl-driver",
      "to": "damem",
      "zh": "W_HOLD 經 16 個 buffer；第 k 條給 row k 的 16 個 cell（3T）。",
      "en": "W_HOLD through 16 buffers; line k feeds the 16 cells (3T) of row k."
    },
    {
      "name": "da_wwl_en / da_wdrv_en / da_wdata",
      "w": "1 / 1 / 16",
      "from": "wl-driver",
      "to": "damem",
      "zh": "DAMEM 寫入 WL、寫入驅動、{A1[k], A0[k]}。",
      "en": "DAMEM write WL, write drivers, {A1[k], A0[k]}."
    },
    {
      "name": "da_compute",
      "w": "1",
      "from": "wl-driver",
      "to": "damem",
      "zh": "運算視窗內讓選到的乘積有效；不會寫儲存。",
      "en": "Qualifies the selected product in the compute window; never writes storage."
    },
    {
      "name": "dm_wwl_en / dm_rwl_en / dm_wdrv_en / dm_pre / dm_sae",
      "w": "1 each",
      "from": "wl-driver",
      "to": "domem",
      "zh": "DOMEM A 埠寫入 WL、B 埠讀取 WL、寫入驅動、B 埠 precharge、sense。",
      "en": "DOMEM port-A write WL, port-B read WL, write drivers, port-B precharge, sense."
    },
    {
      "name": "dm_wdata",
      "w": "16",
      "from": "wl-driver",
      "to": "domem",
      "zh": "CCU ACC 的低或高 16 bit。",
      "en": "Low or high 16 bits of the CCU ACC."
    },
    {
      "name": "da_row",
      "w": "4",
      "from": "wl-driver",
      "to": "damem",
      "zh": "WRITE時保持的 row位址 m_addr[3:0]。",
      "en": "Held write-row address m_addr[3:0]; compute uses group-select bit0 instead."
    }
  ],
  "params": {}
});
