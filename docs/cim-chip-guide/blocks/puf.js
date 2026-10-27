// 安全選項（go/no-go 待定）：10/25 基準（Irene，without_security）沒有這個區塊。本週 Alex 測簡化版 PUF weight SRAM 後決定要不要加回。
// Security option (go/no-go pending): not in the 10/25 baseline (Irene, without_security). Decided after Alex's simplified PUF weight-SRAM test this week.
// 內容保留 10/19 版本；訊號裡的 spi / sequencer 指的是舊區塊（現在是 serial / controller）。
// PUF 控制與金鑰 ｜ PUF control and key — Alex
CIM.block({
  id: 'puf',
  owner: ['alex'],
  kind: 'rtl',
  stage: 'plan',
  updated: '2026-10-19',
  name:   { zh: 'PUF 控制與金鑰', en: 'PUF control and key' },
  short:  { zh: 'PUF 控制', en: 'PUF control' },
  oneLine: {
    zh: '開機時讀出權重 SRAM 的 PUF 值，修正錯誤，做出 128-bit 金鑰。',
    en: 'At power-up it reads PUF values from the weight SRAM, fixes errors, and makes a 128-bit key.'
  },
  tasks: [
    { zh: '寫 `puf_ctrl` 狀態機：送 `puf_fbcut`、`puf_eval`，再讀出 row。', en: 'Write the `puf_ctrl` state machine: pulse `puf_fbcut` and `puf_eval`, then read a row.', done: false },
    { zh: '多數決一個 row 一個 row 做：每個 row 評估 E 次，只要 16 個計數器（整塊一起做要 512 個）。', en: 'Vote one row at a time: evaluate each row E times. That needs 16 counters instead of 512.', done: false },
    { zh: '選錯誤修正方式。先做一個簡單、能跑通的版本（例如重複碼），再換成更省位元的。', en: 'Pick an error-correction scheme. Start with a simple one that works (e.g. a repetition code), then switch to a more bit-efficient one.', done: false },
    { zh: '寫 KDF，把修正後的位元壓成 128-bit 金鑰。可以重用 ASCON 的核心。', en: 'Write the KDF that compresses the corrected bits into a 128-bit key. It can reuse the ASCON core.', done: false },
    { zh: '測試平台：用有雜訊的 PUF 模型（每次讀都有少量 bit 翻轉），確認每次開機都做出同一把金鑰。', en: 'Testbench: use a noisy PUF model (a few bits flip on every read) and check every power-up makes the same key.', done: false },
    { zh: '寫註冊流程：第一次怎麼產生 helper data 和金鑰（先在模擬裡做）。', en: 'Write enrollment: how helper data and the key are made the first time (in simulation first).', done: false }
  ],
  deliver: [
    { zh: '`puf_ctrl.v` 和測試平台。', en: '`puf_ctrl.v` and its testbench.' },
    { zh: '合成後的面積與時序報告。', en: 'Area and timing reports after synthesis.' }
  ],
  questions: [
    { zh: '錯誤修正放片內還是片外？', en: 'Error correction on-chip or off-chip?' },
    { zh: 'TEST 模式能不能讀 PUF 原始值？', en: 'May TEST mode read raw PUF values?' }
  ],
  code: `// puf_ctrl.v — make the 128-bit key from the weight SRAM at power-up
module puf_ctrl #(
  parameter E = 7                     // evaluations per row
)(
  input  wire         clk,
  input  wire         rst_n,
  input  wire         start,          // one pulse from the sequencer after reset
  // weight SRAM in PUF mode
  output reg          ws_mode,        // 1 = PUF mode
  output reg          puf_fbcut,
  output reg          puf_eval,
  output reg          ws_rd_en,
  output reg  [4:0]   ws_addr,
  input  wire [15:0]  ws_rdata,
  // helper data from SPI
  input  wire         helper_valid,
  input  wire [15:0]  helper_data,
  output wire         helper_ready,
  // key, wired only to ASCON
  output reg  [127:0] key,
  output reg          key_valid,
  output reg          ecc_fail
);
  // TODO 1: FSM  IDLE -> CUT -> EVAL -> READ -> COUNT -> (next eval / next row) -> ECC -> KDF -> DONE
  // TODO 2: 16 counters of $clog2(E+1) bits; vote for the current row
  // TODO 3: error correction with helper data, then KDF -> key; set key_valid or ecc_fail
endmodule`,
  about: [
    { zh: '重複讀 E 次取多數決，丟掉不穩的 bit；剩下的錯誤用 helper data 修正，再壓成金鑰。', en: 'Read E times, take a majority vote and drop unstable bits. Fix the remaining errors with helper data, then compress into the key.' },
    { zh: 'helper data 可以公開，存在外部 Flash，開機時從 SPI 送進來。', en: 'Helper data can be public. It sits in external Flash and comes in over SPI at power-up.' },
    { zh: '金鑰只連到 ASCON，讀不出來；金鑰暫存器也不能接上掃描鏈。', en: 'The key goes only to ASCON and cannot be read out. Keep the key register off the scan chain.' },
    { zh: '參考論文把錯誤修正（BCH）放在片外；全部放片內的話，面積要另外估。', en: 'The reference paper does error correction (BCH) off-chip. Doing it all on-chip needs its own area estimate.' }
  ],
  widgets: ['puf-est'],
  signals: [
    { name: 'helper_valid / helper_data', w: '1 / 16', from: 'spi', to: 'puf', zh: 'helper data 進來。', en: 'Helper data in.' },
    { name: 'puf_sample_valid', w: '1', from: 'weight-sram', to: 'puf', zh: '這拍讀到的是有效的 PUF 值。', en: 'This read is a valid PUF sample.' },
    { name: 'ecc_fail', w: '1', from: 'puf', to: 'sequencer', zh: '錯誤修不好，金鑰不能用。', en: 'Errors could not be fixed; the key is unusable.' },
    { name: 'key', w: '128', from: 'puf', to: 'ascon', zh: '金鑰。只有這一條線。', en: 'The key. This is its only wire.' },
    { name: 'key_valid', w: '1', from: 'puf', to: 'sequencer', zh: '金鑰做好了。', en: 'The key is ready.' }
  ],
  params: {
    tmvE: { value: 7, zh: 'PUF 評估次數 E', en: 'PUF evaluations E' }
  }
});
