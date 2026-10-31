// Run: node docs/architecture/cim-workflow/cim-workflow.cjs
// Block diagram of the whole chip as a data flow (security version): what goes where, in which step.
// Not a floor plan: positions follow the flow, not the layout.
// Transparent background: text outside the boxes uses mid-tone colours so it reads on light and dark pages.
const fs = require('node:fs'), path = require('node:path');
const sharp = require(process.env.CIM_NODE_MODULES ? path.join(process.env.CIM_NODE_MODULES, 'sharp') : 'sharp');

const W = 1600, H = 980;
const C = { data: '#22a05a', ctrl: '#3d7bd9', ink: '#243746', muted: '#5b6770', head: '#5f7183', out: '#7c8a98', chip: '#8b6fd6' };
const OWN = {
  irene: ['#f8e0cf', '#b85418'], alex: ['#f8edcb', '#946b08'], ana: ['#d6ede0', '#1f7a54'],
  hans: ['#e7e0f6', '#6a4db3'], jiawei: ['#d8e5f6', '#2a60aa'], mix: ['#eeeeee', '#64748b'],
};
const a = [];
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
function txt(x, y, s, size = 17, bold = false, color = C.ink, anchor = 'start') {
  a.push(`<text x="${x}" y="${y}" font-family="Arial,Helvetica,sans-serif" font-size="${size}" font-weight="${bold ? 700 : 400}" fill="${color}" text-anchor="${anchor}">${esc(s)}</text>`);
}
// box: centred title + lines; throws if the text does not fit
function box(x, y, w, h, title, lines, owner) {
  const [f, c] = OWN[owner];
  a.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${f}" stroke="${c}" stroke-width="2.5"/>`);
  const n = 1 + lines.length, lh = 24, top = y + h / 2 - (n * lh) / 2 + 18;
  txt(x + w / 2, top, title, 20, true, c, 'middle');
  lines.forEach((s, i) => txt(x + w / 2, top + lh * (i + 1), s, 17, false, C.ink, 'middle'));
  if (n * lh > h - 10) throw Error('Text overflow: ' + title);
  return { x, y, w, h, cx: x + w / 2, cy: y + h / 2, r: x + w, b: y + h };
}
function arrow(pts, kind = 'data', label = '', lx = 0, ly = 0, anchor = 'middle') {
  a.push(`<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="${C[kind]}" stroke-width="3" stroke-linejoin="round"${kind === 'ctrl' ? ' stroke-dasharray="9 6"' : ''} marker-end="url(#${kind})"/>`);
  if (label) txt(lx, ly, label, 17, true, C[kind], anchor);
}
function step(x, y, n) {
  a.push(`<circle cx="${x}" cy="${y}" r="15" fill="${C.head}"/>`);
  txt(x, y + 6, String(n), 17, true, '#ffffff', 'middle');
}

a.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><title>CIM accelerator block diagram (data flow)</title><defs>`);
for (const k of ['data', 'ctrl']) a.push(`<marker id="${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10Z" fill="${C[k]}"/></marker>`);
a.push('</defs>');
txt(30, 46, 'CIM accelerator — block diagram (data flow, with security)', 30, true, C.head);
txt(30, 78, 'One job: A[2][16] · W[4][16] → 8 results · U8 activations × S8 weights → S32 · number on an arrow = bits', 18, false, C.out);

// off-chip host and the chip edge
const host = { x: 20, y: 125, w: 170, h: 725 };
a.push(`<rect x="${host.x}" y="${host.y}" width="${host.w}" height="${host.h}" rx="8" fill="#ffffff" stroke="${C.muted}" stroke-width="2.5"/>`);
txt(host.x + host.w / 2, host.y + 34, 'Host', 22, true, C.ink, 'middle');
txt(host.x + host.w / 2, host.y + 60, 'PC or FPGA', 17, false, C.muted, 'middle');
a.push(`<rect x="215" y="100" width="1365" height="790" rx="14" fill="none" stroke="${C.chip}" stroke-width="2.5" stroke-dasharray="12 7"/>`);
txt(235, 880, 'Chip · 15 Padframe (Hans): pads, CLK, RST_N, TEST_SCAN', 17, true, C.chip);

// 01 serial: the only way in and out
const ser = box(240, 125, 160, 725, '01 Serial', ['CLK, CS_N,', 'MOSI, MISO', '', '6-byte command', '5-byte reply', '96 clocks'], 'jiawei');
arrow([[host.x + host.w, 225], [ser.x, 225]], 'data', 'MOSI', host.x + host.w - 8, 217, 'end');
arrow([[ser.x, 760], [host.x + host.w, 760]], 'data', 'MISO', host.x + host.w - 8, 752, 'end');

// control bar
const ctl = { x: 430, y: 125, w: 1125, h: 60 };
a.push(`<rect x="${ctl.x}" y="${ctl.y}" width="${ctl.w}" height="${ctl.h}" rx="8" fill="${OWN.jiawei[0]}" stroke="${OWN.jiawei[1]}" stroke-width="2.5"/>`);
txt(ctl.x + 18, ctl.y + 37, 'Control', 20, true, OWN.jiawei[1]);
txt(ctl.x + 110, ctl.y + 37, '02 Config / status  ·  03 Controller (25-state FSM)  ·  04 AGU (addresses)  ·  07 CIM interface (one memory transaction at a time)', 17);
arrow([[ser.r, 155], [ctl.x, 155]], 'ctrl');

// row 1: PUF; row 2: weights and compute; row 3: inputs and DOMEM; row 4: output
const r2y = 395, r2h = 120;
const puf = box(480, 230, 170, 116, 'PUF → key', ['majority vote,', 'ECC, KDF', 'at power-up'], 'alex');
const asc = box(480, r2y, 170, r2h, 'ASCON', ['AEAD128 decrypt', '+ tag check', 'bad tag → clear'], 'alex');
const ws = box(690, r2y, 170, r2h, '09 Weight SRAM', ['32 × 16, 8T', '4 ch × 16 S8'], 'alex');
const wl = box(890, r2y, 100, r2h, '08 WL', ['driver', 'W_HOLD16'], 'mix');
const da = box(1025, r2y, 160, r2h, '10 DAMEM', ['16 × 16, 9T', 'stores 2 inputs', 'NAND with W bit'], 'irene');
const mux = box(1225, r2y, 110, r2h, 'Group', ['MUX', '256 → 128'], 'mix');
const ccu = box(1375, r2y, 180, r2h, '11 CCU', ['adder tree 16 × 8b', 'A = 2A − S', 'out: A − 4080'], 'ana');
const ib = box(480, 600, 170, 120, '05 Input buffer', ['2 × 32 bytes', 'ping-pong'], 'jiawei');
const fm = box(690, 600, 170, 120, '06 Formatter', ['row k =', '{A[1,k], A[0,k]}'], 'jiawei');
const dm = box(1375, 600, 180, 120, '12 DOMEM', ['16 × 16, 8T', '8 results × S32'], 'hans');
const pp = box(1375, 762, 180, 100, '13 Post-process', ['bias, ReLU,', 'shift → U8'], 'jiawei');
const ob = box(1120, 762, 190, 100, '14 Output buffer', ['8 × U8'], 'jiawei');

// step 0: key at power-up
arrow([[ser.r, 288], [puf.x, 288]], 'data', '16', 440, 312);
arrow([[ws.x + 85, ws.y], [ws.x + 85, 288], [puf.r, 288]], 'data', 'power-up bits', 712, 278, 'start');
arrow([[puf.cx, puf.b], [asc.cx, asc.y]], 'data', 'key 128', puf.cx + 10, 376, 'start');
// step 1: encrypted weights
arrow([[ser.r, asc.cy], [asc.x, asc.cy]], 'data', '128', 440, asc.cy + 24);
arrow([[asc.r, asc.cy], [ws.x, asc.cy]], 'data', '16', 670, asc.cy - 10);
// step 3: compute
arrow([[ws.r, ws.cy], [wl.x, ws.cy]], 'data', '16', 875, ws.cy - 10);
arrow([[wl.r, wl.cy], [da.x, wl.cy]], 'data', '16', 1007, wl.cy - 10);
arrow([[da.r, da.cy], [mux.x, da.cy]], 'data', '256', 1205, da.cy - 10);
arrow([[mux.r, mux.cy], [ccu.x, mux.cy]], 'data', '128', 1355, mux.cy - 10);
// step 2: inputs
arrow([[ser.r, ib.cy], [ib.x, ib.cy]], 'data', '8', 440, ib.cy + 24);
arrow([[ib.r, ib.cy], [fm.x, ib.cy]], 'data', '8', 670, ib.cy - 10);
arrow([[fm.r, fm.cy], [da.cx, fm.cy], [da.cx, da.b]], 'data', 'activation row 16', da.cx + 10, fm.cy - 30, 'start');
// step 4: results out
arrow([[ccu.cx, ccu.b], [ccu.cx, dm.y]], 'data', '32 (2 × 16 writes)', ccu.cx - 10, 562, 'end');
arrow([[dm.cx, dm.b], [dm.cx, pp.y]], 'data', '32', dm.cx + 10, 746, 'start');
arrow([[pp.x, pp.cy], [ob.r, pp.cy]], 'data', '8', 1340, pp.cy - 10);
arrow([[ob.x, ob.cy], [ser.r, ob.cy]], 'data', '8 × 8', 760, ob.cy - 10);
// control reaches every block (three drawn)
for (const x of [wl.cx, da.cx + 40, ccu.cx]) arrow([[x, ctl.y + ctl.h], [x, r2y]], 'ctrl');
txt(da.cx + 50, 300, 'control (dashed) goes to every block', 17, false, C.ctrl, 'start');

// step badges
step(440, 262, 0); step(440, asc.cy - 26, 1); step(440, ib.cy - 26, 2); step(1205, da.cy + 30, 3); step(440, ob.cy - 26, 4);

// host side: what the host sends in each step
const hs = [[288, 0, ['helper data']], [asc.cy, 1, ['encrypted', 'weights + tag']], [ib.cy, 2, ['inputs,', 'START']], [ob.cy, 4, ['READ_OUT']]];
for (const [y, n, ls] of hs) {
  step(host.x + 26, y - 6, n);
  ls.forEach((s, i) => txt(host.x + 48, y + i * 21, s, 17));
}

// legends
txt(30, 925, 'Steps: 0 key at power-up · 1 load encrypted weights · 2 load inputs + START · 3 compute (8 planes per result, 8 results per job) · 4 post-process + READ_OUT', 17, false, C.out);
let lx = 30;
txt(lx, 957, 'Solid = data · dashed = control · colour = owner:', 17, false, C.out); lx += 395;
for (const [k, name] of [['alex', 'Alex'], ['irene', 'Irene'], ['ana', 'Ana'], ['hans', 'Hans'], ['jiawei', 'Jiawei'], ['mix', 'shared']]) {
  a.push(`<rect x="${lx}" y="942" width="22" height="18" rx="3" fill="${OWN[k][0]}" stroke="${OWN[k][1]}" stroke-width="2"/>`);
  txt(lx + 30, 957, name, 17, true, C.out); lx += 40 + name.length * 10 + 20;
}

a.push('</svg>');
const svg = a.join('\n');
fs.writeFileSync(path.join(__dirname, 'cim-workflow.svg'), svg);
sharp(Buffer.from(svg)).png().toFile(path.join(__dirname, 'cim-workflow.png'))
  .then(() => console.log('Rendered cim-workflow.svg and cim-workflow.png'))
  .catch(e => { console.error(e); process.exitCode = 1; });
