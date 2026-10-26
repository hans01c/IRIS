// 10/25 更新：Irene 推的架構、和 10/19 頁面的差異、安全功能 go/no-go ｜ 10/25 update: Irene's architecture,
// differences from the 10/19 page, and the security go/no-go.
// 這個檔案只放內容；頁面在「10/25 更新」區顯示。go/no-go 有結果後改這裡和 content/config.js 的 security.status。
// Content only; shown in the “10/25 update” section. When the go/no-go is decided, edit here and security.status in content/config.js.
CIM.set('u1025', {
  commits: [
    { hash: '85a5565', time: '10/25 17:56', title: 'Add architectural diagrams',
      what: { zh: 'Block 01–09 的 hardware v1 和圖', en: 'Hardware v1 + drawings for Blocks 01–09' } },
    { hash: 'f4a08a8', time: '10/25 18:46', title: 'Add ccu and domem architecture',
      what: { zh: '10 DAMEM、11 CCU、12 DOMEM', en: '10 DAMEM, 11 CCU, 12 DOMEM' } },
    { hash: '0328052', time: '10/25 20:14', title: 'Reorganize block diagrams',
      what: { zh: '圖搬到 `NN-name/`；.md 被刪（本頁文字取自 f4a08a8）', en: 'Drawings move to `NN-name/`; .md deleted (text here from f4a08a8)' } }
  ],
  summary: [
    { zh: '基準：`without_security.docx`＋GPCIM 論文，**沒有 PUF／ASCON**。', en: 'Baseline: `without_security.docx` + GPCIM paper, **no PUF/ASCON**.' },
    { zh: 'U8 × S8 → S32；一個 job = 2 輸入 × 4 輸出 = 8 個結果。', en: 'U8 × S8 → S32; one job = 2 inputs × 4 outputs = 8 results.' },
    { zh: 'CCU：16 個 AND 乘積 → popcount → ≪(p+q) → ACC32。', en: 'CCU: 16 AND products → popcount → ≪(p+q) → ACC32.' },
    { zh: '15 個區塊，01–12 有圖；13、14 還沒 review。全部都還是提案。', en: '15 blocks, 01–12 drawn; 13 and 14 not reviewed. All still proposals.' }
  ],
  gonogo: {
    title: { zh: '安全功能：本週二選一', en: 'Security: pick one this week' },
    what: { zh: 'Alex 畫一個簡化版 PUF 權重 SRAM，測跨電壓能不能穩定產生 128-bit 金鑰。', en: 'Alex draws a simplified PUF weight SRAM and tests whether it makes a stable 128-bit key across voltage.' },
    measure: [
      { zh: 'FBC 切斷再接回後，0／1 平不平均。', en: 'After opening and closing the FBC switch: are 0s and 1s balanced?' },
      { zh: '跨電壓的翻轉率，多數決後剩幾個穩定 bit。', en: 'Bit-flip rate across voltage; stable bits left after voting.' },
      { zh: '一般模式的讀寫裕度沒有變差（兩種結果都要）。', en: 'Normal-mode read/write margins not degraded (needed either way).' }
    ],
    criteria: { zh: '門檻還沒定，Alex 測完和大家一起決定。', en: 'Thresholds are open; decided with the team after the test.' },
    without: {
      title: { zh: '無安全', en: 'Without security' },
      tag: { zh: 'Irene 10/25 基準', en: 'Irene’s 10/25 baseline' },
      points: [
        { zh: '權重明文載入', en: 'Plaintext weight loading' },
        { zh: 'FBC 一直接著，就是一般 SRAM', en: 'FBC always closed: an ordinary SRAM' },
        { zh: '15 個區塊，照 Irene 的圖', en: '15 blocks, per Irene’s drawings' }
      ]
    },
    with: {
      title: { zh: '有安全', en: 'With security' },
      tag: { zh: '若 go：提案', en: 'If go: proposal' },
      points: [
        { zh: '開機：權重 SRAM 當 PUF，做出金鑰', en: 'Power-up: weight SRAM acts as a PUF and makes the key' },
        { zh: 'LOAD_W 送密文，ASCON 解密＋檢查 tag', en: 'LOAD_W sends ciphertext; ASCON decrypts and checks the tag' },
        { zh: '多 2 塊 RTL，改 01、02、03、09、15', en: '2 more RTL blocks; changes in 01, 02, 03, 09, 15' }
      ]
    }
  },
  decisions: [
    { zh: 'GPCIM 啟發的數位 SRAM-CIM datapath。', en: 'GPCIM-inspired digital SRAM-CIM datapath.' },
    { zh: 'Weight SRAM 32×16，8T FBC 一般模式。', en: 'Weight SRAM 32×16, 8T FBC in normal mode.' },
    { zh: 'DAMEM 16×16、DOMEM 16×16、一個 CCU。', en: 'DAMEM 16×16, DOMEM 16×16, one CCU.' },
    { zh: 'U8 × S8 → S32；16 項；8 個結果；32 項延後。', en: 'U8 × S8 → S32; 16 terms; 8 results; 32 terms deferred.' },
    { zh: '記憶體錯誤 → 停住，要 RST_N＋重新載入。', en: 'Memory fault → stop until RST_N + reload.' },
    { zh: '先用 clock 計數的 phase；沒有 delay-chain trim。', en: 'Clock-counted phases first; no delay-chain trims.' },
    { zh: 'DAMEM 的 NAND 就是乘法器；CCU 用合成 Verilog。', en: 'DAMEM’s NAND is the multiplier; the CCU is synthesized Verilog.' },
    { zh: 'Serial：8-bit byte，一筆交易一個命令。', en: 'Serial: 8-bit bytes, one command per transaction.' },
    { zh: '不加新的頂層區塊。', en: 'No new top-level blocks.' }
  ],
  diff: [
    { item: { zh: '設計基準', en: 'Baseline' }, old: { zh: '安全 CIM（PUF＋ASCON）', en: 'Secure CIM (PUF + ASCON)' }, now: { zh: '`without_security.docx`＋GPCIM 論文', en: '`without_security.docx` + GPCIM paper' } },
    { item: { zh: '安全功能', en: 'Security' }, old: { zh: 'PUF 金鑰、ASCON、ZEROIZE', en: 'PUF key, ASCON, ZEROIZE' }, now: { zh: '沒有；**本週 go/no-go**', en: 'None; **go/no-go this week**' }, blocks: ['weight-sram'] },
    { item: { zh: '主機介面', en: 'Host interface' }, old: { zh: 'SPI＋SCLK、7 個命令', en: 'SPI + SCLK, 7 commands' }, now: { zh: '單 CLK serial，96 拍、5 個 opcode', en: 'Single-CLK serial, 96 clocks, 5 opcodes' }, blocks: ['serial'] },
    { item: { zh: '暫存器', en: 'Registers' }, old: 'CTRL, STATUS, CFG, QUANT, TILE, NONCE, TAG, TRIM, PERF×6', now: 'CONTROL, STATUS, FORMAT, CYCLE/MAC/STALL, SHAPE, BIAS0–3, SHIFT0–3', blocks: ['config-status'] },
    { item: { zh: '精度', en: 'Precision' }, old: { zh: 'INT8 × INT8，可選有號', en: 'INT8 × INT8, selectable sign' }, now: { zh: '固定 U8 × S8 → S32', en: 'Fixed U8 × S8 → S32' } },
    { item: { zh: '一次運算', en: 'One job' }, old: 'X[2][16] · W[16][4]', now: { zh: '相同，slot s = 4g + j', en: 'Same, slot s = 4g + j' } },
    { item: { zh: '控制', en: 'Control' }, old: { zh: '13 狀態序列器', en: '13-state sequencer' }, now: { zh: '25 狀態 controller＋AGU', en: '25-state controller + AGU' }, blocks: ['controller', 'agu'] },
    { item: { zh: '迴圈順序', en: 'Loop order' }, old: 'j → g → b', now: 'slot → q → p', blocks: ['controller'] },
    { item: { zh: '輸入路徑', en: 'Input path' }, old: { zh: 'SPI 直接寫 DAMEM', en: 'SPI writes DAMEM' }, now: { zh: 'input buffer → formatter → CI', en: 'input buffer → formatter → CI' }, blocks: ['input-buffer', 'formatter'] },
    { item: { zh: '記憶體交易', en: 'Memory transactions' }, old: { zh: '序列器直接送致能', en: 'Sequencer drives enables' }, now: { zh: 'CIM Interface，一次一筆', en: 'CIM Interface, one at a time' }, blocks: ['cim-interface'] },
    { item: { zh: 'WL／脈衝', en: 'WL / pulses' }, old: { zh: '延遲鏈＋trim', en: 'Delay chains + trims' }, now: { zh: 'clock 計數的 phase FSM', en: 'Clock-counted phase FSM' }, blocks: ['wl-driver'] },
    { item: 'Weight SRAM', old: { zh: '開機當 PUF', en: 'PUF at power-up' }, now: { zh: '只用一般模式', en: 'Normal mode only' }, blocks: ['weight-sram'] },
    { item: 'DAMEM', old: { zh: 'group MUX → 128 bit', en: 'group MUX → 128 bits' }, now: { zh: '每 row 16:1 → 16 bit', en: '16:1 per row → 16 bits' }, blocks: ['damem'] },
    { item: 'CCU', old: { zh: '加法樹、2A ± S、+C', en: 'Adder tree, 2A ± S, +C' }, now: { zh: 'popcount → ≪(p+q) → ACC32', en: 'popcount → ≪(p+q) → ACC32' }, blocks: ['ccu'] },
    { item: { zh: '結果緩衝', en: 'Result buffer' }, old: { zh: '2 × 32-bit FIFO', en: '2 × 32-bit FIFO' }, now: { zh: '拿掉', en: 'Removed' }, blocks: ['ccu', 'cim-interface'] },
    { item: 'DOMEM', old: { zh: '1R/1W 同時讀寫', en: '1R/1W simultaneous' }, now: { zh: '8T A 寫／B 讀（cell 未定）', en: '8T A write / B read (cell open)' }, blocks: ['domem'] },
    { item: { zh: '後處理／輸出', en: 'Post / output' }, old: { zh: 'ReLU＋requant、FIFO', en: 'ReLU + requant, FIFO' }, now: { zh: 'bias＋ReLU＋shift；ping-pong（未 review）', en: 'bias + ReLU + shift; ping-pong (not reviewed)' }, blocks: ['postproc', 'output-buffer'] },
    { item: { zh: '計數器', en: 'Counters' }, old: { zh: '6 個（改善項目）', en: 'Six (improvement)' }, now: 'CYCLE, MAC, STALL', blocks: ['config-status'] },
    { item: { zh: '腳位', en: 'Pins' }, old: { zh: '有 SCLK', en: 'Has SCLK' }, now: { zh: '沒有 SCLK；DONE_IRQ、TEST_SCAN', en: 'No SCLK; DONE_IRQ, TEST_SCAN' }, blocks: ['padframe'] },
    { item: { zh: '時序模型', en: 'Timing model' }, old: { zh: '每個操作 1 拍起跳', en: 'Operations from 1 cycle' }, now: { zh: 'REQ＋ISSUE＋phase＋兩拍回應', en: 'REQ + ISSUE + phases + 2 response clocks' } },
    { item: { zh: '錯誤', en: 'Errors' }, old: 'auth_error → ZEROIZE', now: { zh: '→ FAULT，只能 reset', en: '→ FAULT, reset only' }, blocks: ['controller'] }
  ],
  mapping: [
    { old: 'spi.js', oldOwner: 'Jiawei', now: ['serial', 'config-status'] },
    { old: 'sequencer.js, fsm.js', oldOwner: 'Jiawei', now: ['controller', 'agu', 'postproc', 'output-buffer'] },
    { old: '—', oldOwner: '—', now: ['input-buffer', 'formatter', 'cim-interface'] },
    { old: 'wl-driver.js + pulse-gen.js', oldOwner: 'Irene + Hans', now: ['wl-driver'] },
    { old: 'weight-sram.js', oldOwner: 'Alex', now: ['weight-sram'] },
    { old: 'damem.js + group-mux.js', oldOwner: 'Irene (+ Ana)', now: ['damem'] },
    { old: 'ccu.js', oldOwner: 'Ana', now: ['ccu'] },
    { old: 'result-buffer.js', oldOwner: 'Hans', now: [], note: { zh: '拿掉', en: 'Removed' } },
    { old: 'domem.js', oldOwner: 'Hans', now: ['domem'] },
    { old: 'padframe.js', oldOwner: 'Hans', now: ['padframe'] },
    { old: 'puf.js, ascon.js', oldOwner: 'Alex, Jiawei', now: [], note: { zh: '安全選項', en: 'Security option' } }
  ],
  mappingNote: { zh: 'Jiawei 接了 6 個 RTL 區塊，05／06／07 沒人：請組內重新分配。', en: 'Jiawei inherits six RTL blocks and 05/06/07 have nobody: please rebalance.' },
  open: [
    { zh: '**安全功能 go/no-go**（Alex）', en: '**Security go/no-go** (Alex)' },
    { zh: 'DOMEM cell 還沒選', en: 'DOMEM cell not chosen' },
    { zh: '下一個 review：13 → 14 → 15 → 16', en: 'Next reviews: 13 → 14 → 15 → 16' },
    { zh: '三種 cell 的電晶體接法和時序要驗證', en: 'Verify transistor wiring and timing of the three cells' },
    { zh: '客製邊界的訊號合約、有負載的時序', en: 'Custom-boundary signal contract, loaded timing' },
    { zh: '後處理公式、數值範圍、負責人', en: 'Post-processing formula, numeric limits, owners' },
    { zh: '最後合成一份 Word 文件（還沒有）', en: 'One consolidated Word document (not yet)' }
  ],
  schedule: [
    { date: '11/01', what: { zh: 'go/no-go', en: 'go/no-go' }, key: true },
    { date: '11/06', what: { zh: '書面 outline', en: 'Written outline' } },
    { date: '11/13', what: { zh: 'cell＋模擬', en: 'Cells + sim' } },
    { date: '11/20', what: { zh: '報告／schematic', en: 'Talk / schematic' } },
    { date: '11/27', what: { zh: 'cell layout', en: 'Cell layout' } },
    { date: '≈12/04', what: { zh: '完整 layout', en: 'Full layout' } },
    { date: '≈12/22', what: { zh: '期末＋DRC／LVS', en: 'Final + DRC/LVS' } }
  ],
  scheduleSrc: { zh: '來源：Irene 的 final-project.md；以課程公告為準。', en: 'From Irene’s final-project.md; course announcements win.' },
  notes: [
    { zh: '最後一個 commit 刪了所有 .md，`docs/README.md` 的連結現在是壞的。', en: 'The last commit deleted every .md, so links in `docs/README.md` are broken.' },
    { zh: '圖複製在 `arch/`；`node tools/sync-arch.js` 更新。', en: 'Drawings are copied into `arch/`; refresh with `node tools/sync-arch.js`.' },
    { zh: 'Irene 的 render 腳本要 npm 的 `sharp`。', en: 'Irene’s render scripts need npm `sharp`.' }
  ]
});
