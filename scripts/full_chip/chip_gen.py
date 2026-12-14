#!/usr/bin/env python3
"""chip_gen.py - padframe and top level (chip_top) of the ECE1388 CIM chip.

Inputs (scripts/full_chip/):
  pad_list.csv    pad ring order: side, name, net, role, domain (PROPOSAL, edit it)
  pad_cells.csv   which TSMC I/O cell plays each role, with its terminal names (TBD until probed)
and, in full mode, the read-only probes written by chip_probe.il (reports/full_chip/local/):
  padframe_probe.txt   chProbePads() on the TA's example padframe (TUT05): cell sizes, pin shapes,
                       how the example places corners, pads, fillers and bond pads, label layer
  <core>_probe.txt     chProbeBlock() on the core block: its box, pins and edge labels

Modes:
  py -3 scripts/full_chip/chip_gen.py --draft
        no probes, ASSUMED pad sizes (team's DigAna measurement): writes
        reports/full_chip/fig/chip_plan_draft.png and prints the die size. Nothing for Virtuoso.
  py -3 scripts/full_chip/chip_gen.py
        full: writes reports/full_chip/local/chip_build.il (load it in CIW: chPadframe(), chTop(),
        chSchematic()), chip_plan.png and chip_gen_check.txt
  py -3 scripts/full_chip/chip_gen.py --pinout      prints the pin list (markdown)
  --core digital_top    digital_top alone as the core (flow test before cim_core exists)

What it builds:
  chip_padframe  corners, pads, PRCUTA cuts, fillers and bond pads, placed like the example ring
  chip_top       chip_padframe + the core block + a core-side supply bus per domain (C-shaped,
                 M7 along top / bottom, M6 along left / right; outer track VDD of the domain, inner
                 track VSS) + stubs from the supply pads and tie terminals to the bus + straps from
                 the core's supply labels to the bus + signal routes (M3 horizontal, M4 vertical)
                 from the pads to the core's pins + a label and pin on every bond pad.

Every constant marked ASSUMED is a starting value chosen by us, not a TSMC rule: Calibre DRC on
chip_top is the check. The generated files stay in reports/full_chip/local/ (git-ignored): they
contain TSMC pad-cell sizes and pin positions.
"""
import argparse
import csv
import json
import math
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HERE = ROOT / "scripts/full_chip"
LOCAL = ROOT / "reports/full_chip/local"
FIG = ROOT / "reports/full_chip/fig"
PAD_LIST = HERE / "pad_list.csv"
PAD_CELLS = HERE / "pad_cells.csv"
PAD_PROBE = LOCAL / "padframe_probe.txt"

LIB = "final_project_lib"          # Hans's library: chip_padframe, chip_top, cim_core, digital_top, the macros
FRAME = "chip_padframe"
TOP = "chip_top"

# ---------------------------------------------------------------- core block
# nets: core pin name -> chip_top net. Signals keep their names (CLK, MOSI, ...).
CIM_PLAN = HERE / "cim_core/cim_core_plan.json"   # written by cim_core_gen.py
_plan = json.loads(CIM_PLAN.read_text(encoding="utf-8")) if CIM_PLAN.exists() else None
CORES = {
    # Innovus APR of digital_top + the three memory macros (cim_core_apr.tcl, decided 12/10),
    # imported into Virtuoso with supply pins from cim_core_post.il (reports/full_chip/README.md 3).
    "cim_core": dict(
        lib="final_project_lib", cell="cim_core",   # XStream In target of out/cim_core.gds (README 3, B2)
        nets={"VDD_DIG": "VDD_DIG", "VSS_DIG": "VSS", "DVDD": "VDD_DIG", "DVSS": "VSS",
              "VDD_CIM": "VDD_CIM", "VSS_CIM": "VSS", "VDD": "VDD_CIM", "VSS": "VSS"},
        # x of the CIM | DIG boundary from the core's left edge: middle of the gap between
        # damem_macro and digital_top (cim_core_plan.json; 293.9 with digital_top run 5, ASSUMED)
        split=_plan["split"] if _plan else 293.9,
        draft=dict(w=_plan["W"], h=_plan["H"], parts=[tuple(p) for p in _plan["parts"]], pins_part="digital_top")
        if _plan else dict(w=500.0, h=367.0,
                           parts=[("weight_sram_macro", 16.9, 207.5, 110.1, 159.5), ("domem_macro", 0.0, 12.0, 127.0, 111.4),
                                  ("damem_macro", 157.0, 25.2, 121.9, 311.8), ("digital_top", 309.0, 0.0, 191.0, 367.0)],
                           pins_part="digital_top")),
    # flow test: digital_top alone (Virtuoso import of the APR GDS, reports/digital_top/README.md)
    "digital_top": dict(
        lib="final_project_lib", cell="digital_top",   # Hans's import of his A1 run (12/13)
        nets={"DVDD": "VDD_DIG", "DVSS": "VSS"},
        split=None,    # no CIM block: the cuts are spread with the other pads
        draft=dict(w=191.0, h=367.0, parts=[("digital_top", 0.0, 0.0, 191.0, 367.0)],
                   pins_part="digital_top")),
}
# digital_top's chip pins: right edge, M3, 5 um apart, centred, top to bottom
# (scripts/digital_top/pin_placement.tcl). Used for the draft only; full mode reads the probe.
DRAFT_PINS = ["CLK", "RST_N", "TEST_SCAN", "CS_N", "MOSI", "MISO", "DONE_IRQ"]
DRAFT_PIN_PITCH = 5.0

# ---------------------------------------------------------------- supply domains
# Ring nets per domain; tie_terms / ring_terms in pad_cells.csv use the keys (@vdd, @vss, ...).
DOMAINS = {
    "DIG": {"vdd": "VDD_DIG", "vss": "VSS", "io_vdd": "VDDIO", "io_vss": "VSSIO"},
    "CIM": {"vdd": "VDD_CIM", "vss": "VSS", "esd_vdd": "VDD_ESD", "esd_vss": "VSS"},
}
TRACK_NETS = {"CIM": ["VDD_CIM", "VSS"], "DIG": ["VDD_DIG", "VSS"]}   # bus tracks, outer -> inner
SIDE_DOMAIN = {"L": "CIM", "R": "DIG"}                                # T / B: by the cuts
SIGNAL_ROLES = {"dig_in", "dig_out"}
PAD_ROLES = {"dig_in", "dig_out", "core_vdd", "core_vss", "io_vdd", "io_vss",
             "cim_vdd", "cim_vss", "esd_vdd", "esd_vss"}
ROLES = PAD_ROLES | {"cut", "spare"}

# ---------------------------------------------------------------- geometry (ASSUMED)
GRID = 0.005
TRACK_W = 4.0          # bus track width
TRACK_S = 2.0          # between tracks
TRACK_INSET = 8.0      # ring inner edge to the outer track (room for the pad-side via stacks)
CORE_GAP = 20.0        # inner track to the core: strap stacks and signal channels
CUT_CLEAR = 3.0        # bus ends this far from the PRCUTA
SUPPLY_W = 4.0         # stub from a supply pad (narrower if the pad's pin is)
STRAP_W = 1.0          # strap from a core supply label (narrower if the label's metal is)
MIN_STRAP = 0.3        # thinner label metal: no strap
TIE_W = 0.4            # stub from a tie terminal
SIG_W = 0.5            # signal route width (2 x 2 vias at bends)
SIG_PITCH = 2.0        # signal channel pitch
EXT_OUT = 1.0          # a route leaves its cell on the pin's own layer for this far; stacks outside
CH_MARGIN = 2.0        # signal channels this far from strap stacks and from the ring
EDGE_TOL = 2.5         # a core pin / label this close to the core's edge is on that edge
CHECK_SPACE = 0.5      # our own spacing check between shapes of different nets (not a deck value)
VIA = {k: (0.10, 0.20, 0.05) for k in range(1, 7)}   # VIAk: cut, cut space, metal enclosure
VIA[7] = (0.36, 0.44, 0.10)                            # M7-M8 (as in damem_macro)
# Under wide metal, cuts go in small groups: group_mux needed this (reports/group_mux/README.md,
# "vias must come in small close groups, and a cut with many close neighbours needs more space").
VIA_GROUP = 2          # at most 2 x 2 cuts per group (ASSUMED)
VIA_GROUP_GAP = 0.5    # between groups (ASSUMED; Calibre DRC decides)
BUS_N = {"T": 7, "B": 7, "L": 6, "R": 6}     # bus track layer per side
STUB_N = {"T": 6, "B": 6, "L": 7, "R": 7}    # stubs / straps crossing that side's bus
H_N, V_N = 3, 4                              # signal routes: horizontal M3, vertical M4
BUS_W = TRACK_INSET + 2 * TRACK_W + TRACK_S
LABEL_H = 1.0

# draft ring (no probe): ring depth from the team's DigAna measurement (docs/floorplan), pad and
# cut widths ASSUMED
DRAFT = dict(pad_w=60.0, cut_w=20.0, fu=1.0, depth={"T": 194.4, "B": 194.4, "L": 237.1, "R": 237.1})

PADDIR = {"T": "-y", "B": "+y", "L": "+x", "R": "-x"}   # from a pad's inner edge toward the core
OUTDIR = {"T": "+y", "B": "-y", "L": "-x", "R": "+x"}   # from the core's edge toward the ring
INWARD = {"T": (0, -1), "B": (0, 1), "L": (1, 0), "R": (-1, 0)}


class RouteError(Exception):
    pass


def die(msg):
    raise SystemExit(f"chip_gen: {msg}")


def rel(path):
    try:
        return path.relative_to(ROOT)
    except ValueError:
        return path


# ---------------------------------------------------------------- small geometry
def q(v):
    return round(round(v / GRID) * GRID, 4)


def qb(b):
    return (q(min(b[0], b[2])), q(min(b[1], b[3])), q(max(b[0], b[2])), q(max(b[1], b[3])))


ORIENTS = {
    "R0": lambda x, y: (x, y), "R90": lambda x, y: (-y, x), "R180": lambda x, y: (-x, -y),
    "R270": lambda x, y: (y, -x), "MX": lambda x, y: (x, -y), "MY": lambda x, y: (-x, y),
    "MXR90": lambda x, y: (y, x), "MYR90": lambda x, y: (-y, -x),
}


def tbox(b, o):
    a, c = ORIENTS[o](b[0], b[1]), ORIENTS[o](b[2], b[3])
    return (min(a[0], c[0]), min(a[1], c[1]), max(a[0], c[0]), max(a[1], c[1]))


def shift(b, x, y):
    return (b[0] + x, b[1] + y, b[2] + x, b[3] + y)


def center(b):
    return ((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)


def area(b):
    return max(0.0, b[2] - b[0]) * max(0.0, b[3] - b[1])


def gap(a, b):
    dx = max(0.0, a[0] - b[2], b[0] - a[2])
    dy = max(0.0, a[1] - b[3], b[1] - a[3])
    return math.hypot(dx, dy)


def inter(a, b):
    return (max(a[0], b[0]), max(a[1], b[1]), min(a[2], b[2]), min(a[3], b[3]))


def along(side, b):
    return (b[0], b[2]) if side in "TB" else (b[1], b[3])


def inner_face(side, b):
    """Core-side face of a ring item on `side`."""
    return {"T": b[1], "B": b[3], "L": b[2], "R": b[0]}[side]


def outer_face(side, b):
    """Face of box b toward `side` (outer face of a ring item; the core's edge on that side)."""
    return {"T": b[3], "B": b[1], "L": b[0], "R": b[2]}[side]


def nearest_side(b, c):
    d = {"T": c[3] - b[3], "B": b[1] - c[1], "L": b[0] - c[0], "R": c[2] - b[2]}
    s = min(d, key=d.get)
    return s, d[s]


def box_pa(ax, p1, p2, a1, a2):
    """Box from a range p1..p2 across an edge (perpendicular axis ax: 0 = x) and a1..a2 along it."""
    return qb((p1, a1, p2, a2) if ax == 0 else (a1, p1, a2, p2))


def mnum(layer):
    if len(layer) > 1 and layer[0] == "M" and layer[1:].isdigit():
        return int(layer[1:])
    raise RouteError(f"layer {layer} is not a routing metal")


def is_metal(layer):
    try:
        mnum(layer)
        return True
    except RouteError:
        return False


def fmt(v):
    return f"{v:.4f}".rstrip("0").rstrip(".") if v != 0 else "0"


# ---------------------------------------------------------------- inputs
def read_csv(path):
    lines = [s for s in path.read_text(encoding="utf-8").splitlines()
             if s.strip() and not s.lstrip().startswith("#")]
    return [{k: (v or "").strip() for k, v in r.items()} for r in csv.DictReader(lines)]


def read_pads():
    rows = read_csv(PAD_LIST)
    seen = set()
    for r in rows:
        if r["side"] not in "TRBL" or len(r["side"]) != 1:
            die(f"pad_list.csv {r['name']}: side {r['side']}")
        if r["role"] not in ROLES:
            die(f"pad_list.csv {r['name']}: unknown role {r['role']}")
        if r["name"] in seen:
            die(f"pad_list.csv: pad {r['name']} twice")
        seen.add(r["name"])
        r["order"] = int(r["order"])
    return rows


def read_cells():
    rows = read_csv(PAD_CELLS)
    by_role = {}
    for r in rows:
        if r["role"] in PAD_ROLES or r["role"] == "cut":
            by_role[r["role"]] = r
    return rows, by_role


class Master:
    def __init__(self, lib, cell, bbox, prb=None):
        self.lib, self.cell, self.bbox, self.prb = lib, cell, bbox, prb
        self.pins = defaultdict(list)     # term -> [(layer, purpose, box)]
        self.dirs = {}

    def outline(self):
        return self.prb or self.bbox


def fbox(t):
    if len(t) < 4 or t[0] == "-":
        return None
    return tuple(float(v) for v in t[:4])


class Probe:
    """A chip_probe.il output file."""

    def __init__(self, path):
        if not path.exists():
            die(f"missing {rel(path)}: run chip_probe.il in Virtuoso first (README step 3)")
        self.path = path
        self.cell, self.insts, self.masters, self.labels, self.tpins = None, [], {}, [], []
        self.sinst, self.sconn, self.errors = [], defaultdict(dict), []
        for line in path.read_text(encoding="utf-8").splitlines():
            t = line.split()
            if not t or t[0].startswith("#"):
                continue
            k = t[0]
            try:
                if k == "CELL":
                    self.cell = dict(lib=t[1], cell=t[2], bbox=fbox(t[3:7]), prb=fbox(t[7:11]))
                elif k == "INST":
                    self.insts.append(dict(name=t[1], lib=t[2], cell=t[3], x=float(t[4]), y=float(t[5]),
                                           orient=t[6], bbox=fbox(t[7:11])))
                elif k == "MASTER":
                    self.masters[(t[1], t[2])] = Master(t[1], t[2], fbox(t[3:7]), fbox(t[7:11]))
                elif k == "MPIN":
                    m = self.masters[(t[1], t[2])]
                    m.pins[t[3]].append((t[5], t[6], fbox(t[7:11])))
                    m.dirs[t[3]] = t[4]
                elif k == "LABEL":
                    self.labels.append(dict(text=t[1], layer=t[2], purpose=t[3], x=float(t[4]),
                                            y=float(t[5]), metal=fbox(t[6:10])))
                elif k == "TPIN":
                    self.tpins.append(dict(term=t[1], dir=t[2], layer=t[3], purpose=t[4], box=fbox(t[5:9])))
                elif k == "SINST":
                    self.sinst.append((t[1], t[2], t[3]))
                elif k == "SCONN":
                    self.sconn[t[1]][t[2]] = t[3]
                elif k in ("ERROR", "NOMASTER"):
                    self.errors.append(line)
            except (IndexError, ValueError, KeyError):
                die(f"{path.name}: cannot read line: {line}")
        if self.cell is None:
            die(f"{path.name}: no CELL line ({'; '.join(self.errors) or 'empty file'})")


# ---------------------------------------------------------------- the ring
class DraftRing:
    """No probe: every pad a DRAFT_PAD_W x depth box, flush with the die edge."""
    draft = True

    def __init__(self):
        self.fu = DRAFT["fu"]
        d = DRAFT["depth"]
        self.corner_ext = {"LL": (d["L"], d["B"]), "LR": (d["R"], d["B"]),
                           "UL": (d["L"], d["T"]), "UR": (d["R"], d["T"])}
        self.corners = []
        self.label_lp = None
        self.sch_masters = set()
        self._m = {}

    def master(self, role, side):
        key = (role, side)
        if key not in self._m:
            w = DRAFT["cut_w"] if role == "cut" else DRAFT["pad_w"]
            m = Master("DRAFT", f"{role}_{side}", (0.0, 0.0, w, DRAFT["depth"][side]))
            if role in SIGNAL_ROLES:
                m.pins["C"].append(("M3", "pin", (w / 2 - 0.25, 0.0, w / 2 + 0.25, 1.0)))
            elif role in ("core_vdd", "core_vss", "cim_vdd", "cim_vss"):
                m.pins["C"].append(("M6", "pin", (w / 2 - 5.0, 0.0, w / 2 + 5.0, 1.0)))
            self._m[key] = m
        return self._m[key]

    def orient(self, side, m):
        return {"T": "R0", "B": "MX", "L": "R90", "R": "R270"}[side]

    def offset(self, side):
        return 0.0

    def cell_row(self, role):
        return {"core_term": "C" if role in SIGNAL_ROLES | {"core_vdd", "core_vss", "cim_vdd", "cim_vss"} else "-",
                "pad_term": "-", "tie_terms": "", "ring_terms": "", "bond": "-"}


class Ring:
    """Learned from the example padframe (padframe_probe.txt) and pad_cells.csv."""
    draft = False

    def __init__(self, probe, cellrows, by_role, used_roles):
        self.p = probe
        self.by_role = by_role
        bad = []
        for role in sorted(used_roles | {"cut"}):
            r = by_role.get(role)
            if r is None:
                bad.append(f"{role}: no row")
                continue
            for f in ("lib", "cell", "bond", "pad_term", "core_term", "tie_terms", "ring_terms"):
                if r[f] == "TBD":
                    bad.append(f"{role}.{f}")
        for r in cellrows:
            if r["role"] in ("corner",) or r["role"].startswith("filler"):
                if r["cell"] == "TBD":
                    bad.append(f"{r['role']}.cell")
        if bad:
            die("pad_cells.csv still has TBD entries (fill them from padframe_probe.txt): " + ", ".join(bad))
        dbox = probe.cell["prb"] or probe.cell["bbox"]
        self.ex_die = dbox
        mid = center(dbox)
        key = lambda i: (i["lib"], i["cell"])
        corner_keys = {(r["lib"], r["cell"]) for r in cellrows if r["role"] == "corner"}
        self.fillers = defaultdict(list)      # domain or "" -> [Master]
        filler_keys = set()
        for r in cellrows:
            if r["role"].startswith("filler"):
                m = self._need(r["lib"], r["cell"])
                dom = r["role"].split(":", 1)[1] if ":" in r["role"] else ""
                self.fillers[dom].append(m)
                filler_keys.add((r["lib"], r["cell"]))
        if not any(self.fillers.values()):
            die("pad_cells.csv: no filler rows")
        bond_keys = {tuple(r["bond"].split("/", 1)) for r in cellrows if "/" in r["bond"]}
        self.corners, self.corner_ext = [], {}
        bonds, side_insts = [], defaultdict(list)
        self.orients = defaultdict(Counter)       # side -> Counter(orient) of pads
        self.m_orients = defaultdict(Counter)     # (side, lib, cell) -> Counter(orient)
        self.offsets = defaultdict(Counter)       # side -> Counter(outer offset) of pads
        self.f_orients = defaultdict(Counter)
        self.f_offsets = defaultdict(Counter)
        for i in probe.insts:
            m = probe.masters.get(key(i))
            if m is None:
                print(f"chip_gen: note: example instance {i['name']} ({i['lib']}/{i['cell']}) has no MASTER line")
                continue
            box = shift(tbox(m.outline(), i["orient"]), i["x"], i["y"])
            i["obox"] = box
            if key(i) in corner_keys:
                c = center(box)
                quad = ("U" if c[1] > mid[1] else "L") + ("R" if c[0] > mid[0] else "L")
                px = dbox[2] if quad[1] == "R" else dbox[0]
                py = dbox[3] if quad[0] == "U" else dbox[1]
                self.corners.append(dict(quad=quad, lib=i["lib"], cell=i["cell"], orient=i["orient"],
                                         dx=i["x"] - px, dy=i["y"] - py))
                ex = max(abs(box[0] - px), abs(box[2] - px))
                ey = max(abs(box[1] - py), abs(box[3] - py))
                old = self.corner_ext.get(quad, (0.0, 0.0))
                self.corner_ext[quad] = (max(old[0], ex), max(old[1], ey))
            elif key(i) in bond_keys or i["lib"].startswith("tpbn"):
                bonds.append(i)
            else:
                side, off = nearest_side(box, dbox)
                i["side"] = side
                side_insts[side].append(i)
                if key(i) in filler_keys:
                    self.f_orients[side][i["orient"]] += 1
                    self.f_offsets[side][q(off)] += 1
                else:
                    self.orients[side][i["orient"]] += 1
                    self.m_orients[(side,) + key(i)][i["orient"]] += 1
                    self.offsets[side][q(off)] += 1
        miss = [qd for qd in ("LL", "LR", "UL", "UR") if qd not in self.corner_ext]
        if miss:
            die(f"example padframe: no corner cell found at {miss} (pad_cells.csv corner rows)")
        for s in "TRBL":
            if not self.orients[s]:
                die(f"example padframe: no pad on side {s}; cannot learn its orientation")
        # bond pads: position relative to the pad they sit on, per (side, pad master)
        self.bonds = {}
        for b in bonds:
            bm = probe.masters.get(key(b))
            if bm is None:
                continue
            bb = shift(tbox(bm.bbox, b["orient"]), b["x"], b["y"])
            side, _ = nearest_side(bb, dbox)
            bc = center(bb)
            ax = 0 if side in "TB" else 1
            pads = [p for p in side_insts[side] if key(p) not in filler_keys]
            if not pads:
                continue
            p = min(pads, key=lambda p: abs(center(p["obox"])[ax] - bc[ax]))
            d_along = bc[ax] - center(p["obox"])[ax]
            d_perp = {"T": dbox[3] - bc[1], "B": bc[1] - dbox[1], "L": bc[0] - dbox[0], "R": dbox[2] - bc[0]}[side]
            rec = (b["orient"], d_along, d_perp)
            self.bonds.setdefault((side, p["lib"], p["cell"]), rec)
            self.bonds.setdefault((side, None, None), rec)
        # label layer / purpose: the example's top-level labels on bond pads (else on pads)
        c = Counter()
        for lb in probe.labels:
            for b in bonds:
                bb = b["bbox"]
                if bb and bb[0] <= lb["x"] <= bb[2] and bb[1] <= lb["y"] <= bb[3]:
                    c[(lb["layer"], lb["purpose"])] += 1
        if not c:
            for lb in probe.labels:
                for s in side_insts.values():
                    for p in s:
                        bb = p["obox"]
                        if bb[0] <= lb["x"] <= bb[2] and bb[1] <= lb["y"] <= bb[3]:
                            c[(lb["layer"], lb["purpose"])] += 1
        self.label_lp = c.most_common(1)[0][0] if c else None
        self.sch_masters = {(lib, cell) for _, lib, cell in probe.sinst}
        widths = []
        for ms in self.fillers.values():
            for m in ms:
                for s in "TRBL":
                    widths.append(self._along(m, self.filler_orient(s), s))
        units = [int(round(w / GRID)) for w in widths if w > 0]
        g = 0
        for u in units:
            g = math.gcd(g, u)
        self.fu = q(g * GRID) if g else GRID

    def _need(self, lib, cell):
        m = self.p.masters.get((lib, cell))
        if m is None:
            die(f"{lib}/{cell} is not in padframe_probe.txt: add it to chProbePads()'s third argument")
        return m

    @staticmethod
    def _along(m, o, side):
        tb = tbox(m.outline(), o)
        return tb[2] - tb[0] if side in "TB" else tb[3] - tb[1]

    def master(self, role, side):
        r = self.by_role[role]
        return self._need(r["lib"], r["cell"])

    def orient(self, side, m):
        c = self.m_orients.get((side, m.lib, m.cell)) or self.orients[side]
        return c.most_common(1)[0][0]

    def offset(self, side):
        return self.offsets[side].most_common(1)[0][0]

    def filler_orient(self, side):
        c = self.f_orients[side] or self.orients[side]
        return c.most_common(1)[0][0]

    def filler_offset(self, side):
        c = self.f_offsets[side] or self.offsets[side]
        return c.most_common(1)[0][0]

    def cell_row(self, role):
        return self.by_role[role]

    def bond(self, side, m):
        return self.bonds.get((side, m.lib, m.cell)) or self.bonds.get((side, None, None))


# ---------------------------------------------------------------- the core block
class Block:
    def __init__(self, name, cfg, probe=None):
        self.name, self.cfg = name, cfg
        self.lib, self.cell = cfg["lib"], cfg["cell"]
        self.pins = []           # (name, layer, box) in the block's own coordinates
        self.unrouted = []       # labels without metal under them
        self.parts = []
        if probe is None:        # draft
            d = cfg["draft"]
            self.obox = (0.0, 0.0, d["w"], d["h"])
            self.parts = d["parts"]
            pn, px, py, pw, ph = [p for p in d["parts"] if p[0] == d["pins_part"]][0]
            yc = py + ph / 2
            n = len(DRAFT_PINS)
            for k, name_ in enumerate(DRAFT_PINS):
                y = yc + ((n - 1) / 2 - k) * DRAFT_PIN_PITCH
                self.pins.append((name_, "M3", (px + pw - 0.4, y - 0.1, px + pw, y + 0.1)))
        else:
            c = probe.cell
            self.obox = c["prb"] or c["bbox"]
            for t in probe.tpins:
                if t["box"] and is_metal(t["layer"]):
                    self.pins.append((t["term"], t["layer"], t["box"]))
            for lb in probe.labels:
                if lb["metal"] and is_metal(lb["layer"]):
                    self.pins.append((lb["text"], lb["layer"], lb["metal"]))
                else:
                    self.unrouted.append(lb["text"])
        self.x0 = self.y0 = 0.0

    def place(self, x, y):
        """Lower-left corner of the block's box at (x, y)."""
        self.x0, self.y0 = q(x - self.obox[0]), q(y - self.obox[1])

    @property
    def box(self):
        return shift(self.obox, self.x0, self.y0)

    def chip_pins(self):
        nets = self.cfg["nets"]
        for name, lay, b in self.pins:
            yield name, nets.get(name, name), lay, shift(b, self.x0, self.y0)


# ---------------------------------------------------------------- shapes and checks
class Gen:
    def __init__(self):
        self.metal = []         # (layer, box, net, kind, own)
        self.cuts = []          # (layer, box)
        self.keep = []          # (box, name): cells that routes stay out of
        self.idx = defaultdict(list)
        self.notes = []

    def _cells(self, b):
        k = 25.0
        for i in range(int(math.floor(b[0] / k)), int(math.floor(b[2] / k)) + 1):
            for j in range(int(math.floor(b[1] / k)), int(math.floor(b[3] / k)) + 1):
                yield (i, j)

    def conflicts(self, shapes):
        out = []
        for lay, b, net, kind, own in shapes:
            if not lay.startswith("M"):
                continue
            for kb, kname in self.keep:
                if kname != own and area(inter(b, kb)) > 1e-6:
                    out.append(f"{lay} {net} {b} enters {kname}")
            seen = set()
            for c in self._cells((b[0] - CHECK_SPACE, b[1] - CHECK_SPACE, b[2] + CHECK_SPACE, b[3] + CHECK_SPACE)):
                for k in self.idx.get((lay, c), ()):
                    if k in seen:
                        continue
                    seen.add(k)
                    _, b2, net2, kind2, own2 = self.metal[k]
                    if net2 != net and gap(b, b2) < CHECK_SPACE - 1e-6:
                        out.append(f"{lay} {net} {b} too close to {net2} {b2} ({kind2})")
        return out

    def commit(self, shapes, cuts):
        for s in shapes:
            k = len(self.metal)
            self.metal.append(s)
            for c in self._cells(s[1]):
                self.idx[(s[0], c)].append(k)
        self.cuts.extend(cuts)


def via_array(lo, hi, box, net):
    """Metal on every layer lo..hi over box and cut arrays VIAlo..VIA(hi-1) inside it."""
    shapes, cuts = [], []
    if lo == hi:
        return shapes, cuts
    lo, hi = min(lo, hi), max(lo, hi)
    for n in range(lo, hi + 1):
        shapes.append((f"M{n}", qb(box), net, "via", None))
    for k in range(lo, hi):
        if k not in VIA:
            raise RouteError(f"no VIA{k} parameters (stack from M{lo} to M{hi})")
        c, s, e = VIA[k]
        xs = via_axis(box[0] + e, box[2] - e, c, s)
        ys = via_axis(box[1] + e, box[3] - e, c, s)
        if not xs or not ys:
            raise RouteError(f"VIA{k} does not fit in {qb(box)}")
        for x in xs:
            for y in ys:
                x, y = q(x), q(y)
                cuts.append((f"VIA{k}", (x, y, q(x + c), q(y + c))))
    return shapes, cuts


def via_axis(lo, hi, c, s):
    """Cut positions along one axis between lo and hi: groups of VIA_GROUP cuts at pitch c + s,
    VIA_GROUP_GAP between groups, the whole set centred."""
    L = hi - lo
    n1 = int(math.floor((L + s) / (c + s) + 1e-9))
    if n1 <= VIA_GROUP:
        if n1 < 1:
            return []
        x0 = lo + (L - (n1 * c + (n1 - 1) * s)) / 2
        return [x0 + i * (c + s) for i in range(n1)]
    gw = VIA_GROUP * c + (VIA_GROUP - 1) * s
    ng = int(math.floor((L + VIA_GROUP_GAP) / (gw + VIA_GROUP_GAP) + 1e-9))
    x0 = lo + (L - (ng * gw + (ng - 1) * VIA_GROUP_GAP)) / 2
    return [x0 + g * (gw + VIA_GROUP_GAP) + i * (c + s) for g in range(ng) for i in range(VIA_GROUP)]


def exit_shapes(d, edge, layer, pin, s_c, w, to_n, net, own):
    """Leave a cell: from the pin (box `pin` on `layer`) across the cell edge (coordinate `edge`,
    direction d = +x / -x / +y / -y) for EXT_OUT on the pin's layer, then a w x w via stack to
    M<to_n> outside the cell. Returns shapes, cuts, the stack centre, and the stack's near side."""
    ax = 0 if d[1] == "x" else 1
    sg = 1 if d[0] == "+" else -1
    plo, phi = (pin[0], pin[2]) if ax == 0 else (pin[1], pin[3])
    alo, ahi = (pin[1], pin[3]) if ax == 0 else (pin[0], pin[2])
    face = phi if sg > 0 else plo
    depth = min(phi - plo, w)
    win = min(ahi - alo, w)
    p1 = edge + sg * EXT_OUT
    p2 = p1 + sg * w
    shapes = [(layer, box_pa(ax, face - sg * depth, edge, s_c - win / 2, s_c + win / 2), net, "exit", own),
              (layer, box_pa(ax, edge, p2, s_c - w / 2, s_c + w / 2), net, "wire", None)]
    st = box_pa(ax, p1, p2, s_c - w / 2, s_c + w / 2)
    m, c = via_array(mnum(layer), to_n, st, net)
    pc = (p1 + p2) / 2
    pt = (q(pc), q(s_c)) if ax == 0 else (q(s_c), q(pc))
    return shapes + m, c, pt, p1


def far_face(d, b):
    return {"+x": b[2], "-x": b[0], "+y": b[3], "-y": b[1]}[d]


# ---------------------------------------------------------------- items
class Item:
    def __init__(self, kind, name, side, m, o, x, y, box, row=None, role=None):
        self.kind, self.name, self.side, self.m, self.o = kind, name, side, m, o
        self.x, self.y, self.box, self.row, self.role = x, y, box, row, role

    def pin_shapes(self, term):
        if self.m is None or term in ("", "-") or term not in self.m.pins:
            return []
        return [(lay, pur, shift(tbox(b, self.o), self.x, self.y)) for lay, pur, b in self.m.pins[term]]


def place_on(m, o, side, s_lo, off, W, H):
    tb = tbox(m.outline(), o)
    if side == "T":
        x0, y0 = s_lo - tb[0], H - off - tb[3]
    elif side == "B":
        x0, y0 = s_lo - tb[0], off - tb[1]
    elif side == "L":
        x0, y0 = off - tb[0], s_lo - tb[1]
    else:
        x0, y0 = W - off - tb[2], s_lo - tb[1]
    x0, y0 = q(x0), q(y0)
    return x0, y0, shift(tb, x0, y0)


def m_along(m, o, side):
    tb = tbox(m.outline(), o)
    return tb[2] - tb[0] if side in "TB" else tb[3] - tb[1]


def m_depth(m, o, side):
    tb = tbox(m.outline(), o)
    return tb[3] - tb[1] if side in "TB" else tb[2] - tb[0]


def layout_side(side, specs, a, b, fu, split_c):
    """Along-side start of every item. specs = [(row, width)] in increasing coordinate order.
    Anchored items (pos) are fixed; the others are spread evenly between their neighbours."""
    n = len(specs)
    anchor = [None] * n
    for k, (r, w) in enumerate(specs):
        c = None
        if r["pos"] == "split":
            if side not in "TB":
                die(f"pad {r['name']}: pos split only on T or B")
            c = split_c
        elif r["pos"]:
            c = float(r["pos"])
        if c is not None:
            anchor[k] = q(a + round((c - w / 2 - a) / fu) * fu)
    los = [None] * n
    prev, start = a, 0
    for ai in [k for k in range(n) if anchor[k] is not None] + [n]:
        nxt = anchor[ai] if ai < n else b
        free = list(range(start, ai))
        need = sum(specs[k][1] for k in free)
        room = nxt - prev - need
        names = " ".join(specs[k][0]["name"] for k in free) or "-"
        if room < -1e-6:
            die(f"side {side}: {names} need {need:.1f} um between {prev:.1f} and {nxt:.1f} "
                f"(have {nxt - prev:.1f}); move the anchor (pos) or a pad to another side")
        gp = room / (len(free) + 1)
        x = prev
        for k in free:
            lo = a + math.floor((x + gp - a) / fu + 1e-9) * fu
            if lo < x - 1e-6:
                lo = a + math.ceil((x - a) / fu - 1e-9) * fu
            los[k] = q(lo)
            x = los[k] + specs[k][1]
        if x > nxt + 1e-6:
            die(f"side {side}: {names} do not fit before {nxt:.1f} on the filler grid")
        if ai < n:
            if anchor[ai] < a - 1e-6 or anchor[ai] + specs[ai][1] > b + 1e-6:
                die(f"side {side}: {specs[ai][0]['name']} anchored outside the side ({a:.1f}..{b:.1f})")
            los[ai] = anchor[ai]
            prev = anchor[ai] + specs[ai][1]
        start = ai + 1
    return los


def fill_gap(units, widths):
    """Fewest fillers (widths in grid units) that add up to `units`; greedy, then exact DP."""
    out, left = [], units
    for w in sorted(widths, reverse=True):
        k = left // w
        out += [w] * k
        left -= k * w
    if left == 0:
        return out
    best = [0] + [None] * units
    pick = [0] * (units + 1)
    for v in range(1, units + 1):
        for w in widths:
            if w <= v and best[v - w] is not None and (best[v] is None or best[v - w] + 1 < best[v]):
                best[v], pick[v] = best[v - w] + 1, w
    if best[units] is None:
        return None
    out, v = [], units
    while v:
        out.append(pick[v])
        v -= pick[v]
    return sorted(out, reverse=True)


# ---------------------------------------------------------------- the plan
class Plan:
    pass


def build(ring, rows, block):
    P = Plan()
    P.ring, P.block, P.draft = ring, block, ring.draft
    g = Gen()
    P.gen = g
    used_roles = {r["role"] for r in rows if r["role"] != "spare"}
    per_side = {s: [] for s in "TRBL"}
    for r in rows:
        per_side[r["side"]].append(r)
    for s in "LR":
        per_side[s].sort(key=lambda r: -r["order"])      # L / R: listed top to bottom
    for s in "TB":
        per_side[s].sort(key=lambda r: r["order"])
    # widths, depths
    spare_w = {}
    specs = {}
    depth = {}
    for s in "TRBL":
        sp, dmax, ws = [], 0.0, []
        for r in per_side[s]:
            if r["role"] == "spare":
                sp.append((r, None))
                continue
            m = ring.master(r["role"], s)
            o = ring.orient(s, m)
            w = m_along(m, o, s)
            dmax = max(dmax, ring.offset(s) + m_depth(m, o, s))
            ws.append(w)
            sp.append((r, w))
        spare_w[s] = Counter(ws).most_common(1)[0][0] if ws else (DRAFT["pad_w"] if ring.draft else 0.0)
        specs[s] = [(r, w if w is not None else spare_w[s]) for r, w in sp]
        depth[s] = dmax
    ce = ring.corner_ext
    depth["T"] = max(depth["T"], ce["UL"][1], ce["UR"][1])
    depth["B"] = max(depth["B"], ce["LL"][1], ce["LR"][1])
    depth["L"] = max(depth["L"], ce["LL"][0], ce["UL"][0])
    depth["R"] = max(depth["R"], ce["LR"][0], ce["UR"][0])
    P.depth = depth
    # die: core + bus + gap inside the ring, and every side long enough for its pads
    cb = block.obox
    cw, ch = cb[2] - cb[0], cb[3] - cb[1]
    W = cw + 2 * (BUS_W + CORE_GAP) + depth["L"] + depth["R"]
    H = ch + 2 * (BUS_W + CORE_GAP) + depth["T"] + depth["B"]
    need = {s: sum(w for _, w in specs[s]) for s in "TRBL"}
    W = max(W, ce["UL"][0] + ce["UR"][0] + need["T"], ce["LL"][0] + ce["LR"][0] + need["B"])
    H = max(H, ce["LL"][1] + ce["UL"][1] + need["L"], ce["LR"][1] + ce["UR"][1] + need["R"])
    fu = ring.fu
    W = q(ce["UL"][0] + ce["UR"][0] + math.ceil((W - ce["UL"][0] - ce["UR"][0]) / fu - 1e-9) * fu)
    H = q(ce["LL"][1] + ce["UL"][1] + math.ceil((H - ce["LL"][1] - ce["UL"][1]) / fu - 1e-9) * fu)
    P.W, P.H = W, H
    P.open = (depth["L"], depth["B"], W - depth["R"], H - depth["T"])
    oc = center(P.open)
    block.place(q(oc[0] - cw / 2), q(oc[1] - ch / 2))
    P.core = block.box
    split = block.cfg["split"]
    P.split_x = None if split is None else q(P.core[0] + split)
    lim = {"T": (ce["UL"][0], W - ce["UR"][0]), "B": (ce["LL"][0], W - ce["LR"][0]),
           "L": (ce["LL"][1], H - ce["UL"][1]), "R": (ce["LR"][1], H - ce["UR"][1])}
    P.lim = lim
    # ring items
    P.items, P.corners, P.fillers, P.bonds, P.gaps = [], [], [], [], []
    for s in "TRBL":
        a, b = lim[s]
        los = layout_side(s, specs[s], a, b, fu, P.split_x)
        for (r, w), lo in zip(specs[s], los):
            if r["role"] == "spare":
                bx = box_pa(1 if s in "TB" else 0, 0, 0, lo, lo + w)
                P.items.append(Item("spare", r["name"], s, None, None, 0, 0, bx, r, "spare"))
                continue
            m = ring.master(r["role"], s)
            o = ring.orient(s, m)
            off = ring.offset(s)
            x, y, bx = place_on(m, o, s, lo, off, W, H)
            kind = "cut" if r["role"] == "cut" else "pad"
            pre = "XCUT_" if kind == "cut" else "XP_"
            P.items.append(Item(kind, pre + r["name"], s, m, o, x, y, bx, r, r["role"]))
    for c in getattr(ring, "corners", []):
        px = W if c["quad"][1] == "R" else 0.0
        py = H if c["quad"][0] == "U" else 0.0
        m = ring.p.masters[(c["lib"], c["cell"])]
        x, y = q(px + c["dx"]), q(py + c["dy"])
        bx = shift(tbox(m.outline(), c["orient"]), x, y)
        P.corners.append(Item("corner", f"XCORNER_{c['quad']}_{len(P.corners)}", None, m, c["orient"], x, y, bx))
    # gaps -> fillers (draft: shaded only)
    for s in "TRBL":
        a, b = lim[s]
        its = sorted([i for i in P.items if i.side == s and i.kind != "spare"], key=lambda i: along(s, i.box)[0])
        x, prev = a, None
        segs = []
        for i in its:
            lo, hi = along(s, i.box)
            if lo > x + 1e-6:
                segs.append((x, lo, prev, i))
            x, prev = max(x, hi), i
        if b > x + 1e-6:
            segs.append((x, b, prev, None))
        for lo, hi, left, right in segs:
            dom = gap_domain(s, lo, hi, left, right, P)
            P.gaps.append((s, lo, hi, dom))
            if ring.draft:
                continue
            ms = ring.fillers.get(dom, []) + ring.fillers.get("", [])
            o = ring.filler_orient(s)
            wmap = {}
            for m in ms:
                wmap.setdefault(int(round(m_along(m, o, s) / GRID)), m)
            pick = fill_gap(int(round((hi - lo) / GRID)), sorted(wmap))
            if pick is None:
                die(f"side {s}: gap {lo:.3f}..{hi:.3f} ({dom}) cannot be filled exactly with the fillers "
                    f"{sorted(v * GRID for v in wmap)}")
            x = lo
            for u in pick:
                m = wmap[u]
                fx, fy, fb = place_on(m, o, s, x, ring.filler_offset(s), W, H)
                P.fillers.append(Item("filler", f"XF_{s}{len(P.fillers)}", s, m, o, fx, fy, fb))
                x = q(x + u * GRID)
    # bond pads
    if not ring.draft:
        for it in P.items:
            if it.kind != "pad":
                continue
            row = ring.cell_row(it.role)
            if row["bond"] in ("", "-"):
                continue
            blib, bcell = row["bond"].split("/", 1)
            bm = ring._need(blib, bcell)
            rec = ring.bond(it.side, it.m)
            if rec is None:
                die(f"{it.name}: the example has no bond pad on side {it.side} to copy the position from")
            bo, d_al, d_pe = rec
            ax = 0 if it.side in "TB" else 1
            cal = center(it.box)[ax] + d_al
            cpe = {"T": H - d_pe, "B": d_pe, "L": d_pe, "R": W - d_pe}[it.side]
            cx, cy = (cal, cpe) if ax == 0 else (cpe, cal)
            tb = tbox(bm.bbox, bo)
            bc = center(tb)
            x, y = q(cx - bc[0]), q(cy - bc[1])
            P.bonds.append(Item("bond", "XB_" + it.row["name"], it.side, bm, bo, x, y, shift(tb, x, y), it.row))
    # keep-out boxes: every ring cell and the core
    for it in P.items + P.corners + P.fillers:
        if it.kind != "spare":
            g.keep.append((it.box, it.name))
    g.keep.append((P.core, "XCORE"))
    make_buses(P, g)
    errors = []
    pad_stubs(P, g, errors)
    routes(P, g, errors)
    straps(P, g)
    labels(P)
    P.errors = errors
    return P


def gap_domain(side, lo, hi, left, right, P):
    for nb in (left, right):
        if nb is not None and nb.kind == "pad" and nb.row["domain"] in DOMAINS:
            # nearest non-cut neighbour; a cut between them would have been the neighbour
            return nb.row["domain"]
    if side in SIDE_DOMAIN:
        return SIDE_DOMAIN[side]
    cuts = [i for i in P.items if i.side == side and i.kind == "cut"]
    if cuts:
        return "CIM" if (lo + hi) / 2 < along(side, cuts[0].box)[0] else "DIG"
    return "DIG"


def make_buses(P, g):
    O = P.open
    P.tracks = []
    cut_rng = {}
    for s in "TB":
        cs = [i for i in P.items if i.side == s and i.kind == "cut"]
        if cs:
            cut_rng[s] = along(s, cs[0].box)
    for dom, nets in TRACK_NETS.items():
        for k, net in enumerate(nets):
            off = TRACK_INSET + k * (TRACK_W + TRACK_S)
            segs = []
            if dom == "CIM":
                if "T" not in cut_rng or "B" not in cut_rng:
                    die("no cut (PRCUTA) on side T or B: cannot end the CIM bus")
                xt, xb = cut_rng["T"][0] - CUT_CLEAR, cut_rng["B"][0] - CUT_CLEAR
                v = (O[0] + off, O[1] + off, O[0] + off + TRACK_W, O[3] - off)
                segs = [("L", v), ("T", (O[0] + off, O[3] - off - TRACK_W, xt, O[3] - off)),
                        ("B", (O[0] + off, O[1] + off, xb, O[1] + off + TRACK_W))]
            else:
                xt = cut_rng["T"][1] + CUT_CLEAR if "T" in cut_rng else O[0] + off
                xb = cut_rng["B"][1] + CUT_CLEAR if "B" in cut_rng else O[0] + off
                v = (O[2] - off - TRACK_W, O[1] + off, O[2] - off, O[3] - off)
                segs = [("R", v), ("T", (xt, O[3] - off - TRACK_W, O[2] - off, O[3] - off)),
                        ("B", (xb, O[1] + off, O[2] - off, O[1] + off + TRACK_W))]
            for s, b in segs:
                if b[2] - b[0] < TRACK_W or b[3] - b[1] < TRACK_W:
                    die(f"{dom} bus {net} on side {s} is too short; move the cut")
                b = qb(b)
                P.tracks.append(dict(dom=dom, net=net, side=s, n=BUS_N[s], box=b))
                g.commit([(f"M{BUS_N[s]}", b, net, "bus", None)], [])
            vb = qb(segs[0][1])
            for s, b in segs[1:]:
                m, c = via_array(6, 7, inter(vb, qb(b)), net)
                g.commit(m, c)


def find_track(P, side, net, s_c, w):
    for t in P.tracks:
        if t["side"] == side and t["net"] == net:
            lo, hi = along(side, t["box"])
            if lo <= s_c - w / 2 + 1e-6 and s_c + w / 2 <= hi + 1e-6:
                return t
    return None


def to_track(P, d, pt_p1, s_c, w, n, t, net, side):
    """Stub on M<n> from p1 (stack near side) to the far face of track t, and the vias on it."""
    ax = 0 if d[1] == "x" else 1
    rect = box_pa(ax, pt_p1, far_face(d, t["box"]), s_c - w / 2, s_c + w / 2)
    m, c = via_array(n, t["n"], inter(rect, t["box"]), net)
    return [(f"M{n}", rect, net, "stub", None)] + m, c


def pad_pin(it, term, target_n):
    """The pad's pin shape for `term` at its core-side edge, on the layer nearest M<target_n>."""
    face = inner_face(it.side, it.box)
    near = []
    for lay, pur, b in it.pin_shapes(term):
        if not is_metal(lay):
            continue
        # the pin's face toward the core must be at the cell's inner edge
        dist = abs(inner_face(it.side, b) - face)
        if dist <= 1.0:
            near.append((lay, b))
    if not near:
        return None
    return min(near, key=lambda s: (abs(mnum(s[0]) - target_n), -area(s[1])))


def pad_stubs(P, g, errors):
    """Supply pads (core_term) and tie terminals to the bus of their side."""
    P.stubs = 0
    for it in P.items:
        if it.kind != "pad":
            continue
        row = P.ring.cell_row(it.role)
        dom = it.row["domain"]
        jobs = []
        core_net = it.row["core"]
        if it.role not in SIGNAL_ROLES and row["core_term"] not in ("", "-") and core_net not in ("", "-"):
            jobs.append((row["core_term"], core_net, SUPPLY_W))
        for tt in [t for t in row["tie_terms"].split(";") if t.strip()]:
            term, val = [v.strip() for v in tt.split("=", 1)]
            net = DOMAINS[dom][val[1:]] if val.startswith("@") else val
            jobs.append((term, net, TIE_W))
        for term, net, wmax in jobs:
            s = it.side
            tn = STUB_N[s]
            pin = pad_pin(it, term, tn)
            if pin is None:
                errors.append(f"{it.name}: no {term} pin shape at its core-side edge")
                continue
            lay, b = pin
            lo, hi = along(s, b)
            w = q(min(wmax, hi - lo))
            s_c = q((lo + hi) / 2)
            t = find_track(P, s, net, s_c, w)
            if t is None:
                errors.append(f"{it.name} {term}: no {net} bus track on side {s} at {s_c:.2f} "
                              f"(is the pad in the right domain? TRACK_NETS)")
                continue
            try:
                sh, cu, pt, p1 = exit_shapes(PADDIR[s], inner_face(s, it.box), lay, b, s_c, w, tn, net, it.name)
                sh2, cu2 = to_track(P, PADDIR[s], p1, s_c, w, tn, t, net, s)
            except RouteError as e:
                errors.append(f"{it.name} {term}: {e}")
                continue
            bad = g.conflicts(sh + sh2)
            if bad:
                errors.append(f"{it.name} {term} -> {net}: " + "; ".join(bad[:3]))
                continue
            g.commit(sh + sh2, cu + cu2)
            P.stubs += 1


# local frame: the core edge E becomes the right edge, routes leave in +u
def to_l(E, p):
    x, y = p
    return {"R": (x, y), "L": (-x, y), "T": (y, x), "B": (-y, x)}[E]


def to_c(E, p):
    u, v = p
    return {"R": (u, v), "L": (-u, v), "T": (v, u), "B": (v, -u)}[E]


def box_l(E, b):
    a, c = to_l(E, (b[0], b[1])), to_l(E, (b[2], b[3]))
    return (min(a[0], c[0]), min(a[1], c[1]), max(a[0], c[0]), max(a[1], c[1]))


def clean(pts):
    out = []
    for p in pts:
        p = (q(p[0]), q(p[1]))
        if out and abs(out[-1][0] - p[0]) < 1e-6 and abs(out[-1][1] - p[1]) < 1e-6:
            continue
        out.append(p)
    k = 1
    while k < len(out) - 1:
        a, b, c = out[k - 1], out[k], out[k + 1]
        if (abs(a[0] - b[0]) < 1e-6 and abs(b[0] - c[0]) < 1e-6) or (abs(a[1] - b[1]) < 1e-6 and abs(b[1] - c[1]) < 1e-6):
            out.pop(k)
        else:
            k += 1
    return out


def poly_shapes(pts, net):
    shapes, cuts = [], []
    h = SIG_W / 2
    for a, b in zip(pts, pts[1:]):
        if abs(a[1] - b[1]) < 1e-6:
            n = H_N
        elif abs(a[0] - b[0]) < 1e-6:
            n = V_N
        else:
            raise RouteError("diagonal segment")
        shapes.append((f"M{n}", qb((min(a[0], b[0]) - h, min(a[1], b[1]) - h, max(a[0], b[0]) + h, max(a[1], b[1]) + h)),
                       net, "route", None))
    for p in pts[1:-1]:
        m, c = via_array(H_N, V_N, (p[0] - h, p[1] - h, p[0] + h, p[1] + h), net)
        shapes += m
        cuts += c
    return shapes, cuts


def routes(P, g, errors):
    """Signal pads -> the core's pins of the same net."""
    P.routes = []
    pins = defaultdict(list)
    for name, net, lay, b in P.block.chip_pins():
        E, d = nearest_side(b, P.core)
        if d <= EDGE_TOL:
            pins[net].append((E, lay, b))
    sig = [i for i in P.items if i.kind == "pad" and i.role in SIGNAL_ROLES and i.row["core"] not in ("", "-")]
    for it in sig:
        net = it.row["core"]
        cands = pins.get(net, [])
        if not cands:
            errors.append(f"{it.name}: the core has no pin or label {net} at its edge")
            continue
        E, blay, bb = sorted(cands, key=lambda c: 0 if c[0] == it.side else 1)[0]   # same side first
        row = P.ring.cell_row(it.role)
        first_n = H_N if E in "LR" else V_N
        last_n = H_N if it.side in "LR" else V_N
        pp = pad_pin(it, row["core_term"], last_n)
        if pp is None:
            errors.append(f"{it.name}: no {row['core_term']} pin shape at its core-side edge")
            continue
        try:
            bsh, bcu, Pb, _ = exit_shapes(OUTDIR[E], outer_face(E, P.core), blay, bb,
                                          q(sum(along(E, bb)) / 2), SIG_W, first_n, net, "XCORE")
            psh, pcu, Pp, _ = exit_shapes(PADDIR[it.side], inner_face(it.side, it.box), pp[0], pp[1],
                                          q(sum(along(it.side, pp[1])) / 2), SIG_W, last_n, net, it.name)
        except RouteError as e:
            errors.append(f"{it.name}: {e}")
            continue
        done = None
        last_bad = []
        for pts in route_candidates(P, E, it.side, Pb, Pp):
            try:
                sh, cu = poly_shapes(clean(pts), net)
            except RouteError:
                continue
            bad = g.conflicts(bsh + psh + sh)
            if not bad:
                done = (pts, sh, cu)
                break
            last_bad = bad
        if done is None:
            errors.append(f"{it.name} -> core {net}: no free channel ({'; '.join(last_bad[:2]) or 'no candidate'})")
            continue
        pts, sh, cu = done
        g.commit(bsh + psh + sh, bcu + pcu + cu)
        P.routes.append((net, clean(pts)))


def route_candidates(P, E, pad_side, Pb, Pp):
    """Polylines (chip coordinates) from the core exit Pb (edge E) to the pad exit Pp."""
    core = box_l(E, P.core)
    opn = box_l(E, P.open)
    b, p = to_l(E, Pb), to_l(E, Pp)
    iu, iv = to_l(E, INWARD[pad_side])
    keep = EXT_OUT + STRAP_W + CH_MARGIN + SIG_W / 2
    u0 = core[2] + keep
    chans = []
    u = u0
    while u < opn[2] - CH_MARGIN - SIG_W / 2:
        chans.append(q(u))
        u += SIG_PITCH
    out = []
    if iu == -1:                       # pad on the same side as the pin edge: Z
        if abs(b[1] - p[1]) < 1e-6:
            out.append([b, p])
        for uc in chans:
            if uc < p[0] - SIG_W - CHECK_SPACE:
                out.append([b, (uc, b[1]), (uc, p[1]), p])
    elif iv != 0:                      # pad on a perpendicular side
        below = iv == 1
        rows = []
        v = core[1] - keep if below else core[3] + keep
        lim_v = opn[1] + CH_MARGIN + SIG_W / 2 if below else opn[3] - CH_MARGIN - SIG_W / 2
        while (v > lim_v) if below else (v < lim_v):
            rows.append(q(v))
            v += -SIG_PITCH if below else SIG_PITCH
        if p[0] >= u0:
            out.append([b, (p[0], b[1]), p])
        for uc in chans:
            for vr in rows:
                out.append([b, (uc, b[1]), (uc, vr), (p[0], vr), p])
    else:
        raise RouteError(f"pad on side {pad_side} is opposite the core pin edge {E}")
    return [[to_c(E, x) for x in pts] for pts in out]


def straps(P, g):
    """Core supply labels / pins at the core's edge -> the bus track of their net on that side."""
    P.strap_count = Counter()
    P.dropped = []
    nets = {n for ns in TRACK_NETS.values() for n in ns}
    seen = set()
    for name, net, lay, b in P.block.chip_pins():
        if net not in nets:
            continue
        E, d = nearest_side(b, P.core)
        if d > EDGE_TOL:
            continue
        lo, hi = along(E, b)
        w = q(min(STRAP_W, hi - lo))
        key = (E, q(lo), q(hi), net)
        if key in seen:
            continue
        seen.add(key)
        s_c = q((lo + hi) / 2)
        where = f"{name} ({net}) {lay} edge {E} at {s_c:.2f}"
        if w < MIN_STRAP:
            P.dropped.append(f"{where}: metal only {w} wide")
            continue
        t = find_track(P, E, net, s_c, w)
        if t is None:
            P.dropped.append(f"{where}: no {net} track there (other domain or past the cut)")
            continue
        try:
            sh, cu, pt, p1 = exit_shapes(OUTDIR[E], outer_face(E, P.core), lay, b, s_c, w, STUB_N[E], net, "XCORE")
            sh2, cu2 = to_track(P, OUTDIR[E], p1, s_c, w, STUB_N[E], t, net, E)
        except RouteError as e:
            P.dropped.append(f"{where}: {e}")
            continue
        bad = g.conflicts(sh + sh2)
        if bad:
            P.dropped.append(f"{where}: {bad[0]}")
            continue
        g.commit(sh + sh2, cu + cu2)
        P.strap_count[net] += 1


def labels(P):
    """One label + pin per pad: on its bond pad, else on its pad_term pin shape."""
    P.labels = []
    if P.draft:
        return
    for it in P.items:
        if it.kind != "pad" or it.row["net"] in ("", "-"):
            continue
        bond = [b for b in P.bonds if b.row is it.row]
        row = P.ring.cell_row(it.role)
        if bond and P.ring.label_lp:
            lay, pur = P.ring.label_lp
            c = center(bond[0].box)
        else:
            sh = [(lay, b) for lay, pur, b in it.pin_shapes(row["pad_term"]) if is_metal(lay)]
            if not sh:
                die(f"{it.name}: no bond pad label layer learned and no {row['pad_term']} pin shape to label")
            lay, b = max(sh, key=lambda s: (mnum(s[0]), area(s[1])))
            pur = "pin"
            c = center(b)
        P.labels.append((it.row["net"], it.row["name"], lay, pur, q(c[0]), q(c[1]), it.row["dir"]))


# ---------------------------------------------------------------- outputs
def summary(P):
    W, H = P.W, P.H
    o, c = P.open, P.core
    L = [f"die {W:.1f} x {H:.1f} um = {W * H / 1e6:.3f} mm^2 ({'DRAFT, ASSUMED pad sizes' if P.draft else 'from the probes'})",
         f"ring depth T {P.depth['T']:.1f}  B {P.depth['B']:.1f}  L {P.depth['L']:.1f}  R {P.depth['R']:.1f} um",
         f"opening {o[2] - o[0]:.1f} x {o[3] - o[1]:.1f} um; core {P.block.cell} {c[2] - c[0]:.1f} x {c[3] - c[1]:.1f} um "
         f"at ({c[0]:.3f}, {c[1]:.3f})" + (f"; CIM | DIG split at x = {P.split_x:.1f}" if P.split_x is not None else ""),
         f"pads {sum(1 for i in P.items if i.kind == 'pad')}, cuts {sum(1 for i in P.items if i.kind == 'cut')}, "
         f"corners {len(P.corners)}, fillers {len(P.fillers)}, bond pads {len(P.bonds)}",
         f"bus tracks {len(P.tracks)}, pad stubs {P.stubs}, signal routes {len(P.routes)}, "
         f"straps {dict(P.strap_count)} ({len(P.dropped)} dropped)",
         f"shapes {len(P.gen.metal)} metal, {len(P.gen.cuts)} via cuts; errors {len(P.errors)}"]
    return L


def write_check(P, path):
    L = ["chip_gen check (local; do not commit: it lists TSMC pad-cell positions)", ""] + summary(P) + [""]
    L += ["errors:"] + [f"  {e}" for e in P.errors] + [""]
    if not P.draft:
        nets = sorted({n for ns in TRACK_NETS.values() for n in ns})
        L += ["straps per net (0 = that supply never reaches the core):"]
        L += [f"  {n}: {P.strap_count.get(n, 0)}" for n in nets]
        L += ["", f"core labels without metal under them: {len(P.block.unrouted)}"]
        L += [f"  {t}" for t in sorted(set(P.block.unrouted))[:50]]
    L += ["", "dropped straps:"] + [f"  {d}" for d in P.dropped]
    path.write_text("\n".join(L) + "\n", encoding="utf-8")


def sch_items(P):
    """Schematic instances: lib cell name ((term net) ...)."""
    ring = P.ring
    out, warn = [], []
    for it in P.items + P.bonds:
        if it.kind not in ("pad", "cut", "bond"):
            continue
        key = (it.m.lib, it.m.cell)
        if it.kind != "pad" and key not in ring.sch_masters:
            continue
        conns = {}
        if it.kind == "bond":
            terms = list(it.m.pins)
            if terms:
                conns[terms[0]] = it.row["net"]
        else:
            row = ring.cell_row(it.role)
            dom = it.row["domain"]
            if row["pad_term"] not in ("", "-") and it.row["net"] not in ("", "-"):
                conns[row["pad_term"]] = it.row["net"]
            if row["core_term"] not in ("", "-") and it.row["core"] not in ("", "-"):
                if conns.get(row["core_term"], it.row["core"]) != it.row["core"]:
                    die(f"{it.name}: {row['core_term']} would be both {conns[row['core_term']]} and {it.row['core']}")
                conns[row["core_term"]] = it.row["core"]
            for spec in (row["tie_terms"], row["ring_terms"]):
                for tt in [t for t in spec.split(";") if t.strip()]:
                    term, val = [v.strip() for v in tt.split("=", 1)]
                    if val.startswith("@"):
                        if dom not in DOMAINS or val[1:] not in DOMAINS[dom]:
                            die(f"{it.name}: {val} has no meaning in domain {dom} (DOMAINS)")
                        val = DOMAINS[dom][val[1:]]
                    conns[term] = val
            if it.kind == "pad" and ring.sch_masters and key not in ring.sch_masters:
                warn.append(f"{it.name}: {key[1]} is not in the example schematic; check its symbol pins")
        out.append((it.m.lib, it.m.cell, it.name, sorted(conns.items())))
    return out, warn


def ports(rows):
    seen, out = set(), []
    for r in rows:
        n = r["net"]
        if n in ("", "-") or n in seen:
            continue
        seen.add(n)
        out.append((n, r["dir"] or "inputOutput"))
    return out


SKILL = r''';; ---------------------------------------------------------------- code
procedure(chOpenW(cell)
  foreach(x dbGetOpenCellViews()
    when(and(x~>libName == chLib x~>cellName == cell x~>viewName == "layout") dbPurge(x)))
  dbOpenCellViewByType(chLib cell "layout" "maskLayout" "w"))

procedure(chPlace(cv insts)
  let((m n)
    n = 0
    foreach(i insts
      m = dbOpenCellViewByType(nth(0 i) nth(1 i) "layout" "" "r")
      if(!m then printf("CH ERROR: no layout %s/%s (%s)\n" nth(0 i) nth(1 i) nth(2 i))
       else
        dbCreateInst(cv m nth(2 i) list(nth(3 i) nth(4 i)) nth(5 i))
        n = plus(n 1)))
    n))

procedure(chBoundary(cv)
  errset(dbCreatePRBoundary(cv list(list(0.0 0.0) list(chDieW 0.0) list(chDieW chDieH) list(0.0 chDieH)))))

;; chip_padframe: corners, pads, cuts, fillers, bond pads (no wires, no labels)
procedure(chPadframe()
  let((cv n)
    cv = chOpenW(chFrameCell)
    n = chPlace(cv chFrameInsts)
    chBoundary(cv)
    dbSave(cv)
    dbClose(cv)
    printf("CH: %s/%s/layout: %d of %d instances\n" chLib chFrameCell n length(chFrameInsts))
    n == length(chFrameInsts)))

;; chip_top: chip_padframe (run chPadframe() first) + the core + buses, stubs, straps, routes,
;; and a label + pin on every bond pad
procedure(chTop()
  let((cv n fig net)
    cv = chOpenW(chTopCell)
    n = chPlace(cv chTopInsts)
    foreach(s chShapes
      dbCreateRect(cv list(nth(0 s) "drawing") list(list(nth(1 s) nth(2 s)) list(nth(3 s) nth(4 s)))))
    foreach(p chPins
      fig = dbCreateRect(cv list(nth(2 p) nth(3 p))
                         list(list(difference(nth(4 p) 1.0) difference(nth(5 p) 1.0)) list(plus(nth(4 p) 1.0) plus(nth(5 p) 1.0))))
      net = dbMakeNet(cv nth(0 p))
      unless(net~>term dbCreateTerm(net nth(0 p) nth(6 p)))
      dbCreatePin(net fig nth(1 p))
      dbCreateLabel(cv list(nth(2 p) nth(3 p)) list(nth(4 p) nth(5 p)) nth(0 p) "centerCenter" "R0" "roman" chLabelH))
    chBoundary(cv)
    dbSave(cv)
    dbClose(cv)
    printf("CH: %s/%s/layout: %d of %d instances, %d shapes, %d pins\n" chLib chTopCell n length(chTopInsts)
           length(chShapes) length(chPins))
    n == length(chTopInsts)))

procedure(chTake(l n)
  let((out)
    while(and(l greaterp(n 0)) out = cons(car(l) out) l = cdr(l) n = difference(n 1))
    reverse(out)))

;; The core's symbol pins, each on the chip_top net chCoreNets gives (else its own name)
procedure(chCoreConns()
  let((m out)
    m = dbOpenCellViewByType(chCoreLib chCoreCell "symbol" "" "r")
    if(!m then
      printf("CH ERROR: no symbol %s/%s\n" chCoreLib chCoreCell)
     else
      foreach(tn m~>terminals~>name
        out = cons(list(tn or(cadr(assoc(tn chCoreNets)) tn)) out)))
    reverse(out)))

;; chip_top schematic + symbol (for LVS): the pads, cuts and bond pads the example's schematic
;; has, and the core. Uses the helpers of mem_ams_build.il.
procedure(chSchematic()
  let((cv x pads)
    unless(fboundp('memPut)
      unless(chMemBuild error("chSchematic: mem_ams_build.il not in ~/CRN65GP/mem_ams/ or ~/CRN65GP/full_chip/"))
      load(chMemBuild))
    memErrors = 0
    memEnsureSch()
    memFresh(chLib chTopCell "schematic")
    cv = dbOpenCellViewByType(chLib chTopCell "schematic" "schematic" "w")
    x = memPinColumn(cv 0.0 chPorts)
    pads = setof(s chSchInsts memHasSym(nth(0 s) nth(1 s)))
    foreach(s chSchInsts
      unless(memHasSym(nth(0 s) nth(1 s))
        memErr(sprintf(nil "no symbol %s/%s: %s left out" nth(0 s) nth(1 s) nth(2 s)))))
    while(pads
      x = memColumn(cv x chTake(pads 10))
      pads = nthcdr(10 pads))
    x = memColumn(cv x list(list(chCoreLib chCoreCell "XCORE" chCoreConns())))
    memFinish(cv)
    memSymbol(chLib chTopCell chPorts)
    printf("CH: %s/%s schematic, %d MEM errors\n" chLib chTopCell memErrors)
    memErrors == 0))
'''


def write_skill(P, path, sch, ports_):
    L = []
    w = L.append
    w(";; chip_build.il - GENERATED by scripts/full_chip/chip_gen.py from pad_list.csv, pad_cells.csv")
    w(";; and the chip_probe.il outputs. Do not edit; change the inputs and run chip_gen.py again.")
    w(";; Local file (reports/full_chip/local/): it holds TSMC pad-cell positions. Do not commit.")
    w(";;")
    w(";; Usage in CIW (pack_full_chip.sh puts it in ~/CRN65GP/full_chip/; chSchematic loads")
    w(";; mem_ams_build.il from ~/CRN65GP/mem_ams/ or, if not there, from the package):")
    w(';;   load("~/CRN65GP/full_chip/chip_build.il")')
    w(f";;   chPadframe()   ; writes {LIB}/{FRAME}/layout (overwrites it)")
    w(f";;   chTop()        ; writes {LIB}/{TOP}/layout: {FRAME} + {P.block.lib}/{P.block.cell} + wires + labels")
    w(f";;   chSchematic()  ; writes {LIB}/{TOP}/schematic and symbol (for LVS)")
    w(";; Then Calibre DRC, LVS and PEX on chip_top (scripts/full_chip/README.md).")
    w(";;")
    for s in summary(P):
        w(";; " + s)
    w("")
    w(f'chLib = "{LIB}"')
    w(f'chFrameCell = "{FRAME}"')
    w(f'chTopCell = "{TOP}"')
    w(f'chCoreLib = "{P.block.lib}"')
    w(f'chCoreCell = "{P.block.cell}"')
    w('chMemBuild = car(setof(f list("~/CRN65GP/mem_ams/mem_ams_build.il" "~/CRN65GP/full_chip/mem_ams_build.il") isFile(f)))')
    w(f"chDieW = {fmt(P.W)}")
    w(f"chDieH = {fmt(P.H)}")
    w(f"chLabelH = {fmt(LABEL_H)}")
    w("chCoreNets = '(" + " ".join(f'("{a}" "{b}")' for a, b in P.block.cfg["nets"].items()) + ")")
    w("chPorts = '(" + " ".join(f'("{n}" "{d}")' for n, d in ports_) + ")")
    w(";; instances: lib cell name x y orient")
    w("chFrameInsts = '(")
    for it in P.corners + [i for i in P.items if i.kind != "spare"] + P.fillers + P.bonds:
        w(f'  ("{it.m.lib}" "{it.m.cell}" "{it.name}" {fmt(it.x)} {fmt(it.y)} "{it.o}")')
    w(")")
    w("chTopInsts = '(")
    w(f'  ("{LIB}" "{FRAME}" "XPADFRAME" 0 0 "R0")')
    w(f'  ("{P.block.lib}" "{P.block.cell}" "XCORE" {fmt(P.block.x0)} {fmt(P.block.y0)} "R0")')
    w(")")
    w(";; shapes: layer x1 y1 x2 y2 (purpose drawing); metal first, then via cuts")
    w("chShapes = '(")
    for lay, b, net, kind, own in P.gen.metal:
        w(f'  ("{lay}" {" ".join(fmt(v) for v in b)})')
    for lay, b in P.gen.cuts:
        w(f'  ("{lay}" {" ".join(fmt(v) for v in b)})')
    w(")")
    w(";; pins: net pin-name layer purpose x y direction (a 2 x 2 um pin shape and a label at x y)")
    w("chPins = '(")
    for net, name, lay, pur, x, y, d in P.labels:
        w(f'  ("{net}" "{name}" "{lay}" "{pur}" {fmt(x)} {fmt(y)} "{d or "inputOutput"}")')
    w(")")
    w(";; schematic instances: lib cell name ((term net) ...)")
    w("chSchInsts = '(")
    for lib, cell, name, conns in sch:
        w(f'  ("{lib}" "{cell}" "{name}" (' + " ".join(f'("{t}" "{n}")' for t, n in conns) + "))")
    w(")")
    w("")
    w(SKILL)
    path.write_text("\n".join(L) + "\n", encoding="utf-8")


ROLE_COLORS = {"dig_in": "#2f6fd6", "dig_out": "#2f6fd6", "core_vdd": "#2e9d4f", "core_vss": "#2e9d4f",
               "io_vdd": "#9b3fc8", "io_vss": "#9b3fc8", "cim_vdd": "#e08a1e", "cim_vss": "#e08a1e",
               "esd_vdd": "#8c564b", "esd_vss": "#8c564b", "cut": "#d63b3b", "spare": "#ffffff"}
NET_COLORS = {"VDD_CIM": "#e08a1e", "VDD_DIG": "#2e9d4f", "VSS": "#444444"}
LAYER_COLORS = {"M3": "#2f6fd6", "M4": "#e08a1e", "M6": "#d63b3b", "M7": "#7a4a20"}


def draw(P, path, title):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.patches import Rectangle

    fig, ax = plt.subplots(figsize=(11, 11 * P.H / P.W + 0.6))
    R = lambda b, **kw: ax.add_patch(Rectangle((b[0], b[1]), b[2] - b[0], b[3] - b[1], **kw))
    R((0, 0, P.W, P.H), fill=False, lw=1.2, ec="black")
    for s, lo, hi, dom in P.gaps:
        ax_ = 0 if s in "TB" else 1
        d = P.depth[s]
        b = {"T": (lo, P.H - d, hi, P.H), "B": (lo, 0, hi, d), "L": (0, lo, d, hi), "R": (P.W - d, lo, P.W, hi)}[s]
        R(b, fc="#e8e8e8" if dom == "DIG" else "#f6e7d4", ec="none")
    if P.draft:
        ce = P.ring.corner_ext
        for qd, (ex, ey) in ce.items():
            x = P.W - ex if qd[1] == "R" else 0.0
            y = P.H - ey if qd[0] == "U" else 0.0
            R((x, y, x + ex, y + ey), fc="#888888", ec="black", lw=0.5)
    for it in P.corners:
        R(it.box, fc="#888888", ec="black", lw=0.5)
    for it in P.fillers:
        R(it.box, fc="#d8d8d8", ec="#bbbbbb", lw=0.2)
    for it in P.items:
        R(it.box, fc=ROLE_COLORS.get(it.role, "#cccccc"), ec="black", lw=0.6, alpha=0.55 if it.kind != "spare" else 1)
        c = center(it.box)
        txt = it.row["name"] if it.kind != "spare" else "spare"
        rot = 90 if it.side in "TB" else 0
        ax.text(c[0], c[1], txt, ha="center", va="center", rotation=rot, fontsize=6.5)
    for it in P.bonds:
        R(it.box, fill=False, ec="black", lw=0.5, ls=":")
    o = P.open
    R(o, fill=False, ec="#999999", lw=0.6, ls="--")
    for lay, b, net, kind, own in P.gen.metal:
        if kind == "bus":
            R(b, fc=NET_COLORS.get(net, "#444444"), ec="none", alpha=0.8)
        elif kind in ("stub", "route", "wire", "exit"):
            col = LAYER_COLORS.get(lay, "#555555")
            if kind == "stub":
                col = NET_COLORS.get(net, col)
            R(b, fc=col, ec=col, lw=0.4, alpha=0.9)
    R(P.core, fc="#ffffff", ec="black", lw=1.0)
    if P.block.parts:
        for name, px, py, pw, ph in P.block.parts:
            b = (P.core[0] + px, P.core[1] + py, P.core[0] + px + pw, P.core[1] + py + ph)
            R(b, fc="#f6e7d4" if name == "mem_arrays" else "#e3f1e6", ec="black", lw=0.6)
            ax.text(*center(b), f"{name}\n{pw:.0f} x {ph:.0f}", ha="center", va="center", fontsize=8)
    else:
        ax.text(*center(P.core), f"{P.block.cell}", ha="center", va="center", fontsize=9)
    if P.split_x is not None:
        ax.plot([P.split_x, P.split_x], [0, P.H], color="#d63b3b", lw=0.6, ls=":")
    ax.set_xlim(-10, P.W + 10)
    ax.set_ylim(-10, P.H + 10)
    ax.set_aspect("equal")
    ax.set_xlabel("x (um)")
    ax.set_ylabel("y (um)")
    ax.set_title(title, fontsize=10)
    from matplotlib.patches import Patch
    leg = [Patch(fc=ROLE_COLORS[k], alpha=0.55, label=lab) for k, lab in
           (("dig_in", "signal pad"), ("core_vdd", "VDD_DIG / VSS pad"), ("cim_vdd", "VDD_CIM / VSS pad"),
            ("io_vdd", "VDDIO / VSSIO pad"), ("esd_vdd", "analog ESD pad"), ("cut", "PRCUTA cut"))]
    leg += [Patch(fc=NET_COLORS[n], label=f"bus {n}") for n in NET_COLORS]
    leg += [Patch(fc=LAYER_COLORS["M3"], label="signal M3"), Patch(fc=LAYER_COLORS["M4"], label="signal M4"),
            Patch(fc="#f6e7d4", label="CIM domain fill"), Patch(fc="#e8e8e8", label="DIG domain fill")]
    ax.legend(handles=leg, loc="upper left", bbox_to_anchor=(1.01, 1.0), fontsize=7, frameon=False)
    fig.tight_layout()
    path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(path, dpi=150)
    plt.close(fig)


def pinout(rows, by_role):
    L = ["| Side | # | Pad | Net on bond pad | Role | Domain | Dir | Core net | Cell (pad_cells.csv) |",
         "|---|---|---|---|---|---|---|---|---|"]
    for s in "TRBL":
        for r in sorted([r for r in rows if r["side"] == s], key=lambda r: r["order"]):
            c = by_role.get(r["role"])
            cell = f"{c['lib']}/{c['cell']}" if c else "-"
            L.append(f"| {s} | {r['order']} | {r['name']} | {r['net']} | {r['role']} | {r['domain']} | "
                     f"{r['dir']} | {r['core']} | {cell} |")
    return "\n".join(L)


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--draft", action="store_true", help="no probes: ASSUMED pad sizes, figure only")
    ap.add_argument("--pinout", action="store_true", help="print the pin list (markdown) and stop")
    ap.add_argument("--core", default="cim_core", choices=sorted(CORES))
    ap.add_argument("--local", type=Path, default=None, help="probe / output folder (default reports/full_chip/local)")
    ap.add_argument("--pads", type=Path, default=None, help="pad list (default scripts/full_chip/pad_list.csv)")
    ap.add_argument("--cells", type=Path, default=None, help="pad cells (default scripts/full_chip/pad_cells.csv)")
    a = ap.parse_args()
    global LOCAL, PAD_PROBE, PAD_LIST, PAD_CELLS
    if a.local:
        LOCAL = a.local.resolve()
        PAD_PROBE = LOCAL / "padframe_probe.txt"
    if a.pads:
        PAD_LIST = a.pads.resolve()
    if a.cells:
        PAD_CELLS = a.cells.resolve()
    rows = read_pads()
    cellrows, by_role = read_cells()
    if a.pinout:
        print(pinout(rows, by_role))
        return 0
    cfg = CORES[a.core]
    if a.draft:
        ring = DraftRing()
        block = Block(a.core, cfg)
    else:
        used = {r["role"] for r in rows if r["role"] in PAD_ROLES}
        ring = Ring(Probe(PAD_PROBE), cellrows, by_role, used)
        block = Block(a.core, cfg, Probe(LOCAL / f"{cfg['cell']}_probe.txt"))
    P = build(ring, rows, block)
    for s in summary(P):
        print(s)
    if a.draft:
        out = FIG / ("chip_plan_draft.png" if a.core == "cim_core" else f"chip_plan_draft_{a.core}.png")
        draw(P, out, f"chip_top plan, DRAFT (pad sizes ASSUMED, ring depth from DigAna): "
                     f"{P.W:.0f} x {P.H:.0f} um = {P.W * P.H / 1e6:.2f} mm^2")
        print(f"wrote {rel(out)}")
        for e in P.errors:
            print("ERROR", e)
        return 1 if P.errors else 0
    LOCAL.mkdir(parents=True, exist_ok=True)
    write_check(P, LOCAL / "chip_gen_check.txt")
    draw(P, LOCAL / "chip_plan.png", f"chip_top plan: {P.W:.1f} x {P.H:.1f} um = {P.W * P.H / 1e6:.3f} mm^2")
    print(f"wrote {rel(LOCAL / 'chip_gen_check.txt')}, chip_plan.png")
    if P.errors:
        for e in P.errors:
            print("ERROR", e)
        print("chip_build.il NOT written: fix the errors above (chip_gen_check.txt)")
        return 1
    sch, warn = sch_items(P)
    for x in warn:
        print("note:", x)
    missing = [n for ns in TRACK_NETS.values() for n in ns if P.strap_count.get(n, 0) == 0
               and any(t["net"] == n for t in P.tracks)]
    for n in sorted(set(missing)):
        print(f"WARNING: no strap reaches the core for {n}: the core has no {n} label / pin at its edge "
              f"over a {n} bus track (chip_gen_check.txt)")
    write_skill(P, LOCAL / "chip_build.il", sch, ports(rows))
    print(f"wrote {rel(LOCAL / 'chip_build.il')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
