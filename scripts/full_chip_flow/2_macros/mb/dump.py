"""Parse mac_dump.txt (written by mac_dump.il) into cores and periphery cells."""
from collections import defaultdict


class Cell:
    def __init__(self, kind, name):
        self.kind = kind          # 'core' or 'per'
        self.name = name
        self.lib = None
        self.cell = None
        self.bbox = None
        self.prb = None
        self.terms = {}           # name -> dir
        self.pins = defaultdict(list)   # name -> [(layer, box)]
        self.shapes = defaultdict(list)  # layer -> [box]
        self.symterms = []
        self.sym = False
        self.mosaics = []


def _box(v):
    return tuple(round(float(x), 4) for x in v)


def parse(path):
    cores, pers, vias, rules = {}, {}, {}, {}
    cur = None
    with open(path) as f:
        for line in f:
            w = line.split()
            if not w:
                continue
            k = w[0]
            if k == 'CORE':
                if w[4] == 'ok':
                    cur = Cell('core', w[1]); cur.lib, cur.cell = w[2], w[3]; cores[w[1]] = cur
                else:
                    cur = None
            elif k == 'PER':
                if w[2] == 'ok':
                    cur = Cell('per', w[1]); cur.lib, cur.cell = 'AL_periph', w[1]; pers[w[1]] = cur
                else:
                    cur = None
            elif k in ('ENDCORE', 'ENDPER'):
                cur = None
            elif cur is None:
                if k == 'VIA' and w[3] != 'none':
                    vias[(w[1], w[2])] = (w[3], _box(w[5:9]))
                elif k == 'RULE':
                    rules[w[1]] = w[2:]
            elif k == 'BBOX':
                cur.bbox = _box(w[1:5])
            elif k == 'PRB':
                cur.prb = _box(w[1:5])
            elif k == 'TERM':
                cur.terms[w[1]] = w[2]
            elif k == 'PINFIG':
                cur.pins[w[1]].append((w[2], _box(w[4:8])))
            elif k == 'SHAPE':
                cur.shapes[w[1]].append(_box(w[3:7]))
            elif k == 'SYM':
                cur.sym = (w[1] == 'ok')
            elif k == 'SYMTERM':
                cur.symterms.append((w[1], w[2]))
            elif k == 'MOSAIC':
                cur.mosaics.append(line.strip())
    return cores, pers, vias, rules
