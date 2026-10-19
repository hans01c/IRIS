// DAMEM ｜ DAMEM — Irene
CIM.block({
  id: 'damem',
  owner: ['irene'],
  kind: 'layout',
  stage: 'plan',
  updated: '2026-10-19',
  name:   { zh: 'DAMEM 16 × 16', en: 'DAMEM 16 × 16' },
  short:  { zh: 'DAMEM', en: 'DAMEM' },
  oneLine: {
    zh: '16 × 16 的 9T 陣列。存兩組輸入，每個 cell 輸出「存的 bit」NAND「權重 bit」。',
    en: 'A 16 × 16 9T array. It stores two input sets, and each cell outputs (stored bit) NAND (weight bit).'
  },
  tasks: [
    { zh: '畫 9T cell（6T 存值 + 3T NAND），過 DRC／LVS。', en: 'Draw the 9T cell (6T store + 3T NAND) and pass DRC/LVS.', done: false },
    { zh: '決定 3T 是靜態還是動態（要不要預充）。這決定 DOUT 什麼時候有效。', en: 'Decide whether the 3T path is static or dynamic (needs precharge). This sets when DOUT is valid.', done: false },
    { zh: '畫周邊：寫入用的 4→16 列解碼器、16 個寫入驅動（`da_be` 可以只寫半個 row）。', en: 'Draw the periphery: a 4→16 write decoder and 16 write drivers (`da_be` writes half a row).', done: false },
    { zh: '規劃 DOUT 走線：256 條從陣列下方出去，每個 column 要走 16 條。留夠 track，或走上層金屬。', en: 'Plan DOUT routing: 256 wires leave from the bottom, 16 per column. Leave enough tracks or use upper metal.', done: false },
    { zh: '和 group MUX 一起決定 column 怎麼排（左右兩半，或兩組交錯）。', en: 'Decide the column order with the group MUX (two halves, or the two sets interleaved).', done: false },
    { zh: '拼成 macro，後模擬量 NAND 延遲 t_cim 和寫入時間；把 t_cim 填進 params。', en: 'Assemble the macro, measure NAND delay t_cim and write time, and put t_cim into params.', done: false }
  ],
  deliver: [
    { zh: 'GDS、LEF、SPICE、.lib。', en: 'GDS, LEF, SPICE, .lib.' },
    { zh: 't_cim，以及 DOUT 從什麼時候到什麼時候有效。', en: 't_cim, and when DOUT becomes and stops being valid.' }
  ],
  questions: [
    { zh: '3T 用 GPCIM 原文的哪一種電路？', en: 'Which 3T circuit from the GPCIM paper?' }
  ],
  floorplan: {
    w: 440, h: 260,
    boxes: [
      { x: 60, y: 0, w: 320, h: 24, k: 'periph', t: { zh: '16 個寫入驅動 · da_be', en: '16 write drivers · da_be' } },
      { x: 0, y: 30, w: 54, h: 180, k: 'io', t: 'wl_w', s: '× 16' },
      { x: 60, y: 30, w: 320, h: 180, k: 'array', grid: [16, 16], t: { zh: '9T 陣列 16 × 16', en: '9T array 16 × 16' }, s: { zh: '左半 group 1 · 右半 group 0', en: 'left: set 1 · right: set 0' } },
      { x: 386, y: 30, w: 54, h: 180, k: 'periph', t: { zh: '列解碼', en: 'Row dec' }, s: '4 → 16' },
      { x: 60, y: 216, w: 320, h: 44, k: 'periph', t: { zh: 'DOUT 出口：每個 column 16 條', en: 'DOUT exit: 16 wires per column' }, s: '256 → MUX' }
    ],
    pins: [
      { side: 'top', at: 0.3, t: 'da_wdata[15:0]', dir: 'in' },
      { side: 'top', at: 0.72, t: 'da_be[1:0]', dir: 'in' },
      { side: 'left', at: 0.46, t: 'wl_w[15:0]', dir: 'in' },
      { side: 'right', at: 0.3, t: 'da_addr[3:0]', dir: 'in' },
      { side: 'right', at: 0.5, t: 'da_wr_en', dir: 'in' },
      { side: 'right', at: 0.7, t: 'da_pre / da_eval', dir: 'in' },
      { side: 'bottom', at: 0.45, t: 'dout[255:0]', dir: 'out' }
    ]
  },
  about: [
    { zh: 'row i：右半（col 7..0）是 x[0][i]，左半（col 15..8）是 x[1][i]。', en: 'Row i: the right half (col 7..0) is x[0][i], the left half (col 15..8) is x[1][i].' },
    { zh: '同一 row 的 16 個 cell 共用一條權重線，所以兩組輸入一起算出 NAND。', en: 'All 16 cells in a row share one weight line, so both input sets compute NAND together.' },
    { zh: '256 條 DOUT 同時輸出，group MUX 再選一半給 CCU。', en: 'All 256 DOUT lines come out at once; the group MUX passes half of them to the CCU.' },
    { zh: '如果 3T 是動態電路，DOUT 只在評估時有效；權重重用時第二組要再評估一次，或加 DOUT 暫存器。', en: 'If the 3T path is dynamic, DOUT is valid only while evaluating. With weight reuse, the second set re-evaluates or uses a DOUT register.' }
  ],
  widgets: ['cell-9t', 'bitmap-damem'],
  signals: [
    { name: 'da_wr_en', w: '1', from: 'sequencer', to: 'damem', zh: '寫入輸入。', en: 'Write inputs.' },
    { name: 'da_addr', w: '4', from: 'sequencer', to: 'damem', zh: 'row 位址 i。', en: 'Row address i.' },
    { name: 'da_be', w: '2', from: 'sequencer', to: 'damem', zh: '寫哪一半：bit 0 是 group 0，bit 1 是 group 1。', en: 'Which half to write: bit 0 is group 0, bit 1 is group 1.' },
    { name: 'da_wdata', w: '16', from: 'spi', to: 'damem', zh: '{x[1][i], x[0][i]}。', en: '{x[1][i], x[0][i]}.' },
    { name: 'da_en', w: '1', from: 'sequencer', to: 'damem', zh: '這拍做 NAND。', en: 'Do NAND this cycle.' },
    { name: 'da_pre / da_eval', w: '1 / 1', from: 'pulse-gen', to: 'damem', zh: '預充與評估（動態電路才需要）。', en: 'Precharge and evaluate (dynamic circuit only).' },
    { name: 'dout', w: '256', from: 'damem', to: 'group-mux', zh: '每個 cell 一條 NAND 輸出。', en: 'One NAND output per cell.' }
  ],
  params: {
    tcim: { value: 1, zh: '評估拍數 t_cim', en: 'evaluate cycles t_cim' }
  }
});
