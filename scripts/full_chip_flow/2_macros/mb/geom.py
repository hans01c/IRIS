"""Layout model of one macro, plus a geometric checker (shorts, spacing, min area, via spacing)."""
import math
from collections import defaultdict

G = 0.005
# Design-rule numbers (spacing, area, via size and enclosure, wide metal) are not in the repo.
# Copy tech_local_template.py to tech_local.py and fill it in from the 65 nm rule deck.
from tech_local import SPACE, AREA, CUT, ENC, WIDE_W, WIDE_RUN, WIDE_S, VIA_CUT, VIA_SP
METALS = ['M1', 'M2', 'M3', 'M4', 'M5', 'M6']
VIA_LAYERS = {'12': ('M1', 'M2'), '23': ('M2', 'M3'), '34': ('M3', 'M4'), '45': ('M4', 'M5'), '56': ('M5', 'M6')}


def snap(v):
    return round(round(v / G) * G, 4)


def box(x0, y0, x1, y1):
    return (snap(min(x0, x1)), snap(min(y0, y1)), snap(max(x0, x1)), snap(max(y0, y1)))


def shift(b, dx, dy):
    return (round(b[0] + dx, 4), round(b[1] + dy, 4), round(b[2] + dx, 4), round(b[3] + dy, 4))


def gap(a, b):
    dx = max(0.0, a[0] - b[2], b[0] - a[2])
    dy = max(0.0, a[1] - b[3], b[1] - a[3])
    return dx, dy


def touch(a, b):
    dx, dy = gap(a, b)
    return dx < 1e-6 and dy < 1e-6


def union_area(boxes):
    xs = sorted(set([b[0] for b in boxes] + [b[2] for b in boxes]))
    area = 0.0
    for i in range(len(xs) - 1):
        xa, xb = xs[i], xs[i + 1]
        iv = sorted((b[1], b[3]) for b in boxes if b[0] <= xa + 1e-9 and b[2] >= xb - 1e-9)
        tot, cur = 0.0, None
        for lo, hi in iv:
            if cur is None or lo > cur[1]:
                if cur:
                    tot += cur[1] - cur[0]
                cur = [lo, hi]
            else:
                cur[1] = max(cur[1], hi)
        if cur:
            tot += cur[1] - cur[0]
        area += tot * (xb - xa)
    return area


class Inst:
    def __init__(self, name, cell, x, y, conn):
        self.name, self.cell, self.x, self.y, self.conn = name, cell, snap(x), snap(y), conn

    def pin(self, pname, layer=None):
        """box of a pin figure, placed"""
        for lay, b in self.cell.pins[pname]:
            if layer is None or lay == layer:
                return lay, shift(b, self.x, self.y)
        raise KeyError(pname)

    def prb(self):
        return shift(self.cell.prb or self.cell.bbox, self.x, self.y)


class Lay:
    def __init__(self, name):
        self.name = name
        self.insts = []
        self.rects = []      # (layer, box, net)
        self.vias = []       # (vt, x, y, net)
        self.pins = []       # (name, dir, layer, box)
        self.prb = None
        self.notes = []

    def inst(self, name, cell, x, y, conn):
        i = Inst(name, cell, x, y, conn)
        self.insts.append(i)
        return i

    def rect(self, layer, b, net):
        b = box(*b)
        assert b[2] - b[0] > 0 and b[3] - b[1] > 0, (layer, b, net)
        self.rects.append((layer, b, net))

    def via(self, vt, x, y, net):
        v = (vt, snap(x), snap(y), net)
        if v not in self.vias:
            self.vias.append(v)

    def pin(self, name, d, layer, b):
        b = box(*b)
        self.pins.append((name, d, layer, b))
        self.rects.append((layer, b, name))

    def hline(self, layer, x0, x1, y, w, net):
        self.rect(layer, (x0, y - w / 2, x1, y + w / 2), net)

    def vline(self, layer, x, y0, y1, w, net):
        self.rect(layer, (x - w / 2, y0, x + w / 2, y1), net)

    def stack(self, x, y, lo, hi, net, ext=None):
        """vias from metal lo to metal hi (e.g. 'M3','M6') at (x, y); intermediate metals get an area pad
        (0.18 x 0.30) oriented by ext: dict layer -> 'v' or 'h' (default 'v')"""
        i0, i1 = METALS.index(lo), METALS.index(hi)
        for k in range(i0, i1):
            self.via(f'{k + 1}{k + 2}', x, y, net)
        for k in range(i0 + 1, i1):
            lay = METALS[k]
            o = (ext or {}).get(lay, 'v')
            if o == 'v':
                self.rect(lay, (x - 0.09, y - 0.15, x + 0.09, y + 0.15), net)
            elif o == 'u':
                self.rect(lay, (x - 0.09, y - 0.09, x + 0.09, y + 0.21), net)
            elif o == 'd':
                self.rect(lay, (x - 0.09, y - 0.21, x + 0.09, y + 0.09), net)
            elif o == 'l':
                self.rect(lay, (x - 0.21, y - 0.09, x + 0.09, y + 0.09), net)
            elif o == 'r':
                self.rect(lay, (x - 0.09, y - 0.09, x + 0.21, y + 0.09), net)
            elif o == 'h':
                self.rect(lay, (x - 0.15, y - 0.09, x + 0.15, y + 0.09), net)
            # 'n': no pad (layer already has metal there)

    # ------------------------------------------------------------------ shapes for checking
    def via_shapes(self):
        out = []
        for vt, x, y, net in self.vias:
            lo, hi = VIA_LAYERS[vt]
            e = CUT + ENC
            out.append((lo, (x - e, y - e, x + e, y + e), net))
            out.append((hi, (x - e, y - e, x + e, y + e), net))
        return out


def cell_nets(cell):
    """per layer: list of (box, label) where label is the pin name or ~k (internal component)"""
    res = {}
    for lay, boxes in cell.shapes.items():
        n = len(boxes)
        par = list(range(n))

        def find(a):
            while par[a] != a:
                par[a] = par[par[a]]
                a = par[a]
            return a
        order = sorted(range(n), key=lambda i: boxes[i][0])
        for ii in range(n):
            i = order[ii]
            for jj in range(ii + 1, n):
                j = order[jj]
                if boxes[j][0] > boxes[i][2] + 1e-6:
                    break
                if touch(boxes[i], boxes[j]):
                    par[find(i)] = find(j)
        lab = {}
        for pname, figs in cell.pins.items():
            for pl, pb in figs:
                if pl != lay:
                    continue
                for i in range(n):
                    if touch(boxes[i], pb):
                        lab[find(i)] = pname
        res[lay] = [(boxes[i], lab.get(find(i), '~%d' % find(i))) for i in range(n)]
    return res


_cell_cache = {}


def placed_shapes(lay, layers):
    """every shape on the given layers with an owner tag and a net"""
    out = []
    for inst in lay.insts:
        key = id(inst.cell)
        if key not in _cell_cache:
            _cell_cache[key] = cell_nets(inst.cell)
        cn = _cell_cache[key]
        for L in layers:
            for b, lab in cn.get(L, []):
                if lab.startswith('~'):
                    net = '%s:%s' % (inst.name, lab)
                else:
                    net = inst.conn.get(lab, '%s:%s' % (inst.name, lab))
                out.append((L, shift(b, inst.x, inst.y), net, inst.name))
    for L, b, net in lay.rects:
        if L in layers:
            out.append((L, b, net, None))
    for L, b, net in lay.via_shapes():
        if L in layers:
            out.append((L, b, net, None))
    return out


def check(lay, layers=None, verbose=True, limit=40):
    layers = layers or ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'NW', 'PP', 'NP', 'OD', 'PO']
    shapes = placed_shapes(lay, layers)
    errs = []
    bylay = defaultdict(list)
    for s in shapes:
        bylay[s[0]].append(s)
    for L, ss in bylay.items():
        S = SPACE.get(L, 0.1)
        bucket = defaultdict(list)
        B = 2.0
        for idx, s in enumerate(ss):
            b = s[1]
            for gx in range(int(math.floor((b[0] - S) / B)), int(math.floor((b[2] + S) / B)) + 1):
                for gy in range(int(math.floor((b[1] - S) / B)), int(math.floor((b[3] + S) / B)) + 1):
                    bucket[(gx, gy)].append(idx)
        # union of touching shapes (any net) -> polygons; shorts reported
        n = len(ss)
        par = list(range(n))

        def find(a):
            while par[a] != a:
                par[a] = par[par[a]]
                a = par[a]
            return a
        seen = set()
        close = []
        for cell, idxs in bucket.items():
            for a in range(len(idxs)):
                for c in range(a + 1, len(idxs)):
                    i, j = idxs[a], idxs[c]
                    if (i, j) in seen:
                        continue
                    seen.add((i, j))
                    si, sj = ss[i], ss[j]
                    if si[3] is not None and si[3] == sj[3]:
                        if touch(si[1], sj[1]):
                            par[find(i)] = find(j)
                        continue        # inside one cell: trusted
                    dx, dy = gap(si[1], sj[1])
                    if dx < 1e-6 and dy < 1e-6:
                        par[find(i)] = find(j)
                        if si[2] != sj[2] and L in METALS:
                            ni, nj = si[2], sj[2]
                            # an unnamed core / cell component touched by a generated wire: adopt (reported)
                            if ni.startswith('XARR:~') or nj.startswith('XARR:~'):
                                lay.notes.append('adopted %s %s<->%s at %s' % (L, ni, nj, str(si[1])))
                            else:
                                errs.append(('SHORT', L, ni, nj, si[1], sj[1]))
                    else:
                        d = math.hypot(dx, dy)
                        if d < S - 1e-6:
                            close.append((i, j, d))
        for i, j, d in close:
            if find(i) == find(j):
                continue        # same polygon (notch) - not checked
            errs.append(('SPACE', L, ss[i][2], ss[j][2], round(d, 4), ss[i][1], ss[j][1]))
        # wide metal (width > WIDE_W and parallel run > WIDE_RUN): spacing >= WIDE_S (checked where a generated shape is involved)
        if L in ('M4', 'M5', 'M6'):
            wide = [k for k, sh in enumerate(ss) if min(sh[1][2] - sh[1][0], sh[1][3] - sh[1][1]) > WIDE_W]
            for k in wide:
                a = ss[k][1]
                for m, sh in enumerate(ss):
                    if m == k or find(m) == find(k):
                        continue
                    if ss[k][3] is not None and sh[3] is not None:
                        continue
                    b = sh[1]
                    dx, dy = gap(a, b)
                    if dx > WIDE_S or dy > WIDE_S:
                        continue
                    run = (min(a[2], b[2]) - max(a[0], b[0])) if dx == 0 else (min(a[3], b[3]) - max(a[1], b[1]))
                    if run > WIDE_RUN and math.hypot(dx, dy) < WIDE_S - 1e-6:
                        errs.append(('WIDESPACE', L, ss[k][2], sh[2], round(math.hypot(dx, dy), 3), a, b))
        if L in AREA:
            groups = defaultdict(list)
            for i in range(n):
                groups[find(i)].append(i)
            for g, idxs in groups.items():
                if any(ss[i][3] is not None for i in idxs):
                    continue
                a = union_area([ss[i][1] for i in idxs])
                if a < AREA[L] - 1e-6:
                    errs.append(('AREA', L, ss[idxs[0]][2], round(a, 4), ss[idxs[0]][1]))
    # via cut spacing
    cuts = defaultdict(list)
    for vt, x, y, net in lay.vias:
        cuts[vt].append((x, y, net))
    for vt, cs in cuts.items():
        cs.sort()
        for a in range(len(cs)):
            for c in range(a + 1, len(cs)):
                if cs[c][0] - cs[a][0] > VIA_CUT + VIA_SP + 0.05:
                    break
                ddx = abs(cs[c][0] - cs[a][0]) - VIA_CUT
                ddy = abs(cs[c][1] - cs[a][1]) - VIA_CUT
                if abs(cs[c][0] - cs[a][0]) < 1e-6 and abs(cs[c][1] - cs[a][1]) < 1e-6:
                    errs.append(('VIADUP', vt, cs[a]))
                elif ddx < 0 and ddy < 0:
                    errs.append(('VIAOVL', vt, cs[a], cs[c]))
                elif math.hypot(max(0, ddx), max(0, ddy)) < VIA_SP - 1e-6:
                    errs.append(('VIASPACE', vt, cs[a], cs[c]))
    if verbose:
        print('%s: %d problems' % (lay.name, len(errs)))
        for e in errs[:limit]:
            print('  ', e)
    return errs
