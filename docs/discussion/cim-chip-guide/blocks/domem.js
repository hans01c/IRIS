// DOMEM ｜ DOMEM — Hans
CIM.block({
  id: 'domem',
  owner: ['hans'],
  kind: 'layout',
  stage: 'plan',
  updated: '2026-10-19',
  name:   { zh: 'DOMEM 16 × 16', en: 'DOMEM 16 × 16' },
  short:  { zh: 'DOMEM', en: 'DOMEM' },
  oneLine: {
    zh: '16 × 16 的 8T 雙埠 SRAM，存結果。一個 INT32 結果佔兩個 row。',
    en: 'A 16 × 16 8T dual-port SRAM for results. One INT32 result uses two rows.'
  },
  tasks: [
    { zh: '畫 8T 雙埠 cell（一個寫入埠、一個讀出埠），過 DRC／LVS。', en: 'Draw the 8T dual-port cell (one write port, one read port) and pass DRC/LVS.', done: false },
    { zh: '畫周邊：寫入解碼器（左）、讀出解碼器（右）、16 個寫入驅動（上）、16 個 SA（下）。', en: 'Draw the periphery: write decoder (left), read decoder (right), 16 write drivers (top), 16 sense amps (bottom).', done: false },
    { zh: '模擬同一個位址同時讀寫會怎樣，訂好規則（例如讀到舊值）。', en: 'Simulate a read and a write to the same address at once, and set the rule (e.g. read returns the old value).', done: false },
    { zh: '後模擬量寫入時間 t_dw 和讀取時間；把 t_dw 填進 params。', en: 'Measure write time t_dw and read time after layout; put t_dw into params.', done: false },
    { zh: '估改成一次寫 32 bit（16 × 32）要多少面積，和結果緩衝一起比。', en: 'Estimate the area of 32-bit writes (16 × 32) and compare with the result buffer.', done: false }
  ],
  deliver: [
    { zh: 'GDS、LEF、SPICE、.lib。', en: 'GDS, LEF, SPICE, .lib.' },
    { zh: 't_dw 與讀取時間。', en: 't_dw and read time.' }
  ],
  questions: [
    { zh: '要不要改成一次寫 32 bit？', en: 'Switch to 32-bit writes?' }
  ],
  floorplan: {
    w: 440, h: 260,
    boxes: [
      { x: 60, y: 0, w: 320, h: 24, k: 'periph', t: { zh: '16 個寫入驅動', en: '16 write drivers' } },
      { x: 0, y: 30, w: 54, h: 180, k: 'periph', t: { zh: '寫解碼', en: 'W dec' }, s: '4 → 16' },
      { x: 60, y: 30, w: 320, h: 180, k: 'array', grid: [16, 16], t: { zh: '8T 雙埠陣列 16 × 16', en: '8T dual-port 16 × 16' }, s: { zh: '一個 INT32 佔兩個 row', en: 'one INT32 = two rows' } },
      { x: 386, y: 30, w: 54, h: 180, k: 'periph', t: { zh: '讀解碼', en: 'R dec' }, s: '4 → 16' },
      { x: 60, y: 216, w: 320, h: 44, k: 'periph', t: { zh: '16 個 SA（讀出埠）', en: '16 sense amps (read port)' } }
    ],
    pins: [
      { side: 'top', at: 0.5, t: 'dm_wdata[15:0]', dir: 'in' },
      { side: 'left', at: 0.36, t: 'dm_waddr[3:0]', dir: 'in' },
      { side: 'left', at: 0.6, t: 'dm_we', dir: 'in' },
      { side: 'right', at: 0.36, t: 'dm_raddr[3:0]', dir: 'in' },
      { side: 'right', at: 0.6, t: 'dm_re', dir: 'in' },
      { side: 'bottom', at: 0.5, t: 'dm_rdata[15:0]', dir: 'out' }
    ]
  },
  about: [
    { zh: 'row = (g·4 + j)·2 + h；h = 0 是低 16 bit。', en: 'row = (g·4 + j)·2 + h; h = 0 is the low 16 bits.' },
    { zh: '雙埠：寫回和讀出（後處理或部分和）可以同時做。', en: 'Dual port: write-back and reads (post-processing or the partial sum) can happen at the same time.' },
    { zh: 'K 超過 16 時，舊的部分和從這裡讀回來，在 CCU 結尾時加進去。', en: 'When K is over 16, the old partial sum is read back from here and added at the end in the CCU.' }
  ],
  widgets: ['bitmap-domem'],
  signals: [
    { name: 'dm_we', w: '1', from: 'result-buffer', to: 'domem', zh: '寫入致能（沒有緩衝時由序列器送）。', en: 'Write enable (from the sequencer when there is no buffer).' },
    { name: 'dm_waddr', w: '4', from: 'result-buffer', to: 'domem', zh: '= slot·2 + h。', en: '= slot·2 + h.' },
    { name: 'dm_wdata', w: '16', from: 'result-buffer', to: 'domem', zh: '結果的一半。', en: 'Half of a result.' },
    { name: 'dm_re / dm_raddr', w: '1 / 4', from: 'sequencer', to: 'domem', zh: '讀出（後處理或部分和）。', en: 'Read (for post-processing or the partial sum).' },
    { name: 'dm_rdata', w: '16', from: 'domem', to: 'post', zh: '讀出的資料。', en: 'Data read out.' }
  ],
  params: {
    tdw: { value: 1, zh: '每次寫入拍數 t_dw', en: 'cycles per write t_dw' }
  }
});
