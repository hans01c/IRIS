// 05 輸入 ping-pong 暫存器 buffer ｜ 05 Input ping-pong register buffer — 待分配
// 內容來源：Irene 10/25 docs/architecture/blocks/05-input-buffer.md（commit f4a08a8）
CIM.block({
  id: 'input-buffer',
  owner: ['tbd'],
  ownerFrom: { zh: '10/25 新增區塊，舊頁面沒有對應檔案，待分配', en: 'New on 10/25 with no predecessor file; to be assigned' },
  kind: 'rtl',
  stage: 'design',
  updated: '2026-10-25',
  ref: {
    no: '05', diagram: 'arch/05-input-buffer.svg', src: 'docs/architecture/05-input-buffer/',
    status: { zh: 'Hardware v1：兩個 32-byte bank、8 個 metadata bit、START 鎖住／FINISH 釋放、循序輪流使用。還沒有 RTL。', en: 'Hardware v1: two 32-byte banks, 8 metadata bits, lock on START / release on FINISH, banks used in turn. No RTL yet.' }
  },
  changed: [
    { zh: '新的區塊：舊頁面的輸入直接從 SPI 寫進 DAMEM；現在先存進兩個合成的暫存器 bank（DOCX §4），再由 formatter 填 DAMEM。', en: 'New block: inputs used to go from SPI straight into DAMEM; now they land in two synthesized register banks (DOCX §4) and the formatter fills DAMEM.' },
    { zh: '一個 bank = 兩個向量（32 byte = 256 bit），不是一個 bank 一個向量。', en: 'One bank = both vectors (32 bytes = 256 bits), not one vector per bank.' }
  ],
  name:   { zh: '05 輸入 ping-pong buffer', en: '05 Input ping-pong buffer' },
  short:  { zh: '05 Input buf', en: '05 Input buf' },
  oneLine: {
    zh: '兩個 32 × 8-bit 暫存器 bank：serial 依序寫入 32 個 activation byte，job 期間鎖住不變，formatter 一次讀一個 byte。',
    en: 'Two 32 × 8-bit register banks: serial writes 32 activation bytes in order, the bank stays locked during the job, and the formatter reads one byte at a time.'
  },
  tasks: [
    { zh: '兩個 bank `X0[0…31][7:0]`、`X1[0…31][7:0]`，每個 byte `D = WE ? host_x_data : Q`；用 clock enable，不要 RTL gated clock。', en: 'Two banks `X0[0…31][7:0]` and `X1[0…31][7:0]`, each byte `D = WE ? host_x_data : Q`; use clock enables, not RTL-gated clocks.', done: false },
    { zh: 'Metadata：`X_COUNT[5:0]`（0…32）、`BANK_SEL`、`LOCKED`；同步低態 reset。payload 不必 reset。', en: 'Metadata: `X_COUNT[5:0]` (0…32), `BANK_SEL`, `LOCKED`; synchronous active-low reset. Payload need not reset.', done: false },
    { zh: '寫入：5→32 byte 解碼＋bank mask，一次只開一個 byte；位址 0 重新開始一批，其他必須 = X_COUNT。', en: 'Writes: 5→32 byte decode + bank mask, exactly one byte per write; address 0 restarts a batch, others must equal X_COUNT.', done: false },
    { zh: '讀取：兩個 32:1 byte MUX 再一個 2:1 bank MUX，組合輸出；無效時輸出 0。', en: 'Reads: two 32:1 byte muxes then one 2:1 bank mux, combinational; output 0 when invalid.', done: false },
    { zh: '擁有權轉移照下表：START 鎖住、成功 FINISH 釋放並換 bank、錯誤時作廢。', en: 'Ownership transitions per the table: lock on START, release and toggle on successful FINISH, invalidate on faults.', done: false },
    { zh: '合成時確認沒有被推成 SRAM macro（DOCX 要求暫存器），看 32:1＋2:1 讀取路徑到 formatter 的時序。', en: 'In synthesis, check it is not inferred as an SRAM macro (DOCX asks for registers) and time the 32:1 + 2:1 read path into the formatter.', done: false },
    { zh: '測試平台：依序載入、byte 順序、32 個才 START、兩個向量都讀、stall 時 payload 不變、FINISH 才換 bank、跳號／重複／越界、鎖住時寫入、reset／錯誤／test、第 49 拍前放棄。', en: 'Testbench: sequential loads, byte order, START only after 32, reads of both vectors, payload frozen during stalls, toggle only after FINISH, missing/duplicate/out-of-order/out-of-range, writes while locked, reset/fault/test, abort before edge 49.', done: false }
  ],
  deliver: [
    { zh: '`input_buffer.v`、測試平台、合成後的 cell 與時序報告。', en: '`input_buffer.v`, testbench, mapped cells and timing report.' }
  ],
  questions: [
    { zh: '第一版不做「算一個 job 時載入下一個」；兩個 bank 保留給之後重疊用。要不要在 MVP 做？目前 Irene 說不要。', en: 'v1 does not load the next job while computing; the two banks are kept for later overlap. Do it in the MVP? Irene says no for now.' }
  ],
  tables: [
    { title: { zh: '儲存（共 520 bit）', en: 'Storage (520 bits)' },
      head: [{ zh: '元件', en: 'Element' }, { zh: '實作', en: 'Implementation' }, { zh: 'bit', en: 'Bits' }],
      rows: [
        ['X0[0…31][7:0]', { zh: '32 個有 byte enable 的 8-bit 暫存器', en: '32 byte-enabled 8-bit registers' }, '256'],
        ['X1[0…31][7:0]', { zh: '同上', en: 'Same' }, '256'],
        ['X_COUNT[5:0]', { zh: '選定 bank 已收 byte 數 0…32', en: 'Accepted bytes in the selected bank, 0…32' }, '6'],
        ['BANK_SEL', { zh: '這批／這個 job 用哪個 bank；reset 0', en: 'Bank for this batch/job; reset 0' }, '1'],
        ['LOCKED', { zh: '選定 bank 屬於目前 job；reset 0', en: 'Selected bank belongs to the current job; reset 0' }, '1']
      ] },
    { title: { zh: '載入與擁有權', en: 'Loading and ownership' },
      head: [{ zh: '事件', en: 'Event' }, { zh: 'payload', en: 'Payload' }, { zh: 'metadata', en: 'Metadata' }],
      rows: [
        ['Reset', { zh: '不動；舊值被忽略', en: 'None; old bits ignored' }, 'count 0, bank 0, locked 0'],
        [{ zh: '接受 LOAD_X 位址 0', en: 'Accepted LOAD_X address 0' }, { zh: '寫 byte 0', en: 'Write byte 0' }, { zh: 'count 1；bank 不變；未鎖', en: 'count 1; bank kept; unlocked' }],
        [{ zh: '接受合法位址 1…31', en: 'Accepted legal address 1…31' }, { zh: '只寫那個 byte', en: 'Write exactly that byte' }, { zh: 'count + 1；31 → 32', en: 'count + 1; 31 gives 32' }],
        [{ zh: '被拒／被擋／未接受', en: 'Rejected / blocked / unaccepted' }, { zh: '不動', en: 'None' }, { zh: '全部保持', en: 'Hold all' }],
        ['START / input_lock', { zh: '不動', en: 'None' }, { zh: 'locked 1；bank、count 32 保持', en: 'locked 1; hold bank / count 32' }],
        [{ zh: 'formatter 讀／stall', en: 'Formatter read / stall' }, { zh: '不寫', en: 'No writes' }, { zh: '保持', en: 'Hold' }],
        [{ zh: '成功 FINISH / input_release', en: 'Successful FINISH / input_release' }, { zh: '不動', en: 'None' }, 'locked 0, count 0, bank ← ~bank'],
        [{ zh: '錯誤 / invalidate_job', en: 'Fault / invalidate_job' }, { zh: '不動；舊值被忽略', en: 'None; old bits ignored' }, { zh: 'locked 0, count 0, bank 0；controller 停在 FAULT', en: 'locked 0, count 0, bank 0; controller stays in FAULT' }],
        ['TEST_SCAN', { zh: '不寫', en: 'Writes disabled' }, { zh: '保持', en: 'Hold' }]
      ] },
    { title: { zh: 'byte 對應（兩個 bank 相同）', en: 'Byte map (same in both banks)' },
      head: [{ zh: '位址', en: 'Address' }, { zh: '內容', en: 'Content' }],
      rows: [['0…15', 'A[0,0] … A[0,15]'], ['16…31', 'A[1,0] … A[1,15]']],
      note: { zh: 'k = 12 時 formatter 讀 byte 12 和 28，組成 DAMEM row {A[1,12], A[0,12]}。', en: 'For k = 12 the formatter reads bytes 12 and 28 to build DAMEM row {A[1,12], A[0,12]}.' } }
  ],
  code: `// input_buffer.v — two 32 x 8 register banks (Irene 10/25 hardware proposal v1; not simulated)
module input_buffer (
  input  wire       CLK, RST_N, TEST_SCAN,
  input  wire       in_write_valid,      // selected LOAD_X, gated by the controller's load phase
  input  wire [7:0] host_x_addr,         // full address, never truncate before checking
  input  wire [7:0] host_x_data,
  output wire       in_write_ready, in_write_error, input_bank_ready,
  input  wire       input_lock, input_release, invalidate_job,
  input  wire [4:0] in_addr,             // {fmt_group, k}
  input  wire       fmt_rd_en,
  output wire [7:0] fmt_rdata,
  output wire       fmt_rvalid
);
  reg [7:0] X0 [0:31], X1 [0:31];
  reg [5:0] X_COUNT;  reg BANK_SEL, LOCKED;
  wire normal = RST_N && !TEST_SCAN && !invalidate_job;
  assign in_write_ready = normal && !LOCKED;
  wire x_addr_ok = (host_x_addr[7:5] == 3'b000) &&
                   ((host_x_addr[4:0] == 5'd0) ||
                    ((X_COUNT < 6'd32) && (host_x_addr[4:0] == X_COUNT[4:0])));
  assign in_write_error   = !x_addr_ok;
  wire   write_fire       = in_write_valid && in_write_ready && !in_write_error;
  assign input_bank_ready = normal && !LOCKED && (X_COUNT == 6'd32);
  assign fmt_rvalid       = normal && LOCKED && fmt_rd_en;
  assign fmt_rdata        = fmt_rvalid ? (BANK_SEL ? X1[in_addr] : X0[in_addr]) : 8'd0;
  // TODO: byte write enables WE0/WE1 (one byte per write_fire), metadata next-state per the ownership table
endmodule`,
  about: [
    { zh: 'DOCX §4 要兩個合成的單時脈暫存器 bank，不是另一塊客製 SRAM 或非同步 FIFO；DAMEM 才是下游的運算 SRAM。', en: 'DOCX §4 calls for two synthesized single-clock register banks, not another custom SRAM or async FIFO; DAMEM is the downstream compute array.' },
    { zh: '兩個 bank 輪流用：載 bank0 → 算 → 釋放；載 bank1 → 算 → 釋放。只是有兩個 bank 不代表已經做到重疊。', en: 'Banks are used in turn: load bank0 → compute → release; load bank1 → compute → release. Having two banks does not mean overlap is demonstrated.' },
    { zh: 'LOAD_X 在 serial 第 49 拍被接受，同一拍就寫進暫存器——不像權重 SRAM 要等實體寫入回應，所以沒有 HOST_X_WAIT。', en: 'LOAD_X is accepted at serial edge 49 and the register byte is written on that same edge—unlike Weight SRAM there is no physical-completion wait, so no HOST_X_WAIT.' },
    { zh: '`in_write_error` 是命令不合法，不是記憶體失敗；被拒的主機命令不會讓晶片進 FAULT。', en: '`in_write_error` means an illegal command, not a memory failure; a rejected host command does not put the chip in FAULT.' },
    { zh: '輸入在整個 job 都鎖住（就算 DAMEM 已經載完），FINISH 才釋放；DONE 之後主機要再載 32 個新 byte，權重可以留著。', en: 'Inputs stay locked for the whole job (even after DAMEM is loaded) and are released at FINISH; after DONE the host loads 32 fresh bytes, weights can stay.' }
  ],
  signals: [
    { name: 'in_write_ready / in_write_error', w: '1 / 1', from: 'input-buffer', to: 'controller', zh: '可以寫（未鎖）／位址不合法；controller 轉成 host_x_ready/error。', en: 'Writable (unlocked) / illegal address; the controller maps them to host_x_ready/error.' },
    { name: 'input_bank_ready', w: '1', from: 'input-buffer', to: 'controller', zh: '選定 bank 有 32 個 byte 且未鎖。', en: 'Selected bank has 32 bytes and is unlocked.' },
    { name: 'fmt_rdata / fmt_rvalid', w: '8 / 1', from: 'input-buffer', to: 'formatter', zh: '組合讀出的 byte（無效時 0）與有效。', en: 'Combinational byte (0 when invalid) and its valid.' }
  ],
  params: {}
});
