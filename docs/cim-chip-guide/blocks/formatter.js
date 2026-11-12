// 06 位元序列器與資料格式器（固定 8-bit row packer）｜ 06 Bit serializer & data formatter (fixed-8 row packer) — Jiawei
// 內容來源：Irene 10/25 docs/architecture/blocks/06-formatter.md（commit f4a08a8）
CIM.block({
  id: 'formatter',
  owner: ['jiawei'],
  ownerFrom: { zh: '10/25 新增區塊；10/30 分配給 Jiawei', en: 'New on 10/25; assigned to Jiawei on 10/30' },
  kind: 'rtl',
  stage: 'design',
  updated: '2026-11-11',
  ref: {
    no: '06', diagram: 'arch/06-formatter.svg', src: 'docs/architecture/06-formatter/',
    status: { zh: 'Hardware v1：兩個 8-bit 暫存器、2-bit 三狀態序列器、共 18 個儲存 bit。還沒有 RTL。', en: 'Hardware v1: two 8-bit registers, a 2-bit three-state sequencer, 18 stored bits. No RTL yet.' }
  },
  changed: [
    { zh: '新的區塊。保留原名「Bit Serializer & Data Formatter」，但固定 8-bit 的 MVP 裡它只是 row packer：沒有第二個移位器、沒有可設定精度或量化。', en: 'New block. It keeps the name “Bit Serializer & Data Formatter”, but in the fixed-8 MVP it is only a row packer: no second shifter, no configurable precision or quantizer.' },
    { zh: '10/26 起沒有 activation 的 bit-serial：DAMEM 一次把整組 g 的 8 個 bit 一起和 weight bit 做 AND，formatter 也不用重新串列化 activation。（10/25 版寫的「AGU 的 p 選 DAMEM column」已拿掉；11/11 更新）', en: 'Since 10/26 there is no activation bit-serial step: DAMEM ANDs all 8 bits of group g with the weight bit at once, and the formatter never re-serializes activations. (The 10/25 text “the AGU’s p selects DAMEM columns” is gone; updated 11/11)' }
  ],
  name:   { zh: '06 資料格式器（row packer）', en: '06 Data formatter (row packer)' },
  short:  { zh: '06 Formatter', en: '06 Formatter' },
  oneLine: {
    zh: '從鎖住的 input bank 依序讀 A[0,k]、A[1,k]，組成 16-bit `{A[1,k], A[0,k]}` 交給 CI 寫進 DAMEM row k；k = 0…15。',
    en: 'Reads A[0,k] then A[1,k] from the locked input bank and presents the 16-bit word `{A[1,k], A[0,k]}` to CI for DAMEM row k; k = 0…15.'
  },
  tasks: [
    { zh: '兩個 8-bit 暫存器 `A0_REG`、`A1_REG`（2:1 capture／hold MUX）和 `STATE_REG[1:0]`；打包只是走線 {A1, A0}。', en: 'Two 8-bit registers `A0_REG`, `A1_REG` (2:1 capture/hold mux) and `STATE_REG[1:0]`; packing is wiring {A1, A0}.', done: false },
    { zh: '三狀態：READ_A0 → READ_A1 → ROW_HOLD → READ_A0；`11` 是非法，保持並在模擬裡 assert。', en: 'Three states: READ_A0 → READ_A1 → ROW_HOLD → READ_A0; `11` is illegal: hold and assert in simulation.', done: false },
    { zh: '照下面的式子寫 `fmt_rd_en`、`fmt_group`、capture、`fmt_row_valid`、`fmt_row_data`；`fmt_rd_en` 不能依賴 `fmt_rvalid`（避免組合迴圈）。', en: 'Write `fmt_rd_en`, `fmt_group`, captures, `fmt_row_valid`, `fmt_row_data` from the equations below; `fmt_rd_en` must not depend on `fmt_rvalid` (no comb loop).', done: false },
    { zh: 'row 一旦組好就一直有效，直到被接受或作廢；CI stall 時兩個 byte 都不變。只有 `row_accept`（且 row 有效）才回到 READ_A0。', en: 'Once built, a row stays valid until accepted or invalidated; both bytes hold while CI stalls. Only `row_accept` (with a valid row) returns to READ_A0.', done: false },
    { zh: '測試平台：16 個 row 的 A0/A1 順序、第二個 byte 進來前不 valid、無效讀不 capture、讀到一半暫停、CI 多拍 backpressure、每 row 只接受一次、DA_WAIT 時不重讀、k 只在實體寫入成功時前進、reset/init/錯誤/test、非法狀態。', en: 'Testbench: A0/A1 order over 16 rows, no valid before the second capture, no capture on invalid reads, pause mid-row, multi-clock CI backpressure, one acceptance per row, no reload during DA_WAIT, k advances only on physical success, reset/init/fault/test, illegal state.', done: false }
  ],
  deliver: [
    { zh: '`formatter.v`、測試平台。', en: '`formatter.v` and its testbench.' }
  ],
  questions: [
    { zh: 'input buffer 讀取 MUX → formatter 暫存器的 setup/hold 要在選定的 clock 下過；不行就先調 MUX 或排程，不要直接加 pipeline（會改介面合約）。', en: 'The input-buffer read mux → formatter register path must meet setup/hold at the chosen clock; if not, revisit the mux or schedule before adding a pipeline stage (that changes the contract).' }
  ],
  tables: [
    { title: { zh: '三狀態序列器', en: 'Three-state sequencer' },
      head: ['Code', { zh: '狀態', en: 'State' }, { zh: '輸出／動作', en: 'Outputs / actions' }, { zh: '轉移', en: 'Transition' }],
      rows: [
        ['00', 'READ_A0', { zh: 'fmt_group 0；format_en 時讀，byte 有效才存 A0_REG', en: 'fmt_group 0; read when format_en, capture A0_REG only on a valid byte' }, { zh: '存到 → READ_A1；否則保持', en: 'Captured → READ_A1; else hold' }],
        ['01', 'READ_A1', { zh: 'fmt_group 1；同上存 A1_REG', en: 'fmt_group 1; capture A1_REG likewise' }, { zh: '存到 → ROW_HOLD；否則保持', en: 'Captured → ROW_HOLD; else hold' }],
        ['10', 'ROW_HOLD', { zh: '不讀 buffer；row valid；兩個 byte 保持', en: 'No buffer reads; row valid; both bytes held' }, { zh: '被接受 → READ_A0；否則保持', en: 'Accepted → READ_A0; else hold' }],
        ['11', { zh: '保留／非法', en: 'Reserved / illegal' }, { zh: '不 capture、不讀、不 valid', en: 'No capture/read/valid' }, { zh: '要 reset／init／作廢', en: 'Needs reset / init / invalidation' }]
      ] },
    { title: { zh: '邊緣順序（bank 鎖住、byte 有效、CI ready）', en: 'Edge order (bank locked, bytes valid, CI ready)' },
      head: [{ zh: '邊緣', en: 'Edge' }, { zh: '之前', en: 'Before' }, { zh: '這一拍', en: 'At the edge' }, { zh: '之後', en: 'After' }],
      rows: [
        ['E1', { zh: 'READ_A0；位址 k', en: 'READ_A0; address k' }, { zh: '存 A0[k]', en: 'Capture A0[k]' }, { zh: 'READ_A1；位址 16+k', en: 'READ_A1; address 16+k' }],
        ['E2', { zh: 'READ_A1；位址 16+k', en: 'READ_A1; address 16+k' }, { zh: '存 A1[k]', en: 'Capture A1[k]' }, { zh: 'ROW_HOLD；row valid', en: 'ROW_HOLD; row valid' }],
        [{ zh: 'E3 或之後', en: 'E3 or later' }, { zh: 'ROW_HOLD；CI 請求出現', en: 'ROW_HOLD; CI request shown' }, { zh: 'CI 存位址／資料；row_accept', en: 'CI captures address/data; row_accept' }, { zh: 'formatter READ_A0；controller DA_WAIT', en: 'Formatter READ_A0; controller DA_WAIT' }],
        [{ zh: '之後實體完成', en: 'Later physical completion' }, { zh: 'DA_WAIT；formatter 不讀', en: 'DA_WAIT; formatter reads disabled' }, { zh: '成功回應 → k 前進', en: 'Successful response advances k' }, { zh: '下一個 DA_REQ，或 row 15 後 DOT_INIT', en: 'Next DA_REQ, or DOT_INIT after row 15' }]
      ],
      note: { zh: 'E1／E2／E3 只是順序，不是量到的延遲，也不是假設 SRAM 寫入只要三拍。', en: 'E1/E2/E3 describe order only—not measured latency and not an assumed three-clock SRAM write.' } }
  ],
  code: `// formatter.v — fixed-8 row packer (Irene 10/25 hardware proposal v1; not simulated)
module formatter (
  input  wire        CLK, RST_N, TEST_SCAN,
  input  wire        job_init, invalidate_job,
  input  wire        format_en,          // controller is in DA_REQ
  input  wire        row_accept,         // CI accepted the DAMEM write request (not physical completion)
  input  wire [7:0]  fmt_rdata,
  input  wire        fmt_rvalid,
  output wire        fmt_group,          // 0 -> A0[k], 1 -> A1[k]  (in_addr = {fmt_group, k})
  output wire        fmt_rd_en,
  output wire [15:0] fmt_row_data,       // {A1_REG, A0_REG}
  output wire        fmt_row_valid
);
  localparam READ_A0 = 2'b00, READ_A1 = 2'b01, ROW_HOLD = 2'b10;
  reg [1:0] STATE_Q;  reg [7:0] A0_REG, A1_REG;          // 18 stored bits
  wire normal  = RST_N && !TEST_SCAN && !invalidate_job && !job_init;
  assign fmt_rd_en     = normal && format_en && ((STATE_Q == READ_A0) || (STATE_Q == READ_A1));
  assign fmt_group     = normal && (STATE_Q == READ_A1);
  wire   capture_A0    = fmt_rd_en && fmt_rvalid && (STATE_Q == READ_A0);
  wire   capture_A1    = fmt_rd_en && fmt_rvalid && (STATE_Q == READ_A1);
  assign fmt_row_valid = normal && (STATE_Q == ROW_HOLD);
  assign fmt_row_data  = fmt_row_valid ? {A1_REG, A0_REG} : 16'd0;
  // TODO: state transitions (row_accept qualified by fmt_row_valid), reset/init/invalidate -> READ_A0
endmodule`,
  about: [
    { zh: 'controller 在 DA_REQ 用 `ci_req_valid = in_DA_REQ && fmt_row_valid` 發 DAMEM 寫入；`row_accept = in_DA_REQ && ci_req_valid && ci_req_ready`。', en: 'In DA_REQ the controller issues the DAMEM write with `ci_req_valid = in_DA_REQ && fmt_row_valid`; `row_accept = in_DA_REQ && ci_req_valid && ci_req_ready`.' },
    { zh: '在 E3，CI 要存**邊緣前**的 16-bit word，之後自己保持到實體寫入完成；週邊不能在接受後還依賴 formatter 的輸出。', en: 'At E3 CI must sample the **pre-edge** 16-bit word and hold its own copy through the physical write; the periphery must not rely on the live formatter output after acceptance.' },
    { zh: '例子：k = 12，byte 12 = A0[12] = 0x35、byte 28 = A1[12] = 0xA2 → DAMEM row 12 寫 0xA235。計算時 g = 1 選 A1[12] = 0xA2 的 8 個 bit（dout[16·12+8 … 16·12+15]），8 個 bit 同時和 weight bit 做 AND，沒有一個一個選 bit p。', en: 'Example: k = 12, byte 12 = A0[12] = 0x35, byte 28 = A1[12] = 0xA2 → DAMEM row 12 gets 0xA235. In compute, g = 1 selects the 8 bits of A1[12] = 0xA2 (dout[16·12+8 … 16·12+15]), all ANDed with the weight bit at once; no bit p is picked one at a time.' },
    { zh: '不做乘法、加總、權重轉置、最後量化或實體 WL 時序——這些都有各自的區塊。', en: 'No multiplication, reduction, weight transpose, final quantization or physical WL timing—those have their own owners.' }
  ],
  signals: [
    { name: 'fmt_group', w: '1', from: 'formatter', to: 'agu', zh: '0 讀 A0[k]、1 讀 A1[k]，經 in_addr = {fmt_group, k}。', en: '0 reads A0[k], 1 reads A1[k], via in_addr = {fmt_group, k}.' },
    { name: 'fmt_rd_en', w: '1', from: 'formatter', to: 'input-buffer', zh: '讀取狀態時開組合讀取。', en: 'Enable the combinational byte read in a read state.' },
    { name: 'fmt_row_data', w: '16', from: 'formatter', to: 'cim-interface', zh: '{A1[k], A0[k]}；等接受時保持不變。', en: '{A1[k], A0[k]}; held stable while waiting for acceptance.' },
    { name: 'fmt_row_valid', w: '1', from: 'formatter', to: 'controller', zh: '兩個 byte 都存好；controller 用它決定 DAMEM 寫入的 ci_req_valid。', en: 'Both bytes captured; qualifies the controller’s DAMEM-write ci_req_valid.' }
  ],
  params: {}
});
