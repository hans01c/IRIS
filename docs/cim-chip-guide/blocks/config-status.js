// 02 設定、狀態與計數器 ｜ 02 Configuration, status and counters — Jiawei（沿用 spi.js 暫存器部分）
// 內容來源：Irene 10/25 docs/architecture/blocks/02-config-status.md（commit f4a08a8）
CIM.block({
  id: 'config-status',
  owner: ['jiawei'],
  ownerFrom: { zh: '沿用舊 spi.js（設定暫存器）的負責人，待組內確認', en: 'Carried over from the old spi.js (registers); team to confirm' },
  kind: 'rtl',
  stage: 'design',
  updated: '2026-11-11',
  ref: {
    no: '02', diagram: 'arch/02-config-status.svg', src: 'docs/architecture/02-config-status/',
    status: { zh: 'Hardware v1 與 register map 已定義；16 項、兩組輸入 × 四個輸出、U8/S8/S32 已確認。bias 的 signed32 解讀和只用 shift 的後處理仍是提案。', en: 'Hardware v1 and register map defined; 16 terms, two inputs × four outputs and U8/S8/S32 confirmed. Signed32 bias and shift-only post-processing are still proposals.' }
  },
  changed: [
    { zh: '11/11（Ana 提案，待 Jiawei 確認）：加 NONCE0–3（20–23）、TAG0–3（24–27），主機用 WR_CSR 寫、ASCON 讀；helper data 不經 02，改用 serial 的 LOAD_H 直接給 PUF。STATUS 加 KEY_VALID（bit 16）、AUTH_ERROR（bit 17）。', en: '11/11 (Ana’s proposal, for Jiawei to confirm): add NONCE0–3 (20–23) and TAG0–3 (24–27), written by the host with WR_CSR and read by ASCON; helper data skips 02 and goes straight to the PUF with serial LOAD_H. STATUS gains KEY_VALID (bit 16) and AUTH_ERROR (bit 17).' },
    { zh: '10/30：確認做安全功能；原本「有安全時要多做」的項目併進工作清單。', en: '10/30: security confirmed; the former “extra work with security” items are now regular tasks.' },
    { zh: '新的獨立區塊（原本在 SPI 裡）。register map 全部換新：CONTROL、STATUS、FORMAT、三個計數器、SHAPE、BIAS0–3、SHIFT0–3。', en: 'New block (registers used to live in SPI). New register map: CONTROL, STATUS, FORMAT, three counters, SHAPE, BIAS0–3, SHIFT0–3.' },
    { zh: '拿掉 CFG（x_signed、w_bits、reuse…）、QUANT（rq_mult）、TILE、NONCE、TAG、TRIM、六個 PERF 計數器。格式固定 U8 × S8 → S32。（10/25 沒有安全功能的基準；NONCE、TAG 在 11/11 加回。）', en: 'Removed CFG (x_signed, w_bits, reuse…), QUANT (rq_mult), TILE, NONCE, TAG, TRIM and the six PERF counters. Format is fixed U8 × S8 → S32. (The 10/25 baseline without security; NONCE and TAG come back on 11/11.)' },
    { zh: '效能計數器改成三個：CYCLE_COUNT、MAC_COUNT（每個 dot +16）、STALL_COUNT。', en: 'Counters are now three: CYCLE_COUNT, MAC_COUNT (+16 per dot) and STALL_COUNT.' }
  ],
  name:   { zh: '02 設定、狀態與計數器', en: '02 Configuration, status and counters' },
  short:  { zh: '02 Config/Status', en: '02 Config/Status' },
  oneLine: {
    zh: '原本的「Configuration & Status Register File」：START／CLEAR_STATUS 命令、每個輸出通道的 bias 與 shift、狀態旗標，和三個 32-bit 計數器。',
    en: 'The original “Configuration & Status Register File”: START/CLEAR_STATUS commands, per-channel bias and shift, status flags and three 32-bit counters.'
  },
  tasks: [
    { zh: '照下面的 register map 寫位址解碼、讀取 32-bit MUX；沒列的位址和寫唯讀暫存器都回 ERROR 且沒有副作用。', en: 'Implement the decoder and the 32-bit read mux from the map below. Unlisted addresses and writes to read-only words return ERROR with no side effect.', done: false },
    { zh: 'CONTROL 是命令不是儲存位元：`start_fire` = 合格寫入且 bit0；bit1 = CLEAR_STATUS；兩個一起寫 = 一次 START + 一次 clear。', en: 'CONTROL is a command, not storage: `start_fire` = qualified write with bit0; bit1 = CLEAR_STATUS; both together give one START and one clear.', done: false },
    { zh: 'Bias bank 4 × 32 bit、Shift bank 4 × 5 bit，各自獨立寫入；兩個 4:1 MUX 用 `channel_sel` 選給後處理。', en: 'Bias bank 4 × 32 bits and shift bank 4 × 5 bits, written independently; two 4:1 muxes driven by `channel_sel` feed post-processing.', done: false },
    { zh: 'Sticky DONE_Q／ERROR_Q：硬體 set 蓋過軟體 clear（式子見「怎麼運作」）；讀取不會清除。', en: 'Sticky DONE_Q/ERROR_Q: hardware set beats software clear (equations under “How it works”); reads never clear.', done: false },
    { zh: '三個計數器：START 清 0 優先於加；CYCLE 在 `job_active` 時 +1、MAC 在 `dot_commit` 時 +16、STALL 在 `wait_tick` 時 +1；job 結束後保持。', en: 'Three counters: clear on START beats increment; CYCLE +1 while `job_active`, MAC +16 on `dot_commit`, STALL +1 on `wait_tick`; hold after the job.', done: false },
    { zh: '寫入只在 `!busy` 時 ready；含 START 的寫入還要 `start_ready`，不然回 BUSY、不排隊。讀取永遠 ready、沒有副作用。', en: 'Writes are ready only when `!busy`; a START write also needs `start_ready`, else BUSY and nothing is queued. Reads are always ready with no side effects.', done: false },
    { zh: '測試平台：23 個位址、無效／唯讀、bias/shift 與通道選擇、忙碌時讀、被拒的 START、START 只清一次、set 蓋過 clear、讀不清除、8 次 commit = 128 MAC、stall 不重複計、reset/test。', en: 'Testbench: all 23 map entries, invalid/RO, bias/shift and channel select, reads while busy, rejected START, START clears once, set-over-clear, no clear-on-read, 8 commits = 128 MACs, stalls don’t double count, reset/test.', done: false },
    { zh: '安全：加 NONCE0–3、TAG0–3（各 4 × 32 bit，位址見 register map）；沒有 job、沒有權重載入時才能寫。helper data 不放 02（走 serial 的 LOAD_H）。', en: 'Security: add NONCE0–3 and TAG0–3 (4 × 32 bits each; addresses in the register map), writable only with no job and no weight load running. Helper data does not live in 02 (it uses serial LOAD_H).', done: false },
    { zh: '安全：STATUS 加 `key_valid`（bit 16）、`auth_error`（bit 17）。', en: 'Security: STATUS gains `key_valid` (bit 16) and `auth_error` (bit 17).', done: false }
  ],
  deliver: [
    { zh: '`csr.v`、測試平台、結果。', en: '`csr.v`, testbench, results.' },
    { zh: '給 testbench 主機用的 register 位址表（和本頁一致）。', en: 'Register address list for the testbench host (matching this page).' }
  ],
  questions: [
    { zh: 'BIAS 用 signed32 解讀、後處理只用 shift（沒有乘法 scale）——等 Block 13 後處理 review 再定。', en: 'Signed32 BIAS and shift-only post-processing (no multiply scale) wait for the Block 13 post-processing review.' },
    { zh: '計數器溢位（mod 2^32）要不要另外處理？', en: 'Do counters need overflow handling beyond modulo 2^32?' }
  ],
  tables: [
    { title: { zh: 'Register map（ADDR 是 8-bit 編號，不是 byte offset；16 進位）', en: 'Register map (ADDR is an 8-bit index, not a byte offset; hex)' },
      head: [{ zh: '編號', en: 'Index' }, { zh: '名稱', en: 'Name' }, { zh: '存取', en: 'Access' }, { zh: '內容', en: 'Value / fields' }],
      rows: [
        ['00', 'CONTROL', { zh: 'W1 命令，讀 0', en: 'W1 command, reads 0' }, 'bit0 START · bit1 CLEAR_STATUS'],
        ['01', 'STATUS', 'RO', { zh: '見下表', en: 'See below' }],
        ['02', 'FORMAT', { zh: 'RO 常數', en: 'RO const' }, '0x00200808 — act 8, weight 8, sum 32'],
        ['03', 'CYCLE_COUNT', 'RO', { zh: 'job 經過的核心 clock（mod 2^32）', en: 'Core job clocks (mod 2^32)' }],
        ['04', 'MAC_COUNT', 'RO', { zh: '完成的有用 8-bit MAC（mod 2^32）', en: 'Useful 8-bit MACs completed (mod 2^32)' }],
        ['05', 'STALL_COUNT', 'RO', { zh: '等記憶體／介面完成的 clock', en: 'Clocks waiting for memory/interface completion' }],
        ['06', 'SHAPE', { zh: 'RO 常數', en: 'RO const' }, '0x08040210 — terms 16, inputs 2, outputs 4, results 8'],
        ['10/12/14/16', 'BIAS0…3', 'RW', { zh: '通道 j 的 32-bit bias', en: '32-bit bias for channel j' }],
        ['11/13/15/17', 'SHIFT0…3', 'RW', { zh: 'bit[4:0] = 0…31，讀出補 0', en: 'bits[4:0] = 0…31, zero-extended on read' }],
        ['20…23', 'NONCE0…3', 'RW', { zh: 'ASCON 的 128-bit nonce，NONCE0 = bit 127:96（11/11）', en: 'ASCON’s 128-bit nonce, NONCE0 = bits 127:96 (11/11)' }],
        ['24…27', 'TAG0…3', 'RW', { zh: '主機給的 128-bit tag，TAG0 = bit 127:96（11/11）', en: 'The host’s 128-bit tag, TAG0 = bits 127:96 (11/11)' }]
      ],
      note: { zh: 'bias／shift reset 為 0；START 前由主機設定。NONCE、TAG 在 LOAD_W 之前寫，job 或權重載入進行中寫會回 BUSY；它們不是秘密，可以讀回。沒有可程式的 MODE／精度／長度暫存器。', en: 'Bias/shift reset to 0; the host programs them before START. NONCE and TAG are written before LOAD_W; a write during a job or a weight load gets BUSY. They are not secret and can be read back. No programmable MODE/precision/length register.' } },
    { title: { zh: 'STATUS 欄位', en: 'STATUS fields' },
      head: ['Bit', { zh: '意義', en: 'Meaning' }, { zh: '來源', en: 'Source' }],
      rows: [
        ['0', 'BUSY', 'job_active OR service_busy'],
        ['1', 'DONE', 'sticky DONE_Q'],
        ['2', 'ERROR', 'sticky ERROR_Q'],
        ['3', 'INPUT_READY', { zh: 'controller 選定的輸入 bank 有效', en: 'Controller’s chosen input bank valid' }],
        ['4', 'WEIGHTS_READY', { zh: '32 個權重 row 都寫完', en: 'All 32 weight rows written' }],
        ['5', 'OUTPUT_READY', { zh: '完整輸出 bank 已發布', en: 'Complete output bank published' }],
        ['6', 'JOB_ACTIVE', 'controller'],
        ['7', 'SERVICE_BUSY', 'controller'],
        ['15:8', 'STATE', 'controller state_code[7:0]'],
        ['16', 'KEY_VALID', { zh: 'PUF 的 key_valid（11/11）', en: 'PUF key_valid (11/11)' }],
        ['17', 'AUTH_ERROR', { zh: 'controller：tag 不符（11/11）', en: 'Controller: tag mismatch (11/11)' }],
        ['31:18', '0', { zh: '保留', en: 'Reserved' }]
      ] },
    { title: { zh: '區塊內硬體（規劃 502 個儲存 bit）', en: 'Hardware in this block (502 planned stored bits)' },
      head: [{ zh: '元件', en: 'Element' }, { zh: '硬體', en: 'Hardware' }, { zh: '用途', en: 'Purpose' }],
      rows: [
        [{ zh: '位址／存取解碼', en: 'Address/access decoder' }, { zh: '組合邏輯', en: 'Combinational' }, { zh: '辨識位址、讀寫、選讀出 word', en: 'Recognise addresses, read/write, select the read word' }],
        [{ zh: 'CONTROL 解碼', en: 'CONTROL decode' }, { zh: '組合邏輯', en: 'Combinational' }, { zh: '產生 START／CLEAR_STATUS 脈衝', en: 'START / CLEAR_STATUS pulses' }],
        ['Bias bank', '4 × 32', { zh: '每個輸出通道的 bias', en: 'Per-channel bias' }],
        ['Shift bank', '4 × 5', { zh: '每個通道 shift 0…31', en: 'Per-channel shift 0…31' }],
        [{ zh: '通道選擇', en: 'Channel select' }, '4:1 × (32, 5)', { zh: 'bias[j]、shift[j] 給後處理', en: 'bias[j], shift[j] to post-processing' }],
        [{ zh: 'Sticky 旗標', en: 'Sticky flags' }, '2 × 1', 'DONE_Q, ERROR_Q'],
        [{ zh: '計數器', en: 'Counters' }, '3 × 32', 'CYCLE, MAC, STALL'],
        ['NONCE / TAG', '2 × 128', { zh: 'ASCON 的 nonce 和主機給的 tag（11/11）', en: 'ASCON’s nonce and the host’s tag (11/11)' }],
        [{ zh: '讀取 MUX', en: 'Read mux' }, '32-bit', { zh: '選暫存器／計數器／狀態／常數給 serial TX', en: 'Register / counter / status / constant to serial TX' }]
      ],
      note: { zh: '4·32 + 4·5 + 2 + 3·32 + 2·128 = 502 bit；不含 scan。沒有 FIFO、命令佇列或新的 SRAM。', en: '4·32 + 4·5 + 2 + 3·32 + 2·128 = 502 bits, excluding scan. No FIFO, command queue or new SRAM.' } }
  ],
  code: `// csr.v — configuration, status and counters (Irene 10/25 hardware proposal v1; not simulated)
module csr (
  input  wire        CLK, RST_N, TEST_SCAN,
  // from serial routing (WR_CSR / RD_CSR)
  input  wire        csr_valid, csr_write,
  input  wire [7:0]  csr_addr,
  input  wire [31:0] csr_wdata,
  output wire        csr_ready, csr_error,
  output wire [31:0] csr_rdata,        // combinational, snapshotted by serial at edge 49
  // from the controller
  input  wire        job_active, service_busy, start_ready,
  input  wire        input_ready, weights_ready, output_ready,
  input  wire        job_done, error_event, dot_commit, wait_tick,
  input  wire [7:0]  state_code,
  input  wire [1:0]  channel_sel,      // j of the final sum entering post-processing
  // to the controller / post-processing
  output wire        start_fire,
  output wire        done_flag, error_flag,
  output wire [31:0] bias,
  output wire [4:0]  shift,
  // to ASCON (11/11): NONCE0-3 / TAG0-3 at 0x20-0x27
  output wire [127:0] asc_nonce, asc_tag_in
);
  wire busy     = job_active | service_busy;
  wire csr_fire = csr_valid & csr_ready & ~csr_error & RST_N & ~TEST_SCAN;
  assign start_fire        = csr_fire & csr_write & (csr_addr == 8'h00) & csr_wdata[0];
  wire   clear_status_fire = csr_fire & csr_write & (csr_addr == 8'h00) & csr_wdata[1];
  wire   clear_flags       = start_fire | clear_status_fire;
  // DONE_next  = job_done    | (DONE_Q  & ~clear_flags)
  // ERROR_next = error_event | (ERROR_Q & ~clear_flags)

  reg [31:0] BIAS [0:3];
  reg [4:0]  SHIFT[0:3];
  reg        DONE_Q, ERROR_Q;
  reg [31:0] CYCLE_COUNT, MAC_COUNT, STALL_COUNT;
  assign done_flag  = DONE_Q;
  assign error_flag = ERROR_Q;
  assign bias  = BIAS[channel_sel];
  assign shift = SHIFT[channel_sel];

  // TODO 1: csr_ready = read ? 1 : (!busy && (!start bit || start_ready)); csr_error for unlisted / RO writes
  // TODO 2: bias/shift write enables (separate nets), sticky flags, counters (clear on START > increment > hold)
  //         CYCLE += job_active; MAC += 16 on job_active & dot_commit; STALL += job_active & wait_tick
  // TODO 3: read mux: CONTROL reads 0, STATUS = {16'b0, state_code, SERVICE_BUSY, JOB_ACTIVE, OUTPUT_READY,
  //         WEIGHTS_READY, INPUT_READY, ERROR, DONE, BUSY}, FORMAT 0x00200808, SHAPE 0x08040210
endmodule`,
  about: [
    { zh: '一個 job 算 S[g,j] = Σ_k A[g,k]·W[j,k]，g = 0、1，j = 0…3。bias 和 shift 屬於輸出通道 j，所以 4 組設定給兩個輸入共用，不複製成 8 組。', en: 'One job computes S[g,j] = Σ_k A[g,k]·W[j,k], g = 0, 1 and j = 0…3. Bias and shift belong to channel j, so four settings serve both inputs instead of eight copies.' },
    { zh: '`clear_flags = start_fire OR clear_status_fire`；`DONE_next = job_done OR (DONE_Q AND NOT clear_flags)`；ERROR 同理。Reset 蓋過一切。', en: '`clear_flags = start_fire OR clear_status_fire`; `DONE_next = job_done OR (DONE_Q AND NOT clear_flags)`; ERROR likewise. Reset beats everything.' },
    { zh: 'CYCLE_COUNT：START 在邊緣 S 清 0，job_active 在 F 之後掉下，最後值 = F − S；包含 job 裡的 activation 載入、權重讀取、bit-serial 運算、DOMEM 寫入、後處理和發布；不含 START 前的主機載入和 DONE 後的讀出。', en: 'CYCLE_COUNT: START clears at edge S; if job_active drops after edge F the final value is F − S. It covers activation loading, weight reads, bit-serial compute, DOMEM writes, post-processing and publish inside the job; not host loading before START or readout after DONE.' },
    { zh: 'MAC_COUNT：每個 `dot_commit`（兩個 16-bit DOMEM 寫入都完成）+16；成功的 job = 8 × 16 = 128。它不是 64 次 word-plane 更新，也不能證明算對。', en: 'MAC_COUNT: +16 per `dot_commit` (both 16-bit DOMEM writes done); a successful job gives 8 × 16 = 128. It is not the 64 word-plane updates and does not prove correctness.' },
    { zh: 'STALL_COUNT：controller WAIT 狀態等記憶體／介面回應的 clock，包含刻意的多 clock 服務等待；正常的運算發出 clock 不算。', en: 'STALL_COUNT: clocks in controller WAIT states waiting for a memory/interface response, including deliberate multi-clock service waits; normal issue clocks don’t count.' },
    { zh: '計數器在 job 結束後保持，DONE 後依序讀三個就是一組穩定值；執行中分開讀不是同時快照。', en: 'Counters hold after the job, so reading all three after DONE gives a stable set; separate reads during a job are not a coherent snapshot.' },
    { zh: '錯誤停住 job、不發 DONE；ERROR 一直亮到確認或 reset。controller 進 FAULT 之後只有 reset＋重新載入能恢復。', en: 'A fault stops the job without DONE; ERROR stays visible until acknowledged or reset. The controller’s FAULT needs reset + reload.' }
  ],
  signals: [
    { name: 'csr_ready / csr_error', w: '1 / 1', from: 'config-status', to: 'serial', zh: '接受條件；error 時沒有副作用。', en: 'Acceptance qualification; error suppresses side effects.' },
    { name: 'csr_rdata', w: '32', from: 'config-status', to: 'serial', zh: '組合讀值，serial 在第 49 拍快照。', en: 'Combinational read word, snapshotted by serial at edge 49.' },
    { name: 'start_fire', w: '1', from: 'config-status', to: 'controller', zh: '被接受的 START 脈衝；controller 同一拍收下。', en: 'Accepted START pulse; the controller captures it on the same edge.' },
    { name: 'done_flag / error_flag', w: '1 / 1', from: 'config-status', to: 'controller', zh: 'Sticky 旗標；DONE_IRQ = (done | error) AND !TEST_SCAN。', en: 'Sticky flags; DONE_IRQ = (done | error) AND !TEST_SCAN.' },
    { name: 'bias / shift', w: '32 / 5', from: 'config-status', to: 'postproc', zh: '被選通道的設定，`channel_sel` 要和資料對齊。', en: 'Selected channel settings; `channel_sel` must match the data.' }
  ],
  params: {}
});
