// Local, deterministic rendering of the editable Graphviz sources. No network.
const fs = require('node:fs');
const path = require('node:path');
const bundled = process.env.CIM_NODE_MODULES || '/Users/ireneli/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules';
function dependency(name) {
  try { return require(name); } catch (e) {
    if (e.code !== 'MODULE_NOT_FOUND') throw e;
    return require(path.join(bundled, name));
  }
}
(async () => {
  const viz = await dependency('@viz-js/viz').instance();
  const sharp = dependency('sharp');
  const dir = path.join(__dirname, 'diagrams');
  for (const filename of fs.readdirSync(dir).filter(f => f.endsWith('.dot')).sort()) {
    const stem = filename.slice(0, -4);
    const source = fs.readFileSync(path.join(dir, filename), 'utf8');
    const svg = viz.renderString(source, { format: 'svg', engine: 'dot' });
    fs.writeFileSync(path.join(dir, `${stem}.svg`), svg);
    await sharp(Buffer.from(svg), { density: 130 }).png().toFile(path.join(dir, `${stem}.png`));
    const meta = await sharp(path.join(dir, `${stem}.png`)).metadata();
    console.log(`${stem}: ${meta.width} x ${meta.height}; SVG and PNG rendered`);
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
