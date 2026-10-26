// 07 合成的 CIM Interface ｜ 07 Synthesized CIM Interface — 待分配
// 內容來源：Irene 10/25 docs/architecture/blocks/07-cim-interface.md（commit f4a08a8、f4a08a8 的 Block10–12 補充）
CIM.block({
  id: 'cim-interface',
  owner: ['tbd'],
  ownerFrom: { zh: '10/25 新增區塊，舊頁面沒有對應檔案，待分配', en: 'New on 10/25 with no predecessor file; to be assigned' },
  kind: 'rtl',
  stage: 'design',
  updated: '2026-10-25',
  ref: {
    no: '07', diagram: 'arch/07-cim-interface.svg', src: 'docs/architecture/07-cim-interface/',
    status: { zh: 'Hardware v1：47 個儲存 bit、一次一筆、共用的 16-bit 寫入／乘積／高半字暫存器、16-bit 低半字暫存器。客製時序和 RTL 都還沒驗證。', en: 'Hardware v1: 47 stored bits, one outstanding command, a shared 16-bit write/product/high-word register and a 16-bit low-word register. Custom timing and RTL unverified.' }
  },
  changed: [
    { zh: '新的區塊：controller 和客製記憶體之間的邏輯交易邊界（DOCX §4 把它和 WL driver／pulse generator 分開）。', en: 'New block: the logical transaction boundary between the controller and the custom memories (DOCX §4 separates it from the WL driver / pulse generator).' },
    { zh: '取代舊頁面的「結果緩衝」和 DOUT 暫存器：乘積在 CCU stall 時存在 DATA_REG；DOMEM 低／高半字在這裡組回 32 bit，不另加 32-bit bank。', en: 'Replaces the old result buffer and DOUT register: products wait in DATA_REG during CCU stalls; DOMEM low/high halves are reassembled here without an extra 32-bit bank.' }
  ],
  name:   { zh: '07 CIM Interface（合成）', en: '07 CIM Interface (synthesized)' },
  short:  { zh: '07 CI', en: '07 CI' },
  oneLine: {
    zh: '收下 controller 的操作、AGU 的位址和寫入資料，在客製週邊執行期間一直保持住，回應在 controller／CCU stall 時也不會掉。',
    en: 'Captures the controller’s operation, the AGU address and any write data, holds them while the custom periphery works, and returns a response that cannot be lost when the controller or CCU stalls.'
  },
  tasks: [
    { zh: '暫存器：`CMD_REG[8:0]`（TARGET2、OP2、ADDR5）、`DATA_REG[15:0]`、`LO_REG[15:0]`、`STATE_REG[2:0]`、`ERROR_REG`、`LOW_PENDING`、`RAW_VALID`（共 47 bit）。', en: 'Registers: `CMD_REG[8:0]` (TARGET2, OP2, ADDR5), `DATA_REG[15:0]`, `LO_REG[15:0]`, `STATE_REG[2:0]`, `ERROR_REG`, `LOW_PENDING`, `RAW_VALID` (47 bits).', done: false },
    { zh: 'FSM：IDLE → ISSUE → WAIT → RESP → IDLE，錯誤 ack 或作廢 → HALT（只有 RST_N 能離開）。', en: 'FSM: IDLE → ISSUE → WAIT → RESP → IDLE; error ack or invalidation → HALT (only RST_N leaves).', done: false },
    { zh: '照下面的握手式子；只在相關的接受事件 capture；WAIT 不重發命令、RESP 不重新 capture。', en: 'Use the handshake equations below; capture only on the relevant accepted event; WAIT never reissues and RESP never recaptures.', done: false },
    { zh: '**不要**把 `invalidate_job` 放進 `ci_rsp_valid` 的組合式（它是由那個回應產生的，會形成迴圈）；作廢在錯誤被接受之後同步進 HALT。', en: '**Do not** put `invalidate_job` into the combinational `ci_rsp_valid` (it is generated from that response—a loop); invalidation enters HALT synchronously after the error is accepted.', done: false },
    { zh: '低／高半字：任何新請求清 RAW_VALID；低半字讀取成功 → LO_REG、LOW_PENDING；高半字讀取成功 → DATA_REG、RAW_VALID；沒有低半字的高半字讀取在本地拒絕。', en: 'Low/high halves: any new request clears RAW_VALID; successful low read → LO_REG, LOW_PENDING; successful high read → DATA_REG, RAW_VALID; a high read without a low is rejected locally.', done: false },
    { zh: '先用行為模型的週邊 stub 測：六種合法 target/op、非法組合、一次一筆、A 之後欄位穩定、B/C/D 前的 backpressure、不重複命令/MAC、低／高順序、raw 在後處理期間保持、reset/test/HALT。', en: 'Test with a behavioural periphery stub first: six legal target/op combinations, illegal ones, one outstanding, fields stable after A, backpressure before B/C/D, no duplicate command/MAC, low/high order, raw held through post, reset/test/HALT.', done: false }
  ],
  deliver: [
    { zh: '`cim_if.v`、週邊行為 stub、測試平台（隨機 stall）。', en: '`cim_if.v`, a periphery behavioural stub, and a randomized-stall testbench.' }
  ],
  questions: [
    { zh: '共用 DATA_REG 只在「一次一筆、後處理時不發新命令」的排程下成立；之後要重疊的話要重新設計。', en: 'Sharing DATA_REG only works with one outstanding operation and no new command during post-processing; any later overlap needs a redesign.' },
    { zh: '低／高半字是同一個 slot 目前靠 controller 保證（模擬裡 assert `dm_addr[3:1]` 相同），沒有硬體 tag 比對。', en: 'Low/high halves belonging to the same slot is a controller guarantee (assert matching `dm_addr[3:1]` in simulation); there is no hardware tag check.' }
  ],
  tables: [
    { title: { zh: '暫存器與共用（共 47 bit）', en: 'Registers and sharing (47 bits)' },
      head: [{ zh: '暫存器', en: 'Register' }, 'Bit', { zh: '內容', en: 'Contents' }],
      rows: [
        ['CMD_REG', '9', { zh: 'TARGET2、OP2、ADDR5；交易與回應期間保持', en: 'TARGET2, OP2, ADDR5; held through the transaction and response' }],
        ['DATA_REG', '16', { zh: '寫入 payload，或乘積，或 DOMEM 高半字（這個排程裡不會同時用）', en: 'Write payload, or products, or DOMEM high word (never at the same time here)' }],
        ['LO_REG', '16', { zh: 'DOMEM 低半字', en: 'DOMEM low word' }],
        ['STATE_REG', '3', 'IDLE, ISSUE, WAIT, RESP, HALT'],
        ['ERROR_REG', '1', { zh: '保持住的成功／錯誤', en: 'Held success/error' }],
        ['LOW_PENDING', '1', { zh: '有一個成功的低半字等高半字', en: 'A successful low word awaits the high read' }],
        ['RAW_VALID', '1', '{DATA_REG, LO_REG} = 1 × signed32']
      ] },
    { title: { zh: '合法操作', en: 'Legal operations' },
      head: [{ zh: '操作', en: 'Operation' }, { zh: '存的位址', en: 'Address' }, { zh: '存的寫入資料', en: 'Write data' }, { zh: '成功回應時', en: 'On success' }],
      rows: [
        ['Weight WRITE', 'ws_addr5', 'host_w_data16', { zh: '只有狀態；controller 加權重計數', en: 'Status only; controller counts the weight row' }],
        ['Weight READ', 'ws_addr5', '—', { zh: '週邊保留 16-bit 權重 plane 給 DAMEM；CI 只回狀態', en: 'Periphery keeps the 16-bit plane for DAMEM; CI returns status' }],
        ['DAMEM WRITE', '{0, da_row4}', 'fmt_row_data16', { zh: '只有狀態；controller 加 k', en: 'Status only; controller advances k' }],
        ['DAMEM COMPUTE', '{0, da_col4}', '—', { zh: '16 個正規化乘積存進 DATA_REG', en: '16 normalized products into DATA_REG' }],
        ['DOMEM WRITE', '{0, dm_addr4}', 'dm_addr[0] ? ccu_acc[31:16] : ccu_acc[15:0]', { zh: '只有狀態；高半字後才 commit', en: 'Status only; commit after the high write' }],
        ['DOMEM READ low', '{0, dm_addr4}, LSB 0', '—', { zh: '存 LO_REG、設 LOW_PENDING', en: 'Capture LO_REG, set LOW_PENDING' }],
        ['DOMEM READ high', '{0, dm_addr4}, LSB 1', '—', { zh: '需要 LOW_PENDING；存 DATA_REG、設 RAW_VALID', en: 'Needs LOW_PENDING; capture DATA_REG, set RAW_VALID' }]
      ],
      note: { zh: '不支援的 target/op 不發 macro 命令，直接回錯誤。', en: 'Unsupported target/op combinations return an error without a macro command.' } },
    { title: { zh: '四個不同的邊緣（不假設一拍完成）', en: 'Four distinct edges (no one-clock completion assumed)' },
      head: [{ zh: '事件', en: 'Event' }, { zh: '存／看到什麼', en: 'Stored / observed' }, { zh: '之後誰可以改', en: 'Who may change afterwards' }],
      rows: [
        ['A: ci_req_fire', { zh: '存命令、位址、寫入資料', en: 'Capture command, address, write data' }, { zh: 'formatter／主機可以放掉 payload', en: 'Formatter/host may release the payload' }],
        ['B: m_req_fire', { zh: '週邊接受命令', en: 'Periphery accepts the command' }, { zh: 'CI 在整個實體操作期間保持', en: 'CI still holds it through the physical operation' }],
        ['C: m_rsp_fire', { zh: '安全完成；存乘積／讀值／錯誤', en: 'Safe completion; capture products / read word / error' }, { zh: '週邊可以放掉結果', en: 'Periphery may release its result' }],
        ['D: ci_rsp_fire', { zh: 'controller／CCU 接受一次', en: 'Controller/CCU accepts once' }, { zh: 'controller 前進；CI 回 IDLE 或 HALT', en: 'Controller advances; CI returns to IDLE or HALT' }]
      ] }
  ],
  code: `// cim_if.v — synthesized CIM interface (Irene 10/25 hardware proposal v1; not simulated)
module cim_if (
  input  wire        CLK, RST_N, TEST_SCAN,
  input  wire        job_init, invalidate_job,
  // controller
  input  wire        ci_req_valid,
  input  wire [1:0]  ci_target, ci_op,       // 00 WS / 01 DAMEM / 10 DOMEM ; 00 READ / 01 WRITE / 10 COMPUTE
  output wire        ci_req_ready, ci_idle,
  output wire        ci_rsp_valid, ci_rsp_error,
  input  wire        ci_rsp_ready,
  // AGU addresses and data sources
  input  wire [4:0]  ws_addr,
  input  wire [3:0]  da_row, da_col, dm_addr,
  input  wire [15:0] host_w_data, fmt_row_data,
  input  wire [31:0] ccu_acc,
  // CCU / post-processing
  output wire [15:0] ci_prod_data,
  output wire        ci_prod_valid,
  output wire [31:0] raw_data,
  output wire        raw_valid,
  // custom periphery (B08)
  output wire        m_req_valid,
  input  wire        m_req_ready, m_idle,
  output wire [1:0]  m_target, m_op,
  output wire [4:0]  m_addr,
  output wire [15:0] m_wdata,
  input  wire        m_rsp_valid, m_rsp_error, m_quiescent,
  input  wire [15:0] m_rdata,
  output wire        m_rsp_ready
);
  localparam IDLE = 3'd0, ISSUE = 3'd1, WAIT = 3'd2, RESP = 3'd3, HALT = 3'd4;
  reg [2:0]  STATE_Q;  reg [8:0] CMD_REG;  reg [15:0] DATA_REG, LO_REG;
  reg        ERROR_REG, LOW_PENDING, RAW_VALID;
  wire cmd_is_DAMEM_COMPUTE = (CMD_REG[8:7] == 2'b01) && (CMD_REG[6:5] == 2'b10);
  wire run = RST_N && !TEST_SCAN;
  assign ci_idle       = run && (STATE_Q == IDLE) && m_idle;
  assign ci_req_ready  = ci_idle;
  assign m_req_valid   = run && (STATE_Q == ISSUE);
  assign m_rsp_ready   = run && (STATE_Q == WAIT) && m_quiescent;
  assign ci_rsp_valid  = run && (STATE_Q == RESP);       // never masked by invalidate_job
  assign ci_rsp_error  = ERROR_REG;
  assign ci_prod_valid = ci_rsp_valid && !ERROR_REG && cmd_is_DAMEM_COMPUTE;
  assign ci_prod_data  = ci_prod_valid ? DATA_REG : 16'd0;
  assign raw_valid     = run && RAW_VALID && (STATE_Q != HALT);
  assign raw_data      = raw_valid ? {DATA_REG, LO_REG} : 32'd0;
  // TODO: field capture on ci_req_fire; response capture on m_rsp_fire; low/high metadata; HALT on error ack
endmodule`,
  about: [
    { zh: 'CI 是合成的數位電路：不產生電晶體層級的 precharge／wordline／sense 脈衝、不乘、不加總。', en: 'CI is synthesized logic: it makes no transistor-level precharge/wordline/sense pulses, does not multiply and does not add the dot product.' },
    { zh: '一次只有一筆、沒有佇列。CI 接受、週邊接受、實體完成、controller 接受回應是四個不同事件，中間可以有任意 stall。', en: 'One outstanding operation, no queue. CI acceptance, periphery acceptance, physical completion and response consumption are four distinct events with arbitrary stalls between them.' },
    { zh: '`m_idle` ≠ `m_quiescent`：陣列可以已經安靜但還保持著邏輯回應。CI 只在 WAIT 且 quiescent 時接受週邊完成。', en: '`m_idle` ≠ `m_quiescent`: the array can be quiet while a logical response is still held. CI accepts completion only in WAIT with quiescent.' },
    { zh: 'MAC_WAIT：`ccu_prod_valid = in_MAC_WAIT && ci_prod_valid`、`ci_rsp_ready = ci_rsp_error || ccu_prod_ready`、`mac_fire = ccu_prod_valid && ccu_prod_ready`——成功回應接受和 mac_fire 同一拍。', en: 'MAC_WAIT: `ccu_prod_valid = in_MAC_WAIT && ci_prod_valid`, `ci_rsp_ready = ci_rsp_error || ccu_prod_ready`, `mac_fire = ccu_prod_valid && ccu_prod_ready`—success acceptance and mac_fire are the same edge.' },
    { zh: '例子：低半字讀 0xBEEF → LO_REG；高半字讀 0xFFFF → DATA_REG、raw_data = 0xFFFFBEEF（signed −16657）。高半字失敗 → raw_valid 0、走錯誤恢復，不會發布半個結果。', en: 'Example: low read 0xBEEF → LO_REG; high read 0xFFFF → DATA_REG, raw_data = 0xFFFFBEEF (signed −16657). A failed high read leaves raw_valid 0 and goes to fault recovery—no half result is published.' },
    { zh: 'acc_clear／mac_en／ccu_sub 從 controller 經 CI 控制路由到 CCU（含 reset/test/HALT 遮罩），不是額外的狀態；DOT_INIT 清 CCU 不需要發 CI 請求。', en: 'acc_clear/mac_en/ccu_sub pass from the controller to the CCU through CI control routing (with reset/test/HALT masking)—no extra state; DOT_INIT clears the CCU without a CI request.' }
  ],
  signals: [
    { name: 'ci_req_ready / ci_idle', w: '1 / 1', from: 'cim-interface', to: 'controller', zh: '可以收新請求／沒有未完成的交易且週邊閒置。', en: 'Can capture a new request / nothing outstanding and periphery idle.' },
    { name: 'ci_rsp_valid / ci_rsp_error', w: '1 / 1', from: 'cim-interface', to: 'controller', zh: '保持住的實體完成狀態，或本地拒絕的命令。', en: 'Held physically completed status, or a locally rejected command.' },
    { name: 'ci_prod_data / ci_prod_valid', w: '16 / 1', from: 'cim-interface', to: 'ccu', zh: '成功的 DAMEM COMPUTE 回應：16 個正規化乘積，CCU stall 時保持。', en: 'Successful DAMEM COMPUTE response: 16 normalized products, held while the CCU stalls.' },
    { name: 'raw_data / raw_valid', w: '32 / 1', from: 'cim-interface', to: 'postproc', zh: '完整的 DOMEM 讀回 {DATA_REG, LO_REG}；controller 在 POST_REQ 時用。', en: 'Complete DOMEM readback {DATA_REG, LO_REG}; gated by the controller in POST_REQ.' },
    { name: 'm_req_valid / m_target / m_op / m_addr / m_wdata', w: '1 / 2 / 2 / 5 / 16', from: 'cim-interface', to: 'wl-driver', zh: 'ISSUE 時送出、整個交易保持的命令。', en: 'Command offered in ISSUE and held for the whole transaction.' },
    { name: 'm_rsp_ready', w: '1', from: 'cim-interface', to: 'wl-driver', zh: 'WAIT 且 quiescent 時接受週邊完成。', en: 'Accept periphery completion in WAIT when quiescent.' }
  ],
  params: {}
});
