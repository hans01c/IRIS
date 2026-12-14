"""Connectivity check: every terminal of every net (cell pins, array pins, macro pins) in one piece."""
from collections import defaultdict
from geom import VIA_LAYERS, touch, shift, cell_nets, METALS

def opens(L, verbose=True):
    shapes = []           # (layer, box, tag)
    terms = defaultdict(list)   # net -> list of shape index
    for inst in L.insts:
        cn = cell_nets(inst.cell)
        for lay in METALS:
            for b, lab in cn.get(lay, []):
                if lab.startswith('~'):
                    continue
                net = inst.conn.get(lab)
                idx = len(shapes)
                shapes.append((lay, shift(b, inst.x, inst.y), (inst.name, lab)))
                if net is not None:
                    pins = [pb for pl, pb in inst.cell.pins[lab] if pl == lay]
                    if any(touch(shift(pb, inst.x, inst.y), shapes[idx][1]) for pb in pins):
                        terms[net].append(idx)
        if inst.cell.kind == 'core':     # unlabelled core shapes near the edge also conduct
            for lay in METALS:
                for b, lab in cn.get(lay, []):
                    if lab.startswith('~'):
                        shapes.append((lay, shift(b, inst.x, inst.y), (inst.name, lab)))
    for lay, b, net in L.rects:
        shapes.append((lay, b, net))
    for name, d, lay, b in L.pins:
        terms[name].append(len(shapes)); shapes.append((lay, b, name))
    n0 = len(shapes)
    for vt, x, y, net in L.vias:
        lo, hi = VIA_LAYERS[vt]
        cut = (x - 0.05, y - 0.05, x + 0.05, y + 0.05)
        e = (x - 0.09, y - 0.09, x + 0.09, y + 0.09)
        shapes.append((lo, e, ('via', vt, x, y)))
        shapes.append((hi, e, ('via', vt, x, y)))
    par = list(range(len(shapes)))
    def find(a):
        while par[a] != a:
            par[a] = par[par[a]]; a = par[a]
        return a
    bylay = defaultdict(list)
    for i, s in enumerate(shapes):
        bylay[s[0]].append(i)
    for lay, idxs in bylay.items():
        idxs.sort(key=lambda i: shapes[i][1][0])
        for a in range(len(idxs)):
            i = idxs[a]
            for c in range(a + 1, len(idxs)):
                j = idxs[c]
                if shapes[j][1][0] > shapes[i][1][2] + 1e-6:
                    break
                if touch(shapes[i][1], shapes[j][1]):
                    par[find(i)] = find(j)
    for k in range(n0, len(shapes), 2):
        par[find(k)] = find(k + 1)
    bad = []
    for net, idxs in terms.items():
        groups = set(find(i) for i in idxs)
        if len(groups) > 1:
            bad.append((net, len(groups), [shapes[i][2] for i in idxs][:6]))
    if verbose:
        print('%s: %d nets with terminals, %d open' % (L.name, len(terms), len(bad)))
        for b in bad[:20]:
            print('   OPEN', b)
    return bad
