"""gen_lef_ws.py - LEF of Alex's ws_macro (post-stub array, ARR_DY) with an M7 OBS, spliced into Ana's mac_v8.lef.
Put next to gen_ws.py / build_ws_alex.py in 2_macros/mb/ (same data: ../data/mac_dump.txt, tech_local.py).
Usage:  python3 gen_lef_ws.py [--lef ../out/mac_v8.lef] [--gap 0.7]
  --lef  Ana's mac_v8.lef (dm_macro / da_macro blocks are kept as they are); default ../out/mac_v8.lef
  --gap  M7 keep-out above the M6 VDD/VSS straps (um), on top of the 0.5 um stripe overhang power_plan.tcl uses
Writes ../out/ws_macro_m7.lef (ws only) and ../out/mac_v8_wsm7.lef (= mac_v8.lef with ws_macro replaced).
M7 OBS: whole macro EXCEPT the strap band at the bottom (VDD_CIM / VSS M7 stripes + via6 sit there)."""
import os, re, sys, argparse
sys.path.insert(0, '.')
from dump import parse
from geom import cell_nets, placed_shapes
import build_ws_alex as build_ws, lef

ap = argparse.ArgumentParser()
ap.add_argument('--lef', default='../out/mac_v8.lef')
ap.add_argument('--gap', type=float, default=0.7)
a = ap.parse_args()

cores, pers, vias, rules = parse('../data/mac_dump.txt')
assert 'ws' in cores, 'mac_dump.txt has no ws core'
# ---- same ARR_DY detection as gen_ws.py (bottom VDD M3 line of the array must land on y = -0.30)
cn = cell_nets(cores['ws'])
vdd = sorted(b for b, lab in cn.get('M3', []) if lab == 'VDD' and b[2] - b[0] > 50)
assert vdd, 'no full-width M3 VDD line in the dump'
build_ws.ARR_DY = round(-0.30 - vdd[0][1], 4)
L = build_ws.build(cores, pers)
xL, yB, xR, yT = L.prb
W, H = round(xR - xL, 3), round(yT - yB, 3)
print('ARR_DY %.4f | prBoundary %.3f x %.3f um' % (build_ws.ARR_DY, W, H))

# ---- shapes outside the prBoundary (the 88.19 um bbox): LEF SIZE = prBoundary, so report the overhang
LAYS = ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7']
S = placed_shapes(L, LAYS)
if S:
    bx0 = min(s[1][0] for s in S); by0 = min(s[1][1] for s in S)
    bx1 = max(s[1][2] for s in S); by1 = max(s[1][3] for s in S)
    print('metal bbox %.3f x %.3f | overhang L %.3f R %.3f B %.3f T %.3f um'
          % (bx1 - bx0, by1 - by0, xL - bx0, bx1 - xR, yB - by0, by1 - yT))
    for side, cond in (('left', lambda b: b[0] < xL - 1e-3), ('right', lambda b: b[2] > xR + 1e-3),
                       ('bottom', lambda b: b[1] < yB - 1e-3), ('top', lambda b: b[3] > yT + 1e-3)):
        out = [s for s in S if cond(s[1])]
        if out:
            print('  %d shapes stick out on the %s, e.g. %s' % (len(out), side, out[:3]))
if (W, H) != (87.8, 123.0):
    print('WARNING: SIZE %.3f x %.3f differs from floorplan.tcl / make_lib_v8.py / ppa_v8.py (87.8 x 123.0)' % (W, H))

# ---- M7 OBS limit: above the M6 VDD / VSS strap pins (+0.5 um stripe overhang + gap)
st = [b for n, d, lay, b in L.pins if n in ('VDD', 'VSS') and lay == 'M6']
assert st, 'no M6 VDD/VSS strap pins'
sy0, sy1 = min(b[1] for b in st), max(b[3] for b in st)
if sy0 - yB > yT - sy1:
    sys.exit('straps are at the top of the macro (y %.2f..%.2f): flip the limit below' % (sy0, sy1))
m7lim = (xL, sy1 + 0.5 + a.gap, xR, yT)
print('M6 straps y %.3f..%.3f (LEF %.3f..%.3f) -> M7 OBS LEF y %.3f..%.3f'
      % (sy0, sy1, sy0 - yB, sy1 - yB, m7lim[1] - yB, H))

os.makedirs('../out', exist_ok=True)
M16 = LAYS[:6]
rep = lef.write('../out/ws_macro_m7.lef', [(L, 'ws_macro', M16 + ['M7'], {'M7': m7lim})])
print('wrote ../out/ws_macro_m7.lef: %s %.3f x %.3f pins %d' % rep[0])

# ---- splice into Ana's mac_v8.lef
if not os.path.isfile(a.lef):
    sys.exit('%s not found: give --lef (Ana\'s pd_v8/mac_v8.lef)' % a.lef)
old = open(a.lef).read()
new_blk = re.search(r'^MACRO ws_macro\n.*?^END ws_macro\n', open('../out/ws_macro_m7.lef').read(), re.S | re.M).group(0)
pat = re.compile(r'^MACRO ws_macro\n.*?^END ws_macro\n', re.S | re.M)
assert len(pat.findall(old)) == 1, 'ws_macro block not found exactly once in %s' % a.lef
ob = pat.search(old).group(0)
pin_set = lambda t: sorted(re.findall(r'^  PIN (\S+)', t, re.M))
po, pn = pin_set(ob), pin_set(new_blk)
if po != pn:
    print('WARNING: pin names differ: only old %s | only new %s' % (sorted(set(po) - set(pn)), sorted(set(pn) - set(po))))
print('old SIZE %s | new SIZE %s' % (re.search(r'SIZE (.*) ;', ob).group(1), re.search(r'SIZE (.*) ;', new_blk).group(1)))
open('../out/mac_v8_wsm7.lef', 'w').write(pat.sub(lambda m: new_blk, old))
print('wrote ../out/mac_v8_wsm7.lef -> copy it to <apr flow>/pd_v8/mac_v8.lef (keep a backup of the old one)')
