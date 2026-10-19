// 改善與實驗 ｜ Improvements and experiments
// preset 會把時序模擬器切到對應設定 ｜ preset switches the timing simulator to matching settings
CIM.set('improve', {
  question: {
    zh: '在小容量、要安全載入的 CIM 裡，能不能只多加一點暫存器、改一下排程，就少掉存取和等待？',
    en: 'In a small CIM chip with secure weight loading, can a few extra registers and a new schedule cut memory accesses and waiting?'
  },
  items: [
    { title: { zh: '同一個權重 bit 給兩組用', en: 'Share each weight bit with both sets' },
      what: { zh: '迴圈從 j → g → b 改成 j → b → g。每個權重 row 只讀一次，連續給兩組輸入用。', en: 'Change the loop from j → g → b to j → b → g. Each weight row is read once and used by both input sets.' },
      cost: { zh: '只改序列器，但需要改善 2。', en: 'Sequencer change only, but it needs improvement 2.' },
      gain: { zh: '權重讀取 64 → 32 次。SRAM 比邏輯慢時，拍數也明顯變少。', en: 'Weight reads drop from 64 to 32. When the SRAM is slower than logic, cycles drop a lot too.' },
      preset: { mode: 'reuse', G: 2, twr: 2, hold: false },
      btn: { zh: '看 t_wr = 2', en: 'Try t_wr = 2' } },
    { title: { zh: 'CCU 放兩個累加器', en: 'Two accumulators in the CCU' },
      what: { zh: 'acc0、acc1 共用同一棵加法樹，`acc_sel` 決定這拍更新哪一個。', en: 'acc0 and acc1 share one adder tree. `acc_sel` picks which one updates this cycle.' },
      cost: { zh: '約 32 個 flip-flop 加一個 MUX。', en: 'About 32 flip-flops and one MUX.' },
      gain: { zh: '讓改善 1 可以做，部分和不必寫出去再讀回來。', en: 'Makes improvement 1 possible without writing partial sums out and back.' },
      preset: { mode: 'reuse', G: 2, twr: 1 },
      btn: { zh: '看兩個累加器交錯', en: 'See the accumulators alternate' } },
    { title: { zh: '小型結果緩衝', en: 'A small result buffer' },
      what: { zh: '結果先放進 2 × 32-bit 緩衝，CCU 馬上開始下一筆，緩衝再慢慢寫進 DOMEM。', en: 'Results go into a 2 × 32-bit buffer. The CCU starts the next one at once while the buffer writes to DOMEM.' },
      cost: { zh: '約 64 個 flip-flop。', en: 'About 64 flip-flops.' },
      gain: { zh: '每個結果少等 1 + 2·t_dw 拍左右。', en: 'Each result waits about 1 + 2·t_dw fewer cycles.' },
      preset: { mode: 'buf', G: 2, tdw: 2 },
      btn: { zh: '看 t_dw = 2', en: 'Try t_dw = 2' } },
    { title: { zh: '分開量核心和整體時間', en: 'Measure core and whole-chip time separately' },
      what: { zh: '六個計數器分別記 PUF、解密、輸入、MAC、寫回、輸出各花幾拍。', en: 'Six counters record the cycles spent on PUF, decryption, inputs, MAC, write-back and output.' },
      cost: { zh: '約 192 個 flip-flop。', en: 'About 192 flip-flops.' },
      gain: { zh: '不會把 I/O 的改善誤算成核心的改善。', en: 'I/O gains won’t be mistaken for core gains, or the other way round.' },
      preset: null,
      btn: { zh: '看整顆晶片的時間', en: 'See whole-chip time' } }
  ],
  experiments: [
    { title: { zh: '原版對重用版', en: 'Original vs reuse' },
      measure: { zh: '結果要和軟體一樣；比拍數、最高時脈、面積、能量。', en: 'Results must match software. Compare cycles, top clock, area and energy.' },
      note: { zh: '拍數少不一定比較快，還要乘上時脈週期。', en: 'Fewer cycles is not always faster; multiply by the clock period.' },
      buttons: [ { label: { zh: '原版', en: 'Original' }, preset: { mode: 'base' } }, { label: { zh: '重用＋緩衝', en: 'Reuse + buffer' }, preset: { mode: 'buf' } } ] },
    { title: { zh: '一筆對兩筆輸入', en: 'One input vs two' },
      measure: { zh: '比吞吐量和單筆延遲。', en: 'Compare throughput and per-input latency.' },
      note: { zh: '湊兩筆時，第一筆要等第二筆，這段等待要算進去。', en: 'When batching, the first input waits for the second. Count that wait.' },
      buttons: [ { label: { zh: '1 組', en: '1 set' }, preset: { G: 1 }, jump: '#batchTbl' }, { label: { zh: '2 組', en: '2 sets' }, preset: { G: 2 }, jump: '#batchTbl' } ] },
    { title: { zh: '第一次載入對權重重用', en: 'First load vs reused weights' },
      measure: { zh: '分開報第一次推論（含 PUF、解密）和權重已在晶片裡的推論。', en: 'Report the first inference (with PUF and decryption) apart from inferences with weights already on chip.' },
      note: { zh: '權重放不下、每次都要重載，是另一種情況。', en: 'Weights that don’t fit and must reload every time are a separate case.' },
      buttons: [ { label: { zh: '看攤提圖', en: 'See the chart' }, preset: null, jump: '#amortSvg' } ] }
  ]
});
