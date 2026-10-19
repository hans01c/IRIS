#!/usr/bin/env node
// 檢查所有內容檔，並跑模型測試。用法：node tools/check.js
// Checks every content file and runs the model tests. Usage: node tools/check.js
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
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

['site/registry.js', 'content/config.js', 'content/fsm.js', 'content/improve.js', 'content/extensions.js'].forEach(run);
const D = ctx.CIM ? ctx.CIM.data : null;
if (!D || !D.config) {
  console.error('✗ content/config.js 沒有載入 / did not load');
  errors.forEach(e => console.error('  ✗ ' + e));
  process.exit(1);
}
const cfg = D.config;
const teamIds = new Set((cfg.team || []).map(t => t.id));
const blockIds = cfg.blocks || [];
blockIds.forEach(id => run(`blocks/${id}.js`));

// 沒列在 config 裡的區塊檔 ｜ block files missing from the config list
fs.readdirSync(path.join(ROOT, 'blocks')).filter(f => f.endsWith('.js') && !f.startsWith('_')).forEach(f => {
  const id = f.replace(/\.js$/, '');
  if (!blockIds.includes(id)) warn(`blocks/${f}`, '沒有列在 content/config.js 的 blocks 裡，頁面不會載入 / not listed in content/config.js blocks');
});

const EXTRA_EP = new Set(['host', 'all', 'csr', 'ofifo', 'post', 'counters', 'dout-reg', 'wb-mux', 'srams', 'pad']);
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
const WIDGETS = new Set(['ccu-math', 'stepper', 'cell-9t', 'cell-fbc', 'bitmap-damem', 'bitmap-ws', 'bitmap-domem', 'puf-est', 'spi-regs', 'link-ctrl', 'link-timing']);
const num = v => typeof v === 'number' && isFinite(v);
let sigCount = 0, taskTotal = 0, taskDone = 0;
const sigNames = new Map();
blockIds.forEach(id => {
  const file = `blocks/${id}.js`;
  const b = D.blocks[id];
  if (!b) { if (!errors.some(e => e.startsWith(file))) err(file, `沒有呼叫 CIM.block({ id: '${id}' }) / no CIM.block() with id '${id}'`); return; }
  if (!Array.isArray(b.owner) || !b.owner.length) err(file, 'owner 要是成員 id 陣列 / owner must be a list of member ids');
  else b.owner.forEach(o => { if (!teamIds.has(o)) err(file, `owner '${o}' 不在 content/config.js 的 team 裡 / not in team`); });
  if (!KINDS.has(b.kind)) err(file, `kind 要是 layout、rtl、both 之一 / kind must be layout, rtl or both`);
  if (b.stage && !STAGES.has(b.stage)) err(file, `stage '${b.stage}' 要是 plan、design、verify、done 之一`);
  if (b.updated && !/^\d{4}-\d{2}-\d{2}$/.test(b.updated)) err(file, `updated 要寫成 YYYY-MM-DD / must be YYYY-MM-DD`);
  ['name', 'oneLine'].forEach(k => text(file, k, b[k], true));
  text(file, 'short', b.short, false);
  if (!Array.isArray(b.tasks) || !b.tasks.length) err(file, 'tasks 至少要有一項 / needs at least one task');
  else b.tasks.forEach((t, i) => {
    text(file, `tasks[${i}]`, t, true);
    if (t && t.done !== undefined && typeof t.done !== 'boolean') err(file, `tasks[${i}].done 要是 true 或 false / must be true or false`);
    taskTotal++; if (t && t.done) taskDone++;
  });
  ['deliver', 'questions', 'about'].forEach(k => list(file, k, b[k]));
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
      if (!s[k]) err(file, `${w} 缺少 ${k}`);
      else if (!blockIds.includes(s[k]) && !EXTRA_EP.has(s[k])) err(file, `${w} 的 ${k} = '${s[k]}' 不是區塊 id，也不是 ${[...EXTRA_EP].join('、')}`);
    });
    text(file, `${w} 說明`, { zh: s.zh, en: s.en }, true);
    if (sigNames.has(s.name)) warn(file, `${s.name} 也出現在 ${sigNames.get(s.name)} / also defined there`);
    else sigNames.set(s.name, file);
    sigCount++;
  });
  Object.entries(b.params || {}).forEach(([k, v]) => { if (!v || typeof v.value !== 'number') err(file, `params.${k}.value 要是數字 / must be a number`); });
});

// FSM
if (D.fsm) {
  const ids = new Set();
  (D.fsm.states || []).forEach((s, i) => {
    if (!s.id) err('content/fsm.js', `states[${i}] 缺少 id`);
    else if (ids.has(s.id)) err('content/fsm.js', `狀態 ${s.id} 重複 / duplicate`);
    ids.add(s.id);
    ['s2', 'does', 'exit'].forEach(k => text('content/fsm.js', `${s.id}.${k}`, s[k], true));
  });
}
if (D.improve) (D.improve.items || []).forEach((m, i) => ['title', 'what', 'cost', 'gain'].forEach(k => text('content/improve.js', `items[${i}].${k}`, m[k], true)));
(D.extensions || []).forEach((r, i) => ['name', 'gain', 'cost'].forEach(k => text('content/extensions.js', `[${i}].${k}`, r[k], true)));

// ---- 模型測試 ｜ model tests ----
const Model = require(path.join(ROOT, 'site/model.js'));
let macFail = 0;
let seed = 1;
const rnd = (lo, hi) => { seed = (seed * 1103515245 + 12345) % 2147483648; return lo + (seed % (hi - lo + 1)); };
for (const xS of [true, false]) for (const wS of [true, false]) for (const B of [8, 4]) for (let t = 0; t < 400; t++) {
  const x = Array.from({ length: 16 }, () => (xS ? rnd(-128, 127) : rnd(0, 255)));
  const w = Array.from({ length: 16 }, () => (wS ? rnd(-(1 << (B - 1)), (1 << (B - 1)) - 1) : rnd(0, (1 << B) - 1)));
  const r = Model.mac(x, w, { xSigned: xS, wSigned: wS, B });
  if (r.y !== r.ref) macFail++;
}
if (macFail) err('site/model.js', `bit-serial MAC 有 ${macFail} 組和參考答案不同 / mismatches`);
// blocks/ccu.js 的 Verilog 算法（13-bit S、32-bit 累加器）用 JS 照抄一次，對參考答案
// Mirror of the ccu.js Verilog arithmetic (13-bit S, 32-bit accumulator), checked against the reference
const wrap = (v, n) => { const m = 2 ** n; v = ((v % m) + m) % m; return v >= m / 2 ? v - m : v; };
let rtlFail = 0;
for (const xS of [true, false]) for (const wS of [true, false]) for (let t = 0; t < 400; t++) {
  const x = Array.from({ length: 16 }, () => (xS ? rnd(-128, 127) : rnd(0, 255)));
  const w = Array.from({ length: 16 }, () => (wS ? rnd(-128, 127) : rnd(0, 255)));
  const r = Model.mac(x, w, { xSigned: xS, wSigned: wS, B: 8 });
  let acc = 0;
  r.steps.forEach(st => {
    let S = 0;
    st.dout.forEach(d => { S = wrap(S + (xS ? (d & 0x80 ? d - 256 : d) : d), 13); });
    const sub = !(wS && st.b === 7), first = st.b === 7;
    const add = wrap(sub ? -S : S, 32);
    acc = first ? add : wrap(acc * 2 + add, 32);
  });
  const result = wrap(acc + Model.constC(16, 8, xS, wS), 32);
  if (result !== r.ref) rtlFail++;
}
if (rtlFail) err('blocks/ccu.js', `Verilog 算法照抄後有 ${rtlFail} 組和參考答案不同 / mismatches`);
for (const mode of ['base', 'reuse', 'buf']) {
  const s = Model.schedule({ mode, G: 2, B: 8, twr: 2, tcim: 1, ttree: 1, tdw: 1 });
  const wantReads = mode === 'base' ? 64 : 32;
  if (s.cnt.reads !== wantReads || s.cnt.writes !== 16 || s.cnt.trees !== 64) err('site/model.js', `schedule(${mode}) 次數不對 / wrong counts`);
}

warnings.forEach(w => console.log('  ! ' + w));
if (errors.length) {
  errors.forEach(e => console.error('  ✗ ' + e));
  console.error(`\n✗ ${errors.length} 個錯誤 / errors`);
  process.exit(1);
}
console.log(`✓ ${blockIds.length} 個區塊、${taskDone}/${taskTotal} 項工作完成、${sigCount} 條訊號、模型測試通過${warnings.length ? `（${warnings.length} 個提醒）` : ''}`);
console.log(`✓ ${blockIds.length} blocks, ${taskDone}/${taskTotal} tasks done, ${sigCount} signals, model tests pass${warnings.length ? ` (${warnings.length} warnings)` : ''}`);
