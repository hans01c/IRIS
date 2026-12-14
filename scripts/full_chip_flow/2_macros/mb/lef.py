"""LEF (MACRO + PIN + OBS) of the built macros, from the same layout model the SKILL file was written from.
Coordinates are shifted so the PR boundary's lower-left corner is (0, 0).
OBS: every metal the macro uses, as the full outline minus a keep-out around each pin of that layer
(pin + 0.2 um, extended out to the macro edge), so the router reaches the pins from outside."""
import re


def _sub(rects, cut):
    """rectangles minus one rectangle"""
    out = []
    cx0, cy0, cx1, cy1 = cut
    for (x0, y0, x1, y1) in rects:
        if cx1 <= x0 or cx0 >= x1 or cy1 <= y0 or cy0 >= y1:
            out.append((x0, y0, x1, y1))
            continue
        if y0 < cy0: out.append((x0, y0, x1, cy0))
        if cy1 < y1: out.append((x0, cy1, x1, y1))
        yy0, yy1 = max(y0, cy0), min(y1, cy1)
        if x0 < cx0: out.append((x0, yy0, cx0, yy1))
        if cx1 < x1: out.append((cx1, yy0, x1, yy1))
    return out


def lefname(n):
    m = re.match(r'(.+)<(\d+)>$', n)
    return '%s[%s]' % (m.group(1), m.group(2)) if m else n


def macro_lef(L, name, obs_layers, obs_limit=None, keep=0.2, obs_exact=None):
    """obs_limit: layer -> box (in layout coordinates) that its OBS is limited to (default: whole macro)
    obs_exact: layer -> list of boxes (layout coordinates) written as that layer's OBS as they are"""
    x0, y0, x1, y1 = L.prb
    W, H = round(x1 - x0, 3), round(y1 - y0, 3)
    sh = lambda b: (round(b[0] - x0, 3), round(b[1] - y0, 3), round(b[2] - x0, 3), round(b[3] - y0, 3))
    out = ['MACRO %s' % name, '  CLASS BLOCK ;', '  ORIGIN 0 0 ;', '  FOREIGN %s 0 0 ;' % name,
           '  SIZE %.3f BY %.3f ;' % (W, H), '  SYMMETRY X Y R90 ;']
    pins = {}
    for n, d, lay, b in L.pins:
        pins.setdefault(n, [d, []])[1].append((lay, sh(b)))
    for n, (d, figs) in pins.items():
        use = 'POWER' if n == 'VDD' else ('GROUND' if n == 'VSS' else 'SIGNAL')
        dirn = {'input': 'INPUT', 'output': 'OUTPUT'}.get(d, 'INOUT')
        out += ['  PIN %s' % lefname(n), '    DIRECTION %s ;' % dirn, '    USE %s ;' % use]
        out.append('    PORT')
        for lay, b in figs:
            out += ['      LAYER %s ;' % lay, '        RECT %.3f %.3f %.3f %.3f ;' % b]
        out += ['    END', '  END %s' % lefname(n)]
    out.append('  OBS')
    for lay in obs_layers:
        if obs_exact and lay in obs_exact:
            out.append('    LAYER %s ;' % lay)
            for b in obs_exact[lay]:
                r = sh(b)
                r = (max(0.0, r[0]), max(0.0, r[1]), min(W, r[2]), min(H, r[3]))
                if r[2] - r[0] > 1e-6 and r[3] - r[1] > 1e-6:
                    out.append('      RECT %.3f %.3f %.3f %.3f ;' % r)
            continue
        lim = obs_limit.get(lay) if obs_limit else None
        full = sh(lim) if lim else (0.0, 0.0, W, H)
        rects = [full]
        for n, (d, figs) in pins.items():
            for pl, b in figs:
                if pl != lay:
                    continue
                c = [b[0] - keep, b[1] - keep, b[2] + keep, b[3] + keep]
                # open the keep-out to the nearest macro edge
                dl, dr, db, dt = b[0], W - b[2], b[1], H - b[3]
                m = min(dl, dr, db, dt)
                if m == dl: c[0] = -1
                elif m == dr: c[2] = W + 1
                elif m == db: c[1] = -1
                else: c[3] = H + 1
                rects = _sub(rects, tuple(c))
        out.append('    LAYER %s ;' % lay)
        for r in rects:
            r = (max(0.0, r[0]), max(0.0, r[1]), min(W, r[2]), min(H, r[3]))
            if r[2] - r[0] > 1e-6 and r[3] - r[1] > 1e-6:
                out.append('      RECT %.3f %.3f %.3f %.3f ;' % r)
    out += ['  END', 'END %s' % name, '']
    return '\n'.join(out), W, H, len(pins)


def write(path, items):
    """items: list of (Lay, macro name, obs layers, obs_limit[, obs_exact])"""
    head = ['VERSION 5.7 ;', 'BUSBITCHARS "[]" ;', 'DIVIDERCHAR "/" ;', '']
    body, rep = [], []
    for it in items:
        L, name, layers, lim = it[:4]
        t, W, H, n = macro_lef(L, name, layers, lim, obs_exact=it[4] if len(it) > 4 else None)
        body.append(t)
        rep.append((name, W, H, n))
    with open(path, 'w') as f:
        f.write('\n'.join(head) + '\n'.join(body) + 'END LIBRARY\n')
    return rep
