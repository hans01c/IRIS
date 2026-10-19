// 結果緩衝（改善 3）｜ Result buffer (improvement 3) — Hans
CIM.block({
  id: 'result-buffer',
  owner: ['hans'],
  kind: 'rtl',
  stage: 'plan',
  updated: '2026-10-19',
  imp: true,
  name:   { zh: '結果緩衝', en: 'Result buffer' },
  short:  { zh: '結果緩衝', en: 'result buffer' },
  oneLine: {
    zh: '2 × 32-bit 的小緩衝。結果先放這裡，CCU 就能馬上算下一個；緩衝再分兩次寫進 DOMEM。',
    en: 'A small 2 × 32-bit buffer. Results wait here so the CCU can start the next one; the buffer then writes each result to DOMEM in two halves.'
  },
  tasks: [
    { zh: '寫 2 格、32-bit 的 FIFO，每格也存結果編號 slot = g·4 + j。', en: 'Write a 2-entry, 32-bit FIFO. Each entry also stores the result slot = g·4 + j.', done: false },
    { zh: '取出時分兩拍寫 DOMEM：先低 16 bit（row = slot·2），再高 16 bit（row = slot·2 + 1）。', en: 'Drain each entry in two cycles: low 16 bits to row slot·2, then high 16 bits to row slot·2 + 1.', done: false },
    { zh: '滿了就拉 `rb_full`，讓序列器等。', en: 'Raise `rb_full` when full so the sequencer waits.', done: false },
    { zh: '測試平台：連續推 8 個結果，確認 DOMEM 收到的位址和資料都對。', en: 'Testbench: push 8 results back to back and check every DOMEM address and data word.', done: false }
  ],
  deliver: [
    { zh: '`result_buffer.v` 和測試平台。', en: '`result_buffer.v` and its testbench.' }
  ],
  questions: [
    { zh: '深度 1 還是 2？', en: 'Depth 1 or 2?' },
    { zh: '如果 DOMEM 改成一次寫 32 bit，還需要它嗎？', en: 'Is it still needed if DOMEM writes 32 bits at once?' }
  ],
  code: `// result_buffer.v — 2 x 32-bit FIFO between the CCU and DOMEM
module result_buffer (
  input  wire        clk,
  input  wire        rst_n,
  // from the CCU
  input  wire        rb_push,        // = ccu_valid
  input  wire [31:0] result,
  input  wire [3:0]  result_slot,    // g*4 + j, from the sequencer
  output wire        rb_full,
  output wire        rb_empty,
  // to DOMEM: two writes per entry
  output reg         dm_we,
  output reg  [3:0]  dm_waddr,       // slot*2 + half
  output reg  [15:0] dm_wdata
);
  // TODO 1: 2-entry storage {result, slot}, write pointer, read pointer, count
  // TODO 2: drain: low half (half = 0), then high half (half = 1), then pop
  // TODO 3: rb_full / rb_empty from count
endmodule`,
  about: [
    { zh: '沒有它時，CCU 要等兩次寫入做完才能開始下一個結果，每個結果多等約 1 + 2·t_dw 拍。', en: 'Without it, the CCU waits for both writes before the next result: about 1 + 2·t_dw extra cycles per result.' },
    { zh: '代價約 64 個 flip-flop 加一點控制。', en: 'Cost: about 64 flip-flops plus a little control.' }
  ],
  signals: [
    { name: 'rb_full / rb_empty', w: '1 / 1', from: 'result-buffer', to: 'sequencer', zh: '滿了就要等；空了表示都寫完了。', en: 'Wait while full; empty means everything is written.', imp: true },
    { name: 'result_slot', w: '4', from: 'sequencer', to: 'result-buffer', zh: '這個結果是 Y[g][j]，slot = g·4 + j。', en: 'This result is Y[g][j]; slot = g·4 + j.', imp: true }
  ],
  params: {}
});
