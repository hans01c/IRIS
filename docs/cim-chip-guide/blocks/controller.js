// Word-parallel revision; original verification tasks retained and updated.
CIM.block({
  "id": "controller",
  "owner": [
    "jiawei"
  ],
  "ownerFrom": {
    "zh": "沿用舊 sequencer.js 的負責人，待組內確認",
    "en": "Carried over from the old sequencer.js; team to confirm"
  },
  "kind": "rtl",
  "stage": "design",
  "updated": "2026-11-11",
  "ref": {
    "no": "03",
    "diagram": null,
    "src": "docs/architecture/03-controller/",
    "status": {
      "zh": "10/26 word-parallel revision；尚未完成 RTL／電路驗證。",
      "en": "10/26 word-parallel revision; RTL/circuit verification pending."
    }
  },
  "changed": [
    {
      "zh": "11/11（Ana 提案，待 Jiawei 確認）：所有記憶體存取都經過 07，只有 07 能對 08 下命令。開機時 07 交給 PUF 用（`boot = ~key_valid`），controller 在 `PUF_EVAL`／`KEY_RECON` 不發 CI 請求，key 做好後才拿回 07。LOAD_W 的資料是密文，交給 ASCON；ASCON 每解出一個 16-bit 字（`asc_w_valid`），controller 才經 07 發 WS WRITE。`host_w_data` 不再直接進 07，沒有明文的權重寫入路。寫入位址改用 AGU 的 `W_COUNT`（`w_wr_sel`），LOAD_W 的順序用 `CT_COUNT` 檢查（`ct_step`）；ZEROIZE 拉 `zeroize`，讓 07 的寫入資料變 0。",
      "en": "11/11 (Ana's proposal, Jiawei to confirm): every memory access goes through 07, and only 07 sends commands to 08. At power-up 07 is lent to the PUF (`boot = ~key_valid`): the controller sends no CI request in `PUF_EVAL` / `KEY_RECON` and takes 07 back after the key is ready. LOAD_W data is ciphertext and goes to ASCON; the controller sends a WS WRITE through 07 only when ASCON has a 16-bit plaintext word (`asc_w_valid`). `host_w_data` no longer goes straight to 07, so there is no plaintext weight path. The write address now comes from the AGU's `W_COUNT` (`w_wr_sel`) and LOAD_W order is checked with `CT_COUNT` (`ct_step`); ZEROIZE raises `zeroize` so 07 writes 0."
    },
    {
      "zh": "10/30：確認做安全功能；原本「有安全時要多做」的項目併進工作清單。",
      "en": "10/30: security confirmed; the former “extra work with security” items are now regular tasks."
    },
    {
      "zh": "10/26：恢復 raw256 → Group MUX128 → 16×8-bit CCU；其他新介面保留。",
      "en": "10/26: restore raw256 → Group MUX128 → 16×8-bit CCU; preserve compatible newer interfaces."
    }
  ],
  "name": {
    "zh": "03 Accelerator controller",
    "en": "03 Accelerator controller"
  },
  "short": {
    "zh": "03 Controller",
    "en": "03 Controller"
  },
  "oneLine": {
    "zh": "25-state controller：每個 slot 用 q7→q0，8 次 word update；一次一筆記憶體交易，全部經過 07。",
    "en": "25-state controller: q7→q0, eight word updates per slot; one memory transaction at a time, always through 07."
  },
  "tasks": [
    {
      "zh": "寫 `STATE_REG[4:0]`（reset → IDLE）、次態邏輯、輸出解碼；狀態與轉移照「控制流程」的 25 狀態圖。",
      "en": "Write `STATE_REG[4:0]` (reset → IDLE), next-state logic and output decode; states and transitions follow the 25-state diagram in Control flow.",
      "done": false
    },
    {
      "zh": "事件判定：`ci_req_fire = valid && ready`、`ci_rsp_fire = valid && ready`；REQ 狀態只在接受那一拍離開，WAIT 狀態不會重送請求。",
      "en": "Event qualification: `ci_req_fire = valid && ready`, `ci_rsp_fire = valid && ready`. REQ states leave only on acceptance; WAIT states never reissue a request.",
      "done": false
    },
    {
      "zh": "MAC_WAIT：`ci_rsp_ready = ci_rsp_error || ccu_prod_ready`；成功時 `mac_fire` 和回應接受同一拍，q 只前進一次；錯誤 → FAULT、不做運算。",
      "en": "MAC_WAIT: `ci_rsp_ready = ci_rsp_error || ccu_prod_ready`. On success `mac_fire` is the same edge as response acceptance and q advance once; on error → FAULT with no arithmetic.",
      "done": false
    },
    {
      "zh": "守門：`start_ready = IDLE && RST_N && !TEST_SCAN && ci_idle && weights_complete && input_bank_ready && out_can_start`。",
      "en": "Guard: `start_ready = IDLE && RST_N && !TEST_SCAN && ci_idle && weights_complete && input_bank_ready && out_can_start`.",
      "done": false
    },
    {
      "zh": "LOAD_W（16-bit 密文）：只在 IDLE、位址合法（= `CT_COUNT`，AGU 檢查）、ASCON 可以收時接受，資料交給 ASCON，同一拍發 `ct_step`。ASCON 每湊滿 128 bit 解一塊、拆成 8 個 16-bit 字；每個字（`asc_w_valid`）在 CI ready 時發一筆 WS WRITE（位址 `W_COUNT`，`w_wr_sel` = 1）→ HOST_W_WAIT，CI 收下那一拍發 `asc_w_accept`；只有成功回應才發 `w_load_step`。LOAD_X 直接寫 input buffer，不需要等待狀態。",
      "en": "LOAD_W (16-bit ciphertext): accepted only in IDLE with a legal address (= `CT_COUNT`, checked by the AGU) while ASCON can take data; the data goes to ASCON and `ct_step` pulses on the same edge. ASCON decrypts each 128-bit block into eight 16-bit words; for each word (`asc_w_valid`) the controller sends one WS WRITE when CI is ready (address `W_COUNT`, `w_wr_sel` = 1) → HOST_W_WAIT, and pulses `asc_w_accept` on the edge CI takes it; only a successful response emits `w_load_step`. LOAD_X writes the input buffer directly and needs no wait state.",
      "done": false
    },
    {
      "zh": "寫回順序：最後一次 `mac_fire` 在邊緣 E，低半字最早 E+1 才被 CI 接受；`dot_commit` 只在高半字寫入成功之後。",
      "en": "Write-back order: the last `mac_fire` is edge E; the low-word request is accepted at E+1 at the earliest; `dot_commit` only after the high-word write succeeds.",
      "done": false
    },
    {
      "zh": "狀態／計數輸出：`job_active`（code 2…23）、`service_busy`（= HOST_W_WAIT）、`dot_commit`、`wait_tick`、`state_code = {3'b000, state_Q}`、`DONE_IRQ`。",
      "en": "Status/counter outputs: `job_active` (codes 2…23), `service_busy` (= HOST_W_WAIT), `dot_commit`, `wait_tick`, `state_code = {3'b000, state_Q}`, `DONE_IRQ`.",
      "done": false
    },
    {
      "zh": "測試平台：合法與被拒的載入、缺資料時 START、任意延遲的請求／回應、回應保持到被接受、stall 時不重複 MAC/commit、低／高半字部分失敗、FAULT → reset → 重新載入、test 遮罩。",
      "en": "Testbench: legal and rejected loads, START with missing data, arbitrary request/response delays, responses held until accepted, no duplicate MAC/commit on stalls, partial low/high failure, FAULT → reset → reload, test masking.",
      "done": false
    },
    {
      "zh": "10/26：檢查128-bit資料與 group/q metadata、沒有bit p迴圈，NAND極性和修正只做一次。",
      "en": "10/26: verify128-bit data with group/q metadata, no bit-p loop, NAND polarity and exactly one correction.",
      "done": false
    },
    {
      "zh": "安全：開機：reset 後一個 `puf_start` 脈衝 → `PUF_EVAL` → `KEY_RECON` → IDLE；做不出金鑰 → FAULT。這兩個狀態不發 CI 請求：07 由 PUF 使用（`boot = ~key_valid`），key_valid = 1 之後才回到 controller。",
      "en": "Security: Power-up: one `puf_start` pulse after reset → `PUF_EVAL` → `KEY_RECON` → IDLE; no key → FAULT. No CI request in these two states: the PUF uses 07 (`boot = ~key_valid`), and 07 returns to the controller once key_valid = 1.",
      "done": false
    },
    {
      "zh": "安全：權重只能從 ASCON 經 07 寫進 Weight SRAM（沒有明文的寫入路）；32 個 row 寫完做 `AUTH`，tag 不符 → `ZEROIZE`：`w_load_restart` 把 `W_COUNT` 清 0，拉 `zeroize` 讓 07 的寫入資料變 0，經 07 → 08 寫 32 個 row，再進 FAULT。",
      "en": "Security: weights reach the Weight SRAM only from ASCON through 07 (no plaintext write path); after 32 rows `AUTH` checks the tag, mismatch → `ZEROIZE`: `w_load_restart` clears `W_COUNT`, `zeroize` makes 07 write 0, 32 rows are written through 07 → 08, then FAULT.",
      "done": false
    },
    {
      "zh": "安全：權重通過 AUTH 才接受 START。",
      "en": "Security: START is accepted only after AUTH passes.",
      "done": false
    }
  ],
  "deliver": [
    {
      "zh": "`controller.v`、測試平台（可先接各區塊的行為模型）。",
      "en": "`controller.v` and its testbench (behavioural models of the other blocks first)."
    },
    {
      "zh": "整合測試：完整 job 和 stall／錯誤注入。",
      "en": "Integration test: full jobs with stall and error injection."
    }
  ],
  "questions": [
    {
      "zh": "RTL 仍有 TODO，不能當作已完成實作。",
      "en": "RTL retains TODOs and is an implementation template, not verified hardware."
    },
    {
      "zh": "11/11 提案（ASCON 和 PUF 都經過 07、沒有明文權重寫入路）要和 Jiawei、Alex、Hans 確認。",
      "en": "The 11/11 proposal (ASCON and the PUF both go through 07; no plaintext weight path) needs agreement from Jiawei, Alex and Hans."
    }
  ],
  "tables": [],
  "code": "// controller.v — 25-state accelerator controller (Irene 10/25 hardware proposal v1; not simulated)\nmodule controller (\n  input  wire       CLK, RST_N, TEST_SCAN,\n  // CSR\n  input  wire       start_fire, done_flag, error_flag,\n  output wire       start_ready, job_active, service_busy, job_done, error_event, dot_commit, wait_tick,\n  output wire [7:0] state_code,          // {3'b000, STATE_REG}\n  output wire       input_ready, weights_ready, output_ready,\n  // serial routing (payloads go straight to their existing targets)\n  input  wire       host_w_valid, host_x_valid,\n  input  wire [7:0] host_w_addr, host_x_addr,\n  output wire       host_w_ready, host_w_error, host_x_ready, host_x_error, in_write_valid,\n  // AGU\n  input  wire       weights_complete, w_load_addr_ok, last_row, first_q, last_q, last_slot,\n  output wire       job_init, row_step, plane_init, q_step, slot_step, post_init,\n  output wire       w_load_restart, w_load_step, ct_step, invalidate_job, half_sel, w_wr_sel, host_out_sel,\n  // input buffer / formatter\n  input  wire       input_bank_ready, in_write_ready, in_write_error, fmt_row_valid,\n  output wire       input_lock, input_release, format_en, row_accept,\n  // CIM interface\n  input  wire       ci_req_ready, ci_rsp_valid, ci_rsp_error, ci_idle, raw_valid,\n  output wire       ci_req_valid, ci_rsp_ready,\n  output wire [1:0] ci_target, ci_op,    // 00 WS / 01 DAMEM / 10 DOMEM ; 00 READ / 01 WRITE / 10 COMPUTE\n  // CCU (data through 07; these controls come straight from here)\n  input  wire       ccu_prod_ready, mac_fire,\n  output wire       acc_clear, mac_en, ccu_first, ccu_sub,\n  // post-processing / output buffer\n  input  wire       post_req_ready, post_rsp_valid, post_rsp_error, out_can_start, out_publish_ready,\n  output wire       post_req_valid, post_rsp_ready, out_begin_job, out_publish_valid, out_invalidate,\n  output wire       DONE_IRQ\n  // security (11/11 proposal): puf_start, key_valid, ecc_fail, asc_start, asc_ad_valid, asc_ct_valid,\n  // asc_ct_last, asc_w_valid, asc_w_accept, tag_ok, zeroize -- ports still to be added\n);\n  localparam IDLE=5'd0, HOST_W_WAIT=5'd1, DA_REQ=5'd2, DA_WAIT=5'd3, DOT_INIT=5'd4, W_REQ=5'd5, W_WAIT=5'd6,\n             P_REQ=5'd7, MAC_WAIT=5'd8, LO_WREQ=5'd9, LO_WWAIT=5'd10, HI_WREQ=5'd11, HI_WWAIT=5'd12,\n             DOT_NEXT=5'd13, POST_INIT=5'd14, LO_RREQ=5'd15, LO_RWAIT=5'd16, HI_RREQ=5'd17, HI_RWAIT=5'd18,\n             POST_REQ=5'd19, POST_WAIT=5'd20, POST_NEXT=5'd21, PUBLISH=5'd22, FINISH=5'd23, FAULT=5'd24;\n  reg [4:0] STATE_REG;\n  assign state_code   = {3'b000, STATE_REG};\n  assign job_active   = (STATE_REG >= DA_REQ) && (STATE_REG <= FINISH);\n  assign service_busy = (STATE_REG == HOST_W_WAIT);\n  assign start_ready  = (STATE_REG == IDLE) && RST_N && !TEST_SCAN && ci_idle &&\n                        weights_complete && input_bank_ready && out_can_start;\n  assign mac_en       = (STATE_REG == MAC_WAIT);            // state permission, not mac_fire\n  wire   in_wait      = (STATE_REG == HOST_W_WAIT) || (STATE_REG == DA_WAIT) || (STATE_REG == W_WAIT) ||\n                        (STATE_REG == LO_WWAIT) || (STATE_REG == HI_WWAIT) || (STATE_REG == LO_RWAIT) || (STATE_REG == HI_RWAIT);\n  assign ci_rsp_ready = (STATE_REG == MAC_WAIT) ? (ci_rsp_error | ccu_prod_ready) : in_wait;\n  assign row_accept   = (STATE_REG == DA_REQ) && ci_req_valid && ci_req_ready;\n  assign DONE_IRQ     = (done_flag | error_flag) & ~TEST_SCAN;\n\n  assign ccu_first=first_q; // q==7; stable until accepted\n  assign ccu_sub=~first_q; // NAND-byte recurrence subtracts q6..0\n  // TODO 1: next-state logic from the 25-state table; error responses override success\n  // TODO 2: request/response handshakes; hold command/address until ci_req_fire\n  // TODO 3: DOT_INIT sets q=7; MAC_WAIT success: q>0 -> decrement q and W_REQ; q==0 -> LO_WREQ. No p loop.\n  // TODO 4: wait_tick = blocked REQ / WAIT without completion / blocked PUBLISH (0 on acceptance edges)\nendmodule",
  "about": [],
  "widgets": [
    "link-ctrl",
    "link-timing"
  ],
  "signals": [
    {
      "name": "start_ready",
      "w": "1",
      "from": "controller",
      "to": "config-status",
      "zh": "可以接受 START（IDLE、資料齊、CI 閒、輸出 bank 可用）。",
      "en": "START is acceptable (IDLE, data complete, CI idle, output bank free)."
    },
    {
      "name": "host_w_ready / host_w_error",
      "w": "1 / 1",
      "from": "controller",
      "to": "serial",
      "zh": "LOAD_W（密文）同拍接受／錯誤（跳號、超範圍、ASCON 還不能收）。",
      "en": "Same-edge LOAD_W (ciphertext) accept / error (out of order, out of range, ASCON not ready)."
    },
    {
      "name": "host_x_ready / host_x_error",
      "w": "1 / 1",
      "from": "controller",
      "to": "serial",
      "zh": "LOAD_X 接受／錯誤，來自 input buffer。",
      "en": "LOAD_X accept / error, from the input buffer."
    },
    {
      "name": "in_write_valid",
      "w": "1",
      "from": "controller",
      "to": "input-buffer",
      "zh": "選到的 LOAD_X，限合法載入階段。",
      "en": "Selected LOAD_X, gated to the legal load phase."
    },
    {
      "name": "job_active / service_busy",
      "w": "1 / 1",
      "from": "controller",
      "to": "config-status",
      "zh": "job 進行中（code 2…23）／權重寫入服務中。",
      "en": "Job in progress (codes 2…23) / weight-write service busy."
    },
    {
      "name": "job_done / error_event",
      "w": "1 / 1",
      "from": "controller",
      "to": "config-status",
      "zh": "8 個輸出發布後的完成脈衝／服務錯誤脈衝。",
      "en": "Done pulse after all 8 outputs publish / service-fault pulse."
    },
    {
      "name": "dot_commit",
      "w": "1",
      "from": "controller",
      "to": "config-status",
      "zh": "一個 dot 的兩個 DOMEM 寫入都成功；MAC_COUNT +16。",
      "en": "Both DOMEM writes of one dot succeeded; MAC_COUNT +16."
    },
    {
      "name": "wait_tick",
      "w": "1",
      "from": "controller",
      "to": "config-status",
      "zh": "等記憶體／介面完成的一個 clock（STALL_COUNT）。",
      "en": "One clock waiting for memory/interface completion (STALL_COUNT)."
    },
    {
      "name": "state_code",
      "w": "8",
      "from": "controller",
      "to": "config-status",
      "zh": "{3'b000, state_Q}，放進 STATUS[15:8]。",
      "en": "{3'b000, state_Q} into STATUS[15:8]."
    },
    {
      "name": "input_ready / weights_ready / output_ready",
      "w": "1 / 1 / 1",
      "from": "controller",
      "to": "config-status",
      "zh": "轉送各 buffer／AGU 的有效旗標到 STATUS。",
      "en": "Forward buffer/AGU validity to STATUS."
    },
    {
      "name": "ci_req_valid / ci_target / ci_op",
      "w": "1 / 2 / 2",
      "from": "controller",
      "to": "cim-interface",
      "zh": "一次一筆邏輯記憶體操作；所有記憶體存取都經過 07。`PUF_EVAL`／`KEY_RECON` 期間不送（07 給 PUF 用）。",
      "en": "One logical memory operation at a time; every memory access goes through 07. Not sent during `PUF_EVAL` / `KEY_RECON` (07 belongs to the PUF)."
    },
    {
      "name": "ci_rsp_ready",
      "w": "1",
      "from": "controller",
      "to": "cim-interface",
      "zh": "接受 CI 保持住的回應（MAC_WAIT 時 = error OR ccu_prod_ready）。",
      "en": "Accept the held CI response (in MAC_WAIT = error OR ccu_prod_ready)."
    },
    {
      "name": "half_sel",
      "w": "1",
      "from": "controller",
      "to": "agu",
      "zh": "0 = 低 16、1 = 高 16；由 LO/HI 狀態決定，不是計數器。",
      "en": "0 = low 16, 1 = high 16; derived from LO/HI states, not a counter."
    },
    {
      "name": "w_wr_sel / host_out_sel",
      "w": "1 / 1",
      "from": "controller",
      "to": "agu",
      "zh": "位址 MUX：`w_wr_sel` = 1 時權重寫入用 `W_COUNT`（ASCON 的字、ZEROIZE；11/11 取代 host_w_sel）；`host_out_sel` = 1 時用 READ_OUT 的位址。",
      "en": "Address muxes: `w_wr_sel` = 1 makes weight writes use `W_COUNT` (ASCON words, ZEROIZE; replaces host_w_sel on 11/11); `host_out_sel` = 1 uses the READ_OUT address."
    },
    {
      "name": "job_init / row_step / plane_init / q_step / slot_step / post_init",
      "w": "1 each",
      "from": "controller",
      "to": "agu",
      "zh": "初始化或前進索引，只在定義好的成功事件。",
      "en": "Initialise or advance indices, only on defined successful events."
    },
    {
      "name": "w_load_restart / w_load_step / ct_step / invalidate_job",
      "w": "1 each",
      "from": "controller",
      "to": "agu",
      "zh": "重新開始（清 `W_COUNT`、`CT_COUNT`）／完成一個權重 row／收下一個 LOAD_W 密文字（11/11）；錯誤時作廢 metadata（也送 buffer 與 CI）。",
      "en": "Restart (clears `W_COUNT` and `CT_COUNT`) / complete a weight row / accept one LOAD_W ciphertext word (11/11); invalidate metadata on faults (also to buffers and CI)."
    },
    {
      "name": "format_en / row_accept",
      "w": "1 / 1",
      "from": "controller",
      "to": "formatter",
      "zh": "DA_REQ 時讀 byte；CI 收下 row 的那一拍。",
      "en": "Read bytes in DA_REQ; the edge CI takes the row."
    },
    {
      "name": "asc_w_accept",
      "w": "1",
      "from": "controller",
      "to": "ascon",
      "zh": "CI 收下 ASCON 這個 16-bit 字的那一拍；ASCON 換下一個字。",
      "en": "The edge CI takes this 16-bit ASCON word; ASCON moves to the next word."
    },
    {
      "name": "zeroize",
      "w": "1",
      "from": "controller",
      "to": "cim-interface",
      "zh": "ZEROIZE 期間 = 1：07 的 WS WRITE 資料改成 0（tag 不符時清掉 32 個 row；11/11）。",
      "en": "1 during ZEROIZE: 07's WS WRITE data becomes 0 (clears all 32 rows after a tag mismatch; 11/11)."
    },
    {
      "name": "puf_start",
      "w": "1",
      "from": "controller",
      "to": "puf",
      "zh": "reset 後一個脈衝：PUF 開始一列一列評估（11/11 補上）。",
      "en": "One pulse after reset: the PUF starts evaluating row by row (added 11/11)."
    },
    {
      "name": "input_lock / input_release",
      "w": "1 / 1",
      "from": "controller",
      "to": "input-buffer",
      "zh": "START 鎖住 bank；成功 FINISH 釋放並換 bank。",
      "en": "Lock the bank on START; release and toggle on successful FINISH."
    },
    {
      "name": "acc_clear / mac_en / ccu_first / ccu_sub",
      "w": "1 each",
      "from": "controller",
      "to": "ccu",
      "zh": "清除、允許；q7 first/add，q6..0 shift/sub。",
      "en": "Clear/permit; q7 first/add, q6..0 shift/sub."
    },
    {
      "name": "post_req_valid / post_rsp_ready",
      "w": "1 / 1",
      "from": "controller",
      "to": "postproc",
      "zh": "交出 raw sum；等輸出 byte 存好。",
      "en": "Present the raw sum; wait for the stored output byte."
    },
    {
      "name": "out_begin_job / out_publish_valid / out_invalidate",
      "w": "1 / 1 / 1",
      "from": "controller",
      "to": "output-buffer",
      "zh": "保留空 bank／發布 8 個輸出／作廢未完成的 job。",
      "en": "Reserve an empty bank / publish all 8 outputs / invalidate an incomplete job."
    },
    {
      "name": "DONE_IRQ",
      "w": "1",
      "from": "controller",
      "to": "host",
      "zh": "(done_flag OR error_flag) AND !TEST_SCAN，接到 pad；主機讀 STATUS 分辨成功或錯誤。",
      "en": "(done_flag OR error_flag) AND !TEST_SCAN to the pad; the host reads STATUS to tell success from fault."
    }
  ],
  "params": {}
});
