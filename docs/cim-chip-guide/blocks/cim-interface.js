// Word-parallel revision; original verification tasks retained and updated.
CIM.block({
  "id": "cim-interface",
  "owner": [
    "ana"
  ],
  "ownerFrom": {
    "zh": "10/25 新增區塊；10/30 分配給 Jiawei；11/08 改由 Ana 負責（和 CCU 合成一塊）",
    "en": "New on 10/25; assigned to Jiawei on 10/30; Ana from 11/08 (one block with the CCU)"
  },
  "kind": "rtl",
  "stage": "design",
  "updated": "2026-11-11",
  "ref": {
    "no": "07",
    "diagram": null,
    "src": "docs/architecture/07-cim-interface/",
    "status": {
      "zh": "11/11：Ana 負責。RTL 完成並驗證（11/11 改版：weight 入口改接 ASCON、加 PUF 命令來源和 `zeroize`，RTL 待改）。07 和 CCU 合成一塊 `ccu_ci` 的 APR、三個 corner、DRC 0、LVS CORRECT 已完成；合成一塊的實驗結果（die 面積 −29%、接腳 −56%、不需要時序例外）是 11/11 提案的根據：整顆晶片的數位部分（01–07、11、13、14、PUF、ASCON、08 的 periph_ctrl）合成一個 digital top，一起合成、一起 APR（Hans 的 README，待全組確認）。確定的話，每個數位區塊做到 RTL 驗證、合成、schematic，APR 統一在 digital top 做。",
      "en": "11/11: owned by Ana. RTL done and verified (11/11 update: weight input from ASCON, PUF as a command source, `zeroize`; RTL to update). Laying out 07 with the CCU as one block, `ccu_ci`, is done: APR, three corners, DRC 0, LVS CORRECT. The merged result (die area −29%, pins −56%, no timing exception) is the basis of the 11/11 proposal: all digital logic on the chip (01–07, 11, 13, 14, PUF, ASCON and 08’s periph_ctrl) becomes one digital top, synthesized and placed and routed together (Hans’s README; team to confirm). If agreed, each digital block goes as far as verified RTL, synthesis and schematic, and APR is done once on the digital top."
    }
  },
  "changed": [
    {
      "zh": "10/26：恢復 raw256 → Group MUX128 → 16×8-bit CCU；其他新介面保留。",
      "en": "10/26: restore raw256 → Group MUX128 → 16×8-bit CCU; preserve compatible newer interfaces."
    },
    {
      "zh": "11/11（Ana）：定位和規則寫清楚——07 是記憶體交易的櫃檯：三個記憶體陣列（09、10、12）的所有寫入、讀出和運算，都由 07 一次收一筆、交給 08 執行，再把結果交回 CCU、13 或 PUF；其他區塊都不能直接碰記憶體。介面要改（RTL 待改）：(1) weight 的入口改成 ASCON 解出的 16-bit 字 `asc_w_data`，拿掉 serial 直接進來的 `host_w_data`（沒有明文的寫入路，tag 檢查不能被繞過）；(2) 多一個命令來源 PUF（`puf_req`／`puf_rsp`），`boot = ~key_valid` 時給 PUF 用，之後回到 03；(3) 新命令 PUF_EVAL（target WS、op 11），只在開機、只從 PUF 來才接受；(4) 多一個輸入 `zeroize`（03 給）：ZEROIZE 時 WS WRITE 的資料變成 0，tag 不符就用它把 32 個 row 清掉，寫入位址照 AGU 的 `W_COUNT`。",
      "en": "11/11 (Ana): role and rule made explicit — 07 is the front desk for memory transactions: every write, read and compute on the three memory arrays (09, 10, 12) is taken by 07 one at a time, run by 08, and its result handed back to the CCU, 13 or the PUF; no other block touches the arrays. Interface changes (RTL to update): (1) the weight input becomes ASCON’s decrypted 16-bit word `asc_w_data`, and `host_w_data` straight from serial is removed (no plaintext write path, so the tag check cannot be bypassed); (2) a second command source, the PUF (`puf_req` / `puf_rsp`), used while `boot = ~key_valid`, then back to 03; (3) a new command PUF_EVAL (target WS, op 11), accepted only at power-up and only from the PUF; (4) a new input `zeroize` (from 03): during ZEROIZE the WS WRITE data becomes 0, which clears all 32 rows after a tag mismatch, with the write address from the AGU's `W_COUNT`."
    }
  ],
  "name": {
    "zh": "07 CIM Interface (synthesized)",
    "en": "07 CIM Interface (synthesized)"
  },
  "short": {
    "zh": "07 CI",
    "en": "07 CI"
  },
  "oneLine": {
    "zh": "記憶體交易的櫃檯：09、10、12 的所有讀、寫、運算都由它一次收一筆、交給 08，再把結果交回給 CCU、13 後處理或 PUF。DATA_REG 128 bit，16-bit 的字用低 16 位。",
    "en": "The front desk for memory transactions: every read, write and compute on 09, 10 and 12 is taken by 07 one at a time, handed to 08, and its result handed back to the CCU, 13 (post-processing) or the PUF. DATA_REG is 128 bits; 16-bit words use the low 16."
  },
  "tasks": [
    {
      "zh": "11/11 改版（RTL）：weight 入口 `host_w_data` → `asc_w_data`（ASCON）；加 PUF 命令來源（`puf_req_valid`／`puf_req_row`／`puf_req_ready`、`puf_rsp_valid`／`puf_rsp_data`／`puf_rsp_ready`，`key_valid` 當 boot 切換）；新命令 PUF_EVAL（WS、op 11）：PUF 來的轉成 m_op = 11 給 08，03 送 op 11 一律本地拒絕，`key_valid` = 1 之後 PUF 的請求也拒絕；讀回的 16 bit 交給 PUF；加 `zeroize` 輸入，WS WRITE 的資料 = `zeroize ? 0 : asc_w_data`。testbench 加開機 PUF 流程、上鎖和 ZEROIZE 測試，再跑一次 RTL → 合成 → 合成後模擬 → schematic。",
      "en": "11/11 update (RTL): weight input `host_w_data` → `asc_w_data` (ASCON); add the PUF as a command source (`puf_req_valid` / `puf_req_row` / `puf_req_ready`, `puf_rsp_valid` / `puf_rsp_data` / `puf_rsp_ready`, with `key_valid` as the boot switch); new command PUF_EVAL (WS, op 11): a PUF request becomes m_op = 11 for 08, op 11 from 03 is always rejected locally, and PUF requests are rejected once `key_valid` = 1; the 16 read bits go to the PUF; add a `zeroize` input so the WS WRITE data is `zeroize ? 0 : asc_w_data`. Add the power-up PUF flow, the lock and ZEROIZE to the testbench, then rerun RTL → synthesis → post-synthesis simulation → schematic.",
      "done": false
    },
    {
      "zh": "暫存器：`CMD_REG[8:0]`（TARGET2、OP2、ADDR5）、`DATA_REG[127:0]`、`LO_REG[15:0]`、`STATE_REG[2:0]`、`ERROR_REG`、`LOW_PENDING`、`RAW_VALID`（共 159 bit）。",
      "en": "Registers: `CMD_REG[8:0]` (TARGET2, OP2, ADDR5), `DATA_REG[127:0]`, `LO_REG[15:0]`, `STATE_REG[2:0]`, `ERROR_REG`, `LOW_PENDING`, `RAW_VALID` (159 bits).",
      "done": false
    },
    {
      "zh": "FSM：IDLE → ISSUE → WAIT → RESP → IDLE，錯誤 ack 或作廢 → HALT（只有 RST_N 能離開）。",
      "en": "FSM: IDLE → ISSUE → WAIT → RESP → IDLE; error ack or invalidation → HALT (only RST_N leaves).",
      "done": false
    },
    {
      "zh": "照下面的握手式子；只在相關的接受事件 capture；WAIT 不重發命令、RESP 不重新 capture。",
      "en": "Use the handshake equations below; capture only on the relevant accepted event; WAIT never reissues and RESP never recaptures.",
      "done": false
    },
    {
      "zh": "**不要**把 `invalidate_job` 放進 `ci_rsp_valid` 的組合式（它是由那個回應產生的，會形成迴圈）；作廢在錯誤被接受之後同步進 HALT。",
      "en": "**Do not** put `invalidate_job` into the combinational `ci_rsp_valid` (it is generated from that response—a loop); invalidation enters HALT synchronously after the error is accepted.",
      "done": false
    },
    {
      "zh": "低／高半字：任何新請求清 RAW_VALID；低半字讀取成功 → LO_REG、LOW_PENDING；高半字讀取成功 → DATA_REG、RAW_VALID；沒有低半字的高半字讀取在本地拒絕。；高半字僅用 DATA_REG[15:0]，其他位元清0。",
      "en": "Low/high halves: any new request clears RAW_VALID; successful low read → LO_REG, LOW_PENDING; successful high read → zero-extended DATA_REG[15:0], RAW_VALID; a high read without a low is rejected locally.",
      "done": false
    },
    {
      "zh": "先用行為模型的週邊 stub 測：六種合法 target/op、非法組合、一次一筆、A 之後欄位穩定、B/C/D 前的 backpressure、不重複命令/MAC、低／高順序、raw 在後處理期間保持、reset/test/HALT。",
      "en": "Test with a behavioural periphery stub first: six legal target/op combinations, illegal ones, one outstanding, fields stable after A, backpressure before B/C/D, no duplicate command/MAC, low/high order, raw held through post, reset/test/HALT.",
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
      "zh": "`cim_if.v`、週邊行為 stub、測試平台（隨機 stall）。",
      "en": "`cim_if.v`, a periphery behavioural stub, and a randomized-stall testbench."
    }
  ],
  "questions": [
    {
      "zh": "RTL 仍有 TODO，不能當作已完成實作。",
      "en": "RTL retains TODOs and is an implementation template, not verified hardware."
    }
  ],
  "tables": [],
  "code": "// cim_if.v — synthesized CIM interface (Irene 10/25 hardware proposal v1; not simulated)\nmodule cim_if (\n  input  wire        CLK, RST_N, TEST_SCAN,\n  input  wire        job_init, invalidate_job,\n  // controller\n  input  wire        ci_req_valid,\n  input  wire [1:0]  ci_target, ci_op,       // 00 WS / 01 DAMEM / 10 DOMEM ; 00 READ / 01 WRITE / 10 COMPUTE\n  output wire        ci_req_ready, ci_idle,\n  output wire        ci_rsp_valid, ci_rsp_error,\n  input  wire        ci_rsp_ready,\n  // AGU addresses and data sources\n  input  wire [4:0]  ws_addr,\n  input  wire [3:0]  da_row, dm_addr,\n  input  wire [15:0] host_w_data, fmt_row_data,\n  input  wire [31:0] ccu_acc,\n  input wire g, // COMPUTE address={4'b0,g}\n  // CCU / post-processing\n  output wire [127:0] ci_prod_data,\n  output wire        ci_prod_valid,\n  output wire [31:0] raw_data,\n  output wire        raw_valid,\n  // custom periphery (B08)\n  output wire        m_req_valid,\n  input  wire        m_req_ready, m_idle,\n  output wire [1:0]  m_target, m_op,\n  output wire [4:0]  m_addr,\n  output wire [15:0] m_wdata,\n  input  wire        m_rsp_valid, m_rsp_error, m_quiescent,\n  input  wire [127:0] m_rdata,\n  output wire        m_rsp_ready\n);\n  localparam IDLE = 3'd0, ISSUE = 3'd1, WAIT = 3'd2, RESP = 3'd3, HALT = 3'd4;\n  reg [2:0]  STATE_Q;  reg [8:0] CMD_REG;  reg [127:0] DATA_REG; reg [15:0] LO_REG;\n  reg        ERROR_REG, LOW_PENDING, RAW_VALID;\n  wire cmd_is_DAMEM_COMPUTE = (CMD_REG[8:7] == 2'b01) && (CMD_REG[6:5] == 2'b10);\n  wire run = RST_N && !TEST_SCAN;\n  assign ci_idle       = run && (STATE_Q == IDLE) && m_idle;\n  assign ci_req_ready  = ci_idle;\n  assign m_req_valid   = run && (STATE_Q == ISSUE);\n  assign m_rsp_ready   = run && (STATE_Q == WAIT) && m_quiescent;\n  assign ci_rsp_valid  = run && (STATE_Q == RESP);       // never masked by invalidate_job\n  assign ci_rsp_error  = ERROR_REG;\n  assign ci_prod_valid = ci_rsp_valid && !ERROR_REG && cmd_is_DAMEM_COMPUTE;\n  assign ci_prod_data  = ci_prod_valid ? DATA_REG : 128'd0;\n  assign raw_valid     = run && RAW_VALID && (STATE_Q != HALT);\n  assign raw_data      = raw_valid ? {DATA_REG[15:0], LO_REG} : 32'd0;\n  // TODO: field capture on ci_req_fire; response capture on m_rsp_fire; low/high metadata; HALT on error ack\nendmodule",
  "about": [
    {
      "zh": "159 bits=CMD9+DATA128+LO16+STATE3+metadata3；比47-bit版本多112 bits。",
      "en": "159 logical stored bits=CMD9+DATA128+LO16+STATE3+metadata3, up112 from the old47-bit version."
    },
    {
      "zh": "COMPUTE capture128；其他讀取 zero extend16→128；m_wdata=DATA_REG[15:0]。",
      "en": "Capture all128 bits for COMPUTE; zero-extend ordinary16-bit reads; m_wdata=DATA_REG[15:0]."
    },
    {
      "zh": "raw={DATA_REG[15:0],LO_REG}；post期間不能新發命令。",
      "en": "Raw result={DATA_REG[15:0],LO_REG}; no new CI command during post. Product data/valid and group metadata stay held through stalls."
    }
  ],
  "signals": [
    {
      "name": "puf_req_ready / puf_rsp_valid / puf_rsp_data",
      "w": "1 / 1 / 16",
      "from": "cim-interface",
      "to": "puf",
      "zh": "11/11：開機時 PUF 的請求和回覆；回覆是那一列這次評估的 16 bit。",
      "en": "11/11: the PUF’s request and reply at power-up; the reply is that row’s 16 bits from this evaluation."
    },
    {
      "name": "ci_req_ready / ci_idle",
      "w": "1 / 1",
      "from": "cim-interface",
      "to": "controller",
      "zh": "可以收新請求／沒有未完成的交易且週邊閒置。",
      "en": "Can capture a new request / nothing outstanding and periphery idle."
    },
    {
      "name": "ci_rsp_valid / ci_rsp_error",
      "w": "1 / 1",
      "from": "cim-interface",
      "to": "controller",
      "zh": "保持住的實體完成狀態，或本地拒絕的命令。",
      "en": "Held physically completed status, or a locally rejected command."
    },
    {
      "name": "ci_prod_data / ci_prod_valid",
      "w": "128 / 1",
      "from": "cim-interface",
      "to": "ccu",
      "zh": "16 個 NAND byte（反相 Group MUX 輸出），保持至 CCU 接受。",
      "en": "Sixteen NAND bytes (inverting Group MUX output), held until CCU acceptance."
    },
    {
      "name": "raw_data / raw_valid",
      "w": "32 / 1",
      "from": "cim-interface",
      "to": "postproc",
      "zh": "完整讀回 {DATA_REG[15:0],LO_REG}。",
      "en": "Complete readback {DATA_REG[15:0],LO_REG}."
    },
    {
      "name": "m_req_valid / m_target / m_op / m_addr / m_wdata",
      "w": "1 / 2 / 2 / 5 / 16",
      "from": "cim-interface",
      "to": "wl-driver",
      "zh": "ISSUE 時送出、整個交易保持的命令。",
      "en": "Command offered in ISSUE and held for the whole transaction."
    },
    {
      "name": "m_rsp_ready",
      "w": "1",
      "from": "cim-interface",
      "to": "wl-driver",
      "zh": "WAIT 且 quiescent 時接受週邊完成。",
      "en": "Accept periphery completion in WAIT when quiescent."
    }
  ],
  "params": {}
});
