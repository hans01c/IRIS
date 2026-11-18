// 安全功能（10/30 確認要做）：網站只保留有安全的版本。內容沿用 10/19 版本；訊號端點已改成現在的區塊（serial、controller、config-status）。
// Security feature (confirmed 10/30): the site shows only the security version. Content from 10/19; signal endpoints now use the current blocks (serial, controller, config-status).
// PUF 控制與金鑰 ｜ PUF control and key — Alex
CIM.block({
  id: 'puf',
  owner: ['alex'],
  kind: 'rtl',
  stage: 'plan',
  updated: '2026-11-11',
  name:   { zh: 'PUF 控制與金鑰', en: 'PUF control and key' },
  short:  { zh: 'PUF 控制', en: 'PUF control' },
  oneLine: {
    zh: '開機時讀出權重 SRAM 的 PUF 值，修正錯誤，做出 128-bit 金鑰。',
    en: 'At power-up it reads PUF values from the weight SRAM, fixes errors, and makes a 128-bit key.'
  },
  tasks: [
    { zh: '寫 `puf_ctrl` 狀態機：向 07 要求評估第 r 列（`puf_req`），07 把 PUF_EVAL 交給 08，08 負責 `puf_fbcut`、`puf_eval` 和讀取，16 bit 經 07 回來（`puf_rsp`）。PUF 不直接碰 SRAM（11/11）。', en: 'Write the `puf_ctrl` state machine: ask 07 to evaluate row r (`puf_req`); 07 hands PUF_EVAL to 08, which drives `puf_fbcut`, `puf_eval` and the read, and the 16 bits come back through 07 (`puf_rsp`). The PUF never touches the SRAM itself (11/11).', done: false },
    { zh: '多數決一個 row 一個 row 做：每個 row 評估 E 次，只要 16 個計數器（整塊一起做要 512 個）。', en: 'Vote one row at a time: evaluate each row E times. That needs 16 counters instead of 512.', done: false },
    { zh: '選錯誤修正方式。先做一個簡單、能跑通的版本（例如重複碼），再換成更省位元的。', en: 'Pick an error-correction scheme. Start with a simple one that works (e.g. a repetition code), then switch to a more bit-efficient one.', done: false },
    { zh: '寫 KDF，把修正後的位元壓成 128-bit 金鑰。可以重用 ASCON 的核心。', en: 'Write the KDF that compresses the corrected bits into a 128-bit key. It can reuse the ASCON core.', done: false },
    { zh: '測試平台：用有雜訊的 PUF 模型（每次讀都有少量 bit 翻轉），確認每次開機都做出同一把金鑰。翻轉率可照模擬：約 1.4% 的位元會翻，而且集中在少數弱位（模擬裡是 1–4% 的 cell）；也要測更壞的情況（例如論文的 13.5%）。', en: 'Testbench: use a noisy PUF model (a few bits flip on every read) and check every power-up makes the same key. Use the simulated flip rate: about 1.4% of reads flip, concentrated in a few weak bits (1–4% of cells in simulation); also test worse cases (e.g. the paper’s 13.5%).', done: false },
    { zh: '寫註冊流程：第一次怎麼產生 helper data 和金鑰（先在模擬裡做）。弱位判斷：晶片上量不到 cell 穩定要多久（t_res），所以註冊時重複評估，任何一次不一致就把那個位元遮掉。11/15 stage G 定案：1.0 V 讀 3 次、0.85 V 和 1.15 V 各讀 1 次（只在標稱電壓讀 7 次仍有 1.1×10⁻³ 錯誤率，不夠），所以註冊時 VDD 要可調（片外 pad 或片內 LDO 待定）；金鑰位元取多數決。', en: 'Write enrollment: how helper data and the key are made the first time (in simulation first). Weak-bit detection: the chip cannot measure how long a cell takes to settle (t_res), so enrollment repeats evaluations and masks any bit that ever disagrees. Settled by stage G (11/15): 3 reads at 1.0 V plus one each at 0.85 V and 1.15 V (7 reads at nominal VDD alone still leave 1.1×10⁻³), so VDD must be adjustable during enrollment (off-chip pad or on-chip LDO, open); key bits take the majority.', done: false }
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
  input  wire         start,          // one pulse from the controller after reset
  // row evaluations through 07 (07 sends PUF_EVAL to 08; 11/11)
  output wire         puf_req_valid,  // "evaluate row r"
  output wire [4:0]   puf_req_row,
  input  wire         puf_req_ready,
  input  wire         puf_rsp_valid,  // 16 bits of row r are back
  input  wire [15:0]  puf_rsp_data,
  output wire         puf_rsp_ready,
  // helper data from serial (LOAD_H, op 06; 11/11)
  input  wire         helper_valid,
  input  wire [5:0]   helper_addr,    // word 0..63, must arrive in order
  input  wire [15:0]  helper_data,
  output wire         helper_ready,
  // key, wired only to ASCON
  output reg  [127:0] key,
  output reg          key_valid,
  output reg          ecc_fail
);
  // TODO 1: FSM  IDLE -> REQ -> WAIT -> COUNT -> (next eval / next row) -> ECC -> KDF -> DONE
  // TODO 2: 16 counters of $clog2(E+1) bits; vote for the current row
  // TODO 3: error correction with helper data, then KDF -> key; set key_valid or ecc_fail
endmodule`,
  about: [
    { zh: '重複讀 E 次取多數決，丟掉不穩的 bit；剩下的錯誤用 helper data 修正，再壓成金鑰。', en: 'Read E times, take a majority vote and drop unstable bits. Fix the remaining errors with helper data, then compress into the key.' },
    { zh: 'helper data 可以公開，存在外部 Flash，開機時用 serial 的新命令 LOAD_H（06）送進來：64 個 16-bit 字（32 列 × 遮罩 M_r、offset W_r），依序直接交給 PUF，不經 02（11/11）。', en: 'Helper data can be public. It sits in external Flash and comes in at power-up with the new serial command LOAD_H (06): 64 sixteen-bit words (32 rows × mask M_r and offset W_r), in order, straight to the PUF without going through 02 (11/11).' },
    { zh: '11/11：PUF 不直接操作 Weight SRAM。所有記憶體存取都由 07 下命令、08 執行：PUF 向 07 要求，07 發 PUF_EVAL 給 08，08 照 weight-sram 頁的順序操作 cell 再讀出。key 做好後 07 看 `key_valid`，不再接受 PUF 的請求；08 另外建議加 PF_LOCK（收過一般命令後 PUF_EVAL 一律報錯），兩層保險。', en: '11/11: the PUF does not drive the weight SRAM itself. Every memory access is issued by 07 and run by 08: the PUF asks 07, 07 sends PUF_EVAL to 08, and 08 runs the cell sequence from the weight-SRAM page and reads the row. Once the key is made, 07 sees `key_valid` and stops taking PUF requests; 08 is also asked to add PF_LOCK (PUF_EVAL errors after any normal command), so there are two locks.' },
    { zh: '金鑰只連到 ASCON，讀不出來；金鑰暫存器也不能接上掃描鏈。', en: 'The key goes only to ASCON and cannot be read out. Keep the key register off the scan chain.' },
    { zh: '參考論文把錯誤修正（BCH）放在片外；全部放片內的話，面積要另外估。', en: 'The reference paper does error correction (BCH) off-chip. Doing it all on-chip needs its own area estimate.' },
    { zh: '**位元夠不夠（11/15 stage G 更新）**：512 個 cell 按註冊結果遮掉約 6.4% 後約剩 479 位（最多可遮 25%）；128-bit 金鑰加 3 倍重複碼要 384 位，夠用。重複碼每 3 位取多數，所以單一金鑰位元錯的機率 p_bit = 3p²(1−p) + p³，整把金鑰失敗 P_fail = 1 − (1 − p_bit)^128。要 P_fail ≤ 10⁻³，遮罩後每位錯誤率 p 要 ≲ 0.1%（p = 0.1% 時 P_fail ≈ 4×10⁻⁴）。不遮罩只靠重複碼不夠（p ≈ 1% 時 P_fail ≈ 4%），所以遮罩是必需的。', en: '**Enough bits? (updated 11/15, stage G)**: masking about 6.4% of 512 cells by enrollment leaves about 479 bits (up to 25% may be masked); a 128-bit key with a 3× repetition code needs 384, so it fits. The code votes over 3 bits, so one key bit fails with p_bit = 3p²(1−p) + p³ and the whole key with P_fail = 1 − (1 − p_bit)^128. For P_fail ≤ 10⁻³ the per-bit error after masking must be p ≲ 0.1% (p = 0.1% gives P_fail ≈ 4×10⁻⁴). The repetition code alone is not enough (p ≈ 1% gives P_fail ≈ 4%), so masking is required.' }
  ],
  widgets: ['puf-est'],
  signals: [
    { name: 'helper_valid / helper_addr / helper_data', w: '1 / 6 / 16', from: 'serial', to: 'puf', zh: 'LOAD_H（06）的 helper data：第 0…63 個字，必須依序；PUF 自己檢查順序，經 `req_ready`／`req_error` 回覆 serial。key 做好後不再接受（11/11）。', en: 'Helper data from LOAD_H (06): word 0…63, in order; the PUF checks the order itself and answers serial through `req_ready`/`req_error`. Not accepted once the key is made (11/11).' },
    { name: 'puf_req_valid / puf_req_row / puf_rsp_ready', w: '1 / 5 / 1', from: 'puf', to: 'cim-interface', zh: '要求評估第 r 列；收下 07 的回覆（回覆的訊號列在 07 頁）。07 只在開機（key_valid = 0）時接受（11/11）。', en: 'Asks to evaluate row r and takes 07’s reply (the reply signals are listed on the 07 page). 07 accepts it only at power-up, while key_valid = 0 (11/11).' },
    { name: 'ecc_fail', w: '1', from: 'puf', to: 'controller', zh: '錯誤修不好，金鑰不能用。', en: 'Errors could not be fixed; the key is unusable.' },
    { name: 'key', w: '128', from: 'puf', to: 'ascon', zh: '金鑰。只有這一條線。', en: 'The key. This is its only wire.' },
    { name: 'key_valid', w: '1', from: 'puf', to: 'controller', zh: '金鑰做好了。', en: 'The key is ready.' },
    { name: 'key_valid (07)', w: '1', from: 'puf', to: 'cim-interface', zh: '同一條 `key_valid` 也接到 07：0 = 開機，07 給 PUF 用；1 = 只收 03 的命令、拒絕 PUF 的請求（11/11）。', en: 'The same `key_valid` also goes to 07: 0 = power-up, 07 serves the PUF; 1 = only 03’s commands, PUF requests are refused (11/11).' }
  ],
  params: {
    tmvE: { value: 7, zh: 'PUF 評估次數 E', en: 'PUF evaluations E' }
  }
});
