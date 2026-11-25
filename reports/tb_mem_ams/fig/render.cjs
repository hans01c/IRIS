// render.cjs - diagrams of the B08 memory part in the AMS testbench (tb_mem_ams).
// Every connection, cell and size is taken from ../mem_dump.txt (memDump in CIW, 2026-11-17 21:17)
// and every phase time from rtl/periph_ctrl.v (measured in Questa with the AMS stimulus).
// Design drafts for explanation, not verified circuits.
//
//   node render.cjs      (needs sharp; set CIM_NODE_MODULES to a node_modules folder that has it)
// Writes mem_system, mem_phases and mem_cells (.svg and .png) next to this file.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const sharp = require(process.env.CIM_NODE_MODULES ? path.join(process.env.CIM_NODE_MODULES, 'sharp') : 'sharp');

const C = { data: '#008000', address: '#004dff', control: '#d00000', status: '#111111' };
const FILL = { hans: '#ffc06e', alex: '#e2d2f5', irene: '#cdeec4', ana: '#c9def5', rtl: '#e9e9e9' };
const EDGE = { hans: '#a25200', alex: '#6b3fa0', irene: '#2e7d32', ana: '#1f5fa8', rtl: '#555555' };
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const FONT = 'Arial,Helvetica,sans-serif';

class Fig {
  constructor(w, h, title) {
    this.a = [`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><title>${esc(title)}</title><defs>`];
    for (const [k, c] of Object.entries(C))
      this.a.push(`<marker id="m_${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10Z" fill="${c}"/></marker>`);
    this.a.push(`</defs><rect width="${w}" height="${h}" fill="white"/>`);
  }
  text(x, y, lines, o = {}) {
    const size = o.size || 15, lh = o.lh || Math.round(size * 1.32), ls = Array.isArray(lines) ? lines : [lines];
    const halo = o.halo ? ' stroke="white" stroke-width="4" stroke-linejoin="round" paint-order="stroke"' : '';
    this.a.push(`<text x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="${o.bold ? 700 : 400}"${o.italic ? ' font-style="italic"' : ''} text-anchor="${o.anchor || 'start'}" fill="${o.fill || '#111'}"${halo}>` +
      ls.map((s, i) => `<tspan x="${x}" dy="${i ? lh : 0}">${esc(s === '' ? ' ' : s)}</tspan>`).join('') + '</text>');
  }
  rect(x, y, w, h, o = {}) {
    this.a.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.rx || 0}" fill="${o.fill || 'none'}" stroke="${o.stroke || '#111'}" stroke-width="${o.sw || 2}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}/>`);
  }
  box(x, y, w, h, title, lines = [], o = {}) {
    const who = o.who || 'hans', ts = o.ts || 15, ls = o.ls || 13.5;
    this.rect(x, y, w, h, { fill: FILL[who], stroke: EDGE[who] });
    this.text(x + 8, y + ts + 5, title, { size: ts, bold: true });
    if (lines.length) this.text(x + 8, y + ts + 6 + Math.round(ls * 1.32), lines, { size: ls, lh: Math.round(ls * 1.32) });
    if (o.reg) this.a.push(`<path d="M${x + w - 26} ${y + h}l8 -11l8 11" fill="white" stroke="#111" stroke-width="1.5"/>`);
  }
  wire(pts, k = 'data', o = {}) {
    this.a.push(`<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="${C[k]}" stroke-width="${o.sw || 2.2}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}${o.noarrow ? '' : ` marker-end="url(#m_${k})"`}/>`);
    if (o.label) this.text(o.at[0], o.at[1], o.label, { size: o.size || 12.5, fill: C[k], halo: true, anchor: o.anchor || 'start', lh: 15 });
  }
  dot(x, y, k = 'status', r = 3.6) { this.a.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${C[k] || k}"/>`); }
  nc(x, y) { this.a.push(`<circle cx="${x}" cy="${y}" r="5" fill="white" stroke="#111" stroke-width="1.6"/>`); }
  line(x1, y1, x2, y2, o = {}) {
    this.a.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${o.stroke || '#111'}" stroke-width="${o.sw || 1.6}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''} stroke-linecap="round"/>`);
  }
  poly(pts, o = {}) {
    this.a.push(`<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="${o.fill || 'none'}" stroke="${o.stroke || '#111'}" stroke-width="${o.sw || 1.6}" stroke-linejoin="round"/>`);
  }
  circle(x, y, r, o = {}) { this.a.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${o.fill || 'white'}" stroke="${o.stroke || '#111'}" stroke-width="${o.sw || 1.6}"/>`); }
  node(x, y) { this.dot(x, y, '#111', 3); }

  // ---- circuit symbols (black, 1.6 px) ----
  // vertical MOS: terminals top (x, y-30) and bottom (x, y+30), gate at (x-30, y), or (x+30, y) with gr
  mosV(x, y, o = {}) {
    const s = o.gr ? -1 : 1, g = x - s * 12, ch = x - s * 6;
    this.line(x - s * 30, y, o.p ? x - s * 20 : g, y);
    if (o.p) this.circle(x - s * 16, y, 4);
    this.line(g, y - 14, g, y + 14); this.line(ch, y - 16, ch, y + 16, { sw: 2.4 });
    this.poly([[ch, y - 11], [x, y - 11], [x, y - 30]]); this.poly([[ch, y + 11], [x, y + 11], [x, y + 30]]);
    if (o.g) this.text(x - s * 34, y + 4, o.g, { size: 12.5, anchor: o.gr ? 'start' : 'end' });
    if (o.label) this.text(x + s * 8, y + 4, o.label, { size: 11.5, anchor: o.gr ? 'end' : 'start', fill: '#444', lh: 14 });
  }
  // horizontal MOS: terminals (x-30, y) and (x+30, y); gate lead up to (x, y-30), or down with dn
  mosH(x, y, o = {}) {
    const s = o.dn ? -1 : 1;
    this.line(x - 16, y - s * 6, x + 16, y - s * 6, { sw: 2.4 });
    this.poly([[x - 30, y], [x - 11, y], [x - 11, y - s * 6]]); this.poly([[x + 30, y], [x + 11, y], [x + 11, y - s * 6]]);
    this.line(x - 14, y - s * 12, x + 14, y - s * 12);
    if (o.p) { this.circle(x, y - s * 16, 4); this.line(x, y - s * 20, x, y - s * 30); }
    else this.line(x, y - s * 12, x, y - s * 30);
    if (o.g) this.text(x, o.dn ? y + 44 : y - 35, o.g, { size: 12.5, anchor: 'middle' });
    if (o.label) this.text(x, o.dn ? y - 12 : y + 20, o.label, { size: 11.5, anchor: 'middle', fill: '#444' });
  }
  // inverter, input at (x, y); output at (x+40, y), or (x-40, y) with left
  inv(x, y, o = {}) {
    const s = o.left ? -1 : 1;
    this.poly([[x, y - 13], [x + s * 27, y], [x, y + 13], [x, y - 13]]);
    this.circle(x + s * 31, y, 4); this.line(x + s * 35, y, x + s * 40, y);
    if (o.label) this.text(x + s * 18, y + 30, o.label, { size: 11.5, anchor: 'middle', fill: '#444', lh: 14 });
    if (o.en) { this.line(x + s * 11, y - 8, x + s * 11, y - 26); this.text(x + s * 11, y - 30, o.en, { size: 12, anchor: 'middle' }); }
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
// 1. mem_system: what is connected to what, digital and analog sides
// =====================================================================================
async function figSystem() {
  const f = new Fig(2200, 1600, 'B08 memory part in tb_mem_ams');
  f.text(1100, 34, 'B08 memory part in the AMS testbench (tb_mem_ams): Verilog control, transistor-level memories', { size: 26, bold: true, anchor: 'middle' });
  f.text(1100, 60, 'From mem_dump.txt (memDump in CIW, 2026-11-17): every block, net name and size as in the schematics. Design draft, not a verified circuit.', { size: 15, anchor: 'middle' });
  f.text(820, 86, 'connect modules (ADE Connect Rules, supply 1 V) turn logic into voltage, or voltage into logic, on every net that crosses the dashed line', { size: 14, anchor: 'middle', fill: '#444' });

  // regions and the boundary
  f.rect(15, 95, 795, 1340, { fill: '#f3f6fd', stroke: '#4060a0', dash: '8 5' });
  f.rect(830, 95, 1355, 1340, { fill: '#fff7ea', stroke: '#a25200', dash: '8 5' });
  f.text(25, 1427, 'DIGITAL: Verilog views, simulated by Xcelium', { size: 15, bold: true, fill: '#4060a0' });
  f.text(840, 1427, 'ANALOG: mem_arrays schematic (I_ARR), simulated by Spectre, 11362 transistors', { size: 15, bold: true, fill: '#a25200' });
  f.line(830, 615, 2185, 615, { stroke: '#a25200', dash: '6 5', sw: 1.2 });
  f.line(830, 1047, 2185, 1047, { stroke: '#a25200', dash: '6 5', sw: 1.2 });
  f.text(890, 125, '09 Weight SRAM: 32 × 16 fbc8t (Alex) + B08 periphery (Hans), 4096 + 814 transistors', { size: 16, bold: true });
  f.text(890, 642, '10 DAMEM 16 × 16 (Irene) + Group MUX (Ana) + B08 periphery, 2304 + 1154 + 324 transistors', { size: 16, bold: true });
  f.text(890, 1072, '12 DOMEM 16 × 16 two-port (Hans) + B08 periphery, 2048 + 622 transistors', { size: 16, bold: true });

  // ---- stimulus (07) ----
  f.box(30, 130, 220, 1270, 'I_STIM  mem_ams_driver', [
    'Verilog; plays 07 (cim_if)', '', 'CLK 5 ns (200 MHz)', 'RST_N; TEST_SCAN = 0', '',
    'One command at a time:', 'offer on a falling edge,', 'take the response when', 'm_rsp_valid and m_quiescent', '',
    'Sequence (µs, ideal run):', '0.04–2.27  32 × PUF_EVAL', '2.28–2.42  row 7, 2 errors', '2.42–3.70  32 × WS WRITE',
    '3.70–5.29  32 × WS READ', '5.30–5.94  16 × DA WRITE', '5.94–12.97  8 dot products:', '  8 × (WS READ + COMPUTE)',
    '  then 2 × DM WRITE', '12.98–13.77  16 × DM READ', '',
    'Expected values come from', 'what it wrote, so the same', 'checks hold for ideal and', 'transistor arrays.', '',
    'Last log line:', 'AMS PASS or AMS FAIL'], { who: 'rtl', ls: 13 });

  // ---- periph_ctrl ----
  f.rect(390, 130, 380, 1270, { fill: '#fbfbfb', stroke: '#555' });
  f.text(400, 153, 'I_CTRL  periph_ctrl', { size: 17, bold: true });
  f.text(400, 173, 'Verilog RTL: rtl/periph_ctrl.v', { size: 13.5 });
  f.box(405, 190, 170, 145, 'Command decode', ['target, op, addr held', 'by 07 until next request', '7 legal commands', 'bad one: error response,', 'then HALT until reset', 'PF_LOCK, W_VALID'], { who: 'rtl', ls: 13 });
  f.box(405, 350, 170, 290, 'Phase FSM', ['PH_STATE, PH_COUNT', '1 clock per phase', '(T_* parameters)', '', 'PUF_EVAL first:', 'PF_CUT, PF_EVAL,', 'PF_HOLD, PF_JOIN', '', 'READ / COMPUTE:', 'PREP, GAP, ACCESS,', 'SENSE, CAPTURE,', 'RELEASE, RECOVER', '', 'WRITE skips SENSE', 'and CAPTURE'], { who: 'rtl', ls: 13, reg: true });
  f.box(405, 655, 170, 165, 'CTRL_Q[8:0]', ['registered phase bits:', 'PRE  WDRV  WWL', 'RWL  SAE  EVAL', 'CAP  FBCUT  PEVAL', 'all 0 while RST_N = 0', 'or TEST_SCAN = 1'], { who: 'rtl', ls: 13, reg: true });
  f.box(405, 1235, 170, 150, 'm_rdata mux', ['WS READ: W_HOLD', 'PUF, COMPUTE, DM', 'READ: RET_HOLD', 'WRITE, error: 0', '(inputs: the two', 'hold registers)'], { who: 'rtl', ls: 13 });
  f.wire([[490, 335], [490, 350]], 'control'); f.wire([[490, 640], [490, 655]], 'control');
  f.wire([[575, 740], [585, 740]], 'control', { noarrow: true });
  f.line(585, 300, 585, 1180, { stroke: C.control, sw: 2.2 }); f.dot(585, 740, 'control');
  f.wire([[585, 300], [595, 300]], 'control'); f.wire([[585, 800], [595, 800]], 'control'); f.wire([[585, 1180], [595, 1180]], 'control');

  f.box(595, 145, 165, 440, 'WS outputs', ['is_ws AND phase bit', 'row r = 1 << m_addr', '', 'ws_wl[r]: WWL, RWL', '  or PEVAL', 'ws_fbcut[r]: FBCUT', 'puf_eval: PEVAL', 'ws_pre: PRE', 'ws_wdrv_en: WDRV', 'ws_sae: SAE'], { who: 'rtl', ls: 13 });
  f.box(595, 598, 165, 95, 'W_HOLD[15:0]', ['+ W_VALID', 'set at CAPTURE', 'of a WS READ'], { who: 'rtl', ls: 13, reg: true });
  f.box(595, 705, 165, 250, 'DA outputs', ['is_da AND phase bit', 'row k = 1 << addr[3:0]', 'da_wwl[k]: WWL', 'da_wdrv_en: WDRV', 'da_pre: PRE', 'da_eval: EVAL', 'grp_sel = m_addr[0]', 'weight_lines = W_HOLD', '  while W_VALID'], { who: 'rtl', ls: 13 });
  f.box(595, 962, 165, 105, 'RET_HOLD[127:0]', ['set at CAPTURE:', 'PUF: ws_sensed', 'COMPUTE: ccu_in', 'DM READ: dm_sensed'], { who: 'rtl', ls: 13, reg: true });
  f.box(595, 1080, 165, 300, 'DM outputs', ['is_dm AND phase bit', 'row r = 1 << addr[3:0]', '', 'dm_wwl[r]: WWL', '  (port A, write)', 'dm_rwl[r]: RWL', '  (port B, read)', 'dm_wdrv_en: WDRV', 'dm_pre: PRE', 'dm_sae: SAE'], { who: 'rtl', ls: 13 });

  // ---- 07 <-> periph_ctrl ----
  f.wire([[250, 165], [390, 165]], 'status', { label: 'CLK', at: [258, 159] });
  f.wire([[250, 205], [390, 205]], 'control', { label: 'RST_N, TEST_SCAN', at: [258, 199] });
  f.wire([[250, 255], [390, 255]], 'address', { label: ['m_req_valid,', 'm_target, m_op, m_addr'], at: [258, 229] });
  f.wire([[250, 295], [390, 295]], 'control', { label: 'm_rsp_ready', at: [258, 289] });
  f.wire([[390, 335], [250, 335]], 'status', { label: ['m_req_ready, m_idle,', 'm_rsp_valid,', 'm_rsp_error,', 'm_quiescent'], at: [258, 352] });
  f.wire([[405, 1330], [250, 1330]], 'data', { label: 'm_rdata<127:0>', at: [258, 1324] });

  // ---- 09 Weight SRAM ----
  const L = (y, s) => [770, y - 6];           // label spot on a ctrl -> driver wire
  f.wire([[760, 200], [890, 200]], 'control', { label: 'ws_wl<31:0>', at: L(200) });
  f.wire([[760, 320], [890, 320]], 'control', { label: 'ws_fbcut<31:0>', at: L(320) });
  f.wire([[760, 395], [868, 395]], 'control', { noarrow: true, label: 'puf_eval', at: L(395) }); f.nc(873, 395);
  f.text(890, 400, 'n.c.: puf_pulldown not drawn yet', { size: 12.5, italic: true });
  f.wire([[760, 445], [890, 445]], 'control', { label: 'ws_pre', at: L(445) });
  f.wire([[760, 500], [890, 500]], 'control', { label: 'ws_wdrv_en', at: L(500) });
  f.wire([[760, 555], [890, 555]], 'control', { label: 'ws_sae', at: L(555) });
  f.box(890, 150, 240, 105, 'wl_buffer × 32', ['2 inverters, non-inverting', '1u/0.5u → 4u/2u', 'ws_wl<r> → WS_WLB<r>', '= WL of row r']);
  f.box(890, 270, 240, 105, 'cutb_driver × 32', ['3 inverters, inverting', '1u/0.5u → 4u/2u → 4u/2u ×4', 'ws_fbcut<r> → WS_CUTB<r>', 'CUTB<r> = NOT ws_fbcut<r>']);
  f.box(890, 420, 240, 50, 'cutb_driver: PRE driver', ['ws_pre → WS_PREB (active low)'], { ls: 13 });
  f.box(890, 478, 240, 48, 'wl_buffer: WE buffer', ['ws_wdrv_en → WS_WE'], { ls: 13 });
  f.box(890, 533, 240, 48, 'wl_buffer: SAE buffer', ['ws_sae → WS_SAE'], { ls: 13 });
  f.box(1225, 150, 320, 250, 'Weight SRAM array (Alex)', ['32 rows × 16 columns of SJ_1388/fbc8t', '8T cell with feedback cut', 'row r: WL = WS_WLB<r>,', '          CUTB = WS_CUTB<r>', 'column c: BL = WS_BL<c>,', '          BLB = WS_BLB<c>', 'each bitline: 32 cells + precharge', '+ write driver + sense-amp gate', '4096 transistors'], { who: 'alex' });
  f.wire([[1130, 200], [1225, 200]], 'control', { label: 'WS_WLB<31:0>', at: [1135, 194], size: 11.5 });
  f.wire([[1130, 320], [1225, 320]], 'control', { label: 'WS_CUTB<31:0>', at: [1135, 314], size: 11.5 });
  // bitlines
  f.wire([[1545, 275], [1625, 275]], 'data', { noarrow: true, label: ['WS_BL<15:0>,', 'WS_BLB<15:0>'], at: [1549, 250], size: 11.5 });
  f.wire([[1625, 195], [1625, 490]], 'data', { noarrow: true }); f.dot(1625, 275, 'data');
  f.wire([[1625, 195], [1690, 195]], 'data', { noarrow: true }); f.wire([[1625, 340], [1690, 340]], 'data', { noarrow: true }); f.wire([[1625, 490], [1690, 490]], 'data', { noarrow: true });
  f.dot(1625, 340, 'data');
  f.box(1690, 155, 300, 55, 'bl_precharge × 16', ['3 PMOS 1u: BL, BLB, equalize'], { ls: 13 });
  f.box(1690, 262, 300, 105, 'write_driver × 16', ['tri-state: BL = DIN, BLB = NOT DIN', 'while WE = 1; floats while WE = 0', 'stacks p 2u + 2u, n 1u + 1u', 'DIN = m_wdata<c>'], { ls: 13 });
  f.box(1690, 410, 300, 105, 'sense_amp × 16', ['StrongARM latch, BL / BLB on gates only', 'SAE = 0: reset, DOUT = DOUTB = 0', 'SAE = 1: DOUT = 1 if BL > BLB', 'DOUT = ws_sensed<c>'], { ls: 13 });
  f.wire([[1130, 445], [1640, 445], [1640, 170], [1690, 170]], 'control', { label: 'WS_PREB', at: [1135, 439], size: 11.5 });
  f.wire([[1130, 500], [1655, 500], [1655, 282], [1690, 282]], 'control', { label: 'WS_WE', at: [1135, 494], size: 11.5 });
  f.wire([[1130, 555], [1670, 555], [1670, 430], [1690, 430]], 'control', { label: 'WS_SAE', at: [1135, 549], size: 11.5 });
  f.wire([[1990, 462], [2085, 462], [2085, 605], [760, 605]], 'data', { label: 'ws_sensed<15:0> (sense-amp DOUT, voltage → logic) → W_HOLD; PUF bits → RET_HOLD', at: [1150, 599] });

  // ---- 10 DAMEM + Group MUX ----
  f.wire([[760, 718], [890, 718]], 'control', { label: 'da_wwl<15:0>', at: L(718) });
  f.wire([[760, 670], [862, 670], [862, 808], [890, 808]], 'data', { label: 'weight_lines<15:0>', at: [766, 664] });
  f.wire([[760, 885], [890, 885]], 'control', { label: 'da_wdrv_en', at: L(885) });
  f.wire([[760, 912], [868, 912]], 'control', { noarrow: true, label: 'da_pre', at: L(912) }); f.nc(873, 912);
  f.wire([[760, 932], [868, 932]], 'control', { noarrow: true, label: 'da_eval', at: L(932) }); f.nc(873, 932);
  f.text(890, 927, 'n.c.: pins only (static logic)', { size: 12.5, italic: true });
  f.wire([[760, 948], [812, 948], [812, 1005], [1225, 1005]], 'control', { label: 'grp_sel', at: [822, 999] });
  f.box(890, 668, 240, 92, 'wl_buffer × 16', ['da_wwl<k> → DA_WLB<k>', '= write WL of DAMEM row k', '1u/0.5u → 4u/2u']);
  f.box(890, 770, 240, 90, 'weight_line_buffer × 16', ['weight_lines<k> → DA_W<k>', '= weight bit of row k (16 cells)', '1u/0.5u → 4u/2u']);
  f.box(890, 866, 240, 40, 'wl_buffer: WE buffer', [], { ts: 13.5 });
  f.box(1225, 668, 320, 190, 'DAMEM array (Irene)', ['16 × 16 IL_1388_final_project/damem9t_cell', '6T SRAM: PD 240n, PU 120n, access 120n', '+ 3T AND: dout = Q AND weight', 'row k holds {A1[k], A0[k]}:', '  cols 0–7 = A0[k], cols 8–15 = A1[k]', 'dout<16k + c>: 256 outputs', '2304 transistors'], { who: 'irene' });
  f.wire([[1130, 718], [1225, 718]], 'control', { label: 'DA_WLB<15:0>', at: [1135, 712], size: 11.5 });
  f.wire([[1130, 808], [1225, 808]], 'data', { label: 'DA_W<15:0>', at: [1135, 802], size: 11.5 });
  f.wire([[1545, 725], [1690, 725]], 'data', { noarrow: true, label: 'DA_BL/BLB<15:0>', at: [1552, 719], size: 11.5 });
  f.box(1690, 668, 300, 85, 'write_driver × 16', ['DA_BL / DA_BLB<15:0>: write only', '(no precharge, no sense amp)', 'DIN = m_wdata<c>'], { ls: 13 });
  f.wire([[1130, 885], [1655, 885], [1655, 692], [1690, 692]], 'control', { label: 'DA_WE', at: [1135, 879], size: 11.5 });
  f.wire([[1380, 858], [1380, 920]], 'data', { label: 'DA_DOUT<255:0>', at: [1388, 905], size: 11.5 });
  f.box(1225, 920, 320, 108, 'Group MUX (Ana): 128 × grp_mux_bit', ['inverting 2:1 mux: Y = NOT(S ? D1 : D0)', 'D0 = cols 0–7 (A0), D1 = cols 8–15 (A1)', 'S, SB from grp_sel_drv (inverter chains)', '1154 transistors'], { who: 'ana', ls: 13 });
  f.wire([[1300, 1028], [1300, 1038], [780, 1038], [780, 990], [760, 990]], 'data', { label: 'ccu_in<127:0> = 16 NAND bytes, bit 8k + p (voltage → logic)', at: [880, 1032] });

  // ---- 12 DOMEM ----
  f.wire([[760, 1115], [890, 1115]], 'control', { label: 'dm_wwl<15:0>', at: L(1115) });
  f.wire([[760, 1180], [890, 1180]], 'control', { label: 'dm_rwl<15:0>', at: L(1180) });
  f.wire([[760, 1245], [890, 1245]], 'control', { label: 'dm_wdrv_en', at: L(1245) });
  f.wire([[760, 1300], [890, 1300]], 'control', { label: 'dm_pre', at: L(1300) });
  f.wire([[760, 1355], [890, 1355]], 'control', { label: 'dm_sae', at: L(1355) });
  f.box(890, 1090, 240, 52, 'wl_buffer × 16 (port A)', ['dm_wwl<r> → DM_WWLB<r> = WL_A'], { ls: 13 });
  f.box(890, 1155, 240, 52, 'wl_buffer × 16 (port B)', ['dm_rwl<r> → DM_RWLB<r> = WL_B'], { ls: 13 });
  f.box(890, 1222, 240, 46, 'wl_buffer: WE buffer', ['dm_wdrv_en → DM_WE'], { ls: 13 });
  f.box(890, 1277, 240, 46, 'cutb_driver: PRE driver', ['dm_pre → DM_PREB (active low)'], { ls: 13 });
  f.box(890, 1332, 240, 46, 'wl_buffer: SAE buffer', ['dm_sae → DM_SAE'], { ls: 13 });
  f.box(1225, 1090, 320, 128, 'DOMEM array (Hans)', ['16 × 16 final_project_lib/domem8t_cell', '6T core: PD 240n, PU 120n', 'port A (write): WL_A, BL_A / BLB_A', 'port B (read): WL_B, BL_B / BLB_B', 'access 120n; 2048 transistors']);
  f.wire([[1130, 1115], [1225, 1115]], 'control', { label: 'DM_WWLB<15:0>', at: [1135, 1109], size: 11.5 });
  f.wire([[1130, 1180], [1225, 1180]], 'control', { label: 'DM_RWLB<15:0>', at: [1135, 1174], size: 11.5 });
  f.wire([[1545, 1120], [1690, 1120]], 'data', { noarrow: true, label: 'DM_BLA/BLBA<15:0>', at: [1552, 1114], size: 11.5 });
  f.wire([[1545, 1200], [1690, 1200]], 'data', { noarrow: true, label: 'DM_BLR/BLBR<15:0>', at: [1552, 1194], size: 11.5 });
  f.wire([[1625, 1200], [1625, 1305], [1690, 1305]], 'data', { noarrow: true }); f.dot(1625, 1200, 'data');
  f.box(1690, 1090, 300, 62, 'write_driver × 16 (port A)', ['DIN = m_wdata<c>'], { ls: 13 });
  f.box(1690, 1168, 300, 52, 'bl_precharge × 16 (port B)', ['3 PMOS 1u'], { ls: 13 });
  f.box(1690, 1250, 300, 72, 'sense_amp × 16 (port B)', ['same StrongARM latch as 09', 'DOUT = dm_sensed<c>'], { ls: 13 });
  f.wire([[1130, 1245], [1640, 1245], [1640, 1140], [1690, 1140]], 'control', { label: 'DM_WE', at: [1135, 1239], size: 11.5 });
  f.wire([[1130, 1300], [1655, 1300], [1655, 1182], [1690, 1182]], 'control', { label: 'DM_PREB', at: [1135, 1294], size: 11.5 });
  f.wire([[1130, 1355], [1670, 1355], [1670, 1268], [1690, 1268]], 'control', { label: 'DM_SAE', at: [1135, 1349], size: 11.5 });
  f.wire([[1990, 1287], [2085, 1287], [2085, 1395], [772, 1395], [772, 1052], [760, 1052]], 'data', { label: 'dm_sensed<15:0> (voltage → logic) → RET_HOLD', at: [1150, 1389] });

  // ---- write data straight from 07 ----
  f.wire([[140, 1400], [140, 1455], [2030, 1455], [2030, 300], [1990, 300]], 'data');
  f.wire([[2030, 702], [1990, 702]], 'data'); f.dot(2030, 702, 'data');
  f.wire([[2030, 1110], [1990, 1110]], 'data'); f.dot(2030, 1110, 'data');
  f.text(300, 1474, 'm_wdata<15:0>: from 07 straight to DIN of all 48 write drivers (not through periph_ctrl; periph_ctrl only enables them)', { size: 13.5, fill: C.data });
  f.text(2036, 292, 'm_wdata', { size: 12, fill: C.data });

  // ---- legend ----
  const ly = 1505;
  [['data', 'data'], ['address', 'command / address'], ['control', 'control: enables, wordlines, precharge, sense'], ['status', 'clock and handshake status']].forEach(([k, t], i) => {
    const x = 30 + i * 360; f.wire([[x, ly], [x + 50, ly]], k); f.text(x + 60, ly + 5, t, { size: 13.5 });
  });
  [['hans', 'Hans: B08 periphery, DOMEM'], ['alex', 'Alex: fbc8t'], ['irene', 'Irene: DAMEM'], ['ana', 'Ana: Group MUX'], ['rtl', 'Verilog']].forEach(([w, t], i) => {
    const x = 30 + i * 300; f.rect(x, ly + 22, 34, 20, { fill: FILL[w], stroke: EDGE[w] }); f.text(x + 42, ly + 37, t, { size: 13.5 });
  });
  f.nc(1545, ly + 32); f.text(1556, ly + 37, 'n.c.: pin only, nothing inside uses it (also CLK)', { size: 13.5 });
  f.text(30, ly + 72, 'Sizes are W at L = 60 nm (tsmcN65 nch / pch; fbc8t uses nch_mac / pch_mac with W = wfbc = 400n, wpg = 120n set as ADE design variables). Bus names <0:127> and <127:0> join by bit name. Timing: mem_phases.png. Cells: mem_cells.png.', { size: 13.5 });
  await f.save('mem_system');
}

// =====================================================================================
// 2. mem_phases: what each command does, clock by clock
// =====================================================================================
async function figPhases() {
  const f = new Fig(1920, 1130, 'periph_ctrl phases');
  f.text(960, 34, 'periph_ctrl: what each command does, clock by clock (every phase 1 clock = 5 ns now)', { size: 25, bold: true, anchor: 'middle' });
  f.text(960, 60, 'RTL outputs as logic levels; the grey name under each is the net it drives after the B08 buffer. Controls are registered (CTRL_Q): each starts on the edge that enters its phase. Times measured in Questa.', { size: 14.5, anchor: 'middle' });
  const CW = 50, LBL = 205;

  // one panel; rows: [name, sub, kind, levels per cycle | 'clk' | {valid:[from,to],text}]
  function panel(px, py, title, sub, phases, rows, sample, note) {
    const n = phases.length, w = LBL + n * CW + 20, rowH = 40, h = 78 + rows.length * rowH + 50;
    f.rect(px, py, w, h, { fill: '#fcfcfc', stroke: '#888', sw: 1.5 });
    f.text(px + 12, py + 26, title, { size: 18, bold: true }); f.text(px + 12, py + 46, sub, { size: 13 });
    const x0 = px + LBL, top = py + 70;
    for (let i = 0; i <= n; i++) f.line(x0 + i * CW, top - 12, x0 + i * CW, top + rows.length * rowH, { stroke: '#ddd', sw: 1 });
    phases.forEach((p, i) => f.text(x0 + i * CW + CW / 2, top - 2, p, { size: p.length > 6 ? 9.5 : 10.5, anchor: 'middle', fill: '#333' }));
    rows.forEach((r, j) => {
      const y = top + 12 + j * rowH, hi = y + 4, lo = y + 26, col = C[r.k] || '#111';
      f.text(px + 10, y + 14, r.name, { size: 13, bold: true, fill: col });
      if (r.sub) f.text(px + 10, y + 29, r.sub, { size: 11.5, fill: '#555' });
      if (r.lv === 'clk') {
        const pts = [];
        for (let i = 0; i < n; i++) { const x = x0 + i * CW; pts.push([x, lo], [x, hi], [x + CW / 2, hi], [x + CW / 2, lo], [x + CW, lo]); }
        f.poly(pts, { stroke: col, sw: 1.8 });
      } else if (r.valid) {
        const [a, b] = r.valid, xa = x0 + a * CW, xb = x0 + b * CW, ym = (hi + lo) / 2;
        f.poly([[x0, ym], [xa, ym]], { stroke: '#999', sw: 1.6 }); f.poly([[xb, ym], [x0 + n * CW, ym]], { stroke: '#999', sw: 1.6 });
        f.poly([[xa, ym], [xa + 5, hi], [xb - 5, hi], [xb, ym], [xb - 5, lo], [xa + 5, lo], [xa, ym]], { stroke: col, sw: 1.8, fill: '#eaf6ea' });
        f.text((xa + xb) / 2, ym + 4, r.text, { size: 11.5, anchor: 'middle', fill: col });
        if (r.idle) f.text(x0 + n * CW - 4, ym - 5, r.idle, { size: 10.5, anchor: 'end', fill: '#777' });
      } else {
        const pts = []; let prev = null;
        r.lv.forEach((v, i) => { const x = x0 + i * CW, y1 = v ? hi : lo; if (prev !== null && prev !== v) pts.push([x, prev ? hi : lo]); pts.push([x, y1], [x + CW, y1]); prev = v; });
        f.poly(pts, { stroke: col, sw: r.nc ? 1.4 : 2.2 });
        if (r.nc) f.text(x0 + n * CW - 4, lo - 3, 'n.c.', { size: 11, anchor: 'end', italic: true, fill: '#555' });
      }
    });
    if (sample !== null) { const xs = x0 + sample * CW; f.line(xs, top - 12, xs, top + rows.length * rowH, { stroke: C.data, dash: '5 4', sw: 1.6 }); f.text(xs + 4, top + rows.length * rowH + 14, 'sample', { size: 12, fill: C.data }); }
    f.text(px + 12, py + h - 14, note, { size: 13, fill: '#222' });
    return h;
  }
  const on = (n, list) => Array.from({ length: n }, (_, i) => (list.includes(i) ? 1 : 0));
  const pad = a => a.concat(Array(14 - a.length).fill('IDLE'));
  const RD = pad(['IDLE', 'PREP', 'GAP', 'ACCESS', 'SENSE', 'CAPT', 'RELEASE', 'RECOVER', 'RESP']);
  const WR = pad(['IDLE', 'PREP', 'GAP', 'ACCESS', 'RELEASE', 'RECOVER', 'RESP']);
  const PF = ['IDLE', 'PF_CUT', 'PF_EVAL', 'PF_HOLD', 'PF_JOIN', 'PREP', 'GAP', 'ACCESS', 'SENSE', 'CAPT', 'RELEASE', 'RECOVER', 'RESP', 'IDLE'];

  panel(20, 85, 'WS READ (row r)', 'also each bit plane of a dot product (weight load)', RD, [
    { name: 'CLK', k: 'status', lv: 'clk' },
    { name: 'm_req_valid', k: 'address', lv: on(14, [0]) },
    { name: 'ws_pre', sub: '→ WS_PREB = NOT ws_pre', k: 'control', lv: on(14, [1]) },
    { name: 'ws_wl[r]', sub: '→ WS_WLB<r> (WL)', k: 'control', lv: on(14, [3, 4, 5]) },
    { name: 'ws_sae', sub: '→ WS_SAE', k: 'control', lv: on(14, [4, 5]) },
    { name: 'ws_sensed', sub: 'sense-amp DOUT', k: 'data', valid: [4, 6], text: 'resolving / valid', idle: '0 (reset)' },
    { name: 'W_HOLD', sub: '→ weight_lines', k: 'data', valid: [6, 14], text: 'row r bits (until the next WS READ)' },
    { name: 'm_rsp_valid', k: 'status', lv: on(14, [8]) },
  ], 6, 'PREP precharges, GAP keeps precharge and WL apart, WL on 3 clocks, SAE 2 clocks; accept → response 40 ns.');

  panel(975, 85, 'WS / DA / DM WRITE (row r)', 'DOMEM: port-A WL; DAMEM: write WL', WR, [
    { name: 'CLK', k: 'status', lv: 'clk' },
    { name: 'm_req_valid', k: 'address', lv: on(14, [0]) },
    { name: 'm_wdata', sub: '→ DIN (from 07)', k: 'data', valid: [0, 14], text: 'held by 07 until the next command' },
    { name: 'ws_wdrv_en', sub: '→ WS_WE', k: 'control', lv: on(14, [1, 2, 3, 4]) },
    { name: 'ws_wl[r]', sub: '→ WS_WLB<r> (WL)', k: 'control', lv: on(14, [3]) },
    { name: 'BL / BLB', sub: 'write driver outputs', k: 'data', valid: [1, 5], text: 'BL = DIN, BLB = NOT DIN', idle: 'float' },
    { name: 'm_rsp_valid', k: 'status', lv: on(14, [6]) },
  ], null, 'Data on the bitlines one clock before and after the WL pulse; no precharge, no sense; 30 ns.');

  panel(20, 551, 'WS PUF_EVAL (row r), only before any other command', 'PUF phases, then a normal read of the same row', PF, [
    { name: 'CLK', k: 'status', lv: 'clk' },
    { name: 'ws_fbcut[r]', sub: '→ WS_CUTB<r> = NOT ws_fbcut[r]', k: 'control', lv: on(14, [1, 2, 3]) },
    { name: 'ws_wl[r]', sub: '→ WS_WLB<r> (WL)', k: 'control', lv: on(14, [2, 7, 8, 9]) },
    { name: 'puf_eval', sub: 'BL = BLB = 0 (planned)', k: 'control', lv: on(14, [2]), nc: true },
    { name: 'ws_pre', sub: '→ WS_PREB = NOT ws_pre', k: 'control', lv: on(14, [5]) },
    { name: 'ws_sae', sub: '→ WS_SAE', k: 'control', lv: on(14, [8, 9]) },
    { name: 'RET_HOLD', sub: 'PUF bits (not W_HOLD)', k: 'data', valid: [10, 14], text: 'row r PUF bits' },
    { name: 'm_rsp_valid', k: 'status', lv: on(14, [12]) },
  ], 10, 'CUTB low 3 clocks; WL falls (PF_HOLD) before the loop closes (PF_JOIN); 60 ns. Clears W_VALID.');

  panel(975, 551, 'DA COMPUTE (group g)', 'after a WS READ loaded weight_lines', RD, [
    { name: 'CLK', k: 'status', lv: 'clk' },
    { name: 'weight_lines', sub: '→ DA_W (held W_HOLD)', k: 'data', valid: [0, 14], text: 'held since the last WS READ' },
    { name: 'grp_sel', sub: '= m_addr[0] = g', k: 'control', valid: [0, 14], text: 'g, held by 07' },
    { name: 'da_pre', k: 'control', lv: on(14, [1]), nc: true },
    { name: 'da_eval', k: 'control', lv: on(14, [3, 4, 5]), nc: true },
    { name: 'ccu_in', sub: 'Group MUX output', k: 'data', valid: [0, 14], text: 'NOT(A AND w): static logic, settles after its inputs' },
    { name: 'RET_HOLD', k: 'data', valid: [6, 14], text: '16 NAND bytes' },
    { name: 'm_rsp_valid', k: 'status', lv: on(14, [8]) },
  ], 6, 'DAMEM + Group MUX are static: COMPUTE only waits and samples ccu_in; 40 ns.');

  f.text(20, 1030, ['Notes', '• Every duration is a parameter (T_WS_RD, T_WS_WR, T_DA_WR, T_DA_CP, T_DM_RD, T_DM_WR, T_WS_PF); all are 1 clock until the custom circuits are characterized.',
    '• DM READ is the READ panel on port B (dm_rwl, dm_pre, dm_sae, dm_sensed → RET_HOLD). Between commands every control is 0, so precharge is off and the bitlines float.',
    '• An illegal command (or COMPUTE without W_VALID, or PUF_EVAL after PF_LOCK) touches no array: response with m_rsp_error 5 ns after accept, then HALT until RST_N.'], { size: 14, lh: 22 });
  await f.save('mem_phases');
}

// =====================================================================================
// 3. mem_cells: every cell type at transistor level, with sizes
// =====================================================================================
async function figCells() {
  const f = new Fig(2200, 1640, 'B08 memory cells');
  f.text(1100, 34, 'Cells of the memory part at transistor level (all sizes from mem_dump.txt; L = 60 nm unless noted)', { size: 25, bold: true, anchor: 'middle' });
  f.text(1100, 60, 'Count = copies in tb_mem_ams. Drawn by function; net names are those in the schematics. Design drafts, not verified circuits.', { size: 14.5, anchor: 'middle' });
  const CWd = 530, CH = 770;
  function card(i, who, title, sub, notes, table) {
    const x0 = 20 + (i % 4) * (CWd + 10), y0 = 80 + Math.floor(i / 4) * (CH + 10);
    f.rect(x0, y0, CWd, CH, { fill: 'white', stroke: EDGE[who], sw: 2 });
    f.rect(x0, y0, CWd, 54, { fill: FILL[who], stroke: EDGE[who], sw: 2 });
    f.text(x0 + 12, y0 + 24, title, { size: 17, bold: true }); f.text(x0 + 12, y0 + 44, sub, { size: 13 });
    f.text(x0 + 14, y0 + 420, notes, { size: 13.5, lh: 19 });
    f.line(x0 + 10, y0 + 610, x0 + CWd - 10, y0 + 610, { stroke: '#ccc', sw: 1 });
    f.text(x0 + 14, y0 + 634, table, { size: 13, lh: 18, fill: '#333' });
    return [x0, y0];
  }
  const T = (x, y, s, o = {}) => f.text(x, y, s, Object.assign({ size: 13 }, o));

  // 1. fbc8t
  {
    const [x0, y0] = card(0, 'alex', 'SJ_1388/fbc8t (Alex)', 'Weight SRAM cell; 32 × 16 = 512 copies; 8 transistors',
      ['CUTB = 1: M4 and M5 conduct, the two inverters', 'are cross-coupled: a normal SRAM cell.',
        'Read: Q = 1 keeps BL high and BLB discharges', '(BLB → M6 → M5 → M3), so DOUT = 1.',
        'CUTB = 0 (PUF_EVAL of this row only): the loop', 'opens at M4 / M5 and the access transistors',
        'reach the inverter inputs QX and QBX.', 'PF_JOIN closes it; the cell falls to the value', 'its mismatch prefers.'],
      ['M0, M3  nch_mac  300n   pull-down', 'M1, M2  pch_mac  120n   pull-up', 'M4, M5  nch_mac  wfbc (400n)  feedback cut (gate CUTB)', 'M6, M7  nch_mac  wpg (120n)   access (gate WL)', 'wfbc = 400n, wpg = 120n: ADE design variables']);
    const Y1 = y0 + 150, Y2 = y0 + 270;
    T(x0 + 18, Y1 + 5, 'BL', { bold: true }); f.line(x0 + 42, Y1, x0 + 65, Y1);
    f.mosH(x0 + 95, Y1, { g: 'WL', label: 'M7' }); f.line(x0 + 125, Y1, x0 + 165, Y1);
    f.inv(x0 + 165, Y1, { label: 'M2 / M3' }); f.line(x0 + 205, Y1, x0 + 235, Y1);
    f.mosH(x0 + 265, Y1, { g: 'CUTB', label: 'M5' }); f.line(x0 + 295, Y1, x0 + 340, Y1);
    f.mosH(x0 + 370, Y1, { g: 'WL', label: 'M6' }); f.line(x0 + 400, Y1, x0 + 425, Y1); T(x0 + 430, Y1 + 5, 'BLB', { bold: true });
    f.line(x0 + 145, Y1, x0 + 145, Y2); f.line(x0 + 320, Y1, x0 + 320, Y2); f.node(x0 + 145, Y1); f.node(x0 + 320, Y1);
    f.line(x0 + 320, Y2, x0 + 290, Y2); f.inv(x0 + 290, Y2, { left: true }); T(x0 + 270, Y2 + 32, 'M1 / M0', { anchor: 'middle', fill: '#444', size: 11.5 });
    f.line(x0 + 250, Y2, x0 + 215, Y2); f.mosH(x0 + 185, Y2, { dn: true, g: 'CUTB', label: 'M4' }); f.line(x0 + 155, Y2, x0 + 145, Y2);
    T(x0 + 140, Y1 - 10, 'QX', { anchor: 'end' }); T(x0 + 220, Y1 - 10, 'QB', { anchor: 'middle' }); T(x0 + 324, Y1 - 10, 'QBX');
    T(x0 + 232, Y2 - 10, 'Q', { anchor: 'middle' }); f.node(x0 + 220, Y1); f.node(x0 + 232, Y2);
  }
  // 2. damem9t_cell
  {
    const [x0, y0] = card(1, 'irene', 'IL_1388_final_project/damem9t_cell (Irene)', 'DAMEM cell; 16 × 16 = 256 copies; 9 transistors',
      ['sram6t_core stores one activation bit Q;', 'written through bl / blb (no read path).',
        'compute3t_and: a transmission gate passes the', 'row\'s weight line to dout when Q = 1; when', 'Q = 0, M_pull_n pulls dout to 0.',
        'dout = Q AND weight, static: no clock, valid', 'once weight and Q are stable.',
        'Row k: weight = DA_W<k>; dout → dout<16k + c>.'],
      ['sram_inv (×2)  nch 240n, pch 120n', 'M0, M1        nch 120n  access (gate wl)', 'M_pass_n      nch 120n  gate q', 'M_pass_p      pch 120n  gate qb', 'M_pull_n      nch 120n  gate qb']);
    const Y1 = y0 + 140;
    T(x0 + 18, Y1 + 5, 'bl', { bold: true }); f.line(x0 + 38, Y1, x0 + 65, Y1);
    f.mosH(x0 + 95, Y1, { g: 'wl', label: 'M1' }); f.line(x0 + 125, Y1, x0 + 165, Y1);
    const q = x0 + 165, qb = x0 + 335;
    f.poly([[q, Y1], [q, Y1 - 30], [x0 + 230, Y1 - 30]]); f.inv(x0 + 230, Y1 - 30); f.poly([[x0 + 270, Y1 - 30], [qb, Y1 - 30], [qb, Y1]]);
    f.poly([[qb, Y1], [qb, Y1 + 30], [x0 + 290, Y1 + 30]]); f.inv(x0 + 290, Y1 + 30, { left: true }); f.poly([[x0 + 250, Y1 + 30], [q, Y1 + 30], [q, Y1]]);
    f.node(q, Y1); f.node(qb, Y1); T(q - 6, Y1 + 18, 'q', { anchor: 'end', bold: true }); T(qb + 6, Y1 + 18, 'qb', { bold: true });
    T(x0 + 250, Y1 + 62, 'sram_inv ×2: n 240n, p 120n', { anchor: 'middle', size: 11.5, fill: '#444' });
    f.line(qb, Y1, x0 + 375, Y1); f.mosH(x0 + 405, Y1, { g: 'wl', label: 'M0' }); f.line(x0 + 435, Y1, x0 + 460, Y1); T(x0 + 465, Y1 + 5, 'blb', { bold: true });
    // AND
    const Y3 = y0 + 270;
    T(x0 + 18, Y3 + 30, 'weight', { bold: true }); f.poly([[x0 + 70, Y3 + 25], [x0 + 140, Y3 + 25]]);
    f.poly([[x0 + 140, Y3], [x0 + 140, Y3 + 50]]); f.node(x0 + 140, Y3 + 25);
    f.mosH(x0 + 170, Y3, { g: 'q' }); f.mosH(x0 + 170, Y3 + 50, { dn: true, p: true, g: 'qb' });
    T(x0 + 170, Y3 + 122, 'transmission gate: M_pass_n + M_pass_p', { anchor: 'middle', size: 11.5, fill: '#444' });
    f.poly([[x0 + 200, Y3], [x0 + 230, Y3], [x0 + 230, Y3 + 50], [x0 + 200, Y3 + 50]]); f.node(x0 + 230, Y3 + 25);
    f.line(x0 + 230, Y3 + 25, x0 + 440, Y3 + 25); T(x0 + 445, Y3 + 30, 'dout', { bold: true });
    f.node(x0 + 330, Y3 + 25); f.mosV(x0 + 330, Y3 + 55, { g: 'qb', label: 'M_pull_n' }); T(x0 + 330, Y3 + 100, 'vss', { anchor: 'middle' });
  }
  // 3. domem8t_cell
  {
    const [x0, y0] = card(2, 'hans', 'final_project_lib/domem8t_cell (Hans)', 'DOMEM cell; 16 × 16 = 256 copies; 8 transistors',
      ['Two ports on one 6T core:', 'port A (WL_A, BL_A / BLB_A) is written by the', 'port-A write drivers;',
        'port B (WL_B, BL_B / BLB_B) is read with the', 'port-B precharge and sense amps.',
        'periph_ctrl uses one port per command', '(DM WRITE or DM READ), never both at once.',
        'Read: Q = 1 keeps BL_B high, BLB_B discharges.'],
      ['MN0, MN1   nch 240n  pull-down', 'MP0, MP1   pch 120n  pull-up', 'MA0, MA1   nch 120n  port A access (gate WL_A)', 'MB0, MB1   nch 120n  port B access (gate WL_B)', 'cell ratio PD / access = 2']);
    const Y1 = y0 + 120, Ym = y0 + 200, Y2 = y0 + 280, q = x0 + 190, qb = x0 + 330;
    T(x0 + 14, Y1 + 5, 'BL_A', { bold: true }); f.line(x0 + 55, Y1, x0 + 75, Y1); f.mosH(x0 + 105, Y1, { g: 'WL_A', label: 'MA0' }); f.line(x0 + 135, Y1, q, Y1);
    f.line(qb, Y1, x0 + 375, Y1); f.mosH(x0 + 405, Y1, { g: 'WL_A', label: 'MA1' }); f.line(x0 + 435, Y1, x0 + 455, Y1); T(x0 + 460, Y1 + 5, 'BLB_A', { bold: true });
    T(x0 + 14, Y2 + 5, 'BL_B', { bold: true }); f.line(x0 + 55, Y2, x0 + 75, Y2); f.mosH(x0 + 105, Y2, { dn: true, g: 'WL_B', label: 'MB0' }); f.line(x0 + 135, Y2, q, Y2);
    f.line(qb, Y2, x0 + 375, Y2); f.mosH(x0 + 405, Y2, { dn: true, g: 'WL_B', label: 'MB1' }); f.line(x0 + 435, Y2, x0 + 455, Y2); T(x0 + 460, Y2 + 5, 'BLB_B', { bold: true });
    f.line(q, Y1, q, Y2); f.line(qb, Y1, qb, Y2); f.node(q, Y1); f.node(q, Y2); f.node(qb, Y1); f.node(qb, Y2);
    f.poly([[q, Ym - 25], [x0 + 240, Ym - 25]]); f.inv(x0 + 240, Ym - 25); f.poly([[x0 + 280, Ym - 25], [qb, Ym - 25]]);
    f.poly([[qb, Ym + 25], [x0 + 285, Ym + 25]]); f.inv(x0 + 285, Ym + 25, { left: true }); f.poly([[x0 + 245, Ym + 25], [q, Ym + 25]]);
    f.node(q, Ym - 25); f.node(qb, Ym - 25); f.node(q, Ym + 25); f.node(qb, Ym + 25);
    T(q - 8, Ym + 5, 'Q', { anchor: 'end', bold: true }); T(qb + 8, Ym + 5, 'QB', { bold: true });
    T(x0 + 262, Ym + 5, 'MN 240n / MP 120n', { anchor: 'middle', size: 11, fill: '#444' });
  }
  // 4. sense_amp
  {
    const [x0, y0] = card(3, 'hans', 'final_project_lib/sense_amp (Hans)', 'StrongARM latch; 16 in 09 + 16 in 12 = 32 copies; 15 transistors',
      ['SAE = 0: four reset PMOS hold SL, SR, NL, NR', 'at VDD, so DOUT = DOUTB = 0.',
        'SAE = 1: the tail turns on; the side whose', 'bitline is higher discharges first and the', 'latch makes it full swing:',
        'BL > BLB → SL = 0 → DOUT = 1.',
        'BL / BLB only drive gates: the sense amp never', 'pulls a bitline. periph_ctrl samples DOUT at', 'the end of CAPTURE, while SAE is still 1.'],
      ['MN_IN_L / R   nch 500n  input pair (gates BL, BLB)', 'MN_LAT_L / R  nch 500n,  MP_LAT_L / R  pch 1u', 'MP_RST_*  (×4)  pch 500n  reset (gate SAE)', 'MN_TAIL       nch 1u    tail (gate SAE)', 'MP_OUT / OUTB pch 1u, MN_OUT / OUTB nch 500n']);
    const xL = x0 + 205, xR = x0 + 330, V = y0 + 82;
    f.line(x0 + 60, V, x0 + 470, V, { sw: 2 }); T(x0 + 475, V + 5, 'VDD');
    f.mosV(xL, V + 40, { p: true, gr: true, g: 'SR', label: 'LAT_L' }); f.mosV(xR, V + 40, { p: true, g: 'SL', label: 'LAT_R' });
    f.line(xL, V + 10, xL, V); f.line(xR, V + 10, xR, V);
    f.mosV(xL - 110, V + 40, { p: true, g: 'SAE', label: 'RST_SL' }); f.line(xL - 110, V + 10, xL - 110, V); f.poly([[xL - 110, V + 70], [xL - 110, V + 78], [xL, V + 78]]);
    f.mosV(xR + 110, V + 40, { p: true, gr: true, g: 'SAE', label: 'RST_SR' }); f.line(xR + 110, V + 10, xR + 110, V); f.poly([[xR + 110, V + 70], [xR + 110, V + 78], [xR, V + 78]]);
    f.line(xL, V + 70, xL, V + 88); f.line(xR, V + 70, xR, V + 88); f.node(xL, V + 78); f.node(xR, V + 78);
    T(xL + 8, V + 92, 'SL', { bold: true }); T(xR - 8, V + 92, 'SR', { bold: true, anchor: 'end' });
    f.mosV(xL, V + 118, { gr: true, g: 'SR', label: 'LAT_L' }); f.mosV(xR, V + 118, { g: 'SL', label: 'LAT_R' });
    f.line(xL, V + 148, xL, V + 168); f.line(xR, V + 148, xR, V + 168); f.node(xL, V + 158); f.node(xR, V + 158);
    T(xL + 8, V + 162, 'NL'); T(xR - 8, V + 162, 'NR', { anchor: 'end' });
    T(xL - 10, V + 162, '+ reset PMOS (SAE)', { anchor: 'end', size: 11, fill: '#666' }); T(xR + 10, V + 162, '+ reset PMOS (SAE)', { size: 11, fill: '#666' });
    f.mosV(xL, V + 198, { g: 'BL', label: 'IN_L' }); f.mosV(xR, V + 198, { gr: true, g: 'BLB', label: 'IN_R' });
    f.poly([[xL, V + 228], [xL, V + 240], [xR, V + 240], [xR, V + 228]]); f.node(x0 + 268, V + 240);
    f.mosV(x0 + 268, V + 270, { g: 'SAE', label: 'TAIL' }); f.line(x0 + 208, V + 300, x0 + 328, V + 300, { sw: 2 }); T(x0 + 333, V + 305, 'VSS');
    f.inv(x0 + 420, V + 240); T(x0 + 415, V + 245, 'SL', { anchor: 'end' }); T(x0 + 465, V + 245, 'DOUT', { bold: true });
    f.inv(x0 + 420, V + 290); T(x0 + 415, V + 295, 'SR', { anchor: 'end' }); T(x0 + 465, V + 295, 'DOUTB');
  }
  // 5. write_driver
  {
    const [x0, y0] = card(4, 'hans', 'final_project_lib/write_driver (Hans)', '16 each in 09, 10 and 12 = 48 copies; 12 transistors',
      ['Two tri-state inverters (series enable devices', 'on both sides).',
        'WE = 1: BL = DIN, BLB = NOT DIN, full swing.', 'WE = 0: both outputs float, so the precharge', 'and the cells own the bitlines.',
        'periph_ctrl holds WE on PREP, GAP, ACCESS and', 'RELEASE of a write: data is on the bitlines', 'before the WL rises and after it falls.'],
      ['MP_DIN 1u / MN_DIN 500n     DIN → DIN_B', 'MP_WE 1u / MN_WE 500n       WE → WE_B', 'BL side:  pch 2u + 2u (gates WE_B, DIN_B),', '          nch 1u + 1u (gates DIN_B, WE)', 'BLB side: same sizes, data gate DIN']);
    const Y1 = y0 + 130, Y2 = y0 + 230;
    T(x0 + 18, Y1 + 5, 'DIN', { bold: true }); f.line(x0 + 50, Y1, x0 + 120, Y1); f.node(x0 + 80, Y1);
    f.inv(x0 + 120, Y1, { label: '1u / 500n' }); T(x0 + 175, Y1 - 8, 'DIN_B');
    f.line(x0 + 160, Y1, x0 + 270, Y1); f.inv(x0 + 270, Y1, { en: 'WE' }); f.line(x0 + 310, Y1, x0 + 420, Y1); T(x0 + 425, Y1 + 5, 'BL', { bold: true });
    T(x0 + 290, Y1 + 32, 'p 2u+2u / n 1u+1u', { anchor: 'middle', size: 11.5, fill: '#444' });
    f.poly([[x0 + 80, Y1], [x0 + 80, Y2], [x0 + 270, Y2]]); f.inv(x0 + 270, Y2, { en: 'WE' }); f.line(x0 + 310, Y2, x0 + 420, Y2); T(x0 + 425, Y2 + 5, 'BLB', { bold: true });
    T(x0 + 290, Y2 + 32, 'p 2u+2u / n 1u+1u', { anchor: 'middle', size: 11.5, fill: '#444' });
    T(x0 + 18, Y2 + 85, 'WE', { bold: true }); f.line(x0 + 50, Y2 + 80, x0 + 120, Y2 + 80); f.inv(x0 + 120, Y2 + 80, { label: '1u / 500n' }); f.line(x0 + 160, Y2 + 80, x0 + 190, Y2 + 80); T(x0 + 195, Y2 + 85, 'WE_B (p-side enables)');
  }
  // 6. bl_precharge
  {
    const [x0, y0] = card(5, 'hans', 'final_project_lib/bl_precharge (Hans)', '16 in 09 + 16 in 12 (port B) = 32 copies; 3 transistors',
      ['PRE_B = 0: BL and BLB pulled to VDD and', 'equalized. periph_ctrl drives it low only in', 'the PREP clock of a read (5 ns now).',
        'PRE_B = 1 all other time: the bitlines float', 'between commands (seen in the 0–6 µs run:', 'they drift to about 0.4–0.6 V, and one PREP', 'restores them).',
        'PRE_B comes from one cutb_driver per array', '(WS_PREB, DM_PREB), loading 48 µm of gate.'],
      ['MP_PRE_BL   pch 1u  VDD → BL', 'MP_PRE_BLB  pch 1u  VDD → BLB', 'MP_EQ       pch 1u  BL ↔ BLB', 'all gates PRE_B']);
    const xa = x0 + 170, xb = x0 + 360, V = y0 + 100;
    f.line(x0 + 110, V, x0 + 420, V, { sw: 2 }); T(x0 + 425, V + 5, 'VDD');
    f.mosV(xa, V + 40, { p: true, g: 'PRE_B', label: 'PRE_BL' }); f.mosV(xb, V + 40, { p: true, gr: true, g: 'PRE_B', label: 'PRE_BLB' });
    f.line(xa, V + 10, xa, V); f.line(xb, V + 10, xb, V);
    f.line(xa, V + 70, xa, V + 220, { sw: 2.2 }); f.line(xb, V + 70, xb, V + 220, { sw: 2.2 });
    f.line(xa, V + 140, x0 + 235, V + 140); f.mosH(x0 + 265, V + 140, { p: true, g: 'PRE_B', label: 'EQ' }); f.line(x0 + 295, V + 140, xb, V + 140);
    f.node(xa, V + 140); f.node(xb, V + 140);
    T(xa, V + 240, 'BL', { anchor: 'middle', bold: true }); T(xb, V + 240, 'BLB', { anchor: 'middle', bold: true });
  }
  // 7. buffers
  {
    const [x0, y0] = card(6, 'hans', 'Buffers and drivers (Hans)', 'wl_buffer × 85, weight_line_buffer × 16, cutb_driver × 34',
      ['wl_buffer, non-inverting: 80 wordline drivers', '(32 WS, 16 DAMEM, 16 + 16 DOMEM) and the', 'WE / SAE buffers (2 in 09, 1 in 10, 2 in 12).',
        'weight_line_buffer: same circuit; drives one', 'DAMEM row\'s weight line (16 transmission gates).',
        'cutb_driver, inverting: the 32 per-row CUTB', 'drivers (CUTB = 1 except the row in PUF_EVAL)', 'and the two active-low PRE_B drivers.'],
      ['first inverter     pch 1u,  nch 500n', 'output inverter    pch 4u,  nch 2u', 'cutb_driver stage 3: pch 4u, nch 2u, 4 fingers', '(fingers split W; total W as listed)']);
    const rows = [[y0 + 120, 'IN', 'WL', 'wl_buffer', 2], [y0 + 210, 'W_IN', 'W_OUT', 'weight_line_buffer', 2], [y0 + 300, 'FBCUT', 'CUTB', 'cutb_driver', 3]];
    for (const [y, a, b, nm, n] of rows) {
      T(x0 + 18, y - 26, nm, { bold: true }); T(x0 + 18, y + 5, a);
      let x = x0 + 80; f.line(x0 + 62, y, x, y);
      const sz = ['1u / 0.5u', '4u / 2u', '4u / 2u ×4f'];
      for (let i = 0; i < n; i++) { f.inv(x, y, { label: sz[i] }); f.line(x + 40, y, x + 90, y); x += 90; }
      T(x + 5, y + 5, b, { bold: true });
    }
  }
  // 8. group mux
  {
    const [x0, y0] = card(7, 'ana', 'AL_1388_final_project/group_mux (Ana)', '128 × grp_mux_bit (8 T) + grp_sel_drv (130 T) = 1154',
      ['grp_mux_bit: two tri-state inverters on one', 'output. S = 0: Y = NOT D0; S = 1: Y = NOT D1.',
        'D0 = DAMEM cols 0–7 (A0), D1 = cols 8–15 (A1),', 'so ccu_in<8k + p> = NOT dout<16k + 8g + p>:', 'the AND of the DAMEM becomes the NAND byte.',
        'grp_sel_drv: std-cell inverter chains make', 'S (4 stages, = grp_sel) and SB (3 stages,', '= NOT grp_sel); each drives all 128 bits.'],
      ['M0, M2  pch 400n  data (gates D0, D1)', 'M1, M3  pch 400n  select (gates S, SB)', 'M4, M5  nch 200n  select (gates SB, S)', 'M6, M7  nch 200n  data (gates D0, D1)', 'chains: INVD1, INVD3, INVD8, INVD24 → S;', '        INVD1, INVD4, INVD24 → SB']);
    const Y1 = y0 + 120, Y2 = y0 + 200;
    T(x0 + 18, Y1 + 5, 'D0', { bold: true }); f.line(x0 + 50, Y1, x0 + 170, Y1); f.inv(x0 + 170, Y1, { en: 'S = 0' });
    T(x0 + 18, Y2 + 5, 'D1', { bold: true }); f.line(x0 + 50, Y2, x0 + 170, Y2); f.inv(x0 + 170, Y2, { en: 'S = 1' });
    f.poly([[x0 + 210, Y1], [x0 + 260, Y1], [x0 + 260, Y2], [x0 + 210, Y2]]); f.node(x0 + 260, (Y1 + Y2) / 2);
    f.line(x0 + 260, (Y1 + Y2) / 2, x0 + 330, (Y1 + Y2) / 2); T(x0 + 335, (Y1 + Y2) / 2 + 5, 'Y = ccu_in bit', { bold: true });
    T(x0 + 190, Y2 + 32, 'p 400n stacks / n 200n stacks', { anchor: 'middle', size: 11.5, fill: '#444' });
    const Y3 = y0 + 300;
    T(x0 + 18, Y3 + 5, 'grp_sel'); f.line(x0 + 70, Y3, x0 + 85, Y3);
    let x = x0 + 85; for (const nm of ['INVD1', 'INVD3', 'INVD8', 'INVD24']) { f.inv(x, Y3); T(x + 14, Y3 + 30, nm, { size: 10, anchor: 'middle', fill: '#444' }); f.line(x + 40, Y3, x + 60, Y3); x += 60; }
    T(x + 4, Y3 + 5, 'S', { bold: true });
    f.poly([[x0 + 78, Y3], [x0 + 78, Y3 + 50], [x0 + 85, Y3 + 50]]); f.node(x0 + 78, Y3);
    x = x0 + 85; for (const nm of ['INVD1', 'INVD4', 'INVD24']) { f.inv(x, Y3 + 50); T(x + 14, Y3 + 80, nm, { size: 10, anchor: 'middle', fill: '#444' }); f.line(x + 40, Y3 + 50, x + 60, Y3 + 50); x += 60; }
    T(x + 4, Y3 + 55, 'SB', { bold: true });
  }
  await f.save('mem_cells');
}

// =====================================================================================
// 4. mem_timeline: what the stimulus runs, and when (times of the 11/22 run, same in the ideal run)
// =====================================================================================
async function figTimeline() {
  const f = new Fig(1900, 580, 'tb_mem_ams test sequence');
  f.text(950, 36, 'tb_mem_ams: the test sequence (one run, 0–13.77 µs, every command checked as it returns)', { size: 25, bold: true, anchor: 'middle' });
  f.text(950, 62, 'periph_ctrl counts clocks, so the ideal and the transistor-level runs issue every command at the same time. CLK = 5 ns, every phase 1 clock.', { size: 14.5, anchor: 'middle' });
  const x0 = 90, px = 125, y = 200, h = 70, X = t => x0 + t * px;
  const COL = { puf: ['#e2d2f5', '#6b3fa0'], err: ['#fde2e2', '#c62828'], ws: ['#dfe6fb', '#1f5fa8'], da: ['#cdeec4', '#2e7d32'], dot: ['#fff1c9', '#9a7200'], dm: ['#ffc06e', '#a25200'] };
  const seg = (a, b, k, title, sub, lab) => {
    f.rect(X(a), y, X(b) - X(a), h, { fill: COL[k][0], stroke: COL[k][1], sw: 1.5 });
    if (lab === 'in') { f.text((X(a) + X(b)) / 2, y + 30, title, { size: 15, bold: true, anchor: 'middle' }); f.text((X(a) + X(b)) / 2, y + 50, sub, { size: 12.5, anchor: 'middle' }); }
    else { const up = lab === 'up', ly = up ? y - 60 : y + h + 40; f.line((X(a) + X(b)) / 2, up ? y : y + h, (X(a) + X(b)) / 2, up ? ly + 24 : ly - 18, { stroke: COL[k][1] }); f.text((X(a) + X(b)) / 2, ly, [title, sub], { size: 13, anchor: 'middle', lh: 16 }); }
  };
  seg(0.04, 2.27, 'puf', 'PUF_EVAL × 32', 'rows 0–31, before anything else (PF_LOCK)', 'in');
  seg(2.28, 2.42, 'err', 'checks', 'row 7 = its PUF bits; 2 error cmds + resets', 'up');
  seg(2.42, 3.70, 'ws', 'WS WRITE × 32', 'weights as bit planes', 'in');
  seg(3.70, 5.29, 'ws', 'WS READ × 32', 'read back, compared', 'in');
  seg(5.30, 5.94, 'da', 'DA WRITE × 16', 'activations', 'up');
  seg(5.94, 12.97, 'dot', '8 dot products (slots 0–7)', 'each: 8 × (WS READ → DA COMPUTE), then 2 × DM WRITE', 'in');
  seg(12.98, 13.77, 'dm', 'DM READ × 16', 'then AMS PASS', 'up');
  // axis
  f.line(X(0), y + h + 6, X(14), y + h + 6, { stroke: '#444' });
  for (let t = 0; t <= 14; t++) { f.line(X(t), y + h + 2, X(t), y + h + 12, { stroke: '#444' }); f.text(X(t), y + h + 28, t + (t === 14 ? ' µs' : ''), { size: 12.5, anchor: 'middle', fill: '#444' }); }
  // zoom of one slot
  const zy = 400, zx = 90, cw = 92;
  f.text(zx, zy - 22, 'One slot (one 32-bit result), about 0.88 µs: the stimulus plays 07 and the CCU', { size: 17, bold: true });
  const cmds = [['WS READ', 'plane 7', 'ws'], ['COMPUTE', 'g', 'da'], ['WS READ', 'plane 6', 'ws'], ['COMPUTE', 'g', 'da'], ['…', '', 'dot'], ['WS READ', 'plane 0', 'ws'], ['COMPUTE', 'g', 'da'], ['DM WRITE', 'row 2s, low', 'dm'], ['DM WRITE', 'row 2s+1, high', 'dm']];
  cmds.forEach(([a, b, k], i) => { const x = zx + i * (cw + 30); f.rect(x, zy, cw + 14, 62, { fill: COL[k][0], stroke: COL[k][1], sw: 1.5, rx: 6 }); f.text(x + (cw + 14) / 2, zy + 26, a, { size: 13.5, bold: true, anchor: 'middle' }); f.text(x + (cw + 14) / 2, zy + 46, b, { size: 12, anchor: 'middle' }); if (i < cmds.length - 1) f.wire([[x + cw + 14, zy + 31], [x + cw + 28, zy + 31]], 'status'); });
  f.text(zx, zy + 100, [
    'WS READ loads one weight bit plane into W_HOLD → weight_lines; DA COMPUTE returns 16 NAND bytes S_q in RET_HOLD.',
    'The stimulus accumulates MSB first: ACC = S_7, then ACC = 2·ACC − S_q, and Y = ACC − 4080; Y must equal the direct sum (mac() in site/model.js).',
    'Y is then written to the DOMEM as two 16-bit halves; after slot 7 all 16 DOMEM rows are read back and compared.'], { size: 14, lh: 21 });
  await f.save('mem_timeline');
}

(async () => {
  const all = { mem_system: figSystem, mem_phases: figPhases, mem_cells: figCells, mem_timeline: figTimeline };
  const pick = process.argv.slice(2);                 // e.g. `node render.cjs mem_timeline`; none = all
  for (const [name, fn] of Object.entries(all)) if (!pick.length || pick.includes(name)) await fn();
})();
