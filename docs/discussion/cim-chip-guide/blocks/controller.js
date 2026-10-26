// 03 加速器控制器／命令序列器 ｜ 03 Accelerator controller / command sequencer — Jiawei（沿用 sequencer.js）
// 內容來源：Irene 10/25 docs/architecture/blocks/03-controller.md、03-controller-state-table.md（commit f4a08a8）
CIM.block({
  id: 'controller',
  owner: ['jiawei'],
  ownerFrom: { zh: '沿用舊 sequencer.js 的負責人，待組內確認', en: 'Carried over from the old sequencer.js; team to confirm' },
  kind: 'rtl',
  stage: 'design',
  updated: '2026-10-25',
  ref: {
    no: '03', diagram: 'arch/03-controller.svg', src: 'docs/architecture/03-controller/',
    status: { zh: 'Hardware v1、25 狀態計畫已定義；循序載入、錯誤後 reset＋重新載入已由 Irene 確認。沒有 RTL、電路或時序驗證。', en: 'Hardware v1 and the 25-state plan defined; sequential loading and reset/reload after errors confirmed by Irene. No RTL, circuit or timing verification yet.' }
  },
  changed: [
    { zh: '取代舊 sequencer：狀態機從 13 個（含 PUF、ASCON、ZEROIZE）變成 25 個，沒有安全流程。', en: 'Replaces the old sequencer: 13 states (with PUF, ASCON, ZEROIZE) become 25, with no security flow.' },
    { zh: '迴圈順序固定為 slot（g0/j0…3，再 g1/j0…3）→ q 0…7 → p 0…7；不做權重重用、不用兩個累加器。', en: 'Loop order is fixed: slot (g0/j0…3, then g1/j0…3) → q 0…7 → p 0…7. No weight reuse, no second accumulator.' },
    { zh: '計數器和位址搬到 AGU（04）；後處理是 Block 13；controller 只決定「何時」做什麼。', en: 'Counters/addresses moved to the AGU (04); post-processing is Block 13. The controller only decides when things happen.' },
    { zh: '每個記憶體操作用 valid/ready：一次只一筆、回應被接受才前進，stall 時不會重複算。', en: 'Every memory operation uses valid/ready: one outstanding, advance only on an accepted response, no double work on stalls.' }
  ],
  // 有安全（go）時要多做的事 ｜ Extra work if security is a go
  secWith: [
    { zh: '開機：`PUF_EVAL` → `KEY_RECON` → IDLE；做不出金鑰 → FAULT。', en: 'Power-up: `PUF_EVAL` → `KEY_RECON` → IDLE; no key → FAULT.' },
    { zh: 'LOAD_W：先 ASCON 解密再寫；32 個 row 寫完做 `AUTH`，tag 不符 → `ZEROIZE`。', en: 'LOAD_W: ASCON decrypts before each write; after 32 rows `AUTH` checks the tag, mismatch → `ZEROIZE`.' },
    { zh: '權重通過 AUTH 才接受 START。', en: 'START is accepted only after AUTH passes.' }
  ],
  name:   { zh: '03 加速器控制器', en: '03 Accelerator controller' },
  short:  { zh: '03 Controller', en: '03 Controller' },
  oneLine: {
    zh: '25 狀態的 FSM（`STATE_REG[4:0]`）：決定什麼操作在什麼時候做；位址交給 AGU、記憶體交易交給 CI、實體時序交給 B08。',
    en: 'A 25-state FSM (`STATE_REG[4:0]`) that decides which operation happens when; addresses come from the AGU, transactions from CI, physical timing from B08.'
  },
  tasks: [
    { zh: '寫 `STATE_REG[4:0]`（reset → IDLE）、次態邏輯、輸出解碼；狀態與轉移照「控制流程」的 25 狀態圖。', en: 'Write `STATE_REG[4:0]` (reset → IDLE), next-state logic and output decode; states and transitions follow the 25-state diagram in Control flow.', done: false },
    { zh: '事件判定：`ci_req_fire = valid && ready`、`ci_rsp_fire = valid && ready`；REQ 狀態只在接受那一拍離開，WAIT 狀態不會重送請求。', en: 'Event qualification: `ci_req_fire = valid && ready`, `ci_rsp_fire = valid && ready`. REQ states leave only on acceptance; WAIT states never reissue a request.', done: false },
    { zh: 'MAC_WAIT：`ci_rsp_ready = ci_rsp_error || ccu_prod_ready`；成功時 `mac_fire` 和回應接受同一拍，p/q 只前進一次；錯誤 → FAULT、不做運算。', en: 'MAC_WAIT: `ci_rsp_ready = ci_rsp_error || ccu_prod_ready`. On success `mac_fire` is the same edge as response acceptance and p/q advance once; on error → FAULT with no arithmetic.', done: false },
    { zh: '守門：`start_ready = IDLE && RST_N && !TEST_SCAN && ci_idle && weights_complete && input_bank_ready && out_can_start`。', en: 'Guard: `start_ready = IDLE && RST_N && !TEST_SCAN && ci_idle && weights_complete && input_bank_ready && out_can_start`.', done: false },
    { zh: 'LOAD_W：只在 IDLE、位址合法、CI ready 時接受 → HOST_W_WAIT；只有成功回應才發 `w_load_step`。LOAD_X 直接寫 input buffer，不需要等待狀態。', en: 'LOAD_W: accepted only in IDLE with a legal address and CI ready → HOST_W_WAIT; only a successful response emits `w_load_step`. LOAD_X writes the input buffer directly and needs no wait state.', done: false },
    { zh: '寫回順序：最後一次 `mac_fire` 在邊緣 E，低半字最早 E+1 才被 CI 接受；`dot_commit` 只在高半字寫入成功之後。', en: 'Write-back order: the last `mac_fire` is edge E; the low-word request is accepted at E+1 at the earliest; `dot_commit` only after the high-word write succeeds.', done: false },
    { zh: '狀態／計數輸出：`job_active`（code 2…23）、`service_busy`（= HOST_W_WAIT）、`dot_commit`、`wait_tick`、`state_code = {3\'b000, state_Q}`、`DONE_IRQ`。', en: 'Status/counter outputs: `job_active` (codes 2…23), `service_busy` (= HOST_W_WAIT), `dot_commit`, `wait_tick`, `state_code = {3\'b000, state_Q}`, `DONE_IRQ`.', done: false },
    { zh: '測試平台：合法與被拒的載入、缺資料時 START、任意延遲的請求／回應、回應保持到被接受、stall 時不重複 MAC/commit、低／高半字部分失敗、FAULT → reset → 重新載入、test 遮罩。', en: 'Testbench: legal and rejected loads, START with missing data, arbitrary request/response delays, responses held until accepted, no duplicate MAC/commit on stalls, partial low/high failure, FAULT → reset → reload, test masking.', done: false }
  ],
  deliver: [
    { zh: '`controller.v`、測試平台（可先接各區塊的行為模型）。', en: '`controller.v` and its testbench (behavioural models of the other blocks first).' },
    { zh: '整合測試：完整 job 和 stall／錯誤注入。', en: 'Integration test: full jobs with stall and error injection.' }
  ],
  questions: [
    { zh: '如果回應一直不回來，controller 會一直等；不加 watchdog，由主機／testbench timeout 後 reset。timeout 長度未定。', en: 'If a response never returns the controller waits forever; no watchdog—the host/testbench times out and resets. Timeout length undecided.' },
    { zh: 'CI 錯誤回應只能在實體週邊安靜之後才 ack——這是要驗證的介面／電路要求。', en: 'A CI error may be acknowledged only after the periphery is quiescent—an interface/circuit requirement to verify.' }
  ],
  tables: [
    { title: { zh: '25 個狀態（5-bit 編碼）', en: 'The 25 states (5-bit codes)' },
      head: ['Code', { zh: '狀態', en: 'State' }, { zh: '動作', en: 'Action' }, { zh: '成功時去哪', en: 'Success transition' }],
      rows: [
        ['0', 'IDLE', { zh: '判定 START 或主機載入；LOAD_X 在 buffer 完成', en: 'Qualify START or host load; LOAD_X completes in the buffer' }, 'START→DA_REQ; LOAD_W→HOST_W_WAIT'],
        ['1', 'HOST_W_WAIT', { zh: '收一個權重寫入回應；成功才加載入計數', en: 'Accept one weight-write response; success advances the load count' }, 'success→IDLE; error→FAULT'],
        ['2', 'DA_REQ', { zh: 'format_en；row 資料有效才送 DAMEM 寫入', en: 'format_en; DAMEM write valid only with row data' }, 'accepted→DA_WAIT'],
        ['3', 'DA_WAIT', { zh: '等 DAMEM row 寫完；成功才加 k', en: 'Wait for the DAMEM row write; advance k only on success' }, 'last_row→DOT_INIT; else→DA_REQ'],
        ['4', 'DOT_INIT', { zh: '清累加器；p/q 歸 0', en: 'Clear accumulator; reset p/q' }, '→W_REQ'],
        ['5', 'W_REQ', { zh: '權重 SRAM 讀取請求', en: 'Weight SRAM read request' }, 'accepted→W_WAIT'],
        ['6', 'W_WAIT', { zh: '收權重讀取；選到的 plane 保持住', en: 'Accept the read; keep the plane held' }, 'success→P_REQ'],
        ['7', 'P_REQ', { zh: 'DAMEM 對選定的 column／plane 運算', en: 'DAMEM compute for the selected column / plane' }, 'accepted→MAC_WAIT'],
        ['8', 'MAC_WAIT', { zh: 'CCU ready 時收成功的乘積回應；一次 mac_fire', en: 'Accept a successful product when the CCU is ready; one mac_fire' }, 'p<7→P_REQ; p=7,q<7→W_REQ; p=q=7→LO_WREQ'],
        ['9', 'LO_WREQ', { zh: '寫累加器低 16 bit；half_sel 0', en: 'Write accumulator low 16; half_sel 0' }, 'accepted→LO_WWAIT'],
        ['10', 'LO_WWAIT', { zh: '等低半字實體寫完', en: 'Wait for the physical low write' }, 'success→HI_WREQ'],
        ['11', 'HI_WREQ', { zh: '寫保持住的高 16 bit；half_sel 1', en: 'Write the held high 16; half_sel 1' }, 'accepted→HI_WWAIT'],
        ['12', 'HI_WWAIT', { zh: '等高半字完成；成功發 dot_commit', en: 'Wait for the high word; success emits dot_commit' }, 'success→DOT_NEXT'],
        ['13', 'DOT_NEXT', { zh: '還有就換下一個 slot；兩個寫入完成前不清 CCU', en: 'Next slot if any; never clear the CCU before both writes' }, 'last_slot→POST_INIT; else→DOT_INIT'],
        ['14', 'POST_INIT', { zh: 'slot 歸 0 準備讀出', en: 'Reset the shared slot to 0 for readout' }, '→LO_RREQ'],
        ['15', 'LO_RREQ', { zh: '讀 DOMEM 低 16；half_sel 0', en: 'Read DOMEM low 16; half_sel 0' }, 'accepted→LO_RWAIT'],
        ['16', 'LO_RWAIT', { zh: '低半字存進 CI', en: 'Capture the low half inside CI' }, 'success→HI_RREQ'],
        ['17', 'HI_RREQ', { zh: '讀 DOMEM 高 16；half_sel 1', en: 'Read DOMEM high 16; half_sel 1' }, 'accepted→HI_RWAIT'],
        ['18', 'HI_RWAIT', { zh: '高半字存進 CI、組成 signed32', en: 'Capture the high half, assemble signed32 in CI' }, 'success→POST_REQ'],
        ['19', 'POST_REQ', { zh: '把穩定的 raw sum 和通道交給後處理', en: 'Present the stable raw sum and channel to post-processing' }, 'accepted→POST_WAIT'],
        ['20', 'POST_WAIT', { zh: '輸出 byte 存進 bank 後才算完成', en: 'Complete only after the byte is stored in the output bank' }, 'success→POST_NEXT'],
        ['21', 'POST_NEXT', { zh: '這個 slot 的 byte 存好後換下一個', en: 'Advance slot after its byte is stored' }, 'last_slot→PUBLISH; else→LO_RREQ'],
        ['22', 'PUBLISH', { zh: '用 valid/ready 發布完整 8-byte bank', en: 'Publish the complete 8-byte bank with valid/ready' }, 'accepted→FINISH'],
        ['23', 'FINISH', { zh: '一次 job_done 和 input_release；最後一個計數 clock', en: 'One job_done and input_release; last counted clock' }, '→IDLE'],
        ['24', 'FAULT', { zh: '不發新請求、不更新 MAC；等 reset', en: 'No new requests or MAC updates; wait for reset' }, 'RST_N→IDLE; reload required']
      ],
      note: { zh: '回應狀態收到服務錯誤時，錯誤轉移蓋過成功轉移。非法狀態碼解成安全的無動作並進 FAULT。', en: 'In response states a service error overrides the success transition. Illegal codes decode to safe inactive controls and go to FAULT.' } },
    { title: { zh: '每個成功的 job 做多少事（操作次數，不是 clock 數）', en: 'Work per successful job (operation counts, not clocks)' },
      head: [{ zh: '操作', en: 'Operation' }, { zh: '次數', en: 'Count' }, { zh: '說明', en: 'Note' }],
      rows: [
        [{ zh: 'DAMEM row 寫入', en: 'DAMEM row writes' }, '16', '{A[1,k], A[0,k]}'],
        [{ zh: '權重 plane 讀取', en: 'Weight-plane reads' }, '64', { zh: '8 slot × 8 q；每個 plane 給 8 個 p 用', en: '8 slots × 8 q; each plane serves 8 p' }],
        [{ zh: 'bit-plane 更新（mac_fire）', en: 'Bit-plane updates (mac_fire)' }, '512', { zh: '8 slot × 8 q × 8 p', en: '8 slots × 8 q × 8 p' }],
        [{ zh: 'DOMEM 寫入／讀取', en: 'DOMEM writes / reads' }, '16 / 16', { zh: '每個 S32 結果低、高兩個 row', en: 'Low and high row per S32 result' }],
        [{ zh: '輸出 byte', en: 'Output bytes' }, '8', { zh: '後處理後發布', en: 'Published after post-processing' }]
      ] },
    { title: { zh: 'CI 目標／操作編碼', en: 'CI target / operation encoding' },
      head: [{ zh: '欄位', en: 'Field' }, '00', '01', '10', '11'],
      rows: [
        ['ci_target[1:0]', 'Weight SRAM', 'DAMEM', 'DOMEM', { zh: '保留', en: 'reserved' }],
        ['ci_op[1:0]', 'READ', 'WRITE', 'COMPUTE', { zh: '保留', en: 'reserved' }]
      ],
      note: { zh: 'target/op 決定資料來源：Weight WRITE 用主機 payload、DAMEM WRITE 用 formatter、DOMEM WRITE 用 CCU 的某一半。不需要另外的資料來源暫存器。', en: 'Target/op pick the data source: Weight WRITE uses the host payload, DAMEM WRITE the formatter, DOMEM WRITE the selected CCU half. No extra source register.' } }
  ],
  code: `// controller.v — 25-state accelerator controller (Irene 10/25 hardware proposal v1; not simulated)
module controller (
  input  wire       CLK, RST_N, TEST_SCAN,
  // CSR
  input  wire       start_fire, done_flag, error_flag,
  output wire       start_ready, job_active, service_busy, job_done, error_event, dot_commit, wait_tick,
  output wire [7:0] state_code,          // {3'b000, STATE_REG}
  output wire       input_ready, weights_ready, output_ready,
  // serial routing (payloads go straight to their existing targets)
  input  wire       host_w_valid, host_x_valid,
  input  wire [7:0] host_w_addr, host_x_addr,
  output wire       host_w_ready, host_w_error, host_x_ready, host_x_error, in_write_valid,
  // AGU
  input  wire       weights_complete, w_load_addr_ok, last_row, last_p, last_q, last_slot,
  output wire       job_init, row_step, plane_init, p_step, q_step, slot_step, post_init,
  output wire       w_load_restart, w_load_step, invalidate_job, half_sel, host_w_sel, host_out_sel,
  // input buffer / formatter
  input  wire       input_bank_ready, in_write_ready, in_write_error, fmt_row_valid,
  output wire       input_lock, input_release, format_en, row_accept,
  // CIM interface
  input  wire       ci_req_ready, ci_rsp_valid, ci_rsp_error, ci_idle, raw_valid,
  output wire       ci_req_valid, ci_rsp_ready,
  output wire [1:0] ci_target, ci_op,    // 00 WS / 01 DAMEM / 10 DOMEM ; 00 READ / 01 WRITE / 10 COMPUTE
  // CCU (routed through CI control)
  input  wire       ccu_prod_ready, mac_fire,
  output wire       acc_clear, mac_en, ccu_sub,
  // post-processing / output buffer
  input  wire       post_req_ready, post_rsp_valid, post_rsp_error, out_can_start, out_publish_ready,
  output wire       post_req_valid, post_rsp_ready, out_begin_job, out_publish_valid, out_invalidate,
  output wire       DONE_IRQ
);
  localparam IDLE=5'd0, HOST_W_WAIT=5'd1, DA_REQ=5'd2, DA_WAIT=5'd3, DOT_INIT=5'd4, W_REQ=5'd5, W_WAIT=5'd6,
             P_REQ=5'd7, MAC_WAIT=5'd8, LO_WREQ=5'd9, LO_WWAIT=5'd10, HI_WREQ=5'd11, HI_WWAIT=5'd12,
             DOT_NEXT=5'd13, POST_INIT=5'd14, LO_RREQ=5'd15, LO_RWAIT=5'd16, HI_RREQ=5'd17, HI_RWAIT=5'd18,
             POST_REQ=5'd19, POST_WAIT=5'd20, POST_NEXT=5'd21, PUBLISH=5'd22, FINISH=5'd23, FAULT=5'd24;
  reg [4:0] STATE_REG;
  assign state_code   = {3'b000, STATE_REG};
  assign job_active   = (STATE_REG >= DA_REQ) && (STATE_REG <= FINISH);
  assign service_busy = (STATE_REG == HOST_W_WAIT);
  assign start_ready  = (STATE_REG == IDLE) && RST_N && !TEST_SCAN && ci_idle &&
                        weights_complete && input_bank_ready && out_can_start;
  assign mac_en       = (STATE_REG == MAC_WAIT);            // state permission, not mac_fire
  wire   in_wait      = (STATE_REG == HOST_W_WAIT) || (STATE_REG == DA_WAIT) || (STATE_REG == W_WAIT) ||
                        (STATE_REG == LO_WWAIT) || (STATE_REG == HI_WWAIT) || (STATE_REG == LO_RWAIT) || (STATE_REG == HI_RWAIT);
  assign ci_rsp_ready = (STATE_REG == MAC_WAIT) ? (ci_rsp_error | ccu_prod_ready) : in_wait;
  assign row_accept   = (STATE_REG == DA_REQ) && ci_req_valid && ci_req_ready;
  assign DONE_IRQ     = (done_flag | error_flag) & ~TEST_SCAN;

  // TODO 1: next-state logic from the 25-state table; error responses override success
  // TODO 2: request/response handshakes; hold command/address until ci_req_fire
  // TODO 3: AGU events only on accepted successful events; half_sel from LO/HI states
  // TODO 4: wait_tick = blocked REQ / WAIT without completion / blocked PUBLISH (0 on acceptance edges)
endmodule`,
  about: [
    { zh: '分工：controller 決定「什麼時候」、AGU 給「哪裡」、CI 負責一筆邏輯記憶體交易、B08 負責實體 WL／precharge／sense／write 時序。controller 不產生類比脈衝寬度，也不重做 datapath 的運算。', en: 'Roles: the controller decides when, the AGU says where, CI owns one logical memory transaction, B08 owns physical WL/precharge/sense/write timing. The controller makes no analog pulse widths and does not duplicate datapath arithmetic.' },
    { zh: '映射：DAMEM row k = {A[1,k], A[0,k]}、運算選 column 8g+p；權重 row 8j+q 提供 16 個權重的 bit q；slot s = 4g+j 用 DOMEM row 2s（低）、2s+1（高）。q7 用減的（signed weight），其他 q 用加的。', en: 'Mapping: DAMEM row k = {A[1,k], A[0,k]}, compute selects column 8g+p; weight row 8j+q gives bit q of 16 weights; slot s = 4g+j uses DOMEM rows 2s (low) and 2s+1 (high). q7 subtracts (signed weight), other q add.' },
    { zh: '暫存器只有 5 bit 狀態；計數器在 AGU／CSR，資料暫存器在 serial／CI／datapath。payload（activation、權重、乘積、32-bit sum）不經過 STATE_REG。', en: 'Only 5 state bits here; counters live in AGU/CSR, payload registers in serial/CI/datapath. Activations, weights, products and 32-bit sums never pass through STATE_REG.' },
    { zh: '輸入 bank：START 時 `input_lock`、成功 FINISH 時 `input_release`（清 byte 數、換 bank）；錯誤時 `invalidate_job`。權重可以留給下一個 job，輸入每次要重新載入。', en: 'Input bank: `input_lock` on START, `input_release` on successful FINISH (clear byte count, toggle bank); `invalidate_job` on faults. Weights can stay for the next job; inputs must be reloaded each time.' },
    { zh: '第一版要求上一個 job 的輸出被讀走才能 START；ping-pong bank 保留，但沒有多 job 重疊的佇列。', en: 'v1 requires the previous output job to be consumed before START; ping-pong banks remain but there is no overlapped multi-job queue.' },
    { zh: 'FAULT：不再發請求或更新 MAC。CLEAR_STATUS 只清旗標，不會讓 controller 恢復；要 reset 晶片再重新載入設定、權重、輸入。reset 不清 SRAM。', en: 'FAULT: no new requests or MAC updates. CLEAR_STATUS only acknowledges flags; reset the chip, then reload configuration, weights and inputs. Reset does not erase SRAM.' }
  ],
  widgets: ['link-ctrl', 'link-timing'],
  signals: [
    { name: 'start_ready', w: '1', from: 'controller', to: 'config-status', zh: '可以接受 START（IDLE、資料齊、CI 閒、輸出 bank 可用）。', en: 'START is acceptable (IDLE, data complete, CI idle, output bank free).' },
    { name: 'host_w_ready / host_w_error', w: '1 / 1', from: 'controller', to: 'serial', zh: 'LOAD_W 同拍接受／錯誤（跳號、超範圍）。', en: 'Same-edge LOAD_W accept / error (out of order, out of range).' },
    { name: 'host_x_ready / host_x_error', w: '1 / 1', from: 'controller', to: 'serial', zh: 'LOAD_X 接受／錯誤，來自 input buffer。', en: 'LOAD_X accept / error, from the input buffer.' },
    { name: 'in_write_valid', w: '1', from: 'controller', to: 'input-buffer', zh: '選到的 LOAD_X，限合法載入階段。', en: 'Selected LOAD_X, gated to the legal load phase.' },
    { name: 'job_active / service_busy', w: '1 / 1', from: 'controller', to: 'config-status', zh: 'job 進行中（code 2…23）／權重寫入服務中。', en: 'Job in progress (codes 2…23) / weight-write service busy.' },
    { name: 'job_done / error_event', w: '1 / 1', from: 'controller', to: 'config-status', zh: '8 個輸出發布後的完成脈衝／服務錯誤脈衝。', en: 'Done pulse after all 8 outputs publish / service-fault pulse.' },
    { name: 'dot_commit', w: '1', from: 'controller', to: 'config-status', zh: '一個 dot 的兩個 DOMEM 寫入都成功；MAC_COUNT +16。', en: 'Both DOMEM writes of one dot succeeded; MAC_COUNT +16.' },
    { name: 'wait_tick', w: '1', from: 'controller', to: 'config-status', zh: '等記憶體／介面完成的一個 clock（STALL_COUNT）。', en: 'One clock waiting for memory/interface completion (STALL_COUNT).' },
    { name: 'state_code', w: '8', from: 'controller', to: 'config-status', zh: '{3\'b000, state_Q}，放進 STATUS[15:8]。', en: '{3\'b000, state_Q} into STATUS[15:8].' },
    { name: 'input_ready / weights_ready / output_ready', w: '1 / 1 / 1', from: 'controller', to: 'config-status', zh: '轉送各 buffer／AGU 的有效旗標到 STATUS。', en: 'Forward buffer/AGU validity to STATUS.' },
    { name: 'ci_req_valid / ci_target / ci_op', w: '1 / 2 / 2', from: 'controller', to: 'cim-interface', zh: '一次一筆邏輯記憶體操作。', en: 'One logical memory operation at a time.' },
    { name: 'ci_rsp_ready', w: '1', from: 'controller', to: 'cim-interface', zh: '接受 CI 保持住的回應（MAC_WAIT 時 = error OR ccu_prod_ready）。', en: 'Accept the held CI response (in MAC_WAIT = error OR ccu_prod_ready).' },
    { name: 'half_sel', w: '1', from: 'controller', to: 'agu', zh: '0 = 低 16、1 = 高 16；由 LO/HI 狀態決定，不是計數器。', en: '0 = low 16, 1 = high 16; derived from LO/HI states, not a counter.' },
    { name: 'host_w_sel / host_out_sel', w: '1 / 1', from: 'controller', to: 'agu', zh: '位址 MUX 選主機的 LOAD_W／READ_OUT 位址。', en: 'Address mux selects for host LOAD_W / READ_OUT.' },
    { name: 'job_init / row_step / plane_init / p_step / q_step / slot_step / post_init', w: '1 each', from: 'controller', to: 'agu', zh: '初始化或前進索引，只在定義好的成功事件。', en: 'Initialise or advance indices, only on defined successful events.' },
    { name: 'w_load_restart / w_load_step / invalidate_job', w: '1 each', from: 'controller', to: 'agu', zh: '重新開始／完成一個權重 row；錯誤時作廢 metadata（也送 buffer 與 CI）。', en: 'Restart / complete a weight row; invalidate metadata on faults (also to buffers and CI).' },
    { name: 'format_en / row_accept', w: '1 / 1', from: 'controller', to: 'formatter', zh: 'DA_REQ 時讀 byte；CI 收下 row 的那一拍。', en: 'Read bytes in DA_REQ; the edge CI takes the row.' },
    { name: 'input_lock / input_release', w: '1 / 1', from: 'controller', to: 'input-buffer', zh: 'START 鎖住 bank；成功 FINISH 釋放並換 bank。', en: 'Lock the bank on START; release and toggle on successful FINISH.' },
    { name: 'acc_clear / mac_en / ccu_sub', w: '1 / 1 / 1', from: 'controller', to: 'ccu', zh: 'DOT_INIT 清除；MAC_WAIT 允許；q7 時減（經 CI 控制路由）。', en: 'Clear in DOT_INIT; permit in MAC_WAIT; subtract on q7 (via CI control routing).' },
    { name: 'post_req_valid / post_rsp_ready', w: '1 / 1', from: 'controller', to: 'postproc', zh: '交出 raw sum；等輸出 byte 存好。', en: 'Present the raw sum; wait for the stored output byte.' },
    { name: 'out_begin_job / out_publish_valid / out_invalidate', w: '1 / 1 / 1', from: 'controller', to: 'output-buffer', zh: '保留空 bank／發布 8 個輸出／作廢未完成的 job。', en: 'Reserve an empty bank / publish all 8 outputs / invalidate an incomplete job.' },
    { name: 'DONE_IRQ', w: '1', from: 'controller', to: 'host', zh: '(done_flag OR error_flag) AND !TEST_SCAN，接到 pad；主機讀 STATUS 分辨成功或錯誤。', en: '(done_flag OR error_flag) AND !TEST_SCAN to the pad; the host reads STATUS to tell success from fault.' }
  ],
  params: {}
});
