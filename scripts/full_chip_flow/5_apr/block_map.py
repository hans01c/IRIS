#!/usr/bin/env python3
"""block_map.py -- [dtop v8c] where each block of the digital top sits, from the APR DEF.
Usage (in apr/, after the run): python3 block_map.py outputs/cim_chip_core.def
Writes
  RPT/block_map.csv   one line per placed component: block, sub, kind, x0, y0, x1, y1 (um)
                      block = first level of the instance name (u_dc, u_ci, u_ccu, u_sec, u_pctrl,
                      the macros u_ws / u_dm / u_dagm, or "top" for cells at the top level: clock
                      tree, reset synchronizers, buffers the tool added); sub = the u_xxx_ prefix
                      chain inside a block (e.g. u_serial, u_core_u_asc), "(other)" if none;
                      kind = macro / std / physical (filler and other cells with no logic)
  RPT/block_area.txt  cell count and cell area per block and sub-block
Cell sizes come from the LEF files listed in setup.tcl (vars(lef_files)). Standard library only."""
import os, re, sys
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
PHYS = re.compile(r'^(FILL|DCAP|GFILL|TAP|BOUNDARY|ENDCAP|WELLTAP|DECAP)', re.I)


def lef_files():
    t = open(os.path.join(HERE, 'setup.tcl')).read()
    m = re.search(r'set\s+vars\(lef_files\)\s+"([^"]+)"', t)
    if not m:
        raise SystemExit('vars(lef_files) not found in setup.tcl')
    files = m.group(1).replace('$MACRO_DIR', os.path.expanduser('~/CRN65GP')).split()
    return [os.path.expanduser(f) for f in files]


def lef_sizes(files):
    size, cls = {}, {}
    for f in files:
        name = None
        for line in open(f, errors='replace'):
            s = line.split()
            if not s:
                continue
            if s[0] == 'MACRO' and len(s) > 1:
                name = s[1]
            elif name and s[0] == 'SIZE' and len(s) >= 4:
                size[name] = (float(s[1]), float(s[3]))
            elif name and s[0] == 'CLASS' and len(s) > 1:
                cls.setdefault(name, s[1])
            elif name and s[0] == 'END' and len(s) > 1 and s[1] == name:
                name = None
    return size, cls


def split_name(n):
    n = n.replace('\\', '')
    if '/' not in n:
        return 'top', '(top level)'
    blk, rest = n.split('/', 1)
    m = re.match(r'((?:u_[A-Za-z0-9]+_)+)', rest.split('/')[0] + '_')
    return blk, (m.group(1).rstrip('_') if m else '(other)')


def main():
    deff = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'outputs', 'cim_chip_core.def')
    size, cls = lef_sizes(lef_files())
    txt = open(deff, errors='replace').read()
    units = float(re.search(r'UNITS\s+DISTANCE\s+MICRONS\s+(\d+)', txt).group(1))
    die = [float(v) / units for v in re.search(r'DIEAREA\s*\(\s*(-?\d+)\s+(-?\d+)\s*\)\s*\(\s*(-?\d+)\s+(-?\d+)\s*\)', txt).groups()]
    a = txt.index('\nCOMPONENTS'); b = txt.index('END COMPONENTS', a)
    comps = txt[txt.index(';', a) + 1:b].split(';')
    rows, missing = [], set()
    for c in comps:
        t = c.split()
        if len(t) < 3 or t[0] != '-':
            continue
        name, master = t[1], t[2]
        m = re.search(r'\+\s*(PLACED|FIXED|COVER)\s*\(\s*(-?\d+)\s+(-?\d+)\s*\)\s*(\w+)', c)
        if not m:
            continue
        if master not in size:
            missing.add(master)
            continue
        x, y, o = float(m.group(2)) / units, float(m.group(3)) / units, m.group(4)
        w, h = size[master]
        if o in ('E', 'W', 'FE', 'FW'):
            w, h = h, w
        blk, sub = split_name(name)
        if cls.get(master, '').upper() == 'BLOCK':
            kind, blk, sub = 'macro', name.replace('\\', ''), master
        elif PHYS.match(master) or name.startswith('FILLER'):
            kind, blk, sub = 'physical', 'physical', '(filler)'
        else:
            kind = 'std'
        rows.append((blk, sub, kind, x, y, x + w, y + h))
    os.makedirs(os.path.join(HERE, 'RPT'), exist_ok=True)
    with open(os.path.join(HERE, 'RPT', 'block_map.csv'), 'w') as f:
        f.write('# die %.3f %.3f %.3f %.3f\n' % tuple(die))
        f.write('block,sub,kind,x0,y0,x1,y1\n')
        for r in rows:
            f.write('%s,%s,%s,%.3f,%.3f,%.3f,%.3f\n' % r)
    area, cnt, sarea, scnt = defaultdict(float), defaultdict(int), defaultdict(float), defaultdict(int)
    for blk, sub, kind, x0, y0, x1, y1 in rows:
        ar = (x1 - x0) * (y1 - y0)
        area[(kind, blk)] += ar; cnt[(kind, blk)] += 1
        sarea[(blk, sub)] += ar; scnt[(blk, sub)] += 1
    std = sum(v for (k, _), v in area.items() if k == 'std')
    out = ['die %.3f x %.3f um, %d components, cell area from the LEF SIZE' % (die[2] - die[0], die[3] - die[1], len(rows))]
    if missing:
        out.append('masters without a LEF size (skipped): %s' % ' '.join(sorted(missing)[:20]))
    out.append('')
    out.append('%-10s %-8s %7s %12s %8s' % ('block', 'kind', 'cells', 'area um2', '% std'))
    for (k, blk), v in sorted(area.items(), key=lambda kv: (kv[0][0] != 'macro', kv[0][0] == 'physical', -kv[1])):
        pct = '%8.1f' % (100 * v / std) if k == 'std' else '%8s' % '-'
        out.append('%-10s %-8s %7d %12.1f %s' % (blk, k, cnt[(k, blk)], v, pct))
    out.append('%-10s %-8s %7s %12.1f' % ('all std', '', '', std))
    out.append('')
    out.append('sub-blocks (std cells): block / sub, cells, area um2, % of the block')
    for blk in sorted({b for (k, b) in area if k == 'std'}):
        tot = area[('std', blk)]
        for (bb, sub), v in sorted(sarea.items(), key=lambda kv: -kv[1]):
            if bb == blk:
                out.append('  %-10s %-24s %7d %12.1f %6.1f' % (blk, sub, scnt[(bb, sub)], v, 100 * v / tot))
    open(os.path.join(HERE, 'RPT', 'block_area.txt'), 'w').write('\n'.join(out) + '\n')
    print('\n'.join(out[:20]))
    print('block map: RPT/block_map.csv (%d lines), RPT/block_area.txt' % len(rows))


if __name__ == '__main__':
    main()
