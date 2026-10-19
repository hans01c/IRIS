// Padframe 與電源 ｜ Padframe and power — Hans
CIM.block({
  id: 'padframe',
  owner: ['hans'],
  kind: 'layout',
  stage: 'plan',
  updated: '2026-10-19',
  name:   { zh: 'Padframe 與電源', en: 'Padframe and power' },
  short:  { zh: '腳位', en: 'pins' },
  oneLine: {
    zh: '對外的腳位、ESD 和電源，約 20 個 pad。下圖是排法草案。',
    en: 'Pins, ESD and power for the outside world: about 20 pads. The sketch is a draft arrangement.'
  },
  tasks: [
    { zh: '從 PDK 的 I/O library 選 pad：數位輸入、輸出、電源、地，都要有 ESD。', en: 'Pick pads from the PDK I/O library: digital in, out, power, ground, all with ESD.', done: false },
    { zh: '排 pad 順序：電源 pad 靠近用電的區塊；SPI 腳位放在數位那一側。下圖是草案。', en: 'Order the pads: power pads near the blocks that use them, SPI pins on the digital side. The sketch is a draft.', done: false },
    { zh: '估核心面積。如果 pad 圍起來比核心大，晶片大小由 pad 決定。', en: 'Estimate the core area. If the pad ring is bigger than the core, pads set the chip size.', done: false },
    { zh: '拼 pad ring 和 seal ring，整顆晶片跑 DRC／LVS。', en: 'Assemble the pad ring and seal ring, then run DRC/LVS on the whole chip.', done: false },
    { zh: '決定 TEST 腳位怎麼鎖，避免讀出 PUF 原始值。', en: 'Decide how TEST is locked so it cannot read raw PUF values.', done: false }
  ],
  deliver: [
    { zh: '整顆晶片的 GDS、DRC／LVS 報告。', en: 'Full-chip GDS and DRC/LVS reports.' },
    { zh: '腳位表（給量測板用）。', en: 'A pin list for the test board.' }
  ],
  questions: [
    { zh: 'pad 數和 pad 間距？', en: 'Pad count and pitch?' },
    { zh: '兩組核心電源是否同電壓（不同就要 level shifter）？', en: 'Do both core supplies share one voltage (otherwise level shifters are needed)?' }
  ],
  floorplan: {
    w: 520, h: 400,
    boxes: [
      { x: 64, y: 0, w: 64, h: 40, k: 'io', t: 'VDD_CIM' }, { x: 146, y: 0, w: 64, h: 40, k: 'io', t: 'VSS_CIM' },
      { x: 228, y: 0, w: 64, h: 40, k: 'io', t: 'CLK' }, { x: 310, y: 0, w: 64, h: 40, k: 'io', t: 'RST_N' }, { x: 392, y: 0, w: 64, h: 40, k: 'io', t: 'TEST' },
      { x: 450, y: 66, w: 70, h: 36, k: 'io', t: 'SCLK' }, { x: 450, y: 124, w: 70, h: 36, k: 'io', t: 'CS_N' }, { x: 450, y: 182, w: 70, h: 36, k: 'io', t: 'MOSI' },
      { x: 450, y: 240, w: 70, h: 36, k: 'io', t: 'MISO' }, { x: 450, y: 298, w: 70, h: 36, k: 'io', t: 'DONE' },
      { x: 64, y: 360, w: 64, h: 40, k: 'io', t: 'VDDIO' }, { x: 146, y: 360, w: 64, h: 40, k: 'io', t: 'VSSIO' },
      { x: 228, y: 360, w: 64, h: 40, k: 'io', t: 'VDD_DIG' }, { x: 310, y: 360, w: 64, h: 40, k: 'io', t: 'VSS_DIG' }, { x: 392, y: 360, w: 64, h: 40, k: 'io', t: 'NC' },
      { x: 0, y: 66, w: 70, h: 36, k: 'io', t: 'VDD_CIM' }, { x: 0, y: 124, w: 70, h: 36, k: 'io', t: 'VSS_CIM' }, { x: 0, y: 182, w: 70, h: 36, k: 'io', t: 'VDDIO' },
      { x: 0, y: 240, w: 70, h: 36, k: 'io', t: 'VSSIO' }, { x: 0, y: 298, w: 70, h: 36, k: 'io', t: 'NC' },
      { x: 86, y: 56, w: 200, h: 288, k: 'core', t: { zh: 'CIM 核心', en: 'CIM core' }, s: 'SRAM · DAMEM · CCU · DOMEM' },
      { x: 292, y: 56, w: 142, h: 288, k: 'logic', t: { zh: '數位', en: 'Digital' }, s: 'PUF · ASCON · SPI' }
    ],
    pins: []
  },
  about: [
    { zh: '訊號腳位 8 個：SCLK、CS_N、MOSI、MISO、CLK、RST_N、DONE、TEST。', en: '8 signal pins: SCLK, CS_N, MOSI, MISO, CLK, RST_N, DONE, TEST.' },
    { zh: '電源分 CIM、數位、I/O 三組。兩組核心電源同電壓時，不需要 level shifter。', en: 'Three supplies: CIM, digital and I/O. If both core supplies share a voltage, no level shifters are needed.' }
  ],
  signals: [
    { name: 'CLK', w: '1', from: 'pad', to: 'all', zh: '核心時脈。', en: 'Core clock.' },
    { name: 'RST_N', w: '1', from: 'pad', to: 'all', zh: '低態重置，會清掉金鑰。', en: 'Active-low reset. It clears the key.' },
    { name: 'TEST', w: '1', from: 'pad', to: 'sequencer', zh: '測試模式。', en: 'Test mode.' }
  ],
  params: {}
});
