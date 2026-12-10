"""ws_macro: Weight SRAM 32 x 16 (fbc8t mosaic) + periphery.
Row drivers on the left in two lanes (even rows inner, odd rows outer), each row = cutb_driver | wl_buffer abutted.
Column periphery below: precharge, PUF pull-down, write drivers (two staggered rows), sense amps (two staggered rows).
Array orientation (fbc8t): BL = left M2 line (x 0.60-0.70), BLB = right (2.575-2.675); WL = upper M3 line
(y 2.05-2.15), CUTB = middle (1.335-1.435) - checked against the fbc8t terminals at run time."""
from geom import Lay, snap
from access import m3_via, m2_via, pad, via56_array

ISVDD, ISVSS = -1.3, -2.0         # inner spines (between lane 0 and the array)
OSVSS, OSVDD = -24.6, -25.3       # outer spines (left of lane 1)
SW = 0.30
ARR_DY = 0.0      # Alex: y offset of the array instance, set by gen_ws.py (row 0 bottom must land on y = 0)


def build(cores, pers):
    L = Lay('ws_macro')
    core = cores['ws']
    wlb, cutb = pers['wl_buffer'], pers['cutb_driver']
    pre, puf, sa, wd = pers['bl_precharge'], pers['puf_pulldown'], pers['sense_amp'], pers['write_driver']
    L.inst('XARR', core, 0.0, ARR_DY, {'VDD': 'VDD', 'VSS': 'VSS'})
    L.core_map = {'WL': 'wl', 'CUTB': 'cutb', 'BL': 'bl', 'BLB': 'blb', 'VDD': 'VDD', 'VSS': 'VSS'}

    xL, xR = -32.6, 55.2
    yT, yB = 88.2, -34.8
    rails = []      # (net, y, x0, x1, spine x)
    spines = []     # (net, x, y0, y1)

    # ------------------------------------------------ row drivers
    lane = {0: (-7.775, -11.705), 1: (-18.715, -22.645)}      # cutb origin (inner), wl origin (outer)
    for r in range(32):
        y0 = snap(2.68 * r + 0.10)
        oc, ow = lane[r % 2]
        C = L.inst('XWCUT%d' % r, cutb, oc, y0, {'FBCUT': 'ws_fbcut<%d>' % r, 'CUTB': 'cutb<%d>' % r,
                                                'VDD': 'VDD', 'VSS': 'VSS'})
        W = L.inst('XWWLD%d' % r, wlb, ow, y0, {'IN': 'ws_wl<%d>' % r, 'WL': 'wl<%d>' % r, 'VDD': 'VDD', 'VSS': 'VSS'})
        # (array line centre, via height): the WL via sits 0.04 low so its pad stays 0.1 from the segment top
        for inst, pn, net, yt, yv in ((W, 'WL', 'wl<%d>' % r, snap(2.10 + 2.68 * r), snap(y0 + 1.96)),
                                      (C, 'CUTB', 'cutb<%d>' % r, snap(1.385 + 2.68 * r), snap(1.385 + 2.68 * r))):
            x = m3_via(L, inst, pn, yv, net)
            L.hline('M4', x - 0.09, -0.41, yv, 0.12, net)
            L.rect('M3', (-0.59, yt - 0.05, 0.05, yt + 0.05), net)      # array row line extended left
            L.via('34', -0.5, yv, net)
        n = 'ws_wl<%d>' % r              # outer cell input on M4
        x, y = m2_via(L, W, 'IN', -0.735, n)
        L.hline('M4', xL, x + 0.09, y, 0.12, n)
        L.pin(n, 'input', 'M4', (xL, y - 0.06, xL + 0.30, y + 0.06))
        n = 'ws_fbcut<%d>' % r           # inner cell input on M6
        x, y = m2_via(L, C, 'FBCUT', -0.735, n)
        pad(L, 'M4', x, y, 'v', n); L.via('45', x, y, n); pad(L, 'M5', x, y, 'v', n); L.via('56', x, y, n)
        L.hline('M6', xL, x + 0.09, y, 0.12, n)
        L.pin(n, 'input', 'M6', (xL, y - 0.06, xL + 0.30, y + 0.06))
        # VDD rails of wl_buffer (2.51) and cutb (2.79) meet at the abutment: one M1 block joins them
        bx = C.prb()[0]
        L.rect('M1', (bx - 0.10, y0 + 2.41, bx + 0.10, y0 + 2.89), 'VDD')
        if r % 2 == 0:      # lane 0: rails to the inner spines (right)
            rails.append(('VSS', snap(y0 + 0.22), C.prb()[2], ISVSS + SW / 2, ISVSS))
            rails.append(('VDD', snap(y0 + 2.79), C.prb()[2], ISVDD + SW / 2, ISVDD))
        else:               # lane 1: rails to the outer spines (left)
            rails.append(('VSS', snap(y0 + 0.22), W.prb()[0], OSVSS - SW / 2, OSVSS))
            rails.append(('VDD', snap(y0 + 2.51), W.prb()[0], OSVDD - SW / 2, OSVDD))

    # array power: VDD line (M3, y -0.3..-0.2) and row-0 VSS rail (M3, y 0..0.1) extended left over all spines
    L.rect('M3', (OSVDD - 0.09, -0.30, 0.05, -0.20), 'VDD')      # ends flush with the via2 pad on the spine
    L.rect('M3', (OSVSS - 0.09, 0.00, 0.05, 0.10), 'VSS')
    for x in (ISVDD, OSVDD):
        L.via('23', x, -0.25, 'VDD')
    for x in (ISVSS, OSVSS):
        L.via('23', x, 0.05, 'VSS')
    # top bars joining inner and outer spines
    for net, yb in (('VSS', 87.0), ('VDD', 87.7)):
        L.rect('M1', (OSVDD - SW / 2, yb - 0.15, ISVDD + SW / 2, yb + 0.15), net)
        for x in ((ISVSS, OSVSS) if net == 'VSS' else (ISVDD, OSVDD)):
            L.via('12', x, yb, net)
    spines.append(('VDD', ISVDD, -0.45, 87.85))
    spines.append(('VSS', ISVSS, -0.45, 87.85))

    # ------------------------------------------------ column periphery (below the array)
    yP, yU = -4.60, -7.86
    yWr = {0: -13.68, 1: -19.50}
    ySr = {0: -25.50, 1: -31.50}
    taps = {'preb': [], 'peval': [], 'we0': [], 'we1': [], 'sae0': [], 'sae1': []}
    rowcells = {'P': [], 'U': [], 'W0': [], 'W1': [], 'S0': [], 'S1': []}
    low = {}
    for c in range(16):
        X = snap(3.325 * c)
        p = c % 2
        bl, blb = 'bl<%d>' % c, 'blb<%d>' % c
        xbl, xblb = snap(X + 0.65), snap(X + 2.625)
        # bitlines leave the array on M2 (bottom edge y = 0): down to -0.9, up to M5
        for x, n in ((xbl, bl), (xblb, blb)):
            L.rect('M2', (x - 0.05, -0.99, x + 0.05, 0.05), n)
            L.via('23', x, -0.9, n); pad(L, 'M3', x, -0.9, 'd', n)
            L.via('34', x, -0.9, n); pad(L, 'M4', x, -0.9, 'v', n)
            L.via('45', x, -0.9, n)
        P = L.inst('XWPRE%d' % c, pre, xbl, yP, {'BL': bl, 'BLB': blb, 'PRE_B': 'preb', 'VDD': 'VDD', 'VSS': 'VSS'})
        U = L.inst('XWPUF%d' % c, puf, xbl, yU, {'BL': bl, 'BLB': blb, 'PEVAL': 'peval', 'VDD': 'VDD', 'VSS': 'VSS'})
        W = L.inst('XWWD%d' % c, wd, X - 0.18, yWr[p], {'BL': bl, 'BLB': blb, 'DIN': 'm_wdata<%d>' % c, 'WE': 'we',
                                                        'VDD': 'VDD', 'VSS': 'VSS'})
        S = L.inst('XWSA%d' % c, sa, X + 1.5, ySr[p], {'BL': bl, 'BLB': blb, 'SAE': 'sae', 'DOUT': 'ws_sensed<%d>' % c,
                                                       'DOUTB': 'doutb<%d>' % c, 'VDD': 'VDD', 'VSS': 'VSS'})
        rowcells['P'].append(P); rowcells['U'].append(U); rowcells['W%d' % p].append(W); rowcells['S%d' % p].append(S)
        # precharge
        y = snap(yP + 1.30); x = m3_via(L, P, 'BL', y, bl); assert abs(x - xbl) < 1e-6
        pad(L, 'M4', x, y, 'v', bl); L.via('45', x, y, bl)
        y = snap(yP + 2.40); x = m3_via(L, P, 'BLB', y, blb)
        L.hline('M4', x - 0.09, xblb + 0.09, y, 0.12, blb); L.via('45', xblb, y, blb)
        x, y = m2_via(L, P, 'PRE_B', -0.735, 'preb')
        pad(L, 'M4', x, y, 'v', 'preb'); L.via('45', x, y, 'preb'); pad(L, 'M5', x, y, 'v', 'preb'); L.via('56', x, y, 'preb')
        taps['preb'].append((x, y))
        # PUF pull-down
        y = snap(yU + 0.60); x = m3_via(L, U, 'BL', y, bl); assert abs(x - xbl) < 1e-6
        pad(L, 'M4', x, y, 'v', bl); L.via('45', x, y, bl)
        x = m3_via(L, U, 'BLB', y, blb)
        L.hline('M4', x - 0.09, xblb + 0.09, y, 0.12, blb); L.via('45', xblb, y, blb)
        x, y = m2_via(L, U, 'PEVAL', -0.70, 'peval')
        pad(L, 'M4', x, y, 'v', 'peval'); L.via('45', x, y, 'peval'); pad(L, 'M5', x, y, 'v', 'peval'); L.via('56', x, y, 'peval')
        taps['peval'].append((x, y))
        # write driver
        yw = yWr[p]
        y = snap(yw + 1.2); x = m3_via(L, W, 'BL', y, bl); assert abs(x - xbl) < 1e-6
        pad(L, 'M4', x, y, 'v', bl); L.via('45', x, y, bl)
        y = snap(yw + 3.5); x = m3_via(L, W, 'BLB', y, blb)
        L.hline('M4', x - 0.09, xblb + 0.09, y, 0.12, blb); L.via('45', xblb, y, blb)
        n = 'm_wdata<%d>' % c
        x, y = m2_via(L, W, 'DIN', 0.26, n)
        pad(L, 'M4', x, y, 'v', n); L.via('45', x, y, n)
        L.vline('M5', x, yB, y + 0.09, 0.14, n)
        L.pin(n, 'input', 'M5', (x - 0.07, yB, x + 0.07, yB + 0.30))
        x, y = m2_via(L, W, 'WE', 1.35, 'we')
        pad(L, 'M4', x, y, 'v', 'we'); L.via('45', x, y, 'we'); pad(L, 'M5', x, y, 'v', 'we'); L.via('56', x, y, 'we')
        taps['we%d' % p].append((x, y))
        # sense amp
        ys = ySr[p]
        x, y = m2_via(L, S, 'BL', -0.85, bl); assert abs(x - xbl) < 1e-6
        pad(L, 'M4', x, y, 'v', bl); L.via('45', x, y, bl); low[bl] = (xbl, y)
        x, y = m2_via(L, S, 'BLB', -0.45, blb)
        L.hline('M4', x - 0.09, xblb + 0.09, y, 0.12, blb); L.via('45', xblb, y, blb); low[blb] = (xblb, y)
        x, y = m2_via(L, S, 'SAE', 2.75, 'sae')
        pad(L, 'M4', x, y, 'v', 'sae'); L.via('45', x, y, 'sae'); pad(L, 'M5', x, y, 'v', 'sae'); L.via('56', x, y, 'sae')
        taps['sae%d' % p].append((x, y))
        n = 'ws_sensed<%d>' % c
        y = snap(ys + 4.2); x = m3_via(L, S, 'DOUT', y, n)
        xd = snap(X + 1.75)
        L.hline('M4', xd - 0.09, x + 0.09, y, 0.12, n); L.via('45', xd, y, n)
        L.vline('M5', xd, yB, y + 0.09, 0.14, n)
        L.pin(n, 'output', 'M5', (xd - 0.07, yB, xd + 0.07, yB + 0.30))
    for n, (x, y) in low.items():
        L.vline('M5', x, y - 0.09, -0.81, 0.14, n)

    # ------------------------------------------------ control drivers (left of the outer spines)
    ocx, owx = -26.2 - 4.975, -26.2 - 2.895
    D = [L.inst('XWPRED', cutb, ocx, yP, {'FBCUT': 'ws_pre', 'CUTB': 'preb', 'VDD': 'VDD', 'VSS': 'VSS'}),
         L.inst('XWPEVB', wlb, owx, yU, {'IN': 'puf_eval', 'WL': 'peval', 'VDD': 'VDD', 'VSS': 'VSS'}),
         L.inst('XWWEB', wlb, owx, yWr[0], {'IN': 'ws_wdrv_en', 'WL': 'we', 'VDD': 'VDD', 'VSS': 'VSS'}),
         L.inst('XWSAEB', wlb, owx, ySr[0] + 1.97, {'IN': 'ws_sae', 'WL': 'sae', 'VDD': 'VDD', 'VSS': 'VSS'})]
    spec = [(D[0], 'CUTB', 'preb', ['preb'], 'FBCUT', 'ws_pre'),
            (D[1], 'WL', 'peval', ['peval'], 'IN', 'puf_eval'),
            (D[2], 'WL', 'we', ['we0', 'we1'], 'IN', 'ws_wdrv_en'),
            (D[3], 'WL', 'sae', ['sae0', 'sae1'], 'IN', 'ws_sae')]
    for d, opin, net, lines, inpin, pinnet in spec:
        y = taps[lines[0]][0][1]
        x = m3_via(L, d, opin, y, net)
        pad(L, 'M4', x, y, 'v', net); L.via('45', x, y, net); pad(L, 'M5', x, y, 'v', net); L.via('56', x, y, net)
        L.hline('M6', x - 0.09, max(t[0] for t in taps[lines[0]]) + 0.09, y, 0.12, net)
        if len(lines) == 2:
            y2 = taps[lines[1]][0][1]
            L.vline('M5', x, y2 - 0.09, y + 0.09, 0.14, net)
            L.via('56', x, y2, net)
            L.hline('M6', x - 0.09, max(t[0] for t in taps[lines[1]]) + 0.09, y2, 0.12, net)
        xi, yi = m2_via(L, d, inpin, -0.735, pinnet)
        L.hline('M4', xL, xi + 0.09, yi, 0.12, pinnet)
        L.pin(pinnet, 'input', 'M4', (xL, yi - 0.06, xL + 0.30, yi + 0.06))
        rails.append(('VSS', snap(d.y + 0.22), d.prb()[2], OSVSS + SW / 2, OSVSS))
        rails.append(('VDD', snap(d.y + d.cell.prb[3]), d.prb()[2], OSVDD + SW / 2, OSVDD))

    # ------------------------------------------------ column rows: rails joined, to the outer spines
    for key, cells in rowcells.items():
        top = cells[0].cell.prb[3]
        for net, yr in (('VSS', snap(cells[0].y + 0.22)), ('VDD', snap(cells[0].y + top))):
            for a, b in zip(cells[:-1], cells[1:]):
                L.rect('M1', (a.prb()[2] - 0.05, yr - 0.10, b.prb()[0] + 0.05, yr + 0.10), net)
            sx = OSVSS if net == 'VSS' else OSVDD
            rails.append((net, yr, cells[0].prb()[0], sx - SW / 2, sx))

    # ------------------------------------------------ power: rails onto spines, straps at the bottom
    yVDDs, yVSSs = -32.5, -33.9
    spines.append(('VDD', OSVDD, yVDDs - 0.15, 87.85))
    spines.append(('VSS', OSVSS, yVSSs - 0.15, 87.85))
    power(L, rails, spines, [('VDD', OSVDD, yVDDs), ('VSS', OSVSS, yVSSs)], xL, xR)
    L.prb = (xL, yB, xR, yT)
    return L


def power(L, rails, spines, straps, xL, xR):
    done = []
    for net, y, x0, x1, sx in rails:
        L.rect('M1', (min(x0, x1), y - 0.10, max(x0, x1), y + 0.10), net)
        if not any(d[0] == sx and abs(d[1] - y) < 0.25 for d in done):
            L.via('12', sx, y, net)
            done.append((sx, y))
    by = {}
    for net, y, x0, x1, sx in rails:
        by.setdefault((net, sx), set()).add(y)
    for (net, sx), ys in by.items():
        ys = sorted(ys)
        for a, b in zip(ys[:-1], ys[1:]):
            if b - a < 0.45:
                L.rect('M1', (sx - SW / 2, a - 0.10, sx + SW / 2, b + 0.10), net)
    for net, x, y0, y1 in spines:
        L.vline('M2', x, y0, y1, SW, net)
    for net, x, y in straps:
        L.via('23', x, y, net); pad(L, 'M3', x, y, 'v', net)
        L.via('34', x, y, net); pad(L, 'M4', x, y, 'v', net)
        L.via('45', x, y, net)
        via56_array(L, x, y, net)
        L.pin(net, 'inputOutput', 'M6', (xL + 0.3, y - 0.5, xR - 0.3, y + 0.5))
