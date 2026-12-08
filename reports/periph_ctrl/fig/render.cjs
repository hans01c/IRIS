// render.cjs - explanation diagrams for B08 periph_ctrl (reports/periph_ctrl/README.md).
// States, CTRL_Q and ports from rtl/periph_ctrl.v; periphery counts from reports/tb_mem_ams/mem_dump.txt.
// Design drafts for explanation, not verified circuits.
//
//   node render.cjs      (needs sharp; set CIM_NODE_MODULES to a node_modules folder that has it)
// Writes periph_overview and periph_fsm (.svg and .png) next to this file.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const sharp = require(process.env.CIM_NODE_MODULES ? path.join(process.env.CIM_NODE_MODULES, 'sharp') : 'sharp');

const C = { data: '#008000', address: '#004dff', control: '#d00000', status: '#111111', grey: '#888888' };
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
    this.a.push(`<text xml:space="preserve" x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="${o.bold ? 700 : 400}"${o.italic ? ' font-style="italic"' : ''} text-anchor="${o.anchor || 'start'}" fill="${o.fill || '#111'}"${halo}>` +
      ls.map((s, i) => `<tspan x="${x}" dy="${i ? lh : 0}">${esc(s === '' ? ' ' : s)}</tspan>`).join('') + '</text>');
  }
  rect(x, y, w, h, o = {}) {
    this.a.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.rx || 0}" fill="${o.fill || 'none'}" stroke="${o.stroke || '#111'}" stroke-width="${o.sw === undefined ? 2 : o.sw}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}/>`);
  }
  box(x, y, w, h, title, lines = [], o = {}) {
    const who = o.who || 'hans', ts = o.ts || 15, ls = o.ls || 13.5;
    this.rect(x, y, w, h, { fill: o.fill || FILL[who], stroke: o.stroke || EDGE[who], rx: o.rx });
    this.text(x + 8, y + ts + 5, title, { size: ts, bold: true });
    if (lines.length) this.text(x + 8, y + ts + 6 + Math.round(ls * 1.32), lines, { size: ls, lh: Math.round(ls * 1.32) });
    if (o.reg) this.a.push(`<path d="M${x + w - 26} ${y + h}l8 -11l8 11" fill="white" stroke="#111" stroke-width="1.5"/>`);
  }
  wire(pts, k = 'data', o = {}) {
    this.a.push(`<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="${C[k]}" stroke-width="${o.sw || 2.2}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''} stroke-linejoin="round"${o.noarrow ? '' : ` marker-end="url(#m_${k})"`}/>`);
    if (o.label) this.text(o.at[0], o.at[1], o.label, { size: o.size || 12.5, fill: C[k], halo: true, anchor: o.anchor || 'start', lh: 15, bold: o.bold });
  }
  line(x1, y1, x2, y2, o = {}) {
    this.a.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${o.stroke || '#111'}" stroke-width="${o.sw || 1.6}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''} stroke-linecap="round"/>`);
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
// 1. periph_overview: the digital half, the custom half, and the three memories
// =====================================================================================
async function figOverview() {
  const f = new Fig(1840, 1000, 'B08 overview');
  f.text(920, 36, 'B08: one command from 07 → a timed sequence of wordlines and enables → three memories', { size: 25, bold: true, anchor: 'middle' });
  f.text(920, 62, 'Left of the dashed line: digital RTL, synthesized into digital_top. Right: custom circuits, drawn by hand next to each array. Counts from tb_mem_ams (mem_dump.txt).', { size: 14.5, anchor: 'middle' });

  f.rect(260, 85, 610, 860, { fill: '#f3f6fd', stroke: '#4060a0', dash: '8 5' });
  f.text(272, 935, 'DIGITAL: rtl/periph_ctrl.v (2,490 µm², 164 flip-flops at 5 ns)', { size: 14.5, bold: true, fill: '#4060a0' });
  f.rect(890, 85, 520, 860, { fill: '#fff7ea', stroke: '#a25200', dash: '8 5' });
  f.text(902, 935, 'CUSTOM PERIPHERY: final_project_lib', { size: 14.5, bold: true, fill: '#a25200' });

  // 07
  f.box(20, 140, 200, 360, '07 CIM interface', ['(Ana)', '', 'offers one command:', 'm_target, m_op,', 'm_addr', '', 'holds it until the', 'next command', '', 'takes the response', 'only while', 'm_quiescent = 1'], { who: 'ana' });
  f.box(20, 560, 200, 120, 'm_wdata[15:0]', ['write data, wired', 'straight to all 48', 'write drivers'], { who: 'ana' });

  // periph_ctrl internals
  f.box(285, 115, 250, 150, 'Command decode', ['7 legal commands', 'illegal → error, HALT', 'PF_LOCK: PUF_EVAL only', 'before any other command', 'W_VALID: weights loaded'], { who: 'rtl', ls: 13 });
  f.box(285, 285, 250, 200, 'Phase FSM', ['PH_STATE (15 states)', 'PH_COUNT (CW = 4 bits)', '', 'each phase lasts the', 'clocks in T_WS_RD, T_DM_WR,', '… (1 clock each now)', '', 'see periph_fsm.png'], { who: 'rtl', ls: 13, reg: true });
  f.box(285, 505, 250, 130, 'CTRL_Q[8:0]', ['registered, glitch-free:', 'PRE WDRV WWL RWL SAE', 'EVAL CAP FBCUT PEVAL', 'all 0 in reset or scan'], { who: 'rtl', ls: 13, reg: true });
  f.box(565, 115, 285, 520, 'Output gating + row decode', ['control = CTRL_Q bit', '   AND target array', '   AND one-hot row', '   (1 << m_addr)', '', 'Weight SRAM:', '  ws_wl[31:0], ws_fbcut[31:0]', '  ws_pre, ws_wdrv_en, ws_sae', '  puf_eval', '', 'DAMEM:', '  da_wwl[15:0], da_wdrv_en', '  weight_lines[15:0], grp_sel', '', 'DOMEM:', '  dm_wwl[15:0], dm_rwl[15:0]', '  dm_wdrv_en, dm_pre, dm_sae', '', 'one array active at a time'], { who: 'rtl', ls: 13 });
  f.box(285, 690, 250, 110, 'W_HOLD[15:0]', ['+ W_VALID', 'a WS READ (weight row)', '→ weight_lines'], { who: 'rtl', ls: 13, reg: true });
  f.box(565, 690, 285, 110, 'RET_HOLD[127:0]', ['PUF bits, 16 NAND bytes', 'or one DOMEM row', 'loaded at end of CAPTURE'], { who: 'rtl', ls: 13, reg: true });
  f.box(285, 830, 565, 85, 'm_rdata[127:0] mux', ['WS READ: W_HOLD · PUF / COMPUTE / DM READ: RET_HOLD · write or error: 0'], { who: 'rtl', ls: 13 });
  f.wire([[410, 265], [410, 285]], 'control'); f.wire([[410, 485], [410, 505]], 'control'); f.wire([[535, 570], [565, 570]], 'control');
  f.wire([[410, 800], [410, 830]], 'data'); f.wire([[707, 800], [707, 830]], 'data');

  // 07 <-> periph_ctrl
  f.wire([[220, 200], [285, 200]], 'address', { label: 'command', at: [224, 192] });
  f.wire([[285, 870], [240, 870], [240, 470], [220, 470]], 'data', { label: 'm_rdata', at: [234, 852], anchor: 'end' });
  f.wire([[285, 240], [220, 240]], 'status', { label: 'm_rsp_*', at: [226, 262] });

  // custom periphery per array
  const grp = (y, h, title, lines, who) => f.box(905, y, 290, h, title, lines, { ls: 13 });
  grp(115, 260, 'for 09 Weight SRAM (Alex)', ['wl_buffer × 32  (WL)', 'cutb_driver × 32  (CUTB per row)', 'write_driver × 16', 'puf_pulldown × 16  (BL = BLB = 0)', 'bl_precharge × 16', 'sense_amp × 16', 'cutb_driver: PRE_B,', 'wl_buffer: WE, SAE, PEVAL']);
  grp(400, 175, 'for 10 DAMEM (Irene)', ['wl_buffer × 16  (write WL)', 'weight_line_buffer × 16', 'write_driver × 16', 'wl_buffer: WE', '(no precharge, no sense amp)']);
  grp(600, 215, 'for 12 DOMEM (Hans)', ['wl_buffer × 16  (port A WL)', 'wl_buffer × 16  (port B WL)', 'write_driver × 16  (port A)', 'bl_precharge × 16  (port B)', 'sense_amp × 16  (port B)', 'cutb_driver: PRE_B,', 'wl_buffer: WE, SAE']);
  f.text(905, 850, ['No decoder here: the wordlines arrive', 'one-hot, so each WL driver is a buffer.', 'Pitch-matched to the cell rows and', 'columns of each array.'], { size: 13.5, lh: 18, fill: '#333' });

  f.wire([[850, 245], [905, 245]], 'control'); f.wire([[850, 490], [905, 490]], 'control'); f.wire([[850, 620], [905, 620]], 'control');
  // memories
  f.box(1440, 115, 380, 260, '09 Weight SRAM 32 × 16', ['fbc8t (8T with feedback cut)', 'stores the S8 weights as bit planes', 'power-up: SRAM PUF (128-bit key)', '', 'read → ws_sensed[15:0]'], { who: 'alex' });
  f.box(1440, 400, 380, 175, '10 DAMEM 16 × 16 + Group MUX', ['damem9t_cell: Q AND weight', 'Group MUX (Ana): 16 NAND bytes', 'static: no clock, no sense amp', '→ ccu_in[127:0]'], { who: 'irene' });
  f.box(1440, 600, 380, 215, '12 DOMEM 16 × 16', ['domem8t_cell, dual-port 8T', 'port A writes, port B reads', 'stores the 8 raw 32-bit results', '', 'read → dm_sensed[15:0]'], { who: 'hans' });
  f.wire([[1195, 245], [1440, 245]], 'control', { label: 'WL, CUTB, BL / BLB', at: [1205, 237] });
  f.wire([[1195, 490], [1440, 490]], 'control', { label: 'WL, weight lines, BL / BLB', at: [1205, 482] });
  f.wire([[1195, 700], [1440, 700]], 'control', { label: 'WL_A, WL_B, BL pairs', at: [1205, 692] });
  // data back
  f.wire([[1630, 375], [1630, 388], [870, 388], [870, 730], [850, 730]], 'data', { label: 'ws_sensed → W_HOLD (or RET_HOLD for PUF)', at: [1000, 384] });
  f.wire([[1630, 575], [1630, 588], [880, 588], [880, 760], [850, 760]], 'data', { label: 'ccu_in → RET_HOLD', at: [1000, 584] });
  f.wire([[1630, 815], [1630, 830], [886, 830], [886, 785], [850, 785]], 'data', { label: 'dm_sensed → RET_HOLD', at: [1000, 826] });
  f.wire([[120, 680], [120, 960], [1220, 960], [1220, 330], [1195, 330]], 'data', { label: 'm_wdata → DIN of every write driver (periph_ctrl only enables them)', at: [300, 976] });
  f.wire([[1220, 540], [1195, 540]], 'data'); f.wire([[1220, 760], [1195, 760]], 'data');
  await f.save('periph_overview');
}

// =====================================================================================
// 2. periph_fsm: the phase state machine with the controls on in each state
// =====================================================================================
async function figFsm() {
  const f = new Fig(1800, 1000, 'periph_ctrl FSM');
  const K = { R: '#1f5fa8', W: '#d9822b', C: '#2e7d32', P: '#6b3fa0', ok: '#2e7d32', err: '#c62828', ink: '#1d2433' };
  f.text(900, 46, 'periph_ctrl phase FSM: one state per phase, what is on in each', { size: 32, bold: true, anchor: 'middle' });
  // legend: colored op letters
  const leg = [['R', 'read (WS, DM)'], ['W', 'write (WS, DA, DM)'], ['C', 'DA compute'], ['P', 'PUF_EVAL']];
  let lx = 250;
  for (const [k, t] of leg) { f.text(lx, 86, k, { size: 21, bold: true, fill: K[k] }); const lw = k === 'W' ? 26 : 20; f.text(lx + lw, 86, '= ' + t, { size: 21 }); lx += lw + (t.length + 2) * 10.5 + 40; }
  f.text(lx, 86, '·  each phase lasts T_* clocks (1 now)', { size: 21, fill: '#444' });

  const BW = 164, BH = 160, X = i => 26 + i * 198, y1 = 120, y2 = 400, y3 = 760;
  const st = (col, y, name, code, lines, kind) => {
    const fill = { main: '#eef3fb', puf: '#f1e6fb', idle: '#ececec', err: '#fde2e2', resp: '#e4f5d4' }[kind];
    const edge = { main: '#4060a0', puf: '#6b3fa0', idle: '#555', err: '#c62828', resp: '#2e7d32' }[kind];
    const x = X(col);
    f.rect(x, y, BW, BH, { fill, stroke: edge, rx: 14, sw: 3 });
    f.text(x + BW / 2, y + 32, name, { size: 22, bold: true, anchor: 'middle', fill: K.ink });
    f.text(x + BW / 2, y + 54, 'state ' + code, { size: 14, anchor: 'middle', fill: '#777' });
    lines.forEach((l, i) => {                       // "R P: RWL" -> colored op letters, then the rest
      const m = /^([RWCP ]+): (.*)$/.exec(l), yy = y + 84 + i * 23;
      if (!m) { f.text(x + 12, yy, l, { size: 17, fill: K.ink }); return; }
      let xx = x + 12;
      for (const ch of m[1].split(' ')) { f.text(xx, yy, ch, { size: 17, bold: true, fill: K[ch] }); xx += ch === 'W' ? 18 : 14; }
      f.text(xx - 2, yy, ': ' + m[2], { size: 17, fill: K.ink });
    });
  };
  st(0, y1, 'BOOT', 0, ['after reset'], 'idle');
  st(0, y2, 'IDLE', 1, ['ready for a', 'command', 'all off'], 'idle');
  st(1, y1, 'PF_CUT', 11, ['P: cut row r', 'feedback', '(CUTB = 0)'], 'puf');
  st(2, y1, 'PF_EVAL', 12, ['P: cut + WL on', 'BL = BLB = 0'], 'puf');
  st(3, y1, 'PF_HOLD', 13, ['P: WL off', '(still cut)'], 'puf');
  st(4, y1, 'PF_JOIN', 14, ['all off: loop', 'rejoins, cell', 'falls to its bit'], 'puf');
  st(1, y2, 'PREP', 2, ['R C P: PRE', 'W: WDRV'], 'main');
  st(2, y2, 'GAP', 3, ['R C P: off', 'W: WDRV', '(PRE, WL apart)'], 'main');
  st(3, y2, 'ACCESS', 4, ['R P: RWL', 'W: WDRV + WWL', 'C: EVAL'], 'main');
  st(4, y2, 'SENSE', 5, ['R P: RWL + SAE', 'C: EVAL'], 'main');
  st(5, y2, 'CAPTURE', 6, ['as SENSE', '+ latch the', 'result'], 'main');
  st(6, y2, 'RELEASE', 7, ['W: WDRV (data', 'held, WL off)', 'R C P: off'], 'main');
  st(7, y2, 'RECOVER', 8, ['all off', '(settle)'], 'main');
  st(8, y2, 'RESP', 9, ['m_rsp_valid = 1', 'wait for 07'], 'resp');
  st(8, y3, 'HALT', 10, ['stop until', 'RST_N'], 'err');

  const o = { sw: 3 }, ym = y2 + BH / 2, cx = i => X(i) + BW / 2;
  // main chain
  for (let i = 0; i < 8; i++) f.wire([[X(i) + BW, ym], [X(i + 1) - 3, ym]], 'status', o);
  // BOOT -> IDLE
  f.wire([[X(0) + 40, y1 + BH], [X(0) + 40, y2 - 3]], 'status', o);
  // IDLE -> PF_CUT (PUF_EVAL)
  const gx = X(0) + BW + 17;
  f.wire([[X(0) + BW, y2 + 30], [gx, y2 + 30], [gx, y1 + BH / 2], [X(1) - 3, y1 + BH / 2]], 'status', o);
  f.text(gx - 8, 350, 'PUF_EVAL', { size: 18, bold: true, fill: K.P, anchor: 'end', halo: true });
  // PUF chain, then a normal read
  for (let i = 1; i < 4; i++) f.wire([[X(i) + BW, y1 + BH / 2], [X(i + 1) - 3, y1 + BH / 2]], 'status', o);
  const yj = (y1 + BH + y2) / 2;
  f.wire([[cx(4), y1 + BH], [cx(4), yj], [cx(1), yj], [cx(1), y2 - 3]], 'status', o);
  f.text(cx(2) + 10, yj - 10, 'then a normal read of row r', { size: 18, bold: true, fill: K.P, halo: true });
  // write skips SENSE and CAPTURE
  const ys = y2 + BH + 45;
  f.wire([[cx(3), y2 + BH], [cx(3), ys], [cx(6), ys], [cx(6), y2 + BH + 3]], 'status', o);
  f.text(cx(4) + 10, ys - 10, 'W: skips SENSE and CAPTURE', { size: 18, bold: true, fill: K.W, halo: true });
  // RESP -> IDLE when 07 takes the response
  const yg = ys + 50;
  f.wire([[cx(8) - 50, y2 + BH], [cx(8) - 50, yg], [cx(0) + 40, yg], [cx(0) + 40, y2 + BH + 3]], 'data', o);
  f.text(cx(1), yg - 10, '07 takes the response → back to IDLE', { size: 18, bold: true, fill: K.ok, halo: true });
  // error: IDLE -> RESP (error = 1) -> HALT
  const ye = yg + 60;
  f.wire([[cx(0) - 40, y2 + BH], [cx(0) - 40, ye], [cx(8), ye], [cx(8), y2 + BH + 3]], 'control', { sw: 3, dash: '10 7' });
  f.text(cx(0) - 30, ye + 30, ['error: illegal command, COMPUTE before a weight row is loaded, or PUF_EVAL after PF_LOCK', '→ no array touched, RESP with m_rsp_error = 1, then HALT'], { size: 18, bold: true, fill: K.err, lh: 25 });
  f.wire([[cx(8) + 50, y2 + BH], [cx(8) + 50, y3 - 3]], 'control', { sw: 3, dash: '10 7' });
  f.text(X(8) - 14, y3 + 40, ['after an error', 'response'], { size: 18, bold: true, fill: K.err, anchor: 'end', lh: 24 });
  await f.save('periph_fsm');
}

(async () => { await figOverview(); await figFsm(); })();
