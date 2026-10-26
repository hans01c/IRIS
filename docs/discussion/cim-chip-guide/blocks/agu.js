// 04 位址產生器 AGU ｜ 04 Address generator (AGU) — Jiawei（沿用 sequencer.js 的迴圈計數器）
// 內容來源：Irene 10/25 docs/architecture/blocks/04-agu.md（commit f4a08a8）
CIM.block({
  id: 'agu',
  owner: ['jiawei'],
  ownerFrom: { zh: '沿用舊 sequencer.js（j、b、g 迴圈）的負責人，待組內確認', en: 'Carried over from the old sequencer.js (j, b, g loops); team to confirm' },
  kind: 'rtl',
  stage: 'design',
  updated: '2026-10-25',
  ref: {
    no: '04', diagram: 'arch/04-agu.svg', src: 'docs/architecture/04-agu/',
    status: { zh: 'Hardware v1：五個計數器共 19 bit；位址打包用 120 個 job／960 個 dot 做過數學檢查。還沒有 RTL。', en: 'Hardware v1: five counters, 19 bits; address packing checked mathematically on 120 jobs / 960 dots. No RTL yet.' }
  },
  changed: [
    { zh: '新的獨立區塊：舊 sequencer 的 j、b、g 計數器變成 K／P／Q／SLOT 加上權重載入的 W_COUNT。', en: 'New block: the old sequencer’s j, b, g counters become K/P/Q/SLOT plus W_COUNT for weight loading.' },
    { zh: '權重 bit 的名字從 b 改成 q；activation bit 叫 p；slot s = 4g + j（g、j 是 slot 的線，不另存）。', en: 'The weight bit is now q (was b); the activation bit is p; slot s = 4g + j (g and j are wires of slot, not stored).' },
    { zh: '位址大多是現有 bit 的串接：`ws_addr = {j,q}`、`da_col = {g,p}`、`dm_addr = {slot,half_sel}`。', en: 'Addresses are mostly concatenations: `ws_addr = {j,q}`, `da_col = {g,p}`, `dm_addr = {slot,half_sel}`.' }
  ],
  name:   { zh: '04 位址產生器（AGU）', en: '04 Address generator (AGU)' },
  short:  { zh: '04 AGU', en: '04 AGU' },
  oneLine: {
    zh: 'controller 決定「什麼時候」，AGU 給「哪裡」：權重 row、DAMEM row／column、DOMEM row、buffer byte，以及每個迴圈的「最後一個」旗標。',
    en: 'The controller decides when; the AGU says where: weight row, DAMEM row/column, DOMEM row, buffer byte, plus a “last” flag for each loop.'
  },
  tasks: [
    { zh: '五個暫存器：`W_COUNT[5:0]`、`K_REG[3:0]`、`P_REG[2:0]`、`Q_REG[2:0]`、`SLOT_REG[2:0]`；每個都是 Q → 加一 → D MUX（0／加一／保持）。', en: 'Five registers: `W_COUNT[5:0]`, `K_REG[3:0]`, `P_REG[2:0]`, `Q_REG[2:0]`, `SLOT_REG[2:0]`, each Q → incrementer → D mux (zero / +1 / hold).', done: false },
    { zh: '優先順序：reset → TEST_SCAN 保持 → invalidate → 一般清除 → 允許的加一 → 保持；到最後值就保持，不 wrap。', en: 'Priority: reset → TEST_SCAN hold → invalidate → ordinary clear → permitted increment → hold. Terminal values hold instead of wrapping.', done: false },
    { zh: '位址輸出照下表；兩個 2:1 MUX（`ws_addr`、`out_addr`）選主機或運算的位址。', en: 'Address outputs per the table; two 2:1 muxes (`ws_addr`, `out_addr`) pick host or compute indices.', done: false },
    { zh: '`w_load_addr_ok`：完整 8-bit 位址在 0…31，且是 0（重新開始）或下一個還沒完成的 row。W_COUNT 要 6 bit，32 不能截成 0。', en: '`w_load_addr_ok`: full 8-bit address in 0…31 and either 0 (restart) or the next uncompleted row. W_COUNT needs 6 bits so 32 never truncates to 0.', done: false },
    { zh: '`W_COUNT` 只在權重寫入**成功回應**時 +1；START 不清它（權重可以重用）。', en: '`W_COUNT` increments only on a **successful write response**; START does not clear it (weights can be reused).', done: false },
    { zh: '測試平台：被接受／被拒的 address 0、32 次成功寫入、計數停在 32、START 保留權重、16 個 DAMEM row、512 次成功更新、stall 和錯誤時不前進、slot 在寫回和後處理期間不變。', en: 'Testbench: accepted/rejected address 0, 32 successful writes, count held at 32, START keeps weights, 16 DAMEM rows, 512 successful updates, no advance on stalls/errors, slot held through write-back and post-processing.', done: false }
  ],
  deliver: [
    { zh: '`agu.v`、測試平台；主機端把 S8 權重打包成 32 個 16-bit plane 的腳本。', en: '`agu.v` and testbench; a host script that packs S8 weights into 32 sixteen-bit planes.' }
  ],
  questions: [
    { zh: '`host_out_addr_ok` 只檢查範圍；輸出 bank 的有效／擁有權等 Block 14 review。', en: '`host_out_addr_ok` only checks range; output-bank validity/ownership waits for the Block 14 review.' }
  ],
  tables: [
    { title: { zh: '內部暫存器（共 19 bit）', en: 'Internal registers (19 bits total)' },
      head: [{ zh: '暫存器', en: 'Register' }, { zh: '寬度／範圍', en: 'Width / range' }, { zh: '用途', en: 'Purpose' }, { zh: '清除', en: 'Clear' }, { zh: '前進', en: 'Advance' }],
      rows: [
        ['W_COUNT', '6 / 0…32', { zh: '已完成的權重 row；32 = 齊了', en: 'Completed weight rows; 32 = complete' }, { zh: '新一批、reset、作廢', en: 'New batch, reset, invalidate' }, { zh: '寫入成功回應', en: 'Successful write response' }],
        ['K_REG', '4 / 0…15', { zh: 'DAMEM 載入 row = 項 k', en: 'DAMEM load row = term k' }, 'job_init', { zh: 'row_step（寫入成功）', en: 'row_step (write success)' }],
        ['P_REG', '3 / 0…7', { zh: 'activation bit p', en: 'Activation bit p' }, 'job_init, plane_init, q_step', 'p_step'],
        ['Q_REG', '3 / 0…7', { zh: '權重 bit q', en: 'Weight bit q' }, 'job_init, plane_init', { zh: 'q_step（非最後 q 的 p7）', en: 'q_step (p7 of a non-final q)' }],
        ['SLOT_REG', '3 / 0…7', { zh: '結果 s；後處理重用', en: 'Result s; reused for post-processing' }, 'job_init, post_init', 'slot_step']
      ],
      note: { zh: 'j = slot[1:0]、g = slot[2] 只是線，不另外存。沒有獨立的後處理 slot 計數器。', en: 'j = slot[1:0] and g = slot[2] are wires, not stored. No separate post-processing slot counter.' } },
    { title: { zh: '位址輸出', en: 'Address outputs' },
      head: [{ zh: '輸出', en: 'Output' }, { zh: '寬度', en: 'Width' }, { zh: '式子', en: 'Expression' }, { zh: '去哪', en: 'Destination' }],
      rows: [
        ['ws_addr', '5', 'host_w_sel ? host_w_addr[4:0] : {j,q}', { zh: 'CI → 權重 SRAM row 0…31', en: 'CI → Weight SRAM row 0…31' }],
        ['da_row', '4', 'k', { zh: 'CI → DAMEM 要寫的 row', en: 'CI → DAMEM row to write' }],
        ['da_col', '4', '{g,p}', { zh: 'CI／B08 → DAMEM column 0…15', en: 'CI/B08 → DAMEM column 0…15' }],
        ['dm_addr', '4', '{slot,half_sel}', { zh: 'CI → DOMEM 低／高 row', en: 'CI → DOMEM low/high row' }],
        ['in_addr', '5', '{fmt_group,k}', { zh: 'input buffer byte 0…31', en: 'Input buffer byte 0…31' }],
        ['out_addr', '3', 'host_out_sel ? host_out_addr[2:0] : slot', { zh: '輸出 buffer：主機讀或後處理寫', en: 'Output buffer: host read or post write' }],
        ['p, q', '3 / 3', 'P_REG, Q_REG', { zh: 'CCU 位移 p+q、q7 判斷', en: 'CCU shift p+q, q7 sign' }],
        ['j, g', '2 / 1', 'slot[1:0], slot[2]', { zh: 'bias/shift 通道、輸入編號', en: 'Bias/shift channel, input id' }]
      ] },
    { title: { zh: '旗標', en: 'Flags' },
      head: [{ zh: '輸出', en: 'Output' }, { zh: '意義', en: 'Meaning' }],
      rows: [
        ['last_row', 'k == 15'], ['last_p', 'p == 7'], ['last_q', { zh: 'q == 7；也代表 CCU 要減', en: 'q == 7; also the CCU subtract plane' }], ['last_slot', 'slot == 7'],
        ['weights_complete', 'W_COUNT == 32'],
        ['w_load_addr_ok', { zh: '位址 ≤ 31，且 = 0 或 = 下一個未完成 row', en: 'Address ≤ 31 and = 0 or the next uncompleted row' }],
        ['host_out_addr_ok', 'host_out_addr[7:3] == 0']
      ] },
    { title: { zh: '例子：g = 1、j = 2 → slot 6', en: 'Example: g = 1, j = 2 → slot 6' },
      head: [{ zh: '項目', en: 'Item' }, { zh: '值', en: 'Value' }],
      rows: [
        [{ zh: 'p = 3、q = 5 時的權重 row', en: 'Weight row for p = 3, q = 5' }, '{j,q} = 8·2 + 5 = 21'],
        [{ zh: 'DAMEM column', en: 'DAMEM column' }, '{g,p} = 8·1 + 3 = 11'],
        [{ zh: 'DOMEM row（低／高）', en: 'DOMEM rows (low/high)' }, '12 / 13'],
        [{ zh: '輸出 byte', en: 'Output byte' }, 'slot 6'],
        [{ zh: '載入 DAMEM row 12 時 formatter 讀的 byte', en: 'Bytes the formatter reads for DAMEM row 12' }, '12, 28']
      ] }
  ],
  code: `// agu.v — address generator (Irene 10/25 hardware proposal v1; not simulated)
module agu (
  input  wire       CLK, RST_N, TEST_SCAN,
  // controller events (exactly-once)
  input  wire       job_init, row_step, plane_init, p_step, q_step, slot_step, post_init,
  input  wire       w_load_restart, w_load_step, invalidate_job,
  input  wire       half_sel, host_w_sel, host_out_sel,
  // serial routing (checked before truncation)
  input  wire [7:0] host_w_addr, host_out_addr,
  input  wire       fmt_group,                 // formatter: 0 = A0[k], 1 = A1[k]
  // addresses
  output wire [4:0] ws_addr,
  output wire [3:0] da_row, da_col, dm_addr,
  output wire [4:0] in_addr,
  output wire [2:0] out_addr,
  output wire [2:0] p, q, slot,
  output wire [1:0] j,
  output wire       g,
  // flags
  output wire       last_row, last_p, last_q, last_slot, weights_complete, w_load_addr_ok, host_out_addr_ok
);
  reg [5:0] W_COUNT;  reg [3:0] K_REG;  reg [2:0] P_REG, Q_REG, SLOT_REG;   // 19 bits
  assign p = P_REG;  assign q = Q_REG;  assign slot = SLOT_REG;
  assign j = SLOT_REG[1:0];  assign g = SLOT_REG[2];
  assign ws_addr  = host_w_sel ? host_w_addr[4:0] : {j, q};
  assign da_row   = K_REG;
  assign da_col   = {g, p};
  assign dm_addr  = {SLOT_REG, half_sel};
  assign in_addr  = {fmt_group, K_REG};
  assign out_addr = host_out_sel ? host_out_addr[2:0] : SLOT_REG;
  assign last_row = (K_REG == 4'd15);  assign last_p = (P_REG == 3'd7);
  assign last_q   = (Q_REG == 3'd7);   assign last_slot = (SLOT_REG == 3'd7);
  assign weights_complete = (W_COUNT == 6'd32);
  assign w_load_addr_ok = (host_w_addr[7:5] == 3'b000) &&
                          ((host_w_addr[4:0] == 5'd0) ||
                           ((W_COUNT < 6'd32) && (host_w_addr[4:0] == W_COUNT[4:0])));
  assign host_out_addr_ok = (host_out_addr[7:3] == 5'd0);
  // TODO: each register: reset > TEST_SCAN hold > invalidate > clear > permitted +1 (below terminal) > hold
endmodule`,
  about: [
    { zh: '位址大多是現有 bit 的串接——是走線，不是乘法器。真正的 binary → wordline 解碼器在各記憶體／周邊裡。', en: 'Most addresses are concatenations of existing bits—wiring, not multipliers. Real binary-to-wordline decoders stay inside the memories/periphery.' },
    { zh: '打包：input byte `16g+k` = A[g,k]；DAMEM row k = {A[1,k], A[0,k]}；權重 row `8j+q` 的 bit k = W[j,k] 的 bit q（二補數）；slot `s = 4g+j` 存在 DOMEM row 2s（低）、2s+1（高）。', en: 'Packing: input byte `16g+k` = A[g,k]; DAMEM row k = {A[1,k], A[0,k]}; weight row `8j+q` bit k = bit q of W[j,k] (two’s complement); slot `s = 4g+j` sits in DOMEM rows 2s (low) and 2s+1 (high).' },
    { zh: '主機／testbench 先把權重轉成 bit plane 再載入；AGU 不做轉置。', en: 'The host/testbench transposes weights into bit planes before loading; the AGU does not transpose.' },
    { zh: '`fmt_group` 和運算時的 g 是不同的訊號：每個 DAMEM row 在運算前都要放兩個向量。', en: '`fmt_group` is distinct from compute g: every DAMEM row must hold both vectors before computing.' },
    { zh: '檢查請求 ≠ 接受請求：address 0 只有在 controller 發 `w_load_restart`（請求被接受後）才清 W_COUNT；只是出現或被拒不會清任何東西。', en: 'Checking a request is not accepting it: address 0 clears W_COUNT only on `w_load_restart` after acceptance; a merely presented or rejected address 0 clears nothing.' },
    { zh: '請求被擋住時 controller 不發事件，位址就穩定；保持住的回應不會重複加計數器。', en: 'While a request is blocked no controller events fire, so its address is stable; a held response cannot increment counters twice.' }
  ],
  signals: [
    { name: 'ws_addr', w: '5', from: 'agu', to: 'cim-interface', zh: '權重 row：主機載入時 host_w_addr[4:0]，運算時 {j,q}。', en: 'Weight row: host_w_addr[4:0] when loading, {j,q} when computing.' },
    { name: 'da_row / da_col', w: '4 / 4', from: 'agu', to: 'cim-interface', zh: 'DAMEM 寫入 row k／運算 column {g,p}。CI 只存一個 5-bit 位址欄位。', en: 'DAMEM write row k / compute column {g,p}. CI keeps a single 5-bit address field.' },
    { name: 'dm_addr', w: '4', from: 'agu', to: 'cim-interface', zh: '{slot, half_sel}；CI 保持住，B08 送到 DOMEM 解碼器。', en: '{slot, half_sel}; CI holds it and B08 forwards it to the DOMEM decoder.' },
    { name: 'in_addr', w: '5', from: 'agu', to: 'input-buffer', zh: '{fmt_group, k}：被鎖住 bank 裡的 byte。', en: '{fmt_group, k}: byte in the locked bank.' },
    { name: 'out_addr', w: '3', from: 'agu', to: 'output-buffer', zh: '主機讀或後處理寫的輸出 slot。', en: 'Output slot for a host read or a post-processing write.' },
    { name: 'p / q', w: '3 / 3', from: 'agu', to: 'ccu', zh: '這個乘積向量的 bit 權重；接受前不可改。', en: 'Bit significance of this product vector; stable until acceptance.' },
    { name: 'channel_sel (j)', w: '2', from: 'agu', to: 'config-status', zh: 'slot[1:0]，選 bias[j]／shift[j]。', en: 'slot[1:0], selects bias[j]/shift[j].' },
    { name: 'last_row / last_p / last_q / last_slot', w: '1 each', from: 'agu', to: 'controller', zh: '迴圈終點比較。', en: 'Loop terminal comparisons.' },
    { name: 'weights_complete / w_load_addr_ok / host_out_addr_ok', w: '1 each', from: 'agu', to: 'controller', zh: '32 個權重 row 齊了／LOAD_W 位址合法／READ_OUT 位址在範圍內。', en: 'All 32 weight rows done / LOAD_W address legal / READ_OUT address in range.' }
  ],
  params: {}
});
