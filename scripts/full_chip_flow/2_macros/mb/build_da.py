"""da_macro: DAMEM 16 x 16 + Group MUX (AL_1388_final_project/dagm_macro, used as the core) + periphery.
Row drivers on the left: per row one weight_line_buffer (weight<r>, M1 line at y 3.30-3.41 + 17.6 r) and one
wl_buffer (wl<r>, M2 line at y 11.31-11.49 + 17.6 r); both array lines are drawn out past the left edge (no
M1 / M2 left of x = 16 in the rows). Write drivers above the core: bl<c> leaves its M3 pin on M4 straight up,
blb<c> continues its own M4 riser; both cross the core's M3 / M5 fan-out without vias.
Group MUX outputs ccu_in<127:0> and grp_sel: the core's M3 pins at the right edge, drawn out to the macro edge.
Core power: the core's M6 VDD / VSS columns (right side) run up into the macro's M6 straps."""
import re
from geom import Lay, snap
from access import m3_via, m2_via, pad, via56_array

SVDD, SVSS, SW = -1.4, -2.1, 0.30


def build(core, pers):
    L = Lay('da_macro')
    wlb, wtb, wd = pers['wl_buffer'], pers['weight_line_buffer'], pers['write_driver']
    conn = {'VDD': 'VDD', 'VSS': 'VSS', 'grp_sel': 'grp_sel'}
    for k in range(16):
        conn['wl<%d>' % k] = 'wl<%d>' % k
        conn['weight<%d>' % k] = 'wt<%d>' % k
        conn['bl<%d>' % k] = 'bl<%d>' % k
        conn['blb<%d>' % k] = 'blb<%d>' % k
    for k in range(128):
        conn['ccu_in<%d>' % k] = 'ccu_in<%d>' % k
    L.inst('XARR', core, 0.0, 0.0, conn)
    L.core_map = {'WL': 'wl', 'WEIGHT': 'wt', 'BL': 'bl', 'BLB': 'blb', 'CCU_IN': 'ccu_in', 'GRP_SEL': 'grp_sel',
                  'VDD': 'VDD', 'VSS': 'VSS'}

    xL, xR, yB = -7.2, 112.6, -0.3
    yW = 282.58                      # write driver row (PRB bottom 282.80)
    yj = 282.2                       # blb jog on M5, between the core top (281.59) and the write drivers
    yVDDs, yVSSs, yT = 288.9, 290.45, 291.35      # 0.55 between the straps: the VDD column under the VDD strap is wider than 1.5
    rails = []

    # ------------------------------------------------ row drivers (left), array lines drawn out to x = -0.6
    ox = -2.9 - 2.895
    for r in range(16):
        yw, yl = snap(3.355 + 17.6 * r), snap(11.40 + 17.6 * r)
        # array lines out of the core
        L.rect('M1', (-0.69, 3.30 + 17.6 * r, 17.60, 3.41 + 17.6 * r), 'wt<%d>' % r)
        L.via('12', -0.6, yw, 'wt<%d>' % r); pad(L, 'M2', -0.6, yw, 'v', 'wt<%d>' % r)
        L.via('23', -0.6, yw, 'wt<%d>' % r); pad(L, 'M3', -0.6, yw, 'v', 'wt<%d>' % r)
        L.via('34', -0.6, yw, 'wt<%d>' % r)
        L.rect('M2', (-0.69, 11.31 + 17.6 * r, 17.10, 11.49 + 17.6 * r), 'wl<%d>' % r)
        L.via('23', -0.6, yl, 'wl<%d>' % r); pad(L, 'M3', -0.6, yl, 'v', 'wl<%d>' % r)
        L.via('34', -0.6, yl, 'wl<%d>' % r)
        # drivers: output via at rel 1.8, input on M4 to the left edge
        for cell, inp, outp, ytgt, pinnet, net, nm in ((wtb, 'W_IN', 'W_OUT', yw, 'weight_lines<%d>' % r, 'wt<%d>' % r, 'XDAWLN%d' % r),
                                                       (wlb, 'IN', 'WL', yl, 'da_wwl<%d>' % r, 'wl<%d>' % r, 'XDAWLD%d' % r)):
            y0 = snap(ytgt - 1.8)
            D = L.inst(nm, cell, ox, y0, {inp: pinnet, outp: net, 'VDD': 'VDD', 'VSS': 'VSS'})
            x = m3_via(L, D, outp, ytgt, net)
            L.hline('M4', x - 0.09, -0.6 + 0.09, ytgt, 0.12, net)
            xi, yi = m2_via(L, D, inp, -0.735, pinnet)
            L.hline('M4', xL, xi + 0.09, yi, 0.12, pinnet)
            L.pin(pinnet, 'input', 'M4', (xL, yi - 0.06, xL + 0.30, yi + 0.06))
            rails.append(('VSS', snap(y0 + 0.22), D.prb()[2], SVSS + SW / 2))
            rails.append(('VDD', snap(y0 + D.cell.prb[3]), D.prb()[2], SVDD + SW / 2))

    # ------------------------------------------------ write drivers above the core
    blx = {}
    for nm, figs in core.pins.items():
        m = re.match(r'bl<(\d+)>$', nm)
        if m:
            b = figs[0][1]
            blx[int(m.group(1))] = snap(0.5 * (b[0] + b[2]))
    risers = sorted(b for b in core.shapes['M4'] if 276.05 < b[1] < 276.15 and b[3] > 276.7 and b[2] - b[0] < 0.2)
    assert len(risers) == 16, len(risers)
    cells, taps = [], []
    for c in range(16):
        xb = blx[c]
        rb = risers[c]
        xr = snap(0.5 * (rb[0] + rb[2]))
        bl, blb, n = 'bl<%d>' % c, 'blb<%d>' % c, 'm_wdata<%d>' % c
        W = L.inst('XDAWD%d' % c, wd, xb - 0.83, yW, {'BL': bl, 'BLB': blb, 'DIN': n, 'WE': 'we',
                                                     'VDD': 'VDD', 'VSS': 'VSS'})
        cells.append(W)
        # bl: via3 inside the M3 bar that leaves the pin upward (pad fully inside existing metal: the
        # M3 right at the pin differs by a few nm column to column), M4 straight up to the BL segment
        bars = [b for b in core.shapes['M3'] if b[0] <= xb + 0.15 and b[2] >= xb - 0.15
                and 276.15 <= b[1] <= 276.35 and b[3] > 276.8 and b[2] - b[0] <= 0.25]
        assert len(bars) == 1, (c, bars)
        bb = bars[0]
        xb = snap(0.5 * (bb[0] + bb[2]))
        yv = snap(bb[1] + 0.30)
        assert bb[2] - bb[0] >= 0.18 - 1e-6
        L.via('34', xb, yv, bl)
        y = snap(yW + 1.2)
        W.x = snap(xb - 0.83)
        x = m3_via(L, W, 'BL', y, bl); assert abs(x - xb) < 1e-6
        L.vline('M4', xb, yv - 0.09, y + 0.09, 0.12, bl)
        # blb: own M4 riser extended to yj, M5 jog right, M4 up to the BLB segment
        L.rect('M4', (rb[0], rb[1], rb[2], yj + 0.09), blb)
        L.via('45', xr, yj, blb)
        y = snap(yW + 3.5)
        x = m3_via(L, W, 'BLB', y, blb)
        L.hline('M5', xr - 0.09, x + 0.09, yj, 0.12, blb)
        L.via('45', x, yj, blb)
        L.vline('M4', x, yj - 0.09, y + 0.09, 0.12, blb)
        # DIN to the top edge on M5, WE up to the M6 line
        xd, yd = m2_via(L, W, 'DIN', 0.26, n)
        pad(L, 'M4', xd, yd, 'v', n); L.via('45', xd, yd, n)
        L.vline('M5', xd, yd - 0.09, yT, 0.14, n)
        L.pin(n, 'input', 'M5', (xd - 0.07, yT - 0.30, xd + 0.07, yT))
        xw, yw2 = m2_via(L, W, 'WE', 1.35, 'we')
        pad(L, 'M4', xw, yw2, 'v', 'we'); L.via('45', xw, yw2, 'we'); pad(L, 'M5', xw, yw2, 'v', 'we'); L.via('56', xw, yw2, 'we')
        taps.append((xw, yw2))
    # WE driver at the left end of the row
    D = L.inst('XDAWEB', wlb, ox, yW, {'IN': 'da_wdrv_en', 'WL': 'we', 'VDD': 'VDD', 'VSS': 'VSS'})
    y = taps[0][1]
    x = m3_via(L, D, 'WL', y, 'we')
    pad(L, 'M4', x, y, 'v', 'we'); L.via('45', x, y, 'we'); pad(L, 'M5', x, y, 'v', 'we'); L.via('56', x, y, 'we')
    L.hline('M6', x - 0.09, max(t[0] for t in taps) + 0.09, y, 0.12, 'we')
    xi, yi = m2_via(L, D, 'IN', -0.735, 'da_wdrv_en')
    L.hline('M4', xL, xi + 0.09, yi, 0.12, 'da_wdrv_en')
    L.pin('da_wdrv_en', 'input', 'M4', (xL, yi - 0.06, xL + 0.30, yi + 0.06))
    rails.append(('VSS', snap(yW + 0.22), D.prb()[2], SVSS + SW / 2))
    rails.append(('VDD', snap(yW + D.cell.prb[3]), D.prb()[2], SVDD + SW / 2))
    top = wd.prb[3]
    for net, yr in (('VSS', snap(yW + 0.22)), ('VDD', snap(yW + top))):
        for a, b in zip(cells[:-1], cells[1:]):
            L.rect('M1', (a.prb()[2] - 0.05, yr - 0.10, b.prb()[0] + 0.05, yr + 0.10), net)
        rails.append((net, yr, cells[0].prb()[0], (SVSS if net == 'VSS' else SVDD) - SW / 2))

    # ------------------------------------------------ Group MUX pins drawn out to the right edge
    for nm, figs in core.pins.items():
        if nm.startswith('ccu_in') or nm == 'grp_sel':
            lay, b = figs[0]
            assert lay == 'M3' and abs(b[2] - 112.0) < 1e-6, (nm, figs[0])
            L.rect('M3', (b[0], b[1], xR, b[3]), nm)
            L.pin(nm, 'output' if nm.startswith('ccu_in') else 'input', 'M3', (xR - 0.30, b[1], xR, b[3]))

    # ------------------------------------------------ power
    sx = {'VDD': SVDD, 'VSS': SVSS}
    done = []
    for net, y, x0, x1 in rails:
        L.rect('M1', (min(x0, x1), y - 0.10, max(x0, x1), y + 0.10), net)
        if not any(d[0] == net and abs(d[1] - y) < 0.25 for d in done):
            L.via('12', sx[net], y, net)
            done.append((net, y))
    for net in ('VDD', 'VSS'):
        ys = sorted(set(y for n, y, a, b in rails if n == net))
        for a, b in zip(ys[:-1], ys[1:]):
            if b - a < 0.45:
                L.rect('M1', (sx[net] - SW / 2, a - 0.10, sx[net] + SW / 2, b + 0.10), net)
    ybot = min(y for n, y, a, b in rails) - 0.2
    L.vline('M2', SVDD, ybot, yVDDs + 0.15, SW, 'VDD')
    L.vline('M2', SVSS, ybot, yVSSs + 0.15, SW, 'VSS')
    for net, x, y in (('VDD', SVDD, yVDDs), ('VSS', SVSS, yVSSs)):
        L.via('23', x, y, net); pad(L, 'M3', x, y, 'v', net)
        L.via('34', x, y, net); pad(L, 'M4', x, y, 'v', net)
        L.via('45', x, y, net)
        via56_array(L, x, y, net)
    # straps: VDD ends on the core's VDD column (x 107.18-108.98); VSS runs over the full width
    L.pin('VDD', 'inputOutput', 'M6', (xL + 0.3, yVDDs - 0.5, 108.98, yVDDs + 0.5))
    L.pin('VSS', 'inputOutput', 'M6', (xL + 0.3, yVSSs - 0.5, xR - 0.3, yVSSs + 0.5))
    L.rect('M6', (107.18, 281.40, 108.98, yVDDs + 0.5), 'VDD')
    L.rect('M6', (109.58, 281.40, 111.78, yVSSs + 0.5), 'VSS')
    L.prb = (xL, yB, xR, yT)
    return L
