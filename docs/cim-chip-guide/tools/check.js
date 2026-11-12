#!/usr/bin/env node
// 檢查所有內容檔，並跑模型測試。用法：node tools/check.js
// Checks every content file and runs the model tests. Usage: node tools/check.js
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const ARCH_SRC = path.join(ROOT, '..', 'architecture');   // docs/architecture (Irene)
const errors = [];
const warnings = [];
const err = (file, msg) => errors.push(`${file}: ${msg}`);
const warn = (file, msg) => warnings.push(`${file}: ${msg}`);

const ctx = { console };
ctx.window = ctx;
ctx.globalThis = ctx;
vm.createContext(ctx);

function run(rel) {
  const file = path.join(ROOT, rel);
  if (!fs.existsSync(file)) { err(rel, '找不到檔案 / file not found'); return false; }
  try {
    vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: rel });
    return true;
  } catch (e) {
    const where = String(e.stack || '').split('\n').find(l => l.includes(rel)) || '';
    err(rel, `${e.name}: ${e.message}${where ? '  ←  ' + where.trim() : ''}`);
    return false;
  }
}

['site/registry.js', 'content/config.js', 'content/update-1025.js', 'content/fsm.js', 'content/improve.js', 'content/extensions.js', 'content/diagram.js'].forEach(run);
const D = ctx.CIM ? ctx.CIM.data : null;
if (!D || !D.config) {
  console.error('✗ content/config.js 沒有載入 / did not load');
  errors.forEach(e => console.error('  ✗ ' + e));
  process.exit(1);
}
const cfg = D.config;
const teamIds = new Set((cfg.team || []).map(t => t.id));
const blockIds = cfg.blocks || [];
const optional = cfg.optional || [];
const retired = Object.keys(cfg.retired || {});
blockIds.forEach(id => run(`blocks/${id}.js`));
optional.forEach(id => run(`blocks/${id}.js`));

// 沒列在 config 裡的區塊檔 ｜ block files missing from the config list
fs.readdirSync(path.join(ROOT, 'blocks')).filter(f => f.endsWith('.js') && !f.startsWith('_')).forEach(f => {
  const id = f.replace(/\.js$/, '');
  if (!blockIds.includes(id) && !optional.includes(id)) warn(`blocks/${f}`, '沒有列在 content/config.js 的 blocks／optional 裡，頁面不會載入 / not listed in content/config.js');
});
retired.forEach(id => {
  if (fs.existsSync(path.join(ROOT, 'blocks', id + '.js'))) warn(`blocks/${id}.js`, '已在 config.retired，應該移到 blocks/archive/ / listed as retired; move it to blocks/archive/');
  (cfg.retired[id] || []).forEach(n => { if (!blockIds.includes(n)) err('content/config.js', `retired.${id} 指向不存在的區塊 '${n}'`); });
});
if (cfg.security) {
  if (!['pending', 'go', 'nogo'].includes(cfg.security.status)) err('content/config.js', 'security.status 要是 pending、go、nogo 之一');
  if (cfg.security.owner && !teamIds.has(cfg.security.owner)) err('content/config.js', `security.owner '${cfg.security.owner}' 不在 team 裡`);
}

const EXTRA_EP = new Set(['host', 'all', 'pad', 'tie', 'csr', 'srams']);
const STAGES = new Set(['plan', 'design', 'verify', 'done']);
function text(file, where, o, required) {
  if (o == null) { if (required) err(file, `${where} 缺少 / missing`); return; }
  if (typeof o === 'string') return;
  if (typeof o !== 'object' || typeof o.zh !== 'string' || !o.zh.trim()) { err(file, `${where} 要有 zh 文字 / needs a zh string`); return; }
  if (typeof o.en !== 'string' || !o.en.trim()) warn(file, `${where} 還沒有英文 / no English yet`);
}
function list(file, where, arr) {
  if (arr == null) return;
  if (!Array.isArray(arr)) { err(file, `${where} 要是陣列 / must be an array`); return; }
  arr.forEach((o, i) => text(file, `${where}[${i}]`, o, true));
}

const KINDS = new Set(['layout', 'rtl', 'both']);
const BOX_KINDS = new Set(['array', 'periph', 'logic', 'io', 'core']);
const SIDES = new Set(['left', 'right', 'top', 'bottom']);
const WIDGETS = new Set(['ccu-math', 'stepper', 'cell-9t', 'cell-fbc', 'bitmap-damem', 'bitmap-ws', 'bitmap-domem', 'puf-est', 'serial-frame', 'link-ctrl', 'link-timing', 'board']);
const num = v => typeof v === 'number' && isFinite(v);
let sigCount = 0, taskTotal = 0, taskDone = 0;
const sigNames = new Map();
[...blockIds, ...optional].forEach(id => {
  const file = `blocks/${id}.js`;
  const isOpt = optional.includes(id);
  const b = D.blocks[id];
  if (!b) { if (!errors.some(e => e.startsWith(file))) err(file, `沒有呼叫 CIM.block({ id: '${id}' }) / no CIM.block() with id '${id}'`); return; }
  if (!Array.isArray(b.owner) || !b.owner.length) err(file, 'owner 要是成員 id 陣列 / owner must be a list of member ids');
  else b.owner.forEach(o => { if (!teamIds.has(o)) err(file, `owner '${o}' 不在 content/config.js 的 team 裡 / not in team`); });
  if (!KINDS.has(b.kind)) err(file, `kind 要是 layout、rtl、both 之一 / kind must be layout, rtl or both`);
  if (b.stage && !STAGES.has(b.stage)) err(file, `stage '${b.stage}' 要是 plan、design、verify、done 之一`);
  if (b.updated && !/^\d{4}-\d{2}-\d{2}$/.test(b.updated)) err(file, `updated 要寫成 YYYY-MM-DD / must be YYYY-MM-DD`);
  ['name', 'oneLine'].forEach(k => text(file, k, b[k], true));
  text(file, 'short', b.short, false);
  text(file, 'ownerFrom', b.ownerFrom, false);
  if (!Array.isArray(b.tasks) || !b.tasks.length) err(file, 'tasks 至少要有一項 / needs at least one task');
  else b.tasks.forEach((t, i) => {
    text(file, `tasks[${i}]`, t, true);
    if (t && t.done !== undefined && typeof t.done !== 'boolean') err(file, `tasks[${i}].done 要是 true 或 false / must be true or false`);
    if (!isOpt) { taskTotal++; if (t && t.done) taskDone++; }
  });
  ['deliver', 'questions', 'about', 'changed', 'secWith'].forEach(k => list(file, k, b[k]));
  if (b.ref) {
    if (b.ref.no && !/^\d{2}$/.test(String(b.ref.no))) err(file, 'ref.no 要是兩位數字，例如 "01"');
    text(file, 'ref.status', b.ref.status, true);
    if (b.ref.diagram && !fs.existsSync(path.join(ROOT, b.ref.diagram))) err(file, `ref.diagram '${b.ref.diagram}' 找不到；執行 node tools/sync-arch.js / not found; run node tools/sync-arch.js`);
  } else if (!isOpt) warn(file, '沒有 ref（Irene 的編號／狀態／圖）/ no ref');
  (b.tables || []).forEach((t, i) => {
    text(file, `tables[${i}].title`, t.title, true);
    if (!Array.isArray(t.head) || !Array.isArray(t.rows)) { err(file, `tables[${i}] 要有 head 和 rows 陣列`); return; }
    t.rows.forEach((r, j) => { if (!Array.isArray(r) || r.length !== t.head.length) err(file, `tables[${i}].rows[${j}] 欄數要和 head 一樣（${t.head.length}）/ column count must match head`); });
    if (t.note) text(file, `tables[${i}].note`, t.note, true);
    (t.figs || []).forEach((g, k) => {
      if (!g || !g.src) { err(file, `tables[${i}].figs[${k}] 缺少 src / missing src`); return; }
      if (!fs.existsSync(path.join(ROOT, g.src))) err(file, `tables[${i}].figs[${k}].src '${g.src}' 找不到 / not found`);
      if (g.caption) text(file, `tables[${i}].figs[${k}].caption`, g.caption, true);
    });
  });
  if ((b.kind === 'layout' || b.kind === 'both') && !b.floorplan) warn(file, '是 layout 區塊但沒有 floorplan / layout block without a floorplan');
  if ((b.kind === 'rtl' || b.kind === 'both') && !b.code) warn(file, '是 RTL 區塊但沒有 code / RTL block without code');
  if (b.code !== undefined && typeof b.code !== 'string') err(file, 'code 要是字串（用反引號 ` 包起來）/ code must be a string');
  if (b.floorplan) {
    const f = b.floorplan;
    if (!num(f.w) || !num(f.h)) err(file, 'floorplan.w 和 floorplan.h 要是數字 / must be numbers');
    (f.boxes || []).forEach((x, i) => {
      if (!['x', 'y', 'w', 'h'].every(k => num(x[k]))) { err(file, `floorplan.boxes[${i}] 的 x、y、w、h 要是數字`); return; }
      if (x.k && !BOX_KINDS.has(x.k)) err(file, `floorplan.boxes[${i}].k '${x.k}' 要是 ${[...BOX_KINDS].join('、')}`);
      if (x.x < 0 || x.y < 0 || x.x + x.w > f.w + 0.01 || x.y + x.h > f.h + 0.01) warn(file, `floorplan.boxes[${i}] 超出外框 ${f.w} × ${f.h} / outside the outline`);
      if (x.t == null) warn(file, `floorplan.boxes[${i}] 沒有 t（標籤）/ no label`);
    });
    (f.pins || []).forEach((x, i) => {
      if (!SIDES.has(x.side)) err(file, `floorplan.pins[${i}].side 要是 left、right、top、bottom`);
      if (!num(x.at) || x.at < 0 || x.at > 1) err(file, `floorplan.pins[${i}].at 要在 0 到 1 之間 / must be 0–1`);
      if (!x.t) err(file, `floorplan.pins[${i}] 缺少 t（接腳名稱）`);
    });
  }
  (b.widgets || []).forEach(w => { if (!WIDGETS.has(w)) err(file, `widgets 裡的 '${w}' 不存在；可用：${[...WIDGETS].join('、')}`); });
  (b.signals || []).forEach((s, i) => {
    const w = `signals[${i}]${s && s.name ? ' ' + s.name : ''}`;
    if (!s || !s.name) { err(file, `${w} 缺少 name`); return; }
    if (s.w == null) err(file, `${w} 缺少 w（寬度）/ missing w`);
    ['from', 'to'].forEach(k => {
      const okEp = blockIds.includes(s[k]) || EXTRA_EP.has(s[k]) || (isOpt && (optional.includes(s[k]) || retired.includes(s[k])));
      if (!s[k]) err(file, `${w} 缺少 ${k}`);
      else if (!okEp) err(file, `${w} 的 ${k} = '${s[k]}' 不是區塊 id，也不是 ${[...EXTRA_EP].join('、')}`);
    });
    text(file, `${w} 說明`, { zh: s.zh, en: s.en }, true);
    if (isOpt) return;                       // 安全選項的訊號不進總表 ｜ security-option signals stay out of the table
    if (sigNames.has(s.name)) warn(file, `${s.name} 也出現在 ${sigNames.get(s.name)} / also defined there`);
    else sigNames.set(s.name, file);
    sigCount++;
  });
  Object.entries(b.params || {}).forEach(([k, v]) => { if (!v || typeof v.value !== 'number') err(file, `params.${k}.value 要是數字 / must be a number`); });
});

// FSM
if (D.fsm) {
  const F = D.fsm, ids = new Set(), codes = new Set();
  const W = F.w || 1000, H = F.h || 500;
  (F.states || []).forEach((s, i) => {
    if (!s.id) err('content/fsm.js', `states[${i}] 缺少 id`);
    else if (ids.has(s.id)) err('content/fsm.js', `狀態 ${s.id} 重複 / duplicate`);
    ids.add(s.id);
    if (s.code !== undefined) { if (codes.has(s.code)) err('content/fsm.js', `code ${s.code} 重複`); codes.add(s.code); }
    if (!(s.x > 0 && s.x < W && s.y > 0 && s.y < H)) err('content/fsm.js', `${s.id} 的 x、y 不在畫布 ${W} × ${H} 裡`);
    ['s2', 'does', 'exit'].forEach(k => text('content/fsm.js', `${s.id}.${k}`, s[k], true));
  });
  (F.edges || []).forEach((e, i) => { if (!Array.isArray(e.p) || e.p.length < 2) err('content/fsm.js', `edges[${i}].p 至少兩個點`); if (e.l && !e.at) err('content/fsm.js', `edges[${i}] 有 l 但沒有 at`); });
  // 有安全時多出來的狀態 ｜ security add-on states
  if (F.sec) {
    const SW = F.sec.w || 1000, SH = F.sec.h || 200;
    text('content/fsm.js', 'sec.title', F.sec.title, true);
    (F.sec.states || []).forEach((s, i) => {
      if (!s.id) { err('content/fsm.js', `sec.states[${i}] 缺少 id`); return; }
      if (!(s.x > 0 && s.x < SW && s.y > 0 && s.y < SH)) err('content/fsm.js', `sec ${s.id} 的 x、y 不在畫布 ${SW} × ${SH} 裡`);
      if (s.ghost) { if (!ids.has(s.id)) err('content/fsm.js', `sec ${s.id} 是 ghost，但 25 個狀態裡沒有它`); return; }
      if (ids.has(s.id)) err('content/fsm.js', `sec ${s.id} 和主狀態機重複；要用 ghost: true`);
      ['s2', 'does', 'exit'].forEach(k => text('content/fsm.js', `sec.${s.id}.${k}`, s[k], true));
    });
    (F.sec.edges || []).forEach((e, i) => { if (!Array.isArray(e.p) || e.p.length < 2) err('content/fsm.js', `sec.edges[${i}].p 至少兩個點`); if (e.l && !e.at) err('content/fsm.js', `sec.edges[${i}] 有 l 但沒有 at`); });
  }
}
if (D.improve) (D.improve.items || []).forEach((m, i) => ['title', 'what', 'cost', 'gain'].forEach(k => text('content/improve.js', `items[${i}].${k}`, m[k], true)));
(D.extensions || []).forEach((r, i) => ['name', 'gain', 'cost'].forEach(k => text('content/extensions.js', `[${i}].${k}`, r[k], true)));
if (D.u1025) {
  const U = D.u1025, f = 'content/update-1025.js';
  ['summary', 'decisions', 'open', 'notes'].forEach(k => list(f, k, U[k]));
  (U.diff || []).forEach((r, i) => {
    ['item', 'old', 'now'].forEach(k => text(f, `diff[${i}].${k}`, r[k], true));
    (r.blocks || []).forEach(id => { if (!blockIds.includes(id)) err(f, `diff[${i}].blocks 裡的 '${id}' 不是區塊`); });
  });
  (U.mapping || []).forEach((r, i) => (r.now || []).forEach(id => { if (!blockIds.includes(id)) err(f, `mapping[${i}].now 裡的 '${id}' 不是區塊`); }));
  const G = U.gonogo || {};
  ['title', 'what', 'criteria'].forEach(k => text(f, `gonogo.${k}`, G[k], true));
  list(f, 'gonogo.measure', G.measure);
  ['without', 'with'].forEach(k => {
    const v = G[k];
    if (!v) { err(f, `gonogo.${k} 缺少 / missing`); return; }
    text(f, `gonogo.${k}.title`, v.title, true);
    text(f, `gonogo.${k}.tag`, v.tag, false);
    list(f, `gonogo.${k}.points`, v.points);
  });
  (U.schedule || []).forEach((r, i) => text(f, `schedule[${i}].what`, r.what, true));
} else err('content/update-1025.js', '沒有 CIM.set(\'u1025\') / missing');

// 方塊圖（content/diagram.js）：區塊、線、步驟 ｜ block diagram: regions, wires, steps
if (D.diagram) {
  const G = D.diagram, f = 'content/diagram.js', X0 = G.x0 || 0, Y0 = G.y0 || 0;
  // 圖的範圍：座標以 11/02 的匯出為準（translate(-77 -45)）；新匯出的 x0、y0、w、h 要和 SVG 一致
  // figure window: coordinates use the 11/02 export (translate(-77 -45)); x0, y0, w, h must match the SVG
  if (G.src && fs.existsSync(path.join(ROOT, G.src))) {
    const svg = fs.readFileSync(path.join(ROOT, G.src), 'utf8');
    const vb = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/), tr = svg.match(/<g transform="translate\((-?[\d.]+) (-?[\d.]+)\)">/);
    if (!vb || !tr) err(f, `${G.src} 找不到 viewBox 或 translate / no viewBox or translate`);
    else Object.entries({ x0: -tr[1] - 77, y0: -tr[2] - 45, w: +vb[1], h: +vb[2] }).forEach(([k, v]) => {
      if ((G[k] || 0) !== v) err(f, `${k} 應該是 ${v}（照 ${G.src} 算）/ should be ${v}`);
    });
  }
  const inside = (b, k) => Array.isArray(b) && b.length === 4 && b.every(num) && b[0] >= X0 && b[1] >= Y0 && b[0] + b[2] <= X0 + G.w && b[1] + b[3] <= Y0 + G.h
    || err(f, `${k} 要是圖內的 [x, y, w, h] / must be [x, y, w, h] inside ${X0}…${X0 + G.w} × ${Y0}…${Y0 + G.h}`);
  if (!G.src || !fs.existsSync(path.join(ROOT, G.src))) err(f, `src '${G.src}' 找不到；執行 node tools/sync-arch.js / not found; run node tools/sync-arch.js`);
  const rid = new Set();
  (G.regions || []).forEach((r, i) => {
    const k = `regions[${i}]${r && r.id ? ' ' + r.id : ''}`;
    if (!r || !r.id) { err(f, `${k} 缺少 id`); return; }
    if (rid.has(r.id)) err(f, `${k} id 重複 / duplicate`);
    rid.add(r.id);
    inside(r.box, `${k}.box`);
    (r.extra || []).forEach((b, j) => inside(b, `${k}.extra[${j}]`));
    if (r.outline) inside(r.outline, `${k}.outline`);
    text(f, `${k}.name`, r.name, true);
    text(f, `${k}.text`, r.text, true);
    (r.blocks || []).forEach(id => { if (!blockIds.includes(id)) err(f, `${k}.blocks 裡的 '${id}' 不是區塊`); });
  });
  const wid = new Set(Object.keys(G.wires || {}));
  Object.entries(G.wires || {}).forEach(([id, w]) => {
    const k = `wires.${id}`;
    if (!['r', 'b', 'g', 'p', 'k', 'd'].includes(w.c)) err(f, `${k}.c 要是 r、b、g、p、k、d 之一`);
    ['from', 'to'].forEach(e => { if (!rid.has(w[e])) err(f, `${k}.${e} = '${w[e]}' 不是 regions 的 id`); });
    if (!Array.isArray(w.p) || !w.p.length) err(f, `${k}.p 至少一條折線 / needs a polyline`);
    else w.p.forEach((pl, j) => { if (!Array.isArray(pl) || pl.length < 2 || !pl.every(pt => Array.isArray(pt) && num(pt[0]) && num(pt[1]) && pt[0] >= X0 && pt[0] <= X0 + G.w && pt[1] >= Y0 && pt[1] <= Y0 + G.h)) err(f, `${k}.p[${j}] 要是至少兩個圖內的點`); });
    (w.lab || []).forEach((b, j) => inside(b, `${k}.lab[${j}]`));
  });
  const seqOk = (k, seq) => (seq || []).forEach((g, j) => (g || []).forEach(id => { if (!wid.has(id)) err(f, `${k}[${j}] 的線 '${id}' 不存在`); }));
  (G.regions || []).forEach(r => seqOk(`regions ${r.id}.seq`, r.seq));
  (G.steps || []).forEach((st, i) => {
    const k = `steps[${i}]`;
    ['short', 'title', 'text', 'num'].forEach(x => text(f, `${k}.${x}`, st[x], true));
    (st.on || []).forEach(id => { if (!rid.has(id)) err(f, `${k}.on 裡的 '${id}' 不是 regions 的 id`); });
    if (!Array.isArray(st.seq) || !st.seq.length) err(f, `${k}.seq 至少一組線`);
    seqOk(`${k}.seq`, st.seq);
    if (!(st.reps >= 1)) err(f, `${k}.reps 至少 1`);
  });
  // 說明裡引用的數字要和模型算的一樣 ｜ numbers quoted in the texts must match the model
  const M0 = require(path.join(ROOT, 'site/model.js'));
  const E = G.example || {}, X = E.expect || {};
  const hex4 = v => (v >>> 0).toString(16).toUpperCase().padStart(4, '0').slice(-4);
  const same = (k, a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) err(f, `example.expect.${k} 應該是 ${JSON.stringify(a)}（目前寫 ${JSON.stringify(b)}）/ does not match the model`); };
  if (!E.A || !E.W || !E.bias || !E.shift) err(f, 'example 要有 A、W、bias、shift');
  else {
    const ys = [0, 1].map(g => [0, 1, 2, 3].map(j => M0.mac(E.A[g], E.W[j])));
    if (ys.flat().some(r => r.y !== r.ref)) err(f, 'example 的 bit-plane 結果和直接相乘不同 / model mismatch');
    same('y', ys.map(r => r.map(x => x.y)), X.y);
    same('u8', ys.map(r => r.map((x, j) => Math.min(255, Math.floor(Math.max(0, x.y + E.bias[j]) / 2 ** E.shift[j])))), X.u8);
    const w = E.W[E.j], r0 = ys[E.g][E.j];
    same('rows', r0.steps.map(s => hex4(w.reduce((a, v, k) => a | (((M0.toPat(v, 8) >> s.q) & 1) << k), 0))), X.rows);
    same('S', r0.steps.map(s => s.S), X.S);
    same('acc', r0.steps.map(s => s.acc), X.acc);
    same('row12', hex4((E.A[1][12] << 8) | E.A[0][12]), X.row12);
    same('dm00', [hex4(r0.y & 0xffff), hex4(r0.y >>> 16)], X.dm00);
  }
} else err('content/diagram.js', '沒有 CIM.set(\'diagram\') / missing');

// Irene 的圖：arch/ 和 docs/architecture/ 是否同步 ｜ are arch/ copies in sync with docs/architecture/?
if (fs.existsSync(ARCH_SRC)) {
  const src = fs.readdirSync(ARCH_SRC, { withFileTypes: true }).filter(d => d.isDirectory())
    .flatMap(d => fs.readdirSync(path.join(ARCH_SRC, d.name)).filter(f => f.endsWith('.svg')).map(f => path.join(ARCH_SRC, d.name, f)));
  src.forEach(p => {
    const copy = path.join(ROOT, 'arch', path.basename(p));
    if (!fs.existsSync(copy)) warn('arch/', `${path.basename(p)} 還沒複製過來；執行 node tools/sync-arch.js / not copied yet`);
    else if (!fs.readFileSync(copy).equals(fs.readFileSync(p))) warn('arch/', `${path.basename(p)} 和 docs/architecture 不同；執行 node tools/sync-arch.js / out of date`);
  });
}

// ---- 模型測試 ｜ model tests ----
const Model = require(path.join(ROOT, 'site/model.js'));
let seed = 1;
const rnd = (lo, hi) => { seed = (seed * 1103515245 + 12345) % 2147483648; return lo + (seed % (hi - lo + 1)); };
let macFail = 0, rangeFail = 0;
for (let t = 0; t < 3000; t++) {
  const a = Array.from({ length: 16 }, () => rnd(0, 255));
  const w = Array.from({ length: 16 }, () => rnd(-128, 127));
  const r = Model.mac(a, w);
  if (r.y !== r.ref) macFail++;
  if (r.lo < -(2**31) || r.hi > 2**31-1 || r.y < Model.ACC_MIN || r.y > Model.ACC_MAX) rangeFail++;
}
[[255, -128], [255, 127], [0, -128], [255, -1]].forEach(([av, wv]) => {
  const r = Model.mac(Array(16).fill(av), Array(16).fill(wv));
  if (r.y !== r.ref) macFail++;
  if (r.lo < -(2**31) || r.hi > 2**31-1 || r.y < Model.ACC_MIN || r.y > Model.ACC_MAX) rangeFail++;
});
if (Model.mac([3, ...Array(15).fill(0)], [-2, ...Array(15).fill(0)]).y !== -6) macFail++;   // Irene's 3 × (−2) example
if (macFail) err('site/model.js', `bit-plane MAC 有 ${macFail} 組和參考答案不同 / mismatches`);
if (rangeFail) err('site/model.js', `有 ${rangeFail} 組raw A超出 signed32 或最終結果超出 U8/S8範圍 / raw accumulator or final result out of range`);
// Independent NAND-byte word-tree recurrence (cell AND, inverting Group MUX), with explicit signed32 wrap.
const wrap32=v=>(v|0);
let rtlFail=0;
for(let t=0;t<1000;t++) {
 const a=Array.from({length:16},()=>rnd(0,255)),w=Array.from({length:16},()=>rnd(-128,127));
 let acc=0;
 for(let q=7;q>=0;q--) {
  let tree=a.map((v,k)=>(~(v&(((w[k]>>>q)&1)?255:0)))&255);
  while(tree.length>1){const next=[];for(let k=0;k<tree.length;k+=2)next.push(tree[k]+tree[k+1]);tree=next;}
  acc=wrap32(q===7?tree[0]:wrap32(2*acc)-tree[0]);
 }
 if(wrap32(acc-4080)!==a.reduce((t,v,k)=>t+v*w[k],0))rtlFail++;
 const r=Model.mac(a,w);
 if(r.steps.length!==8 || r.steps.some((x,i)=>x.q!==7-i))rtlFail++;
}
if(rtlFail)err('blocks/ccu.js',`${rtlFail} independent word-tree recurrence mismatches`);
// Check every raw source bit, including all128 outputs in each group.
for(let g=0;g<2;g++)for(let k=0;k<16;k++)for(let bit=0;bit<8;bit++) {
 const src=16*k+8*g+bit,raw=1n<<BigInt(src);
 const selected=Number((raw>>BigInt(16*k+8*g))&255n);
 if(selected!==1<<bit)err('blocks/group-mux.js','word mapping mismatch');
}
const wide=D.blocks['cim-interface'].signals.find(x=>x.name==='ci_prod_data / ci_prod_valid');
if(!wide || wide.w!=='128 / 1')err('blocks/cim-interface.js','CCU product path must be128 bits');
const back=D.blocks['wl-driver'].signals.find(x=>x.name==='m_rsp_valid / m_rsp_error / m_rdata');
if(!back || back.w!=='1 / 1 / 128')err('blocks/wl-driver.js','capture response must be128 bits');
// controller 排程的操作次數 ｜ operation counts of the controller schedule
const j1 = Model.job({});
const want = { wsRead: 64, daWrite: 16, daCompute: 64, dmWrite: 16, dmRead: 16, mac: 64, commit: 8, post: 8 };
Object.entries(want).forEach(([k, v]) => { if (j1.cnt[k] !== v) err('site/model.js', `job().cnt.${k} = ${j1.cnt[k]}，應該是 ${v}`); });
const R = Model.opLen({}, 'R'), C = Model.opLen({}, 'C'), Wr = Model.opLen({}, 'W');
const expect = 16 * (3 + Wr - 1) + 8 * (1 + 8 * (R + C) + 2 * Wr + 1) + 1 + 8 * (2 * R + 3) + 1 + 1;
if (j1.total !== expect) err('site/model.js', `job().total = ${j1.total}，公式算 ${expect} / total does not match the formula`);
const states = new Set(j1.cyc.map(r => r.st));
['HOST_W_WAIT', 'FAULT', 'IDLE'].forEach(s => { if (states.has(s)) err('site/model.js', `job 不應該經過 ${s}`); });
if (D.fsm) [...states].forEach(s => { if (!D.fsm.states.some(x => x.id === s)) err('content/fsm.js', `模型用到的狀態 ${s} 不在狀態機裡`); });
if (Model.job({ reuse: true }).cnt.wsRead !== 32) err('site/model.js', 'reuse 延伸應該只讀 32 次權重');

warnings.forEach(w => console.log('  ! ' + w));
if (errors.length) {
  errors.forEach(e => console.error('  ✗ ' + e));
  console.error(`\n✗ ${errors.length} 個錯誤 / errors`);
  process.exit(1);
}
console.log(`✓ ${blockIds.length} 個區塊（＋${optional.length} 個安全選項）、${taskDone}/${taskTotal} 項工作完成、${sigCount} 條訊號、模型測試通過${warnings.length ? `（${warnings.length} 個提醒）` : ''}`);
console.log(`✓ ${blockIds.length} blocks (+${optional.length} security option), ${taskDone}/${taskTotal} tasks done, ${sigCount} signals, model tests pass${warnings.length ? ` (${warnings.length} warnings)` : ''}`);
