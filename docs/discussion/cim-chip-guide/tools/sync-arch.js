#!/usr/bin/env node
// 把 Irene 的區塊圖（docs/architecture/NN-name/*.svg）複製到這個資料夾的 arch/。用法：node tools/sync-arch.js
// Copies Irene's block drawings (docs/architecture/NN-name/*.svg) into arch/ here. Usage: node tools/sync-arch.js
// 為什麼要複製：讓這個資料夾自己就看得到圖，單一檔案版也要包進去。
// Why copy: so this folder shows the drawings on its own, and the single-file build can include them.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, '..', '..', 'architecture');
const DST = path.join(ROOT, 'arch');
if (!fs.existsSync(SRC)) { console.error(`✗ 找不到 ${SRC} / not found`); process.exit(1); }
fs.mkdirSync(DST, { recursive: true });
let copied = 0, same = 0;
fs.readdirSync(SRC, { withFileTypes: true }).filter(d => d.isDirectory()).forEach(d => {
  fs.readdirSync(path.join(SRC, d.name)).filter(f => f.endsWith('.svg')).forEach(f => {
    const from = path.join(SRC, d.name, f), to = path.join(DST, f);
    if (fs.existsSync(to) && fs.readFileSync(to).equals(fs.readFileSync(from))) { same++; return; }
    fs.copyFileSync(from, to);
    copied++;
    console.log(`  → arch/${f}`);
  });
});
console.log(`✓ ${copied} 張更新、${same} 張沒變 / ${copied} updated, ${same} unchanged`);
