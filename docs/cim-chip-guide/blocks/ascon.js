// 安全功能（10/30 確認要做）：網站只保留有安全的版本。內容沿用 10/19 版本；訊號端點已改成現在的區塊（serial、controller、config-status）。
// Security feature (confirmed 10/30): the site shows only the security version. Content from 10/19; signal endpoints now use the current blocks (serial, controller, config-status).
// ASCON 解密 ｜ ASCON decryption — Alex
CIM.block({
  id: 'ascon',
  owner: ['alex'],
  ownerFrom: { zh: '10/30 由 Jiawei 改給 Alex', en: 'Moved from Jiawei to Alex on 10/30' },
  kind: 'rtl',
  stage: 'plan',
  updated: '2026-11-11',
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
    { zh: '每解出 128 bit，拆成 8 個 16-bit 字，經 07 寫進權重 SRAM：每個字拉 `asc_w_valid`、放在 `asc_w_data`，03 發 WS WRITE，07 收下那一拍 `asc_w_accept`，換下一個字。ASCON 不直接碰 SRAM（11/11 規則：記憶體存取都由 07 下命令、08 執行）。', en: 'Split every 128 decrypted bits into 8 16-bit words and write them into the weight SRAM through 07: for each word raise `asc_w_valid` with the word on `asc_w_data`; 03 sends a WS WRITE, and on the edge 07 takes it (`asc_w_accept`) move to the next word. ASCON never touches the SRAM itself (11/11 rule: memory accesses are issued by 07 and run by 08).', done: false },
    { zh: '標籤用固定時間比對；不符就讓 `tag_ok` = 0 通知 controller，controller 進 ZEROIZE、拉 `zeroize`，由 07 把 32 個 row 寫成 0（ASCON 不用另外輸出 0；11/11）。', en: 'Compare the tag in constant time; on a mismatch `tag_ok` = 0 tells the controller, which enters ZEROIZE and raises `zeroize` so 07 writes all 32 rows to 0 (ASCON need not output zeros; 11/11).', done: false },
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
  input  wire [127:0] asc_din,       // from the wrapper: 8 x host_w_data (11/11)
  output wire         asc_ready,     // ready for the next block
  output reg          asc_pt_valid,
  output reg  [127:0] asc_pt,        // -> the wrapper splits it into 8 asc_w_data words for 07 (11/11)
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
    { zh: '驗證前寫進 SRAM 的明文不能被拿去算，也讀不出來；失敗就整塊清除。', en: 'Plaintext written before the check cannot be used or read out; on failure the whole SRAM is erased.' },
    { zh: '外殼（wrapper，11/11）：把 serial 的 `host_w_data`（每次 LOAD_W 16 bit）湊成 128-bit 的 `asc_din` 給核心，再把核心的 128-bit `asc_pt` 拆成 8 個 `asc_w_data` 交給 07。`asc_din`、`asc_pt` 是外殼裡的線，不在區塊之間的訊號表。', en: 'Wrapper (11/11): it collects serial `host_w_data` (16 bits per LOAD_W) into the 128-bit `asc_din` for the core, and splits the core’s 128-bit `asc_pt` into 8 `asc_w_data` words for 07. `asc_din` and `asc_pt` are wires inside the wrapper, so they are not in the block-to-block signal table.' },
    { zh: '11/11：weight 只有一條路：01 → ASCON → 07 → 08 → 09。serial 的 LOAD_W 資料只送 ASCON，沒有明文的寫入路，所以 tag 檢查不能被繞過。', en: '11/11: weights have one path only: 01 → ASCON → 07 → 08 → 09. Serial’s LOAD_W data goes only to ASCON; there is no plaintext write path, so the tag check cannot be bypassed.' }
  ],
  signals: [
    { name: 'asc_start', w: '1', from: 'controller', to: 'ascon', zh: '載入金鑰與 nonce，開始。', en: 'Load key and nonce, then start.' },
    { name: 'asc_nonce', w: '128', from: 'config-status', to: 'ascon', zh: '每批權重唯一的 nonce。', en: 'A nonce unique to each weight batch.' },
    { name: 'asc_ad_valid', w: '1', from: 'controller', to: 'ascon', zh: '送入 AD 區塊。', en: 'Send an AD block.' },
    { name: 'asc_ct_valid / asc_ct_last', w: '1 / 1', from: 'controller', to: 'ascon', zh: '送入密文；last 是最後一塊。', en: 'Send ciphertext; last marks the final block.' },
    { name: 'asc_w_valid', w: '1', from: 'ascon', to: 'controller', zh: '有一個解好的 16-bit 字可以寫（11/11）。', en: 'A decrypted 16-bit word is ready to write (11/11).' },
    { name: 'asc_w_data', w: '16', from: 'ascon', to: 'cim-interface', zh: '解出的明文，一次一個 16-bit 字；07 在接受 WS WRITE 那一拍存起來（取代原本的 asc_pt → weight-sram）。', en: 'Decrypted plaintext, one 16-bit word at a time; 07 captures it on the edge it accepts the WS WRITE (replaces asc_pt → weight-sram).' },
    { name: 'asc_tag_in', w: '128', from: 'config-status', to: 'ascon', zh: '主機給的標籤。', en: 'The tag from the host.' },
    { name: 'tag_ok', w: '1', from: 'ascon', to: 'controller', zh: '標籤相符。', en: 'The tag matches.' }
  ],
  params: {
    cpr: { value: 1, zh: '每輪拍數', en: 'cycles per round' }
  }
});
