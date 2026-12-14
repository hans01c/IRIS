import os, sys
sys.path.insert(0, '.')
from dump import parse
from geom import check
import build_dm, build_ws, build_da, emit
from opens import opens
from jogs import jogs
cores, pers, vias, rules = parse('../data/mac_dump.txt')
dcores, _, _, _ = parse('../data/mac_dump_da.txt')
lays = [build_dm.build(cores, pers), build_ws.build(cores, pers), build_da.build(dcores['da'], pers)]
bad = 0
for L in lays:
    e = check(L, verbose=True, limit=10)
    bad += len(e) + len(jogs(L, verbose=True))
    opens(L)
assert bad == 0
os.makedirs('../out', exist_ok=True)
emit.write('../out/mac_build.il', lays)
