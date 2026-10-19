// CCU ｜ CCU — Ana
CIM.block({
  id: 'ccu',
  owner: ['ana'],
  kind: 'both',
  stage: 'plan',
  updated: '2026-10-19',
  name:   { zh: 'CCU（加總與累加）', en: 'CCU (add and accumulate)' },
  short:  { zh: 'CCU', en: 'CCU' },
  oneLine: {
    zh: '把 16 個 NAND 結果加起來，每拍乘 2 再加或減；8 拍得到一個 INT32 結果。',
    en: 'Adds the 16 NAND results, then doubles and adds or subtracts each cycle. Eight cycles make one INT32 result.'
  },
  tasks: [
    { zh: '把下面的行為模型存成 `ccu.v`，寫測試平台；測試向量用「怎麼運作」裡逐拍模擬器的「複製測試向量」。', en: 'Save the model below as `ccu.v` and write a testbench. Get test vectors from “Copy test vector” in the simulator under “How it works”.', done: false },
    { zh: '比較加法樹做法：漣波進位，或 CSA（4:2 壓縮）最後接一個 CPA。看延遲和面積。', en: 'Compare adder-tree styles: ripple carry, or CSA (4:2 compressors) plus one final CPA. Look at delay and area.', done: false },
    { zh: '畫 16T 全加器 cell，過 DRC／LVS，量延遲。', en: 'Draw the 16T full-adder cell, pass DRC/LVS, and measure its delay.', done: false },
    { zh: '排加法樹 layout：4 層，寬度 9 → 13 bit，放在 MUX 正下方。', en: 'Lay out the adder tree: 4 levels, 9 → 13 bits wide, right below the MUX.', done: false },
    { zh: '做累加器：32-bit、左移 1 位、加或減。改善版要 acc0、acc1 兩個。', en: 'Build the accumulator: 32 bits, shift left by one, add or subtract. The improved version needs acc0 and acc1.', done: false },
    { zh: '後模擬量 t_tree，填進 params。', en: 'Measure t_tree after layout and put it into params.', done: false }
  ],
  deliver: [
    { zh: '`ccu.v`、測試平台、測試結果。', en: '`ccu.v`, testbench, test results.' },
    { zh: 'FA cell 與 CCU 的 GDS、LEF；t_tree。', en: 'GDS and LEF for the FA cell and the CCU; t_tree.' }
  ],
  questions: [
    { zh: '管線暫存器放在加法樹後面，還是累加器前面？', en: 'Pipeline register after the adder tree, or before the accumulator?' },
    { zh: '最後加 C 要不要併進最後一拍？', en: 'Merge the final +C into the last cycle?' }
  ],
  floorplan: {
    w: 440, h: 250,
    boxes: [
      { x: 0, y: 0, w: 320, h: 38, k: 'array', t: { zh: '第 1 層：8 個加法器', en: 'Level 1: 8 adders' }, s: '9b → 10b' },
      { x: 40, y: 46, w: 240, h: 38, k: 'array', t: { zh: '第 2 層：4 個', en: 'Level 2: 4' }, s: '10b → 11b' },
      { x: 70, y: 92, w: 180, h: 38, k: 'array', t: { zh: '第 3 層：2 個', en: 'Level 3: 2' }, s: '11b → 12b' },
      { x: 95, y: 138, w: 130, h: 38, k: 'array', t: { zh: '第 4 層：1 個', en: 'Level 4: 1' }, s: '→ S 13b' },
      { x: 330, y: 50, w: 110, h: 110, k: 'logic', t: 'acc0 / acc1', s: '32b · 2A ± S' },
      { x: 0, y: 196, w: 440, h: 44, k: 'logic', t: { zh: '結尾：A + C（+ psum）', en: 'Final: A + C (+ psum)' }, s: '→ result[31:0]' }
    ],
    pins: [
      { side: 'top', at: 0.36, t: 'ccu_in[127:0]', dir: 'in' },
      { side: 'top', at: 0.86, t: 'x_signed', dir: 'in' },
      { side: 'left', at: 0.2, t: 'ccu_en', dir: 'in' },
      { side: 'left', at: 0.36, t: 'ccu_first', dir: 'in' },
      { side: 'left', at: 0.52, t: 'ccu_sub', dir: 'in' },
      { side: 'left', at: 0.68, t: 'acc_sel', dir: 'in' },
      { side: 'left', at: 0.84, t: 'ccu_fin', dir: 'in' },
      { side: 'right', at: 0.8, t: 'fin_const[31:0]', dir: 'in' },
      { side: 'right', at: 0.92, t: 'psum_in[31:0]', dir: 'in' },
      { side: 'bottom', at: 0.5, t: 'result[31:0]', dir: 'out' }
    ]
  },
  code: `// ccu.v — add 16 NAND words, then A = 2A +/- S each cycle (behavioral model)
// The arithmetic matches the page's model; this Verilog has not been run in a simulator yet.
module ccu (
  input  wire         clk,
  input  wire         rst_n,
  input  wire [127:0] ccu_in,     // 16 x 8-bit DOUT words
  input  wire         x_signed,   // 1: sign-extend each word to 9 bits
  input  wire         ccu_en,     // tree input valid this cycle
  input  wire         ccu_first,  // first bit: A = +/-S
  input  wire         ccu_sub,    // 1: A = 2A - S, 0: A = 2A + S
  input  wire         acc_sel,    // acc0 / acc1 (improvement 2)
  input  wire         ccu_fin,    // result = A + C (+ psum)
  input  wire [31:0]  fin_const,  // C, e.g. +16 for signed x signed
  input  wire         psum_en,
  input  wire [31:0]  psum_in,
  output reg  [31:0]  result,
  output reg          ccu_valid
);
  // 1) extend each word to 9 bits and add all 16 -> 13-bit S
  integer i;
  reg signed [12:0] S;
  always @* begin
    S = 13'sd0;
    for (i = 0; i < 16; i = i + 1)
      S = S + (x_signed ? $signed({ccu_in[i*8+7], ccu_in[i*8 +: 8]})
                        : $signed({1'b0,          ccu_in[i*8 +: 8]}));
  end

  // 2) accumulate, MSB first
  reg  signed [31:0] acc0, acc1;
  wire signed [31:0] acc_cur = acc_sel ? acc1 : acc0;
  wire signed [31:0] add     = ccu_sub ? -S : S;
  wire signed [31:0] acc_nxt = ccu_first ? add : (acc_cur <<< 1) + add;

  always @(posedge clk or negedge rst_n) begin
    if (!rst_n) begin
      acc0 <= 32'sd0;  acc1 <= 32'sd0;
      result <= 32'd0; ccu_valid <= 1'b0;
    end else begin
      ccu_valid <= 1'b0;
      if (ccu_en) begin
        if (acc_sel) acc1 <= acc_nxt;
        else         acc0 <= acc_nxt;
      end
      // ccu_fin comes one cycle after the last bit.
      // Merging it into the last cycle would need acc_nxt here instead of acc_cur.
      if (ccu_fin) begin
        result    <= acc_cur + fin_const + (psum_en ? psum_in : 32'd0);
        ccu_valid <= 1'b1;
      end
    end
  end
endmodule`,
  about: [
    { zh: '加法樹寬度 9 → 10 → 11 → 12 → 13 bit；用漣波進位約 146 個全加器（粗估）。', en: 'Tree widths 9 → 10 → 11 → 12 → 13 bits; about 146 full adders with ripple carry (rough).' },
    { zh: 'K = 16 時結果最多 21 bit。做成 32 bit，是為了 K 更長時能分段累加。', en: 'With K = 16 the result needs at most 21 bits. 32 bits leaves room to accumulate longer K in pieces.' },
    { zh: '`x_signed` 決定怎麼延伸成 9 bit：有號補符號位，無號補 0。', en: '`x_signed` picks the 9-bit extension: copy the sign bit if signed, pad 0 if unsigned.' }
  ],
  widgets: ['ccu-math', 'stepper'],
  signals: [
    { name: 'x_signed', w: '1', from: 'csr', to: 'ccu', zh: '1：補符號位；0：補 0。', en: '1: copy the sign bit; 0: pad zero.' },
    { name: 'ccu_en', w: '1', from: 'sequencer', to: 'ccu', zh: '加法樹輸入有效。', en: 'Adder-tree input is valid.' },
    { name: 'ccu_first', w: '1', from: 'sequencer', to: 'ccu', zh: '第一個 bit：A 直接等於 ±S。', en: 'First bit: A is set to ±S.' },
    { name: 'ccu_sub', w: '1', from: 'sequencer', to: 'ccu', zh: '1：A = 2A − S；0：A = 2A + S。', en: '1: A = 2A − S; 0: A = 2A + S.' },
    { name: 'acc_sel', w: '1', from: 'sequencer', to: 'ccu', zh: '選 acc0 或 acc1。', en: 'Pick acc0 or acc1.', imp: true },
    { name: 'ccu_fin', w: '1', from: 'sequencer', to: 'ccu', zh: '結果 = A + C（再加部分和）。', en: 'Result = A + C (plus the partial sum).' },
    { name: 'fin_const', w: '32', from: 'csr', to: 'ccu', zh: '常數 C，依有號／無號算好。', en: 'Constant C, precomputed for the signed modes.' },
    { name: 'psum_en / psum_in', w: '1 / 32', from: 'domem', to: 'ccu', zh: 'K 超過 16 時加上前一段的部分和。', en: 'Adds the previous partial sum when K is over 16.' },
    { name: 'ccu_valid', w: '1', from: 'ccu', to: 'result-buffer', zh: '結果有效，推進結果緩衝。', en: 'The result is valid; push it into the result buffer.' },
    { name: 'result', w: '32', from: 'ccu', to: 'result-buffer', zh: 'INT32 結果。', en: 'The INT32 result.' }
  ],
  params: {
    ttree: { value: 1, zh: '加法樹延遲 t_tree', en: 'adder-tree latency t_tree' }
  }
});
