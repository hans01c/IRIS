// Group MUX ｜ Group MUX — Irene + Ana
CIM.block({
  id: 'group-mux',
  owner: ['irene', 'ana'],
  kind: 'both',
  stage: 'plan',
  updated: '2026-10-19',
  name:   { zh: 'Group MUX', en: 'Group MUX' },
  short:  { zh: 'group MUX', en: 'group MUX' },
  oneLine: {
    zh: '128 個 2 選 1 MUX：從兩組 DOUT 裡選一組給 CCU。',
    en: '128 two-to-one muxes that pick one input set’s DOUT for the CCU.'
  },
  tasks: [
    { zh: '和 DAMEM 一起決定 column 排法。兩組分左右兩半時，MUX 要跨半個陣列拉線；兩組同一個 bit 放在相鄰 column（交錯），MUX 就能放在正下方。', en: 'Decide the column order with DAMEM. With the sets in two halves, MUX wires cross half the array; with the same bit of both sets in neighboring columns (interleaved), the MUX sits right below.', done: false },
    { zh: '做 128 個 MUX2（標準 cell 或 transmission gate），寬度對齊 DAMEM 的 column。', en: 'Build 128 MUX2s (standard cells or transmission gates), matching the DAMEM column pitch.', done: false },
    { zh: '如果要做 DOUT 暫存器（改善項目），放在 MUX 前面。', en: 'If the DOUT register (improvement) is used, put it before the MUX.', done: false },
    { zh: '下面的行為模型先給 CCU 的測試平台用。', en: 'The behavioral model below goes into the CCU testbench first.', done: false }
  ],
  deliver: [
    { zh: '`group_mux.v`（行為模型）、GDS、LEF。', en: '`group_mux.v` (behavioral model), GDS, LEF.' }
  ],
  questions: [
    { zh: 'MUX 放在 DAMEM 旁邊，還是 CCU 旁邊？', en: 'Does the MUX sit next to DAMEM or next to the CCU?' }
  ],
  floorplan: {
    w: 440, h: 90,
    boxes: [
      { x: 0, y: 0, w: 440, h: 90, k: 'array', grid: [1, 8], t: { zh: '128 × MUX2（8 組，每組 16 個）', en: '128 × MUX2 (8 groups of 16)' }, s: { zh: '交錯排列時，每組在一對 column 正下方', en: 'if interleaved, each group sits under one column pair' } }
    ],
    pins: [
      { side: 'top', at: 0.5, t: 'dout[255:0]', dir: 'in' },
      { side: 'left', at: 0.35, t: 'grp_sel', dir: 'in' },
      { side: 'left', at: 0.72, t: 'hold_sel', dir: 'in' },
      { side: 'bottom', at: 0.5, t: 'ccu_in[127:0]', dir: 'out' }
    ]
  },
  code: `// group_mux.v — pick one input set's DOUT for the CCU (behavioral model)
module group_mux (
  input  wire [255:0] dout,     // row i: dout[i*16 +: 16] = {set 1 bits 7..0, set 0 bits 7..0}
  input  wire         grp_sel,  // 0 = set 0, 1 = set 1
  output wire [127:0] ccu_in    // row i: ccu_in[i*8 +: 8]
);
  genvar i;
  generate
    for (i = 0; i < 16; i = i + 1) begin : g_row
      assign ccu_in[i*8 +: 8] = grp_sel ? dout[i*16 + 8 +: 8] : dout[i*16 +: 8];
    end
  endgenerate
endmodule`,
  about: [
    { zh: '只有一個 CCU，所以一定要有這一層。', en: 'With only one CCU, this layer is required.' },
    { zh: '另一個做法是兩棵加法樹、不用 MUX：面積大一點，MAC 拍數約減半。', en: 'Alternative: two adder trees and no MUX. More area, about half the MAC cycles.' }
  ],
  signals: [
    { name: 'grp_sel', w: '1', from: 'sequencer', to: 'group-mux', zh: '選 group 0 或 1。', en: 'Pick group 0 or 1.' },
    { name: 'ccu_in', w: '128', from: 'group-mux', to: 'ccu', zh: '16 個 8-bit word。', en: '16 eight-bit words.' },
    { name: 'dout_hold', w: '1', from: 'sequencer', to: 'dout-reg', zh: '把第二組的 DOUT 存起來。', en: 'Store the second set’s DOUT.', imp: true },
    { name: 'hold_sel', w: '1', from: 'sequencer', to: 'group-mux', zh: '這拍改選 DOUT 暫存器。', en: 'Pick the DOUT register this cycle.', imp: true }
  ],
  params: {}
});
