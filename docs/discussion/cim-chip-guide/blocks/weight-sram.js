// 權重 SRAM ｜ Weight SRAM — Alex
CIM.block({
  id: 'weight-sram',
  owner: ['alex'],
  kind: 'layout',
  stage: 'plan',
  updated: '2026-10-19',
  name:   { zh: '權重 SRAM（兼 PUF）', en: 'Weight SRAM (also the PUF)' },
  short:  { zh: '權重 SRAM', en: 'weight SRAM' },
  oneLine: {
    zh: '32 × 16 bit 的 8T feedback-cut SRAM。開機時當 PUF，平常存權重。',
    en: 'A 32 × 16-bit 8T feedback-cut SRAM. It is a PUF at power-up and stores weights the rest of the time.'
  },
  tasks: [
    { zh: '畫 8T feedback-cut cell，過 DRC／LVS。', en: 'Draw the 8T feedback-cut cell and pass DRC/LVS.', done: false },
    { zh: '模擬 cell：讀取穩定度（read SNM）和寫入裕度；確認 FBC 開關沒有讓它們變差。', en: 'Simulate the cell: read SNM and write margin. Confirm the FBC switch does not make them worse.', done: false },
    { zh: '畫周邊：5→32 列解碼器、WL 驅動、預充、16 個 SA、16 個寫入驅動。', en: 'Draw the periphery: 5→32 row decoder, WL drivers, precharge, 16 sense amps, 16 write drivers.', done: false },
    { zh: '拼成 32 × 16 macro，後模擬量讀取時間 t_wr 和寫入時間。', en: 'Assemble the 32 × 16 macro. Run post-layout sims for read time t_wr and write time.', done: false },
    { zh: 'PUF 模式跑 Monte Carlo：0／1 是否平均、不同晶片差多少、電壓溫度改變時翻轉多少（BER）。', en: 'Run Monte Carlo in PUF mode: 0/1 balance, chip-to-chip difference, and how many bits flip across voltage and temperature (BER).', done: false },
    { zh: '把 t_wr 填進下面的 params，時序模擬器就會用新的值。', en: 'Put t_wr into params below so the timing simulator uses it.', done: false }
  ],
  deliver: [
    { zh: 'cell 與 macro 的 GDS、LEF、SPICE netlist。', en: 'GDS, LEF and SPICE netlist for the cell and the macro.' },
    { zh: '.lib 時序（讀、寫延遲）。', en: '.lib timing (read and write delay).' },
    { zh: 'PUF 數據：偏差、BER，交給 Alex 的 PUF 控制用。', en: 'PUF data: bias and BER, for the PUF controller.' }
  ],
  questions: [
    { zh: '要不要加大到 64 × 32，讓 PUF 位元夠用？', en: 'Grow to 64 × 32 so the PUF has enough bits?' },
    { zh: '整塊轉 90° 擺放，讓 16 個 SA 輸出直接對齊權重驅動？', en: 'Rotate the macro 90° so the 16 sense-amp outputs line up with the WL driver?' }
  ],
  floorplan: {
    w: 440, h: 270,
    boxes: [
      { x: 80, y: 0, w: 280, h: 22, k: 'periph', t: { zh: 'FBC 開關控制', en: 'FBC switch control' } },
      { x: 0, y: 28, w: 72, h: 180, k: 'periph', t: { zh: '列解碼', en: 'Row dec' }, s: '5 → 32' },
      { x: 80, y: 28, w: 280, h: 180, k: 'array', grid: [32, 16], t: { zh: '8T FBC 陣列', en: '8T FBC array' }, s: '32 × 16' },
      { x: 80, y: 214, w: 280, h: 26, k: 'periph', t: { zh: '預充 · 16 個 SA', en: 'Precharge · 16 SAs' } },
      { x: 80, y: 244, w: 280, h: 26, k: 'periph', t: { zh: '16 個寫入驅動', en: '16 write drivers' } },
      { x: 366, y: 214, w: 74, h: 56, k: 'logic', t: { zh: '讀寫控制', en: 'R/W ctrl' } }
    ],
    pins: [
      { side: 'top', at: 0.3, t: 'puf_fbcut', dir: 'in' },
      { side: 'top', at: 0.62, t: 'puf_eval', dir: 'in' },
      { side: 'left', at: 0.4, t: 'ws_addr[4:0]', dir: 'in' },
      { side: 'left', at: 0.62, t: 'ws_mode', dir: 'in' },
      { side: 'right', at: 0.84, t: 'ws_rdata[15:0]', dir: 'out' },
      { side: 'bottom', at: 0.45, t: 'ws_wdata[15:0]', dir: 'in' },
      { side: 'bottom', at: 0.9, t: 'ws_rd_en / ws_wr_en', dir: 'in' }
    ]
  },
  about: [
    { zh: '權重按 bit 存：row = j·8 + b，放的是輸出 j、第 b 個 bit 的 16 個權重 bit。讀一個 row 剛好給 16 條權重線用。', en: 'Weights are stored by bit: row = j·8 + b holds bit b of the 16 weights for output j. One row read feeds all 16 weight lines.' },
    { zh: 'PUF 模式（`ws_mode` = 1）：把 FBC 開關打開再接回，cell 就像重新上電，由電晶體不匹配決定落到 0 或 1。', en: 'PUF mode (`ws_mode` = 1): open the FBC switch and close it again. Like a fresh power-up, transistor mismatch decides whether each cell lands on 0 or 1.' },
    { zh: '金鑰做好之後才寫權重。之後不能再進 PUF 模式，不然權重會被洗掉。', en: 'Weights are written only after the key is ready. PUF mode is off-limits afterwards, since it would erase the weights.' },
    { zh: '64 B 剛好放下一批 W[16][4]；一個 128-bit ASCON 區塊剛好是 8 個 row。', en: '64 B holds exactly one W[16][4] batch; one 128-bit ASCON block fills exactly 8 rows.' }
  ],
  widgets: ['cell-fbc', 'bitmap-ws'],
  signals: [
    { name: 'ws_mode', w: '1', from: 'puf', to: 'weight-sram', zh: '0 = 存權重，1 = PUF。', en: '0 = weights, 1 = PUF.' },
    { name: 'puf_fbcut', w: '1', from: 'puf', to: 'weight-sram', zh: '切斷 cell 回授。', en: 'Cut the cell feedback.' },
    { name: 'puf_eval', w: '1', from: 'puf', to: 'weight-sram', zh: '接回回授，讓 cell 落定（脈衝）。', en: 'Reconnect the feedback so cells settle (pulse).' },
    { name: 'ws_rd_en / ws_wr_en', w: '1 / 1', from: 'sequencer', to: 'weight-sram', zh: '讀、寫致能。', en: 'Read and write enable.' },
    { name: 'ws_addr', w: '5', from: 'sequencer', to: 'weight-sram', zh: 'row 位址；運算時 = j·8 + b。', en: 'Row address; j·8 + b while computing.' },
    { name: 'ws_wdata', w: '16', from: 'ascon', to: 'weight-sram', zh: '解密後的權重 row。', en: 'A decrypted weight row.' },
    { name: 'ws_rdata', w: '16', from: 'weight-sram', to: 'wl-driver', zh: '讀出的 row（PUF 模式時給 PUF 控制）。', en: 'The row read out (to the PUF controller in PUF mode).' },
    { name: 'zeroize', w: '1', from: 'sequencer', to: 'weight-sram', zh: '檢查失敗時把權重全部寫 0。', en: 'Write all weights to 0 when the check fails.' }
  ],
  params: {
    twr: { value: 1, zh: '讀取拍數 t_wr', en: 'read cycles t_wr' }
  }
});
