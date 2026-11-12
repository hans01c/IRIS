// 頁面程式：讀 CIM.data（各內容檔登記的資料）並畫出整個頁面。
// Page code: reads CIM.data (registered by the content files) and draws the page.
// 10/25：架構、模擬器、狀態機都改成 Irene 的 docs/architecture。10/30 起只顯示有安全的版本。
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
const neg = n => (n < 0 ? '−' + fmt(-n) : fmt(n));
const pct = (a, b) => (b ? Math.round(100 * a / b) : 0);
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
const OPTIONAL = cfg.optional || [];
const ALL_IDS = [...(cfg.blocks || []), ...OPTIONAL];
const TEAM = Object.fromEntries((cfg.team || []).map(t => [t.id, t]));
const isOptional = id => OPTIONAL.includes(id);
const ownerKey = b => (!b || !b.owner || !b.owner.length ? 'mix' : b.owner.length > 1 ? 'mix' : b.owner[0]);
const ownChip = id => `<span class="own" data-o="${esc(id)}">${esc(TEAM[id] ? TEAM[id].name : id)}</span>`;
const STAGE = { plan: ['規劃中', 'Planning'], design: ['設計中', 'Designing'], verify: ['驗證中', 'Verifying'], done: ['完成', 'Done'] };
const stagePill = s => { const t = STAGE[s] || STAGE.plan; return `<span class="stage ${esc(s || 'plan')}">${B(t[0], t[1])}</span>`; };
const EP = {
  host: ['主機', 'host'], all: ['全晶片', 'whole chip'], pad: ['腳位', 'pin'], tie: ['固定電位', 'tie-off'],
  csr: ['設定暫存器', 'registers'], srams: ['三塊 SRAM', 'the SRAMs']
};
// 安全選項的檔案還寫著 10/19 的 id ｜ the security-option files still use 10/19 ids
const ALIAS = { spi: 'serial', sequencer: 'controller' };
const ep = id => { const k = D.blocks[id] ? id : ALIAS[id]; return D.blocks[k] ? L(D.blocks[k].short || D.blocks[k].name) : EP[id] ? B(EP[id][0], EP[id][1]) : esc(id); };
const fileOf = id => `blocks/${id}.js`;
const repoPath = () => (cfg.path ? String(cfg.path).replace(/^\/+|\/+$/g, '') + '/' : '');
const editUrl = id => (cfg.repo ? `https://github.com/${cfg.repo}/edit/${cfg.branch || 'main'}/${repoPath()}${fileOf(id)}` : '');
const param = (blockId, key, dflt) => { const b = D.blocks[blockId]; const p = b && b.params && b.params[key]; return p && typeof p.value === 'number' ? p.value : dflt; };
const imgSrc = p => (D.img && D.img[p]) || p;   // tools/build.js inlines drawings as data URIs
// 10/19 頁面就有的區塊 id；其他是 10/25 新增的 ｜ ids that existed on the 10/19 page; the rest are new on 10/25
const OLD_IDS = new Set(['weight-sram', 'puf', 'wl-driver', 'damem', 'ccu', 'domem', 'padframe', 'ascon']);
const sigName = n => String(n).split(' / ').map(x => `<code>${esc(x)}</code>`).join(' / ');
const blockLabel = id => { const b = D.blocks[id]; return b ? L(b.short || b.name) : esc(id); };
const blockBtn = id => `<button type="button" class="blink" data-goto="${esc(id)}" data-o="${esc(ownerKey(D.blocks[id]))}">${blockLabel(id)}</button>`;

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
  dgLabels();
  store.set('cim-lang', LG);
  if (rerender) runSim();
}
$$('#langSeg button').forEach(b => b.addEventListener('click', () => setLang(b.dataset.l, true)));

// ---------------- security ----------------
// 10/30 確認做安全功能：網站只顯示有安全的版本 ｜ security confirmed on 10/30: the site shows only the security version
let SEC = 'with';
function setSec(m, rerender) {
  SEC = 'with';
  root.dataset.sec = SEC;
  $$('.secseg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sec === SEC)));
  $$('#vsCards .vcard').forEach(c => { c.classList.toggle('on', c.dataset.sec === SEC); c.setAttribute('aria-checked', String(c.dataset.sec === SEC)); });
  store.set('cim-sec', SEC);
  if (!rerender) return;
  renderSecSpec(); buildArch(); renderWho(); renderBlockPanel(); renderSigChips(); renderSigTable(); buildFsm();
}
document.addEventListener('click', e => {
  const b = e.target.closest('.secseg [data-sec], #vsCards [data-sec], [data-setsec]');
  if (b) setSec(b.dataset.sec || b.dataset.setsec, true);
});
document.addEventListener('keydown', e => {
  const c = e.target.closest && e.target.closest('#vsCards .vcard');
  if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setSec(c.dataset.sec, true); }
});
function renderSecSpec() {
  const sec = cfg.security || {};
  const owner = TEAM[sec.owner] ? TEAM[sec.owner].name : (sec.owner || '');
  const due = String(sec.due || '').slice(5).replace('-', '/');
  $('#secSpec').innerHTML = B('PUF 金鑰＋ASCON', 'PUF key + ASCON');
  if ($('#mbNote')) $('#mbNote').innerHTML = sec.status === 'go' ? B('go/no-go：GO', 'go/no-go: GO') : sec.status === 'nogo' ? B('go/no-go：NO-GO', 'go/no-go: NO-GO')
    : B(`${esc(owner)} ${esc(due)} 前決定 · 整頁跟著切換`, `${esc(owner)} decides by ${esc(due)} · the whole page follows`);
}

// ---------------- nav ----------------
function initNav() {
  const links = $$('#rail a');
  const secs = links.map(a => $(a.getAttribute('href'))).filter(Boolean);
  document.addEventListener('click', e => {
    if (e.defaultPrevented) return;
    const g = e.target.closest('[data-goto]');
    if (g) { e.preventDefault(); selectBlock(g.dataset.goto, true, true); return; }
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
  ALL_IDS.forEach(id => { if (!D.blocks[id] && !items.some(e => e.file === fileOf(id))) items.push({ file: fileOf(id), msg: 'not loaded' }); });
  [['fsm', 'fsm'], ['improve', 'improve'], ['extensions', 'extensions'], ['u1025', 'update-1025']].forEach(([k, f]) => { if (!D[k]) items.push({ file: `content/${f}.js`, msg: 'not loaded' }); });
  const bar = $('#loadErr');
  if (!items.length) { bar.hidden = true; return; }
  bar.hidden = false;
  bar.innerHTML = B('有檔案沒有正確載入，請執行 <code>node tools/check.js</code>：', 'Some files did not load. Run <code>node tools/check.js</code>:') +
    '<ul>' + items.map(e => `<li><code>${esc(e.file)}</code> ${esc(e.msg)}</li>`).join('') + '</ul>';
}

// =====================================================================
// Shared data: A[2][16] (U8), W[k][j] (S8, k = term 0…15, j = channel 0…3)
// =====================================================================
const ST = { X: [[], []], W: [], j: 0, g: 0, step: 0 };
function rng(seed) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function randomize(seed) {
  const r = rng(seed);
  ST.X = [0, 1].map(() => Array.from({ length: 16 }, () => Math.floor(r() * 256)));
  ST.W = Array.from({ length: 16 }, () => Array.from({ length: 4 }, () => Math.floor(r() * 256) - 128));
}
function zeroData() {
  ST.X = [Array(16).fill(0), Array(16).fill(0)];
  ST.W = Array.from({ length: 16 }, () => Array(4).fill(0));
  ST.j = 0; ST.g = 0; ST.step = 0;
}
function textbook() { zeroData(); ST.X[0][0] = 3; ST.X[0][1] = 4; ST.W[0][0] = 2; ST.W[1][0] = 5; }
function ireneExample() { zeroData(); ST.X[0][0] = 3; ST.W[0][0] = -2; }
const colW = j => ST.W.map(r => r[j]);
const macFor = (j, g) => M.mac(ST.X[g], colW(j));
const pat = (v, n) => M.toPat(v, n);
const hex = (v, d) => (v >>> 0).toString(16).toUpperCase().padStart(d, '0').slice(-d);
const bitsToHex = arr => hex(arr.reduce((a, v, i) => a | (v << i), 0), 4);
randomize(20261025);

// =====================================================================
// Floor plan：照報告的 core layout（355 × 270 µm）按比例畫；每個區塊的文字在 blocks/*.js
// Floor plan: the report's core layout (355 × 270 µm) drawn to scale; text about each block lives in blocks/*.js
// 單位 µm。三個狀態：est＝報告的估計；act＝07 和 CCU 各自 APR 的實際大小；mrg＝合併成 ccu_ci（APR 實際大小）。
// Units µm. Three states: est = the report's estimates; act = 07 and the CCU at their own APR sizes; mrg = merged ccu_ci (APR size).
// 07、CCU 變大時，旁邊的區塊跟著移；其他區塊三個狀態都一樣。
// When 07 / the CCU grow, the neighbours move; every other block is the same in all three states.
// =====================================================================
const FP = { W: 355, H: 270, s: 2.55, x0: 46, y0: 64 };
const fx = v => FP.x0 + v * FP.s;
const fy = v => FP.y0 + v * FP.s;
const fl = v => v * FP.s;
const FP_BLOCKS = [
  { id: 'weight-sram', r: [7.6, 16.2, 52, 73], t: { zh: '09 權重 SRAM', en: '09 Weight SRAM' }, d: '8T 32 × 16', sz: '52 × 73' },
  { id: 'damem', r: [77.7, 16.2, 53, 39], t: '10 DAMEM', d: '9T 16 × 16', sz: '53 × 39' },
  { id: 'group-mux', r: [77.7, 61.3, 53, 22], t: 'Group MUX', sz: '53 × 22' },
  { id: 'wl-driver', r: [7.6, 99.4, 60, 25], t: { zh: '08 WL／phase driver', en: '08 WL / phase driver' }, sz: '60 × 25' },
  { id: 'domem', r: [75.6, 109, 62, 49], t: '12 DOMEM', d: { zh: '8T 16 × 16 雙埠', en: '8T 16 × 16 dual-port' }, sz: '62 × 49' },
  { id: 'cim-interface', t: '07 CIM interface' },
  { id: 'ccu', t: '11 CCU' },
  { id: 'formatter', t: 'Fmt', tiny: true },
  { id: 'agu', t: 'AGU', tiny: true },
  { id: 'controller', t: '03 Controller', d: '≈ 40 b FSM', sz: '38 × 38' },
  { id: 'serial', r: [302, 16.2, 44, 44], t: '01 Serial', d: '105 bits', sz: '44 × 44' },
  { id: 'output-buffer', t: { zh: '14 輸出 buf', en: '14 Output buf' }, d: '138 bits', sz: '42 × 54' },
  { id: 'config-status', t: '02 Config / status', d: '246 bits', sz: '62 × 68' },
  { id: 'input-buffer', r: [7.6, 172.3, 89, 90], t: { zh: '05 輸入 buffer', en: '05 Input buffer' }, d: '2 × 32 B = 512 + 8 bits', sz: '89 × 90' },
  { id: 'postproc', r: [102.7, 172.3, 43, 46], t: { zh: '13 後處理', en: '13 Post-proc' }, d: 'add / shift / clamp', sz: '43 × 46' },
  { id: 'puf', sec: 'with', r: [102.7, 221, 43, 41], t: { zh: 'PUF 控制', en: 'PUF ctrl' }, d: 'vote + helper', sz: '43 × 42' },
  { id: 'ascon', sec: 'with', r: [151.5, 167.4, 195, 95], t: 'ASCON-AEAD128', d: { zh: '逐輪 · ≈ 9 kGE', en: 'round-based · ≈ 9 kGE' }, sz: '195 × 95' }
];
// 會移動的區塊在三個狀態的位置 [x, y, w, h] ｜ positions [x, y, w, h] of the blocks that move
const FP_POS = {
  est: { 'cim-interface': [151.5, 16.2, 54, 50], ccu: [151.5, 72.6, 79, 78.6], formatter: [211, 16.2, 21, 20], agu: [211, 42, 23.5, 23], controller: [240, 16.2, 38, 38], 'output-buffer': [236.3, 76.2, 42, 54], 'config-status': [284.5, 66.5, 62, 68] },
  act: { 'cim-interface': [151.5, 16.2, 69, 68], ccu: [151.5, 86.4, 79, 78.6], formatter: [234, 16.2, 21, 20], agu: [234, 40, 23.5, 23], controller: [261, 16.2, 38, 38], 'output-buffer': [236.3, 76.2, 42, 54], 'config-status': [284.5, 66.5, 62, 68] },
  // 合併後：ccu_ci 裡大概左右兩區，寬度照面積比（APR 後 07 的 cell 偏左、上、下，CCU 偏右）
  // merged: two rough regions inside ccu_ci, widths by area (after APR the 07 cells sit left / top / bottom, the CCU cells right)
  mrg: { 'cim-interface': [155.5, 83.1, 43, 75], ccu: [200.5, 83.1, 35.2, 75], formatter: [211, 16.2, 21, 20], agu: [211, 42, 23.5, 23], controller: [240, 16.2, 38, 38], 'output-buffer': [242.7, 76.2, 42, 54], 'config-status': [286.7, 66.5, 62, 68] }
};
const FP_OUTER = [151.5, 76.6, 88.2, 87.6];   // ccu_ci，APR 88.2 × 87.6
const FP_FREED = [151.5, 16.2, 57, 57];       // 合併後空出來的地方 ｜ space freed by the merge
// 07、CCU 在各狀態的說明和尺寸 ｜ 07 / CCU text in each state
const FP_TXT = {
  est: { 'cim-interface': { d: '159 bits', sz: { zh: '54 × 50 µm（估計）', en: '54 × 50 µm (est.)' } }, ccu: { d: { zh: 'APR · DRC／LVS 乾淨', en: 'APR · DRC/LVS clean' }, sz: '79 × 78.6 µm' } },
  act: { 'cim-interface': { d: { zh: '415 個接腳', en: '415 pins' }, sz: { zh: '69 × 68 µm（APR）', en: '69 × 68 µm (APR)' } }, ccu: { d: { zh: '170 個接腳', en: '170 pins' }, sz: { zh: '79 × 78.6 µm（APR）', en: '79 × 78.6 µm (APR)' } } },
  mrg: { 'cim-interface': { d: '2,428 µm²' }, ccu: { d: '1,986 µm²' } }
};
const FP_STAGE = {
  est: { zh: '① 報告的估計', en: '① Report estimate' },
  act: { zh: '② APR 實際：07 和 CCU 分開做', en: '② After APR: 07 and the CCU as two blocks' },
  mrg: { zh: '③ 合併成一塊 ccu_ci（APR 88.2 × 87.6 µm；digital top 的小規模驗證）', en: '③ Merged into one block, ccu_ci (APR 88.2 × 87.6 µm; a small-scale test of the digital top)' }
};
// 每一步經過的區塊：依順序的箭頭、旁邊參與的區塊 ｜ blocks on each path: arrows in order, plus helper blocks
const FLOWS = {
  all: { e: [], aux: [], t: B('顏色＝負責人；虛線框＝電源區。選一步，看它依序經過哪些區塊。', 'Colour = owner; dashed outline = power domain. Pick a step to see the blocks it passes, in order.') },
  loadw: { e: [['serial', 'ascon', { zh: '密文', en: 'cipher' }], ['puf', 'ascon', 'key128'], ['ascon', 'cim-interface', { zh: '明文16', en: 'plain16' }], ['cim-interface', 'wl-driver', 'm_*'], ['wl-driver', 'weight-sram', 'W16']], aux: ['controller', 'agu'],
    t: B('LOAD_W：serial → ASCON 解密（金鑰來自 PUF）→ CI → 08 → 權重 SRAM；寫成功 W_COUNT 才 +1。', 'LOAD_W: serial → ASCON decrypts (key from the PUF) → CI → 08 → weight SRAM; W_COUNT +1 only on success.') },
  loadx: { e: [['serial', 'input-buffer', 'LOAD_X'], ['serial', 'config-status', 'WR_CSR'], ['config-status', 'controller', 'START']], aux: [],
    t: B('LOAD_X → 輸入 buffer；WR_CSR 設 bias／shift；寫 CONTROL = START。', 'LOAD_X → input buffer; WR_CSR sets bias/shift; CONTROL write = START.') },
  fill: { e: [['input-buffer', 'formatter'], ['formatter', 'cim-interface', 'row16'], ['cim-interface', 'wl-driver', 'm_*'], ['wl-driver', 'damem']], aux: ['controller', 'agu'],
    t: B('START 後：formatter 組 row → CI → 08 → DAMEM，寫 16 個 row。', 'After START: the formatter builds rows → CI → 08 → DAMEM, 16 rows.') },
  mac: { e: [['weight-sram', 'wl-driver'], ['wl-driver', 'damem'], ['damem', 'group-mux', '256'], ['group-mux', 'cim-interface', { zh: '128（經 08）', en: '128 (via 08)' }], ['cim-interface', 'ccu', 'NAND128'], ['ccu', 'domem', { zh: 'acc32（經 CI、08）', en: 'acc32 (via CI, 08)' }]], aux: ['controller', 'agu'],
    t: B('每個結果：q7→0，各讀一次權重 → Group MUX128 → word sum → A=2A−S；修正 A−4080 後寫 DOMEM。', 'Per result: q7→0, one weight read per plane → Group MUX128 → word sum → A=2A−S; write corrected A−4080 to DOMEM.') },
  out: { e: [['domem', 'cim-interface', { zh: '經 08', en: 'via 08' }], ['cim-interface', 'postproc', 'raw32'], ['postproc', 'output-buffer'], ['output-buffer', 'serial', 'READ_OUT']], aux: ['config-status', 'controller'],
    t: B('讀回 DOMEM → bias／ReLU／shift → 輸出 bank → DONE_IRQ → READ_OUT。', 'Read DOMEM → bias/ReLU/shift → output bank → DONE_IRQ → READ_OUT.') }
};
// 合併前後的 APR 數字（07 頁有完整的表）｜ APR numbers before and after the merge (full table on the 07 page)
const FP_DIFF = [
  { k: { zh: 'die 面積', en: 'Die area' }, a: '10,901', b: '7,726', u: 'µm²', c: '−29.1%' },
  { k: { zh: '接腳', en: 'Pins' }, a: '585', b: '260', u: '', c: '−55.6%' },
  { k: 'std cell', a: '5,702', b: '4,479', u: 'µm²', c: '−21.4%' },
  { k: { zh: '總線長', en: 'Wire length' }, a: '36,922', b: '25,597', u: 'µm', c: { zh: '至少 −30.7%', en: '≥ −30.7%' } },
  { k: { zh: '時序例外', en: 'Timing exceptions' }, a: '1', b: '0', u: '', c: { zh: '少一條 false path', en: 'one false path fewer' } },
  { k: { zh: '最差 setup（SS）', en: 'Worst setup (SS)' }, a: '+0.006', b: '+0.134', u: 'ns', c: { zh: '餘裕變大', en: 'more margin' } }
];
let selBlk = 'ccu', curFlow = 'all', fpState = 'mrg', howOpen = false, ifOpen = false, diagOpen = true, chgOpen = false, codeOpen = false;
let FPEL = {}, fpAnim = 0;
const ownerTxtOf = blk => (blk ? (blk.owner || []).map(o => (TEAM[o] ? (o === 'tbd' ? 'TBD' : TEAM[o].name) : o)).join(' + ') : '');
const fpShown = g => !g.sec || g.sec === SEC;
const fpRectOf = (id, st) => { const p = FP_POS[st][id]; if (p) return p; const g = FP_BLOCKS.find(b => b.id === id); return g && g.r; };
function fpRects(st) {
  const r = {};
  FP_BLOCKS.filter(fpShown).forEach(g => { const p = fpRectOf(g.id, st || fpState); if (p) r[g.id] = { x: p[0], y: p[1], w: p[2], h: p[3] }; });
  return r;
}
// 方塊裡的字放在一個 <g>，跟著方塊中心移動 ｜ the text sits in a <g> that follows the box centre
function fpSetText(el, g, st) {
  const tx = (FP_TXT[st] || {})[g.id];
  const d = tx ? tx.d : g.d, sz = tx ? tx.sz : (g.sz ? g.sz + ' µm' : null);
  const sub = st === 'mrg' && FP_TXT.mrg[g.id];
  el.tg.innerHTML = '';
  const lines = [{ o: sub ? (g.id === 'ccu' ? '11 CCU' : '07 CI') : g.t, cls: 'ttl', fs: g.tiny ? 11.5 : sub ? 12.5 : 13.5 }];
  if (d && !g.tiny) lines.push({ o: d, cls: sub ? 'ln t-mono' : 'ln', fs: sub ? 10.5 : 11 });
  if (sz && !g.tiny && !sub) lines.push({ o: sz, cls: 'ln t-mono', fs: 10.5 });
  const lh = 15.5;
  lines.forEach((l, i) => svgT(el.tg, { x: 0, y: i * lh - lh * (lines.length - 1) / 2 + 4.5, 'text-anchor': 'middle', class: l.cls, 'font-size': l.fs }, l.o));
  el.grp.classList.toggle('fpsub', !!sub);
}
function fpPlace(el, p) {
  const [x, y, w, h] = p;
  el.rect.setAttribute('x', fx(x)); el.rect.setAttribute('y', fy(y));
  el.rect.setAttribute('width', fl(w)); el.rect.setAttribute('height', fl(h));
  el.tg.setAttribute('transform', `translate(${fx(x + w / 2)} ${fy(y + h / 2)})`);
  if (el.own) {
    el.own.setAttribute('x', fx(x + w) - 7); el.own.setAttribute('y', fy(y + h) - 7);
    el.own.style.display = !el.grp.classList.contains('fpsub') && fl(w) >= 105 && fl(h) >= 70 ? '' : 'none';
  }
}
function fpBlock(parent, g) {
  const blk = D.blocks[g.id];
  const grp = S('g', { class: 'blk' + (g.sec ? ' secb' : ''), 'data-b': g.id, 'data-o': ownerKey(blk), tabindex: 0, role: 'button', 'aria-label': blk ? cur(blk.name) : g.id });
  const rect = S('rect', { rx: 7, class: 'box' });
  const tg = S('g', { class: 'fptxt' });
  grp.appendChild(rect); grp.appendChild(tg);
  const own = g.tiny ? null : S('text', { 'text-anchor': 'end', class: 'ownlbl' }, ownerTxtOf(blk));
  if (own) grp.appendChild(own);
  grp.addEventListener('click', e => { e.stopPropagation(); selectBlock(g.id, true); });
  grp.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectBlock(g.id, true); } });
  parent.appendChild(grp);
  const el = { grp, rect, tg, own };
  fpSetText(el, g, fpState);
  fpPlace(el, fpRectOf(g.id, fpState));
  FPEL[g.id] = el;
}
function buildArch() {
  cancelAnimationFrame(fpAnim);
  const svg = $('#archSvg');
  svg.innerHTML = '';
  FPEL = {};
  const defs = S('defs');
  [['arw', 'mk-m'], ['arw-a', 'mk-a'], ['arw-s', 'mk-s']].forEach(([id, cls]) => {
    const m = S('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' });
    m.appendChild(S('path', { d: 'M0 0 L10 5 L0 10 Z', class: cls }));
    defs.appendChild(m);
  });
  svg.appendChild(defs);
  const W = fl(FP.W), H = fl(FP.H);
  // 15 Padframe：core 外面一圈 ｜ 15 Padframe: a ring around the core
  const pf = D.blocks.padframe;
  const pg = S('g', { class: 'blk', 'data-b': 'padframe', 'data-o': ownerKey(pf), tabindex: 0, role: 'button', 'aria-label': pf ? cur(pf.name) : 'padframe' });
  const ox = FP.x0 - 28, oy = FP.y0 - 30, ow = W + 56, oh = H + 58;
  pg.appendChild(S('path', { d: `M${ox} ${oy} h${ow} v${oh} h${-ow} Z M${FP.x0} ${FP.y0} v${H} h${W} v${-H} Z`, 'fill-rule': 'evenodd', class: 'box fpring' }));
  pg.appendChild(S('text', { x: ox + 12, y: oy + 19, class: 'ttl', 'font-size': 12.5 }, '15 Padframe · I/O · ESD'));
  pg.appendChild(S('text', { x: ox + ow - 12, y: oy + 19, 'text-anchor': 'end', class: 'ownlbl' }, ownerTxtOf(pf)));
  pg.appendChild(S('text', { x: FP.x0 + W / 2, y: FP.y0 + H + 19, 'text-anchor': 'middle', class: 'ln t-mono', 'font-size': 10.5 }, 'CLK · RST_N · CS_N · MOSI · MISO · DONE_IRQ · TEST_SCAN · VDD/VSS_CIM · VDD/VSS_DIG · VDDIO/VSSIO'));
  pg.addEventListener('click', () => selectBlock('padframe', true));
  pg.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectBlock('padframe', true); } });
  svg.appendChild(pg);
  svg.appendChild(S('rect', { x: FP.x0, y: FP.y0, width: W, height: H, class: 'fpcore' }));
  // 電源區 ｜ power domains
  svg.appendChild(S('rect', { x: fx(4), y: fy(4), width: fl(144.8), height: fl(160.6), rx: 8, class: 'fpdom cim' }));
  svg.appendChild(S('path', { d: `M${fx(148.8)} ${fy(4)} H${fx(351)} V${fy(266)} H${fx(4)} V${fy(167.4)} H${fx(148.8)} Z`, class: 'fpdom dig' }));
  svgT(svg, { x: fx(7), y: fy(4) + 15, class: 'fpdl cim' }, { zh: 'VDD_CIM · 全客製', en: 'VDD_CIM · custom' });
  svgT(svg, { x: fx(349), y: fy(4) + 15, 'text-anchor': 'end', class: 'fpdl dig' }, { zh: 'VDD_DIG · 合成', en: 'VDD_DIG · synthesized' });
  // 合併後才出現：ccu_ci 外框、空出來的地方 ｜ shown only after the merge: the ccu_ci outline and the freed space
  const bg = S('g');
  const fr = S('g', { class: 'fpfreedg', id: 'fpFreed' });
  fr.appendChild(S('rect', { x: fx(FP_FREED[0]), y: fy(FP_FREED[1]), width: fl(FP_FREED[2]), height: fl(FP_FREED[3]), rx: 7, class: 'fpfreed' }));
  svgT(fr, { x: fx(FP_FREED[0] + FP_FREED[2] / 2), y: fy(FP_FREED[1] + FP_FREED[3] / 2) - 2, 'text-anchor': 'middle', class: 'fpnote' }, { zh: '空出來', en: 'Freed' });
  svgT(fr, { x: fx(FP_FREED[0] + FP_FREED[2] / 2), y: fy(FP_FREED[1] + FP_FREED[3] / 2) + 13, 'text-anchor': 'middle', class: 'fpnote' }, { zh: '原本 07 的位置', en: 'old 07 slot' });
  bg.appendChild(fr);
  const og = S('g', { class: 'fpouter', id: 'fpOuter', 'data-o': ownerKey(D.blocks.ccu) });
  const [qx, qy, qw, qh] = FP_OUTER;
  og.appendChild(S('rect', { x: fx(qx), y: fy(qy), width: fl(qw), height: fl(qh), rx: 8, class: 'box' }));
  svgT(og, { x: fx(qx + qw / 2), y: fy(qy) + 12, 'text-anchor': 'middle', class: 'ttl', 'font-size': 12 }, { zh: 'ccu_ci · 260 個接腳', en: 'ccu_ci · 260 pins' });
  svgT(og, { x: fx(qx + qw / 2), y: fy(qy + qh) - 4, 'text-anchor': 'middle', class: 'ln t-mono', 'font-size': 10 }, { zh: '88.2 × 87.6 µm（APR）', en: '88.2 × 87.6 µm (APR)' });
  bg.appendChild(og);
  FP_BLOCKS.filter(fpShown).forEach(g => fpBlock(bg, g));
  svg.appendChild(bg);
  svg.appendChild(S('g', { id: 'fpFlow' }));
  // 比例尺、目前狀態、標題 ｜ scale bar, current stage, caption
  const sby = FP.y0 + H + 52;
  svg.appendChild(S('path', { d: `M${FP.x0} ${sby - 5} V${sby} H${FP.x0 + fl(50)} V${sby - 5}`, class: 'fpscale' }));
  svg.appendChild(S('text', { x: FP.x0 + fl(50) + 8, y: sby + 1, class: 'ln t-mono', 'font-size': 10.5 }, '50 µm'));
  svg.appendChild(S('g', { id: 'fpStage' }));
  svgT(svg, { x: FP.x0 + W, y: sby + 1, 'text-anchor': 'end', class: 'fpcap' }, { zh: 'Core 355 × 270 µm · 按比例', en: 'Core 355 × 270 µm · to scale' });
  fpOverlay(fpState === 'mrg' ? 1 : 0);
  fpStageText(fpState);
  applyFlow();
  renderFpDiff();
}
function fpOverlay(a) {
  const o = $('#fpOuter'), f = $('#fpFreed');
  if (o) o.style.opacity = a;
  if (f) f.style.opacity = a;
}
function fpStageText(st) {
  const g = $('#fpStage');
  if (!g) return;
  g.innerHTML = '';
  svgT(g, { x: FP.x0 + fl(FP.W) / 2, y: FP.y0 + fl(FP.H) + 53, 'text-anchor': 'middle', class: 'fpstage' }, FP_STAGE[st]);
}
// 從 a 狀態動到 b 狀態 ｜ animate from state a to state b
function fpTween(a, b, ms, done) {
  const ids = Object.keys(FPEL);
  const A = {}, Bp = {};
  ids.forEach(id => { A[id] = fpRectOf(id, a); Bp[id] = fpRectOf(id, b); });
  const g0 = a === 'mrg' ? 1 : 0, g1 = b === 'mrg' ? 1 : 0;
  // 合併時先保持原樣移動，到位後才變成 ccu_ci 裡的兩區 ｜ when merging, move as they are and become regions of ccu_ci at the end
  const relabel = () => ids.forEach(id => { if (FP_TXT[b] && FP_TXT[b][id]) fpSetText(FPEL[id], FP_BLOCKS.find(x => x.id === id), b); });
  if (b !== 'mrg') relabel();
  const t0 = performance.now();
  const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const step = now => {
    const t = Math.min(1, (now - t0) / ms), e = ease(t);
    ids.forEach(id => { const p = A[id], q = Bp[id]; if (p && q) fpPlace(FPEL[id], p.map((v, i) => v + (q[i] - v) * e)); });
    fpOverlay(g0 + (g1 - g0) * e);
    if (t < 1) fpAnim = requestAnimationFrame(step); else { if (b === 'mrg') { relabel(); ids.forEach(id => { const q = Bp[id]; if (q) fpPlace(FPEL[id], q); }); } if (done) done(); }
  };
  fpAnim = requestAnimationFrame(step);
}
function fpGo(target) {
  cancelAnimationFrame(fpAnim);
  clearTimeout(fpGo.timer);
  $$('#fpSeg button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.m === target)));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const settle = st => { fpState = st; buildArch(); };
  if (reduce) { settle(target); return; }
  const fl0 = $('#fpFlow'); if (fl0) fl0.innerHTML = '';
  // 選「合併後」：一律從估計開始播：估計 → 實際 → 合併 ｜ "after merge" always plays estimate → actual → merged
  const seq = target === 'mrg' ? ['est', 'act', 'mrg'] : [fpState, target];
  if (target === 'mrg') { fpState = 'est'; buildArch(); const f = $('#fpFlow'); if (f) f.innerHTML = ''; }
  let i = 0;
  const next = () => {
    if (i >= seq.length - 1) { settle(target); return; }
    const a = seq[i], b = seq[++i];
    fpStageText(b);
    fpTween(a, b, 850, () => { fpState = b; fpGo.timer = setTimeout(next, i < seq.length - 1 ? 700 : 0); });
  };
  fpGo.timer = setTimeout(next, target === 'mrg' ? 500 : 0);
}
// 從方塊中心往另一點的方向，找方塊邊上的點 ｜ point on a box edge, toward another point
function edgePt(g, tx, ty) {
  const cx = fx(g.x + g.w / 2), cy = fy(g.y + g.h / 2), hw = fl(g.w) / 2 + 3, hh = fl(g.h) / 2 + 3;
  const dx = tx - cx, dy = ty - cy;
  const k = 1 / Math.max(Math.abs(dx) / hw || 0, Math.abs(dy) / hh || 0, 1e-9);
  return [cx + dx * k, cy + dy * k];
}
function drawFlow(f) {
  const host = $('#fpFlow');
  if (!host) return [];
  host.innerHTML = '';
  const R = fpRects();
  const order = [];
  f.e.forEach(([a, b]) => [a, b].forEach(id => { if (R[id] && !order.includes(id)) order.push(id); }));
  f.e.forEach(([a, b, lbl], i) => {
    const A = R[a], Bx = R[b];
    if (!A || !Bx) return;
    const ac = [fx(A.x + A.w / 2), fy(A.y + A.h / 2)], bc = [fx(Bx.x + Bx.w / 2), fy(Bx.y + Bx.h / 2)];
    const p1 = edgePt(A, bc[0], bc[1]), p2 = edgePt(Bx, ac[0], ac[1]);
    const mx = (p1[0] + p2[0]) / 2, my = (p1[1] + p2[1]) / 2, dx = p2[0] - p1[0], dy = p2[1] - p1[1], len = Math.hypot(dx, dy) || 1;
    const bend = Math.min(40, len * 0.18) * (i % 2 ? -1 : 1);
    const qx = mx - dy / len * bend, qy = my + dx / len * bend;
    host.appendChild(S('path', { d: `M${p1[0]} ${p1[1]} Q${qx} ${qy} ${p2[0]} ${p2[1]}`, class: 'wire on' }));
    if (lbl) svgT(host, { x: (p1[0] + 2 * qx + p2[0]) / 4, y: (p1[1] + 2 * qy + p2[1]) / 4 - 5, 'text-anchor': 'middle', class: 'wlbl fphalo' }, lbl);
  });
  order.forEach((id, i) => {
    const g = R[id];
    const cx = fx(g.x + g.w) - 1, cy = fy(g.y) + 1;
    const bdg = S('g', { class: 'fpbadge' });
    bdg.appendChild(S('circle', { cx, cy, r: 9.5 }));
    bdg.appendChild(S('text', { x: cx, y: cy + 3.6, 'text-anchor': 'middle' }, String(i + 1)));
    host.appendChild(bdg);
  });
  return order;
}
function applyFlow() {
  const f = FLOWS[curFlow];
  const order = drawFlow(f);
  const on = new Set([...order, ...f.aux]);
  const any = f.e.length > 0;
  $$('#archSvg .blk').forEach(b => { b.classList.toggle('dim', any && b.dataset.b !== 'padframe' && !on.has(b.dataset.b)); b.classList.toggle('sel', b.dataset.b === selBlk); });
  const o = $('#fpOuter'); if (o) o.classList.toggle('dim', any && !(on.has('ccu') || on.has('cim-interface')));
  $('#flowText').innerHTML = f.t;
}
function renderFpDiff() {
  const host = $('#fpDiff');
  if (!host) return;
  host.innerHTML = `<div class="fpdiff-h"><b>${B('07 + CCU：合併前 → 合併後（digital top 的根據）', '07 + CCU: before → after the merge (the case for a digital top)')}</b><span class="small muted">${B('APR 實測，同一套規則（ECO 後）。合併前＝07 和 CCU 各自做一塊。', 'Measured after APR + ECO, same rules. Before = 07 and the CCU as two blocks.')} <button type="button" class="linkish" data-goto="cim-interface">${B('完整比較表在 07 頁', 'Full table on the 07 page')}</button></span></div>` +
    `<div class="fpstats">${FP_DIFF.map(r => `<div><span class="k">${L(r.k)}</span><span class="v"><span class="old">${r.a}</span><span class="arr">→</span><span class="cur">${r.b}</span>${r.u ? ` <small>${r.u}</small>` : ''}</span><span class="c">${L(r.c)}</span></div>`).join('')}</div>`;
  $$('[data-goto]', host).forEach(b => b.addEventListener('click', () => selectBlock(b.dataset.goto, true, true)));
}
$$('#flowSeg button').forEach(b => b.addEventListener('click', () => {
  curFlow = b.dataset.f;
  $$('#flowSeg button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  applyFlow();
}));
$$('#fpSeg button').forEach(b => b.addEventListener('click', () => fpGo(b.dataset.m)));

// ---------------- block tasks ----------------
const KIND = { layout: 'Layout', rtl: 'RTL', both: 'Layout + RTL' };
const taskCount = b => { const t = (b && b.tasks) || []; return [t.filter(x => x.done).length, t.length]; };
function chipFor(id, o) {
  const b = D.blocks[id], [d, n] = taskCount(b);
  const mark = SEC === 'with' && (isOptional(id) || (b.secWith || []).length) ? `<i class="secdot" title="${esc(tl('有安全時要做', 'work with security'))}"></i>` : '';
  return `<button type="button" data-b="${esc(id)}" data-o="${esc(o)}" aria-pressed="${id === selBlk}"><i class="dot"></i>${L(b.short || b.name)}${mark}<span class="pg">${d}/${n}</span></button>`;
}
function renderWho() {
  const host = $('#whoList');
  const withSec = SEC === 'with';
  const pool = [...(cfg.blocks || []), ...(withSec ? OPTIONAL : [])];
  let html = (cfg.team || []).map(t => {
    const ids = pool.filter(id => D.blocks[id] && (D.blocks[id].owner || []).includes(t.id));
    if (!ids.length && t.id === 'tbd') return '';
    const chips = ids.map(id => chipFor(id, t.id)).join('');
    return `<div class="whorow">${ownChip(t.id)}<div class="chips">${chips || '<span class="muted small">—</span>'}</div></div>`;
  }).join('');
  const opt = OPTIONAL.filter(id => D.blocks[id]);
  if (!withSec && opt.length) {
    html += `<div class="whorow opt"><span class="own" data-o="mix">${B('安全選項', 'Security option')}</span><div class="chips">${opt.map(id => chipFor(id, ownerKey(D.blocks[id]))).join('')}<button type="button" class="linkish" data-setsec="with">${B('切到「有安全」看', 'Switch to “Security”')}</button></div></div>`;
  }
  const bad = ALL_IDS.filter(id => !D.blocks[id]);
  if (bad.length) html += `<div class="whorow"><span class="own" data-o="mix">?</span><div class="chips">${bad.map(id => `<button type="button" data-b="${esc(id)}" aria-pressed="${id === selBlk}">${esc(id)}.js</button>`).join('')}</div></div>`;
  host.innerHTML = html;
  $$('button[data-b]', host).forEach(btn => btn.addEventListener('click', () => selectBlock(btn.dataset.b, false, true)));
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
const cell = c => (c == null ? '' : typeof c === 'string' || typeof c === 'number' ? md(String(c)) : L(c));
// 細節表上方的圖（例如 layout、論文原圖）｜ figures shown above a detail table
const figHTML = g => `<figure class="archfig tblfig"><a href="${esc(imgSrc(g.src))}" target="_blank" rel="noopener"><img src="${esc(imgSrc(g.src))}" alt="${esc(cur(g.alt || g.caption || ''))}" loading="lazy"${g.clear ? ' class="clear"' : ''}></a>${g.caption ? `<figcaption>${L(g.caption)}</figcaption>` : ''}</figure>`;
function tableHTML(t) {
  const head = `<thead><tr>${(t.head || []).map(h => `<th>${cell(h)}</th>`).join('')}</tr></thead>`;
  const body = `<tbody>${(t.rows || []).map(r => `<tr>${r.map((c, i) => `<td${i === 0 ? ' class="nw"' : ''}>${cell(c)}</td>`).join('')}</tr>`).join('')}</tbody>`;
  const figs = (t.figs || []).map(figHTML).join('');
  return `${figs}<div class="scroll"><table class="tbl small">${head}${body}</table></div>${t.note ? `<p class="small muted">${L(t.note)}</p>` : ''}`;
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
  const sigRows = sigs.map(s => `<tr><td class="signame">${sigName(s.name)}</td><td class="mono nw">${esc(s.w)}</td><td class="nw">${ep(s.from)} → ${ep(s.to)}</td><td>${L({ zh: s.zh, en: s.en })}</td></tr>`).join('');
  const params = Object.entries(b.params || {});
  const ref = b.ref || {};
  const sec = cfg.security || {};
  const optBanner = !isOptional(id) ? '' : SEC === 'with'
    ? `<div class="secbox-p small">${B('只有「有安全」才有這個區塊（10/19 內容，提案）。訊號裡的 <code>spi</code>／<code>sequencer</code> 現在是 serial／controller。', 'Only exists with security (10/19 content, proposal). <code>spi</code>/<code>sequencer</code> in its signals are now serial/controller.')}</div>`
    : `<div class="note small">${B('安全選項：go 才做，10/25 基準沒有。', 'Security option: only if go; not in the 10/25 baseline.')} <button type="button" class="linkish" data-setsec="with">${B('切到「有安全」', 'Switch to “Security”')}</button></div>`;
  const secWith = SEC === 'with' && (b.secWith || []).length ? `<div class="secbox-p"><div class="dl-h">${B('有安全時要多做', 'Extra work with security')}</div>${list(b.secWith)}</div>` : '';
  const nChg = (b.changed || []).length;
  const changed = nChg || ref.no ? `<details class="more chgdet" id="chgDet" ${chgOpen ? 'open' : ''}><summary>${B('版本紀錄', 'Version history')} ${nChg ? `<span class="tag imp">${nChg}</span>` : ''}</summary><div class="stack" style="gap:8px">${ref.no ? `<div class="refline"><span class="refno">${esc(ref.no)}</span><span>${L(ref.status)}</span></div>` : ''}${nChg ? list(b.changed) : ''}</div></details>` : '';
  const fig = ref.diagram ? `<details class="more" id="diagDet" ${diagOpen ? 'open' : ''}><summary>${B('Irene 的硬體圖', 'Irene’s hardware drawing')} <span class="mono small muted">${esc(ref.src || '')}</span></summary>
      <figure class="archfig"><a href="${esc(imgSrc(ref.diagram))}" target="_blank" rel="noopener"><img src="${esc(imgSrc(ref.diagram))}" alt="${esc(cur(b.name))} — hardware drawing" loading="lazy"></a>
      <figcaption>${B('點圖開新分頁看原尺寸。顏色：綠 = 資料、藍 = 位址／索引、紅 = 控制、黑 = clock／事件。', 'Click to open full size. Colours: green = data, blue = address/index, red = control, black = clock/events.')}</figcaption></figure></details>` : '';
  const tables = (b.tables || []).map(t => `<details class="more"${t.open ? ' open' : ''}><summary>${L(t.title)}</summary>${tableHTML(t)}</details>`).join('');
  panel.innerHTML = `
    <div class="hd"><h3>${L(b.name)}</h3>${(b.owner || []).map(ownChip).join('')}${stagePill(b.stage)}${KIND[b.kind] ? `<span class="kindtag">${KIND[b.kind]}</span>` : ''}${!OLD_IDS.has(id) ? `<span class="tag imp">${B('10/25 新增', 'new on 10/25')}</span>` : ''}</div>
    <p class="one">${L(b.oneLine)}</p>
    <div class="filebar"><span>${B('檔案：', 'File: ')}<code>${fileOf(id)}</code></span>${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${B('在 GitHub 編輯', 'Edit on GitHub')}</a>` : ''}<span>${B('更新', 'Updated')} ${esc(b.updated || '—')}</span>${b.ownerFrom ? `<span>${B('負責人：', 'Owner: ')}${L(b.ownerFrom)}</span>` : ''}</div>
    ${optBanner}${secWith}${changed}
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
    ${fig}
    ${tables ? `<div class="stack tblstack" style="gap:0">${(b.owner || []).includes('ana') ? '' : `<div class="dl-h">${B('細節表（Irene 的文件）', 'Detail tables (Irene’s notes)')}</div>`}${tables}</div>` : ''}
    ${b.floorplan ? `<div class="stack"><h4>${B('Layout 大概長這樣', 'Rough layout')}</h4><div class="fpbox scroll">${floorplanSVG(b.floorplan, ownerKey(b))}</div><p class="small muted">${B('不按比例，只表示相對位置和接腳在哪一邊。改檔案裡的 <code>floorplan</code> 就能調整這張圖。', 'Not to scale: it shows relative position and which side each pin is on. Edit <code>floorplan</code> in the file to change it.')}</p></div>` : ''}
    ${b.code ? `<details class="more" id="codeDet" ${codeOpen ? 'open' : ''}><summary>${['verify', 'done'].includes(b.stage) ? B('程式', 'Code') : B('要寫的程式', 'Code to write')} <span class="mono small muted">${b.code.split('\n').length} ${B('行', 'lines')}</span></summary><div class="stack codebox" style="gap:8px"><div class="row"><button class="btn" type="button" id="copyCode">${B('複製程式', 'Copy code')}</button></div><pre class="code" id="codePre">${esc(b.code)}</pre></div></details>` : ''}
    ${sigRows ? `<details class="more" id="ifDet" ${ifOpen ? 'open' : ''}><summary>${B(`介面訊號（${sigs.length} 條）`, `Interface signals (${sigs.length})`)}</summary><div class="scroll"><table class="tbl"><thead><tr><th>${B('訊號', 'Signal')}</th><th>${B('寬度', 'Width')}</th><th>${B('從 → 到', 'From → to')}</th><th>${B('說明', 'Meaning')}</th></tr></thead><tbody>${sigRows}</tbody></table></div></details>` : ''}
    <details class="more" id="howDet" ${howOpen ? 'open' : ''}><summary>${B('怎麼運作', 'How it works')}</summary><div class="stack">${(b.about || []).length ? list(b.about) : ''}${(b.widgets || []).map(w => `<div data-wslot="${esc(w)}"></div>`).join('')}</div></details>`;
  $$('#blkPanel [data-wslot]').forEach(slot => {
    const w = document.getElementById('w-' + slot.dataset.wslot);
    if (!w) return;
    if (w.dataset.pin) { slot.innerHTML = `<button class="btn" type="button" data-open="${esc(w.dataset.pin)}">${B(esc(w.dataset.pinZh || '這個工具在別處'), esc(w.dataset.pinEn || 'This tool lives elsewhere'))}</button>`; return; }
    slot.appendChild(w);
  });
  const ifd = $('#ifDet'); if (ifd) ifd.addEventListener('toggle', e => { ifOpen = e.target.open; });
  const dd = $('#diagDet'); if (dd) dd.addEventListener('toggle', e => { diagOpen = e.target.open; });
  const cd = $('#chgDet'); if (cd) cd.addEventListener('toggle', e => { chgOpen = e.target.open; });
  const kd = $('#codeDet'); if (kd) kd.addEventListener('toggle', e => { codeOpen = e.target.open; });
  $('#howDet').addEventListener('toggle', e => { howOpen = e.target.open; });
  const cb = $('#copyCode');
  if (cb) cb.addEventListener('click', () => copyText(b.code, cb, B('已複製', 'Copied'), B('複製程式', 'Copy code'), () => selectEl($('#codePre'))));
}

// =====================================================================
// Bitmaps (shown inside DAMEM, weight SRAM and DOMEM) — U8 activations, S8 weights
// =====================================================================
const yAll = () => [0, 1].map(g => [0, 1, 2, 3].map(j => macFor(j, g).y));
const BM = {
  damem: { el: 'w-bitmap-damem', rows: 16, title: B('DAMEM 位元圖（用逐步模擬器的數字）', 'DAMEM bit map (numbers from the CCU simulator)'),
    cap: B('row k 放兩個輸入的第 k 項：col 7..0 是 A[0,k]，col 15..8 是 A[1,k]；cell[k, 8g+p] = A[g,k] 的 bit p。', 'Row k holds term k of both inputs: col 7..0 is A[0,k], col 15..8 is A[1,k]; cell[k, 8g+p] = bit p of A[g,k].'),
    leg: `<span><i class="sw" style="background:var(--g0)"></i>A0 (g = 0)</span><span><i class="sw" style="background:var(--g1)"></i>A1 (g = 1)</span>` },
  'weight-sram': { el: 'w-bitmap-ws', rows: 32, title: B('權重 SRAM 位元圖', 'Weight SRAM bit map'),
    cap: B('row = 8j + q：輸出 j 的權重 bit q；col k 是 W[j,k]（二補數）的 bit q。', 'row = 8j + q: weight bit q of output j; column k is bit q of W[j,k] (two’s complement).'),
    leg: `<span><i class="sw" style="background:var(--g0)"></i>j = 0, 2</span><span><i class="sw" style="background:var(--g1)"></i>j = 1, 3</span>` },
  domem: { el: 'w-bitmap-domem', rows: 16, title: B('DOMEM 位元圖（8 個 S32 結果）', 'DOMEM bit map (8 S32 results)'),
    cap: B('row = 2s + h，s = 4g + j：每個 S32 佔兩個 row，h = 0 是低 16 bit。', 'row = 2s + h, s = 4g + j: each S32 uses two rows; h = 0 is the low 16 bits.'),
    leg: `<span><i class="sw" style="background:var(--g0)"></i>g = 0</span><span><i class="sw" style="background:var(--g1)"></i>g = 1</span>` }
};
function bmInfo(mode, r, c) {
  if (mode === 'damem') {
    const g = c >= 8 ? 1 : 0, p = c % 8, v = ST.X[g][r], bit = (v >> p) & 1;
    return { html: B(`row ${r}, col ${c} → A[${g},${r}] 的 bit ${p} = ${bit}（A = ${v}）`, `row ${r}, col ${c} → bit ${p} of A[${g},${r}] = ${bit} (A = ${v})`), hi: (rr, cc) => rr === r && (cc >= 8 ? 1 : 0) === g };
  }
  if (mode === 'weight-sram') {
    const j = r >> 3, q = r & 7, v = ST.W[c][j], bit = (pat(v, 8) >> q) & 1;
    return { html: B(`row ${r}（j = ${j}, q = ${q}），col ${c} → W[${j},${c}] 的 bit ${q} = ${bit}（W = ${neg(v)}）`, `row ${r} (j = ${j}, q = ${q}), col ${c} → bit ${q} of W[${j},${c}] = ${bit} (W = ${neg(v)})`), hi: rr => rr === r };
  }
  const Y = yAll(), s = r >> 1, h = r & 1, g = s >> 2, j = s & 3;
  return { html: B(`row ${r} → slot ${s}（g = ${g}, j = ${j}）的${h ? '高' : '低'} 16 bit，col ${c} 是 bit ${h * 16 + c}（S = ${neg(Y[g][j])}）`, `row ${r} → ${h ? 'high' : 'low'} 16 bits of slot ${s} (g = ${g}, j = ${j}), col ${c} is bit ${h * 16 + c} (S = ${neg(Y[g][j])})`), hi: rr => (rr >> 1) === s };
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
      if (mode === 'damem') { const gg = c >= 8 ? 1 : 0; bit = (ST.X[gg][r] >> (c % 8)) & 1; cls = gg ? 'gb' : 'ga'; }
      else if (mode === 'weight-sram') { const j = r >> 3, q = r & 7; bit = (pat(ST.W[c][j], 8) >> q) & 1; cls = j % 2 ? 'gb' : 'ga'; }
      else { const s = r >> 1, h = r & 1, gg = s >> 2, j = s & 3; bit = ((Y[gg][j] >>> 0) >>> (h * 16 + c)) & 1; cls = gg ? 'gb' : 'ga'; }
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
  if (!$('#pufN')) return;
  const N = +$('#pufN').value, m = +$('#pufM').value / 100, R = +$('#pufR').value / 100;
  $('#pufMo').textContent = Math.round(m * 100) + '%';
  $('#pufRo').textContent = R.toFixed(2);
  const k = N * (1 - m) * R, ok = k >= 128;
  $('#pufOut').innerHTML = `≈ ${fmt(k)} bit　<span class="${ok ? 'okmark' : 'badmark'}">${ok ? B(`夠（${(k / 128).toFixed(1)} 倍）`, `enough (${(k / 128).toFixed(1)}×)`) : B(`不夠，差約 ${(128 / k).toFixed(1)} 倍`, `not enough, about ${(128 / k).toFixed(1)}× short`)}</span>`;
}
['pufN', 'pufM', 'pufR'].forEach(id => { const el = $('#' + id); if (el) el.addEventListener('input', renderPuf); });

// =====================================================================
// Serial frame widget (B01): 48 request + 8 turnaround + 40 reply clocks, then CS_N high
// =====================================================================
function renderSerialFrame() {
  const el = $('#w-serial-frame');
  if (!el) return;
  const cw = 9, x0 = 70, W = x0 + 98 * cw + 20, H = 176;
  const svg = S('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': 'serial frame' });
  const X = e => x0 + (e - 1) * cw;
  const rows = [['CLK', 22], ['CS_N', 52], ['MOSI', 84], ['MISO', 116]];
  rows.forEach(([n, y]) => svg.appendChild(S('text', { x: 8, y: y + 4, class: 't-ink t-mono', 'font-size': 11 }, n)));
  let d = '';
  for (let e = 1; e <= 98; e++) { const x = X(e); d += `M${x} 28 V16 H${x + cw / 2} V28 H${x + cw} `; }
  svg.appendChild(S('path', { d, class: 'wv-clk' }));
  svg.appendChild(S('path', { d: `M${x0 - 10} 46 H${X(1)} V60 H${X(97)} V46 H${X(98) + cw}`, class: 'wv' }));
  const seg = (y, e0, e1, label, cls) => {
    const a = X(e0), b = X(e1 + 1);
    svg.appendChild(S('rect', { x: a + 0.5, y: y - 9, width: b - a - 1, height: 18, rx: 3, class: cls }));
    svgT(svg, { x: (a + b) / 2, y: y + 4, 'text-anchor': 'middle', class: 'wv-t' }, label);
  };
  [['OP8', 1, 8], ['ADDR8', 9, 16], ['D31:24', 17, 24], ['D23:16', 25, 32], ['D15:8', 33, 40], ['D7:0', 41, 48]].forEach(([l, a, b]) => seg(84, a, b, l, 'fr-req'));
  seg(84, 49, 56, { zh: '0（轉向）', en: '0 (turn)' }, 'fr-turn');
  seg(116, 49, 56, { zh: '轉向', en: 'turn' }, 'fr-turn');
  [['STATUS8', 57, 64], ['R31:24', 65, 72], ['R23:16', 73, 80], ['R15:8', 81, 88], ['R7:0', 89, 96]].forEach(([l, a, b]) => seg(116, a, b, l, 'fr-rep'));
  const mark = (e, label, y) => {
    svg.appendChild(S('line', { x1: X(e), x2: X(e), y1: 10, y2: 130, class: 'fr-mark' }));
    svgT(svg, { x: X(e) + 3, y, class: 't-acc t-mono', 'font-size': 10.5 }, label);
  };
  mark(49, { zh: '49：接受＋快照', en: '49: accept + snapshot' }, 154);
  mark(57, { zh: '57：第一個回覆 bit', en: '57: first reply bit' }, 166);
  mark(96, '96', 154);
  [1, 8, 16, 24, 32, 40, 48, 56, 64, 72, 80, 88, 96].forEach(e => svg.appendChild(S('text', { x: X(e) + cw / 2, y: 140, 'text-anchor': 'middle', class: 'g-tick' }, e)));
  el.innerHTML = `<div class="dl-h">${B('一筆交易（96 個有效上升緣＋至少 1 拍 CS_N 高）', 'One transaction (96 active rising edges + at least 1 clock CS_N high)')}</div>`;
  const wrap = document.createElement('div'); wrap.className = 'scroll'; wrap.appendChild(svg); el.appendChild(wrap);
  const p = document.createElement('p'); p.className = 'small muted';
  p.innerHTML = B('主機在下降緣改 MOSI／CS_N、在下降緣取樣 MISO；晶片暫存器只用上升緣。第 49 拍是唯一的請求邊緣，回覆在同一拍快照，所以讀值不會在傳送途中被撕裂。', 'The host changes MOSI/CS_N and samples MISO on falling edges; chip registers use rising edges only. Edge 49 is the only request edge and the reply is snapshotted there, so read data cannot tear mid-transfer.');
  el.appendChild(p);
}

// =====================================================================
// Stepper — word-parallel NAND-byte arithmetic (cells give AND, the Group MUX inverts), q7..0
// =====================================================================
const LAST = 11;   // 0 clear,1..8 word planes,9 correction view,10/11 low/high writes
function segButtons(host, vals, curV, fn, lbl) {
  host.innerHTML = vals.map(v => `<button type="button" data-v="${v}" aria-pressed="${v === curV}">${lbl(v)}</button>`).join('');
  $$('button', host).forEach(b => b.addEventListener('click', () => fn(+b.dataset.v)));
}
function renderStepper() {
  segButtons($('#jSeg'),[0,1,2,3],ST.j,v=>{ST.j=v;renderStepper();},String);
  segButtons($('#gSeg'),[0,1],ST.g,v=>{ST.g=v;renderStepper();},String);
  const R=macFor(ST.j,ST.g),k=ST.step,slot=4*ST.g+ST.j;
  const st=k>=1 && k<=8 ? R.steps[k-1]:null;
  $('#slotLine').innerHTML=`slot ${slot} · DOMEM ${2*slot}/${2*slot+1} · 8 word updates`;
  const choices=[[0,B('清 A','Clear A')],...R.steps.map((x,i)=>[i+1,`q${x.q}: S=${x.S}`]),[9,B('修正 −4080','Correct −4080')],[10,B('寫低16','Write low16')],[11,B('寫高16＋commit','Write high16 + commit')]];
  $('#stChips').innerHTML=choices.map(([i,t])=>`<button type="button" data-i="${i}" class="${i===k?'cur':i<k?'done':''}">${t}</button>`).join('');
  $$('#stChips button').forEach(b=>b.addEventListener('click',()=>{stopPlay();ST.step=+b.dataset.i;renderStepper();}));
  const low=R.y&65535,high=(R.y>>>16)&65535;
  let ex;
  if(k===0) ex=B('DOT_INIT：A=0，q=7。每次選完整 group 的16個 NAND byte，沒有 p 迴圈。','DOT_INIT: A=0,q=7. Each compute selects sixteen complete NAND bytes; no p loop.');
  else if(st) ex=B(`q${st.q}：讀權重 row ${8*ST.j+st.q}，選 g=${ST.g} 的16個 NAND byte。S=${st.S}；${st.first?'A=S':`A=2×(${st.prev})−S`}=${st.acc}。`, `q${st.q}: read weight row ${8*ST.j+st.q}, select group ${ST.g}'s sixteen NAND bytes. S=${st.S}; ${st.first?'A=S':`A=2×(${st.prev})−S`}=${st.acc}.`);
  else if(k===9) ex=B(`8次更新後 A=${R.A}；結果=A−4080=${R.y}。這是組合輸出修正，這個教學步驟不是額外 clock。`,`After8 updates A=${R.A}; result=A−4080=${R.y}. Correction is combinational; this teaching view is not an extra clock.`);
  else ex=B(`保持修正後的結果 ${R.y}；${k===10?'低':'高'}16 bit=0x${hex(k===10?low:high,4)} → row ${2*slot+(k===11?1:0)}。兩次寫入都完成才 commit。`,`Hold corrected result ${R.y}; ${k===10?'low':'high'}16=0x${hex(k===10?low:high,4)} → row ${2*slot+(k===11?1:0)}. Commit only after both writes complete.`);
  $('#stExplain').innerHTML=ex;
  let h='<thead><tr><th>k</th><th>wl</th>';
  for(let c=15;c>=0;c--)h+=`<th class="${(c>>3)===ST.g?'selh':''}">${c}</th>`;
  h+='<th>NAND byte</th></tr></thead><tbody>';
  for(let r=0;r<16;r++) {
    h+=`<tr><td>${r}</td><td>${st?st.wq[r]:'—'}</td>`;
    for(let c=15;c>=0;c--){const g=c>>3,v=(ST.X[g][r]>>(c%8))&1;h+=`<td class="${v?'b1':''} ${(c>>3)===ST.g?'sel':''}">${v}</td>`;}
    h+=`<td>${st?'0x'+hex(st.dout[r],2):'—'}</td></tr>`;
  }
  $('#bitTbl').innerHTML=h+'</tbody>';renderTree(st);
  let t='<thead><tr><th>q</th><th>WS row</th><th>S (NAND sum)</th><th>raw A</th></tr></thead><tbody>';
  R.steps.slice(0,Math.min(k,8)).forEach((x,i)=>{t+=`<tr class="${i+1===k?'cur':''}"><td>${x.q}</td><td>${8*ST.j+x.q}</td><td>${x.S}</td><td>${x.acc}</td></tr>`;});
  if(k>=9)t+=`<tr><td>+C</td><td>C=−4080</td><td>${R.A}−4080</td><td>${R.y}</td></tr>`;
  if(k>=10)t+=`<tr><td>LO</td><td>${2*slot}</td><td>0x${hex(low,4)}</td><td>${R.y}</td></tr>`;
  if(k===11)t+=`<tr><td>HI</td><td>${2*slot+1}</td><td>0x${hex(high,4)}</td><td>commit</td></tr>`;
  $('#traceTbl').innerHTML=t+'</tbody>';
  $('#finalEq').innerHTML=`${k>=9?`result=${R.A}−4080=<b>${R.y}</b>`:B('8次 word update 後做修正','Correct after8 word updates')} · reference Σ A·W=${R.ref} <span class="${R.y===R.ref?'okmark':'badmark'}">${R.y===R.ref?'✓':'✗'}</span>`;
  let y='<thead><tr><th></th>'+[0,1,2,3].map(j=>`<th>j=${j}</th>`).join('')+'</tr></thead><tbody>';
  for(let g=0;g<2;g++){y+=`<tr><th>g=${g}</th>`;for(let j=0;j<4;j++){const r=macFor(j,g);y+=`<td data-j="${j}" data-g="${g}" class="${g===ST.g&&j===ST.j?'sel':''}">${r.y} ${r.y===r.ref?'✓':'✗'}</td>`;}y+='</tr>';}
  $('#yTbl').innerHTML=y+'</tbody>';
  $$('#yTbl td').forEach(td=>td.addEventListener('click',()=>{ST.j=+td.dataset.j;ST.g=+td.dataset.g;renderStepper();}));
}
function renderTree(st) {
  const svg = $('#treeSvg');
  svg.innerHTML = '';
  const xs = [4, 96, 184, 268, 350], bw = [48, 56, 60, 64, 74], wid = ['8b', '9b', '10b', '11b', '12b'];
  const lv = st ? st.lv : [Array(16).fill(null), Array(8).fill(null), Array(4).fill(null), Array(2).fill(null), [null]];
  const all = [Array.from({ length: 16 }, (_, i) => 12 + i * 16.6)];
  for (let l = 1; l < 5; l++) { const p = all[l - 1], q = []; for (let i = 0; i < p.length; i += 2) q.push((p[i] + p[i + 1]) / 2); all.push(q); }
  for (let l = 1; l < 5; l++) all[l].forEach((y, i) => {
    [all[l - 1][2 * i], all[l - 1][2 * i + 1]].forEach(cy => svg.appendChild(S('path', { d: `M${xs[l - 1] + bw[l - 1]} ${cy} C ${xs[l - 1] + bw[l - 1] + 18} ${cy}, ${xs[l] - 18} ${y}, ${xs[l]} ${y}`, fill: 'none', stroke: 'var(--line)', 'stroke-width': 1.2 })));
  });
  for (let l = 0; l < 5; l++) all[l].forEach((y, i) => {
    const v = lv[l][i], last = l === 4, on = l === 0 && v === 1;
    svg.appendChild(S('rect', { x: xs[l], y: y - 7.5, width: bw[l], height: 15, rx: 3, fill: last ? 'var(--accent-soft)' : on ? 'var(--irene-bg)' : 'var(--surface-2)', stroke: last ? 'var(--accent)' : 'none' }));
    svg.appendChild(S('text', { x: xs[l] + bw[l] - 5, y: y + 4, 'text-anchor': 'end', class: 't-ink t-mono', 'font-size': 10.5 }, v === null ? '—' : String(v)));
  });
  wid.forEach((w, l) => svg.appendChild(S('text', { x: xs[l] + bw[l] / 2, y: 296, 'text-anchor': 'middle', class: 't-mut t-mono', 'font-size': 10.5 }, w)));
  svg.appendChild(S('text', { x: xs[4] + bw[4] / 2, y: all[4][0] - 14, 'text-anchor': 'middle', class: 't-acc t-mono', 'font-size': 11 }, 'S'));
  if (st) svg.appendChild(S('text', { x: xs[4] + bw[4] / 2, y: all[4][0] + 24, 'text-anchor': 'middle', class: 't-acc t-mono', 'font-size': 10.5 }, `sum = ${st.S}`));
}
let playT = null;
function stopPlay() { if (playT) { clearInterval(playT); playT = null; $('#stPlay').innerHTML = B('自動播放', 'Play'); } }
$('#stNext').addEventListener('click', () => { stopPlay(); ST.step = Math.min(LAST, ST.step + 1); renderStepper(); });
$('#stPrev').addEventListener('click', () => { stopPlay(); ST.step = Math.max(0, ST.step - 1); renderStepper(); });
$('#stEnd').addEventListener('click', () => { stopPlay(); ST.step = LAST; renderStepper(); });
$('#stPlay').addEventListener('click', () => {
  if (playT) { stopPlay(); return; }
  if (ST.step >= LAST) ST.step = 0;
  renderStepper();
  $('#stPlay').innerHTML = B('暫停', 'Pause');
  playT = setInterval(() => { ST.step++; renderStepper(); if (ST.step >= LAST) stopPlay(); }, 450);
});
function rerenderData() { renderStepper(); renderBitmaps(); renderEditors(); }
$('#randBtn').addEventListener('click', () => { stopPlay(); randomize(Math.floor(Math.random() * 1e9)); ST.step = 0; rerenderData(); });
$('#tbBtn').addEventListener('click', () => { stopPlay(); textbook(); rerenderData(); });
$('#ireneBtn').addEventListener('click', () => { stopPlay(); ireneExample(); rerenderData(); });
const clampU8 = v => Math.max(0, Math.min(255, Math.round(+v || 0)));
const clampS8 = v => Math.max(-128, Math.min(127, Math.round(+v || 0)));
function renderEditors() {
  let x = '<thead><tr><th>k</th>' + Array.from({ length: 16 }, (_, i) => `<th>${i}</th>`).join('') + '</tr></thead><tbody>';
  for (let g = 0; g < 2; g++) x += `<tr><th>A[${g},k]</th>` + ST.X[g].map((v, i) => `<td><input type="number" min="0" max="255" id="ex-${g}-${i}" data-g="${g}" data-i="${i}" value="${v}" style="width:62px" aria-label="A[${g},${i}]"></td>`).join('') + '</tr>';
  $('#xEdit').innerHTML = x + '</tbody>';
  let w = '<thead><tr><th>k</th>' + [0, 1, 2, 3].map(j => `<th>W[${j},k]</th>`).join('') + '</tr></thead><tbody>';
  for (let i = 0; i < 16; i++) w += `<tr><th>${i}</th>` + [0, 1, 2, 3].map(j => `<td><input type="number" min="-128" max="127" id="ew-${i}-${j}" data-i="${i}" data-j="${j}" value="${ST.W[i][j]}" style="width:66px" aria-label="W[${j},${i}]"></td>`).join('') + '</tr>';
  $('#wEdit').innerHTML = w + '</tbody>';
  $$('#xEdit input').forEach(inp => inp.addEventListener('change', () => { const v = clampU8(inp.value); inp.value = v; ST.X[+inp.dataset.g][+inp.dataset.i] = v; renderStepper(); renderBitmaps(); }));
  $$('#wEdit input').forEach(inp => inp.addEventListener('change', () => { const v = clampS8(inp.value); inp.value = v; ST.W[+inp.dataset.i][+inp.dataset.j] = v; renderStepper(); renderBitmaps(); }));
}
$('#copyTv').addEventListener('click', () => {
  const R = macFor(ST.j, ST.g), s = 4 * ST.g + ST.j;
  const lines = [`# CCU test vector  j=${ST.j} g=${ST.g} slot=${s}  (A: U8, W: S8,16 terms; q7..0, NAND bytes after the inverting Group MUX)`,
    '# step q ws_addr grp_sel weight_lines NAND_bytes sum raw_A'];
  R.steps.forEach((x,i)=>lines.push(`${i+1} ${x.q} ${8*ST.j+x.q} ${ST.g} ${bitsToHex(x.wq)} ${x.dout.map(v=>hex(v,2)).join(',')} ${x.S} ${x.acc}`));
  lines.push(`# correction C=-4080, final raw A=${R.A}`);
  lines.push(`# result = ${R.y}   ref = ${R.ref}   domem row ${2 * s} = 0x${hex((R.y >>> 0) & 0xffff, 4)}   row ${2 * s + 1} = 0x${hex((R.y >>> 16) & 0xffff, 4)}`);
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
// FSM (03 Controller, 25 states)
// =====================================================================
let selSt = 'MAC_WAIT';
const CTX = {};
function drawFsm(svg, F, withDefs) {
  svg.innerHTML = '';
  const W = F.w || 1000, H = F.h || 500, bw = (D.fsm.box && D.fsm.box.w) || 150, bh = (D.fsm.box && D.fsm.box.h) || 46;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  if (withDefs) {
    const defs = S('defs');
    [['arw2', 'mk-m'], ['arw2e', 'mk-e']].forEach(([id, cls]) => {
      const m = S('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' });
      m.appendChild(S('path', { d: 'M0 0 L10 5 L0 10 Z', class: cls }));
      defs.appendChild(m);
    });
    svg.appendChild(defs);
  }
  if (F.legend) svgT(svg, { x: 20, y: H - 10, class: 't-mut', 'font-size': 11.5 }, F.legend);
  F.edges.forEach(e => svg.appendChild(S('polyline', { points: e.p.map(p => p.join(',')).join(' '), class: 'edge' + (e.err ? ' err' : '') + (e.nomark ? ' nomark' : '') })));
  F.edges.forEach(e => {
    if (!e.l) return;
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
    const main = s.ghost ? D.fsm.states.find(x => x.id === s.id) || {} : s;
    const g = S('g', { class: 'st' + (s.err || main.err ? ' err' : '') + (s.ghost ? ' ghost' : '') + (F !== D.fsm && !s.ghost ? ' secst' : ''), 'data-s': s.id, tabindex: 0, role: 'button', 'aria-label': s.id });
    g.appendChild(S('rect', { x: s.x - bw / 2, y: s.y - bh / 2, width: bw, height: bh, rx: 7 }));
    g.appendChild(S('text', { x: s.x, y: s.y - 3, 'text-anchor': 'middle', class: 's1' }, s.id));
    if (main.code !== undefined) g.appendChild(S('text', { x: s.x - bw / 2 + 5, y: s.y - bh / 2 + 10, class: 's0' }, String(main.code)));
    svgT(g, { x: s.x, y: s.y + 12, 'text-anchor': 'middle', class: 's2' }, main.s2);
    g.addEventListener('click', () => selectState(s.id));
    g.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); selectState(s.id); } });
    svg.appendChild(g);
  });
}
function buildFsm() {
  const F = D.fsm;
  if (!F) return;
  drawFsm($('#fsmSvg'), F, true);
  if (F.sec && SEC === 'with') { drawFsm($('#fsmSecSvg'), F.sec, false); $('#fsmSecTitle').innerHTML = L(F.sec.title); }
  else $('#fsmSecSvg').innerHTML = '';
  if (SEC !== 'with' && !F.states.some(x => x.id === selSt)) selSt = 'MAC_WAIT';
  selectState(selSt);
}
function selectState(id) {
  const F = D.fsm;
  if (!F) return;
  selSt = id;
  $$('#fsmSvg .st, #fsmSecSvg .st').forEach(g => g.classList.toggle('sel', g.dataset.s === id));
  const s = F.states.find(x => x.id === id) || ((F.sec && F.sec.states) || []).find(x => x.id === id && !x.ghost);
  if (!s) return;
  const isSec = !F.states.includes(s);
  const n = CTX.job && s.cyc ? (CTX.job.stateCycles[s.id] || 0) : null;
  const tag = isSec ? `<span class="tag sectag">${B('安全功能', 'security')}</span>`
    : n === null ? '' : `<span class="tag">${B(`整個 job 約 ${fmt(n)} 拍（${pct(n, CTX.job.total)}%）`, `about ${fmt(n)} clocks per job (${pct(n, CTX.job.total)}%)`)}</span>`;
  $('#stDetail').innerHTML = `<div class="row" style="margin-bottom:10px"><h3 class="mono">${esc(s.id)}</h3>${s.code !== undefined ? `<span class="tag">code ${esc(s.code)}</span>` : ''}${L(s.s2)}${tag}</div>
    <div class="grid2"><div class="stack"><p>${L(s.does)}</p><p class="small"><b>${B('離開條件：', 'Leaves when: ')}</b>${L(s.exit)}</p></div>
    <div><div class="dl-h">${B('會動到的訊號', 'Signals it drives')}</div><div class="row" style="gap:6px">${(s.sig || []).map(x => `<code>${esc(x)}</code>`).join('')}</div></div></div>`;
}

// =====================================================================
// Signal table (gathered from every baseline block file)
// =====================================================================
let sigOwner = 'all';
function allSignals() {
  const out = [];
  [...(cfg.blocks || []), ...(SEC === 'with' ? OPTIONAL : [])].forEach(id => { const b = D.blocks[id]; if (b) (b.signals || []).forEach(s => out.push({ s, id, o: ownerKey(b), owners: b.owner || [] })); });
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
    rows.map(r => `<tr><td class="signame"><span class="dot" data-o="${r.o}"></span> ${sigName(r.s.name)}</td><td class="mono nw">${esc(r.s.w)}</td><td class="nw">${ep(r.s.from)} → ${ep(r.s.to)}</td><td>${L({ zh: r.s.zh, en: r.s.en })}</td><td class="nw"><a href="#blocks" data-goto="${esc(r.id)}" class="mono small">${esc(r.id)}.js</a></td></tr>`).join('') + '</tbody>';
  $('#sigCount').innerHTML = B(`顯示 ${rows.length} / ${all.length} 條。`, `Showing ${rows.length} of ${all.length}.`);
  $('#sigN').textContent = String(all.length);
  $('#sigFrom').innerHTML = SEC === 'with' ? B('從每個區塊檔收集（含 PUF、ASCON）。', 'From every block file (incl. PUF, ASCON).') : B('從每個區塊檔收集（不含安全選項）。', 'From every block file (no security option).');
}
$('#sigSearch').addEventListener('input', renderSigTable);

// =====================================================================
// Timing simulator — controller-level job trace from site/model.js
// =====================================================================
const SIM = { mode: 'base', win: 'load', start: 0 };
const PKEYS = ['prep', 'gap', 'access', 'sense', 'release', 'recover', 'post', 'publish'];
const WN = 120;
function simParams() { const o = { reuse: SIM.mode === 'reuse' }; PKEYS.forEach(k => { o[k] = +$('#' + k).value; }); return o; }
$$('#modeSeg button').forEach(b => b.addEventListener('click', () => {
  SIM.mode = b.dataset.v;
  $$('#modeSeg button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  runSim();
}));
PKEYS.forEach(id => $('#' + id).addEventListener('input', () => { $('#' + id + 'O').textContent = $('#' + id).value; runSim(); }));
function setSim(o) {
  if (o.mode || o.reuse !== undefined) {
    SIM.mode = o.mode || (o.reuse ? 'reuse' : 'base');
    $$('#modeSeg button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v === SIM.mode)));
  }
  PKEYS.forEach(k => { if (o[k] !== undefined) { $('#' + k).value = o[k]; $('#' + k + 'O').textContent = o[k]; } });
  runSim();
}
$('#simReset').addEventListener('click', () => setSim({ prep: 1, gap: 1, access: 1, sense: 1, release: 1, recover: 1, post: 1, publish: 1 }));
function initSimDefaults() {
  const set = (id, v) => { const el = $('#' + id); el.value = v; const o = $('#' + id + 'O'); if (o) o.textContent = el.value; };
  ['prep', 'gap', 'access', 'sense', 'release', 'recover'].forEach(k => set(k, param('wl-driver', k, 1)));
  set('post', param('postproc', 'post', 1));
  set('publish', param('output-buffer', 'publish', 1));
  $('#paramSrc').innerHTML = B('滑桿預設值來自區塊檔：PREP…RECOVER ← wl-driver.js、後處理 ← postproc.js、PUBLISH ← output-buffer.js。CAPTURE 固定 1 拍；寫入沒有 SENSE／CAPTURE。', 'Slider defaults come from the block files: PREP…RECOVER ← wl-driver.js, post ← postproc.js, PUBLISH ← output-buffer.js. CAPTURE is always 1 clock; writes have no SENSE/CAPTURE.');
}
const CAT = [['load', ['DAMEM 載入（16 row）', 'DAMEM load (16 rows)'], 'irene'], ['wread', ['權重讀取', 'weight reads'], 'alex'], ['prod', ['乘積＋MAC', 'products + MAC'], 'ana'],
  ['wb', ['DOMEM 寫回', 'DOMEM write-back'], 'hans'], ['rd', ['DOMEM 讀回', 'DOMEM readback'], 'hans'], ['post', ['後處理＋發布', 'post + publish'], 'jiawei'], ['ctl', ['init／advance', 'init / advance'], 'mix']];
function runSim() {
  const p = simParams();
  const job = M.job(p);
  const base = M.job({ ...p, reuse: false }), reu = M.job({ ...p, reuse: true });
  CTX.job = job;
  const d = job.total - base.total;
  $('#simMetrics').innerHTML = [
    [fmt(job.total), B('CYCLE_COUNT（START → FINISH）', 'CYCLE_COUNT (START → FINISH)'), SIM.mode === 'base' ? '' : `<em class="${d < 0 ? 'down' : d > 0 ? 'up' : ''}">${B(`${d > 0 ? '+' : ''}${fmt(d)} 拍 vs 基準`, `${d > 0 ? '+' : ''}${fmt(d)} vs baseline`)}</em>`],
    [fmt(job.cnt.mac), B('word-plane 更新（mac_fire）', 'word-plane updates (mac_fire)'), ''],
    [fmt(job.cnt.commit * 16), 'MAC_COUNT', ''],
    [fmt(job.cnt.stall), 'STALL_COUNT', `<em>${pct(job.cnt.stall, job.total)}%</em>`],
    [fmt(job.cnt.wsRead), B('權重 SRAM 讀取', 'weight SRAM reads'), ''],
    [pct(job.cat.prod, job.total) + '%', B('花在乘積＋MAC', 'spent on products + MAC'), '']
  ].map(([v, l, e]) => `<div><b>${v}</b><span>${l}</span>${e}</div>`).join('');
  const maxC = Math.max(...CAT.map(c => job.cat[c[0]]));
  $('#cmpCycles').innerHTML = CAT.map(([k, n, o]) => `<div class="cmpbar"><span>${B(n[0], n[1])}</span><div><div class="bar" data-o="${o}" style="width:${100 * job.cat[k] / maxC}%"></div></div><span class="v">${fmt(job.cat[k])}</span></div>`).join('');
  const ops = [[['DAMEM 寫入', 'DAMEM write'], job.cnt.daWrite, job.opLen.W - 1 + 3, 'irene'], [['權重讀取', 'weight read'], job.cnt.wsRead, job.opLen.R, 'alex'], [['DAMEM 運算', 'DAMEM compute'], job.cnt.daCompute, job.opLen.C, 'irene'],
    [['DOMEM 寫入', 'DOMEM write'], job.cnt.dmWrite, job.opLen.W, 'hans'], [['DOMEM 讀取', 'DOMEM read'], job.cnt.dmRead, job.opLen.R, 'hans']];
  const maxO = Math.max(...ops.map(o => o[1] * o[2]));
  $('#cmpReads').innerHTML = ops.map(([n, c, l, o]) => `<div class="cmpbar"><span>${B(n[0], n[1])}</span><div><div class="bar" data-o="${o}" style="width:${100 * c * l / maxO}%"></div></div><span class="v">${c} × ${l}</span></div>`).join('');
  const nAll = job.cnt.daWrite + job.cnt.wsRead + job.cnt.daCompute + job.cnt.dmWrite + job.cnt.dmRead;
  const nRd = job.cnt.wsRead + job.cnt.daCompute + job.cnt.dmRead;
  let zh = `每個讀取／運算是 ${job.opLen.R} 拍、寫入 ${job.opLen.W} 拍（REQ＋ISSUE＋phase＋兩拍回應）。64 次 DAMEM 運算佔了 ${pct(job.cat.prod, job.total)}%：此模型假設加法樹和修正路徑符合 clock，實際瓶頸要量測。ACCESS 每多 1 拍，job 多 ${fmt(nAll)} 拍；SENSE 每多 1 拍多 ${fmt(nRd)} 拍。`;
  let en = `Each read/compute takes ${job.opLen.R} clocks and each write ${job.opLen.W} (REQ + ISSUE + phases + two response clocks). The 64 DAMEM computes take ${pct(job.cat.prod, job.total)}%: the model assumes the word tree and correction path meet timing; the real bottleneck requires measurement. One more ACCESS clock adds ${fmt(nAll)} clocks per job; one more SENSE clock adds ${fmt(nRd)}.`;
  if (SIM.mode === 'reuse') { zh += `延伸排程（不在 MVP）：權重讀取 ${base.cnt.wsRead} → ${reu.cnt.wsRead} 次，job ${fmt(base.total)} → ${fmt(reu.total)} 拍，但要多一個 ACC32。`; en += ` Extension schedule (not in the MVP): weight reads ${base.cnt.wsRead} → ${reu.cnt.wsRead}, job ${fmt(base.total)} → ${fmt(reu.total)} clocks, at the cost of a second ACC32.`; }
  zh += '拍數少不等於比較快：還要乘上 Tclk，而 Tclk 受記憶體最小／最大視窗限制。'; en += ' Fewer clocks is not faster by itself: multiply by Tclk, which the memories’ min/max windows also limit.';
  $('#simInsight').innerHTML = B(zh, en);
  const sl = $('#winStart');
  sl.max = Math.max(0, job.total - WN);
  setWindow(SIM.win, true);
  runPhases();
  selectState(selSt);
}
function setWindow(w, keep) {
  const job = CTX.job; if (!job) return;
  const m = job.marks;
  if (w) {
    SIM.win = w;
    $$('#winSeg button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.w === w)));
    const at = { load: 0, wread: m.dot, wb: m.wb - 26, post: m.post, end: job.total - 40 }[w] || 0;
    SIM.start = Math.max(0, Math.min(job.total - WN, at));
  } else if (!keep) SIM.start = +$('#winStart').value;
  SIM.start = Math.max(0, Math.min(Math.max(0, job.total - WN), SIM.start));
  $('#winStart').value = SIM.start;
  $('#winO').textContent = fmt(SIM.start);
  renderTimeline(job, SIM.start);
  renderCycTable(job, SIM.start);
}
$$('#winSeg button').forEach(b => b.addEventListener('click', () => setWindow(b.dataset.w)));
$('#winStart').addEventListener('input', () => { $$('#winSeg button').forEach(x => x.setAttribute('aria-pressed', 'false')); SIM.win = null; SIM.start = +$('#winStart').value; setWindow(null, true); });
const CAT_O = Object.fromEntries(CAT.map(c => [c[0], c[2]]));
const TGT_O = { WS: 'alex', DA: 'irene', DM: 'hans' };
const idxText = r => (r.k !== null && r.k !== undefined ? `k${r.k}` : r.slot !== null && r.slot !== undefined ? `s${r.slot}${r.q !== null && r.q !== undefined ? ` q${r.q}` : ''}${r.p !== null && r.p !== undefined ? ` p${r.p}` : ''}` : '');
function renderTimeline(job, start) {
  const end = Math.min(job.total, start + WN), T = end - start, cw = 18, top = 22, gh = 30, wh = 21, sepH = 22;
  const cyc = job.cyc.slice(start, end);
  const LANES = [['st', { zh: '控制器狀態', en: 'controller' }, 'state'], ['ci', 'CI', 'state'], ['ph', { zh: 'B08 phase', en: 'B08 phase' }, { zh: '目標：WS／DA／DM', en: 'target: WS/DA/DM' }], ['ix', { zh: '索引', en: 'indices' }, 'k / s q p']];
  const WROWS = [['clk', 'clk', 'clk'], ['ci_req_valid', 'ci_req_valid', 'b'], ['ci_req_fire', 'ci_req_fire (A)', 'b'], ['m_req_fire', 'm_req_fire (B)', 'b'], ['m_rsp_fire', 'm_rsp_fire (C)', 'b'],
    ['ci_rsp_valid', 'ci_rsp_valid', 'b'], ['ci_rsp_fire', 'ci_rsp_fire (D)', 'b'], ['mac_fire', 'mac_fire', 'b'], ['acc_clear', 'acc_clear', 'b'], ['half_sel', 'half_sel', 'bus'], ['dot_commit', 'dot_commit', 'b'], ['wait_tick', 'wait_tick', 'b'],
    ['PRE', 'CTRL_Q.PRE', 'q'], ['WDRV', 'CTRL_Q.WDRV', 'q'], ['WWL', 'CTRL_Q.WWL', 'q'], ['RWL', 'CTRL_Q.RWL', 'q'], ['SAE', 'CTRL_Q.SAE', 'q'], ['EVAL', 'CTRL_Q.EVAL', 'q'], ['CAP', 'CTRL_Q.CAP', 'q'], ['addr', 'target:addr', 'bus']];
  const H = top + LANES.length * gh + sepH + WROWS.length * wh + 6, W = T * cw + 8, LW = 132;
  const lab = $('#tLab'), svg = $('#tSvg');
  lab.innerHTML = ''; svg.innerHTML = '';
  lab.setAttribute('width', LW); lab.setAttribute('height', H); lab.setAttribute('viewBox', `0 0 ${LW} ${H}`);
  svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svgT(lab, { x: 10, y: 15, class: 'g-lab2' }, { zh: '拍 →', en: 'clock →' });
  LANES.forEach((r, i) => {
    const y = top + i * gh;
    svg.appendChild(S('rect', { x: 0, y, width: W, height: gh, class: 'g-row' + (i % 2 ? ' alt' : '') }));
    lab.appendChild(S('rect', { x: 0, y, width: LW, height: gh, class: 'g-row' + (i % 2 ? ' alt' : '') }));
    svgT(lab, { x: 10, y: y + 13, class: 'g-lab' }, r[1]);
    svgT(lab, { x: 10, y: y + 25, class: 'g-lab2', 'font-size': 9.5 }, r[2]);
  });
  const wy0 = top + LANES.length * gh + sepH;
  svgT(lab, { x: 10, y: wy0 - 7, class: 'g-lab2' }, { zh: '控制訊號', en: 'control signals' });
  svg.appendChild(S('line', { x1: 0, y1: wy0 - 2, x2: W, y2: wy0 - 2, class: 'g-grid' }));
  WROWS.forEach((r, i) => {
    const y = wy0 + i * wh;
    if (i % 2) { svg.appendChild(S('rect', { x: 0, y, width: W, height: wh, class: 'g-row alt' })); lab.appendChild(S('rect', { x: 0, y, width: LW, height: wh, class: 'g-row alt' })); }
    lab.appendChild(S('text', { x: 10, y: y + 14, class: 'g-lab2', fill: 'var(--ink)' }, r[1]));
  });
  for (let c = 0; c <= T; c++) {
    const x = c * cw, abs = start + c;
    if (abs % 4 === 0) svg.appendChild(S('line', { x1: x, y1: top - 4, x2: x, y2: H, class: 'g-grid' }));
    if (abs % 8 === 0 && c < T) svg.appendChild(S('text', { x: x + 2, y: 13, class: 'g-tick' }, abs));
  }
  // lanes: merged segments
  const lane = (li, keyFn, labelFn, oFn, titleFn) => {
    const y = top + li * gh;
    let s0 = 0;
    for (let c = 1; c <= T; c++) {
      if (c === T || keyFn(cyc[c]) !== keyFn(cyc[s0])) {
        const r = cyc[s0], k = keyFn(r);
        if (k !== null) {
          const rect = S('rect', { x: s0 * cw + 1, y: y + 4, width: Math.max(2, (c - s0) * cw - 2), height: gh - 8, rx: 3, class: 'op', 'data-o': oFn(r) });
          rect.appendChild(S('title', null, titleFn(r, start + s0, start + c - 1)));
          svg.appendChild(rect);
          const lbl = labelFn(r), room = (c - s0) * cw;
          if (lbl && room >= lbl.length * 5.6 + 4) svg.appendChild(S('text', { x: (s0 + c) / 2 * cw, y: y + gh / 2 + 3.5, 'text-anchor': 'middle', class: 'op-t' }, lbl));
        }
        s0 = c;
      }
    }
  };
  const clkTxt = (a, b) => (a === b ? tl(`拍 ${a}`, `clock ${a}`) : tl(`拍 ${a}–${b}`, `clocks ${a}–${b}`));
  lane(0, r => r.st, r => r.st, r => CAT_O[r.cat] || 'mix', (r, a, b) => `${r.st} · ${clkTxt(a, b)}`);
  lane(1, r => r.ci, r => r.ci, () => 'mix', (r, a, b) => `CI ${r.ci} · ${clkTxt(a, b)}`);
  lane(2, r => (r.ph === 'IDLE' ? null : r.ph + '|' + r.tgt + '|' + r.addr), r => r.ph, r => TGT_O[r.tgt] || 'mix', (r, a, b) => `${r.tgt} ${r.op === 'W' ? 'WRITE' : r.op === 'R' ? 'READ' : 'COMPUTE'} @${r.addr} · ${r.ph} · ${clkTxt(a, b)}`);
  lane(3, r => idxText(r) || null, r => idxText(r), () => 'mix', (r, a, b) => `${idxText(r)} · ${clkTxt(a, b)}`);
  // waves
  const val = (r, key, kind) => {
    if (kind === 'q') return r.ctrl && r.ctrl.includes(key) ? 1 : 0;
    if (key === 'addr') return r.tgt && r.ci !== 'IDLE' ? `${r.tgt}:${r.addr}` : (r.ci_req_valid ? `${r.tgt}:${r.addr}` : null);
    if (key === 'half_sel') return r.half_sel === undefined ? null : r.half_sel;
    if (key === 'wait_tick') return r.wait ? 1 : 0;
    return r[key] ? 1 : 0;
  };
  WROWS.forEach((wr, i) => {
    const y = wy0 + i * wh, hi = y + 5, lo = y + wh - 5;
    if (wr[2] === 'clk') {
      let d = `M0 ${lo}`;
      for (let c = 0; c < T; c++) { const x = c * cw; d += ` L${x} ${hi} L${x + cw / 2} ${hi} L${x + cw / 2} ${lo} L${x + cw} ${lo}`; }
      svg.appendChild(S('path', { d, class: 'wv-clk' }));
    } else if (wr[2] === 'b' || wr[2] === 'q') {
      let d = '', prev = null;
      for (let c = 0; c < T; c++) { const v = val(cyc[c], wr[0], wr[2]); const yy = v ? hi : lo; if (prev === null) d = `M0 ${yy}`; else if (v !== prev) d += ` L${c * cw} ${prev ? hi : lo} L${c * cw} ${yy}`; prev = v; }
      d += ` L${T * cw} ${prev ? hi : lo}`;
      svg.appendChild(S('path', { d, class: 'wv' + (wr[2] === 'q' ? ' q' : '') }));
    } else {
      let s0 = 0;
      for (let c = 1; c <= T; c++) {
        if (c === T || val(cyc[c], wr[0], wr[2]) !== val(cyc[s0], wr[0], wr[2])) {
          const x0 = s0 * cw, x1 = c * cw, v = val(cyc[s0], wr[0], wr[2]);
          if (v === null || v === undefined) svg.appendChild(S('rect', { x: x0, y: hi + 3, width: x1 - x0, height: lo - hi - 6, class: 'wv-x' }));
          else {
            const mid = (hi + lo) / 2, kk = Math.min(3, (x1 - x0) / 3);
            svg.appendChild(S('polygon', { points: `${x0},${mid} ${x0 + kk},${hi} ${x1 - kk},${hi} ${x1},${mid} ${x1 - kk},${lo} ${x0 + kk},${lo}`, class: 'wv-bus' }));
            if (x1 - x0 >= String(v).length * 6 + 4) svg.appendChild(S('text', { x: (x0 + x1) / 2, y: mid + 3.5, 'text-anchor': 'middle', class: 'wv-t' }, String(v)));
          }
          s0 = c;
        }
      }
    }
  });
}
function renderCycTable(job, start) {
  const end = Math.min(job.total, start + WN);
  const EV = ['ci_req_fire', 'row_accept', 'm_req_fire', 'm_rsp_fire', 'ci_rsp_fire', 'mac_fire', 'acc_clear', 'dot_commit', 'post_req_fire', 'post_rsp_fire', 'publish_fire', 'job_done'];
  let h = `<thead><tr><th>${B('拍', 'clock')}</th><th>${B('控制器', 'controller')}</th><th>CI</th><th>B08</th><th>${B('目標', 'target')}</th><th>${B('索引', 'indices')}</th><th>CTRL_Q</th><th>${B('事件', 'events')}</th></tr></thead><tbody>`;
  for (let c = start; c < end; c++) {
    const r = job.cyc[c];
    h += `<tr><td>${c}</td><td>${r.st}${r.fmt ? ` · ${r.fmt}` : ''}</td><td>${r.ci}</td><td>${r.ph === 'IDLE' ? '' : r.ph}</td><td>${r.tgt ? `${r.tgt} ${r.op}@${r.addr}` : ''}</td><td>${idxText(r)}</td><td>${(r.ctrl || []).join(' ')}</td><td>${EV.filter(e => r[e]).join(' ')}${r.wait ? ' · wait_tick' : ''}</td></tr>`;
  }
  $('#cycTbl').innerHTML = h + '</tbody>';
}

// =====================================================================
// Whole chip: host serial transactions around one job
// =====================================================================
const PH = [['wload', ['權重載入（LOAD_W × 32）', 'weight load (LOAD_W × 32)'], '--p-load'], ['cfg', ['bias／shift 設定', 'bias / shift setup'], '--p-puf'], ['xload', ['輸入載入（LOAD_X × 32）', 'input load (LOAD_X × 32)'], '--p-xin'],
  ['startRun', ['START＋job（含輪詢）', 'START + job (with polling)'], '--p-mac'], ['out', ['讀出（READ_OUT × 8）', 'readout (READ_OUT × 8)'], '--p-out']];
function runPhases() {
  const job = CTX.job; if (!job) return;
  const h = M.host({ idle: +$('#frGap').value, cfgWrites: +$('#cfgW').value }, job.total);
  CTX.host = h;
  const bars = [[['第一個 job（含載入權重）', 'First job (with weight load)'], ['wload', 'cfg', 'xload', 'startRun', 'out']],
    [['權重已在晶片（只換輸入）', 'Weights already on chip (new inputs only)'], ['xload', 'startRun', 'out']]];
  const tot = ks => ks.reduce((a, k) => a + h[k], 0);
  const maxT = tot(bars[0][1]);
  const P = k => PH.find(p => p[0] === k);
  $('#phKey').innerHTML = PH.map(([, n, c]) => `<span><i class="sw" style="background:var(${c})"></i>${B(n[0], n[1])}</span>`).join('');
  $('#phBars').innerHTML = bars.map(([n, ks]) => {
    const t = tot(ks);
    return `<div class="pbar"><div class="hdr"><span>${B(n[0], n[1])}</span><span><b>${fmt(t)}</b> ${B('拍', 'clocks')} · ${B('核心 job', 'core job')} ${(100 * job.total / t).toFixed(1)}%</span></div>
      <div class="track" style="width:${100 * t / maxT}%">${ks.map(k => `<span style="width:${100 * h[k] / t}%;background:var(${P(k)[2]})" title="${esc(tl(P(k)[1][0], P(k)[1][1]))}: ${fmt(h[k])}"></span>`).join('')}</div>
      <div class="small muted mono">${ks.map(k => `${B(P(k)[1][0], P(k)[1][1])} ${fmt(h[k])}`).join(' · ')}</div></div>`;
  }).join('');
  renderAmort(h, job);
  $('#batchTbl').innerHTML = `<thead><tr><th>${B('命令', 'Command')}</th><th class="num">${B('次數', 'Count')}</th><th class="num">${B('拍數', 'Clocks')}</th><th>${B('什麼時候', 'When')}</th></tr></thead><tbody>
    <tr><td>LOAD_W</td><td class="num">32</td><td class="num">${fmt(h.wload)}</td><td>${B('每批權重', 'per weight batch')}</td></tr>
    <tr><td>WR_CSR (BIAS/SHIFT)</td><td class="num">${+$('#cfgW').value}</td><td class="num">${fmt(h.cfg)}</td><td>${B('每批權重（設定會保留）', 'per weight batch (settings persist)')}</td></tr>
    <tr><td>LOAD_X</td><td class="num">32</td><td class="num">${fmt(h.xload)}</td><td>${B('每個 job', 'per job')}</td></tr>
    <tr><td>WR_CSR (START)</td><td class="num">1</td><td class="num">${fmt(h.frame)}</td><td>${B('每個 job', 'per job')}</td></tr>
    <tr><td>RD_CSR (STATUS)</td><td class="num">${h.polls}</td><td class="num">${fmt(h.polls * h.frame)}</td><td>${B('job 進行中輪詢', 'polling during the job')}</td></tr>
    <tr><td>READ_OUT</td><td class="num">8</td><td class="num">${fmt(h.out)}</td><td>${B('每個 job', 'per job')}</td></tr></tbody>`;
  const first = tot(bars[0][1]), io = h.wload + h.cfg + h.xload + h.frame + h.out;
  $('#improveNote').innerHTML = B(`以目前設定（每筆交易 ${h.frame} 拍）：第一個 job 約 ${fmt(first)} 拍，其中序列埠傳輸（不含輪詢）約 ${pct(io, first)}%、核心 job ${pct(job.total, first)}%。要讓整體變快先看傳輸；要讓核心變快先看記憶體 phase 數。`, `With the current settings (${h.frame} clocks per frame): the first job takes about ${fmt(first)} clocks; serial transfers (without polling) are about ${pct(io, first)}% and the core job ${pct(job.total, first)}%. For overall speed look at transfers first; for the core, look at memory phase counts.`);
}
function renderAmort(h, job) {
  const svg = $('#amortSvg');
  svg.innerHTML = '';
  const steady = h.xload + h.startRun + h.out, setup = h.wload + h.cfg;
  const Ns = [1, 2, 4, 8, 16, 32, 64, 128, 256];
  const res = Ns.map(n => setup / n + steady);
  const rel = Ns.map(() => setup + steady);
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
  svgT(svg, { x: (Lx + Rx) / 2, y: Bt + 34, 'text-anchor': 'middle', class: 'chart-t' }, { zh: '同一批權重跑了幾個 job（N）', en: 'Jobs run with one weight batch (N)' });
  svg.appendChild(S('line', { x1: Lx, y1: Bt, x2: Rx, y2: Bt, class: 'chart-ax' }));
  const line = (arr, color, dash) => svg.appendChild(S('polyline', { points: arr.map((y, i) => `${xs(i)},${ys(y)}`).join(' '), class: 'chart-ln', stroke: color, 'stroke-dasharray': dash || null }));
  line(rel, 'var(--p-load)');
  line(res, 'var(--accent)');
  line(Ns.map(() => job.total), 'var(--ana)', '5 4');
  svg.appendChild(S('circle', { cx: xs(Ns.length - 1), cy: ys(res[Ns.length - 1]), r: 3.5, fill: 'var(--accent)' }));
  svgT(svg, { x: xs(1), y: ys(rel[1]) - 8, class: 'chart-t', fill: 'var(--p-load)' }, { zh: '每次重載權重', en: 'reload every time' });
  svgT(svg, { x: xs(4), y: ys(res[4]) - 8, class: 'chart-t', fill: 'var(--accent)' }, { zh: '權重留在晶片裡', en: 'weights stay on chip' });
  svgT(svg, { x: xs(5), y: ys(job.total) + 14, class: 'chart-t', fill: 'var(--ana)' }, { zh: '只算核心 job', en: 'core job only' });
  $('#amortText').innerHTML = B(`權重留在晶片時，載入權重和 bias／shift 平均下來越來越小；但每個 job 還要 ${fmt(h.xload + h.out)} 拍的輸入和讀出傳輸，加上 ${fmt(h.startRun)} 拍的 START＋運算＋輪詢。`, `With weights kept on chip the weight and bias/shift load amortizes away, but every job still needs ${fmt(h.xload + h.out)} clocks of input and readout transfers plus ${fmt(h.startRun)} clocks of START + compute + polling.`);
}
['frGap', 'cfgW'].forEach(id => $('#' + id).addEventListener('change', runPhases));

// =====================================================================
// 10/25 update section
// =====================================================================
function renderUpdate() {
  const U = D.u1025;
  const sec = cfg.security || {};
  renderSecSpec();
  if (!U) return;
  const list = (el, arr) => { $(el).innerHTML = (arr || []).map(x => `<li>${L(x)}</li>`).join(''); };
  const G = U.gonogo || {};
  const stl = { pending: ['待定', 'pending', 'design'], go: ['GO', 'GO', 'done'], nogo: ['NO-GO', 'NO-GO', 'verify'] }[sec.status || 'pending'] || ['待定', 'pending', 'design'];
  $('#ggTitle').innerHTML = L(G.title);
  $('#ggMeta').innerHTML = `${sec.owner ? ownChip(sec.owner) : ''}<span class="tag">${sec.decided ? B('決定', 'decided') : B('期限', 'due')} ${esc(String(sec.decided || sec.due || '—').slice(5).replace('-', '/'))}</span><span class="stage ${stl[2]}">${B(stl[0], stl[1])}</span>`;
  $('#ggWhat').innerHTML = L(G.what);
  if ($('#ggMeasure')) list('#ggMeasure', G.measure);
  if ($('#ggCriteria')) $('#ggCriteria').innerHTML = L(G.criteria);
  $('#vsCards').style.gridTemplateColumns = '1fr';
  $('#vsCards').innerHTML = ['with'].map(k => {
    const v = G[k] || {};
    return `<div class="vcard ${k}${SEC === k ? ' on' : ''}" data-sec="${k}" role="radio" tabindex="0" aria-checked="${SEC === k}">
      <div class="vc-h"><span class="vc-dot" aria-hidden="true"></span><h4>${L(v.title)}</h4><span class="tag">${L(v.tag)}</span></div>
      <ul class="small">${(v.points || []).map(x => `<li>${L(x)}</li>`).join('')}</ul>
      <span class="vc-go"><span class="vc-on">${B('● 10/30 確認：網站只顯示這個版本', '● Confirmed 10/30: the site shows only this version')}</span></span></div>`;
  }).join('');
  $('#uCommits').innerHTML = (U.commits || []).map(c => `<div class="cmt"><code>${esc(c.hash)}</code><span class="mono small muted">${esc(c.time)}</span><span class="small">${L(c.what)}</span></div>`).join('');
  list('#uSummary', U.summary);
  $('#uSched').innerHTML = (U.schedule || []).map(s => `<li class="${s.key ? 'key' : ''}"><b>${esc(s.date)}</b><span>${L(s.what)}</span></li>`).join('');
  $('#uSchedSrc').innerHTML = L(U.scheduleSrc);
  $('#uDiffN').textContent = String((U.diff || []).length);
  $('#uDiff').innerHTML = `<thead><tr><th>${B('項目', 'Item')}</th><th>${B('10/19 頁面', '10/19 page')}</th><th>${B('10/25 Irene', '10/25 Irene')}</th><th>${B('區塊', 'Blocks')}</th></tr></thead><tbody>` +
    (U.diff || []).map(r => `<tr><td class="nw"><b>${cell(r.item)}</b></td><td class="old">${cell(r.old)}</td><td>${cell(r.now)}</td><td class="nw">${(r.blocks || []).map(blockBtn).join(' ')}</td></tr>`).join('') + '</tbody>';
  $('#uMap').innerHTML = `<thead><tr><th>${B('舊檔案', 'Old file')}</th><th>${B('原負責', 'Was')}</th><th>${B('現在', 'Now')}</th></tr></thead><tbody>` +
    (U.mapping || []).map(r => `<tr><td class="mono nw">${esc(r.old)}</td><td class="nw">${esc(r.oldOwner)}</td><td>${r.now.length ? r.now.map(id => `${blockBtn(id)} ${(D.blocks[id] && D.blocks[id].owner || []).map(ownChip).join('')}`).join('<br>') : ''}${r.note ? `<span class="small muted">${L(r.note)}</span>` : ''}</td></tr>`).join('') + '</tbody>';
  $('#uMapNote').innerHTML = L(U.mappingNote);
  list('#uDecisions', U.decisions);
  list('#uOpen', U.open);
  list('#uNotes', U.notes);
  const figs = (cfg.blocks || []).filter(id => D.blocks[id] && D.blocks[id].ref && D.blocks[id].ref.diagram);
  $('#uGallery').innerHTML = figs.map(id => { const b = D.blocks[id]; return `<button type="button" class="gfig" data-goto="${esc(id)}" data-o="${esc(ownerKey(b))}"><img src="${esc(imgSrc(b.ref.diagram))}" alt="${esc(cur(b.name))}" loading="lazy"><span>${L(b.short || b.name)}</span></button>`; }).join('');
}

// =====================================================================
// Improvements, experiments, extensions, team
// =====================================================================
function renderImprove() {
  const I = D.improve;
  if (!I) return;
  $('#rqText').innerHTML = L(I.question);
  $('#impCards').innerHTML = I.items.map((m, i) => `<div class="card"><span class="num">${B('MVP 之後', 'After the MVP')} ${i + 1}</span><h4>${L(m.title)}</h4>
    <dl><dt>${B('改什麼', 'Change')}</dt><dd>${L(m.what)}</dd><dt>${B('代價', 'Cost')}</dt><dd>${L(m.cost)}</dd><dt>${B('好處', 'Gain')}</dt><dd>${L(m.gain)}</dd></dl>
    <div class="row"><button class="btn" type="button" data-imp="${i}">${L(m.btn)}</button></div></div>`).join('');
  $$('#impCards [data-imp]').forEach(b => b.addEventListener('click', () => {
    const m = I.items[+b.dataset.imp];
    if (m.preset) { setSim(m.preset); jump('#timing'); }
    else if (m.block) selectBlock(m.block, true, true);
    else jump('#phBars');
  }));
  $('#expCards').innerHTML = I.experiments.map((e, i) => `<div class="card"><span class="num">${B('實驗', 'Experiment')} ${i + 1}</span><h4>${L(e.title)}</h4>
    <p class="small"><b>${B('要量：', 'Measure: ')}</b>${L(e.measure)}</p><p class="small"><b>${B('注意：', 'Note: ')}</b>${L(e.note)}</p>
    <div class="row">${e.buttons.map((bt, k) => `<button class="btn" type="button" data-e="${i}" data-k="${k}">${L(bt.label)}</button>`).join('')}</div></div>`).join('');
  $$('#expCards [data-e]').forEach(b => b.addEventListener('click', () => {
    const bt = I.experiments[+b.dataset.e].buttons[+b.dataset.k];
    if (bt.preset) setSim(bt.preset);
    if (bt.jump === '#w-stepper') { howOpen = true; selectBlock('ccu', false, true); jump('#w-stepper'); return; }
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
function fillCfg() {
  $('#courseLine').textContent = `${cfg.course ? cfg.course + ' · ' : ''}65 nm digital CIM · ${cfg.baseline ? 'baseline ' + cfg.baseline.date : ''}`;
  $$('.cfg-path').forEach(el => { el.textContent = repoPath() || './'; });
  $$('.cfg-repo').forEach(el => {
    el.innerHTML = cfg.repo
      ? `<a href="https://github.com/${esc(cfg.repo)}/tree/${esc(cfg.branch || 'main')}/${esc(repoPath())}" target="_blank" rel="noopener">github.com/${esc(cfg.repo)}</a>`
      : B('還沒設定：在 <code>content/config.js</code> 填 <code>repo</code>，「在 GitHub 編輯」連結才會出現。', 'Not set: fill in <code>repo</code> in <code>content/config.js</code> to show “Edit on GitHub” links.');
  });
}

// =====================================================================
// Alex 的白板：乘法 = 移位 + 加法；加法用 ripple-carry adder ｜ Alex's whiteboard: multiply = shift + add, ripple-carry adder
// 數字照白板：W 是 8 個權重（一欄一個，一列一個 bit），X 是 8 個輸入。白板把權重當無號數；晶片是 S8（bit 7 = −128）。
// =====================================================================
const BD = { W: [5, 170, 74, 55, 60, 170, 117, 162], X: [169, 110, 154, 89, 210, 42, 211, 0], i: 0, step: 7, signed: false };
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹', SUB = '₀₁₂₃₄₅₆₇₈₉';
const sup = n => String(n).split('').map(c => SUP[+c] || c).join('');
const sub = n => String(n).split('').map(c => SUB[+c] || c).join('');
const bdW = w => (BD.signed && w >= 128 ? w - 256 : w);
// 一對 X·W 的 8 步：每一步把 X 左移 q 加進累加（S8 的 q7 用減：反相＋cin 1）｜ 8 steps for one pair
function bdSteps(i) {
  const x = BD.X[i], w = BD.W[i], out = [];
  let acc = 0;
  for (let q = 0; q < 8; q++) {
    const bit = (w >> q) & 1, sh = x << q, minus = BD.signed && q === 7 && bit === 1;
    const a = acc & 0xFFFF, b = bit ? (minus ? (~sh) & 0xFFFF : sh) : 0, cin = minus ? 1 : 0;
    const c = [cin]; let sum = 0;
    for (let k = 0; k < 16; k++) { const ak = (a >> k) & 1, bk = (b >> k) & 1, ck = c[k]; sum |= (ak ^ bk ^ ck) << k; c.push((ak & bk) | (ak & ck) | (bk & ck)); }
    const after = bit ? (minus ? acc - sh : acc + sh) : acc;
    out.push({ q, bit, minus, sh, a, b, cin, sum, c, before: acc, after });
    acc = after;
  }
  return out;
}
const bdProd = i => BD.X[i] * bdW(BD.W[i]) || 0;   // || 0：避免 −0 ｜ avoid −0
// Independent word-parallel NAND reconstruction for the eight-element teaching board.
function bdChip() {
  let a=0;
  for(let q=7;q>=0;q--) {
    let sum=0;for(let i=0;i<8;i++)sum+=255-(BD.X[i]*((BD.W[i]>>q)&1));
    const sign=BD.signed && q===7?1:-1;
    a=(q===7?0:2*a)+sign*sum;
  }
  return a+(BD.signed?-8*255:8*255*255);
}
function buildBoardMatrix() {
  const host = $('#bdMat');
  if (!host) return;
  let h = `<thead><tr><th></th>${BD.W.map((_, k) => `<th class="ch" data-k="${k}">W${sub(k + 1)}</th>`).join('')}</tr>
    <tr class="vals"><th class="rl"></th>${BD.W.map((_, k) => `<td data-k="${k}"><input type="number" data-w="${k}" aria-label="W${k + 1}"></td>`).join('')}</tr></thead><tbody>`;
  for (let q = 7; q >= 0; q--) h += `<tr data-q="${q}"><th class="rl"><span>2${sup(q)}</span><small data-rv="${q}"></small></th>${BD.W.map((_, k) => `<td class="bit" data-k="${k}" data-q="${q}"></td>`).join('')}</tr>`;
  h += `</tbody><tfoot><tr><th class="rl">X</th>${BD.X.map((_, k) => `<td data-k="${k}"><input type="number" min="0" max="255" data-x="${k}" aria-label="X${k + 1}"></td>`).join('')}</tr></tfoot>`;
  host.innerHTML = h;
  host.addEventListener('click', e => {
    if (e.target.closest('input')) return;
    const c = e.target.closest('[data-k]');
    if (c) { BD.i = +c.dataset.k; BD.step = 7; renderBoard(); }
  });
  host.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.w !== undefined) { const v = BD.signed ? Math.max(-128, Math.min(127, Math.round(+t.value || 0))) : clampU8(t.value); BD.W[+t.dataset.w] = v & 0xFF; BD.i = +t.dataset.w; }
    if (t.dataset.x !== undefined) { BD.X[+t.dataset.x] = clampU8(t.value); BD.i = +t.dataset.x; }
    renderBoard();
  });
}
function bin16(st) {
  // 右對齊 16 格：X 的 8 bit，後面補 q 個移位的 0 ｜ right-aligned: X's 8 bits plus q shifted-in zeros
  if (!st.bit) return '<span class="z">—</span>';
  const xb = BD.X[BD.i].toString(2).padStart(8, '0');
  return `${'&nbsp;'.repeat(8 - st.q)}${xb}<span class="z">${'0'.repeat(st.q)}</span>`;
}
function renderFa(st) {
  const svg = $('#bdFa');
  if (!svg) return;
  svg.innerHTML = '';
  const defs = S('defs');
  [['faA', 'fa-mk'], ['faA1', 'fa-mk1']].forEach(([id, cls]) => {
    const m = S('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto' });
    m.appendChild(S('path', { d: 'M0 0 L10 5 L0 10 Z', class: cls }));
    defs.appendChild(m);
  });
  svg.appendChild(defs);
  const cx = k => 76 + (15 - k) * 40 + 20;
  const lab = (y, t) => svg.appendChild(S('text', { x: 4, y, class: 'fa-l' }, t));
  lab(20, 'acc');
  lab(40, st.minus ? `+~(X·2${sup(7)})` : `+X·2${sup(st.q)}`);
  lab(108, '=');
  for (let k = 15; k >= 0; k--) {
    const x = cx(k), ak = (st.a >> k) & 1, bk = (st.b >> k) & 1, sk = (st.sum >> k) & 1, cout = st.c[k + 1];
    svg.appendChild(S('text', { x, y: 20, 'text-anchor': 'middle', class: 'fa-t' + (ak ? ' one' : '') }, ak));
    svg.appendChild(S('text', { x, y: 40, 'text-anchor': 'middle', class: 'fa-t' + (bk ? ' one' : '') }, bk));
    svg.appendChild(S('rect', { x: x - 14, y: 52, width: 28, height: 34, rx: 5, class: 'fa-box' + (ak || bk || st.c[k] ? ' act' : '') }));
    svg.appendChild(S('text', { x, y: 73, 'text-anchor': 'middle', class: 'fa-in' }, 'FA'));
    svg.appendChild(S('text', { x, y: 108, 'text-anchor': 'middle', class: 'fa-t fa-s' + (sk ? ' one' : '') }, sk));
    svg.appendChild(S('text', { x, y: 126, 'text-anchor': 'middle', class: 'fa-k' }, k));
    // carry out of bit k → into bit k+1 (to the left) ｜ cout(k) feeds cin(k+1)
    const x2 = k === 15 ? 62 : cx(k + 1) + 14;
    svg.appendChild(S('line', { x1: x - 14, y1: 76, x2: x2 + 2, y2: 76, class: 'fa-c' + (cout ? ' on' : ''), 'marker-end': `url(#${cout ? 'faA1' : 'faA'})` }));
    if (k < 15) svg.appendChild(S('text', { x: x - 20, y: 66, 'text-anchor': 'middle', class: 'fa-cv' + (cout ? ' on' : '') }, cout));
  }
  const x0 = cx(0) + 14;
  svg.appendChild(S('line', { x1: 750, y1: 76, x2: x0 + 2, y2: 76, class: 'fa-c' + (st.cin ? ' on' : ''), 'marker-end': `url(#${st.cin ? 'faA1' : 'faA'})` }));
  svg.appendChild(S('text', { x: 742, y: 66, 'text-anchor': 'end', class: 'fa-cv' + (st.cin ? ' on' : '') }, `cin ${st.cin}`));
}
function renderBoard() {
  const host = $('#bdMat');
  if (!host) return;
  const i = BD.i, steps = bdSteps(i), st = steps[BD.step];
  $$('#bdSign button').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.v === 's') === BD.signed)));
  $$('[data-k]', host).forEach(c => c.classList.toggle('sel', +c.dataset.k === i));
  $$('td.bit', host).forEach(c => { const b = (BD.W[+c.dataset.k] >> +c.dataset.q) & 1; c.textContent = b; c.classList.toggle('one', !!b); c.classList.toggle('cq', +c.dataset.q === st.q && +c.dataset.k === i); });
  $$('tr[data-q]', host).forEach(r => r.classList.toggle('cq', +r.dataset.q === st.q));
  $$('[data-rv]', host).forEach(e => { const q = +e.dataset.rv; e.textContent = BD.signed && q === 7 ? '−128' : String(1 << q); });
  $$('input[data-w]', host).forEach(inp => { if (document.activeElement !== inp) inp.value = bdW(BD.W[+inp.dataset.w]); inp.min = BD.signed ? -128 : 0; inp.max = BD.signed ? 127 : 255; });
  $$('input[data-x]', host).forEach(inp => { if (document.activeElement !== inp) inp.value = BD.X[+inp.dataset.x]; });
  const x = BD.X[i], w = bdW(BD.W[i]), prod = bdProd(i);
  $('#bdPairT').innerHTML = `X${sub(i + 1)} × W${sub(i + 1)} = ${x} × ${neg(w)}`;
  $('#bdSteps').innerHTML = `<tbody>${steps.map(r => {
    const cls = r.q === BD.step ? 'cur' : r.q > BD.step ? 'todo' : '';
    const op = !r.bit ? '' : r.minus ? '−' : '+';
    return `<tr class="${cls}" data-st="${r.q}"><th>2${sup(r.q)}</th><td class="wb${r.bit ? ' one' : ''}">${r.bit}</td><td class="op${r.minus ? ' neg' : ''}">${op}</td><td class="bn">${bin16(r)}</td><td class="num">${r.q <= BD.step ? neg(r.after) : ''}</td></tr>`;
  }).join('')}</tbody><tfoot><tr><th></th><td></td><td>=</td><td class="bn"></td><td class="num"><b>${BD.step === 7 ? neg(prod) : '…'}</b></td></tr></tfoot>`;
  const opTxt = st.minus ? B(`減 X·2${sup(7)} = 加反相再 +1（cin = 1）`, `subtract X·2${sup(7)} = add the inverse, cin = 1`) : '';
  $('#bdFaT').innerHTML = !st.bit
    ? B(`第 ${st.q + 1}/8 步 · W 的 bit ${st.q} 是 0，不加：${neg(st.before)} + 0`, `Step ${st.q + 1}/8 · bit ${st.q} of W is 0, add nothing: ${neg(st.before)} + 0`)
    : B(`第 ${st.q + 1}/8 步 · ${neg(st.before)} ${st.minus ? '−' : '+'} ${x}·2${sup(st.q)} (${fmt(st.sh)}) = ${neg(st.after)}`, `Step ${st.q + 1}/8 · ${neg(st.before)} ${st.minus ? '−' : '+'} ${x}·2${sup(st.q)} (${fmt(st.sh)}) = ${neg(st.after)}`) + (opTxt ? ` · ${opTxt}` : '');
  renderFa(st);
  const prods = BD.X.map((_, k) => bdProd(k)), y = prods.reduce((a, v) => a + v, 0), chip = bdChip();
  $('#bdSum').innerHTML = `<div class="row" style="gap:6px"><span class="mono">y${sub(1)} = Σ Xᵢ·Wᵢ =</span>${prods.map((v, k) => `${k ? '<span class="muted">+</span>' : ''}<button type="button" class="pchip${k === i ? ' on' : ''}" data-pi="${k}">${neg(v)}</button>`).join('')}<span class="mono">= <b>${neg(y)}</b></span></div>
    <div class="row" style="gap:10px"><span class="small"><span class="${chip === y ? 'okmark' : 'badmark'}">${chip === y ? '✓' : '✗'}</span> ${B('晶片每個 q 平行處理8個 activation bit：加 NAND bytes、shift/sub，最後做 NAND 修正。', 'The chip handles all8 activation bits per q: sum NAND bytes, shift/sub, then apply the matching NAND correction.')}</span>
    <button class="btn" type="button" id="bdCcu">${B('到 CCU 逐步看晶片怎麼算', 'Step through the chip’s way in the CCU')}</button></div>
    ${BD.signed ? '' : `<p class="small muted">${B('白板把權重當 0–255；晶片的權重是 S8（切上面的「S8」看 bit 7 = −128 怎麼用減法做）。', 'The board treats weights as 0–255; the chip uses S8 (switch to “S8” above to see bit 7 = −128 done by subtraction).')}</p>`}`;
  $$('#bdSum .pchip').forEach(b => b.addEventListener('click', () => { BD.i = +b.dataset.pi; BD.step = 7; renderBoard(); }));
  $('#bdCcu').addEventListener('click', () => { howOpen = true; selectBlock('ccu', false, true); jump('#w-stepper'); });
}
function initBoard() {
  if (!$('#bdMat')) return;
  buildBoardMatrix();
  $('#bdSteps').addEventListener('click', e => { const r = e.target.closest('[data-st]'); if (r) { BD.step = +r.dataset.st; renderBoard(); } });
  $$('#bdSign button').forEach(b => b.addEventListener('click', () => { BD.signed = b.dataset.v === 's'; renderBoard(); }));
  $('#bdFirst').addEventListener('click', () => { BD.step = 0; renderBoard(); });
  $('#bdPrev').addEventListener('click', () => { BD.step = Math.max(0, BD.step - 1); renderBoard(); });
  $('#bdNext').addEventListener('click', () => { BD.step = Math.min(7, BD.step + 1); renderBoard(); });
  renderBoard();
}

// ---------------- block diagram (11/02): team slide, block notes, step-by-step animation ----------------
// The slide stays a plain <img>. An SVG overlay with the same viewBox fades the parts that are not in use,
// lights the wires of the current step and moves a dot along them. Data: content/diagram.js.
const DGM = D.diagram || null;
const DGS = { step: -1, sel: null, play: false, paused: false, rep: 0, t0: 0, tp: 0, raf: 0, tl: null, gi: -2, seq: [], pd: 0, todo: null, vis: true, timer: 0 };
const DG_SPEED = 3800, DG_MIN = 450, DG_GAP = 140, DG_REST = 700;   // figure units per second; milliseconds
const DG_FAST = 2.5;                                                  // planes q6…q0 run faster than q7
const dgStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const dgRegion = id => DGM.regions.find(r => r.id === id);
const plLen = pl => pl.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pl[i - 1][0], p[1] - pl[i - 1][1]) : 0), 0);
function plAt(pl, f) {
  let left = Math.max(0, Math.min(1, f)) * plLen(pl);
  for (let i = 1; i < pl.length; i++) {
    const [x0, y0] = pl[i - 1], [x1, y1] = pl[i], d = Math.hypot(x1 - x0, y1 - y0);
    if (left <= d || i === pl.length - 1) { const t = d ? Math.min(1, left / d) : 1; return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]; }
    left -= d;
  }
  return pl[pl.length - 1];
}
function dgExample() {
  const E = DGM.example, w = E.W[E.j], r = M.mac(E.A[E.g], w);
  const word = q => w.reduce((a, v, k) => a | (((M.toPat(v, 8) >> q) & 1) << k), 0);
  return { r, rows: r.steps.map(s => ({ q: s.q, row: 8 * E.j + s.q, hex: hex(word(s.q), 4), S: s.S, prev: s.prev, acc: s.acc })) };
}
const dgOwners = r => [...new Set(r.blocks.flatMap(id => (D.blocks[id] && D.blocks[id].owner) || []))];
const dgKey = r => { const o = dgOwners(r); return o.length === 1 ? o[0] : o.length ? 'mix' : 'tbd'; };
function dgCard(r, inCap) {
  const btns = r.blocks.filter(id => D.blocks[id]).map(blockBtn).join(' ');
  const where = inCap ? '' : `<button type="button" class="linkish" data-dgsel="${esc(r.id)}">${B('在圖上看', 'Show on the figure')}</button>`;
  return `<div class="dg-h"><h4>${L(r.name)}</h4>${where}</div><p>${L(r.text)}</p>`
    + (btns ? `<div class="row">${dgOwners(r).map(ownChip).join(' ')}<span class="small muted">${B('區塊頁：', 'Block page:')}</span>${btns}</div>` : '');
}
// links of a region: wires into it first, then wires out of it
function dgLinks(id) {
  const ws = Object.entries(DGM.wires);
  const own = ws.filter(([, w]) => w.from === id && w.to === id).map(([k]) => k);
  const inn = ws.filter(([, w]) => w.to === id && w.from !== id).map(([k]) => k);
  const out = ws.filter(([, w]) => w.from === id && w.to !== id).map(([k]) => k);
  return [inn, own, out].filter(g => g.length);
}
function dgBuild() {
  const fig = $('#dgFig');
  if (!DGM || !fig) return;
  const img = $('#dgImg');
  img.src = imgSrc(DGM.src);
  const ov = $('#dgOv');
  const x0 = DGM.x0 || 0, y0 = DGM.y0 || 0;  // the figure shows units x0…x0+w, y0…y0+h
  ov.setAttribute('viewBox', `${x0} ${y0} ${DGM.w} ${DGM.h}`);
  ov.textContent = '';
  const mask = S('mask', { id: 'dgMask', maskUnits: 'userSpaceOnUse', x: x0, y: y0, width: DGM.w, height: DGM.h });
  mask.appendChild(S('rect', { x: x0, y: y0, width: DGM.w, height: DGM.h, fill: '#fff' }));
  DGS.holes = S('g', { fill: '#000' });
  mask.appendChild(DGS.holes);
  const defs = S('defs');
  defs.appendChild(mask);
  ov.appendChild(defs);
  ov.appendChild(S('rect', { class: 'dg-dim', x: x0, y: y0, width: DGM.w, height: DGM.h, mask: 'url(#dgMask)' }));
  DGS.hl = S('g', { class: 'dg-hl' });
  DGS.wl = S('g', { class: 'dg-wires' });
  DGS.tok = S('g', { class: 'dg-tok' });
  const hot = S('g', { class: 'dg-hot' });
  [DGS.hl, DGS.wl, DGS.tok, hot].forEach(g => ov.appendChild(g));
  DGS.w = {};
  Object.entries(DGM.wires).forEach(([id, w]) => {
    const g = S('g', { class: `dg-w c-${w.c}` });
    w.p.forEach(pl => {
      const d = 'M' + pl.map(p => p.join(' ')).join('L');
      g.appendChild(S('path', { class: 'glow', d }));
      g.appendChild(S('path', { class: 'core', d }));
    });
    DGS.wl.appendChild(g);
    DGS.w[id] = { g, max: Math.max(...w.p.map(plLen)) };
  });
  DGS.box = {};
  DGM.regions.forEach(r => {
    const [x, y, w, h] = r.outline || r.box, pad = 14;
    const e = r.poly && !r.outline ? S('polygon', { points: r.poly.map(p => p.join(',')).join(' ') })
      : S('rect', { x: x - pad, y: y - pad, width: w + 2 * pad, height: h + 2 * pad, rx: 20 });
    DGS.hl.appendChild(e);
    DGS.box[r.id] = e;
    const [hx, hy, hw, hh] = r.box;
    const t = S('rect', { x: hx, y: hy, width: hw, height: hh, rx: 16, tabindex: 0, role: 'button', 'data-r': r.id });
    t.appendChild(S('title'));
    hot.appendChild(t);
  });
  $('#dgSteps').innerHTML = DGM.steps.map((s, i) => `<button type="button" data-s="${i}" aria-pressed="false">${L(s.short)}</button>`).join('');
  dgLabels();
  ov.addEventListener('click', e => { const h = e.target.closest('[data-r]'); if (h) dgSelect(h.dataset.r); });
  ov.addEventListener('keydown', e => {
    const h = e.target.closest('[data-r]');
    if (h && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); dgSelect(h.dataset.r); }
  });
  $('#dg').addEventListener('keydown', e => { if (e.key === 'Escape') dgIdle(); });
  $('#dgPlay').addEventListener('click', dgPlayBtn);
  $('#dgClear').addEventListener('click', dgIdle);
  $('#dgSteps').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b) dgGo(+b.dataset.s, false); });
  if ('IntersectionObserver' in window) new IntersectionObserver(es => es.forEach(en => {
    const was = DGS.vis;
    DGS.vis = en.isIntersecting;
    if (was && !DGS.vis && DGS.tl && !DGS.paused) { DGS.tp = performance.now() - DGS.t0; dgStop(); }
    if (!was && DGS.vis && DGS.tl && !DGS.paused) { DGS.t0 = performance.now() - DGS.tp; dgKick(); }
  })).observe(fig);
  dgIdle();
}
function dgLabels() {
  if (!DGM) return;
  $$('#dgOv [data-r]').forEach(t => { const r = dgRegion(t.dataset.r); const n = cur(r.name); t.setAttribute('aria-label', n); t.firstChild.textContent = n; });
  $('#dgOv') && $('#dgOv').setAttribute('aria-label', tl('方塊圖：點一個方塊看說明', 'Block diagram: click a block for its note'));
  dgPlayLabel();
}
function dgPlayLabel() {
  const b = $('#dgPlay');
  if (!b) return;
  b.innerHTML = DGS.play && !DGS.paused ? B('❚❚ 暫停', '❚❚ Pause') : DGS.play && DGS.paused ? B('▶ 繼續', '▶ Resume') : B('▶ 播放完整流程', '▶ Play the whole flow');
  b.setAttribute('aria-pressed', String(DGS.play && !DGS.paused));
}
// which regions are bright, which wires take part, which region is outlined
function dgApply() {
  let on = [], seq = [], sel = null;
  if (DGS.step >= 0) { const st = DGM.steps[DGS.step]; on = st.on; seq = st.seq; }
  else if (DGS.sel) {
    const r = dgRegion(DGS.sel);
    sel = r.id;
    seq = r.seq || dgLinks(r.id);
    on = [r.id, ...new Set(seq.flat().flatMap(id => [DGM.wires[id].from, DGM.wires[id].to]))];
  }
  DGS.seq = seq;
  const wires = new Set(seq.flat());
  $('#dg').classList.toggle('on', on.length > 0);
  DGS.holes.textContent = '';
  const hole = ([x, y, w, h], pad) => DGS.holes.appendChild(S('rect', { x: x - pad, y: y - pad, width: w + 2 * pad, height: h + 2 * pad, rx: 24 }));
  on.forEach(id => { const r = dgRegion(id); hole(r.box, r.outline ? 10 : 18); (r.extra || []).forEach(b => hole(b, 10)); });
  wires.forEach(id => {
    const w = DGM.wires[id];
    (w.lab || []).forEach(b => hole(b, 8));
    w.p.forEach(pl => pl.slice(1).forEach((p, i) => {
      const a = pl[i];
      hole([Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.abs(p[0] - a[0]), Math.abs(p[1] - a[1])], 44);
    }));
  });
  Object.entries(DGS.box).forEach(([id, e]) => e.setAttribute('class', id === sel ? 'sel' : on.includes(id) ? 'on' : ''));
  Object.entries(DGS.w).forEach(([id, w]) => { w.g.classList.toggle('on', wires.has(id)); w.g.classList.remove('cur', 'pend'); });
  $$('#dgSteps button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.s === DGS.step)));
  $$('#dgOv [data-r]').forEach(t => t.classList.toggle('sel', t.dataset.r === sel));
  dgCaption();
}
function dgCaption() {
  const cap = $('#dgCap');
  if (DGS.step >= 0) {
    const st = DGM.steps[DGS.step];
    cap.innerHTML = `<div class="dg-h"><span class="dg-n">${B(`步驟 ${DGS.step}／${DGM.steps.length - 1}`, `Step ${DGS.step} / ${DGM.steps.length - 1}`)}</span><h4>${L(st.title)}</h4></div><p>${L(st.text)}</p>`
      + (st.planes ? '<div class="scroll" id="dgPlanes"></div>' : '') + `<p class="dg-num">${L(st.num)}</p>`;
    if (st.planes) dgPlanes();
  } else if (DGS.sel) cap.innerHTML = dgCard(dgRegion(DGS.sel), true);
  else {
    const sw = (c, zh, en) => `<span><i style="background:${c}"></i>${B(zh, en)}</span>`;
    cap.innerHTML = `<p>${B(`按「▶ 播放完整流程」照執行順序看 0 → ${DGM.steps.length - 1} 每一步（開機做 key → 載入 weight → 載入 activation、START → 計算 → 後處理 → 讀出），或點圖上任一個方塊，看它做什麼、接到哪裡。例子都用同一組數字：A0、A1 各 16 個 activation，W[0]～W[3] 各 16 個 weight。`,
      `Press “▶ Play the whole flow” to follow steps 0 → ${DGM.steps.length - 1} in execution order (key at power-up → weights → activations and START → compute → post-processing → read out), or click any block on the figure to see what it does and what it connects to. All examples use one set of numbers: 16 activations each in A0 and A1, 16 weights each in W[0]…W[3].`)}</p>`
      + `<div class="dg-legend">${sw('#D8262C', '紅：activation', 'red: activations')}${sw('#2857A8', '藍：weight（含密文）', 'blue: weights (and ciphertext)')}${sw('#087B46', '綠：結果', 'green: results')}${sw('#7A3FB0', '紫：PUF、key', 'purple: PUF and key')}${sw('var(--ink)', '黑：命令和介面', 'black: commands and interface')}<span><i class="d"></i>${B('虛線：控制', 'dashed: control')}</span></div>`;
  }
}
// plane-by-plane table for step 3; DGS.pd = planes finished
function dgPlanes() {
  const box = $('#dgPlanes');
  if (!box) return;
  const ex = dgExample(), E = DGM.example, pd = DGS.pd;
  const n = v => (v < 0 ? '−' + -v : String(v));
  const rows = ex.rows.map((r, i) => {
    const done = i < pd, cur = i === pd && pd < 8;
    return `<tr class="${cur ? 'cur' : done ? '' : 'todo'}"><td>q${r.q}</td><td>row ${r.row} = 0x${r.hex}</td><td>${done ? n(r.S) : '·'}</td><td>${done ? `${i ? `2·${n(r.prev)} − ${n(r.S)} = ` : ''}${n(r.acc)}` : '·'}</td></tr>`;
  }).join('');
  const y = ex.r.y, ok = y === ex.r.ref;
  box.innerHTML = `<table class="tbl trace dg-qt"><thead><tr><th>${B('plane', 'plane')}</th><th>${B('weight row（channel 0）', 'weight row (channel 0)')}</th><th>S</th><th>ACC</th></tr></thead><tbody>${rows}</tbody></table>`
    + (pd >= 8 ? `<p class="dg-y">Y[${E.g}][${E.j}] = ACC − 4080 = ${n(ex.r.A)} − 4080 = <b>${n(y)}</b> ${ok ? `<span class="okmark">✓</span> ${B('和直接算 Σ A0[k]·W[0][k] 一樣', 'matches Σ A0[k]·W[0][k] computed directly')}` : ''}</p>` : '');
}
// ---- timing ----
function dgTimeline(seq, fast) {
  let t = 0;
  const groups = seq.map(ids => {
    const d = Math.max(DG_MIN / fast, 1000 * Math.max(...ids.map(id => DGS.w[id].max)) / (DG_SPEED * fast));
    const g = { ids, s: t, d };
    t += d + DG_GAP / fast;
    return g;
  });
  return { groups, total: t, rest: DG_REST / fast };
}
function dgStart(delay) {
  const st = DGM.steps[DGS.step];
  const fast = st && st.planes && DGS.rep % 8 > 0 ? DG_FAST : 1;
  DGS.tl = dgTimeline(DGS.seq, fast);
  DGS.gi = -2;
  DGS.t0 = performance.now() + (delay || 0);
  DGS.tp = 0;
  dgKick();
}
function dgKick() {
  if (!DGS.tl || DGS.raf || DGS.paused || !DGS.vis) return;
  if (dgStill()) { dgStatic(); return; }
  DGS.raf = requestAnimationFrame(dgTick);
}
function dgStop() { if (DGS.raf) cancelAnimationFrame(DGS.raf); DGS.raf = 0; clearTimeout(DGS.timer); DGS.timer = 0; }
function dgMark(t) {
  const gs = DGS.tl.groups;
  const curIds = new Set(gs.filter(g => t >= g.s && t < g.s + g.d).flatMap(g => g.ids));
  const doneIds = new Set(gs.filter(g => t >= g.s + g.d).flatMap(g => g.ids));
  Object.entries(DGS.w).forEach(([id, w]) => {
    w.g.classList.toggle('cur', curIds.has(id));
    w.g.classList.toggle('pend', w.g.classList.contains('on') && !curIds.has(id) && !doneIds.has(id));
  });
  const hit = new Set([...curIds].map(id => DGM.wires[id].to));
  Object.entries(DGS.box).forEach(([id, e]) => e.classList.toggle('hit', hit.has(id) && id !== DGS.sel));
}
function dgTok(n, [x, y], c) {
  let e = DGS.tok.children[n];
  if (!e) { e = S('circle', { r: 40 }); DGS.tok.appendChild(e); }
  e.setAttribute('cx', x.toFixed(1));
  e.setAttribute('cy', y.toFixed(1));
  e.setAttribute('class', `c-${c}`);
  e.style.display = '';
}
function dgTokHide(n) { for (let i = n; i < DGS.tok.children.length; i++) DGS.tok.children[i].style.display = 'none'; }
function dgTick(now) {
  DGS.raf = 0;
  if (!DGS.tl || DGS.paused || !DGS.vis) return;
  const t = now - DGS.t0, tl = DGS.tl;
  if (t < 0) { dgTokHide(0); DGS.raf = requestAnimationFrame(dgTick); return; }
  if (DGS.todo) { const f = DGS.todo; DGS.todo = null; f(); if (DGS.raf || !DGS.tl) return; }
  const gi = tl.groups.findIndex(g => t >= g.s && t < g.s + g.d);
  const mk = `${gi}|${tl.groups.filter(g => t >= g.s + g.d).length}`;
  if (mk !== DGS.gi) { DGS.gi = mk; dgMark(t); }
  let n = 0;
  if (gi >= 0) {
    const g = tl.groups[gi], f = (t - g.s) / g.d;
    g.ids.forEach(id => { const w = DGM.wires[id]; w.p.forEach(pl => { dgTok(n++, plAt(pl, f), w.c); if (w.bi) dgTok(n++, plAt(pl, 1 - f), w.c); }); });
  }
  dgTokHide(n);
  if (t >= tl.total + tl.rest) { dgRep(); if (DGS.raf || !DGS.tl) return; }
  DGS.raf = requestAnimationFrame(dgTick);
}
// one pass of the current sequence is over
function dgRep() {
  const st = DGM.steps[DGS.step];
  DGS.rep++;
  if (st && st.planes) { DGS.pd = Math.min(8, DGS.rep); dgPlanes(); }
  const last = st ? DGS.rep >= st.reps : false;
  if (DGS.play && last) {
    if (DGS.step < DGM.steps.length - 1) { const nx = DGS.step + 1; dgStart(st.planes ? 2200 : 400); DGS.todo = () => dgGo(nx, true); return; }
    DGS.play = false; dgPlayLabel();
  }
  if (st && st.planes && DGS.rep >= 8) { DGS.rep = 0; dgStart(2600); DGS.todo = () => { DGS.pd = 0; dgPlanes(); }; return; }
  dgStart(0);
}
// reduced motion: no moving dots; the step's wires stay lit and play just turns the page every few seconds
function dgStatic() {
  dgTokHide(0);
  Object.values(DGS.w).forEach(w => w.g.classList.remove('cur', 'pend'));
  Object.values(DGS.box).forEach(e => e.classList.remove('hit'));
  const st = DGM.steps[DGS.step];
  if (st && st.planes) { DGS.pd = 8; dgPlanes(); }
  clearTimeout(DGS.timer);
  if (DGS.play && !DGS.paused) DGS.timer = setTimeout(() => {
    if (DGS.step < DGM.steps.length - 1) dgGo(DGS.step + 1, true);
    else { DGS.play = false; dgPlayLabel(); }
  }, 9000);
}
function dgGo(n, keepPlay) {
  dgStop();
  if (!keepPlay) { DGS.play = false; DGS.paused = false; }
  DGS.step = n; DGS.sel = null; DGS.rep = 0; DGS.pd = 0; DGS.todo = null;
  dgApply();
  dgPlayLabel();
  dgStart(250);
}
function dgSelect(id) {
  dgStop();
  DGS.play = false; DGS.paused = false; DGS.step = -1; DGS.sel = id; DGS.rep = 0; DGS.todo = null;
  dgApply();
  dgPlayLabel();
  dgStart(150);
}
function dgIdle() {
  dgStop();
  DGS.play = false; DGS.paused = false; DGS.step = -1; DGS.sel = null; DGS.tl = null; DGS.todo = null;
  dgTokHide(0);
  dgApply();
  dgPlayLabel();
}
function dgPlayBtn() {
  if (DGS.play && !DGS.paused) {          // pause
    DGS.paused = true; DGS.tp = performance.now() - DGS.t0; dgStop();
  } else if (DGS.play && DGS.paused) {    // resume
    DGS.paused = false; DGS.t0 = performance.now() - DGS.tp; dgKick();
  } else {                                // play from the start
    DGS.play = true; DGS.paused = false; dgGo(0, true); return;
  }
  dgPlayLabel();
}

// ---------------- boot ----------------
function loadMissingBlocks() {
  const missing = ALL_IDS.filter(id => !D.blocks[id]);
  return Promise.all(missing.map(id => new Promise(res => {
    const s = document.createElement('script');
    s.src = fileOf(id);
    s.onload = res;
    s.onerror = () => { D.errors.push({ file: fileOf(id), msg: 'file not found' }); res(); };
    document.body.appendChild(s);
  })));
}
loadMissingBlocks().then(() => {
  $$('img[data-img]').forEach(im => { im.src = imgSrc(im.dataset.img); const a = im.closest('a'); if (a) a.href = im.src; });
  setSec(store.get('cim-sec', (cfg.security || {}).status === 'go' ? 'with' : 'without'), false);
  showErrors();
  initNav();
  renderUpdate();
  buildArch();
  dgBuild();
  renderWho();
  renderBitmaps();
  renderSerialFrame();
  renderPuf();
  initBoard();
  renderStepper();
  renderEditors();
  selectBlock(selBlk, false);
  renderSigChips();
  renderSigTable();
  initSimDefaults();
  renderImprove();
  renderExt();
  fillCfg();
  setLang(store.get('cim-lang', 'zh'), false);
  runSim();
  buildFsm();
  const h = decodeURIComponent((location.hash || '').slice(1));
  if (h && D.blocks[h]) selectBlock(h, true);
  else if (h && document.getElementById(h)) jump(document.getElementById(h));
});
})();
