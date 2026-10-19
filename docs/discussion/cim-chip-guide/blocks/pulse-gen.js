// 脈衝產生器 ｜ Pulse generator — Hans
CIM.block({
  id: 'pulse-gen',
  owner: ['hans'],
  kind: 'layout',
  stage: 'plan',
  updated: '2026-10-19',
  name:   { zh: '脈衝產生器', en: 'Pulse generator' },
  short:  { zh: '脈衝產生器', en: 'pulse gen' },
  oneLine: {
    zh: '產生 SRAM 和 DAMEM 需要的時序脈衝：預充 PRE、感測 SAE、寫入 WE。',
    en: 'Makes the timing pulses the SRAMs and DAMEM need: precharge PRE, sense SAE, write WE.'
  },
  tasks: [
    { zh: '列出每塊記憶體需要哪些脈衝、要多寬（權重 SRAM、DAMEM、DOMEM）。', en: 'List the pulses each memory needs and their widths (weight SRAM, DAMEM, DOMEM).', done: false },
    { zh: '用延遲鏈產生脈衝，每個加 3-bit 微調，由設定暫存器控制。', en: 'Make each pulse with a delay chain plus a 3-bit trim set from a register.', done: false },
    { zh: '最慢角落：SAE 要等 bitline 拉開夠大才觸發。最快角落：脈衝不能太短。', en: 'Slow corner: SAE fires only after enough bitline swing. Fast corner: pulses must not get too short.', done: false },
    { zh: '放在各 macro 旁邊，脈衝線越短越好。', en: 'Place it next to each macro so pulse wires stay short.', done: false }
  ],
  deliver: [
    { zh: 'GDS、LEF、SPICE。', en: 'GDS, LEF, SPICE.' },
    { zh: '各角落、各微調值的脈衝寬度表。', en: 'Pulse widths at each corner and trim setting.' }
  ],
  questions: [
    { zh: '要不要用 replica bitline 追蹤延遲？', en: 'Use a replica bitline to track delay?' }
  ],
  floorplan: {
    w: 320, h: 190,
    boxes: [
      { x: 0, y: 0, w: 320, h: 50, k: 'array', t: 'PRE', s: { zh: '延遲鏈 + 3-bit 微調', en: 'delay chain + 3-bit trim' } },
      { x: 0, y: 70, w: 320, h: 50, k: 'array', t: 'SAE', s: { zh: '延遲鏈 + 3-bit 微調', en: 'delay chain + 3-bit trim' } },
      { x: 0, y: 140, w: 320, h: 50, k: 'array', t: 'WE', s: { zh: '延遲鏈 + 3-bit 微調', en: 'delay chain + 3-bit trim' } }
    ],
    pins: [
      { side: 'left', at: 0.2, t: 'CLK', dir: 'in' },
      { side: 'left', at: 0.6, t: 'pg_trim[8:0]', dir: 'in' },
      { side: 'right', at: 0.13, t: 'PRE', dir: 'out' },
      { side: 'right', at: 0.5, t: 'SAE', dir: 'out' },
      { side: 'right', at: 0.87, t: 'WE', dir: 'out' }
    ]
  },
  about: [
    { zh: '脈衝寬度決定讀、寫、評估各要幾拍。', en: 'Pulse widths set how many cycles reads, writes and evaluates take.' },
    { zh: '最慢的角落決定最高時脈；留微調，流片後還能調。', en: 'The slowest corner sets the top clock; trims let you tune after tape-out.' }
  ],
  signals: [
    { name: 'PRE / SAE / WE', w: '1 each', from: 'pulse-gen', to: 'srams', zh: '預充、感測放大器致能、寫入脈衝。', en: 'Precharge, sense-amp enable and write pulses.' },
    { name: 'pg_trim', w: '9', from: 'csr', to: 'pulse-gen', zh: '三個脈衝各 3-bit 微調。', en: 'A 3-bit trim for each of the three pulses.' }
  ],
  params: {}
});
