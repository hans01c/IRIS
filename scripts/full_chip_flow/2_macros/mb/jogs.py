"""Small-jog check (two adjacent outline edges both shorter than the minimum width) on every merged polygon
that contains one of the generated shapes."""
from collections import defaultdict
from geom import placed_shapes, touch, METALS

from tech_local import MINW      # minimum metal widths (not in the repo, see tech_local_template.py)


def outline_jogs(rects, W):
    xs = sorted(set([r[0] for r in rects] + [r[2] for r in rects]))
    ys = sorted(set([r[1] for r in rects] + [r[3] for r in rects]))
    nx, ny = len(xs) - 1, len(ys) - 1
    fill = [[False] * ny for _ in range(nx)]
    for r in rects:
        i0, i1 = xs.index(r[0]), xs.index(r[2])
        j0, j1 = ys.index(r[1]), ys.index(r[3])
        for i in range(i0, i1):
            for j in range(j0, j1):
                fill[i][j] = True
    f = lambda i, j: 0 <= i < nx and 0 <= j < ny and fill[i][j]
    # vertical boundary pieces: at xs[i], between cell (i-1, j) and (i, j); key (x, side) -> list of y spans
    vert, horz = defaultdict(list), defaultdict(list)
    for i in range(nx + 1):
        for j in range(ny):
            a, b = f(i - 1, j), f(i, j)
            if a != b:
                vert[(xs[i], b)].append((ys[j], ys[j + 1]))
    for j in range(ny + 1):
        for i in range(nx):
            a, b = f(i, j - 1), f(i, j)
            if a != b:
                horz[(ys[j], b)].append((xs[i], xs[i + 1]))
    def merge(spans):
        spans.sort()
        out = []
        for lo, hi in spans:
            if out and abs(out[-1][1] - lo) < 1e-9:
                out[-1][1] = hi
            else:
                out.append([lo, hi])
        return out
    ends = defaultdict(list)     # vertex -> lengths of edges ending there
    for (x, s), sp in vert.items():
        for lo, hi in merge(sp):
            for v in ((x, lo), (x, hi)):
                ends[(round(v[0], 4), round(v[1], 4))].append(hi - lo)
    for (y, s), sp in horz.items():
        for lo, hi in merge(sp):
            for v in ((lo, y), (hi, y)):
                ends[(round(v[0], 4), round(v[1], 4))].append(hi - lo)
    bad = []
    for v, ls in ends.items():
        if len(ls) == 2 and ls[0] < W - 1e-6 and ls[1] < W - 1e-6:
            bad.append((v, [round(l, 4) for l in ls]))
    return bad


def jogs(L, verbose=True):
    sh = placed_shapes(L, METALS)
    errs = []
    bylay = defaultdict(list)
    for s in sh:
        bylay[s[0]].append(s)
    for lay, ss in bylay.items():
        n = len(ss)
        par = list(range(n))
        def find(a):
            while par[a] != a:
                par[a] = par[par[a]]; a = par[a]
            return a
        order = sorted(range(n), key=lambda i: ss[i][1][0])
        for a in range(n):
            i = order[a]
            for c in range(a + 1, n):
                j = order[c]
                if ss[j][1][0] > ss[i][1][2] + 1e-6:
                    break
                if touch(ss[i][1], ss[j][1]):
                    par[find(i)] = find(j)
        groups = defaultdict(list)
        for i in range(n):
            groups[find(i)].append(i)
        for g, idxs in groups.items():
            mine = [ss[i][1] for i in idxs if ss[i][3] is None]
            if not mine:
                continue
            rects = [ss[i][1] for i in idxs]
            if len(rects) > 400:      # long merged lines: check only the neighbourhood of the generated shapes
                pass
            for v, ls in outline_jogs(rects, MINW[lay]):
                near = any(m[0] - 0.25 <= v[0] <= m[2] + 0.25 and m[1] - 0.25 <= v[1] <= m[3] + 0.25 for m in mine)
                if near:
                    errs.append(('JOG', lay, v, ls, ss[idxs[0]][2]))
    if verbose:
        print('%s: %d small jogs near the generated shapes' % (L.name, len(errs)))
        for e in errs[:20]:
            print('   ', e)
    return errs
