"""dm_macro: DOMEM 16 x 16 array + periphery (row drivers left, column periphery on top)."""
from geom import Lay, snap
from access import m3_via, m2_via, pad, seg_of, via56_array

SVDD, SVSS, SW = -5.55, -6.25, 0.30       # power spines (M2) between the row drivers and the array


def build(cores, pers):
    L = Lay('dm_macro')
    core = cores['dm']
    wlb, cutb = pers['wl_buffer'], pers['cutb_driver']
    pre, sa, wd = pers['bl_precharge'], pers['sense_amp'], pers['write_driver']

    conn = {'VDD': 'VDD', 'VSS': 'VSS'}
    for r in range(16):
        conn['WL_A<%d>' % r] = 'wwl<%d>' % r
        conn['WL_B<%d>' % r] = 'rwl<%d>' % r
    for c in range(16):
        conn['BL_A<%d>' % c] = 'bla<%d>' % c
        conn['BLB_A<%d>' % c] = 'blba<%d>' % c
        conn['BL_B<%d>' % c] = 'blr<%d>' % c
        conn['BLB_B<%d>' % c] = 'blbr<%d>' % c
    L.inst('XARR', core, 0.0, 0.0, conn)
    L.core_map = {'WL_A': 'wwl', 'WL_B': 'rwl', 'BL_A': 'bla', 'BLB_A': 'blba', 'BL_B': 'blr', 'BLB_B': 'blbr',
                  'VDD': 'VDD', 'VSS': 'VSS'}

    xL, xR, yB = -15.2, 102.2, -0.2
    yP, yS, yW = 72.86, 76.64, 82.64
    yVDDs, yVSSs = 88.9, 90.3            # M6 power straps (centres, 1.0 tall)
    yT = 91.2
    rails = []                            # (net, y, x0, x1) M1 rails to the spines
    land = []                             # via1 on a spine: (net, y)

    # ------------------------------------------------ row drivers: per row WWL (A) | RWL (B), abutted
    oA, oB = -13.825, -9.895
    for r in range(16):
        y0 = snap(4.475 * r + 0.21)
        A = L.inst('XWWD%d' % r, wlb, oA, y0, {'IN': 'dm_wwl<%d>' % r, 'WL': 'wwl<%d>' % r, 'VDD': 'VDD', 'VSS': 'VSS'})
        B = L.inst('XRWD%d' % r, wlb, oB, y0, {'IN': 'dm_rwl<%d>' % r, 'WL': 'rwl<%d>' % r, 'VDD': 'VDD', 'VSS': 'VSS'})
        yA, yb = snap(2.24 + 4.475 * r), snap(0.88 + 4.475 * r)
        # vias kept >= 0.1 from the WL segment ends (G.4 small jog); the M4 piece covers via pad and array line
        yv = snap(y0 + 1.96)
        x = m3_via(L, A, 'WL', yv, 'wwl<%d>' % r)
        L.rect('M4', (x - 0.09, yv - 0.09, -4.4, yA + 0.14), 'wwl<%d>' % r)
        yv = snap(y0 + 0.73)
        x = m3_via(L, B, 'WL', yv, 'rwl<%d>' % r)
        L.rect('M4', (x - 0.09, yb - 0.14, -4.4, yv + 0.09), 'rwl<%d>' % r)
        # inputs: A on M4, B on M6, both to the left edge
        x, y = m2_via(L, A, 'IN', -0.735, 'dm_wwl<%d>' % r)
        L.hline('M4', xL, x + 0.09, y, 0.12, 'dm_wwl<%d>' % r)
        L.pin('dm_wwl<%d>' % r, 'input', 'M4', (xL, y - 0.06, xL + 0.30, y + 0.06))
        x, y = m2_via(L, B, 'IN', -0.735, 'dm_rwl<%d>' % r)
        pad(L, 'M4', x, y, 'v', 'dm_rwl<%d>' % r)
        L.via('45', x, y, 'dm_rwl<%d>' % r)
        pad(L, 'M5', x, y, 'v', 'dm_rwl<%d>' % r)
        L.via('56', x, y, 'dm_rwl<%d>' % r)
        L.hline('M6', xL, x + 0.09, y, 0.12, 'dm_rwl<%d>' % r)
        L.pin('dm_rwl<%d>' % r, 'input', 'M6', (xL, y - 0.06, xL + 0.30, y + 0.06))
        # rails of the pair to the spines (right side)
        rails.append(('VSS', snap(y0 + 0.22), B.prb()[2], SVSS + SW / 2))
        rails.append(('VDD', snap(y0 + 2.51), B.prb()[2], SVDD + SW / 2))
        # array power rails (M4, left end at x = -4.5) to the spines
        ys, yd = snap(1.505 + 4.475 * r), snap(4.285 + 4.475 * r)
        L.rect('M4', (SVSS - 0.09, ys - 0.14, -4.4, ys + 0.14), 'VSS')
        L.via('34', SVSS, ys, 'VSS'); pad(L, 'M3', SVSS, ys, 'v', 'VSS'); L.via('23', SVSS, ys, 'VSS')
        L.rect('M4', (SVDD - 0.09, yd - 0.14, -4.4, yd + 0.14), 'VDD')
        L.via('34', SVDD, yd, 'VDD'); pad(L, 'M3', SVDD, yd, 'v', 'VDD'); L.via('23', SVDD, yd, 'VDD')

    # ------------------------------------------------ column periphery on top
    taps = {'preb': [], 'sae': [], 'we': []}
    tops = {}
    rowcells = {'P': [], 'S': [], 'W': []}
    for c in range(16):
        X = snap(6.58 * c)
        P = L.inst('XDPRE%d' % c, pre, X - 2.5, yP, {'BL': 'blr<%d>' % c, 'BLB': 'blbr<%d>' % c, 'PRE_B': 'preb',
                                                    'VDD': 'VDD', 'VSS': 'VSS'})
        S = L.inst('XDSA%d' % c, sa, X - 1.65, yS, {'BL': 'blr<%d>' % c, 'BLB': 'blbr<%d>' % c, 'SAE': 'sae',
                                                  'DOUT': 'dm_sensed<%d>' % c, 'DOUTB': 'doutb<%d>' % c,
                                                  'VDD': 'VDD', 'VSS': 'VSS'})
        W = L.inst('XDWD%d' % c, wd, X - 2.83, yW, {'BL': 'bla<%d>' % c, 'BLB': 'blba<%d>' % c, 'DIN': 'm_wdata<%d>' % c,
                                                   'WE': 'we', 'VDD': 'VDD', 'VSS': 'VSS'})
        rowcells['P'].append(P); rowcells['S'].append(S); rowcells['W'].append(W)
        blr, blbr, bla, blba = 'blr<%d>' % c, 'blbr<%d>' % c, 'bla<%d>' % c, 'blba<%d>' % c
        # precharge
        y = snap(yP + 1.30); x = m3_via(L, P, 'BL', y, blr); assert abs(x - (X - 2.5)) < 1e-6
        pad(L, 'M4', x, y, 'v', blr); L.via('45', x, y, blr)
        y = snap(yP + 2.40); x = m3_via(L, P, 'BLB', y, blbr)
        L.hline('M4', x - 0.09, X - 1.0 + 0.09, y, 0.12, blbr); L.via('45', X - 1.0, y, blbr)
        x, y = m2_via(L, P, 'PRE_B', -0.735, 'preb')
        pad(L, 'M4', x, y, 'v', 'preb'); L.via('45', x, y, 'preb'); pad(L, 'M5', x, y, 'v', 'preb'); L.via('56', x, y, 'preb')
        taps['preb'].append((x, y))
        # sense amp
        x, y = m2_via(L, S, 'BL', -0.85, blr); assert abs(x - (X - 2.5)) < 1e-6
        pad(L, 'M4', x, y, 'v', blr); L.via('45', x, y, blr); tops[blr] = (X - 2.5, y)
        x, y = m2_via(L, S, 'BLB', -0.45, blbr)
        L.hline('M4', x - 0.09, X - 1.0 + 0.09, y, 0.12, blbr); L.via('45', X - 1.0, y, blbr); tops[blbr] = (X - 1.0, y)
        x, y = m2_via(L, S, 'SAE', -0.65, 'sae')
        pad(L, 'M4', x, y, 'v', 'sae'); L.via('45', x, y, 'sae'); pad(L, 'M5', x, y, 'v', 'sae'); L.via('56', x, y, 'sae')
        taps['sae'].append((x, y))
        n = 'dm_sensed<%d>' % c
        y = snap(yS + 3.0); x = m3_via(L, S, 'DOUT', y, n)
        pad(L, 'M4', x, y, 'v', n); L.via('45', x, y, n)
        L.vline('M5', x, y - 0.09, yT, 0.14, n)
        L.pin(n, 'output', 'M5', (x - 0.07, yT - 0.30, x + 0.07, yT))
        # write driver
        y = snap(yW + 1.2); x = m3_via(L, W, 'BL', y, bla); assert abs(x - (X - 2.0)) < 1e-6
        pad(L, 'M4', x, y, 'v', bla); L.via('45', x, y, bla); tops[bla] = (X - 2.0, y)
        y = snap(yW + 3.5); x = m3_via(L, W, 'BLB', y, blba)
        L.hline('M4', x - 0.09, X + 1.3 + 0.09, y, 0.12, blba); L.via('45', X + 1.3, y, blba); tops[blba] = (X + 1.3, y)
        n = 'm_wdata<%d>' % c
        x, y = m2_via(L, W, 'DIN', -0.85, n)
        pad(L, 'M4', x, y, 'v', n); L.via('45', x, y, n)
        L.vline('M5', x, y - 0.09, yT, 0.14, n)
        L.pin(n, 'input', 'M5', (x - 0.07, yT - 0.30, x + 0.07, yT))
        x, y = m2_via(L, W, 'WE', -0.45, 'we')
        pad(L, 'M4', x, y, 'v', 'we'); L.via('45', x, y, 'we'); pad(L, 'M5', x, y, 'v', 'we'); L.via('56', x, y, 'we')
        taps['we'].append((x, y))
    # bitlines: array pins (M5, top edge 71.88) extended up to their highest tap
    for nm, (x, ytap) in tops.items():
        L.vline('M5', x, 71.58, ytap + 0.09, 0.14, nm)

    # ------------------------------------------------ control drivers (left of the spines)
    PREd = L.inst('XDPRED', cutb, -7.4 - 4.975, yP, {'FBCUT': 'dm_pre', 'CUTB': 'preb', 'VDD': 'VDD', 'VSS': 'VSS'})
    SAEd = L.inst('XDSAEB', wlb, -7.4 - 2.895, yS + 1.97, {'IN': 'dm_sae', 'WL': 'sae', 'VDD': 'VDD', 'VSS': 'VSS'})
    WEd = L.inst('XDWEB', wlb, -7.4 - 2.895, yW, {'IN': 'dm_wdrv_en', 'WL': 'we', 'VDD': 'VDD', 'VSS': 'VSS'})
    for d, opin, net, inpin, pinnet in ((PREd, 'CUTB', 'preb', 'FBCUT', 'dm_pre'), (SAEd, 'WL', 'sae', 'IN', 'dm_sae'),
                                       (WEd, 'WL', 'we', 'IN', 'dm_wdrv_en')):
        y = taps[net][0][1]
        x = m3_via(L, d, opin, y, net)
        pad(L, 'M4', x, y, 'v', net); L.via('45', x, y, net); pad(L, 'M5', x, y, 'v', net); L.via('56', x, y, net)
        L.hline('M6', x - 0.09, max(t[0] for t in taps[net]) + 0.09, y, 0.12, net)
        xi, yi = m2_via(L, d, inpin, -0.735, pinnet)
        L.hline('M4', xL, xi + 0.09, yi, 0.12, pinnet)
        L.pin(pinnet, 'input', 'M4', (xL, yi - 0.06, xL + 0.30, yi + 0.06))
        top = d.cell.prb[3]
        rails.append(('VSS', snap(d.y + 0.22), d.prb()[2], SVSS + SW / 2))
        rails.append(('VDD', snap(d.y + top), d.prb()[2], SVDD + SW / 2))

    # ------------------------------------------------ column rows: rails joined across, to the spines
    for key, cells in rowcells.items():
        top = cells[0].cell.prb[3]
        for net, yr in (('VSS', snap(cells[0].y + 0.22)), ('VDD', snap(cells[0].y + top))):
            for a, b in zip(cells[:-1], cells[1:]):
                L.rect('M1', (a.prb()[2] - 0.05, yr - 0.10, b.prb()[0] + 0.05, yr + 0.10), net)
            sx = SVSS if net == 'VSS' else SVDD
            rails.append((net, yr, cells[0].prb()[0], sx - SW / 2))

    # ------------------------------------------------ spines, rails onto them, power straps
    finish_power(L, rails, yB + 0.4, yVDDs, yVSSs, xL, xR)
    L.prb = (xL, yB, xR, yT)
    return L


def finish_power(L, rails, ybot, yVDDs, yVSSs, xL, xR):
    sx = {'VDD': SVDD, 'VSS': SVSS}
    for net, y, x0, x1 in rails:
        L.rect('M1', (min(x0, x1), y - 0.10, max(x0, x1), y + 0.10), net)
        L.via('12', sx[net], y, net)
    # rails of the same net that land on one spine from both sides at nearly the same height: one M1 block
    for net in ('VDD', 'VSS'):
        ys = sorted(set(y for n, y, a, b in rails if n == net))
        for a, b in zip(ys[:-1], ys[1:]):
            if b - a < 0.45:
                L.rect('M1', (sx[net] - SW / 2, a - 0.10, sx[net] + SW / 2, b + 0.10), net)
    L.vline('M2', SVDD, ybot, yVDDs + 0.15, SW, 'VDD')
    L.vline('M2', SVSS, ybot, yVSSs + 0.15, SW, 'VSS')
    for net, x, y in (('VDD', SVDD, yVDDs), ('VSS', SVSS, yVSSs)):
        L.via('23', x, y, net); pad(L, 'M3', x, y, 'v', net)
        L.via('34', x, y, net); pad(L, 'M4', x, y, 'v', net)
        L.via('45', x, y, net)
        via56_array(L, x, y, net)
        L.pin(net, 'inputOutput', 'M6', (xL + 0.3, y - 0.5, xR - 0.3, y + 0.5))
