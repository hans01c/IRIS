import os, sys
sys.path.insert(0, '.')
from dump import parse
import build_dm, build_ws, build_da, lef
cores, pers, vias, rules = parse('../data/mac_dump.txt')
dcores, _, _, _ = parse('../data/mac_dump_da.txt')
dm, ws, da = build_dm.build(cores, pers), build_ws.build(cores, pers), build_da.build(dcores['da'], pers)
M16 = ['M1', 'M2', 'M3', 'M4', 'M5', 'M6']


def m7_blocks(path, join=1.2, bloat=0.2):
    """dagm_macro M7 (mac_dump_m7.txt): shapes grouped into row clusters (gaps < join merged), one box per
    cluster, grown by bloat so a router wire keeps one empty track from the DOUT lines"""
    S = []
    for l in open(path):
        p = l.split()
        if p[0] == 'SHAPE' and p[1] == 'M7':
            S.append(tuple(map(float, p[3:7])))
    S.sort(key=lambda b: b[1])
    cl = []
    for b in S:
        if cl and b[1] <= cl[-1][3] + join:
            c = cl[-1]
            cl[-1] = (min(c[0], b[0]), min(c[1], b[1]), max(c[2], b[2]), max(c[3], b[3]))
        else:
            cl.append(b)
    return [(c[0] - bloat, c[1] - bloat, c[2] + bloat, c[3] + bloat) for c in cl], len(S)


M7B, nm7 = m7_blocks('../data/mac_dump_m7.txt')
os.makedirs('../out', exist_ok=True)
rep = lef.write('../out/mac_v8.lef', [
    (ws, 'ws_macro', M16, None),
    (dm, 'dm_macro', M16, None),
    (da, 'da_macro', M16 + ['M7'], None, {'M7': M7B}),
])
for r in rep: print('%-9s %8.3f x %8.3f  pins %d' % r)
print('M7 shapes %d -> OBS blocks %d' % (nm7, len(M7B)))
print('da prb', da.prb)
