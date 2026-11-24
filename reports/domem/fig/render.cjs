// render.cjs - explanation diagrams for B12 DOMEM (reports/domem/README.md).
// Cell sizes and periphery from reports/tb_mem_ams/mem_dump.txt (memDump, 2026-11-17);
// phases from rtl/periph_ctrl.v; row mapping from docs/cim-chip-guide/blocks/domem.js.
// Design drafts for explanation, not verified circuits. The floorplan is a proposal (no layout yet).
//
//   node render.cjs      (needs sharp; set CIM_NODE_MODULES to a node_modules folder that has it)
// Writes domem_context, domem_cell, domem_macro and domem_timing (.svg and .png) next to this file.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const sharp = require(process.env.CIM_NODE_MODULES ? path.join(process.env.CIM_NODE_MODULES, 'sharp') : 'sharp');

const C = { data: '#008000', address: '#004dff', control: '#d00000', status: '#111111' };
const PA = '#1f5fa8', PB = '#b8560b';                 // port A (write) blue, port B (read) orange
const PA_BG = '#e3eefb', PB_BG = '#fdebd9';
const FILL = { hans: '#ffc06e', ana: '#c9def5', jiawei: '#f5d5e5', rtl: '#e9e9e9' };
const EDGE = { hans: '#a25200', ana: '#1f5fa8', jiawei: '#a03a6b', rtl: '#555555' };
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const FONT = 'Arial,Helvetica,sans-serif';

class Fig {
  constructor(w, h, title) {
    this.a = [`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><title>${esc(title)}</title><defs>`];
    for (const [k, c] of Object.entries(Object.assign({ pa: PA, pb: PB }, C)))
      this.a.push(`<marker id="m_${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10Z" fill="${c}"/></marker>`);
    this.a.push(`</defs><rect width="${w}" height="${h}" fill="white"/>`);
  }
  text(x, y, lines, o = {}) {
    const size = o.size || 15, lh = o.lh || Math.round(size * 1.32), ls = Array.isArray(lines) ? lines : [lines];
    const halo = o.halo ? ' stroke="white" stroke-width="4" stroke-linejoin="round" paint-order="stroke"' : '';
    this.a.push(`<text xml:space="preserve" x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="${o.bold ? 700 : 400}"${o.italic ? ' font-style="italic"' : ''} text-anchor="${o.anchor || 'start'}" fill="${o.fill || '#111'}"${halo}>` +
      ls.map((s, i) => `<tspan x="${x}" dy="${i ? lh : 0}">${esc(s === '' ? ' ' : s)}</tspan>`).join('') + '</text>');
  }
  rect(x, y, w, h, o = {}) {
    this.a.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.rx || 0}" fill="${o.fill || 'none'}" stroke="${o.stroke || '#111'}" stroke-width="${o.sw === undefined ? 2 : o.sw}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}/>`);
  }
  box(x, y, w, h, title, lines = [], o = {}) {
    const who = o.who || 'hans', ts = o.ts || 15, ls = o.ls || 13.5;
    this.rect(x, y, w, h, { fill: o.fill || FILL[who], stroke: o.stroke || EDGE[who] });
    this.text(x + 8, y + ts + 5, title, { size: ts, bold: true });
    if (lines.length) this.text(x + 8, y + ts + 6 + Math.round(ls * 1.32), lines, { size: ls, lh: Math.round(ls * 1.32) });
    if (o.reg) this.a.push(`<path d="M${x + w - 26} ${y + h}l8 -11l8 11" fill="white" stroke="#111" stroke-width="1.5"/>`);
  }
  wire(pts, k = 'data', o = {}) {
    const col = { pa: PA, pb: PB }[k] || C[k];
    this.a.push(`<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="${col}" stroke-width="${o.sw || 2.2}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}${o.noarrow ? '' : ` marker-end="url(#m_${k})"`}/>`);
    if (o.label) this.text(o.at[0], o.at[1], o.label, { size: o.size || 12.5, fill: col, halo: true, anchor: o.anchor || 'start', lh: 15, bold: o.bold });
  }
  dot(x, y, k = 'status', r = 3.6) { this.a.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${C[k] || k}"/>`); }
  line(x1, y1, x2, y2, o = {}) {
    this.a.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${o.stroke || '#111'}" stroke-width="${o.sw || 1.6}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''} stroke-linecap="round"/>`);
  }
  poly(pts, o = {}) {
    this.a.push(`<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="${o.fill || 'none'}" stroke="${o.stroke || '#111'}" stroke-width="${o.sw || 1.6}" stroke-linejoin="round"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}/>`);
  }
  circle(x, y, r, o = {}) { this.a.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${o.fill || 'white'}" stroke="${o.stroke || '#111'}" stroke-width="${o.sw || 1.6}"/>`); }
  node(x, y) { this.dot(x, y, '#111', 3); }
  // horizontal MOS: terminals (x-30, y) and (x+30, y); gate lead up to (x, y-30), or down with dn
  mosH(x, y, o = {}) {
    const s = o.dn ? -1 : 1;
    this.line(x - 16, y - s * 6, x + 16, y - s * 6, { sw: 2.4 });
    this.poly([[x - 30, y], [x - 11, y], [x - 11, y - s * 6]]); this.poly([[x + 30, y], [x + 11, y], [x + 11, y - s * 6]]);
    this.line(x - 14, y - s * 12, x + 14, y - s * 12);
    this.line(x, y - s * 12, x, y - s * 30);
    if (o.g) this.text(x, o.dn ? y + 44 : y - 35, o.g, { size: 12.5, anchor: 'middle', bold: true, fill: o.gc || '#111' });
    if (o.label) this.text(x, o.dn ? y - 12 : y + 20, o.label, { size: 11.5, anchor: 'middle', fill: '#444' });
  }
  // inverter, input at (x, y); output at (x+40, y), or (x-40, y) with left
  inv(x, y, o = {}) {
    const s = o.left ? -1 : 1;
    this.poly([[x, y - 13], [x + s * 27, y], [x, y + 13], [x, y - 13]]);
    this.circle(x + s * 31, y, 4); this.line(x + s * 35, y, x + s * 40, y);
  }
  async save(name) {
    this.a.push('</svg>');
    const svg = this.a.join('\n');
    fs.writeFileSync(path.join(__dirname, name + '.svg'), svg);
    await sharp(Buffer.from(svg)).png().toFile(path.join(__dirname, name + '.png'));
    console.log('wrote', name + '.svg / .png');
  }
}

// =====================================================================================
// 1. domem_context: where DOMEM sits, and which row holds which half of which result
// =====================================================================================
async function figContext() {
  const f = new Fig(1800, 1010, 'DOMEM in the chip');
  f.text(900, 36, '12 DOMEM: where the data comes from and goes to, and the row mapping', { size: 26, bold: true, anchor: 'middle' });
  f.text(900, 62, 'DOMEM stores the eight 32-bit dot-product results (raw sums) between the CCU and post-processing. It does no arithmetic.', { size: 15, anchor: 'middle' });

  // write path
  f.box(30, 130, 210, 100, '11 CCU', ['ACC[31:0] = raw_sum[s]', 'held through both writes'], { who: 'ana' });
  f.box(320, 130, 240, 100, '07 CIM interface', ['picks the low or high', '16 bits of ACC', '→ m_wdata[15:0]'], { who: 'ana' });
  f.wire([[240, 180], [320, 180]], 'data', { label: 'ACC[31:0]', at: [248, 172] });
  f.box(320, 330, 240, 150, '08 periph_ctrl (RTL)', ['row = 1 << addr[3:0]', 'phase FSM, 1 clock each', 'drives every DOMEM', 'wordline and enable'], { who: 'rtl' });
  f.wire([[440, 230], [440, 330]], 'address', { label: ['DM WRITE or DM READ', 'addr = {slot, half}'], at: [448, 268] });

  // DOMEM
  f.rect(720, 110, 330, 390, { fill: FILL.hans, stroke: EDGE.hans });
  f.text(735, 140, '12 DOMEM 16 × 16', { size: 19, bold: true });
  f.text(735, 166, ['256 dual-port 8T cells', 'no FSM, no clock, no address register;', 'reset does not erase it'], { size: 13.5, lh: 18 });
  f.rect(735, 230, 300, 85, { fill: PA_BG, stroke: PA });
  f.text(745, 254, ['Port A = write only', 'WL_A, BL_A / BLB_A', '16 write drivers'], { size: 13.5, lh: 19, fill: PA });
  f.rect(735, 330, 300, 150, { fill: PB_BG, stroke: PB });
  f.text(745, 354, ['Port B = read only', 'WL_B, BL_B / BLB_B', '16 precharges + 16 sense amps', '', 'never on together with port A'], { size: 13.5, lh: 19, fill: PB });
  f.wire([[560, 180], [650, 180], [650, 262], [735, 262]], 'data', { label: 'm_wdata[15:0]', at: [572, 172] });
  f.wire([[560, 380], [735, 380]], 'control', { label: ['dm_wwl[15:0] (port A)', 'dm_rwl[15:0] (port B)'], at: [570, 356] });
  f.wire([[560, 445], [735, 445]], 'control', { label: ['dm_wdrv_en, dm_pre,', 'dm_sae'], at: [570, 465] });

  // read path
  f.box(1150, 330, 240, 110, '08 RET_HOLD[15:0]', ['loaded on the clock edge', 'that ends CAPTURE', '(sense amp still on)'], { who: 'rtl', reg: true });
  f.wire([[1035, 405], [1150, 405]], 'data', { label: 'dm_sensed[15:0]', at: [1045, 397] });
  f.box(1150, 130, 240, 110, '07 CIM interface', ['row 2s → LO16', 'row 2s+1 → DATA_REG[15:0]', 'raw32 = {high, low}'], { who: 'ana' });
  f.wire([[1270, 330], [1270, 240]], 'data', { label: 'm_rdata', at: [1278, 290] });
  f.box(1500, 130, 260, 110, '13 post-processing', ['receives the eight', 'raw32 results'], { who: 'jiawei' });
  f.wire([[1390, 185], [1500, 185]], 'data', { label: 'raw32', at: [1405, 177] });
  f.text(1150, 480, ['A write takes 9 clocks and a read 11', '(counted from 07, every phase 1 clock).', 'One job: 16 writes, then 16 reads.'], { size: 13.5, lh: 18, fill: '#333' });

  // row mapping
  const y0 = 600, x0 = 210, cw = 26, rh = 22;
  f.line(30, 540, 1770, 540, { stroke: '#ccc', sw: 1 });
  f.text(30, 572, 'Row mapping: each 32-bit result (slot s) takes two rows', { size: 19, bold: true });
  const SLOT = ['#fde2e2', '#fff0c9', '#e4f5d4', '#d9f0f2', '#dfe6fb', '#efdffb', '#ffd9b8', '#e8e8e8'];
  for (let b = 0; b < 16; b++) f.text(x0 + b * cw + cw / 2, y0 - 6, String(15 - b), { size: 10.5, anchor: 'middle', fill: '#555' });
  f.text(x0 - 8, y0 - 6, 'bit', { size: 10.5, anchor: 'end', fill: '#555' });
  const bits = { 12: 0xFFFA, 13: 0xFFFF };
  for (let r = 0; r < 16; r++) {
    const s = r >> 1, y = y0 + r * rh, hi = r & 1;
    f.text(60, y + 15, 'row ' + r, { size: 13 });
    f.rect(115, y + 1, 85, rh - 2, { fill: SLOT[s], stroke: '#999', sw: 1 });
    f.text(157, y + 15, `s${s} ${hi ? 'high' : 'low'}`, { size: 12, anchor: 'middle' });
    for (let b = 0; b < 16; b++) {
      f.rect(x0 + b * cw, y, cw, rh, { fill: r in bits ? '#fff3d6' : SLOT[s], stroke: '#888', sw: 0.8 });
      if (r in bits) f.text(x0 + b * cw + cw / 2, y + 15, String((bits[r] >> (15 - b)) & 1), { size: 12, anchor: 'middle', bold: true });
    }
  }
  f.rect(x0 - 3, y0 + 12 * rh - 3, 16 * cw + 6, 2 * rh + 6, { stroke: EDGE.hans, sw: 2.5 });
  f.text(x0 + 16 * cw + 12, y0 + 12 * rh + 15, '0xFFFA = low half of −6', { size: 13, bold: true, fill: EDGE.hans });
  f.text(x0 + 16 * cw + 12, y0 + 13 * rh + 15, '0xFFFF = high half of −6', { size: 13, bold: true, fill: EDGE.hans });
  f.text(860, 610, [
    'slot  s = 4g + j        (g = input group 0–1, j = output channel 0–3)',
    'row 2s       = raw_sum[s][15:0]     (low half)',
    'row 2s + 1  = raw_sum[s][31:16]    (high half)',
    'address      = {slot[2:0], half}  = the row number itself',
    '',
    'Example: g = 1, j = 2  →  slot 6  →  rows 12 and 13',
    '    raw_sum = −6 = 0xFFFF_FFFA',
    '    row 12 = 0xFFFA,  row 13 = 0xFFFF',
    '    read back as {row 13, row 12}; never sign-extend row 12 on its own',
    '',
    'Order in one job: each slot is computed and written back right away',
    '(low row, then high row); only after all 16 writes are the 16 rows read.',
    'Between the two writes of a slot the memory holds new low + old high,',
    'so no read is allowed until all eight slots are committed.',
    'Every job overwrites all 16 rows: no clear or preload is needed.'], { size: 15, lh: 23 });
  await f.save('domem_context');
}

// =====================================================================================
// 2. domem_cell: the dual-port 8T cell, how it is written and read, why these sizes
// =====================================================================================
async function figCell() {
  const f = new Fig(1700, 820, 'domem8t_cell');
  f.text(850, 36, 'domem8t_cell: dual-port 8T (paper Fig. 4(b)), one 6T latch with a second access pair', { size: 25, bold: true, anchor: 'middle' });
  f.text(850, 62, 'Cadence library final_project_lib; all L = 60 nm. Drawn by function (the schematic places BL_A on the right). Design draft, not a verified circuit.', { size: 14.5, anchor: 'middle' });

  // the cell, drawn at 1.5x
  f.a.push('<g transform="translate(20 70) scale(1.5)">');
  const x0 = 0, y0 = 0, Y1 = 80, Ym = 175, Y2 = 270, q = 190, qb = 330;
  f.rect(5, Y1 - 52, 500, 78, { fill: PA_BG, stroke: PA, sw: 1.2, rx: 6 });
  f.rect(5, Y2 - 26, 500, 82, { fill: PB_BG, stroke: PB, sw: 1.2, rx: 6 });
  f.rect(205, Ym - 52, 110, 104, { fill: '#f4f4f4', stroke: '#999', sw: 1, rx: 6 });
  f.text(12, Y1 - 38, 'port A: write', { size: 12, bold: true, fill: PA });
  f.text(12, Y2 + 50, 'port B: read', { size: 12, bold: true, fill: PB });
  const T = (x, y, s, o = {}) => f.text(x, y, s, Object.assign({ size: 13 }, o));
  T(x0 + 14, Y1 + 5, 'BL_A', { bold: true, fill: PA }); f.line(x0 + 55, Y1, x0 + 75, Y1); f.mosH(x0 + 105, Y1, { g: 'WL_A', gc: PA, label: 'MA0 120n' }); f.line(x0 + 135, Y1, q, Y1);
  f.line(qb, Y1, x0 + 375, Y1); f.mosH(x0 + 405, Y1, { g: 'WL_A', gc: PA, label: 'MA1 120n' }); f.line(x0 + 435, Y1, x0 + 455, Y1); T(x0 + 458, Y1 + 5, 'BLB_A', { bold: true, fill: PA });
  T(x0 + 14, Y2 + 5, 'BL_B', { bold: true, fill: PB }); f.line(x0 + 55, Y2, x0 + 75, Y2); f.mosH(x0 + 105, Y2, { dn: true, g: 'WL_B', gc: PB, label: 'MB0 120n' }); f.line(x0 + 135, Y2, q, Y2);
  f.line(qb, Y2, x0 + 375, Y2); f.mosH(x0 + 405, Y2, { dn: true, g: 'WL_B', gc: PB, label: 'MB1 120n' }); f.line(x0 + 435, Y2, x0 + 455, Y2); T(x0 + 458, Y2 + 5, 'BLB_B', { bold: true, fill: PB });
  f.line(q, Y1, q, Y2); f.line(qb, Y1, qb, Y2); f.node(q, Y1); f.node(q, Y2); f.node(qb, Y1); f.node(qb, Y2);
  f.poly([[q, Ym - 25], [x0 + 240, Ym - 25]]); f.inv(x0 + 240, Ym - 25); f.poly([[x0 + 280, Ym - 25], [qb, Ym - 25]]);
  f.poly([[qb, Ym + 25], [x0 + 285, Ym + 25]]); f.inv(x0 + 285, Ym + 25, { left: true }); f.poly([[x0 + 245, Ym + 25], [q, Ym + 25]]);
  f.node(q, Ym - 25); f.node(qb, Ym - 25); f.node(q, Ym + 25); f.node(qb, Ym + 25);
  T(q - 8, Ym + 5, 'Q', { anchor: 'end', bold: true, size: 15 }); T(qb + 8, Ym + 5, 'QB', { bold: true, size: 15 });
  T(260, Ym - 58, '6T latch', { anchor: 'middle', size: 11.5, fill: '#444', bold: true });
  T(260, Ym + 66, ['each inverter:', 'MN 240n / MP 120n'], { anchor: 'middle', size: 11, fill: '#444', lh: 13 });
  // read current for Q = 1 (QB = 0): BLB_B -> MB1 -> QB -> pull-down -> VSS
  f.poly([[455, Y2 + 12], [qb + 6, Y2 + 12], [qb + 6, Ym + 40]], { stroke: PB, sw: 2.2, dash: '6 4' });
  f.a.push(`<path d="M${qb + 6} ${Ym + 33}l-5 9l10 0z" fill="${PB}"/>`);
  T(10, Y2 + 76, 'dashed: read current when Q = 1 (QB = 0): BLB_B → MB1 → QB → MN → VSS', { size: 11.5, fill: PB });
  f.a.push('</g>');

  // transistor table under the cell
  f.text(30, 650, 'Transistors (W; L = 60 nm)', { size: 16, bold: true });
  f.text(30, 676, [
    'MN0, MN1   nch 240n   pull-down (cross-coupled, Q / QB)',
    'MP0, MP1   pch 120n   pull-up',
    'MA0, MA1   nch 120n   port A access: BL_A ↔ Q, BLB_A ↔ QB, gate WL_A',
    'MB0, MB1   nch 120n   port B access: BL_B ↔ Q, BLB_B ↔ QB, gate WL_B',
    '',
    'Same 6T core sizes as the DAMEM cell. 256 cells × 8 = 2,048 transistors.'], { size: 14, lh: 21 });

  // explanations on the right
  const X = 830;
  const sec = (y, title, col, lines) => { f.rect(X, y, 840, 26 + lines.length * 21 + 12, { fill: col === PA ? PA_BG : col === PB ? PB_BG : '#f6f6f6', stroke: col, sw: 1.5, rx: 6 }); f.text(X + 14, y + 24, title, { size: 16, bold: true, fill: col }); f.text(X + 14, y + 48, lines, { size: 14, lh: 21 }); };
  sec(100, 'Write through port A', PA, [
    '1. DM_WE turns on the 16 write drivers: BL_A = DIN, BLB_A = NOT DIN, full swing.',
    '2. One clock later WL_A<r> rises for one clock. On the side that must become 0,',
    '    the access NMOS pulls the 1 node below the other inverter\'s trip point,',
    '    and the latch flips. All 16 bits of the row are written together.',
    '3. The drivers stay on one more clock after WL_A falls, then release (float).']);
  sec(260, 'Read through port B', PB, [
    '1. PREP: PRE_B = 0 pulls BL_B and BLB_B to VDD and equalizes them.',
    '2. GAP: precharge off before the wordline rises (no fight with the cell).',
    '3. ACCESS: WL_B<r> on. The bitline on the 0 side discharges through MB and',
    '    the pull-down; the other bitline stays at VDD.',
    '4. SENSE / CAPTURE: the StrongARM sense amp compares the pair:',
    '    BL_B > BLB_B → dm_sensed = 1. It needs only a small difference (~50 mV).']);
  sec(445, 'Why these sizes (rules of thumb, not yet verified)', '#555', [
    'Read stability: while WL_B is on, the 0 node rises through the access / pull-down',
    '    divider. Cell ratio PD / access = 240n / 120n = 2 keeps that bump below',
    '    the trip point of the other inverter, so the read does not flip the cell.',
    'Writability: the access NMOS must pull the 1 node down against the pull-up PMOS.',
    '    Pull-up ratio PU / access = 120n / 120n = 1; NMOS is about 2–3× stronger per',
    '    width, so the access wins.',
    'Port B is NOT read-isolated (unlike a 1R/1W 8T with a separate read stack): a port-B',
    '    read loads the latch exactly like a 6T read. Read SNM / disturb still to simulate.',
    'Why two ports when we never use them together: separate write and read bitlines,',
    '    so write drivers sit on port A only and precharge / sense amps on port B only.']);
  await f.save('domem_cell');
}

// =====================================================================================
// 3. domem_macro: array + periphery (proposed floorplan)
// =====================================================================================
async function figMacro() {
  const f = new Fig(1700, 1080, 'DOMEM macro');
  f.text(850, 36, 'DOMEM macro: 16 × 16 array and its periphery (schematic as in tb_mem_ams; floorplan is a proposal, no layout yet)', { size: 23, bold: true, anchor: 'middle' });
  f.text(850, 62, 'Blue = port A (write), orange = port B (read). Periphery cells are the shared B08 cells (reports/periph_ctrl). Design draft, not a verified circuit.', { size: 14.5, anchor: 'middle' });

  const ax = 380, ay = 220, cw = 40, rh = 32, N = 16, aw = N * cw, ah = N * rh;   // array 640 x 512
  // array grid
  f.rect(ax, ay, aw, ah, { fill: '#fff7ea', stroke: EDGE.hans, sw: 2 });
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++)
    f.rect(ax + c * cw + 5, ay + r * rh + 5, cw - 10, rh - 10, { fill: FILL.hans, stroke: '#c98a3a', sw: 0.8 });
  // highlighted column c = 0 and row r = 5
  const cc = 0, rr = 5, cx = ax + cc * cw, ry = ay + rr * rh;
  f.rect(cx + 1, ay - 2, cw - 2, ah + 4, { stroke: '#111', sw: 2, dash: '5 3' });
  f.rect(ax - 2, ry + 1, aw + 4, rh - 2, { stroke: '#111', sw: 2, dash: '5 3' });
  // bitlines of column 0: BL_A, BLB_A up to the write drivers; BL_B, BLB_B down to precharge / SA
  [[cx + 8, 'pa'], [cx + 15, 'pa'], [cx + 25, 'pb'], [cx + 32, 'pb']].forEach(([x, k], i) => {
    if (k === 'pa') f.wire([[x, ay + ah], [x, 180]], k, { noarrow: true, sw: 2 });
    else f.wire([[x, ay], [x, 790]], k, { noarrow: true, sw: 2 });
  });
  f.text(cx - 8, ay + 40, ['column c:', 'BL_A, BLB_A', '(to the write', 'driver above)'], { size: 12.5, anchor: 'end', fill: PA, lh: 15 });
  f.text(cx - 8, ay + ah - 70, ['BL_B, BLB_B', '(to precharge', 'and sense amp', 'below)'], { size: 12.5, anchor: 'end', fill: PB, lh: 15 });
  // wordlines of row 5
  f.wire([[1040, ry + 10], [ax, ry + 10]], 'pa', { noarrow: true, sw: 2 });
  f.wire([[1135, ry + 22], [ax, ry + 22]], 'pb', { noarrow: true, sw: 2 });
  f.text(ax - 8, ry + 14, 'row r: WL_A<r>', { size: 12.5, anchor: 'end', fill: PA });
  f.text(ax - 8, ry + 30, 'WL_B<r>', { size: 12.5, anchor: 'end', fill: PB });
  f.text(ax + aw / 2, ay + ah + 22, '256 × domem8t_cell = 2,048 transistors   (row 0 at the top; each row holds one 16-bit half)', { size: 13, anchor: 'middle', fill: '#444' });

  // port A write drivers on top
  f.rect(ax, 130, aw, 50, { fill: PA_BG, stroke: PA });
  f.text(ax + 10, 152, '16 × write_driver (port A)', { size: 15, bold: true, fill: PA });
  f.text(ax + 10, 171, 'DM_WE = 1: BL_A = DIN, BLB_A = NOT DIN; DM_WE = 0: both float', { size: 13 });
  f.wire([[ax + aw / 2, 90], [ax + aw / 2, 130]], 'data', { label: 'DIN<c> = m_wdata<c> (from 07, straight)', at: [ax + aw / 2 + 8, 108] });
  // port B precharge + sense below
  f.rect(ax, 790, aw, 50, { fill: PB_BG, stroke: PB });
  f.text(ax + 10, 812, '16 × bl_precharge (port B)', { size: 15, bold: true, fill: PB });
  f.text(ax + 10, 831, 'PRE_B = 0: BL_B, BLB_B → VDD and equalized (3 PMOS, 1u each)', { size: 13 });
  f.rect(ax, 850, aw, 60, { fill: PB_BG, stroke: PB });
  f.text(ax + 10, 872, '16 × sense_amp (port B)', { size: 15, bold: true, fill: PB });
  f.text(ax + 10, 891, 'StrongARM latch, inputs on gates only; SAE = 1: DOUT = 1 if BL_B > BLB_B', { size: 13 });
  f.wire([[cx + 25, 840], [cx + 25, 850]], 'pb', { noarrow: true, sw: 2 }); f.wire([[cx + 32, 840], [cx + 32, 850]], 'pb', { noarrow: true, sw: 2 });
  f.wire([[ax + aw / 2, 910], [ax + aw / 2, 960]], 'data', { label: 'dm_sensed[15:0] → 08 RET_HOLD', at: [ax + aw / 2 + 8, 945] });

  // wordline drivers on the right
  f.box(1040, 220, 90, ah, 'WL_A', ['16 ×', 'wl_buffer'], { fill: PA_BG, stroke: PA, ts: 14, ls: 12.5 });
  f.box(1135, 220, 90, ah, 'WL_B', ['16 ×', 'wl_buffer'], { fill: PB_BG, stroke: PB, ts: 14, ls: 12.5 });
  f.text(1132, ay + ah + 22, '2 inverters: 1u/0.5u → 4u/2u', { size: 12.5, anchor: 'middle', fill: '#444' });
  f.wire([[1135, ry + 22], [1130, ry + 22]], 'pb', { noarrow: true, sw: 2 });
  // control buffers
  f.box(1040, 130, 185, 50, 'wl_buffer → DM_WE', [], { ts: 13.5, fill: PA_BG, stroke: PA });
  f.wire([[1040, 155], [ax + aw, 155]], 'control', { sw: 1.8 });
  f.box(1040, 790, 185, 50, 'cutb_driver → PRE_B', ['inverting (PRE_B active low)'], { ts: 13.5, ls: 11.5, fill: PB_BG, stroke: PB });
  f.wire([[1040, 815], [ax + aw, 815]], 'control', { sw: 1.8 });
  f.box(1040, 855, 185, 50, 'wl_buffer → DM_SAE', [], { ts: 13.5, fill: PB_BG, stroke: PB });
  f.wire([[1040, 880], [ax + aw, 880]], 'control', { sw: 1.8 });

  // periph_ctrl
  f.box(1440, 130, 230, 780, '08 periph_ctrl (RTL)', ['digital, synthesized', '', 'one 4 → 16 decode', 'of addr[3:0]', '', 'phase FSM', 'PREP, GAP, ACCESS,', 'SENSE, CAPTURE,', 'RELEASE, RECOVER'], { who: 'rtl' });
  f.wire([[1440, 155], [1225, 155]], 'control', { label: 'dm_wdrv_en', at: [1250, 148] });
  f.wire([[1440, 200], [1085, 200], [1085, 220]], 'control', { label: 'dm_wwl[15:0]', at: [1250, 193] });
  f.wire([[1440, 600], [1225, 600]], 'control', { label: 'dm_rwl[15:0]', at: [1250, 593] });
  f.wire([[1440, 815], [1225, 815]], 'control', { label: 'dm_pre', at: [1250, 808] });
  f.wire([[1440, 880], [1225, 880]], 'control', { label: 'dm_sae', at: [1250, 873] });

  // left: what one column / row carries
  f.rect(30, 130, 225, 300, { fill: '#f6f6f6', stroke: '#888', sw: 1.2, rx: 6 });
  f.text(42, 156, 'Wires in the array', { size: 16, bold: true });
  f.text(42, 182, ['per row: WL_A<r>, WL_B<r>', '  → 32 wordlines', 'per column: BL_A, BLB_A,', '  BL_B, BLB_B', '  → 64 bitlines', '', 'Each wordline drives 16 access', 'gates + wire; each bitline sees', '16 cells + its periphery.', 'No port-A sense amps and no', 'port-B write drivers.'], { size: 13.5, lh: 19 });

  // transistor count
  f.text(30, 1000, 'Transistors: array 2,048 + periphery 622 = 2,670.   Periphery: 32 WL buffers × 4 = 128, write drivers 16 × 12 = 192, precharges 16 × 3 = 48,', { size: 14 });
  f.text(30, 1022, 'sense amps 16 × 15 = 240, WE and SAE buffers 4 + 4, PRE driver 6.   The 4 → 16 row decode lives in periph_ctrl (standard cells), not in the macro.', { size: 14 });
  f.text(30, 1048, 'Layout to do: pitch-match the write drivers, precharges and sense amps to the cell width, and the WL buffers to the cell height.', { size: 14, fill: '#a25200' });
  await f.save('domem_macro');
}

// =====================================================================================
// 4. domem_timing: DM WRITE and DM READ clock by clock
// =====================================================================================
async function figTiming() {
  const f = new Fig(1260, 1130, 'DOMEM timing');
  f.text(630, 36, 'DM WRITE and DM READ, clock by clock (every phase 1 clock = 5 ns now)', { size: 24, bold: true, anchor: 'middle' });
  f.text(630, 60, 'Logic rows are periph_ctrl outputs (grey: the net after the B08 buffer). Analog rows are sketches of the transistor-level behaviour, not measured curves.', { size: 13.5, anchor: 'middle' });
  const CW = 90, LBL = 235;

  function panel(px, py, title, sub, phases, rows, sample, note) {
    const n = phases.length, w = LBL + n * CW + 20;
    const hs = rows.map(r => r.h || 40), total = hs.reduce((a, b) => a + b, 0), h = 78 + total + 50;
    f.rect(px, py, w, h, { fill: '#fcfcfc', stroke: '#888', sw: 1.5 });
    f.text(px + 12, py + 26, title, { size: 18, bold: true }); f.text(px + 12, py + 46, sub, { size: 13 });
    const x0 = px + LBL, top = py + 70;
    for (let i = 0; i <= n; i++) f.line(x0 + i * CW, top - 12, x0 + i * CW, top + total, { stroke: '#ddd', sw: 1 });
    phases.forEach((p, i) => f.text(x0 + i * CW + CW / 2, top - 2, p, { size: 11.5, anchor: 'middle', fill: '#333', bold: p !== 'IDLE' && p !== 'RESP' }));
    let y = top + 12;
    rows.forEach((r, j) => {
      const rh = hs[j], hi = y + 4, lo = y + rh - 14, col = r.c || C[r.k] || '#111';
      f.text(px + 10, y + 14, r.name, { size: 13, bold: true, fill: col });
      if (r.sub) f.text(px + 10, y + 29, r.sub, { size: 11.5, fill: '#555', lh: 14 });
      if (r.lv === 'clk') {
        const pts = [];
        for (let i = 0; i < n; i++) { const x = x0 + i * CW; pts.push([x, lo], [x, hi], [x + CW / 2, hi], [x + CW / 2, lo], [x + CW, lo]); }
        f.poly(pts, { stroke: col, sw: 1.8 });
      } else if (r.an) {
        f.line(x0, hi, x0 + n * CW, hi, { stroke: '#eee', sw: 1, dash: '3 3' }); f.text(x0 - 4, hi + 4, 'VDD', { size: 10, anchor: 'end', fill: '#888' });
        for (const t of r.an) {
          f.poly(t.pts.map(([tt, v]) => [x0 + tt * CW, lo - v * (lo - hi)]), { stroke: t.c, sw: 2.2, dash: t.dash });
          if (t.label) f.text(x0 + t.at[0] * CW, lo - t.at[1] * (lo - hi), t.label, { size: 11.5, fill: t.c, bold: true, halo: true });
        }
      } else if (r.valid) {
        const [a, b] = r.valid, xa = x0 + a * CW, xb = x0 + b * CW, ym = (hi + lo) / 2;
        f.poly([[x0, ym], [xa, ym]], { stroke: '#999', sw: 1.6 }); f.poly([[xb, ym], [x0 + n * CW, ym]], { stroke: '#999', sw: 1.6 });
        f.poly([[xa, ym], [xa + 5, hi], [xb - 5, hi], [xb, ym], [xb - 5, lo], [xa + 5, lo], [xa, ym]], { stroke: col, sw: 1.8, fill: '#eaf6ea' });
        f.text((xa + xb) / 2, ym + 4, r.text, { size: 11.5, anchor: 'middle', fill: col });
        if (r.idle) f.text(x0 + 4, ym - 5, r.idle, { size: 10.5, fill: '#777' });
      } else {
        const pts = []; let prev = null;
        r.lv.forEach((v, i) => { const x = x0 + i * CW, y1 = v ? hi : lo; if (prev !== null && prev !== v) pts.push([x, prev ? hi : lo]); pts.push([x, y1], [x + CW, y1]); prev = v; });
        f.poly(pts, { stroke: col, sw: 2.2 });
      }
      y += rh;
    });
    if (sample !== null) { const xs = x0 + sample * CW; f.line(xs, top - 12, xs, top + total, { stroke: C.data, dash: '5 4', sw: 1.6 }); f.text(xs + 4, top + total + 14, 'RET_HOLD loads here', { size: 12, fill: C.data }); }
    f.text(px + 12, py + h - 14, note, { size: 13, fill: '#222' });
    return h;
  }
  const on = (n, list) => Array.from({ length: n }, (_, i) => (list.includes(i) ? 1 : 0));
  const pad = a => a.concat(Array(10 - a.length).fill('IDLE'));
  const WR = pad(['IDLE', 'PREP', 'GAP', 'ACCESS', 'RELEASE', 'RECOVER', 'RESP']);
  const RD = pad(['IDLE', 'PREP', 'GAP', 'ACCESS', 'SENSE', 'CAPTURE', 'RELEASE', 'RECOVER', 'RESP']);

  const h1 = panel(20, 85, 'DM WRITE (row r, port A)', '07 offers the command with m_wdata = one half of ACC; 30 ns from accept to response', WR, [
    { name: 'CLK', k: 'status', lv: 'clk' },
    { name: 'm_req_valid', sub: 'from 07', k: 'address', lv: on(10, [0]) },
    { name: 'dm_wdrv_en', sub: '→ DM_WE', c: PA, lv: on(10, [1, 2, 3, 4]) },
    { name: 'BL_A / BLB_A', sub: 'write-driver outputs', c: PA, valid: [1, 5], text: 'BL_A = DIN, BLB_A = NOT DIN', idle: 'float' },
    { name: 'dm_wwl[r]', sub: '→ WL_A<r>', c: PA, lv: on(10, [3]) },
    { name: 'Q, QB of row r', sub: 'writing 1 over 0', h: 60, an: [
      { c: '#111', pts: [[0, 0], [3.15, 0], [3.5, 1], [10, 1]], label: 'Q', at: [3.6, 0.78] },
      { c: '#777', dash: '5 3', pts: [[0, 1], [3.15, 1], [3.45, 0], [10, 0]], label: 'QB', at: [3.6, 0.15] }] },
    { name: 'm_rsp_valid', k: 'status', lv: on(10, [6]) },
  ], null, 'Data on BL_A / BLB_A one clock before and one after the WL_A pulse; no precharge, no sense amp on port A.');

  const h2 = panel(20, 85 + h1 + 20, 'DM READ (row r, port B)', 'm_rdata = RET_HOLD[15:0] with the response; 40 ns from accept to response', RD, [
    { name: 'CLK', k: 'status', lv: 'clk' },
    { name: 'm_req_valid', sub: 'from 07', k: 'address', lv: on(10, [0]) },
    { name: 'dm_pre', sub: '→ PRE_B = NOT dm_pre', c: PB, lv: on(10, [1]) },
    { name: 'dm_rwl[r]', sub: '→ WL_B<r>', c: PB, lv: on(10, [3, 4, 5]) },
    { name: 'BL_B, BLB_B', sub: ['cell stores Q = 1;', 'float between commands'], h: 80, an: [
      { c: PB, pts: [[0, 0.72], [1.0, 0.72], [1.35, 1], [10, 1]], label: 'BL_B stays high', at: [6.2, 0.82] },
      { c: '#7a3a00', dash: '6 3', pts: [[0, 0.45], [1.0, 0.45], [1.35, 1], [3.0, 1], [3.5, 0.8], [4.0, 0.55], [5.0, 0.2], [6.0, 0.05], [10, 0.05]], label: 'BLB_B discharges', at: [5.2, 0.32] }] },
    { name: 'dm_sae', sub: '→ DM_SAE', c: PB, lv: on(10, [4, 5]) },
    { name: 'dm_sensed', sub: 'sense-amp DOUT', k: 'data', valid: [4, 6], text: 'resolve / valid', idle: '0 (SA reset)' },
    { name: 'RET_HOLD[15:0]', sub: 'in 08', k: 'data', valid: [6, 10], text: 'row r data, sent to 07 as m_rdata' },
    { name: 'm_rsp_valid', k: 'status', lv: on(10, [8]) },
  ], 6, 'GAP keeps precharge and WL_B apart; RET_HOLD loads on the edge that ends CAPTURE, while SAE is still on.');

  f.text(20, 85 + h1 + 20 + h2 + 30, [
    'Every phase length is a 4-bit field of T_DM_WR / T_DM_RD in rtl/periph_ctrl.v (now 24\'h111111 = 1 clock each).',
    'The real counts come from DOMEM measurements after extraction: N = ceil(minimum time / Tclk) per phase (README section 4, step 6).'], { size: 13.5, lh: 20 });
  await f.save('domem_timing');
}

(async () => { await figContext(); await figCell(); await figMacro(); await figTiming(); })();
