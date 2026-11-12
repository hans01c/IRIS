// 01 單時脈序列主機介面 ｜ 01 Single-clock serial host interface — Jiawei（沿用 spi.js 的負責人）
// 內容來源：Irene 10/25 docs/architecture/blocks/01-serial.md（commit f4a08a8）與 docs/architecture/01-serial/01-serial.svg
CIM.block({
  id: 'serial',
  owner: ['jiawei'],
  ownerFrom: { zh: '沿用舊 spi.js 的負責人，待組內確認', en: 'Carried over from the old spi.js; team to confirm' },
  kind: 'rtl',
  stage: 'design',
  updated: '2026-11-11',
  ref: {
    no: '01', diagram: 'arch/01-serial.svg', src: 'docs/architecture/01-serial/',
    status: { zh: 'Hardware v1 已定義；「8-bit byte、一筆交易一個命令」與「循序 load → compute → read＋輪詢」已由 Irene 確認；peer 合約等後面區塊。', en: 'Hardware v1 defined; “8-bit bytes, one command per transaction” and “sequential load → compute → read with polling” confirmed by Irene; peer contracts wait for later blocks.' }
  },
  changed: [
    { zh: '11/11（Ana 提案，待 Jiawei 確認）：加第 6 個命令 LOAD_H（06）：helper data 第 0…63 個 16-bit 字，依序直接交給 PUF。nonce、tag 不另加命令，用 WR_CSR 寫進 02 的 NONCE0–3、TAG0–3。', en: '11/11 (Ana’s proposal, for Jiawei to confirm): a sixth command, LOAD_H (06): helper-data words 0…63 (16 bits each), in order, straight to the PUF. Nonce and tag need no new command: WR_CSR writes them into 02’s NONCE0–3 and TAG0–3.' },
    { zh: '10/30：確認做安全功能；原本「有安全時要多做」的項目併進工作清單。', en: '10/30: security confirmed; the former “extra work with security” items are now regular tasks.' },
    { zh: '取代舊的 SPI：**沒有 SCLK、沒有跨時脈**，整個介面用晶片的 CLK（DOCX §2）。', en: 'Replaces the old SPI: **no SCLK and no clock crossing**; the interface runs on the chip CLK (DOCX §2).' },
    { zh: '固定長度交易：6 byte 請求 → 1 byte 轉向 → 5 byte 回覆，共 96 個 CLK 邊緣。', en: 'Fixed transaction: 6-byte request → 1-byte turnaround → 5-byte reply, 96 CLK edges in total.' },
    { zh: 'opcode 改成 5 個：WR_CSR、RD_CSR、LOAD_W、LOAD_X、READ_OUT；拿掉 PUF_BOOT、密文、nonce、tag（10/25 沒有安全功能的基準；10/30 起 LOAD_W 改送密文，11/11 加 LOAD_H）。', en: 'Five opcodes: WR_CSR, RD_CSR, LOAD_W, LOAD_X, READ_OUT. PUF_BOOT, ciphertext, nonce and tag are gone (the 10/25 baseline without security; from 10/30 LOAD_W carries ciphertext, and 11/11 adds LOAD_H).' },
    { zh: '設定暫存器拆到 02 Config/Status；TEST/SCAN 用 MOSI/MISO 當 scan in/out。', en: 'Registers moved to 02 Config/Status; TEST/SCAN reuses MOSI/MISO as scan in/out.' }
  ],
  name:   { zh: '01 單時脈序列主機介面', en: '01 Single-clock serial host interface' },
  short:  { zh: '01 Serial', en: '01 Serial' },
  oneLine: {
    zh: '主機（第一版就是 testbench）唯一的出入口：用晶片 CLK 收 6 byte 命令、回 5 byte 狀態與資料，一筆交易固定 96 拍。',
    en: 'The host’s only way in and out (the testbench in v1): on the chip CLK it takes a 6-byte command and returns a 5-byte status and data reply, always 96 clocks.'
  },
  tasks: [
    { zh: '寫 RX：`RX_SHIFT[7:0]`、`BIT_COUNT[2:0]`、`BYTE_COUNT[2:0]`；第 8 個 bit 用 `{RX_SHIFT[6:0], MOSI}` 存欄位，不要用舊的 RX（會掉最後一個 bit）。', en: 'Write RX: `RX_SHIFT[7:0]`, `BIT_COUNT[2:0]`, `BYTE_COUNT[2:0]`. On the 8th bit capture fields from `{RX_SHIFT[6:0], MOSI}`, not the old RX (which loses the last bit).', done: false },
    { zh: '欄位暫存器：`OP_REG[7:0]`、`ADDR_REG[7:0]`、`DATA_REG[31:0]`（MSB byte 先到）；在第 8、16、24、32、40、48 個上升緣存。', en: 'Field registers: `OP_REG[7:0]`, `ADDR_REG[7:0]`, `DATA_REG[31:0]` (MSB byte first), captured on rising edges 8, 16, 24, 32, 40, 48.', done: false },
    { zh: '5 狀態 `STATE_REG[2:0]`：IDLE → RX → TURN → RESP → HOLD（等 CS_N 拉高）。', en: 'Five-state `STATE_REG[2:0]`: IDLE → RX → TURN → RESP → HOLD (wait for CS_N high).', done: false },
    { zh: '第 49 拍（第一個 TURN 邊緣）是唯一的請求邊緣：未知 opcode → ERROR、`req_error` → ERROR、`!req_ready` → BUSY，否則接受一次；同一拍把 40-bit 回覆快照進 `TX_SHIFT`。', en: 'Edge 49 (first TURN edge) is the only request edge: unknown opcode → ERROR, `req_error` → ERROR, `!req_ready` → BUSY, else accept once. Snapshot the 40-bit reply into `TX_SHIFT` on that same edge.', done: false },
    { zh: 'TX：第 57 拍時 STATUS 的 MSB 已在 `TX_SHIFT[39]`，第 58–96 拍每拍移一位；第 96 拍後進 HOLD，最後一個 bit 保持到 CS_N 拉高。', en: 'TX: at edge 57 the STATUS MSB already sits in `TX_SHIFT[39]`; shift once per edge 58–96; after edge 96 enter HOLD and keep the last bit until CS_N rises.', done: false },
    { zh: '回覆選擇器（4 選 1）：{OK, rd_data}、{OK, 0}、{BUSY, 0}、{ERROR, 0}；normal/scan 2:1 MUX 選 `TX_SHIFT[39]` 或 `scan_out`。', en: 'Reply selector (4:1): {OK, rd_data}, {OK, 0}, {BUSY, 0}, {ERROR, 0}; a normal/scan 2:1 mux picks `TX_SHIFT[39]` or `scan_out`.', done: false },
    { zh: '同步低態 reset（至少兩個上升緣、在下降緣放開）；CS_N 在第 49 拍前拉高 = 放棄這筆、沒有副作用。', en: 'Synchronous active-low reset (at least two rising edges, release on a falling edge). CS_N high before edge 49 aborts the frame with no side effect.', done: false },
    { zh: '測試平台：六個命令、讀值 0/1/2 和非平凡圖樣、bit/byte 順序、只接受一次、BUSY/ERROR 沒有副作用、第 49 拍前後放棄、第一個與最後一個回覆 bit、reset、多餘的 clock、normal/scan 切換。', en: 'Testbench: all six commands; read values 0/1/2 and nontrivial patterns; bit/byte order; exactly-once acceptance; no side effects on BUSY/ERROR; abort before/after edge 49; first/last reply bits; reset; extra clocks; normal/scan selection.', done: false },
    { zh: '安全：LOAD_W 改送密文；加 LOAD_H（06）把 helper data 送給 PUF；nonce、tag 用 WR_CSR 寫進 02（不另加命令）。', en: 'Security: LOAD_W carries ciphertext; add LOAD_H (06) to send helper data to the PUF; nonce and tag go into 02 with WR_CSR (no extra command).', done: false }
  ],
  deliver: [
    { zh: '`serial_if.v`、測試平台、上面各項測試結果。', en: '`serial_if.v`, its testbench and results for the cases above.' },
    { zh: '給 testbench 主機用的 frame 產生函式（6 byte 進、5 byte 出）。', en: 'A frame helper for the testbench host (6 bytes out, 5 bytes back).' }
  ],
  questions: [
    { zh: '之後的 debug 要不要讀 raw sum（例如加一個 raw-DOMEM 讀取命令）？目前**沒有同意**，READ_OUT 不涵蓋。', en: 'Should later debug read raw sums (e.g. a raw-DOMEM read command)? **Not agreed** yet; READ_OUT does not cover it.' },
    { zh: '同拍接受／讀值合約（`req_ready`、`req_error`、`rd_data` 在第 49 拍前要穩定）要等 controller、config、buffer 確認。', en: 'The same-clock accept/read contract (`req_ready`, `req_error`, `rd_data` stable before edge 49) waits on the controller, config and buffer reviews.' },
    { zh: 'pad 的 setup/hold 和最高 CLK 還沒驗證。', en: 'Pad setup/hold and the top CLK are not verified yet.' }
  ],
  tables: [
    { title: { zh: '一筆交易（固定長度，不需要長度欄位）', en: 'One transaction (fixed length, no length field)' },
      head: [{ zh: '階段', en: 'Phase' }, { zh: '拍數／byte', en: 'Clocks / bytes' }, { zh: '內容', en: 'Content' }],
      rows: [
        [{ zh: '請求', en: 'Request' }, '48 / 6', 'OP8, ADDR8, DATA[31:24], DATA[23:16], DATA[15:8], DATA[7:0]'],
        [{ zh: '轉向', en: 'Turnaround' }, '8 / 1', { zh: '主機送 0；晶片在第 49 拍接受或拒絕，並快照回覆', en: 'Host sends zeros; chip accepts or rejects at edge 49 and snapshots the reply' }],
        [{ zh: '回覆', en: 'Reply' }, '40 / 5', 'STATUS8, RDATA[31:24], RDATA[23:16], RDATA[15:8], RDATA[7:0]'],
        [{ zh: '間隔', en: 'Gap' }, '≥ 1', { zh: 'CS_N 拉高至少一整個 CLK', en: 'CS_N high for at least one full CLK' }]
      ],
      note: { zh: '共 96 個有效 CLK 邊緣。STATUS：00 = OK、01 = BUSY／重試、02 = ERROR。所有 byte 與 32-bit 資料都是 MSB 先。沒有 checksum、burst、自動加位址。', en: '96 active CLK edges. STATUS: 00 = OK, 01 = BUSY/retry, 02 = ERROR. All bytes and the 32-bit payload are MSB first. No checksum, burst or auto-increment.' } },
    { title: { zh: '命令（提案編碼）', en: 'Commands (proposed encoding)' },
      head: ['OP', { zh: '操作', en: 'Operation' }, { zh: 'ADDR / DATA 意義', en: 'ADDR / DATA meaning' }],
      rows: [
        ['01', 'WR_CSR', { zh: '暫存器編號；32-bit 寫入值。START 是 CONTROL 暫存器的 bit 0。', en: 'Register index; 32-bit value. START is bit 0 of CONTROL.' }],
        ['02', 'RD_CSR', { zh: '暫存器編號；回覆帶讀值快照。', en: 'Register index; the reply carries the read snapshot.' }],
        ['03', 'LOAD_W', { zh: '密文第 0…31 個 16-bit 字（必須依序）；DATA[15:0] = 16-bit 密文，交給 ASCON（11/11）。', en: 'Ciphertext word 0…31 (in order); DATA[15:0] = 16 bits of ciphertext, handed to ASCON (11/11).' }],
        ['04', 'LOAD_X', { zh: '輸入 byte 編號（0…31，必須依序）；DATA[7:0] = activation。', en: 'Input byte index (0…31, in order); DATA[7:0] = activation.' }],
        ['05', 'READ_OUT', { zh: '輸出 byte 編號（0…7）；回覆已發布 bank 的 byte（補 0 到 32 bit）。', en: 'Output byte index (0…7); returns a zero-extended byte from the published bank.' }],
        ['06', 'LOAD_H', { zh: 'helper data 第 0…63 個 16-bit 字（必須依序）；DATA[15:0]，直接交給 PUF。只在開機、key 還沒做好時接受（11/11）。', en: 'Helper-data word 0…63 (in order); DATA[15:0], straight to the PUF. Accepted only at power-up, before the key is made (11/11).' }]
      ],
      note: { zh: 'ADDR8 不會放大記憶體：目標區塊自己檢查範圍。LOAD_W／LOAD_X／LOAD_H 位址 0 重新開始一批，跳號回 ERROR。PUF、ASCON 沒有自己的控制命令：helper data 用 LOAD_H、nonce／tag 用 WR_CSR、密文用 LOAD_W；也沒有 CPU 命令。', en: 'ADDR8 does not enlarge any memory; the target checks its own range. Address 0 restarts a LOAD_W/LOAD_X/LOAD_H batch; out-of-order gets ERROR. The PUF and ASCON have no control commands of their own: helper data uses LOAD_H, nonce/tag use WR_CSR, ciphertext uses LOAD_W; there are no CPU commands.' } },
    { title: { zh: '內部硬體（約 105 個儲存 bit，未合成）', en: 'Internal hardware (about 105 stored bits, before synthesis)' },
      head: [{ zh: '元件', en: 'Element' }, { zh: '寬度', en: 'Width' }, { zh: '做什麼', en: 'Action' }],
      rows: [
        ['RX_SHIFT', '8', { zh: 'MOSI 移入成 byte', en: 'Shift MOSI into a byte' }],
        ['BIT_COUNT', '3', { zh: '0…7，比 7 判斷 byte 完成', en: '0…7; compare with 7 for byte done' }],
        ['BYTE_COUNT', '3', { zh: '請求 0…5、回覆 0…4，依狀態共用', en: 'Request 0…5, reply 0…4, shared by state' }],
        ['OP_REG / ADDR_REG', '8 / 8', { zh: '請求 byte 0 / 1', en: 'Request bytes 0 / 1' }],
        ['DATA_REG', '32', { zh: '請求 byte 2…5，MSB 先', en: 'Request bytes 2…5, MSB first' }],
        ['STATE_REG', '3', 'IDLE, RX, TURN, RESP, HOLD'],
        ['TX_SHIFT', '40', { zh: '回覆快照兼移位器；不另外放 32-bit 回覆緩衝或 FIFO', en: 'Reply snapshot and serializer; no extra 32-bit buffer or FIFO' }],
        [{ zh: '回覆選擇器', en: 'Reply selector' }, { zh: '40 組合', en: '40 comb.' }, '{OK,rd_data} / {OK,0} / {BUSY,0} / {ERROR,0}'],
        [{ zh: 'normal/scan MUX', en: 'Normal/scan mux' }, '1-bit 2:1', { zh: 'TEST/SCAN 選 TX_SHIFT[39] 或 scan_out', en: 'TEST/SCAN picks TX_SHIFT[39] or scan_out' }]
      ] },
    { title: { zh: '逐拍（上升緣編號 1…96）', en: 'Edge by edge (rising edges 1…96)' },
      head: [{ zh: '邊緣', en: 'Edges' }, { zh: '發生什麼', en: 'What happens' }],
      rows: [
        ['1–48', { zh: '收 6 個請求 byte；IDLE 且 CS_N 低時第一個 bit 立刻收，沒有隱藏的 dummy bit。', en: 'Receive six request bytes; with CS_N low in IDLE the first bit is taken at once (no hidden dummy bit).' }],
        ['49', { zh: '第一個 TURN 邊緣：決定 OK／BUSY／ERROR，只發一次 `req_valid`，同拍快照 40-bit 回覆。', en: 'First TURN edge: decide OK/BUSY/ERROR, issue `req_valid` once, snapshot the 40-bit reply.' }],
        ['50–56', { zh: '轉向剩下的 byte 時間，TX 不移位；記憶體服務可以同時繼續。', en: 'Rest of the turnaround byte; TX does not shift. Memory service may continue.' }],
        ['57', { zh: '第一個回覆 bit 已在 TX_SHIFT[39]，先不要移；主機在接下來的下降緣取樣。', en: 'First reply bit already in TX_SHIFT[39]; do not shift yet. Host samples on the next falling edge.' }],
        ['58–96', { zh: '每個上升緣移一位，主機在下降緣取樣；第 96 拍給最後一個 RDATA bit，進 HOLD。', en: 'Shift once per rising edge, host samples on falling edges; edge 96 supplies the last RDATA bit, then HOLD.' }],
        [{ zh: '之後', en: 'After' }, { zh: '主機拉高 CS_N 至少一整個 CLK；HOLD 丟掉多餘的 MOSI，不會發第二個請求。', en: 'Host raises CS_N for at least one full CLK; HOLD drops extra MOSI bits and cannot issue a second request.' }]
      ] }
  ],
  code: `// serial_if.v — single-clock serial host interface (Irene 10/25 hardware proposal v1)
// Contract below is a proposal from docs/architecture/blocks/01-serial.md; not simulated yet.
module serial_if (
  input  wire        CLK,          // chip clock: all registers use the rising edge
  input  wire        RST_N,        // synchronous, active low
  input  wire        CS_N,         // active-low select; one command per CS_N low period
  input  wire        MOSI,         // host changes MOSI / CS_N on falling edges
  input  wire        TEST_SCAN,    // 1 = scan mode, normal commands disabled
  output wire        MISO,         // TX_SHIFT[39] in normal mode, scan_out in scan mode
  // one request to the existing target path (CSR / controller / input buffer / ASCON)
  output reg         req_valid,    // only on edge 49, recognised opcode, normal mode, CS_N low
  output reg  [7:0]  req_op,
  output reg  [7:0]  req_addr,
  output reg  [31:0] req_wdata,
  input  wire        req_ready,    // selected destination can take it now
  input  wire        req_error,    // illegal address / order / forbidden op -> no side effect
  input  wire [31:0] rd_data,      // combinational CSR or output-register read, valid before edge 49
  // scan
  output wire        scan_in,
  input  wire        scan_out
);
  localparam IDLE = 3'd0, RX = 3'd1, TURN = 3'd2, RESP = 3'd3, HOLD = 3'd4;
  localparam ST_OK = 8'h00, ST_BUSY = 8'h01, ST_ERR = 8'h02;
  reg [2:0]  STATE_REG;
  reg [7:0]  RX_SHIFT;
  reg [2:0]  BIT_COUNT, BYTE_COUNT;
  reg [7:0]  OP_REG, ADDR_REG;
  reg [31:0] DATA_REG;
  reg [39:0] TX_SHIFT;

  wire [7:0] byte_now = {RX_SHIFT[6:0], MOSI};          // use this on the 8th bit
  wire known_op = (OP_REG >= 8'h01) && (OP_REG <= 8'h06);   // 06 LOAD_H (11/11)
  // req_fire = req_valid && req_ready && !req_error; no memory/control side effect otherwise

  assign MISO    = TEST_SCAN ? scan_out : TX_SHIFT[39];
  assign scan_in = MOSI;

  // TODO 1: RX path: shift, bit/byte counters, field captures at edges 8,16,24,32,40,48
  // TODO 2: edge 49: unknown op -> ERROR; req_error -> ERROR; !req_ready -> BUSY; else accept once
  //         snapshot {status8, rdata32} into TX_SHIFT on the same edge (read data cannot tear)
  // TODO 3: edges 50-56 hold; 57 present MSB; 58-96 shift; then HOLD until CS_N high
  // TODO 4: CS_N high before edge 49 aborts with no side effect; reset/test gating
endmodule`,
  about: [
    { zh: '主機在下降緣改 MOSI／CS_N、在下降緣取樣 MISO；晶片暫存器都用上升緣，所以晶片內沒有下降緣路徑，主機有半個週期的取樣時間。實際 pad timing 還要驗證。', en: 'The host changes MOSI/CS_N and samples MISO on falling edges; chip registers use rising edges only, giving a half-cycle launch/sample window without a falling-edge chip path. Pad timing still needs checking.' },
    { zh: 'OK 只代表「目標區塊接受了」，不是記憶體寫完或推論完成；主機要輪詢 STATUS。忙碌時改東西的命令會拿到 BUSY，RD_CSR 永遠可以讀。', en: 'OK only means the target accepted the request, not that a memory write or inference finished; the host polls STATUS. Mutating commands get BUSY while busy; RD_CSR always works.' },
    { zh: 'LOAD_W／LOAD_X 只在 load／idle 階段允許，LOAD_H 只在開機、key 還沒做好時允許；READ_OUT 需要已發布的完整輸出 bank。服務出錯後要 reset 並重新載入，CLEAR_STATUS 不會讓 controller 恢復。', en: 'LOAD_W/LOAD_X are allowed only in the load/idle phase, LOAD_H only at power-up before the key is made; READ_OUT needs a published output bank. After a service fault: reset and reload; CLEAR_STATUS does not recover the controller.' },
    { zh: '在 MISO 回覆視窗外的值沒意義；不假設 pad 有高阻抗，也不加輸出致能硬體。', en: 'MISO outside the reply window is ignored; no high-Z pad behaviour or output-enable hardware is assumed.' }
  ],
  widgets: ['serial-frame'],
  signals: [
    { name: 'CS_N', w: '1', from: 'host', to: 'serial', zh: '片選，低態有效；一個低電位期間只做一個命令。', en: 'Chip select, active low; one command per low period.' },
    { name: 'MOSI', w: '1', from: 'host', to: 'serial', zh: '命令與資料；scan 模式時當 scan_in。', en: 'Commands and data; scan_in in scan mode.' },
    { name: 'MISO', w: '1', from: 'serial', to: 'host', zh: '回覆（TX_SHIFT[39]）或 scan_out。', en: 'Reply (TX_SHIFT[39]) or scan_out.' },
    { name: 'req_valid / req_op / req_addr / req_wdata', w: '1 / 8 / 8 / 32', from: 'serial', to: 'controller', zh: '第 49 拍送出的一個請求，路由到 CSR、controller、input buffer、ASCON（LOAD_W 的密文）或 PUF（LOAD_H 的 helper data）。', en: 'One request at edge 49, routed to the CSR, controller, input buffer, ASCON (LOAD_W ciphertext) or the PUF (LOAD_H helper data).' },
    { name: 'req_ready / req_error / rd_data', w: '1 / 1 / 32', from: 'all', to: 'serial', zh: '被選到的目標回報：能不能收、是否錯誤、讀值（第 49 拍前穩定）。', en: 'From the selected target: can accept, error, read value (stable before edge 49).' },
    { name: 'csr_valid / csr_write / csr_addr / csr_wdata', w: '1 / 1 / 8 / 32', from: 'serial', to: 'config-status', zh: 'WR_CSR／RD_CSR 路由到暫存器檔。', en: 'WR_CSR/RD_CSR routed to the register file.' },
    { name: 'host_w_valid / host_w_addr', w: '1 / 8', from: 'serial', to: 'controller', zh: 'LOAD_W 請求與完整 8-bit 位址（截斷前先檢查）。', en: 'LOAD_W request and full 8-bit address (checked before truncation).' },
    { name: 'host_w_data', w: '16', from: 'serial', to: 'ascon', zh: 'LOAD_W 的 DATA[15:0] = 16-bit 密文，交給 ASCON，湊滿 128 bit 解一塊。11/11 起不直接進 07：weight 只能從 ASCON 經 07 寫進 Weight SRAM。', en: 'LOAD_W DATA[15:0] = 16 bits of ciphertext for ASCON, which decrypts every 128 bits. Since 11/11 it no longer goes straight to 07: weights reach the weight SRAM only from ASCON through 07.' },
    { name: 'host_x_valid / host_x_addr', w: '1 / 8', from: 'serial', to: 'controller', zh: 'LOAD_X 請求與完整位址。', en: 'LOAD_X request and full address.' },
    { name: 'host_x_data', w: '8', from: 'serial', to: 'input-buffer', zh: 'DATA[7:0]；上面的 bit 忽略。', en: 'DATA[7:0]; upper bits ignored.' },
    { name: 'host_out_addr', w: '8', from: 'serial', to: 'agu', zh: 'READ_OUT 的 byte 編號。', en: 'READ_OUT byte index.' },
    { name: 'scan_in / scan_out', w: '1 / 1', from: 'serial', to: 'all', zh: 'TEST/SCAN 時 MOSI → scan chain → MISO。', en: 'In TEST/SCAN: MOSI → scan chain → MISO.' }
  ],
  params: {
    frame: { value: 96, zh: '一筆交易的有效拍數', en: 'active clocks per transaction' }
  }
});
