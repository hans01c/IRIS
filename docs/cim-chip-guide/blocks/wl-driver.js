// Word-parallel revision; the code header follows Hans's periph_ctrl.v (hans branch, 11/10).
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
  "updated": "2026-11-11",
  "ref": {
    "no": "08",
    "diagram": null,
    "src": "docs/architecture/08-wl-driver/",
    "status": {
      "zh": "11/10（Hans）：`rtl/periph_ctrl.v`（hans 分支）行為 RTL 和自我檢查 testbench 在 Questa PASS：6 種命令、7 個 phase、`CTRL_Q[6:0]`、`W_HOLD`／`RET_HOLD`，WL 在 08 裡解碼；phase 拍數先都是 1，客製 WL／precharge／sense 電路還沒做。11/11：要加 PUF_EVAL（見工作）。",
      "en": "11/10 (Hans): `rtl/periph_ctrl.v` (hans branch) behavioural RTL and its self-checking testbench pass in Questa: 6 commands, 7 phases, `CTRL_Q[6:0]`, `W_HOLD`/`RET_HOLD`, with the WL decode inside 08; every phase is 1 clock for now, and the custom WL/precharge/sense circuits are not built yet. 11/11: PUF_EVAL to add (see tasks)."
    }
  },
  "changed": [
    {
      "zh": "11/11（Ana）：網頁照 Hans 11/10 的 periph_ctrl.v 更新：狀態、程式的接腳、訊號表（WL 在 08 解碼成 `ws_wl[31:0]`、`da_wwl[15:0]`、`dm_wwl`／`dm_rwl[15:0]`，不再分開給位址和致能；`da_eval` 取代 `da_compute`，多一條 `da_pre`；寫入資料不經 periph_ctrl，頂層把 07 的 `m_wdata` 直接接到三組寫入驅動）。",
      "en": "11/11 (Ana): page updated to Hans’s 11/10 periph_ctrl.v: status, code ports and signal table (08 decodes the WLs into `ws_wl[31:0]`, `da_wwl[15:0]`, `dm_wwl`/`dm_rwl[15:0]` instead of an address plus enable; `da_eval` replaces `da_compute` and `da_pre` is added; write data skips periph_ctrl, as the top wires 07’s `m_wdata` straight to the three write drivers)."
    },
    {
      "zh": "11/11（Ana 提案，待 Hans、Irene 確認）：定位寫清楚——08 是掌管記憶體電路的周邊，只收 07 的命令。加一種命令 PUF_EVAL（target WS、op 11）：開機時 PUF 經 07 讀 Weight SRAM 的 PUF 值，08 照 weight-sram 頁的順序操作 cell（切斷回授 → 開 WL、BL = BLB = 0 → 關 WL → 接回 → 一般讀取）。Hans 11/10 的 periph_ctrl.v 只有 6 種命令，還沒有這一種。",
      "en": "11/11 (Ana’s proposal, Hans and Irene to confirm): the role is now explicit — 08 is the periphery that runs the memory circuits and takes commands only from 07. One more command, PUF_EVAL (target WS, op 11): at power-up the PUF reads the weight SRAM’s PUF values through 07, and 08 runs the cell sequence from the weight-SRAM page (cut the feedback → WL on with BL = BLB = 0 → WL off → reconnect → normal read). Hans’s 11/10 periph_ctrl.v has the 6 other commands but not this one."
    },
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
    "zh": "掌管記憶體電路的周邊：把 07 的每一筆命令照拍數打開、關掉字線、寫入驅動、precharge 和 sense amp，並把讀出的資料暫存起來交回 07（W_HOLD16 推 weight line，RET_HOLD128 抓 Group MUX 的輸出）。",
    "en": "The periphery that runs the memory circuits: for each command from 07 it turns the wordlines, write drivers, precharge and sense amps on and off on a fixed clock count, and holds the read data for 07 (W_HOLD16 drives the weight lines, RET_HOLD128 captures the Group MUX output)."
  },
  "tasks": [
    {
      "zh": "11/11：加命令 PUF_EVAL（target 00、op 11、addr = row）。讀取前多 4 個階段：PF_CUT（`puf_fbcut` = 1，CUTB = 0）→ PF_EVAL（開 `ws_wl`，`puf_eval` = 1 讓寫入驅動 BL、BLB 同時拉 0；`ws_wdrv_en` 不開）→ PF_HOLD（先關 WL）→ PF_JOIN（`puf_fbcut` = 0，接回），再接原本的 PREP…CAPTURE。拍數多一組 `T_WS_PF`，先每階段 1 拍，之後照 Alex 的模擬改（CUTB 低 1.4 ns、WL 1.0 ns）。CTRL_Q 從 7 bit 變 9 bit。",
      "en": "11/11: add the command PUF_EVAL (target 00, op 11, addr = row). Four phases before the read: PF_CUT (`puf_fbcut` = 1, CUTB = 0) → PF_EVAL (`ws_wl` on, `puf_eval` = 1 so the write drivers pull BL and BLB both low; `ws_wdrv_en` stays off) → PF_HOLD (WL off first) → PF_JOIN (`puf_fbcut` = 0, reconnect), then the usual PREP…CAPTURE. One more duration table `T_WS_PF`, 1 clock per phase for now, later from Alex’s simulation (CUTB low 1.4 ns, WL 1.0 ns). CTRL_Q grows from 7 to 9 bits.",
      "done": false
    },
    {
      "zh": "11/11：PUF_EVAL 讀出的 16 bit 存 `RET_HOLD[15:0]`，`m_rdata` 回 `{112'b0, RET_HOLD[15:0]}`（不要寫進 W_HOLD）；接受 PUF_EVAL 時清 `W_VALID`（那一列被洗掉）。建議加 1 bit `PF_LOCK`：收過任何非 PUF 命令之後 PUF_EVAL 一律報錯，只有 reset 能解開（07 也會擋，兩層保險）。testbench 加：階段順序、W_VALID 被清、上鎖後報錯、op 11 配其他 target 不合法。",
      "en": "11/11: PUF_EVAL keeps its 16 bits in `RET_HOLD[15:0]` and returns `{112'b0, RET_HOLD[15:0]}` on `m_rdata` (never into W_HOLD); accepting PUF_EVAL clears `W_VALID` (the row is wiped). Suggested: a 1-bit `PF_LOCK` — after any non-PUF command, PUF_EVAL always errors until reset (07 blocks it too, so there are two locks). Testbench: phase order, W_VALID cleared, error after the lock, op 11 with any other target is illegal.",
      "done": false
    },
    {
      "zh": "行為 Verilog：`PH_STATE[3:0]`（11 狀態）、`PH_COUNT[CW-1:0]`、暫存的 `CTRL_Q[6:0]` = {CAP, EVAL, SAE, RWL, WWL, WDRV, PRE}；duration 用符號常數，先接陣列 stub 測排序。（11/10 Hans 完成：`rtl/periph_ctrl.v`、`tb/periph_ctrl/`，hans 分支）",
      "en": "Behavioural Verilog: `PH_STATE[3:0]` (11 states), `PH_COUNT[CW-1:0]`, registered `CTRL_Q[6:0]` = {CAP, EVAL, SAE, RWL, WWL, WDRV, PRE}; symbolic durations and array stubs to test sequencing first. (Done by Hans on 11/10: `rtl/periph_ctrl.v`, `tb/periph_ctrl/`, hans branch)",
      "done": true
    },
    {
      "zh": "`W_HOLD[15:0]`＋`W_VALID`：Weight READ 的 CAPTURE 存入；16 個實體 buffer 驅動 `weight_lines[k]`（每條經 TG 推 16 個 cell 的 DOUT，加走線）。Weight WRITE、reset、錯誤會清 W_VALID。（RTL 部分 11/10 已寫在 periph_ctrl.v；16 個實體 buffer 還沒做）",
      "en": "`W_HOLD[15:0]` + `W_VALID`: loaded at the Weight READ CAPTURE; 16 physical buffers drive `weight_lines[k]` (each drives 16 cells’ DOUT through their TGs, plus wire). Weight WRITE, reset and errors clear W_VALID. (The RTL part is in the 11/10 periph_ctrl.v; the 16 physical buffers are not built yet)",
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
      "zh": "網頁的程式只列 Hans 11/10 periph_ctrl.v 的接腳；完整檔案在 hans 分支的 `rtl/periph_ctrl.v`、testbench 在 `tb/periph_ctrl/`，還沒合進 main。phase 拍數都是暫定的 1 拍，要等客製電路量完再定。",
      "en": "The page shows only the ports of Hans’s 11/10 periph_ctrl.v; the full file is `rtl/periph_ctrl.v` on the hans branch, with its testbench in `tb/periph_ctrl/`, not yet merged into main. Every phase is a 1-clock placeholder until the custom circuits are measured."
    },
    {
      "zh": "11/11：Hans 的 README 寫整顆晶片的數位部分（含 periph_ctrl）會合成一個 digital top 一起 APR。確定的話，08 的控制邏輯在 digital top 裡，WL 驅動、寫入驅動、precharge、sense 是客製電路、放在記憶體旁邊；要決定 periph_ctrl 的擺放範圍，讓 weight line、WL 解碼和 128-bit 的 Group MUX 輸出不要拉太長。",
      "en": "11/11: Hans’s README says all digital logic (including periph_ctrl) becomes one digital top, synthesized and placed and routed together. If so, 08’s control logic sits in the digital top while the WL drivers, write drivers, precharge and sense amps are custom and sit by the arrays; a placement region for periph_ctrl is needed so the weight lines, WL decodes and the 128-bit Group MUX output stay short."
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
        "t": "CI command",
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
  "code": "// periph_ctrl.v — port list from Hans's 11/10 RTL (hans branch: rtl/periph_ctrl.v, tb/periph_ctrl/).\n// Behavioural RTL + self-checking testbench pass in Questa; phase durations are 1-clock placeholders.\n// Write data does not pass through this block: the top wires cim_if.m_wdata straight to the three write drivers.\n// 11/11: PUF_EVAL (target WS, op 11) still to add: PF_CUT -> PF_EVAL -> PF_HOLD -> PF_JOIN, outputs puf_fbcut / puf_eval.\nmodule periph_ctrl #(\n  parameter integer CW = 4,                     // phase counter width; every duration must be 1..2^CW\n  // Phase durations in clocks, one nibble per phase: {RECOVER, RELEASE, SENSE, ACCESS, GAP, PREP}.\n  // CAPTURE is always 1 clock. SENSE is ignored for writes. Placeholders until characterization.\n  parameter [23:0] T_WS_RD = 24'h111111,\n  parameter [23:0] T_WS_WR = 24'h111111,\n  parameter [23:0] T_DA_WR = 24'h111111,\n  parameter [23:0] T_DA_CP = 24'h111111,\n  parameter [23:0] T_DM_RD = 24'h111111,\n  parameter [23:0] T_DM_WR = 24'h111111\n)(\n  input  wire         CLK,\n  input  wire         RST_N,                    // synchronous, active-low (top-level synchronizer)\n  input  wire         TEST_SCAN,                // enter only while idle or in reset\n\n  // ---- CI side (cim_if.v) ----\n  input  wire         m_req_valid,              // ISSUE: one-clock offer\n  input  wire [1:0]   m_target,                 // held for the whole transaction\n  input  wire [1:0]   m_op,\n  input  wire [4:0]   m_addr,\n  output wire         m_req_ready,\n  output wire         m_idle,\n  output wire         m_rsp_valid,              // held in RESP until m_rsp_ready\n  output wire         m_rsp_error,\n  output wire         m_quiescent,              // recovery done, every qualifier off\n  output wire [127:0] m_rdata,                  // {112'b0, W_HOLD} | RET_HOLD | 0\n  input  wire         m_rsp_ready,\n\n  // ---- Weight SRAM local periphery (B09) ----\n  output wire [31:0]  ws_wl,                    // one-hot0 row wordline (read or write)\n  output wire         ws_pre,                   // bitline precharge / equalize\n  output wire         ws_sae,                   // sense enable\n  output wire         ws_wdrv_en,               // BL/BLB write drivers\n  input  wire [15:0]  ws_sensed,                // sense-amp outputs, valid while ws_sae\n\n  // ---- DAMEM local periphery (B10) ----\n  output wire [15:0]  da_wwl,                   // one-hot0 write wordline\n  output wire         da_wdrv_en,\n  output wire         da_pre,                   // only if the 3T NAND path needs a precharge\n  output wire         da_eval,                  // compute window (da_compute); never writes storage\n  output wire [15:0]  weight_lines,             // W_HOLD through 16 buffers, masked if !W_VALID\n  output wire         grp_sel,                  // Group MUX select = held m_addr[0]\n  input  wire [127:0] ccu_in,                   // Group MUX output, valid while da_eval\n\n  // ---- DOMEM local periphery (B12) ----\n  output wire [15:0]  dm_wwl,                   // port-A write wordline\n  output wire [15:0]  dm_rwl,                   // port-B read wordline\n  output wire         dm_pre,                   // port-B precharge\n  output wire         dm_sae,\n  output wire         dm_wdrv_en,\n  input  wire [15:0]  dm_sensed\n);\n\n  // ---------------- encodings ----------------\n  localparam [1:0] TGT_WS = 2'b00, TGT_DA = 2'b01, TGT_DM = 2'b10;\n  localparam [1:0] OP_RD  = 2'b00, OP_WR  = 2'b01, OP_CP  = 2'b10;\n\n  localparam [3:0] BOOT = 4'd0, IDLE = 4'd1, PREP = 4'd2, GAP = 4'd3, ACCESS = 4'd4, SENSE = 4'd5,\n                   CAPTURE = 4'd6, RELEASE = 4'd7, RECOVER = 4'd8, RESP = 4'd9, HALT = 4'd10;\n\n  // CTRL_Q bit positions: {CAP, EVAL, SAE, RWL, WWL, WDRV, PRE}\n  localparam integer B_PRE = 0, B_WDRV = 1, B_WWL = 2, B_RWL = 3, B_SAE = 4, B_EVAL = 5, B_CAP = 6;\n  // ... full file: rtl/periph_ctrl.v (hans branch)\nendmodule",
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
      "name": "ws_wl / ws_pre / ws_sae / ws_wdrv_en",
      "w": "32 / 1 / 1 / 1",
      "from": "wl-driver",
      "to": "weight-sram",
      "zh": "08 解碼好的 one-hot row WL（讀、寫都用）、precharge、sense、寫入驅動致能（照 Hans 11/10 的 periph_ctrl.v）。PUF_EVAL 另外用 `puf_fbcut`／`puf_eval`（列在 09 頁）。",
      "en": "The one-hot row WL decoded by 08 (read and write), precharge, sense and write-driver enable (as in Hans’s 11/10 periph_ctrl.v). PUF_EVAL also uses `puf_fbcut`/`puf_eval` (listed on the 09 page)."
    },
    {
      "name": "ws_wdata",
      "w": "16",
      "from": "wl-driver",
      "to": "weight-sram",
      "zh": "整個 row 的寫入資料 = 07 的 `m_wdata`：頂層直接接到 08 的寫入驅動，不經 periph_ctrl（沒有 byte mask）。",
      "en": "Full-row write data = 07’s `m_wdata`: the top level wires it straight to 08’s write drivers, not through periph_ctrl (no byte masks)."
    },
    {
      "name": "weight_lines",
      "w": "16",
      "from": "wl-driver",
      "to": "damem",
      "zh": "W_HOLD 經 16 個 buffer；第 k 條給 row k 的 16 個 cell（3T）；`W_VALID` = 0 時為 0。",
      "en": "W_HOLD through 16 buffers; line k feeds the 16 cells (3T) of row k; 0 while `W_VALID` = 0."
    },
    {
      "name": "da_wwl / da_wdrv_en / da_wdata",
      "w": "16 / 1 / 16",
      "from": "wl-driver",
      "to": "damem",
      "zh": "DAMEM 寫入 WL（08 解碼好的 one-hot）、寫入驅動、{A1[k], A0[k]}（= 07 的 `m_wdata`，頂層直接接寫入驅動）。",
      "en": "DAMEM write WL (one-hot, decoded by 08), write drivers, {A1[k], A0[k]} (= 07’s `m_wdata`, wired straight to the write drivers)."
    },
    {
      "name": "da_eval / da_pre",
      "w": "1 / 1",
      "from": "wl-driver",
      "to": "damem",
      "zh": "`da_eval`：運算視窗，讓選到的乘積有效，不會寫儲存（原本叫 da_compute）；`da_pre`：3T 路徑需要 precharge 時才用。",
      "en": "`da_eval`: the compute window, which qualifies the selected products and never writes storage (formerly da_compute); `da_pre`: only if the 3T path needs a precharge."
    },
    {
      "name": "dm_wwl / dm_rwl / dm_pre / dm_sae / dm_wdrv_en",
      "w": "16 / 16 / 1 / 1 / 1",
      "from": "wl-driver",
      "to": "domem",
      "zh": "DOMEM A 埠寫入 WL、B 埠讀取 WL（都是 08 解碼好的 one-hot）、B 埠 precharge、sense、寫入驅動。",
      "en": "DOMEM port-A write WL and port-B read WL (both one-hot, decoded by 08), port-B precharge, sense, write drivers."
    },
    {
      "name": "dm_wdata",
      "w": "16",
      "from": "wl-driver",
      "to": "domem",
      "zh": "CCU ACC 的低或高 16 bit（= 07 的 `m_wdata`，頂層直接接寫入驅動）。",
      "en": "Low or high 16 bits of the CCU ACC (= 07’s `m_wdata`, wired straight to the write drivers)."
    }
  ],
  "params": {}
});
