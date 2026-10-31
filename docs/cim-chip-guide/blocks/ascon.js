// 安全功能（10/30 確認要做）：網站只保留有安全的版本。內容沿用 10/19 版本；訊號端點已改成現在的區塊（serial、controller、config-status）。
// Security feature (confirmed 10/30): the site shows only the security version. Content from 10/19; signal endpoints now use the current blocks (serial, controller, config-status).
// ASCON 解密 ｜ ASCON decryption — Alex
CIM.block({
  id: 'ascon',
  owner: ['alex'],
  ownerFrom: { zh: '10/30 由 Jiawei 改給 Alex', en: 'Moved from Jiawei to Alex on 10/30' },
  kind: 'rtl',
  stage: 'plan',
  updated: '2026-10-30',
  name:   { zh: 'ASCON 解密與檢查', en: 'ASCON decrypt and check' },
  short:  { zh: 'ASCON', en: 'ASCON' },
  oneLine: {
    zh: '用金鑰把權重解密，並檢查標籤。標籤對了，權重才能用。',
    en: 'Decrypts the weights with the key and checks the tag. Weights are usable only if the tag matches.'
  },
  tasks: [
    { zh: '寫 Ascon 置換（permutation）的一輪：加常數、S-box、線性層。一拍一輪。', en: 'Write one round of the Ascon permutation: constant addition, S-box, linear layer. One round per cycle.', done: false },
    { zh: '寫解密流程：初始化 p12 → AD p8 → 每個密文區塊 p8 → 結尾 p12 → 比對標籤。', en: 'Write the decrypt flow: init p12 → AD p8 → p8 per ciphertext block → final p12 → compare the tag.', done: false },
    { zh: '照規格處理 padding：64 B 剛好是 4 個整區塊，最後還有一個只含 padding 的區塊。', en: 'Handle padding per the spec: 64 B is exactly 4 full blocks, so a padding-only block follows.', done: false },
    { zh: '每解出 128 bit，拆成 8 個 16-bit row 寫進權重 SRAM。', en: 'Split every 128 decrypted bits into 8 rows of 16 bits for the weight SRAM.', done: false },
    { zh: '標籤用固定時間比對；不符就通知 controller 清除權重。', en: 'Compare the tag in constant time; on a mismatch tell the controller to erase the weights.', done: false },
    { zh: '用 NIST SP 800-232 的 Ascon-AEAD128 測試向量驗證。不能用舊版 Ascon-128 的向量。', en: 'Verify with Ascon-AEAD128 test vectors for NIST SP 800-232. Vectors for the older Ascon-128 will not match.', done: false },
    { zh: '合成，看面積和最高頻率；太大的話改成兩拍一輪（cpr = 2）。', en: 'Synthesize and check area and top clock; if too big, use two cycles per round (cpr = 2).', done: false }
  ],
  deliver: [
    { zh: '`ascon_dec.v`、測試平台（含官方測試向量）。', en: '`ascon_dec.v` and a testbench with official test vectors.' },
    { zh: '面積與時序報告。', en: 'Area and timing reports.' }
  ],
  questions: [
    { zh: 'AD 裡放哪些欄位？（建議 layer、tile、長度、格式版本）', en: 'Which fields go in the AD? (Suggested: layer, tile, length, format version.)' },
    { zh: 'nonce 由誰產生？', en: 'Who generates the nonce?' }
  ],
  code: `// ascon_dec.v — Ascon-AEAD128 decrypt + tag check (NIST SP 800-232)
module ascon_dec (
  input  wire         clk,
  input  wire         rst_n,
  input  wire         asc_start,     // load key + nonce, run p12
  input  wire [127:0] key,           // from puf_ctrl
  input  wire [127:0] asc_nonce,     // from registers
  input  wire [127:0] asc_tag_in,    // from registers
  input  wire         asc_ad_valid,  // one 128-bit AD block
  input  wire         asc_ct_valid,  // one 128-bit ciphertext block
  input  wire         asc_ct_last,
  input  wire [127:0] asc_din,
  output wire         asc_ready,     // ready for the next block
  output reg          asc_pt_valid,
  output reg  [127:0] asc_pt,        // -> 8 rows of the weight SRAM
  output reg          asc_done,
  output reg          tag_ok
);
  reg [319:0] S;                     // state: five 64-bit words
  // TODO 1: round function (constant, S-box, linear layer), one round per cycle
  // TODO 2: FSM  INIT(p12) -> AD(p8) -> CT(p8 per block) -> PAD -> FINAL(p12) -> COMPARE
  // TODO 3: constant-time tag compare -> tag_ok, asc_done
endmodule`,
  about: [
    { zh: '參數：金鑰、nonce、標籤、rate 都是 128 bit；外層 12 輪，內層 8 輪。', en: 'Parameters: key, nonce, tag and rate are all 128 bits; 12 outer rounds, 8 inner rounds.' },
    { zh: '64 B 權重加一個 AD 區塊約 64 輪。一拍一輪約 64 拍，可以邊收邊算。', en: '64 B of weights plus one AD block is about 64 rounds: about 64 cycles at one round per cycle, overlapping with receiving.' },
    { zh: '驗證前寫進 SRAM 的明文不能被拿去算，也讀不出來；失敗就整塊清除。', en: 'Plaintext written before the check cannot be used or read out; on failure the whole SRAM is erased.' }
  ],
  signals: [
    { name: 'asc_start', w: '1', from: 'controller', to: 'ascon', zh: '載入金鑰與 nonce，開始。', en: 'Load key and nonce, then start.' },
    { name: 'asc_nonce', w: '128', from: 'config-status', to: 'ascon', zh: '每批權重唯一的 nonce。', en: 'A nonce unique to each weight batch.' },
    { name: 'asc_ad_valid', w: '1', from: 'controller', to: 'ascon', zh: '送入 AD 區塊。', en: 'Send an AD block.' },
    { name: 'asc_ct_valid / asc_ct_last', w: '1 / 1', from: 'controller', to: 'ascon', zh: '送入密文；last 是最後一塊。', en: 'Send ciphertext; last marks the final block.' },
    { name: 'asc_din', w: '128', from: 'serial', to: 'ascon', zh: 'AD 或密文區塊。', en: 'An AD or ciphertext block.' },
    { name: 'asc_pt_valid / asc_pt', w: '1 / 128', from: 'ascon', to: 'weight-sram', zh: '解出的明文，拆成 8 個 row 寫入。', en: 'Decrypted plaintext, written as 8 rows.' },
    { name: 'asc_tag_in', w: '128', from: 'config-status', to: 'ascon', zh: '主機給的標籤。', en: 'The tag from the host.' },
    { name: 'tag_ok', w: '1', from: 'ascon', to: 'controller', zh: '標籤相符。', en: 'The tag matches.' }
  ],
  params: {
    cpr: { value: 1, zh: '每輪拍數', en: 'cycles per round' }
  }
});
