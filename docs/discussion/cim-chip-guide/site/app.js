// 頁面程式：讀 CIM.data（各內容檔登記的資料）並畫出整個頁面。
// Page code: reads CIM.data (registered by the content files) and draws the page.
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const NS = 'http://www.w3.org/2000/svg';
function S(tag, attrs, text) {
  const e = document.createElementNS(NS, tag);
  if (attrs) for (const k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]);
  if (text !== undefined) e.textContent = text;
  return e;
}
const M = window.CIMModel;
const D = window.CIM.data;
const root = document.documentElement;
let LG = 'zh';

const fmt = n => (Math.round(n)).toLocaleString('en-US');
const sgn = n => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n));
const neg = n => (n < 0 ? '−' + fmt(-n) : fmt(n));
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const md = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
const enOf = o => (o.en && String(o.en).trim() ? o.en : o.zh);
// L: content object {zh, en} → both languages (CSS shows one). B: raw HTML for both.
const L = o => (o == null ? '' : typeof o === 'string' ? md(o) : `<span lang="zh-Hant">${md(o.zh)}</span><span lang="en">${md(enOf(o))}</span>`);
const B = (zh, en) => `<span lang="zh-Hant">${zh}</span><span lang="en">${en}</span>`;
const tl = (zh, en) => (LG === 'en' ? en : zh);
const cur = o => (o == null ? '' : typeof o === 'string' ? o : LG === 'en' ? enOf(o) : o.zh);
function svgT(parent, attrs, o) {
  if (o == null) return;
  if (typeof o === 'string') { parent.appendChild(S('text', attrs, o)); return; }
  parent.appendChild(S('text', { ...attrs, lang: 'zh-Hant' }, o.zh));
  parent.appendChild(S('text', { ...attrs, lang: 'en' }, enOf(o)));
}
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } }
};
const smooth = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
const openTo = el => { for (let p = el; p; p = p.parentElement) if (p.tagName === 'DETAILS') p.open = true; };
const jump = sel => {
  const el = typeof sel === 'string' ? $(sel) : sel;
  if (!el) return;
  openTo(el);
  requestAnimationFrame(() => el.scrollIntoView({ behavior: smooth(), block: 'start' }));
};

const cfg = D.config || { blocks: [], team: [], repo: '', branch: 'main', course: '' };
const TEAM = Object.fromEntries((cfg.team || []).map(t => [t.id, t]));
const ownerKey = b => (!b || !b.owner || !b.owner.length ? 'mix' : b.owner.length > 1 ? 'mix' : b.owner[0]);
const ownChip = id => `<span class="own" data-o="${esc(id)}">${esc(TEAM[id] ? TEAM[id].name : id)}</span>`;
const STAGE = { plan: ['規劃中', 'Planning'], design: ['設計中', 'Designing'], verify: ['驗證中', 'Verifying'], done: ['完成', 'Done'] };
const stagePill = s => { const t = STAGE[s] || STAGE.plan; return `<span class="stage ${esc(s || 'plan')}">${B(t[0], t[1])}</span>`; };
const EP = {
  host: ['主機', 'host'], all: ['全晶片', 'whole chip'], csr: ['設定暫存器', 'registers'], ofifo: ['輸出 FIFO', 'output FIFO'],
  post: ['後處理', 'post-proc'], counters: ['計數器', 'counters'], 'dout-reg': ['DOUT 暫存器', 'DOUT register'],
  'wb-mux': ['寫回 MUX', 'write-back mux'], srams: ['三塊 SRAM', 'the SRAMs'], pad: ['腳位', 'pin']
};
const ep = id => (D.blocks[id] ? L(D.blocks[id].short || D.blocks[id].name) : EP[id] ? B(EP[id][0], EP[id][1]) : esc(id));
const fileOf = id => `blocks/${id}.js`;
const repoPath = () => (cfg.path ? String(cfg.path).replace(/^\/+|\/+$/g, '') + '/' : '');
const editUrl = id => (cfg.repo ? `https://github.com/${cfg.repo}/edit/${cfg.branch || 'main'}/${repoPath()}${fileOf(id)}` : '');
const param = (blockId, key, dflt) => { const b = D.blocks[blockId]; const p = b && b.params && b.params[key]; return p && typeof p.value === 'number' ? p.value : dflt; };

// ---------------- language ----------------
function applyStatic() {
  $$('[data-en]').forEach(el => {
    if (el.dataset.zh === undefined) el.dataset.zh = el.textContent;
    el.textContent = LG === 'en' ? el.dataset.en : el.dataset.zh;
  });
  $$('[data-en-html]').forEach(el => {
    if (el._zh === undefined) el._zh = el.innerHTML;
    el.innerHTML = LG === 'en' ? el.dataset.enHtml : el._zh;
  });
  $$('[data-en-ph]').forEach(el => {
    if (el.dataset.zhPh === undefined) el.dataset.zhPh = el.placeholder;
    el.placeholder = LG === 'en' ? el.dataset.enPh : el.dataset.zhPh;
  });
}
function setLang(l, rerender) {
  LG = l === 'en' ? 'en' : 'zh';
  root.dataset.lang = LG;
  root.lang = LG === 'en' ? 'en' : 'zh-Hant';
  $$('#langSeg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.l === LG)));
  applyStatic();
  store.set('cim-lang', LG);
  if (rerender) runSim();
}
$$('#langSeg button').forEach(b => b.addEventListener('click', () => setLang(b.dataset.l, true)));

// ---------------- nav ----------------
function initNav() {
  const links = $$('#rail a');
  const secs = links.map(a => $(a.getAttribute('href'))).filter(Boolean);
  document.addEventListener('click', e => {
    if (e.defaultPrevented) return;
    const a = e.target.closest('a[href^="#"]');
    if (a && a.getAttribute('href').length > 1) {
      const t = document.getElementById(a.getAttribute('href').slice(1));
      if (t) { e.preventDefault(); jump(t); }
      return;
    }
    const b = e.target.closest('[data-open]');
    if (b) jump(b.dataset.open);
  });
  if (!('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    links.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id));
    const on = links.find(a => a.classList.contains('on'));
    if (on && window.innerWidth <= 1080) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }), { rootMargin: '-35% 0px -60% 0px' });
  secs.forEach(s => io.observe(s));
}

// ---------------- load errors ----------------
function showErrors() {
  const items = [...D.errors];
  (cfg.blocks || []).forEach(id => { if (!D.blocks[id] && !items.some(e => e.file === fileOf(id))) items.push({ file: fileOf(id), msg: 'not loaded' }); });
  ['fsm', 'improve', 'extensions'].forEach(k => { if (!D[k]) items.push({ file: `content/${k}.js`, msg: 'not loaded' }); });
  const bar = $('#loadErr');
  if (!items.length) { bar.hidden = true; return; }
  bar.hidden = false;
  bar.innerHTML = B('有檔案沒有正確載入，請執行 <code>node tools/check.js</code>：', 'Some files did not load. Run <code>node tools/check.js</code>:') +
    '<ul>' + items.map(e => `<li><code>${esc(e.file)}</code> ${esc(e.msg)}</li>`).join('') + '</ul>';
}

// =====================================================================
// Shared data: X[2][16], W[16][4]
// =====================================================================
const ST = { X: [[], []], W: [], xS: true, wS: true, j: 0, g: 0, step: 0 };
function rng(seed) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function randomize(seed) {
  const r = rng(seed);
  const v = s => (s ? Math.floor(r() * 256) - 128 : Math.floor(r() * 256));
  ST.X = [0, 1].map(() => Array.from({ length: 16 }, () => v(ST.xS)));
  ST.W = Array.from({ length: 16 }, () => Array.from({ length: 4 }, () => v(ST.wS)));
}
function textbook() {
  ST.X = [Array(16).fill(0), Array(16).fill(0)];
  ST.W = Array.from({ length: 16 }, () => Array(4).fill(0));
  ST.X[0][0] = 3; ST.X[0][1] = 4; ST.W[0][0] = 2; ST.W[1][0] = 5;
  ST.j = 0; ST.g = 0; ST.step = 0;
}
const reinterp = (v, signed) => (signed ? (v > 127 ? v - 256 : v) : (v < 0 ? v + 256 : v));
const colW = j => ST.W.map(r => r[j]);
const macFor = (j, g) => M.mac(ST.X[g], colW(j), { xSigned: ST.xS, wSigned: ST.wS, B: 8 });
const pat = (v, n) => M.toPat(v, n);
const hex = (v, d) => v.toString(16).toUpperCase().padStart(d, '0');
randomize(20261019);

// =====================================================================
// Architecture diagram (layout lives here; text about each block lives in blocks/*.js)
// =====================================================================
const GEO = [
  { id: 'weight-sram', x: 56, y: 122, w: 170, h: 176, t: { zh: '權重 SRAM', en: 'Weight SRAM' }, l: ['32 × 16 bit · 8T'],
    subs: [{ x: 68, y: 166, w: 146, h: 44, t: { zh: '模式 A｜PUF', en: 'Mode A | PUF' }, l: { zh: '只在開機時', en: 'power-up only' } },
           { x: 68, y: 216, w: 146, h: 44, t: { zh: '模式 B｜存權重', en: 'Mode B | weights' }, l: { zh: '檢查通過後給 CIM 用', en: 'used after the check' } }],
    foot: 'row = j·8 + b' },
  { id: 'wl-driver', x: 240, y: 122, w: 64, h: 176, t: { zh: '權重', en: 'WL' }, t2: { zh: '驅動', en: 'driver' }, l: ['latch', '16 bit', '', { zh: '16 條', en: '16' }, { zh: '權重線', en: 'lines' }] },
  { id: 'damem', x: 318, y: 122, w: 296, h: 176, t: 'DAMEM 16 × 16', l: [{ zh: '9T：6T 存值 ＋ 3T NAND', en: '9T: 6T store + 3T NAND' }],
    subs: [{ x: 332, y: 166, w: 130, h: 80, t: 'Group 0', l: '16 × 8b · x[0][i]', l2: 'col 7..0' }, { x: 470, y: 166, w: 130, h: 80, t: 'Group 1', l: '16 × 8b · x[1][i]', l2: 'col 15..8' }],
    foot: { zh: 'DOUT 256 條 · 每 row 共用一條權重線', en: '256 DOUT · one weight line per row' } },
  { id: 'group-mux', x: 318, y: 314, w: 296, h: 34, t: 'Group MUX · 128 × 2:1 · grp_sel', single: true },
  { id: 'ccu', x: 318, y: 362, w: 296, h: 118, t: 'CCU',
    subs: [{ x: 330, y: 392, w: 150, h: 40, t: { zh: '加法樹', en: 'adder tree' }, l: '16 × 9b → 13b' }, { x: 488, y: 392, w: 56, h: 40, t: 'acc0', l: '32b' }, { x: 550, y: 392, w: 56, h: 40, t: 'acc1', l: '32b', imp: true },
           { x: 330, y: 440, w: 276, h: 24, t: { zh: 'A ← 2A ± S · 最後 ＋C', en: 'A ← 2A ± S · then +C' }, small: true }] },
  { id: 'result-buffer', x: 182, y: 494, w: 122, h: 64, t: { zh: '結果緩衝', en: 'Result buffer' }, l: ['2 × 32b'], imp: true },
  { id: 'domem', x: 318, y: 494, w: 296, h: 64, t: 'DOMEM 16 × 16', l: [{ zh: '8T 雙埠 · INT32 佔兩個 row', en: '8T dual-port · INT32 = 2 rows' }] },
  { id: 'pulse-gen', x: 56, y: 494, w: 112, h: 64, t: { zh: '脈衝產生', en: 'Pulse gen' }, l: ['PRE / SAE / WE'] },
  { id: 'puf', x: 666, y: 122, w: 278, h: 84, t: { zh: 'PUF 控制與金鑰', en: 'PUF control and key' }, l: [{ zh: '多數決 → 修正 → KDF', en: 'vote → fix → KDF' }, 'key[127:0] · key_valid'] },
  { id: 'ascon', x: 666, y: 222, w: 278, h: 84, t: 'ASCON-AEAD128', l: [{ zh: '解密＋檢查 · p12 / p8', en: 'decrypt + check · p12 / p8' }, 'tag_ok → weight_valid'] },
  { id: 'sequencer', x: 666, y: 322, w: 278, h: 120, t: { zh: '序列器＋後處理', en: 'Sequencer + post-proc' }, l: ['(j, b, g) · compute_en', 'ReLU → requant → FIFO'],
    subs: [{ x: 680, y: 396, w: 250, h: 24, t: { zh: '效能計數器 × 6', en: '6 performance counters' }, small: true, imp: true }] },
  { id: 'spi', x: 666, y: 458, w: 278, h: 100, t: { zh: 'SPI＋設定暫存器', en: 'SPI + registers' }, l: ['SCLK → CDC → CLK', 'CMD · STATUS · DIN · DOUT · DONE'] },
  { id: 'padframe', x: 40, y: 582, w: 920, h: 44, t: 'Padframe', single: true, padtxt: true }
];
const WIRES = [
  { id: 'spi_bus', d: 'M944 508 H954 V74', c: 'bi' },
  { id: 'bus_puf', d: 'M900 74 V122' },
  { id: 'puf_asc', d: 'M805 206 V222', c: 'keyw', lbl: ['key', 812, 217] },
  { id: 'bus_asc', d: 'M658 74 V250 H666' },
  { id: 'asc_bus', d: 'M666 286 H644 V74' },
  { id: 'ws_bus', d: 'M200 74 V122', c: 'bi', lbl: [{ zh: '寫入／PUF 讀出', en: 'write / PUF read' }, 206, 104] },
  { id: 'bus_da', d: 'M540 74 V122', lbl: ['activation', 546, 104] },
  { id: 'ws_wdrv', d: 'M226 210 H240' },
  { id: 'wdrv_da', d: 'M304 210 H318' },
  { id: 'da_mux', d: 'M466 298 V314', lbl: ['256', 472, 310] },
  { id: 'mux_ccu', d: 'M466 348 V362', lbl: ['128', 472, 359] },
  { id: 'ccu_dm', d: 'M440 480 V494', noimp: true },
  { id: 'ccu_rb', d: 'M318 470 H243 V494', imp: true },
  { id: 'rb_dm', d: 'M304 526 H318', imp: true },
  { id: 'dm_ccu', d: 'M580 494 V480', lbl: ['psum', 586, 491] },
  { id: 'dm_seq', d: 'M614 526 H638 V410 H666' },
  { id: 'ctrl', d: 'M666 350 H624 V210 H614', c: 'ctrl' },
  { id: 'ctrl', d: 'M624 331 H614', c: 'ctrl' },
  { id: 'ctrl', d: 'M624 350 V420 H614', c: 'ctrl' },
  { id: 'ctrl', d: 'M624 420 V510 H614', c: 'ctrl' },
  { id: 'pulse_ws', d: 'M112 494 V300', c: 'ctrl' },
  { id: 'seq_spi', d: 'M805 442 V458' }
];
const FLOWS = {
  all: { b: null, w: null, t: B('顯示全部。選一個步驟，只看那一步用到的路徑。', 'Showing everything. Pick a step to see only its paths.') },
  boot: { b: ['puf', 'weight-sram', 'spi', 'ascon', 'sequencer'], w: ['ws_bus', 'bus_puf', 'spi_bus', 'puf_asc'], bus: true,
    t: B('權重 SRAM 切到 PUF 模式。PUF 控制讀出 PUF 值、修正錯誤，做出金鑰交給 ASCON。', 'The weight SRAM switches to PUF mode. The PUF controller reads it, fixes errors, and hands the key to ASCON.') },
  loadw: { b: ['spi', 'ascon', 'weight-sram', 'sequencer'], w: ['spi_bus', 'bus_asc', 'asc_bus', 'ws_bus', 'puf_asc'], bus: true,
    t: B('密文從 SPI 進來，ASCON 解密後寫進權重 SRAM。最後檢查標籤，相符才標成可用。', 'Ciphertext arrives over SPI. ASCON decrypts it into the weight SRAM, then checks the tag. Only a match marks the weights usable.') },
  loadx: { b: ['spi', 'damem', 'sequencer'], w: ['spi_bus', 'bus_da'], bus: true,
    t: B('輸入從 SPI 寫進 DAMEM，每個 row 放兩組輸入各一個數。', 'Inputs go from SPI into DAMEM. Each row holds one number from each input set.') },
  mac: { b: ['weight-sram', 'wl-driver', 'damem', 'group-mux', 'ccu', 'result-buffer', 'domem', 'sequencer', 'pulse-gen'], w: ['ws_wdrv', 'wdrv_da', 'da_mux', 'mux_ccu', 'ccu_dm', 'ccu_rb', 'rb_dm', 'dm_ccu', 'ctrl', 'pulse_ws'],
    t: B('每拍讀一個權重 row，送進 DAMEM 做 NAND，MUX 選一組給 CCU 累加；8 拍得到一個結果，寫進 DOMEM。', 'Each cycle reads one weight row into DAMEM for NAND. The MUX picks one set for the CCU. After 8 cycles one result goes to DOMEM.') },
  out: { b: ['domem', 'sequencer', 'spi'], w: ['dm_seq', 'seq_spi', 'spi_bus'], bus: true,
    t: B('從 DOMEM 讀出結果，做 ReLU 和 requant，經 SPI 送出。', 'Results are read from DOMEM, go through ReLU and requant, and leave over SPI.') }
};
let selBlk = 'ccu', curFlow = 'all', howOpen = false, ifOpen = false;
function buildArch() {
  const svg = $('#archSvg');
  svg.innerHTML = '';
  const defs = S('defs');
  [['arw', 'mk-m'], ['arw-a', 'mk-a']].forEach(([id, cls]) => {
    const m = S('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' });
    m.appendChild(S('path', { d: 'M0 0 L10 5 L0 10 Z', class: cls }));
    defs.appendChild(m);
  });
  svg.appendChild(defs);
  svg.appendChild(S('rect', { x: 6, y: 6, width: 988, height: 628, rx: 14, class: 'frame' }));
  svg.appendChild(S('text', { x: 22, y: 30, class: 't-mut', 'font-size': 12 }, 'PADFRAME · I/O · ESD'));
  svg.appendChild(S('rect', { x: 40, y: 44, width: 920, height: 30, rx: 6, class: 'bus', id: 'busRect' }));
  svgT(svg, { x: 500, y: 63, 'text-anchor': 'middle', class: 't-ink', 'font-size': 12.5 }, { zh: '片上資料／控制通道', en: 'On-chip data / control channel' });
  svg.appendChild(S('rect', { x: 40, y: 90, width: 590, height: 480, rx: 10, class: 'region' }));
  svgT(svg, { x: 52, y: 110, class: 't-mut', 'font-size': 11.5 }, { zh: 'VDD_CIM · 全客製', en: 'VDD_CIM · full custom' });
  svg.appendChild(S('rect', { x: 650, y: 90, width: 310, height: 480, rx: 10, class: 'region' }));
  svgT(svg, { x: 662, y: 110, class: 't-mut', 'font-size': 11.5 }, { zh: 'VDD_DIG · 合成', en: 'VDD_DIG · synthesized' });
  const notes = { zh: ['讀圖方式', '權重 bit 由左往右：', 'SRAM → latch → DAMEM。', 'DAMEM 兩組同時算，', 'MUX 選一組給 CCU。', 'CCU 累加 8 拍，', '得到一個 INT32。'],
    en: ['How to read it', 'Weight bits flow left', 'to right: SRAM →', 'latch → DAMEM.', 'The MUX picks one set', 'for the CCU; 8 cycles', 'make one INT32.'] };
  ['zh', 'en'].forEach(k => {
    const g = S('g', { lang: k === 'zh' ? 'zh-Hant' : 'en' });
    notes[k].forEach((n, i) => g.appendChild(S('text', { x: 128, y: 336 + i * 17, class: i ? 't-mut' : 't-ink', 'font-size': i ? 11.5 : 12, 'font-weight': i ? 400 : 600 }, n)));
    svg.appendChild(g);
  });
  const wg = S('g');
  WIRES.forEach(w => {
    const p = S('path', { d: w.d, class: 'wire ' + (w.c || ''), 'data-w': w.id });
    if (w.imp) p.setAttribute('data-imp', '1');
    if (w.noimp) p.setAttribute('data-noimp', '1');
    wg.appendChild(p);
    if (w.lbl) { const g = S('g', { 'data-w': w.id }); svgT(g, { x: w.lbl[1], y: w.lbl[2], class: 'wlbl' }, w.lbl[0]); wg.appendChild(g); }
  });
  const bg = S('g');
  GEO.forEach(g => {
    const blk = D.blocks[g.id];
    const ok = ownerKey(blk);
    const imp = g.imp || (blk && blk.imp);
    const grp = S('g', { class: 'blk' + (imp ? ' imp' : ''), 'data-b': g.id, 'data-o': ok, tabindex: 0, role: 'button', 'aria-label': blk ? cur(blk.name) : g.id });
    if (imp) grp.setAttribute('data-imp', '1');
    grp.appendChild(S('rect', { x: g.x, y: g.y, width: g.w, height: g.h, rx: 7, class: 'box' }));
    const ownerTxt = blk ? (blk.owner || []).map(o => (TEAM[o] ? TEAM[o].name : o)).join(' + ') : '';
    if (g.single) {
      if (g.padtxt) {
        grp.appendChild(S('text', { x: g.x + 14, y: g.y + 19, class: 'ttl' }, 'Padframe'));
        grp.appendChild(S('text', { x: g.x + 100, y: g.y + 19, class: 'ln t-mono' }, 'SCLK · CS_N · MOSI · MISO · CLK · RST_N · DONE · TEST'));
        grp.appendChild(S('text', { x: g.x + 100, y: g.y + 35, class: 'ln' }, 'VDD/VSS_CIM · VDD/VSS_DIG · VDDIO/VSSIO · 16–20 pads'));
        grp.appendChild(S('text', { x: g.x + g.w - 10, y: g.y + 19, 'text-anchor': 'end', class: 'ownlbl' }, ownerTxt));
      } else {
        svgT(grp, { x: g.x + 12, y: g.y + 22, class: 'ttl', 'font-size': 13 }, g.t);
        grp.appendChild(S('text', { x: g.x + g.w - 8, y: g.y + 22, 'text-anchor': 'end', class: 'ownlbl' }, ownerTxt));
      }
    } else {
      svgT(grp, { x: g.x + 10, y: g.y + 22, class: 'ttl' }, g.t);
      let yy = g.y + 22;
      if (g.t2) { yy += 18; svgT(grp, { x: g.x + 10, y: yy, class: 'ttl' }, g.t2); }
      (g.l || []).forEach(l => { yy += 17; if (l) svgT(grp, { x: g.x + 10, y: yy, class: 'ln' }, l); });
      (g.subs || []).forEach(s => {
        const sg = S('g');
        if (s.imp) sg.setAttribute('data-imp', '1');
        sg.appendChild(S('rect', { x: s.x, y: s.y, width: s.w, height: s.h, rx: 5, class: 'sub', 'stroke-dasharray': s.imp ? '4 3' : null }));
        if (s.small) svgT(sg, { x: s.x + 8, y: s.y + 16, class: 'ln', 'font-size': 11 }, s.t);
        else {
          svgT(sg, { x: s.x + 8, y: s.y + 17, class: 'ttl', 'font-size': 12.5 }, s.t);
          if (s.l) svgT(sg, { x: s.x + 8, y: s.y + 33, class: 'ln', 'font-size': 10.5 }, s.l);
          if (s.l2) sg.appendChild(S('text', { x: s.x + 8, y: s.y + 50, class: 'ln t-mono', 'font-size': 10.5 }, s.l2));
        }
        grp.appendChild(sg);
      });
      if (g.foot) svgT(grp, { x: g.x + 10, y: g.y + g.h - 12, class: 'ln' }, g.foot);
      if (g.w >= 160) grp.appendChild(S('text', { x: g.x + g.w - 8, y: g.y + 22, 'text-anchor': 'end', class: 'ownlbl' }, ownerTxt));
      else if (g.w >= 100) grp.appendChild(S('text', { x: g.x + g.w - 8, y: g.y + g.h - 10, 'text-anchor': 'end', class: 'ownlbl' }, ownerTxt));
    }
    grp.addEventListener('click', () => selectBlock(g.id, true));
    grp.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectBlock(g.id, true); } });
    bg.appendChild(grp);
  });
  svg.appendChild(wg);
  svg.appendChild(bg);
  applyFlow();
}
function applyFlow() {
  const f = FLOWS[curFlow];
  const imp = $('#impToggle').checked;
  $$('#archSvg [data-imp]').forEach(e => { if (imp) e.removeAttribute('hidden'); else e.setAttribute('hidden', ''); });
  $$('#archSvg [data-noimp]').forEach(e => { if (imp) e.setAttribute('hidden', ''); else e.removeAttribute('hidden'); });
  $$('#archSvg .blk').forEach(b => b.classList.toggle('dim', !!f.b && !f.b.includes(b.dataset.b)));
  $$('#archSvg [data-w]').forEach(w => {
    const on = !!f.w && f.w.includes(w.dataset.w);
    if (w.tagName === 'path') { w.classList.toggle('on', on); w.classList.toggle('dim', !!f.w && !on); }
    else w.style.opacity = (!f.w || on) ? 1 : 0.2;
  });
  $('#busRect').classList.toggle('on', !!f.bus);
  $('#flowText').innerHTML = f.t;
}
$$('#flowSeg button').forEach(b => b.addEventListener('click', () => {
  curFlow = b.dataset.f;
  $$('#flowSeg button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  applyFlow();
}));
$('#impToggle').addEventListener('change', applyFlow);

// ---------------- block tasks ----------------
const KIND = { layout: 'Layout', rtl: 'RTL', both: 'Layout + RTL' };
const taskCount = b => { const t = (b && b.tasks) || []; return [t.filter(x => x.done).length, t.length]; };
function renderWho() {
  const host = $('#whoList');
  let html = (cfg.team || []).map(t => {
    const ids = (cfg.blocks || []).filter(id => D.blocks[id] && (D.blocks[id].owner || []).includes(t.id));
    const chips = ids.map(id => {
      const b = D.blocks[id], [d, n] = taskCount(b);
      return `<button type="button" data-b="${esc(id)}" data-o="${esc(t.id)}" aria-pressed="${id === selBlk}"><i class="dot"></i>${L(b.short || b.name)}<span class="pg">${d}/${n}</span></button>`;
    }).join('');
    return `<div class="whorow">${ownChip(t.id)}<div class="chips">${chips || '<span class="muted small">—</span>'}</div></div>`;
  }).join('');
  const bad = (cfg.blocks || []).filter(id => !D.blocks[id]);
  if (bad.length) html += `<div class="whorow"><span class="own" data-o="mix">?</span><div class="chips">${bad.map(id => `<button type="button" data-b="${esc(id)}" aria-pressed="${id === selBlk}">${esc(id)}.js</button>`).join('')}</div></div>`;
  host.innerHTML = html;
  $$('button', host).forEach(btn => btn.addEventListener('click', () => selectBlock(btn.dataset.b, false, true)));
}
function selectBlock(id, scroll, setHash) {
  selBlk = id;
  $$('#archSvg .blk').forEach(b => b.classList.toggle('sel', b.dataset.b === id));
  $$('#whoList button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.b === id)));
  renderBlockPanel();
  if (setHash || scroll) { try { history.replaceState(null, '', '#' + id); } catch (e) { /* not allowed here */ } }
  if (scroll) jump('#blocks');
}
function parkWidgets() { $$('#blkPanel .widget').forEach(w => $('#widgetHome').appendChild(w)); }
function selectEl(el) { try { const r = document.createRange(); r.selectNodeContents(el); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); } catch (e) { /* ignore */ } }
function copyText(txt, btn, okHtml, idleHtml, fallback) {
  const done = ok => { btn.innerHTML = ok ? okHtml : B('已選取，請按複製', 'Selected; press copy'); setTimeout(() => { btn.innerHTML = idleHtml; }, 1800); };
  const fb = () => { fallback(); done(false); };
  try { navigator.clipboard.writeText(txt).then(() => done(true), fb); } catch (e) { fb(); }
}

// Layout sketch drawn from a block's floorplan data
function floorplanSVG(fp, ok) {
  const pins = fp.pins || [];
  const side = s => pins.filter(p => p.side === s);
  const wide = s => side(s).reduce((m, p) => Math.max(m, String(p.t).length * 6.4 + 30), 0);
  const P = 8, LEN = 18;
  const ml = Math.max(14, wide('left')), mr = Math.max(14, wide('right'));
  const mt = side('top').length ? 46 : 14, mb = side('bottom').length ? 46 : 14;
  const W = fp.w + ml + mr, H = fp.h + mt + mb;
  const svg = S('svg', { viewBox: `${-ml} ${-mt} ${W} ${H}`, width: W, height: H, 'data-o': ok, role: 'img', 'aria-label': 'layout sketch' });
  const defs = S('defs');
  const mk = S('marker', { id: 'fpA', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' });
  mk.appendChild(S('path', { d: 'M0 0 L10 5 L0 10 Z', class: 'fp-arw' }));
  defs.appendChild(mk);
  svg.appendChild(defs);
  svg.appendChild(S('rect', { x: -P, y: -P, width: fp.w + 2 * P, height: fp.h + 2 * P, rx: 6, class: 'fp-out' }));
  (fp.boxes || []).forEach(b => {
    const k = b.k || 'core';
    svg.appendChild(S('rect', { x: b.x, y: b.y, width: b.w, height: b.h, rx: 4, class: 'fp-' + k }));
    if (b.grid) {
      const [r, c] = b.grid;
      for (let i = 1; i < r; i++) svg.appendChild(S('line', { x1: b.x, x2: b.x + b.w, y1: b.y + b.h * i / r, y2: b.y + b.h * i / r, class: 'fp-grid' }));
      for (let j = 1; j < c; j++) svg.appendChild(S('line', { y1: b.y, y2: b.y + b.h, x1: b.x + b.w * j / c, x2: b.x + b.w * j / c, class: 'fp-grid' }));
    }
    if (k === 'io') { svgT(svg, { x: b.x + b.w / 2, y: b.y + b.h / 2 + 4, 'text-anchor': 'middle', class: 'fp-io-t' }, b.t); return; }
    const halo = k === 'array' ? ' on-arr' : k === 'periph' ? ' on-per' : '';
    if (b.h < 38 || !b.s) svgT(svg, { x: b.x + 8, y: b.s && b.h >= 38 ? b.y + 17 : b.y + Math.min(17, b.h / 2 + 4.5), class: 'fp-t' + halo }, b.t);
    else {
      svgT(svg, { x: b.x + 8, y: b.y + 17, class: 'fp-t' + halo }, b.t);
      if (b.s) svgT(svg, { x: b.x + 8, y: b.y + 32, class: 'fp-s' + halo }, b.s);
    }
  });
  pins.forEach(p => {
    const at = Math.max(0, Math.min(1, +p.at || 0));
    let x1, y1, x2, y2, tx, ty, anchor;
    if (p.side === 'left') { y1 = y2 = at * fp.h; x1 = -P - LEN; x2 = -P; tx = x1 - 4; ty = y1 + 3.5; anchor = 'end'; }
    else if (p.side === 'right') { y1 = y2 = at * fp.h; x1 = fp.w + P + LEN; x2 = fp.w + P; tx = x1 + 4; ty = y1 + 3.5; anchor = 'start'; }
    else if (p.side === 'top') { x1 = x2 = at * fp.w; y1 = -P - LEN; y2 = -P; tx = x1; ty = y1 - 6; anchor = 'middle'; }
    else { x1 = x2 = at * fp.w; y1 = fp.h + P + LEN; y2 = fp.h + P; tx = x1; ty = y1 + 14; anchor = 'middle'; }
    const d = p.dir === 'out' ? `M${x2} ${y2} L${x1} ${y1}` : `M${x1} ${y1} L${x2} ${y2}`;
    svg.appendChild(S('path', { d, class: 'fp-pin', 'marker-end': 'url(#fpA)' }));
    svg.appendChild(S('text', { x: tx, y: ty, 'text-anchor': anchor, class: 'fp-pl' }, String(p.t)));
  });
  return svg.outerHTML;
}

function renderBlockPanel() {
  parkWidgets();
  const id = selBlk, b = D.blocks[id], panel = $('#blkPanel');
  if (!b) {
    panel.innerHTML = `<p>${B(`<code>${fileOf(id)}</code> 沒有載入成功。執行 <code>node tools/check.js</code> 看哪裡出錯，或到 GitHub 看這個檔案的 History。`, `<code>${fileOf(id)}</code> did not load. Run <code>node tools/check.js</code> to find the problem, or check the file’s History on GitHub.`)}</p>`;
    return;
  }
  const [d, n] = taskCount(b);
  const url = editUrl(id);
  const list = arr => `<ul>${arr.map(p => `<li>${L(p)}</li>`).join('')}</ul>`;
  const sigs = b.signals || [];
  const sigRows = sigs.map(s => `<tr><td class="nw"><code>${esc(s.name)}</code>${s.imp ? ` <span class="tag imp">${B('改善', 'improvement')}</span>` : ''}</td><td class="mono nw">${esc(s.w)}</td><td class="nw">${ep(s.from)} → ${ep(s.to)}</td><td>${L({ zh: s.zh, en: s.en })}</td></tr>`).join('');
  const params = Object.entries(b.params || {});
  panel.innerHTML = `
    <div class="hd"><h3>${L(b.name)}</h3>${(b.owner || []).map(ownChip).join('')}${stagePill(b.stage)}${KIND[b.kind] ? `<span class="kindtag">${KIND[b.kind]}</span>` : ''}${b.imp ? `<span class="tag imp">${B('改善項目', 'improvement')}</span>` : ''}</div>
    <p class="one">${L(b.oneLine)}</p>
    <div class="filebar"><span>${B('檔案：', 'File: ')}<code>${fileOf(id)}</code></span>${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${B('在 GitHub 編輯', 'Edit on GitHub')}</a>` : ''}<span>${B('更新', 'Updated')} ${esc(b.updated || '—')}</span></div>
    <div class="cols">
      <div class="stack">
        <h4>${B('要做什麼', 'What to do')}<span class="mono small muted">${d} / ${n}</span></h4>
        <div class="progress"><i style="width:${n ? (100 * d / n) : 0}%"></i></div>
        <ol class="tasks">${(b.tasks || []).map(t => `<li class="${t.done ? 'done' : ''}"><span>${L(t)}</span></li>`).join('')}</ol>
      </div>
      <div class="stack">
        ${(b.deliver || []).length ? `<div><div class="dl-h">${B('要交出', 'Hand in')}</div>${list(b.deliver)}</div>` : ''}
        ${(b.questions || []).length ? `<div><div class="dl-h">${B('還要確認', 'Still to confirm')}</div>${list(b.questions)}</div>` : ''}
        ${params.length ? `<div><div class="dl-h">${B('模型參數（時序模擬器的預設值）', 'Model parameters (timing simulator defaults)')}</div><ul>${params.map(([k, v]) => `<li>${L({ zh: v.zh || k, en: v.en || k })} = <b class="mono">${esc(v.value)}</b></li>`).join('')}</ul></div>` : ''}
      </div>
    </div>
    ${b.floorplan ? `<div class="stack"><h4>${B('Layout 大概長這樣', 'Rough layout')}</h4><div class="fpbox scroll">${floorplanSVG(b.floorplan, ownerKey(b))}</div><p class="small muted">${B('不按比例，只表示相對位置和接腳在哪一邊。改檔案裡的 <code>floorplan</code> 就能調整這張圖。', 'Not to scale: it shows relative position and which side each pin is on. Edit <code>floorplan</code> in the file to change it.')}</p></div>` : ''}
    ${b.code ? `<div class="codebox"><div class="row" style="justify-content:space-between"><h4>${B('要寫的程式', 'Code to write')}</h4><button class="btn" type="button" id="copyCode">${B('複製程式', 'Copy code')}</button></div><pre class="code" id="codePre">${esc(b.code)}</pre></div>` : ''}
    ${sigRows ? `<details class="more" id="ifDet" ${ifOpen ? 'open' : ''}><summary>${B(`介面訊號（${sigs.length} 條）`, `Interface signals (${sigs.length})`)}</summary><div class="scroll"><table class="tbl"><thead><tr><th>${B('訊號', 'Signal')}</th><th>${B('寬度', 'Width')}</th><th>${B('從 → 到', 'From → to')}</th><th>${B('說明', 'Meaning')}</th></tr></thead><tbody>${sigRows}</tbody></table></div></details>` : ''}
    <details class="more" id="howDet" ${howOpen ? 'open' : ''}><summary>${B('怎麼運作', 'How it works')}</summary><div class="stack">${(b.about || []).length ? list(b.about) : ''}${(b.widgets || []).map(w => `<div data-wslot="${esc(w)}"></div>`).join('')}</div></details>`;
  $$('#blkPanel [data-wslot]').forEach(slot => { const w = document.getElementById('w-' + slot.dataset.wslot); if (w) slot.appendChild(w); });
  const ifd = $('#ifDet'); if (ifd) ifd.addEventListener('toggle', e => { ifOpen = e.target.open; });
  $('#howDet').addEventListener('toggle', e => { howOpen = e.target.open; });
  const cb = $('#copyCode');
  if (cb) cb.addEventListener('click', () => copyText(b.code, cb, B('已複製', 'Copied'), B('複製程式', 'Copy code'), () => selectEl($('#codePre'))));
}

// =====================================================================
// Bitmaps (shown inside DAMEM, weight SRAM and DOMEM)
// =====================================================================
const yAll = () => [0, 1].map(g => [0, 1, 2, 3].map(j => macFor(j, g).y));
const BM = {
  damem: { el: 'w-bitmap-damem', rows: 16, title: B('DAMEM 位元圖（用逐拍模擬器的數字）', 'DAMEM bit map (numbers from the CCU simulator)'),
    cap: B('row i 放兩組輸入的第 i 個數：col 7..0 是 x[0][i]，col 15..8 是 x[1][i]。', 'Row i holds the i-th number of both input sets: col 7..0 is x[0][i], col 15..8 is x[1][i].'),
    leg: `<span><i class="sw" style="background:var(--g0)"></i>group 0</span><span><i class="sw" style="background:var(--g1)"></i>group 1</span>` },
  'weight-sram': { el: 'w-bitmap-ws', rows: 32, title: B('權重 SRAM 位元圖', 'Weight SRAM bit map'),
    cap: B('row = j·8 + b：輸出 j 的第 b 個 bit；col c 是權重 w[c][j]。', 'row = j·8 + b: bit b of output j; column c is weight w[c][j].'),
    leg: `<span><i class="sw" style="background:var(--g0)"></i>j = 0, 2</span><span><i class="sw" style="background:var(--g1)"></i>j = 1, 3</span>` },
  domem: { el: 'w-bitmap-domem', rows: 16, title: B('DOMEM 位元圖（8 個結果）', 'DOMEM bit map (8 results)'),
    cap: B('row = (g·4 + j)·2 + h：每個 INT32 結果佔兩個 row，h = 0 是低 16 bit。', 'row = (g·4 + j)·2 + h: each INT32 result uses two rows; h = 0 is the low 16 bits.'),
    leg: `<span><i class="sw" style="background:var(--g0)"></i>g = 0</span><span><i class="sw" style="background:var(--g1)"></i>g = 1</span>` }
};
function bmInfo(mode, r, c) {
  if (mode === 'damem') {
    const g = c >= 8 ? 1 : 0, b = c % 8, v = ST.X[g][r], bit = (pat(v, 8) >> b) & 1;
    return { html: B(`row ${r}, col ${c} → x[${g}][${r}] 的 bit ${b} = ${bit}（x = ${neg(v)}）`, `row ${r}, col ${c} → bit ${b} of x[${g}][${r}] = ${bit} (x = ${neg(v)})`), hi: (rr, cc) => rr === r && (cc >= 8 ? 1 : 0) === g };
  }
  if (mode === 'weight-sram') {
    const j = r >> 3, b = r & 7, v = ST.W[c][j], bit = (pat(v, 8) >> b) & 1;
    return { html: B(`row ${r}（j = ${j}, b = ${b}），col ${c} → w[${c}][${j}] 的 bit ${b} = ${bit}（w = ${neg(v)}）`, `row ${r} (j = ${j}, b = ${b}), col ${c} → bit ${b} of w[${c}][${j}] = ${bit} (w = ${neg(v)})`), hi: rr => rr === r };
  }
  const Y = yAll(), k = r >> 1, h = r & 1, g = k >> 2, j = k & 3;
  return { html: B(`row ${r} → Y[${g}][${j}] 的${h ? '高' : '低'} 16 bit，col ${c} 是 bit ${h * 16 + c}（Y = ${neg(Y[g][j])}）`, `row ${r} → ${h ? 'high' : 'low'} 16 bits of Y[${g}][${j}], col ${c} is bit ${h * 16 + c} (Y = ${neg(Y[g][j])})`), hi: rr => (rr >> 1) === k };
}
function mountBitmap(mode) {
  const cfgB = BM[mode], el = document.getElementById(cfgB.el);
  if (!el) return;
  const Y = yAll();
  let g = '<div class="h"></div>';
  for (let c = 15; c >= 0; c--) g += `<div class="h">${c}</div>`;
  for (let r = 0; r < cfgB.rows; r++) {
    g += `<div class="h">r${r}</div>`;
    for (let c = 15; c >= 0; c--) {
      let bit, cls;
      if (mode === 'damem') { const gg = c >= 8 ? 1 : 0; bit = (pat(ST.X[gg][r], 8) >> (c % 8)) & 1; cls = gg ? 'gb' : 'ga'; }
      else if (mode === 'weight-sram') { const j = r >> 3, b = r & 7; bit = (pat(ST.W[c][j], 8) >> b) & 1; cls = j % 2 ? 'gb' : 'ga'; }
      else { const k = r >> 1, h = r & 1, gg = k >> 2, j = k & 3; bit = ((Y[gg][j] >>> 0) >>> (h * 16 + c)) & 1; cls = gg ? 'gb' : 'ga'; }
      g += `<div class="c ${cls}${bit ? ' one' : ''}" data-r="${r}" data-c="${c}">${bit}</div>`;
    }
  }
  el.innerHTML = `<div class="dl-h">${cfgB.title}</div><p class="small">${cfgB.cap}</p><div class="legend">${cfgB.leg}</div>
    <div class="scroll"><div class="bm" style="max-width:560px;grid-template-columns:34px repeat(16, minmax(0, 1fr))">${g}</div></div>
    <div class="bm-read">${B('滑過或點一格。', 'Hover over or tap a cell.')}</div>`;
  if (!el._wired) {
    const hover = e => {
      const t = e.target.closest('.c');
      if (!t) return;
      const info = bmInfo(mode, +t.dataset.r, +t.dataset.c);
      $('.bm-read', el).innerHTML = info.html;
      $$('.c', el).forEach(x => x.classList.toggle('hi', info.hi(+x.dataset.r, +x.dataset.c)));
    };
    el.addEventListener('mouseover', hover);
    el.addEventListener('click', hover);
    el._wired = true;
  }
}
function renderBitmaps() { Object.keys(BM).forEach(mountBitmap); }
function renderPuf() {
  const N = +$('#pufN').value, m = +$('#pufM').value / 100, R = +$('#pufR').value / 100;
  $('#pufMo').textContent = Math.round(m * 100) + '%';
  $('#pufRo').textContent = R.toFixed(2);
  const k = N * (1 - m) * R, ok = k >= 128;
  $('#pufOut').innerHTML = `≈ ${fmt(k)} bit　<span class="${ok ? 'okmark' : 'badmark'}">${ok ? B(`夠（${(k / 128).toFixed(1)} 倍）`, `enough (${(k / 128).toFixed(1)}×)`) : B(`不夠，差約 ${(128 / k).toFixed(1)} 倍`, `not enough, about ${(128 / k).toFixed(1)}× short`)}</span>`;
}
['pufN', 'pufM', 'pufR'].forEach(id => $('#' + id).addEventListener('input', renderPuf));

// =====================================================================
// Stepper
// =====================================================================
function segButtons(host, vals, curV, fn, lbl) {
  host.innerHTML = vals.map(v => `<button type="button" data-v="${v}" aria-pressed="${v === curV}">${lbl(v)}</button>`).join('');
  $$('button', host).forEach(b => b.addEventListener('click', () => fn(+b.dataset.v)));
}
function renderStepper() {
  segButtons($('#jSeg'), [0, 1, 2, 3], ST.j, v => { ST.j = v; renderStepper(); }, v => String(v));
  segButtons($('#gSeg'), [0, 1], ST.g, v => { ST.g = v; renderStepper(); }, v => String(v));
  const R = macFor(ST.j, ST.g);
  const k = ST.step;
  const st = k >= 1 ? R.steps[Math.min(k, 8) - 1] : null;
  const names = [B('清除', 'clear'), 'b7', 'b6', 'b5', 'b4', 'b3', 'b2', 'b1', 'b0', B('加 C', '+C')];
  $('#stChips').innerHTML = names.map((n, i) => `<button type="button" data-i="${i}" class="${i === k ? 'cur' : i < k ? 'done' : ''}">${n}</button>`).join('');
  $$('#stChips button').forEach(b => b.addEventListener('click', () => { stopPlay(); ST.step = +b.dataset.i; renderStepper(); }));
  const r0 = (ST.g * 4 + ST.j) * 2;
  let ex;
  if (k === 0) ex = B(`清除：累加器歸零。從權重 bit 7 開始，每拍讀一個 row，算 Y[${ST.g}][${ST.j}]。`, `Clear: the accumulator starts at 0. Starting from weight bit 7, each cycle reads one row to compute Y[${ST.g}][${ST.j}].`);
  else if (k <= 8) {
    const op = st.first ? `A = ${st.sub ? '−' : '+'}S` : `A = 2A ${st.sub ? '−' : '+'} S`;
    ex = B(`讀權重 row ${ST.j * 8 + st.b}（j = ${ST.j}, b = ${st.b}）。group ${ST.g} 的 16 個 NAND word 加起來 S = ${neg(st.S)}。${op} = ${neg(st.A)}。`,
      `Read weight row ${ST.j * 8 + st.b} (j = ${ST.j}, b = ${st.b}). The 16 NAND words of group ${ST.g} add up to S = ${neg(st.S)}. ${op} = ${neg(st.A)}.`);
  } else ex = B(`最後加常數 C = ${sgn(R.C)}，得到 y = ${neg(R.y)}，寫進 DOMEM row ${r0}、${r0 + 1}。`, `Finally add C = ${sgn(R.C)} to get y = ${neg(R.y)}, written to DOMEM rows ${r0} and ${r0 + 1}.`);
  $('#stExplain').innerHTML = ex;
  const x = ST.X[ST.g];
  let h = `<thead><tr><th></th><th></th><th></th><th colspan="8">x[g][i] bit 7…0</th><th></th><th colspan="8">DOUT = NAND</th><th></th></tr><tr><th>i</th><th>wl_w</th><th></th>` +
    [7, 6, 5, 4, 3, 2, 1, 0].map(b => `<th>${b}</th>`).join('') + '<th></th>' + [7, 6, 5, 4, 3, 2, 1, 0].map(b => `<th>${b}</th>`).join('') + `<th>${st ? 'd_i' : 'x_i'}</th></tr></thead><tbody>`;
  for (let i = 0; i < 16; i++) {
    const p = pat(x[i], 8);
    h += `<tr><td class="idx">${i}</td>` + (st ? `<td class="${st.wb[i] ? 'w1' : 'w0'}">${st.wb[i]}</td>` : '<td class="w0"></td>') + '<td class="gap"></td>';
    for (let b = 7; b >= 0; b--) { const v = (p >> b) & 1; h += `<td class="${v ? 'b1' : ''}">${v}</td>`; }
    h += '<td class="gap"></td>';
    for (let b = 7; b >= 0; b--) { if (!st) { h += '<td class="d1"></td>'; continue; } const v = (st.dout[i] >> b) & 1; h += `<td class="${v ? 'd1' : 'd0'}">${v}</td>`; }
    h += `<td class="val">${st ? neg(st.dval[i]) : neg(x[i])}</td></tr>`;
  }
  $('#bitTbl').innerHTML = h + '</tbody>';
  renderTree(st);
  let t = `<thead><tr><th>${B('拍', 'cycle')}</th><th>b</th><th>row</th><th>wl_w</th><th class="num">S</th><th>${B('運算', 'op')}</th><th class="num">A</th></tr></thead><tbody>`;
  R.steps.forEach((s, i) => {
    if (i + 1 > Math.min(k, 8)) return;
    const wl = s.wb.reduce((a, v, ii) => a | (v << ii), 0);
    t += `<tr class="${i + 1 === k ? 'cur' : ''}"><td>${i + 1}</td><td>${s.b}</td><td>${ST.j * 8 + s.b}</td><td>0x${hex(wl, 4)}</td><td class="num">${neg(s.S)}</td><td>${s.first ? (s.sub ? 'A = −S' : 'A = +S') : (s.sub ? 'A = 2A − S' : 'A = 2A + S')}</td><td class="num">${neg(s.A)}</td></tr>`;
  });
  if (k === 9) t += `<tr class="cur"><td>9</td><td>—</td><td>—</td><td>—</td><td class="num">C = ${sgn(R.C)}</td><td>y = A + C</td><td class="num">${neg(R.y)}</td></tr>`;
  if (k === 0) t += `<tr><td colspan="7" class="muted">${B('還沒開始，按「下一拍」。', 'Not started. Press Next.')}</td></tr>`;
  $('#traceTbl').innerHTML = t + '</tbody>';
  $('#finalEq').innerHTML = k === 9
    ? `y = ${neg(R.A)} ${R.C < 0 ? '−' : '+'} ${fmt(Math.abs(R.C))} = <b>${neg(R.y)}</b>　${B('參考', 'reference')} Σx·w = ${neg(R.ref)}　<span class="${R.y === R.ref ? 'okmark' : 'badmark'}">${R.y === R.ref ? B('✓ 一致', '✓ match') : B('✗ 不一致', '✗ mismatch')}</span>`
    : `${B('8 拍後再加常數', 'After 8 cycles, add')} C = ${sgn(R.C)}　·　${B('參考答案', 'reference')} Σx·w = ${neg(R.ref)}`;
  let y = '<thead><tr><th></th>' + [0, 1, 2, 3].map(j => `<th class="num">j = ${j}</th>`).join('') + '</tr></thead><tbody>';
  for (let g = 0; g < 2; g++) {
    y += `<tr><th>g = ${g}</th>`;
    for (let j = 0; j < 4; j++) { const r = macFor(j, g); y += `<td class="${j === ST.j && g === ST.g ? 'sel' : ''}" data-j="${j}" data-g="${g}">${neg(r.y)} <span class="${r.y === r.ref ? 'okmark' : 'badmark'}">${r.y === r.ref ? '✓' : '✗'}</span></td>`; }
    y += '</tr>';
  }
  $('#yTbl').innerHTML = y + '</tbody>';
  $$('#yTbl td').forEach(td => td.addEventListener('click', () => { ST.j = +td.dataset.j; ST.g = +td.dataset.g; renderStepper(); }));
}
function renderTree(st) {
  const svg = $('#treeSvg');
  svg.innerHTML = '';
  const xs = [4, 96, 184, 268, 350], bw = [56, 60, 62, 64, 74], wid = ['9b', '10b', '11b', '12b', '13b'];
  const lv = st ? st.lv : [Array(16).fill(null), Array(8).fill(null), Array(4).fill(null), Array(2).fill(null), [null]];
  const all = [Array.from({ length: 16 }, (_, i) => 12 + i * 16.6)];
  for (let l = 1; l < 5; l++) { const p = all[l - 1], q = []; for (let i = 0; i < p.length; i += 2) q.push((p[i] + p[i + 1]) / 2); all.push(q); }
  for (let l = 1; l < 5; l++) all[l].forEach((y, i) => {
    [all[l - 1][2 * i], all[l - 1][2 * i + 1]].forEach(cy => svg.appendChild(S('path', { d: `M${xs[l - 1] + bw[l - 1]} ${cy} C ${xs[l - 1] + bw[l - 1] + 18} ${cy}, ${xs[l] - 18} ${y}, ${xs[l]} ${y}`, fill: 'none', stroke: 'var(--line)', 'stroke-width': 1.2 })));
  });
  for (let l = 0; l < 5; l++) all[l].forEach((y, i) => {
    const v = lv[l][i], last = l === 4;
    svg.appendChild(S('rect', { x: xs[l], y: y - 7.5, width: bw[l], height: 15, rx: 3, fill: last ? 'var(--accent-soft)' : 'var(--surface-2)', stroke: last ? 'var(--accent)' : 'none' }));
    svg.appendChild(S('text', { x: xs[l] + bw[l] - 5, y: y + 4, 'text-anchor': 'end', class: 't-ink t-mono', 'font-size': 10.5 }, v === null ? '—' : neg(v)));
  });
  wid.forEach((w, l) => svg.appendChild(S('text', { x: xs[l] + bw[l] / 2, y: 296, 'text-anchor': 'middle', class: 't-mut t-mono', 'font-size': 10.5 }, w)));
  svg.appendChild(S('text', { x: xs[4] + bw[4] / 2, y: all[4][0] - 14, 'text-anchor': 'middle', class: 't-acc t-mono', 'font-size': 11 }, 'S'));
}
let playT = null;
function stopPlay() { if (playT) { clearInterval(playT); playT = null; $('#stPlay').innerHTML = B('自動播放', 'Play'); } }
$('#stNext').addEventListener('click', () => { stopPlay(); ST.step = Math.min(9, ST.step + 1); renderStepper(); });
$('#stPrev').addEventListener('click', () => { stopPlay(); ST.step = Math.max(0, ST.step - 1); renderStepper(); });
$('#stPlay').addEventListener('click', () => {
  if (playT) { stopPlay(); return; }
  if (ST.step >= 9) ST.step = 0;
  renderStepper();
  $('#stPlay').innerHTML = B('暫停', 'Pause');
  playT = setInterval(() => { ST.step++; renderStepper(); if (ST.step >= 9) stopPlay(); }, 1100);
});
function rerenderData() { renderStepper(); renderBitmaps(); renderEditors(); }
$('#randBtn').addEventListener('click', () => { stopPlay(); randomize(Math.floor(Math.random() * 1e9)); ST.step = 0; rerenderData(); });
$('#tbBtn').addEventListener('click', () => { stopPlay(); textbook(); rerenderData(); });
$('#loadTextbook').addEventListener('click', () => { stopPlay(); textbook(); rerenderData(); howOpen = true; selectBlock('ccu', false, true); jump('#w-stepper'); });
$('#xSgn').addEventListener('change', e => { ST.xS = e.target.checked; ST.X = ST.X.map(r => r.map(v => reinterp(v, ST.xS))); rerenderData(); });
$('#wSgn').addEventListener('change', e => { ST.wS = e.target.checked; ST.W = ST.W.map(r => r.map(v => reinterp(v, ST.wS))); rerenderData(); });
const clampV = (v, s) => { v = Math.round(+v || 0); return s ? Math.max(-128, Math.min(127, v)) : Math.max(0, Math.min(255, v)); };
function renderEditors() {
  let x = '<thead><tr><th>i</th>' + Array.from({ length: 16 }, (_, i) => `<th>${i}</th>`).join('') + '</tr></thead><tbody>';
  for (let g = 0; g < 2; g++) x += `<tr><th>x[${g}]</th>` + ST.X[g].map((v, i) => `<td><input type="number" id="ex-${g}-${i}" data-g="${g}" data-i="${i}" value="${v}" style="width:62px" aria-label="x[${g}][${i}]"></td>`).join('') + '</tr>';
  $('#xEdit').innerHTML = x + '</tbody>';
  let w = '<thead><tr><th>i</th>' + [0, 1, 2, 3].map(j => `<th>W[i][${j}]</th>`).join('') + '</tr></thead><tbody>';
  for (let i = 0; i < 16; i++) w += `<tr><th>${i}</th>` + [0, 1, 2, 3].map(j => `<td><input type="number" id="ew-${i}-${j}" data-i="${i}" data-j="${j}" value="${ST.W[i][j]}" style="width:66px" aria-label="W[${i}][${j}]"></td>`).join('') + '</tr>';
  $('#wEdit').innerHTML = w + '</tbody>';
  $$('#xEdit input').forEach(inp => inp.addEventListener('change', () => { const v = clampV(inp.value, ST.xS); inp.value = v; ST.X[+inp.dataset.g][+inp.dataset.i] = v; renderStepper(); renderBitmaps(); }));
  $$('#wEdit input').forEach(inp => inp.addEventListener('change', () => { const v = clampV(inp.value, ST.wS); inp.value = v; ST.W[+inp.dataset.i][+inp.dataset.j] = v; renderStepper(); renderBitmaps(); }));
}
$('#copyTv').addEventListener('click', () => {
  const R = macFor(ST.j, ST.g);
  const lines = [`# CCU test vector  j=${ST.j} g=${ST.g}  x_signed=${+ST.xS} w_signed=${+ST.wS}  B=8 K=16  C=${R.C}`,
    '# ws_addr  wl_w[15:0]  ccu_in[127:0]{row15..row0}            first sub      S        A'];
  R.steps.forEach(s => {
    const wl = s.wb.reduce((a, v, i) => a | (v << i), 0);
    const ci = s.dout.slice().reverse().map(d => hex(d, 2)).join('');
    lines.push(`  ${String(ST.j * 8 + s.b).padStart(2)}      ${hex(wl, 4)}       ${ci}  ${+s.first}     ${+s.sub}  ${String(s.S).padStart(6)}  ${String(s.A).padStart(8)}`);
  });
  lines.push(`# fin: y = A + C = ${R.y}   ref = ${R.ref}   domem rows ${(ST.g * 4 + ST.j) * 2} (lo=0x${hex((R.y >>> 0) & 0xffff, 4)}) ${(ST.g * 4 + ST.j) * 2 + 1} (hi=0x${hex((R.y >>> 16) & 0xffff, 4)})`);
  const txt = lines.join('\n');
  const btn = $('#copyTv');
  const done = ok => { btn.innerHTML = ok ? B('已複製', 'Copied') : B('請手動複製下方文字', 'Copy the text below'); setTimeout(() => { btn.innerHTML = B('複製測試向量', 'Copy test vector'); }, 1800); };
  const fallback = () => {
    let ta = $('#tvFallback');
    if (!ta) { ta = document.createElement('textarea'); ta.id = 'tvFallback'; ta.rows = 12; ta.style.cssText = 'width:100%;font:12px var(--font-mono);background:var(--surface-2);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:10px'; $('#w-stepper').appendChild(ta); }
    ta.value = txt; ta.focus(); ta.select(); done(false);
  };
  try { navigator.clipboard.writeText(txt).then(() => done(true), fallback); } catch (e) { fallback(); }
});

// =====================================================================
// FSM
// =====================================================================
let selSt = 'MAC';
const CTX = {};
function cycText(key) {
  const ph = CTX.ph, G = CTX.G || 2;
  if (!key || !ph) return null;
  const n = { pufEval: ph.pufEval, keyRecon: ph.helper + ph.eccKdf, wload: ph.wload, xin: ph.xin(G), mac: CTX.mac, post: ph.post(G), out: ph.out(G), zeroize: 32 }[key];
  return n === undefined ? null : n;
}
function buildFsm() {
  const svg = $('#fsmSvg');
  svg.innerHTML = '';
  const F = D.fsm;
  if (!F) return;
  const defs = S('defs');
  const m = S('marker', { id: 'arw2', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' });
  m.appendChild(S('path', { d: 'M0 0 L10 5 L0 10 Z', class: 'mk-m' }));
  defs.appendChild(m);
  svg.appendChild(defs);
  svgT(svg, { x: 20, y: 488, class: 't-mut', 'font-size': 11.5 }, { zh: '上排：開機一次　·　右邊：每批權重　·　左邊：每筆輸入', en: 'Top: once at power-up · Right: per weight batch · Left: per input' });
  F.edges.forEach(e => svg.appendChild(S('polyline', { points: e.p.map(p => p.join(',')).join(' '), class: 'edge' + (e.err ? ' err' : '') })));
  F.edges.forEach(e => {
    const variants = typeof e.l === 'string' ? [[null, e.l]] : [['zh-Hant', e.l.zh], ['en', enOf(e.l)]];
    variants.forEach(([lang, txt]) => {
      const g = S('g', { lang });
      const w = [...txt].reduce((a, c) => a + (c.charCodeAt(0) < 128 ? 6.3 : 11.2), 0) + 10;
      g.appendChild(S('rect', { x: e.at[0] - w / 2, y: e.at[1] - 11, width: w, height: 16, rx: 3, class: 'elbl-bg' }));
      g.appendChild(S('text', { x: e.at[0], y: e.at[1] + 1, 'text-anchor': 'middle', class: 'elbl' + (e.err ? ' err' : '') }, txt));
      svg.appendChild(g);
    });
  });
  F.states.forEach(s => {
    const g = S('g', { class: 'st' + (s.err ? ' err' : ''), 'data-s': s.id, tabindex: 0, role: 'button', 'aria-label': s.id });
    g.appendChild(S('rect', { x: s.x - 75, y: s.y - 23, width: 150, height: 46, rx: 8 }));
    g.appendChild(S('text', { x: s.x, y: s.y - 4, 'text-anchor': 'middle', class: 's1' }, s.id));
    svgT(g, { x: s.x, y: s.y + 13, 'text-anchor': 'middle', class: 's2' }, s.s2);
    g.addEventListener('click', () => selectState(s.id));
    g.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); selectState(s.id); } });
    svg.appendChild(g);
  });
  selectState(selSt);
}
function selectState(id) {
  const F = D.fsm;
  if (!F) return;
  selSt = id;
  $$('#fsmSvg .st').forEach(g => g.classList.toggle('sel', g.dataset.s === id));
  const s = F.states.find(x => x.id === id);
  if (!s) return;
  const n = cycText(s.cyc);
  const tag = n === null ? '' : `<span class="tag">${B(`約 ${fmt(n)} 拍`, `about ${fmt(n)} cycles`)}${s.cyc === 'mac' ? B('（依時序設定）', ' (from the timing settings)') : ''}</span>`;
  $('#stDetail').innerHTML = `<div class="row" style="margin-bottom:10px"><h3 class="mono">${esc(s.id)}</h3>${L(s.s2)}${tag}</div>
    <div class="grid2"><div class="stack"><p>${L(s.does)}</p><p class="small"><b>${B('離開條件：', 'Leaves when: ')}</b>${L(s.exit)}</p></div>
    <div><div class="dl-h">${B('會動到的訊號', 'Signals it drives')}</div><div class="row" style="gap:6px">${(s.sig || []).map(x => `<code>${esc(x)}</code>`).join('')}</div></div></div>`;
}

// =====================================================================
// Signal table (gathered from every block file)
// =====================================================================
let sigOwner = 'all';
function allSignals() {
  const out = [];
  (cfg.blocks || []).forEach(id => { const b = D.blocks[id]; if (b) (b.signals || []).forEach(s => out.push({ s, id, o: ownerKey(b), owners: b.owner || [] })); });
  return out;
}
function renderSigChips() {
  const host = $('#sigChips');
  const n = allSignals().length;
  host.innerHTML = `<button type="button" data-g="all" aria-pressed="${sigOwner === 'all'}">${B('全部', 'All')} ${n}</button>` +
    (cfg.team || []).map(t => `<button type="button" data-g="${esc(t.id)}" data-o="${esc(t.id)}" aria-pressed="${sigOwner === t.id}"><i class="dot"></i>${esc(t.name)}</button>`).join('');
  $$('button', host).forEach(b => b.addEventListener('click', () => { sigOwner = b.dataset.g; renderSigChips(); renderSigTable(); }));
}
function renderSigTable() {
  const q = $('#sigSearch').value.trim().toLowerCase();
  const all = allSignals();
  const rows = all.filter(r => (sigOwner === 'all' || r.owners.includes(sigOwner)) && (!q || [r.s.name, r.s.zh, r.s.en, r.id].join(' ').toLowerCase().includes(q)));
  $('#sigTbl').innerHTML = `<thead><tr><th>${B('訊號', 'Signal')}</th><th>${B('寬度', 'Width')}</th><th>${B('從 → 到', 'From → to')}</th><th>${B('說明', 'Meaning')}</th><th>${B('檔案', 'File')}</th></tr></thead><tbody>` +
    rows.map(r => `<tr><td class="nw"><span class="dot" data-o="${r.o}"></span> <code>${esc(r.s.name)}</code>${r.s.imp ? ` <span class="tag imp">${B('改善', 'improvement')}</span>` : ''}</td><td class="mono nw">${esc(r.s.w)}</td><td class="nw">${ep(r.s.from)} → ${ep(r.s.to)}</td><td>${L({ zh: r.s.zh, en: r.s.en })}</td><td class="nw"><a href="#blocks" data-goto="${esc(r.id)}" class="mono small">${esc(r.id)}.js</a></td></tr>`).join('') + '</tbody>';
  $('#sigCount').innerHTML = B(`顯示 ${rows.length} / ${all.length} 條。`, `Showing ${rows.length} of ${all.length}.`);
  $$('#sigTbl [data-goto]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); selectBlock(a.dataset.goto, false); jump('#blocks'); }));
}
$('#sigSearch').addEventListener('input', renderSigTable);

// =====================================================================
// Timing simulator
// =====================================================================
const SIM = { mode: 'base', G: 2 };
function simParams() {
  return { mode: SIM.mode, G: SIM.G, B: +$('#bw').value, twr: +$('#twr').value, tcim: +$('#tcim').value, ttree: +$('#ttree').value, tdw: +$('#tdw').value,
    fold: $('#fold').checked, hold: $('#hold').checked, wSigned: true };
}
function bindSeg(sel, key, cast) {
  $$(sel + ' button').forEach(b => b.addEventListener('click', () => {
    SIM[key] = cast(b.dataset.v);
    $$(sel + ' button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    runSim();
  }));
}
bindSeg('#modeSeg', 'mode', String);
bindSeg('#gnSeg', 'G', Number);
['twr', 'tcim', 'ttree', 'tdw', 'bw'].forEach(id => $('#' + id).addEventListener('input', () => { $('#' + id + 'O').textContent = $('#' + id).value; runSim(); }));
['fold', 'hold'].forEach(id => $('#' + id).addEventListener('change', runSim));
function setSim(o) {
  if (o.mode) { SIM.mode = o.mode; $$('#modeSeg button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v === o.mode))); }
  if (o.G) { SIM.G = o.G; $$('#gnSeg button').forEach(x => x.setAttribute('aria-pressed', String(+x.dataset.v === o.G))); }
  ['twr', 'tcim', 'ttree', 'tdw', 'bw'].forEach(k => { if (o[k] !== undefined) { $('#' + k).value = o[k]; $('#' + k + 'O').textContent = o[k]; } });
  ['fold', 'hold'].forEach(k => { if (o[k] !== undefined) $('#' + k).checked = o[k]; });
  runSim();
}
function initSimDefaults() {
  const set = (id, v) => { const el = $('#' + id); el.value = v; const o = $('#' + id + 'O'); if (o) o.textContent = el.value; };
  set('twr', param('weight-sram', 'twr', 1));
  set('tcim', param('damem', 'tcim', 1));
  set('ttree', param('ccu', 'ttree', 1));
  set('tdw', param('domem', 'tdw', 1));
  set('spiR', param('spi', 'spiRatio', 4));
  set('spiL', param('spi', 'lanes', 1));
  set('tmvE', param('puf', 'tmvE', 7));
  set('cpr', param('ascon', 'cpr', 1));
  $('#paramSrc').innerHTML = B('滑桿預設值來自區塊檔：t_wr ← weight-sram.js、t_cim ← damem.js、t_tree ← ccu.js、t_dw ← domem.js。', 'Slider defaults come from the block files: t_wr ← weight-sram.js, t_cim ← damem.js, t_tree ← ccu.js, t_dw ← domem.js.');
}
const MODE_N = { base: ['原版', 'Original'], reuse: ['權重重用', 'Weight reuse'], buf: ['重用＋緩衝', 'Reuse + buffer'] };
function runSim() {
  const p = simParams();
  const sch = M.schedule(p);
  const all = ['base', 'reuse', 'buf'].map(m => ({ m, s: M.schedule({ ...p, mode: m }) }));
  const base = all[0].s, d = sch.total - base.total;
  $('#simMetrics').innerHTML = [
    [fmt(sch.total), B('MAC 總拍數', 'MAC cycles'), p.mode === 'base' ? '' : `<em class="${d < 0 ? 'down' : d > 0 ? 'up' : ''}">${d === 0 ? B('與原版相同', 'same as original') : B(`${d > 0 ? '+' : ''}${d} 拍 vs 原版`, `${d > 0 ? '+' : ''}${d} vs original`)}</em>`],
    [sch.cnt.reads, B('權重 SRAM 讀取', 'weight SRAM reads'), ''],
    [sch.cnt.evals, B('DAMEM 評估', 'DAMEM evaluations'), ''],
    [sch.cnt.trees, B('加法樹運算', 'adder-tree ops'), ''],
    [sch.cnt.writes, B('DOMEM 寫入', 'DOMEM writes'), ''],
    [Math.round(100 * sch.busy.TR / sch.total) + '%', B('加法樹忙碌', 'adder tree busy'), '']
  ].map(([v, l, e]) => `<div><b>${v}</b><span>${l}</span>${e}</div>`).join('');
  const maxT = Math.max(...all.map(a => a.s.total)), maxR = Math.max(...all.map(a => a.s.cnt.reads));
  const nm = m => B(MODE_N[m][0], MODE_N[m][1]);
  $('#cmpCycles').innerHTML = all.map(a => `<div class="cmpbar"><span>${nm(a.m)}</span><div><div class="bar ${a.m === p.mode ? 'cur' : ''}" style="width:${100 * a.s.total / maxT}%"></div></div><span class="v">${a.s.total}</span></div>`).join('');
  $('#cmpReads').innerHTML = all.map(a => `<div class="cmpbar"><span>${nm(a.m)}</span><div><div class="bar ${a.m === p.mode ? 'cur' : ''}" style="width:${100 * a.s.cnt.reads / maxR}%;${a.m === p.mode ? '' : 'background:var(--alex)'}"></div></div><span class="v">${a.s.cnt.reads}</span></div>`).join('');
  let zh, en;
  if (p.G === 1) { zh = '只有一組輸入時沒有東西可以重用，差別只剩結果緩衝。'; en = 'With one input set there is nothing to reuse; only the result buffer makes a difference.'; }
  else {
    const [b, r, f] = all.map(a => a.s);
    zh = `原版 ${b.total} 拍、重用 ${r.total} 拍、重用＋緩衝 ${f.total} 拍；權重讀取 ${b.cnt.reads} → ${r.cnt.reads} 次。`;
    en = `Original ${b.total} cycles, reuse ${r.total}, reuse + buffer ${f.total}. Weight reads ${b.cnt.reads} → ${r.cnt.reads}.`;
    if (p.twr === 1) { zh += 't_wr = 1 時加法樹幾乎一直在忙，重用主要省的是讀取能量。把 t_wr 調到 2 看看。'; en += ' At t_wr = 1 the adder tree is almost always busy, so reuse mostly saves read energy. Try t_wr = 2.'; }
    else { const pct = Math.round(100 * b.busy.WS / b.total); zh += `t_wr = ${p.twr} 時，原版卡在權重 SRAM（忙 ${pct}%），重用後讀取減半。`; en += ` At t_wr = ${p.twr} the original waits on the weight SRAM (busy ${pct}%); reuse halves the reads.`; }
    if (p.tcim > 1 && p.mode !== 'base' && !p.hold) { zh += '評估超過 1 拍時，打開「第二組用 DOUT 暫存器」看看差別。'; en += ' With evaluate above 1 cycle, try the DOUT register option.'; }
  }
  zh += '拍數少不等於比較快，還要乘上時脈週期。'; en += ' Fewer cycles is not always faster; multiply by the clock period.';
  $('#simInsight').innerHTML = B(zh, en);
  renderTimeline(sch);
  renderCycTable(sch);
  CTX.mac = sch.total; CTX.G = p.G;
  CTX.mac1 = M.schedule({ ...p, G: 1 }).total;
  CTX.mac2 = M.schedule({ ...p, G: 2 }).total;
  runPhases();
  selectState(selSt);
}
function renderTimeline(sch) {
  const T = sch.total, cw = 18, top = 24, gh = 32, wh = 22, sepH = 24;
  const G_ROWS = [['J', { zh: '輸出通道', en: 'output' }, 'j'], ['WS', { zh: '權重 SRAM', en: 'weight SRAM' }, { zh: '讀 row', en: 'read row' }, 'alex'], ['DA', 'DAMEM', { zh: '評估＋MUX', en: 'eval + MUX' }, 'irene'],
    ['TR', { zh: '加法樹', en: 'adder tree' }, 'CCU', 'ana'], ['AC', { zh: '累加器', en: 'accumulator' }, 'CCU', 'ana'], ['DM', 'DOMEM', { zh: '寫回', en: 'write back' }, 'hans']];
  if (sch.useBuf) G_ROWS.push(['RB', { zh: '結果緩衝', en: 'result buffer' }, { zh: '筆數', en: 'entries' }, 'hans']);
  const sig = M.signals(sch);
  const W_ROWS = [['clk', 'clk', 'clk'], ['ws_rd_en', 'ws_rd_en', 'b'], ['ws_addr', 'ws_addr', 'bus'], ['wdrv_load', 'wdrv_load', 'b'], ['da_en', 'da_en', 'b'], ['grp_sel', 'grp_sel', 'bus'],
    ['ccu_en', 'ccu_en', 'b'], ['acc_we', 'acc_we', 'b'], ['acc_sel', 'acc_sel', 'bus'], ['ccu_first', 'ccu_first', 'b'], ['ccu_sub', 'ccu_sub', 'b'], ['ccu_fin', 'ccu_fin', 'b'], ['dm_we', 'dm_we', 'b'], ['dm_addr', 'dm_waddr', 'bus']];
  if (sch.reuse && sch.p.hold) W_ROWS.splice(6, 0, ['hold_sel', 'hold_sel', 'b']);
  if (sch.useBuf) W_ROWS.push(['rb_cnt', 'rb_count', 'bus']);
  const H = top + G_ROWS.length * gh + sepH + W_ROWS.length * wh + 6, W = T * cw + 8;
  const lab = $('#tLab'), svg = $('#tSvg');
  lab.innerHTML = ''; svg.innerHTML = '';
  lab.setAttribute('width', 118); lab.setAttribute('height', H); lab.setAttribute('viewBox', `0 0 118 ${H}`);
  svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svgT(lab, { x: 10, y: 16, class: 'g-lab2' }, { zh: '拍 →', en: 'cycle →' });
  G_ROWS.forEach((r, i) => {
    const y = top + i * gh;
    svg.appendChild(S('rect', { x: 0, y, width: W, height: gh, class: 'g-row' + (i % 2 ? ' alt' : '') }));
    lab.appendChild(S('rect', { x: 0, y, width: 118, height: gh, class: 'g-row' + (i % 2 ? ' alt' : '') }));
    if (r[3]) lab.appendChild(S('circle', { cx: 12, cy: y + gh / 2, r: 4, fill: `var(--${r[3]})` }));
    svgT(lab, { x: 22, y: y + 14, class: 'g-lab' }, r[1]);
    svgT(lab, { x: 22, y: y + 27, class: 'g-lab2', 'font-size': 10 }, r[2]);
  });
  const wy0 = top + G_ROWS.length * gh + sepH;
  svgT(lab, { x: 10, y: wy0 - 7, class: 'g-lab2' }, { zh: '控制訊號', en: 'control signals' });
  svg.appendChild(S('line', { x1: 0, y1: wy0 - 2, x2: W, y2: wy0 - 2, class: 'g-grid' }));
  W_ROWS.forEach((r, i) => {
    const y = wy0 + i * wh;
    if (i % 2) { svg.appendChild(S('rect', { x: 0, y, width: W, height: wh, class: 'g-row alt' })); lab.appendChild(S('rect', { x: 0, y, width: 118, height: wh, class: 'g-row alt' })); }
    lab.appendChild(S('text', { x: 10, y: y + 15, class: 'g-lab2', fill: 'var(--ink)' }, r[1]));
  });
  for (let c = 0; c <= T; c++) {
    const x = c * cw;
    if (c % 4 === 0) svg.appendChild(S('line', { x1: x, y1: top - 4, x2: x, y2: H, class: 'g-grid' }));
    if (c % 8 === 0 && c < T) svg.appendChild(S('text', { x: x + 2, y: 14, class: 'g-tick' }, c));
  }
  const rowY = k => top + G_ROWS.findIndex(r => r[0] === k) * gh;
  const ownOf = { WS: 'alex', DA: 'irene', TR: 'ana', AC: 'ana', DM: 'hans', RB: 'hans' };
  function box(k, s, e, label, title, g1, oddj) {
    const y = rowY(k);
    const r = S('rect', { x: s * cw + 1, y: y + 5, width: Math.max(2, (e - s) * cw - 2), height: gh - 10, rx: 3, class: 'op' + (g1 ? ' g1' : ''), 'data-o': ownOf[k] });
    if (oddj && !g1) r.setAttribute('style', 'fill:var(--surface)');
    r.appendChild(S('title', null, title));
    svg.appendChild(r);
    if (label) svg.appendChild(S('text', { x: (s + e) / 2 * cw, y: y + gh / 2 + 3.5, 'text-anchor': 'middle', class: 'op-t' }, label));
  }
  const c_ = tl('拍', 'cycle');
  for (const o of sch.ops) {
    if (o.k === 'R') box('WS', o.s, o.e, String(o.b), tl(`讀權重 row ${o.addr}（j = ${o.j}, b = ${o.b}）· ${c_} ${o.s}–${o.e - 1}`, `read weight row ${o.addr} (j = ${o.j}, b = ${o.b}) · ${c_} ${o.s}–${o.e - 1}`), false, o.j % 2);
    else if (o.k === 'CT') {
      if (o.daE > o.daS) box('DA', o.daS, o.daE, 'g' + o.g, tl(`DAMEM 評估，MUX 選 group ${o.g}（j = ${o.j}, b = ${o.b}）`, `DAMEM evaluates, MUX picks group ${o.g} (j = ${o.j}, b = ${o.b})`), o.g === 1);
      box('TR', o.trS, o.trS + 1, String(o.b), tl(`加法樹：S（j = ${o.j}, g = ${o.g}, b = ${o.b}）${o.hold ? '，來自 DOUT 暫存器' : ''}`, `adder tree: S (j = ${o.j}, g = ${o.g}, b = ${o.b})${o.hold ? ', from the DOUT register' : ''}`), o.g === 1);
      box('AC', o.acS, o.acS + 1, o.first ? '=' : (o.sub ? '−' : '+'), `acc${o.a} ${o.first ? '= ' + (o.sub ? '−S' : '+S') : '= 2A ' + (o.sub ? '− S' : '+ S')}${o.fin ? ' + C' : ''} (j = ${o.j}, g = ${o.g}, b = ${o.b})`, o.g === 1);
    } else if (o.k === 'F') box('AC', o.s, o.e, 'C', tl(`最後：acc${o.a} + C → Y[${o.g}][${o.j}]`, `final: acc${o.a} + C → Y[${o.g}][${o.j}]`), o.g === 1);
    else if (o.k === 'W') box('DM', o.s, o.e, o.half === 'lo' ? 'L' : 'H', tl(`寫 DOMEM row ${o.addr}：Y[${o.g}][${o.j}] ${o.half === 'lo' ? '低' : '高'} 16 bit`, `write DOMEM row ${o.addr}: ${o.half === 'lo' ? 'low' : 'high'} 16 bits of Y[${o.g}][${o.j}]`), o.g === 1);
  }
  const trj = Array(T).fill(null);
  sch.ops.forEach(o => { if (o.k === 'CT') trj[o.trS] = o.j; });
  let c0 = 0;
  for (let c = 1; c <= T; c++) {
    if (c === T || trj[c] !== trj[c0]) {
      if (trj[c0] !== null) {
        const y = rowY('J');
        svg.appendChild(S('rect', { x: c0 * cw + 1, y: y + 6, width: (c - c0) * cw - 2, height: gh - 12, rx: 3, class: 'jband' }));
        svg.appendChild(S('text', { x: (c0 + c) / 2 * cw, y: y + gh / 2 + 4, 'text-anchor': 'middle', class: 'op-t' }, 'j = ' + trj[c0]));
      }
      c0 = c;
    }
  }
  if (sch.useBuf) {
    const y = rowY('RB');
    for (let c = 0; c < T; c++) { const n = sch.rb[c]; if (n > 0) svg.appendChild(S('rect', { x: c * cw + 2, y: y + gh - 5 - n * 9, width: cw - 4, height: n * 9, rx: 2, class: 'op', 'data-o': 'hans' })); }
  }
  W_ROWS.forEach((r, i) => {
    const y = wy0 + i * wh, hi = y + 5, lo = y + wh - 5;
    if (r[2] === 'clk') {
      let d = `M0 ${lo}`;
      for (let c = 0; c < T; c++) { const x = c * cw; d += ` L${x} ${hi} L${x + cw / 2} ${hi} L${x + cw / 2} ${lo} L${x + cw} ${lo}`; }
      svg.appendChild(S('path', { d, class: 'wv-clk' }));
    } else if (r[2] === 'b') {
      const a = sig[r[0]];
      let d = '', prev = null;
      for (let c = 0; c < T; c++) { const v = a[c] ? 1 : 0; const yy = v ? hi : lo; if (prev === null) d = `M0 ${yy}`; else if (v !== prev) d += ` L${c * cw} ${prev ? hi : lo} L${c * cw} ${yy}`; prev = v; }
      d += ` L${T * cw} ${prev ? hi : lo}`;
      svg.appendChild(S('path', { d, class: 'wv' }));
    } else {
      const a = sig[r[0]];
      let s = 0;
      for (let c = 1; c <= T; c++) {
        if (c === T || a[c] !== a[s]) {
          const x0 = s * cw, x1 = c * cw, v = a[s];
          if (v === null || v === undefined) svg.appendChild(S('rect', { x: x0, y: hi + 3, width: x1 - x0, height: lo - hi - 6, class: 'wv-x' }));
          else {
            const mid = (hi + lo) / 2, kk = Math.min(3, (x1 - x0) / 3);
            svg.appendChild(S('polygon', { points: `${x0},${mid} ${x0 + kk},${hi} ${x1 - kk},${hi} ${x1},${mid} ${x1 - kk},${lo} ${x0 + kk},${lo}`, class: 'wv-bus' }));
            if (x1 - x0 >= 14) svg.appendChild(S('text', { x: (x0 + x1) / 2, y: mid + 3.5, 'text-anchor': 'middle', class: 'wv-t' }, String(v)));
          }
          s = c;
        }
      }
    }
  });
}
function renderCycTable(sch) {
  const T = sch.total, o = sch.occ;
  const cell = (k, c) => {
    const op = o[k][c];
    if (!op) return '';
    if (k === 'WS') return `row ${op.addr} (j${op.j} b${op.b})`;
    if (k === 'DA') return `${B('評估', 'eval')} · MUX→g${op.g}`;
    if (k === 'TR') return `S (j${op.j} g${op.g} b${op.b})`;
    if (k === 'AC') return op.k === 'F' ? `acc${op.a} + C → Y[${op.g}][${op.j}]` : `acc${op.a} ${op.first ? '=' : '= 2A'} ${op.sub ? '−' : '+'} S${op.fin ? ' + C' : ''}`;
    if (k === 'DM') return `row ${op.addr} ← Y[${op.g}][${op.j}] ${op.half === 'lo' ? B('低', 'lo') : B('高', 'hi')}`;
    return '';
  };
  let h = `<thead><tr><th>${B('拍', 'cycle')}</th><th>${B('權重 SRAM', 'weight SRAM')}</th><th>DAMEM</th><th>${B('加法樹', 'adder tree')}</th><th>${B('累加器', 'accumulator')}</th><th>DOMEM</th>${sch.useBuf ? `<th>${B('緩衝', 'buffer')}</th>` : ''}</tr></thead><tbody>`;
  for (let c = 0; c < T; c++) h += `<tr><td>${c}</td><td>${cell('WS', c)}</td><td>${cell('DA', c)}</td><td>${cell('TR', c)}</td><td>${cell('AC', c)}</td><td>${cell('DM', c)}</td>${sch.useBuf ? `<td>${sch.rb[c] || ''}</td>` : ''}</tr>`;
  $('#cycTbl').innerHTML = h + '</tbody>';
}

// =====================================================================
// Chip phases
// =====================================================================
const PH = [['puf', ['PUF 金鑰', 'PUF key'], '--p-puf'], ['wload', ['權重載入＋檢查', 'weight load + check'], '--p-load'], ['xin', ['輸入傳輸', 'input transfer'], '--p-xin'],
  ['mac', ['MAC＋寫回', 'MAC + write-back'], '--p-mac'], ['post', ['後處理', 'post-processing'], '--p-post'], ['out', ['輸出傳輸', 'output transfer'], '--p-out']];
function runPhases() {
  const q = { spiRatio: +$('#spiR').value, lanes: +$('#spiL').value, tmvE: +$('#tmvE').value, eccKdf: Math.max(0, +$('#eccK').value || 0), helperBits: Math.max(0, +$('#hlpB').value || 0), cpr: +$('#cpr').value, outInt8: $('#outF').value === '1' };
  const G = CTX.G || 2;
  const ph = M.phases(q, CTX.mac, CTX.mac1);
  CTX.ph = ph;
  const v = { puf: ph.puf, wload: ph.wload, xin: ph.xin(G), mac: ph.mac, post: ph.post(G), out: ph.out(G) };
  const bars = [[['首次推論（開機後第一次）', 'First inference after power-up'], ['puf', 'wload', 'xin', 'mac', 'post', 'out']],
    [['每次都重載權重', 'Weights reloaded every time'], ['wload', 'xin', 'mac', 'post', 'out']],
    [['權重已在晶片裡', 'Weights already on chip'], ['xin', 'mac', 'post', 'out']]];
  const maxT = bars[0][1].reduce((a, k) => a + v[k], 0);
  const P = k => PH.find(p => p[0] === k);
  $('#phKey').innerHTML = PH.map(([, n, c]) => `<span><i class="sw" style="background:var(${c})"></i>${B(n[0], n[1])}</span>`).join('');
  $('#phBars').innerHTML = bars.map(([n, ks]) => {
    const tot = ks.reduce((a, k) => a + v[k], 0);
    return `<div class="pbar"><div class="hdr"><span>${B(n[0], n[1])}</span><span><b>${fmt(tot)}</b> ${B('拍', 'cycles')} · MAC ${(100 * v.mac / tot).toFixed(1)}%</span></div>
      <div class="track" style="width:${100 * tot / maxT}%">${ks.map(k => `<span style="width:${100 * v[k] / tot}%;background:var(${P(k)[2]})" title="${esc(tl(P(k)[1][0], P(k)[1][1]))}: ${fmt(v[k])}"></span>`).join('')}</div>
      <div class="small muted mono">${ks.map(k => `${B(P(k)[1][0], P(k)[1][1])} ${fmt(v[k])}`).join(' · ')}</div></div>`;
  }).join('');
  renderAmort(v);
  renderBatch(ph);
}
function renderAmort(v) {
  const svg = $('#amortSvg');
  svg.innerHTML = '';
  const steady = v.xin + v.mac + v.post + v.out;
  const Ns = [1, 2, 4, 8, 16, 32, 64, 128, 256];
  const res = Ns.map(n => (v.puf + v.wload) / n + steady);
  const rel = Ns.map(n => v.puf / n + v.wload + steady);
  const maxY = Math.max(res[0], rel[0]) * 1.08;
  const Lx = 58, Rx = 440, Tp = 18, Bt = 220;
  const xs = i => Lx + (Rx - Lx) * i / (Ns.length - 1), ys = y => Bt - (Bt - Tp) * y / maxY;
  const step = Math.pow(10, Math.floor(Math.log10(maxY / 4)));
  const tick = [1, 2, 5, 10].map(m => m * step).find(t => maxY / t <= 6) || step * 10;
  for (let y = 0; y <= maxY; y += tick) {
    svg.appendChild(S('line', { x1: Lx, y1: ys(y), x2: Rx, y2: ys(y), class: 'chart-gd' }));
    svg.appendChild(S('text', { x: Lx - 6, y: ys(y) + 3.5, 'text-anchor': 'end', class: 'chart-t' }, fmt(y)));
  }
  Ns.forEach((n, i) => svg.appendChild(S('text', { x: xs(i), y: Bt + 16, 'text-anchor': 'middle', class: 'chart-t' }, n)));
  svgT(svg, { x: (Lx + Rx) / 2, y: Bt + 34, 'text-anchor': 'middle', class: 'chart-t' }, { zh: '同一批權重用了幾次（N）', en: 'Times one weight batch is used (N)' });
  svg.appendChild(S('line', { x1: Lx, y1: Bt, x2: Rx, y2: Bt, class: 'chart-ax' }));
  const line = (arr, color, dash) => svg.appendChild(S('polyline', { points: arr.map((y, i) => `${xs(i)},${ys(y)}`).join(' '), class: 'chart-ln', stroke: color, 'stroke-dasharray': dash || null }));
  line(rel, 'var(--p-load)');
  line(res, 'var(--accent)');
  line(Ns.map(() => v.mac), 'var(--ana)', '5 4');
  svg.appendChild(S('circle', { cx: xs(Ns.length - 1), cy: ys(res[Ns.length - 1]), r: 3.5, fill: 'var(--accent)' }));
  svgT(svg, { x: xs(2), y: ys(rel[2]) - 8, class: 'chart-t', fill: 'var(--p-load)' }, { zh: '每次重載權重', en: 'reload every time' });
  svgT(svg, { x: xs(4), y: ys(res[4]) - 8, class: 'chart-t', fill: 'var(--accent)' }, { zh: '權重留在晶片裡', en: 'weights stay on chip' });
  svgT(svg, { x: xs(5), y: ys(v.mac) - 6, class: 'chart-t', fill: 'var(--ana)' }, { zh: '只算 MAC', en: 'MAC only' });
  const a = fmt((v.puf + v.wload) / 256), io = fmt(v.xin + v.out), mc = fmt(v.mac);
  $('#amortText').innerHTML = B(`用 256 次後，PUF 和權重載入平均每次只剩 ${a} 拍；但輸入、輸出的 SPI 每次還要 ${io} 拍，MAC 只有 ${mc} 拍。`, `After 256 uses, PUF and weight loading average only ${a} cycles each time. Input and output over SPI still take ${io} cycles every time, while MAC takes ${mc}.`);
}
function renderBatch(ph) {
  const tarr = +$('#tarr').value;
  $('#tarrO').innerHTML = `${fmt(tarr)} ${B('拍', 'cycles')}`;
  const X1 = ph.xin(1);
  const L1 = X1 + CTX.mac1 + ph.post(1) + ph.out(1);
  const first = Math.max(tarr, X1) + X1 + CTX.mac2 + ph.post(2) + ph.out(2);
  const second = first - tarr;
  const per = (2 * X1 + CTX.mac2 + ph.post(2) + ph.out(2)) / 2;
  $('#batchTbl').innerHTML = `<thead><tr><th></th><th class="num">${B('第一筆延遲', '1st latency')}</th><th class="num">${B('第二筆延遲', '2nd latency')}</th><th class="num">${B('每筆拍數', 'cycles per input')}</th><th class="num">MAC</th></tr></thead><tbody>
    <tr><td>${B('一次一筆', 'one at a time')}</td><td class="num">${fmt(L1)}</td><td class="num">${fmt(L1)}</td><td class="num">${fmt(L1)}</td><td class="num">${fmt(CTX.mac1)}</td></tr>
    <tr><td>${B('兩筆一起', 'two together')}</td><td class="num">${fmt(first)}</td><td class="num">${fmt(second)}</td><td class="num">${fmt(per)}</td><td class="num">${fmt(CTX.mac2)}</td></tr></tbody>`;
}
['spiR', 'spiL', 'tmvE', 'cpr', 'outF'].forEach(id => $('#' + id).addEventListener('change', () => { runPhases(); selectState(selSt); }));
['eccK', 'hlpB'].forEach(id => $('#' + id).addEventListener('input', () => { runPhases(); selectState(selSt); }));
$('#tarr').addEventListener('input', () => renderBatch(CTX.ph));

// =====================================================================
// Improvements, experiments, extensions, team
// =====================================================================
function renderImprove() {
  const I = D.improve;
  if (!I) return;
  $('#rqText').innerHTML = L(I.question);
  $('#impCards').innerHTML = I.items.map((m, i) => `<div class="card"><span class="num">${B('改善', 'Improvement')} ${i + 1}</span><h4>${L(m.title)}</h4>
    <dl><dt>${B('改什麼', 'Change')}</dt><dd>${L(m.what)}</dd><dt>${B('代價', 'Cost')}</dt><dd>${L(m.cost)}</dd><dt>${B('好處', 'Gain')}</dt><dd>${L(m.gain)}</dd></dl>
    <div class="row"><button class="btn" type="button" data-imp="${i}">${L(m.btn)}</button></div></div>`).join('');
  $$('#impCards [data-imp]').forEach(b => b.addEventListener('click', () => {
    const m = I.items[+b.dataset.imp];
    if (m.preset) { setSim(m.preset); jump('#timing'); } else jump('#phBars');
  }));
  $('#expCards').innerHTML = I.experiments.map((e, i) => `<div class="card"><span class="num">${B('實驗', 'Experiment')} ${i + 1}</span><h4>${L(e.title)}</h4>
    <p class="small"><b>${B('要量：', 'Measure: ')}</b>${L(e.measure)}</p><p class="small"><b>${B('注意：', 'Note: ')}</b>${L(e.note)}</p>
    <div class="row">${e.buttons.map((bt, k) => `<button class="btn" type="button" data-e="${i}" data-k="${k}">${L(bt.label)}</button>`).join('')}</div></div>`).join('');
  $$('#expCards [data-e]').forEach(b => b.addEventListener('click', () => {
    const bt = I.experiments[+b.dataset.e].buttons[+b.dataset.k];
    if (bt.preset) setSim(bt.preset);
    jump(bt.jump || '#timing');
  }));
}
let extF = 'all';
const WHEN = { v1: ['第一版就能做', 'v1'], circuit: ['看電路結果', 'depends on circuit'], later: ['之後', 'later'], research: ['研究方向', 'research'] };
function renderExt() {
  const E = D.extensions || [];
  $('#extChips').innerHTML = ['all', ...Object.keys(WHEN)].map(c => `<button type="button" data-c="${c}" aria-pressed="${extF === c}">${c === 'all' ? B('全部', 'All') : B(WHEN[c][0], WHEN[c][1])}</button>`).join('');
  $$('#extChips button').forEach(b => b.addEventListener('click', () => { extF = b.dataset.c; renderExt(); }));
  const rows = E.filter(r => extF === 'all' || r.when === extF);
  $('#extTbl').innerHTML = `<thead><tr><th>${B('時機', 'When')}</th><th>${B('延伸', 'Extension')}</th><th>${B('好處', 'Gain')}</th><th>${B('代價', 'Cost')}</th></tr></thead><tbody>` +
    rows.map(r => `<tr><td class="nw"><span class="tag${r.when === 'v1' ? ' imp' : ''}">${WHEN[r.when] ? B(WHEN[r.when][0], WHEN[r.when][1]) : esc(r.when)}</span></td><td><b>${L(r.name)}</b></td><td>${L(r.gain)}</td><td>${L(r.cost)}</td></tr>`).join('') + '</tbody>';
}
function siteUrl() {
  if (cfg.site) return cfg.site;
  if (/\.github\.io$/i.test(location.hostname)) return location.origin + location.pathname.replace(/index\.html$/, '');
  const parts = (cfg.repo || '').split('/');
  return parts.length === 2 && parts[0] ? `https://${parts[0].toLowerCase()}.github.io/${parts[1]}/` : '';
}
function fillCfg() {
  $('#courseLine').textContent = `${cfg.course ? cfg.course + ' · ' : ''}65 nm digital CIM`;
  const url = siteUrl();
  $$('.cfg-pages').forEach(a => { a.textContent = url || '—'; if (url) a.href = url; else a.removeAttribute('href'); });
  $$('.cfg-path').forEach(el => { el.textContent = repoPath() || './'; });
  $$('.cfg-repo').forEach(el => {
    el.innerHTML = cfg.repo
      ? `<a href="https://github.com/${esc(cfg.repo)}/tree/${esc(cfg.branch || 'main')}/${esc(repoPath())}" target="_blank" rel="noopener">github.com/${esc(cfg.repo)}</a>`
      : B('還沒設定：在 <code>content/config.js</code> 填 <code>repo</code>，「在 GitHub 編輯」連結才會出現。', 'Not set: fill in <code>repo</code> in <code>content/config.js</code> to show “Edit on GitHub” links.');
  });
}

// ---------------- boot ----------------
function loadMissingBlocks() {
  const missing = (cfg.blocks || []).filter(id => !D.blocks[id]);
  return Promise.all(missing.map(id => new Promise(res => {
    const s = document.createElement('script');
    s.src = fileOf(id);
    s.onload = res;
    s.onerror = () => { D.errors.push({ file: fileOf(id), msg: 'file not found' }); res(); };
    document.body.appendChild(s);
  })));
}
loadMissingBlocks().then(() => {
  showErrors();
  initNav();
  buildArch();
  renderWho();
  renderBitmaps();
  renderPuf();
  renderStepper();
  renderEditors();
  selectBlock(selBlk, false);
  renderSigChips();
  renderSigTable();
  buildFsm();
  initSimDefaults();
  renderImprove();
  renderExt();
  fillCfg();
  setLang(store.get('cim-lang', 'zh'), false);
  runSim();
  const h = decodeURIComponent((location.hash || '').slice(1));
  if (h && D.blocks[h]) selectBlock(h, true);
  else if (h && document.getElementById(h)) jump(document.getElementById(h));
});
})();
