// render.cjs - overview figures for the top-level README.
//   iris_dataflow  how weights, activations and results move through the chip
//   iris_mac       one dot product, bit-plane by bit-plane, with the numbers of a real run
// Block names and widths follow docs/cim-chip-guide/blocks/*.js; the arithmetic is mac() in
// docs/cim-chip-guide/site/model.js; the example numbers are output slot 0 (channel 0, activation
// vector 0) of the whole-chip test tb_chip_top in tb/full_chip/ams (Y = 37552). Explanation
// drawings, not circuits.
//
//   node render.cjs
// Writes <name>.svg and <name>.png next to this file. PNG: sharp if it can be loaded (set
// CIM_NODE_MODULES to a node_modules folder that has it), otherwise headless Chrome or Edge.
'use strict';
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { execFileSync } = require('node:child_process');

const FONT = 'Arial,Helvetica,sans-serif';
const INK = '#1f2328', MUTED = '#57606a', NAVY = '#1f3864', RED = '#c62828';
// One colour per function, as in the area/power tables of the README.
const CAT = {
  control:  { edge: '#595959', fill: '#f0f0f0', name: 'Control (standard cells)' },
  security: { edge: '#2e75b6', fill: '#deebf7', name: 'Security (standard cells)' },
  compute:  { edge: '#2e8b57', fill: '#e2f0d9', name: 'Compute' },
  memory:   { edge: '#c55a11', fill: '#fbe5d6', name: 'Custom memory macro' },
};
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

class Fig {
  constructor(w, h, title) {
    this.w = w; this.h = h;
    this.a = [`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><title>${esc(title)}</title><defs>`];
    for (const [k, c] of Object.entries({ ink: INK, red: RED, sec: CAT.security.edge, mem: CAT.memory.edge, cmp: CAT.compute.edge }))
      this.a.push(`<marker id="m_${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="${c}"/></marker>`);
    this.a.push(`</defs><rect width="${w}" height="${h}" fill="white"/>`);
  }
  text(x, y, lines, o = {}) {
    const size = o.size || 15, lh = o.lh || Math.round(size * 1.3), ls = Array.isArray(lines) ? lines : [lines];
    const anchor = o.anchor || 'start';
    const halo = o.halo ? ' stroke="white" stroke-width="5" stroke-linejoin="round" paint-order="stroke"' : '';
    ls.forEach((l, i) => this.a.push(`<text xml:space="preserve" x="${x}" y="${y + i * lh}" font-family="${FONT}" font-size="${size}" font-weight="${o.bold ? 700 : 400}" fill="${o.color || INK}" text-anchor="${anchor}"${halo}>${l}</text>`));
  }
  rect(x, y, w, h, o = {}) {
    this.a.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.rx ?? 8}" fill="${o.fill || 'none'}" stroke="${o.stroke || INK}" stroke-width="${o.sw || 2}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}/>`);
  }
  // A block: bold title and up to two grey lines under it, centred.
  box(x, y, w, h, cat, title, sub = []) {
    const c = CAT[cat];
    this.rect(x, y, w, h, { fill: c.fill, stroke: c.edge, sw: 2.2 });
    const subs = Array.isArray(sub) ? sub : [sub];
    const total = 19 + subs.length * 18, y0 = y + (h - total) / 2 + 15;
    this.text(x + w / 2, y0, title, { size: 16.5, bold: true, anchor: 'middle' });
    subs.forEach((s, i) => this.text(x + w / 2, y0 + 21 + i * 18, s, { size: 14, color: MUTED, anchor: 'middle' }));
  }
  arrow(pts, o = {}) {
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join(' ');
    this.a.push(`<path d="${d}" fill="none" stroke="${o.color || INK}" stroke-width="${o.sw || 2.2}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''} marker-end="url(#m_${o.m || 'ink'})"${o.both ? ` marker-start="url(#m_${o.m || 'ink'})"` : ''}/>`);
  }
  label(x, y, s, o = {}) { this.text(x, y, s, Object.assign({ size: 14, halo: true }, o)); }
  legend(x, y, cats) {
    let cx = x;
    for (const k of cats) {
      const c = CAT[k];
      this.rect(cx, y - 13, 22, 16, { fill: c.fill, stroke: c.edge, sw: 2, rx: 3 });
      this.text(cx + 30, y, c.name, { size: 14, color: MUTED });
      cx += 56 + c.name.length * 7.6;
    }
  }
  svg() { return this.a.join('\n') + '\n</svg>\n'; }
}

// ---------------------------------------------------------------------------------------------
function figDataflow() {
  const f = new Fig(1000, 600, 'IRIS data flow');
  f.text(30, 38, 'How data moves through IRIS', { size: 22, bold: true, color: NAVY });
  f.text(30, 64, 'Weights arrive encrypted and are checked on chip. Activations stream in and results stream out.', { size: 15, color: MUTED });

  // Host and the serial interface
  f.rect(30, 95, 130, 440, { stroke: '#8c959f', dash: '7 5', sw: 2 });
  f.text(95, 124, 'Host', { size: 18, bold: true, anchor: 'middle' });
  f.text(95, 147, '(PC / FPGA)', { size: 13.5, color: MUTED, anchor: 'middle' });
  f.text(95, 182, ['encrypted', 'weights + tag'], { size: 14, anchor: 'middle', lh: 18 });
  f.text(95, 352, 'activations', { size: 14, anchor: 'middle' });
  f.text(95, 465, 'results', { size: 14, anchor: 'middle' });
  f.rect(200, 95, 120, 440, { fill: CAT.control.fill, stroke: CAT.control.edge, sw: 2.2 });
  f.text(260, 128, ['Serial', 'interface'], { size: 16.5, bold: true, anchor: 'middle', lh: 21 });
  f.text(260, 178, ['registers,', 'controller,', 'address', 'generator'], { size: 14, color: MUTED, anchor: 'middle', lh: 19 });
  f.text(260, 505, ['7 signal', 'pins'], { size: 13.5, color: MUTED, anchor: 'middle', lh: 17 });
  f.arrow([[160, 205], [198, 205]]);
  f.arrow([[160, 360], [198, 360]]);
  f.arrow([[200, 472], [162, 472]]);

  // Security lane
  f.box(360, 105, 200, 76, 'security', 'Ascon-AEAD128', 'decrypt + check tag');
  f.box(650, 105, 320, 76, 'memory', 'Weight SRAM 32 × 16', '8T feedback-cut cells, also the PUF');
  f.box(360, 225, 200, 76, 'security', 'PUF key recovery', 'mask · 7× vote · 3× code');
  f.arrow([[320, 143], [358, 143]], { m: 'sec', color: CAT.security.edge });
  f.arrow([[560, 143], [648, 143]], { m: 'sec', color: CAT.security.edge });
  f.label(604, 132, 'weights', { anchor: 'middle', size: 13.5 });
  f.arrow([[665, 181], [665, 263], [562, 263]], { m: 'mem', color: CAT.memory.edge, dash: '6 4' });
  f.label(657, 226, 'power-up read', { size: 13.5, anchor: 'end' });
  f.arrow([[460, 225], [460, 183]], { m: 'sec', color: CAT.security.edge });
  f.label(468, 210, '128-bit key', { size: 13.5 });
  f.text(734, 210, ['tag fails → weights cleared,', 'nothing is computed'], { size: 13.5, color: RED, lh: 17 });

  // Compute lane: left to right, then back
  f.box(360, 345, 170, 76, 'control', 'Input buffer', 'and row formatter');
  f.box(575, 345, 175, 76, 'compute', 'DAMEM 16 × 16', '9T cells: x AND w');
  f.box(795, 345, 175, 76, 'compute', 'Group MUX', '128 × 2:1, inverting');
  f.box(795, 470, 175, 76, 'compute', 'CCU', 'adder tree + accumulator');
  f.box(575, 470, 175, 76, 'memory', 'DOMEM 16 × 16', '32-bit results');
  f.box(360, 470, 170, 76, 'control', 'Post-processing', 'bias · ReLU · shift · clip');
  f.arrow([[320, 383], [358, 383]]);
  f.arrow([[530, 383], [573, 383]], { m: 'cmp', color: CAT.compute.edge });
  f.arrow([[750, 383], [793, 383]], { m: 'cmp', color: CAT.compute.edge });
  f.arrow([[882, 421], [882, 468]], { m: 'cmp', color: CAT.compute.edge });
  f.label(892, 450, '16 NAND bytes', { size: 13.5 });
  f.arrow([[795, 508], [752, 508]], { m: 'cmp', color: CAT.compute.edge });
  f.arrow([[575, 508], [532, 508]]);
  f.arrow([[360, 508], [322, 508]]);
  f.arrow([[720, 181], [720, 343]], { m: 'mem', color: CAT.memory.edge });
  f.label(734, 290, ['one weight bit-plane', 'per step (16 bits)'], { size: 13.5, lh: 17 });

  f.legend(30, 584, ['control', 'security', 'compute', 'memory']);
  return f;
}

// ---------------------------------------------------------------------------------------------
function figMac() {
  // Output slot 0 of tb_chip_top (channel 0, vector 0): S is the sum of the 16 NAND bytes of plane q.
  const S = [3161, 2694, 3128, 2827, 2739, 3489, 3297, 2770];
  const A = [];
  S.forEach((s, i) => A.push(i === 0 ? s : 2 * A[i - 1] - s));
  const Y = A[7] - 4080;
  if (Y !== 37552) throw new Error('example does not give Y = 37552');
  const fmt = n => n.toLocaleString('en-US');

  const f = new Fig(1000, 640, 'One IRIS dot product');
  f.text(30, 38, 'One dot product: 16 activations × 16 signed weights, MSB plane first', { size: 22, bold: true, color: NAVY });
  f.text(30, 64, 'x = 8-bit unsigned activation, w = 8-bit signed weight, q = weight bit-plane (q7 is the sign bit).', { size: 15, color: MUTED });

  const steps = [
    ['compute', '1  In memory', ['each row gives a NAND byte', 'N = 255 − x·w[q]']],
    ['compute', '2  Adder tree', ['S = sum of 16 NAND bytes', '= 4080 − Σ x·w[q]']],
    ['compute', '3  Accumulate', ['q7: A = S', 'q6 … q0: A ← 2A − S']],
    ['memory', '4  Correct once', ['Y = A − 4080', 'then store in DOMEM']],
  ];
  steps.forEach(([cat, t, sub], i) => {
    const x = 30 + i * 240;
    f.box(x, 90, 210, 92, cat, t, sub);
    if (i < 3) f.arrow([[x + 210, 136], [x + 238, 136]]);
  });

  // Table of the example
  // columns: plane, S (right-aligned), CCU step, A (right-aligned), bar
  const tx = 30, ty = 220, tw = 610, rowH = 40, cols = [tx + 18, tx + 175, tx + 205, tx + 440, tx + 465], barMax = 125;
  f.rect(tx, ty, tw, 52 + rowH * 8, { stroke: '#d0d7de', sw: 1.5, rx: 8 });
  f.text(cols[0], ty + 32, 'Plane', { size: 14.5, bold: true, color: MUTED });
  f.text(cols[1], ty + 32, 'NAND sum S', { size: 14.5, bold: true, color: MUTED, anchor: 'end' });
  f.text(cols[2], ty + 32, 'CCU step', { size: 14.5, bold: true, color: MUTED });
  f.text(cols[3], ty + 32, 'A', { size: 14.5, bold: true, color: MUTED, anchor: 'end' });
  f.text(cols[4], ty + 32, 'Size of A', { size: 14.5, bold: true, color: MUTED });
  S.forEach((s, i) => {
    const y = ty + 52 + i * rowH;
    if (i % 2 === 0) f.a.push(`<rect x="${tx + 1}" y="${y}" width="${tw - 2}" height="${rowH}" fill="#f6f8fa"/>`);
    const base = y + 26;
    f.text(cols[0], base, `q${7 - i}`, { size: 15, bold: true });
    f.text(cols[1], base, fmt(s), { size: 15, color: CAT.compute.edge, bold: true, anchor: 'end' });
    f.text(cols[2], base, i === 0 ? `A = ${fmt(s)}` : `2 × ${fmt(A[i - 1])} − ${fmt(s)}`, { size: 15 });
    f.text(cols[3], base, fmt(A[i]), { size: 15, bold: true, anchor: 'end', color: i === 7 ? CAT.memory.edge : INK });
    const bw = Math.max(6, Math.round(A[i] / A[7] * barMax));
    f.a.push(`<rect x="${cols[4]}" y="${y + 11}" width="${bw}" height="18" rx="3" fill="${i === 7 ? CAT.memory.edge : '#8fcfa9'}"/>`);
  });

  // Result and why the correction is a single constant
  const rx = 665, rw = 305, rc = rx + rw / 2;
  f.rect(rx, 220, rw, 150, { fill: CAT.memory.fill, stroke: CAT.memory.edge, sw: 2.2 });
  f.text(rc, 254, 'Result for output slot 0', { size: 15, bold: true, anchor: 'middle' });
  f.text(rc, 294, `Y = ${fmt(A[7])} − 4,080`, { size: 19, bold: true, anchor: 'middle' });
  f.text(rc, 330, `Y = ${fmt(Y)}`, { size: 25, bold: true, anchor: 'middle', color: CAT.memory.edge });
  f.text(rc, 356, '✓ matches the golden model', { size: 14, anchor: 'middle', color: CAT.compute.edge, bold: true });
  f.rect(rx, 390, rw, 202, { stroke: '#d0d7de', sw: 1.5 });
  f.text(rx + 16, 418, 'Why subtract 4080 only once?', { size: 15, bold: true });
  f.text(rx + 16, 446, ['Signed weight:', '   w = −128·w[7] + Σ 2^q·w[q]', 'The loop gives', '   A = 128·S7 − Σ 2^q·Sq', 'Each S carries one 4080:', '   4080 × (128 − 127) = 4080,', '   so Y = A − 4080 = Σ x·w.'], { size: 14, lh: 21, color: INK });
  f.text(30, 622, 'Example: slot 0 (channel 0, vector 0) of the whole-chip test tb_chip_top (tb/full_chip/ams); Y matches mac() in docs/cim-chip-guide/site/model.js.', { size: 13, color: MUTED });
  return f;
}

// ---------------------------------------------------------------------------------------------
function findBrowser() {
  const c = process.platform === 'win32'
    ? ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe']
    : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
  return c.find(p => fs.existsSync(p));
}

async function save(name, fig) {
  const svgPath = path.join(__dirname, name + '.svg'), pngPath = path.join(__dirname, name + '.png');
  fs.writeFileSync(svgPath, fig.svg());
  let sharp = null;
  try { sharp = require(process.env.CIM_NODE_MODULES ? path.join(process.env.CIM_NODE_MODULES, 'sharp') : 'sharp'); } catch { /* fall back */ }
  if (sharp) {
    await sharp(svgPath, { density: 192 }).png().toFile(pngPath);
  } else {
    const browser = findBrowser();
    if (!browser) { console.log(`${name}.svg written; no sharp and no Chrome/Edge, so no PNG`); return; }
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iris-fig-'));
    execFileSync(browser, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${tmp}`,
      '--force-device-scale-factor=2', `--window-size=${fig.w},${fig.h}`, `--screenshot=${pngPath}`,
      'file:///' + svgPath.replace(/\\/g, '/')], { stdio: 'ignore' });
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log(`${name}.svg, ${name}.png`);
}

(async () => {
  await save('iris_dataflow', figDataflow());
  await save('iris_mac', figMac());
})();
