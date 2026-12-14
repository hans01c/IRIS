// 安全功能（10/30 確認要做）：網站只保留有安全的版本。內容沿用 10/19 版本；訊號端點已改成現在的區塊（serial、controller、config-status）。
// Security feature (confirmed 10/30): the site shows only the security version. Content from 10/19; signal endpoints now use the current blocks (serial, controller, config-status).
// PUF 控制與金鑰 ｜ PUF control and key — Alex
CIM.block({
  id: 'puf',
  owner: ['alex'],
  ownerFrom: { zh: '11/19 Ana 寫了第一版 `puf_ctrl.v`（ana branch d83d06f），之後以這版為基礎修改', en: 'Ana wrote the first `puf_ctrl.v` on 11/19 (ana branch d83d06f); further changes build on it' },
  kind: 'rtl',
  stage: 'verify',
  updated: '2026-12-10',
  name:   { zh: 'PUF 控制與金鑰', en: 'PUF control and key' },
  short:  { zh: 'PUF 控制', en: 'PUF control' },
  oneLine: {
    zh: '開機時讀出權重 SRAM 的 PUF 值，修正錯誤，做出 128-bit 金鑰。',
    en: 'At power-up it reads PUF values from the weight SRAM, fixes errors, and makes a 128-bit key.'
  },
  tasks: [
    { zh: '寫 `puf_ctrl` 狀態機：向 07 要求評估第 r 列（`puf_req`），07 把 PUF_EVAL 交給 08，08 負責 `ws_fbcut`、`puf_eval` 和讀取，16 bit 經 07 回來（`puf_rsp`）。PUF 不直接碰 SRAM（11/11）。11/19 完成：`rtl/puf_ctrl.v`（Ana，ana branch）。', en: 'Write the `puf_ctrl` state machine: ask 07 to evaluate row r (`puf_req`); 07 hands PUF_EVAL to 08, which drives `ws_fbcut`, `puf_eval` and the read, and the 16 bits come back through 07 (`puf_rsp`). The PUF never touches the SRAM itself (11/11). Done 11/19: `rtl/puf_ctrl.v` (Ana, ana branch).', done: true },
    { zh: '多數決一個 row 一個 row 做：每個 row 評估 E 次，只要 16 個計數器（整塊一起做要 512 個）。已做：E = 7，v = (count ≥ 4)，16 個 3-bit 計數器。', en: 'Vote one row at a time: evaluate each row E times. That needs 16 counters instead of 512. Done: E = 7, v = (count ≥ 4), 16 three-bit counters.', done: true },
    { zh: '選錯誤修正方式。先做一個簡單、能跑通的版本（例如重複碼），再換成更省位元的。已定：片內 code-offset 加 3 倍重複碼。x = (v XOR W_r) AND M_r，選中的位元按列、列內 bit 0→15 的順序排，每 3 位多數決出一個金鑰位元，湊滿 128 位；32 列做完還不夠就 `ecc_fail`。遮罩後錯誤率已經很低（見下方估算），暫不換成更省位元的碼。', en: 'Pick an error-correction scheme. Start with a simple one that works (e.g. a repetition code), then switch to a more bit-efficient one. Settled: on-chip code-offset with a 3× repetition code. x = (v XOR W_r) AND M_r; the selected bits are taken row by row, bit 0→15 within a row, and every 3 give one key bit by majority until 128 are made; if 32 rows are not enough, `ecc_fail`. Masking already makes the error rate low (estimate below), so no more bit-efficient code for now.', done: true },
    { zh: '寫 KDF，把修正後的位元壓成 128-bit 金鑰。可以重用 ASCON 的核心。已做：ASCON 核心跑一次，key = 修正後的 128 位 S，固定 nonce「PUF-KDF/ASCON v1」（16 byte，小端），沒有 AD，一個 16 byte 全 0 區塊，輸出的第一個 key-stream 區塊就是金鑰 K（`puf_ascon.v`）。', en: 'Write the KDF that compresses the corrected bits into a 128-bit key. It can reuse the ASCON core. Done: the ASCON core runs once with key = the corrected 128-bit S, the fixed nonce “PUF-KDF/ASCON v1” (16 bytes, little-endian), no AD and one 16-byte zero block; the first key-stream block it outputs is the key K (`puf_ascon.v`).', done: true },
    { zh: '測試平台：用有雜訊的 PUF 模型（每次讀都有少量 bit 翻轉），確認每次開機都做出同一把金鑰。翻轉率可照模擬：約 1.4% 的位元會翻，而且集中在少數弱位（模擬裡是 1–4% 的 cell）；也要測更壞的情況（例如論文的 13.5%）。11/19：`tb/puf_ascon/tb_puf_ascon.v` 用有雜訊的 PUF 模型（`puf_array_model.v`、`puf_golden.py`），23 次開機都得到正確金鑰，0 錯誤。12/10 用 main 重跑（Icarus Verilog）結果相同，各情況：標稱（平均翻轉 1.00%，34 個 cell 翻轉率 > 1%）10/10、高溫（3.37%，103 個）10/10、開機中 TEST_SCAN 脈衝 3/3，都是正確金鑰；論文的翻轉率（壓力測試 13.87%，348 個）只有 4/10 做出正確金鑰（Python 模型預測約一半），其餘由 tag 檢查擋下，不會用錯的金鑰解出權重。另外測了：金鑰做好後再 `puf_start` 不會重新評估（T5）、別顆晶片的 helper data 和被竄改的 helper data 都被拒絕（T7、T8）、穩定位元不夠時 `ecc_fail` 並鎖住 ASCON（T9）。結論：我們模擬的翻轉率（PEX 後雜訊約 1.1%）下金鑰可靠；13.5% 是這個方案（遮罩 + 3 倍重複碼）撐不住的上限，論文那種情況要靠更強的 ECC（例如 BCH）。', en: 'Testbench: use a noisy PUF model (a few bits flip on every read) and check every power-up makes the same key. Use the simulated flip rate: about 1.4% of reads flip, concentrated in a few weak bits (1–4% of cells in simulation); also test worse cases (e.g. the paper’s 13.5%). 11/19: `tb/puf_ascon/tb_puf_ascon.v` with a noisy PUF model (`puf_array_model.v`, `puf_golden.py`) passes 23 power-ups with the right key, 0 errors. Rerun on main on 12/10 (Icarus Verilog) with the same result: nominal (mean flip 1.00%, 34 cells above 1%) 10/10, hot (3.37%, 103 cells) 10/10 and TEST_SCAN pulses during boot 3/3 made the right key; at the paper’s rate (stress, 13.87%, 348 cells) only 4/10 made the right key (the Python model predicts about half), and the tag check stopped the rest, so wrong keys never decrypt weights. Also tested: `puf_start` after the key does not evaluate again (T5); another chip’s helper data and tampered helper data are rejected (T7, T8); too few stable bits give `ecc_fail` and lock ASCON (T9). Conclusion: the key is reliable at our simulated flip rate (about 1.1% noise after PEX); 13.5% is beyond what this scheme (masking + 3× repetition) can handle, and the paper’s case would need a stronger ECC such as BCH.', done: true },
    { zh: '寫註冊流程：第一次怎麼產生 helper data 和金鑰（先在模擬裡做）。弱位判斷：晶片上量不到 cell 穩定要多久（t_res），所以註冊時重複評估，任何一次不一致就把那個位元遮掉。11/15 stage G 定案：1.0 V 讀 3 次、0.85 V 和 1.15 V 各讀 1 次（只在標稱電壓讀 7 次仍有 1.1×10⁻³ 錯誤率，不夠），所以註冊時 VDD 要可調（片外 pad 或片內 LDO 待定）；金鑰位元取多數決。11/18 硬體已有：復位時把 TEST_SCAN 拉高進註冊模式（不做金鑰），主機用 RD_PUF（0x07）一次讀一列，32 列 × 5 次 = 160 個命令；遮罩和 helper data 在主機算（Jiawei 的註冊軟體），格式見 Alex 的 helper_data_format.md。12/10 狀態：硬體這一半已驗證：全晶片 tb `tb_chip_real` E1（TEST_SCAN strap 進註冊模式、32 列原始讀出正確、LOAD_H／LOAD_W 被拒、不做金鑰）和 `puf_ascon_top` S10／S11（註冊後正常開機）都 PASS。還缺：① 主機註冊軟體不在 repo；現在的 helper data 是 testbench 腳本（`puf_golden.py`、`gen_chip_real.py`）算的，而且 `puf_golden.py` 的註冊規則是「標稱 + 高溫各 15 輪 TMV-7」，不是 stage G 定的「1.0 V 3 次 + 0.85 V + 1.15 V」。這只是 testbench 的替身，不是最終方案：它的 PUF 模型每個 cell 只有一個固定的 mismatch，「高溫」只是雜訊變大，沒有電壓／溫度讓 cell 偏置本身移動的效果，所以在這個模型裡 0.85 V／1.15 V 讀一次和多讀一次標稱沒有差別，testbench 測不出註冊規則的好壞。硬體路徑（RD_PUF 原始讀出、helper data 格式、遮罩、3 倍重複碼、KDF）和用哪條註冊規則無關，已由上面的 tb 驗證；stage G 規則本身由 Spectre 模擬驗證（原理圖 1.8×10⁻⁴，PEX 後 1.7×10⁻⁴，`reports/puf/results_stage_PEX.md`）。Jiawei 的 `tb_system` test 10 用的是 5 次讀（32 列 × 5 = 160 個 RD_PUF，次數和 stage G 一樣），但 stub 沒有電壓變化；② 註冊時怎麼調 VDD 還沒定。padframe 頁有獨立的 VDD_CIM pad，但同一頁寫「不要 regulator 或電壓縮放」，所以片內 LDO 已排除，只剩片外調 VDD_CIM；如果 Weight SRAM 和 periph_ctrl 不同電壓，可能要 level shifter（08 的 open item 10）。', en: 'Write enrollment: how helper data and the key are made the first time (in simulation first). Weak-bit detection: the chip cannot measure how long a cell takes to settle (t_res), so enrollment repeats evaluations and masks any bit that ever disagrees. Settled by stage G (11/15): 3 reads at 1.0 V plus one each at 0.85 V and 1.15 V (7 reads at nominal VDD alone still leave 1.1×10⁻³), so VDD must be adjustable during enrollment (off-chip pad or on-chip LDO, open); key bits take the majority. Hardware since 11/18: holding TEST_SCAN high during reset enters enrollment mode (no key), and the host reads one row per RD_PUF (0x07) command, 32 rows × 5 reads = 160 commands; the host computes the mask and helper data (Jiawei’s enrollment software), format in Alex’s helper_data_format.md. Status 12/10: the hardware half is verified: the full-chip tb `tb_chip_real` E1 (TEST_SCAN strap enters enrollment, all 32 raw rows read correctly, LOAD_H/LOAD_W refused, no key) and `puf_ascon_top` S10/S11 (normal boot after enrollment) pass. Still missing: (1) the host enrollment software is not in the repo; today’s helper data comes from testbench scripts (`puf_golden.py`, `gen_chip_real.py`), and `puf_golden.py` enrolls with 15 TMV-7 rounds at nominal plus 15 hot, not stage G’s 3 reads at 1.0 V plus 0.85 V and 1.15 V. That is a testbench stand-in, not the final procedure: its PUF model gives each cell one fixed mismatch and “hot” only means more noise, with no voltage/temperature shift of the cell’s own bias, so in this model one read at 0.85 V or 1.15 V is no different from one more nominal read, and the testbench cannot judge the enrollment rule. The hardware path (RD_PUF raw reads, helper-data format, mask, 3× repetition code, KDF) does not depend on the rule and is verified by the tbs above; the stage G rule itself is verified with Spectre (schematic 1.8×10⁻⁴, post-PEX 1.7×10⁻⁴, `reports/puf/results_stage_PEX.md`). Jiawei’s `tb_system` test 10 uses 5 reads (32 rows × 5 = 160 RD_PUF, the same count as stage G), but its stub has no voltage dependence; (2) how VDD is adjusted during enrollment is not settled. The padframe page has a separate VDD_CIM pad but also says “no regulator or voltage scaling”, which rules out an on-chip LDO and leaves an off-chip VDD_CIM adjustment; if the Weight SRAM and periph_ctrl then run at different voltages, level shifters may be needed (08’s open item 10).', done: false },
    { zh: '**12/10 review（Claude）**：`puf_ctrl.v`、`puf_ascon.v`、`ascon_dec.v`、`ascon_round.v` 已在 main（和 ana branch d83d06f 完全相同）。`puf_ctrl.v` 對照 helper_data_format.md 一致：每列先收 M_r 再收 W_r 再評估；TMV-7 取 ≥ 4；x = (v XOR W_r) AND M_r；選中的位元按列、列內 bit 0→15，三位一組可跨列；第一個金鑰位元落在 key[0]（s[j] = bit j）；做滿 128 位後其餘忽略，不夠就 `ecc_fail`。KDF：`puf_ascon.v` 的 nonce = "PUF-KDF/ASCON v1"（小端），key = S，解一個全 0 區塊得到的第一個 key-stream 區塊就是 K，和 `puf_golden.py` 的 `kdf()` 相同，`tb_puf_ascon` 23 次開機都對，所以主機軟體可以直接照 `puf_golden.py` 算 K。`puf_ctrl.v` 介面註解裡的 write-reset 已改成 PF_CUT／PF_EVAL／PF_HOLD／PF_JOIN（11/19 已決定不需要 Write Reset）。', en: '**12/10 review (Claude)**: `puf_ctrl.v`, `puf_ascon.v`, `ascon_dec.v` and `ascon_round.v` are on main (identical to ana branch d83d06f). `puf_ctrl.v` matches helper_data_format.md: per row it takes M_r, then W_r, then evaluates; TMV-7 with a threshold of 4; x = (v XOR W_r) AND M_r; selected bits go row by row, bit 0→15 within a row, and a triple may span rows; the first key bit ends in key[0] (s[j] = bit j); bits after the 128th are ignored, and too few give `ecc_fail`. KDF: `puf_ascon.v` uses nonce "PUF-KDF/ASCON v1" (little-endian) and key = S, and the first key-stream block from decrypting one zero block is K, the same as `kdf()` in `puf_golden.py`; `tb_puf_ascon` gets the right key on all 23 power-ups, so the host software can compute K exactly as `puf_golden.py` does. The interface comment in `puf_ctrl.v` that mentioned a write-reset now names the PF_CUT / PF_EVAL / PF_HOLD / PF_JOIN phases (no Write Reset, decided 11/19).', done: true }
  ],
  deliver: [
    { zh: '`puf_ctrl.v` 和測試平台。', en: '`puf_ctrl.v` and its testbench.' },
    { zh: '合成後的面積與時序報告。', en: 'Area and timing reports after synthesis.' }
  ],
  questions: [
    { zh: '錯誤修正放片內還是片外？**已定**：片內（TMV-7 + 遮罩 + 3 倍重複碼），helper data 由主機在註冊時算好。', en: 'Error correction on-chip or off-chip? **Settled**: on-chip (TMV-7 + mask + 3× repetition code); the host computes the helper data at enrollment.' },
    { zh: 'TEST 模式能不能讀 PUF 原始值？**已定（11/18）**：只在註冊模式（復位時 TEST_SCAN = 1）用 RD_PUF 讀，那時不做金鑰；一般開機後讀不到。晶片沒有 OTP，註冊後板上要把 TEST_SCAN 接地，報告裡寫成已知限制。', en: 'May TEST mode read raw PUF values? **Settled (11/18)**: only in enrollment mode (TEST_SCAN = 1 during reset) through RD_PUF, and no key is made then; not after a normal boot. The chip has no OTP, so TEST_SCAN is tied low on the board after enrollment; reported as a known limitation.' },
    { zh: '註冊時 VDD 怎麼調：片外 pad 還是片內 LDO？', en: 'How is VDD adjusted during enrollment: off-chip pad or on-chip LDO?' }
  ],
  code: `// puf_ctrl.v (Ana, 11/19, ana branch d83d06f) — ports only; see rtl/puf_ctrl.v
// TMV (E evaluations per row) -> mask/offset -> 3x repetition code -> KDF through the ASCON core
module puf_ctrl #(
    parameter integer E = 7                 // TMV evaluations per row (odd)
)(
    input  wire         CLK,
    input  wire         RST_N,              // synchronous, active-low (team spec)
    input  wire         TEST_SCAN,          // 1 = every register holds
    input  wire         puf_start,          // from the controller, once after reset
    // PUF row evaluation (07 -> B08 PUF_EVAL)
    output wire         puf_req_valid,
    output wire [4:0]   puf_req_row,
    input  wire         puf_req_ready,
    input  wire         puf_rsp_valid,
    input  wire [15:0]  puf_rsp_data,       // bit i = cell i of the row
    output wire         puf_rsp_ready,
    // helper data from serial (public): M_0, W_0, M_1, W_1, ... (64 words)
    input  wire         helper_valid,
    input  wire [15:0]  helper_data,
    output wire         helper_ready,
    // KDF through the ASCON core
    output wire         kdf_start,
    output wire         kdf_ct_valid,       // the zero ciphertext block
    input  wire         asc_ready,
    input  wire         asc_done,
    input  wire [127:0] asc_pt,
    // key
    output reg  [127:0] key,                // S while decoding, then K; only to the ASCON core
    output reg          key_valid,
    output reg          ecc_fail,
    output wire         puf_busy
);
// helper address order and puf_rsp_error are checked one level up, in puf_ascon_top.v
endmodule`,
  about: [
    { zh: '重複讀 E 次取多數決，丟掉不穩的 bit；剩下的錯誤用 helper data 修正，再壓成金鑰。', en: 'Read E times, take a majority vote and drop unstable bits. Fix the remaining errors with helper data, then compress into the key.' },
    { zh: 'helper data 可以公開，存在外部 Flash，開機時用 serial 的新命令 LOAD_H（06）送進來：64 個 16-bit 字（32 列 × 遮罩 M_r、offset W_r），依序直接交給 PUF，不經 02（11/11）。', en: 'Helper data can be public. It sits in external Flash and comes in at power-up with the new serial command LOAD_H (06): 64 sixteen-bit words (32 rows × mask M_r and offset W_r), in order, straight to the PUF without going through 02 (11/11).' },
    { zh: '11/11：PUF 不直接操作 Weight SRAM。所有記憶體存取都由 07 下命令、08 執行：PUF 向 07 要求，07 發 PUF_EVAL 給 08，08 照 weight-sram 頁的順序操作 cell 再讀出。key 做好後 07 看 `key_valid`，不再接受 PUF 的請求；08 另外建議加 PF_LOCK（收過一般命令後 PUF_EVAL 一律報錯），兩層保險。', en: '11/11: the PUF does not drive the weight SRAM itself. Every memory access is issued by 07 and run by 08: the PUF asks 07, 07 sends PUF_EVAL to 08, and 08 runs the cell sequence from the weight-SRAM page and reads the row. Once the key is made, 07 sees `key_valid` and stops taking PUF requests; 08 is also asked to add PF_LOCK (PUF_EVAL errors after any normal command), so there are two locks.' },
    { zh: '金鑰只連到 ASCON，讀不出來；金鑰暫存器也不能接上掃描鏈。', en: 'The key goes only to ASCON and cannot be read out. Keep the key register off the scan chain.' },
    { zh: '參考論文把錯誤修正（BCH）放在片外；全部放片內的話，面積要另外估。', en: 'The reference paper does error correction (BCH) off-chip. Doing it all on-chip needs its own area estimate.' },
    { zh: '**位元夠不夠（11/15 stage G 更新）**：512 個 cell 按註冊結果遮掉約 6.4% 後約剩 479 位（最多可遮 25%）；128-bit 金鑰加 3 倍重複碼要 384 位，夠用。重複碼每 3 位取多數，所以單一金鑰位元錯的機率 p_bit = 3p²(1−p) + p³，整把金鑰失敗 P_fail = 1 − (1 − p_bit)^128。要 P_fail ≤ 10⁻³，遮罩後每位錯誤率 p 要 ≲ 0.1%（p = 0.1% 時 P_fail ≈ 4×10⁻⁴）。不遮罩只靠重複碼不夠（p ≈ 1% 時 P_fail ≈ 4%），所以遮罩是必需的。**PEX 後（12/06）**：用最終版 cell 重跑註冊，遮掉約 7% 後錯誤率 1.7×10⁻⁴，P_fail ≈ 1.1×10⁻⁵（`reports/puf/results_stage_PEX.md`）。', en: '**Enough bits? (updated 11/15, stage G)**: masking about 6.4% of 512 cells by enrollment leaves about 479 bits (up to 25% may be masked); a 128-bit key with a 3× repetition code needs 384, so it fits. The code votes over 3 bits, so one key bit fails with p_bit = 3p²(1−p) + p³ and the whole key with P_fail = 1 − (1 − p_bit)^128. For P_fail ≤ 10⁻³ the per-bit error after masking must be p ≲ 0.1% (p = 0.1% gives P_fail ≈ 4×10⁻⁴). The repetition code alone is not enough (p ≈ 1% gives P_fail ≈ 4%), so masking is required. **After PEX (12/06)**: enrollment rerun with the final cell masks about 7% and leaves an error rate of 1.7×10⁻⁴, so P_fail ≈ 1.1×10⁻⁵ (`reports/puf/results_stage_PEX.md`).' }
  ],
  widgets: ['puf-est'],
  signals: [
    { name: 'helper_valid / helper_addr / helper_data', w: '1 / 6 / 16', from: 'serial', to: 'puf', zh: 'LOAD_H（06）的 helper data：第 0…63 個字，必須依序；位址 2r = M_r、2r+1 = W_r，字內 bit k = 第 k 行。順序由 `puf_ascon_top` 檢查（`host_h_addr`），`puf_ctrl` 本身只收 valid／data，經 `req_ready`／`req_error` 回覆 serial。key 做好後或註冊模式下不接受（11/11、11/18）。', en: 'Helper data from LOAD_H (06): word 0…63, in order; address 2r = M_r, 2r+1 = W_r, bit k of a word = column k. `puf_ascon_top` checks the order (`host_h_addr`); `puf_ctrl` itself takes only valid/data, and serial is answered through `req_ready`/`req_error`. Refused once the key is made or in enrollment mode (11/11, 11/18).' },
    { name: 'enroll_mode / puf_raw_req / puf_raw_row / puf_raw_valid / puf_raw_data', w: '1 / 1 / 5 / 1 / 16', from: 'controller', to: 'puf', zh: '註冊模式（11/18）：controller 在復位時取樣 TEST_SCAN 得到 `enroll_mode`，到下次復位都不變；這時不做金鑰，RD_PUF 一次評估一列，16 bit 經 `puf_raw_valid`／`puf_raw_data` 回 controller。', en: 'Enrollment (11/18): the controller samples TEST_SCAN during reset into `enroll_mode`, fixed until the next reset; no key is made, and each RD_PUF evaluates one row once, returning 16 bits on `puf_raw_valid`/`puf_raw_data`.' },
    { name: 'puf_req_valid / puf_req_row / puf_rsp_ready', w: '1 / 5 / 1', from: 'puf', to: 'cim-interface', zh: '要求評估第 r 列；收下 07 的回覆（回覆的訊號列在 07 頁）。07 只在開機（key_valid = 0）時接受（11/11）。', en: 'Asks to evaluate row r and takes 07’s reply (the reply signals are listed on the 07 page). 07 accepts it only at power-up, while key_valid = 0 (11/11).' },
    { name: 'ecc_fail', w: '1', from: 'puf', to: 'controller', zh: '錯誤修不好，金鑰不能用；07 回報 PUF_EVAL 錯誤（`puf_rsp_error`）時也會拉高，並停止發請求。', en: 'Errors could not be fixed; the key is unusable. Also raised when 07 reports a PUF_EVAL error (`puf_rsp_error`), and no more requests are sent.' },
    { name: 'key', w: '128', from: 'puf', to: 'ascon', zh: '金鑰。只有這一條線。', en: 'The key. This is its only wire.' },
    { name: 'key_valid', w: '1', from: 'puf', to: 'controller', zh: '金鑰做好了。', en: 'The key is ready.' },
    { name: 'key_valid (07)', w: '1', from: 'puf', to: 'cim-interface', zh: '同一條 `key_valid` 也接到 07：0 = 開機，07 給 PUF 用；1 = 只收 03 的命令、拒絕 PUF 的請求（11/11）。', en: 'The same `key_valid` also goes to 07: 0 = power-up, 07 serves the PUF; 1 = only 03’s commands, PUF requests are refused (11/11).' }
  ],
  params: {
    tmvE: { value: 7, zh: 'PUF 評估次數 E', en: 'PUF evaluations E' }
  }
});
