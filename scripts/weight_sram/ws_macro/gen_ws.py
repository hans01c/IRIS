"""gen_ws.py - ws_macro only version of Ana's 2_macros/mb/gen.py (ana 63c0af2).
Put this file and build_ws_alex.py in 2_macros/mb/ next to gen.py. Needs ../data/mac_dump.txt from macDump()
(mdCores may hold only the "ws" entry) and tech_local.py (rule numbers, from Ana, stays on UG).
Writes ../out/mac_build_ws.il. In CIW after load(): wsBuild()"""
import os, sys
sys.path.insert(0, '.')
from dump import parse
from geom import check
import build_ws_alex as build_ws, emit
from opens import opens
from jogs import jogs

cores, pers, vias, rules = parse('../data/mac_dump.txt')
assert 'ws' in cores, 'mac_dump.txt has no ws core (weight_sram_array not found?)'
# ---- Alex 12/10: the array now has its prBoundary (origin at its lower-left) with the bottom VDD M3
# inside it, so row 0 no longer starts at y = 0. build_ws.py assumes (array coordinates): VDD M3 line
# y -0.30..-0.20, row-0 VSS M3 rail y 0.00..0.10, row r WL at 2.10 + 2.68 r. Find the bottom VDD line
# in the dump and shift the array instance so that it lands on y = -0.30 again.
core = cores['ws']
from geom import cell_nets
cn = cell_nets(core)              # M3 shapes with the net they are connected to (same as the checker)
vdd = sorted(b for b, lab in cn.get('M3', []) if lab == 'VDD' and b[2] - b[0] > 50)
if not vdd:
    print('M3 near the bottom of the array:', sorted((b, lab) for b, lab in cn.get('M3', []) if b[1] < 1.0))
assert vdd, 'no full-width M3 VDD line in the dump'
dy = round(-0.30 - vdd[0][1], 4)
vss_y = vdd[0][1] + 0.30          # expected row-0 VSS rail bottom, array coordinates
# the rail comes from the mosaic: one segment per cell (3.325 um), so add up the x coverage
vss = [b for b in core.shapes.get('M3', []) if abs(b[1] - vss_y) < 0.006]
cover = sum(b[2] - b[0] for b in vss)
if cover < 50:
    ys = sorted(set((round(b[1], 3), round(b[3], 3)) for b in core.shapes.get('M3', []) if b[1] < 1.0))
    print('M3 y ranges below y = 1.0 in the array (y0, y1):', ys)
    vss = []
print('array: bottom VDD M3 %s -> ARR_DY = %.4f ; row-0 VSS M3 at y %.3f: %s (%d segments, %.2f um)' % (vdd[0], dy, vss_y, 'found' if vss else 'NOT FOUND', len(vss), cover))
assert vss, 'row-0 VSS rail not where expected: send the M3 shapes near the bottom of the array'
build_ws.ARR_DY = dy
L = build_ws.build(cores, pers)
e = check(L, verbose=True, limit=10)
bad = len(e) + len(jogs(L, verbose=True))
opens(L)
assert bad == 0, '%d check errors: mac_build_ws.il NOT written' % bad
os.makedirs('../out', exist_ok=True)
emit.write('../out/mac_build_ws.il', [L])
# macBuildAll() in emit's TAIL also calls the dm / da procedures, which are not in this file.
# wsBuild() below runs only the WS part (same fbc8t orientation check as macBuildAll).
with open('../out/mac_build_ws.il', 'a') as f:
    f.write(r'''
procedure(wsBuild()
  let((r o ok wsmap)
    mbWarn = 0
    foreach(cv dbGetOpenCellViews() when(and(cv~>libName == mbLib cv~>cellName == "ws_macro") errset(dbPurge(cv))))
    unless(ddGetObj(mbLib) error("mac: library %s not found\n" mbLib))
    mbSetup()
    o = mbWsOrient()
    ok = t
    wsmap = mbMap_ws_macro
    foreach(e o
      cond(
        (and(car(e) == "WL" cadr(e) == "M3") when(abs(nth(3 e) - 2.10) > 0.2 ok = nil))
        (and(car(e) == "CUTB" cadr(e) == "M3") when(abs(nth(3 e) - 1.385) > 0.2 ok = nil))
        (and(car(e) == "BL" cadr(e) == "M2")
           when(abs(nth(2 e) - 2.625) < 0.2
             printf("mac: fbc8t BL is the right M2 line: BL / BLB swapped in the schematic\n")
             wsmap = list(list("WL" "wl") list("CUTB" "cutb") list("BL" "blb") list("BLB" "bl") list("VDD" "VDD") list("VSS" "VSS"))))))
    printf("mac: fbc8t pins %L\n" o)
    unless(ok error("mac: fbc8t WL / CUTB not where build_ws.py expects them - ws_macro not built\n"))
    r = mbLay_ws_macro()
    printf("ws_macro layout: instances %d, shapes %d, vias %d, pins %d, size %.3f x %.3f um\n" nth(0 r) nth(1 r) nth(2 r) nth(3 r) nth(4 r) nth(5 r))
    r = mbSch_ws_macro(wsmap)
    printf("ws_macro schematic: instances %d, wires %d, check %L\n" nth(0 r) nth(1 r) nth(2 r))
    printf("mac: warnings %d. Next: Calibre DRC / LVS on %s ws_macro\n" mbWarn mbLib)
    t))
''')
print('wrote ../out/mac_build_ws.il ; CIW: load it, then wsBuild()')
