#!/usr/bin/env node
// 把整個網站打包成單一 HTML 檔，方便寄給別人或貼到別處。用法：node tools/build.js
// Bundles the whole site into one HTML file for sharing. Usage: node tools/build.js
//   dist/cim-guide.html  完整網頁，雙擊就能開（Irene 的圖也包進去）｜ full page, opens with a double-click (drawings inlined)
//   dist/artifact.html   不含 <html>/<head>/<body> 的版本，給 claude.ai artifact 用 ｜ fragment for a claude.ai artifact
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const between = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b); if (i < 0 || j < 0) throw new Error(`index.html is missing ${a} or ${b}`); return s.slice(i + a.length, j); };
const safeJs = js => js.replace(/<\/script/gi, '<\\/script');

const html = read('index.html');
let head = between(html, '<!--HEAD-->', '<!--/HEAD-->');
const workbookMime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const body = between(html, '<!--BODY-->', '<!--/BODY-->')
  .replace(/href="(presentation\/([^"]+\.xlsx))" download/, (_, file, name) => {
    const bytes = fs.readFileSync(path.join(ROOT, file)).toString('base64');
    return `href="data:${workbookMime};base64,${bytes}" download="${name}"`;
  });
const scripts = between(html, '<!--SCRIPTS-->', '<!--/SCRIPTS-->');

head = head.replace(/<link rel="stylesheet" href="(site\/[^"]+)">/g, (_, f) => `<style>\n${read(f.split('?')[0])}\n</style>`);

const ctx = { console };
ctx.window = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(read('site/registry.js'), ctx);
vm.runInContext(read('content/config.js'), ctx);
const conf = ctx.CIM.data.config;
const blocks = [...(conf.blocks || []), ...(conf.optional || [])];

// Irene 的圖（arch/*.svg）變成 data URI，單一檔案也看得到 ｜ inline arch/*.svg as data URIs
const archDir = path.join(ROOT, 'arch');
const img = {};
if (fs.existsSync(archDir)) fs.readdirSync(archDir).filter(f => f.endsWith('.svg')).forEach(f => {
  img['arch/' + f] = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(archDir, f)).toString('base64');
});
// 區塊頁的圖（img/）也內嵌 ｜ also inline block-page figures in img/
const figDir = path.join(ROOT, 'img');
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml' };
if (fs.existsSync(figDir)) fs.readdirSync(figDir).filter(f => MIME[path.extname(f).toLowerCase()]).forEach(f => {
  img['img/' + f] = `data:${MIME[path.extname(f).toLowerCase()]};base64,` + fs.readFileSync(path.join(figDir, f)).toString('base64');
});
const imgScript = `<script>\n/* arch drawings */\nCIM.set('img', ${JSON.stringify(img)});\n</script>`;

const inline = s => s
  .replace('<!--BLOCKS-->', blocks.map(id => `<script src="blocks/${id}.js"></script>`).join('\n') + '\n<!--IMG-->')
  .replace(/<script src="([^"]+)"><\/script>/g, (_, f) => `<script>\n/* ${f} */\n${safeJs(read(f.split('?')[0]))}\n</script>`)
  .replace('<!--IMG-->', imgScript);
const js = inline(scripts);

fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
const full = `<!doctype html>\n<html lang="zh-Hant">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n${head}\n</head>\n<body>\n${body}\n${js}\n</body>\n</html>\n`;
const frag = `${head}\n${body}\n${js}\n`;
fs.writeFileSync(path.join(ROOT, 'dist/cim-guide.html'), full);
fs.writeFileSync(path.join(ROOT, 'dist/artifact.html'), frag);
console.log(`✓ dist/cim-guide.html (${Math.round(full.length / 1024)} KB, ${Object.keys(img).length} drawings inlined)`);
console.log(`✓ dist/artifact.html (${Math.round(frag.length / 1024)} KB)`);
