"""Pin access on the periphery cells: via3 on an M3 pin segment, or via2 + via3 on an M2 track."""
from geom import shift, touch, snap
from tech_local import JOG_MIN    # smallest jog allowed next to a via pad (not in the repo)


def seg_of(inst, pname):
    """placed box of the full M2 track / M3 segment that holds the pin"""
    lay, pb = inst.pin(pname)
    best = None
    for b in inst.cell.shapes[lay]:
        bb = shift(b, inst.x, inst.y)
        if not touch(bb, pb):
            continue
        if lay == 'M3':      # vertical: same x span
            if bb[0] <= pb[0] + 1e-6 and bb[2] >= pb[2] - 1e-6:
                if best is None or bb[3] - bb[1] > best[3] - best[1]:
                    best = bb
        else:                # horizontal track
            if bb[1] <= pb[1] + 1e-6 and bb[3] >= pb[3] - 1e-6:
                if best is None or bb[2] - bb[0] > best[2] - best[0]:
                    best = bb
    return lay, (best or pb)


def pad(lay, layer, x, y, o, net):
    """area pad (0.18 x 0.30) around a via at (x, y): o = v (centred), u, d, l, r, h"""
    if o == 'v':
        lay.rect(layer, (x - 0.09, y - 0.15, x + 0.09, y + 0.15), net)
    elif o == 'u':
        lay.rect(layer, (x - 0.09, y - 0.09, x + 0.09, y + 0.21), net)
    elif o == 'd':
        lay.rect(layer, (x - 0.09, y - 0.21, x + 0.09, y + 0.09), net)
    elif o == 'h':
        lay.rect(layer, (x - 0.15, y - 0.09, x + 0.15, y + 0.09), net)
    elif o == 'l':
        lay.rect(layer, (x - 0.21, y - 0.09, x + 0.09, y + 0.09), net)
    elif o == 'r':
        lay.rect(layer, (x - 0.09, y - 0.09, x + 0.21, y + 0.09), net)


def m3_via(lay, inst, pname, y, net):
    """via3 on the pin's M3 segment at height y; returns x (M4 pad 0.18 x 0.18 there)"""
    l, s = seg_of(inst, pname)
    assert l == 'M3', (inst.name, pname, l)
    x = snap(0.5 * (s[0] + s[2]))
    assert s[1] + 0.09 - 1e-6 <= y <= s[3] - 0.09 + 1e-6, ('via outside segment', inst.name, pname, y, s)
    for g in ((y - 0.09) - s[1], s[3] - (y + 0.09)):     # pad end flush with the segment end, or >= JOG_MIN from it
        assert g < 1e-6 or g > JOG_MIN - 1e-6, ('small M3 jog at via', inst.name, pname, y, s, round(g, 4))
    lay.via('34', x, y, net)
    return x


def m2_via(lay, inst, pname, xr, net, m3o='v'):
    """via2 + via3 on the pin's M2 track at x = inst.x + xr (the track is extended if xr is outside it);
    returns (x, y) of the via stack (M4 pad 0.18 x 0.18 there)"""
    l, t = seg_of(inst, pname)
    assert l == 'M2', (inst.name, pname, l)
    y = snap(0.5 * (t[1] + t[3]))
    x = snap(inst.x + xr)
    if x - 0.09 < t[0]:
        lay.rect('M2', (x - 0.09, t[1], t[0] + 0.05, t[3]), net)
    else:
        g = (x - 0.09) - t[0]
        assert g < 1e-6 or g > JOG_MIN - 1e-6, ('small M2 jog at via', inst.name, pname, xr, round(g, 4))
    if x + 0.09 > t[2]:
        lay.rect('M2', (t[2] - 0.05, t[1], x + 0.09, t[3]), net)
    else:
        g = t[2] - (x + 0.09)
        assert g < 1e-6 or g > JOG_MIN - 1e-6, ('small M2 jog at via', inst.name, pname, xr, round(g, 4))
    lay.via('23', x, y, net)
    pad(lay, 'M3', x, y, m3o, net)
    lay.via('34', x, y, net)
    return x, y


def via56_array(lay, x, y, net):
    """four via5 in one row (pitch 0.2) under a wide M6 strap, on a narrow M5 bar (0.18 wide, so the single
    via4 below it stays legal)"""
    lay.rect('M5', (x - 0.39, y - 0.09, x + 0.39, y + 0.09), net)
    for dx in (-0.30, -0.10, 0.10, 0.30):
        lay.via('56', x + dx, y, net)
