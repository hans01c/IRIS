// 權重驅動 ｜ Weight-line driver — Irene
CIM.block({
  id: 'wl-driver',
  owner: ['irene'],
  kind: 'layout',
  stage: 'plan',
  updated: '2026-10-19',
  name:   { zh: '權重驅動', en: 'Weight-line driver' },
  short:  { zh: '權重驅動', en: 'WL driver' },
  oneLine: {
    zh: '把讀出的 16 個權重 bit 鎖住，推到 DAMEM 的 16 條權重線上。',
    en: 'Latches the 16 weight bits that were read and drives them onto the 16 DAMEM weight lines.'
  },
  tasks: [
    { zh: '算負載：每條權重線接 16 個 cell 的 NAND 輸入，再加上走線電容。', en: 'Work out the load: each weight line drives 16 NAND inputs plus wire capacitance.', done: false },
    { zh: '設計 latch + buffer，最慢角落下也要在 t_cim 內把線推好。', en: 'Design the latch + buffer so the line settles within t_cim at the slowest corner.', done: false },
    { zh: '每格的高度和 DAMEM 的 row 一樣（pitch match），16 格直接疊起來。', en: 'Make each cell exactly one DAMEM row tall (pitch match) and stack all 16.', done: false },
    { zh: '處理轉向：權重 SRAM 的 16 個輸出是橫的一排，權重線是直的一列。在這裡轉 90° 走線，或請 Alex 把權重 SRAM 轉 90° 擺。', en: 'Handle the turn: the weight SRAM outputs sit in a horizontal row, the weight lines in a vertical column. Turn the wires here, or ask Alex to rotate the weight SRAM.', done: false },
    { zh: '後模擬量延遲，交給 DAMEM 一起算 t_cim。', en: 'Measure post-layout delay and add it to DAMEM’s t_cim.', done: false }
  ],
  deliver: [
    { zh: 'GDS、LEF、SPICE。', en: 'GDS, LEF, SPICE.' },
    { zh: '各角落的延遲數據。', en: 'Delay at each corner.' }
  ],
  questions: [
    { zh: '權重線什麼時候可以換值？要和 DAMEM 的評估視窗對齊。', en: 'When may the weight lines change? Align with the DAMEM evaluate window.' }
  ],
  floorplan: {
    w: 210, h: 260,
    boxes: [
      { x: 20, y: 20, w: 170, h: 220, k: 'array', grid: [16, 1], t: '16 × latch + buffer', s: { zh: '每格高 = DAMEM row 高', en: 'cell height = DAMEM row' } }
    ],
    pins: [
      { side: 'top', at: 0.5, t: 'wdrv_load', dir: 'in' },
      { side: 'left', at: 0.5, t: 'ws_rdata[15:0]', dir: 'in' },
      { side: 'right', at: 0.5, t: 'wl_w[15:0]', dir: 'out' }
    ]
  },
  about: [
    { zh: '權重只是送進 DAMEM 參與運算，沒有寫進 DAMEM。', en: 'Weights only take part in the math; they are not written into DAMEM.' },
    { zh: '權重重用時，同一個權重 bit 要保持兩拍，給兩組輸入用。', en: 'With weight reuse, each weight bit holds for two cycles, one for each input set.' }
  ],
  signals: [
    { name: 'wdrv_load', w: '1', from: 'sequencer', to: 'wl-driver', zh: '鎖住 `ws_rdata`。', en: 'Latch `ws_rdata`.' },
    { name: 'wl_w', w: '16', from: 'wl-driver', to: 'damem', zh: '每個 row 一條權重線。', en: 'One weight line per row.' }
  ],
  params: {}
});
