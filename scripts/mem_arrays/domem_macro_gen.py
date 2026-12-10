#!/usr/bin/env python3
"""domem_macro_gen.py - plan the DOMEM macro layout (16x16 array + B08 periphery).

Reads reports/mem_array/mem_layout_probe.txt (cell sizes and pin positions, from
mem_layout_probe.il), places the cells, routes them, checks the spacing between the shapes it
draws, draws a preview, and writes scripts/mem_arrays/domem_macro_build.il for Virtuoso.

    py -3 scripts/mem_arrays/domem_macro_gen.py            # from the repo root

If reports/mem_array/domem_macro_map.txt exists (dmMap() in Virtuoso), domem_landing_fix.py moves
the via landings that would come too close to another net inside a cell (see that file).

Floorplan (all coordinates are the array's own, array at (0, 0) R0):
  left of the array   two columns of wl_buffer (R90), one per WL_A / WL_B row; WL out on M3 into
                      the M4 WL pins, inputs on M4 to the left edge, power on M2 straps and M3 rails
                      under the array
  above the array     bl_precharge row, two staggered sense_amp rows, write_driver row; bitlines
                      go up on M5 from the array pins, M4 jogs to each cell pin; M3 rails for
                      VDD / VSS / PRE_B / SAE / WE
  top-left            the three control drivers (PRE_B, SAE, WE), routed on M6 / M7
  power               the array's M5 straps (VSS left, VDD right) are extended to the top edge
Unverified: this is a plan for DRC / LVS, not a checked layout. The rules below are the usual
65 nm minimums with margin; Calibre decides.
"""
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PROBE = ROOT / "reports/mem_array/mem_layout_probe.txt"
OUT_IL = ROOT / "scripts/mem_arrays/domem_macro_build.il"
OUT_FIG = ROOT / "reports/mem_array/fig"

LIB = "final_project_lib"
CELL = "domem_macro"

# ---- rules (um) ----
GRID = 0.005
CUT = 0.10                 # via cut, every via layer
M1PAD = (0.10, 0.18)       # M1 landing pad (w, h) for orientation 'v'
PAD = (0.14, 0.38)         # M2..M7 landing pad; 0.0532 um^2 > min area
LW = 0.14                  # signal lines (M2 jogs, M3, M4, M5)
RW = 0.20                  # rails, straps, M6 / M7
EXT = 0.10                 # line extension past a via centre
SPACE = {"M1": 0.09, "M2": 0.10, "M3": 0.10, "M4": 0.10, "M5": 0.10, "M6": 0.10, "M7": 0.10}
CUT_SPACE = 0.10

# ---- floorplan knobs (um) ----
GAP_ARRAY_STRIP = 1.0      # array left edge to inner wl_buffer column
GAP_STRIP_COLS = 1.0       # between the two wl_buffer columns
LEFT_MARGIN = 1.5          # outer column to the macro left edge
PRE_RAIL_DY = 0.72         # PRE_B rail above the array top
PRE_DY = 1.52              # precharge row bottom above the array top
ROW_GAP = 1.0              # between periphery rows
PRE_BL_DX = 0.52           # precharge BL pin is this far right of its BL_B track
DRV_DX = 5.0               # drivers: left edge = outer column left edge + DRV_DX
DRV_GAP = 1.4              # between drivers
TRACK_DX = (1.45, 0.85, 0.25)  # M7 tracks for PRE_B, SAE, WE: this far left of the array
SA_VSS_M2 = (3.50, 0.065)  # sense_amp: point on its own M2 VSS rail for the VIA2 (master coordinates)


def q(v):
    return round(round(v / GRID) * GRID, 4)


# ---------------------------------------------------------------- probe
def parse_probe(path):
    cells, cur = {}, None
    box = r"\(([-\d.]+) ([-\d.]+)\)-\(([-\d.]+) ([-\d.]+)\)"
    for line in path.read_text(encoding="utf-8").splitlines():
        m = re.match(r"^== (\S+)/(\S+)", line)
        if m:
            cur = {"lib": m[1], "pins": {}, "bbox": None}
            cells[m[2]] = cur
            continue
        if cur is None:
            continue
        m = re.match(r"^\s+bBox\s+" + box, line)
        if m:
            cur["bbox"] = tuple(map(float, m.groups()))
            continue
        m = re.match(r"^\s+pin (\S+)\s+(\S+) (\S+) " + box, line)
        if m:
            cur["pins"].setdefault(m[1], []).append((m[2], tuple(map(float, m.groups()[3:7]))))
    return cells


# ---------------------------------------------------------------- geometry
ORIENTS = {
    "R0": lambda x, y: (x, y), "R90": lambda x, y: (-y, x), "R180": lambda x, y: (-x, -y),
    "R270": lambda x, y: (y, -x), "MX": lambda x, y: (x, -y), "MY": lambda x, y: (-x, y),
}
INVERSE = {"R0": "R0", "R90": "R270", "R270": "R90", "R180": "R180", "MX": "MX", "MY": "MY"}


def tpt(p, o):
    return ORIENTS[o](*p)


def tbox(b, o):
    a, c = tpt((b[0], b[1]), o), tpt((b[2], b[3]), o)
    return (min(a[0], c[0]), min(a[1], c[1]), max(a[0], c[0]), max(a[1], c[1]))


def center(b):
    return ((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)


def gap(a, b):
    """Euclidean distance between two boxes; 0 if they touch or overlap."""
    dx = max(0.0, a[0] - b[2], b[0] - a[2])
    dy = max(0.0, a[1] - b[3], b[1] - a[3])
    return math.hypot(dx, dy)


class Inst:
    def __init__(self, cells, cell, name, x, y, orient, conns):
        self.c = cells[cell]
        self.cell, self.name, self.x, self.y, self.o = cell, name, q(x), q(y), orient
        self.conns = conns  # pin -> net

    def pin(self, name):
        lay, b = self.c["pins"][name][0]
        px, py = tpt(center(b), self.o)
        return (q(self.x + px), q(self.y + py))

    def bbox(self):
        b = tbox(self.c["bbox"], self.o)
        return (self.x + b[0], self.y + b[1], self.x + b[2], self.y + b[3])

    def to_master(self, b):
        inv = INVERSE[self.o]
        return tbox((b[0] - self.x, b[1] - self.y, b[2] - self.x, b[3] - self.y), inv)


class Gen:
    def __init__(self, cells):
        self.cells = cells
        self.shapes = []     # (layer, box, net, kind)
        self.insts = []
        self.pins = []       # (net, layer, box, dir)
        self.landings = []   # (inst, pin) whose M1 / M2 pads land inside a cell
        self.rails = {}      # key -> dict(layer, y, net, xs)
        self.fixes = {}      # (cell, pin, o1, o, top) -> (dx, dy, o1, o, bridge), master coordinates
        self.specs = []      # every (cell, pin, o1, o, top) landed, master coordinates

    # -- primitives
    def rect(self, layer, x1, y1, x2, y2, net, kind="wire"):
        b = (q(min(x1, x2)), q(min(y1, y2)), q(max(x1, x2)), q(max(y1, y2)))
        self.shapes.append((layer, b, net, kind))
        return b

    def pad(self, layer, x, y, net, o="v"):
        w, h = M1PAD if layer == "M1" else PAD
        if o == "h":
            w, h = h, w
        return self.rect(layer, x - w / 2, y - h / 2, x + w / 2, y + h / 2, net, "pad")

    def cut(self, n, x, y, net):
        return self.rect(f"VIA{n}", x - CUT / 2, y - CUT / 2, x + CUT / 2, y + CUT / 2, net, "cut")

    def stack(self, x, y, lo, hi, net, o1="v", o="v", m2=(0.0, 0.0)):
        """Via stack; m2 = offset of the M2 pad from the via (a slid pad, see domem_landing_fix)."""
        for k in range(lo, hi + 1):
            if k == 2 and m2 != (0.0, 0.0):
                w, h = PAD if o == "v" else PAD[::-1]
                self.rect("M2", x + m2[0] - w / 2, y + m2[1] - h / 2, x + m2[0] + w / 2, y + m2[1] + h / 2,
                          net, "pad")
                continue
            self.pad(f"M{k}", x, y, net, o1 if k == 1 else o)
        for k in range(lo, hi):
            self.cut(k, x, y, net)

    def hline(self, layer, y, xa, xb, net, w=LW, ext=EXT):
        x1, x2 = sorted((xa, xb))
        return self.rect(layer, x1 - ext, y - w / 2, x2 + ext, y + w / 2, net)

    def jog(self, layer, y, xpin, xtrk, net, w=LW):
        """Horizontal line from a stack at xpin (its pad covers the via) to a via at xtrk."""
        e = EXT if xtrk > xpin else -EXT
        return self.rect(layer, xpin, y - w / 2, xtrk + e, y + w / 2, net)

    def vline(self, layer, x, ya, yb, net, w=LW, ext=EXT):
        y1, y2 = sorted((ya, yb))
        return self.rect(layer, x - w / 2, y1 - ext, x + w / 2, y2 + ext, net)

    def pin(self, net, layer, box, direction):
        self.pins.append((net, layer, tuple(q(v) for v in box), direction))

    def place(self, cell, name, x, y, orient, conns):
        i = Inst(self.cells, cell, name, x, y, orient, conns)
        self.insts.append(i)
        return i

    def land(self, inst, pinname, top, net=None, o1="v", o="v"):
        """Stack from the cell's M1 pin up to layer `top`; returns the via point.

        With a fix from domem_landing_fix.py (domem_macro_map.txt) the M1 is a patch designed on the
        pin's own metal, the via moves to the patch centre, and the M2 pad may turn or slide. Without
        one, fixed pads sit on the pin. Fixes are in master coordinates."""
        net = net or inst.conns[pinname]
        x, y = inst.pin(pinname)
        turn = inst.o in ("R90", "R270")
        sw = {"v": "h", "h": "v"}
        spec = (inst.cell, pinname, sw[o1] if turn else o1, sw[o] if turn else o, top)
        self.specs.append(spec)
        f = self.fixes.get(spec)
        m2 = (0.0, 0.0)
        if f:
            dx, dy, patch, b, sh = f
            m2 = tpt((0.0, sh) if b == "v" else (sh, 0.0), inst.o)
            gx, gy = tpt((dx, dy), inst.o)
            x, y = q(x + gx), q(y + gy)
            o = sw[b] if turn else b
            if patch is None:              # VIA2 straight onto the cell's own M2 of this net
                if top > 2:
                    self.cut(2, x, y, net)
                    self.stack(x, y, 3, top, net)
                self.landings.append((inst, pinname, net, o1, o, x, y))
                return x, y
            gb = tbox(patch, inst.o)
            self.rect("M1", inst.x + gb[0], inst.y + gb[1], inst.x + gb[2], inst.y + gb[3], net, "pad")
            if top >= 2:
                self.cut(1, x, y, net)
                self.stack(x, y, 2, top, net, o1, o, m2)
        else:
            self.stack(x, y, 1, top, net, o1, o, m2)
        self.landings.append((inst, pinname, net, o1, o, x, y))
        return x, y

    def land_on_m2(self, inst, pt, top, net):
        """Via stack from an M2 line the cell already has (no M1, no VIA1): VIA2 at master point pt."""
        px, py = tpt(pt, inst.o)
        x, y = q(inst.x + px), q(inst.y + py)
        if top > 2:
            self.cut(2, x, y, net)
            self.stack(x, y, 3, top, net)
        self.landings.append((inst, "VSS", net, "v", "v", x, y))
        return x, y

    def rail(self, key, layer, y, net, x):
        r = self.rails.setdefault(key, {"layer": layer, "y": y, "net": net, "xs": []})
        if abs(r["y"] - y) > 1e-6:
            raise SystemExit(f"rail {key}: pin at y {y} but rail at {r['y']}")
        r["xs"].append(x)


# ---------------------------------------------------------------- the plan
def build(cells, fixes=None):
    """fixes None: build once to collect the landings, ask domem_landing_fix for the moved ones
    (if domem_macro_map.txt exists), then build again with them."""
    if fixes is None:
        import domem_landing_fix as lf
        fixes = {}
        if lf.MAP.exists():
            fixes = lf.landing_offsets(build(cells, fixes={}).specs)
    g = Gen(cells)
    g.fixes = fixes
    arr = g.place("domem8t_array16", "XDM_ARR", 0, 0, "R0",
                  {})
    ab = arr.bbox()
    arr_top = ab[3]
    p = lambda n: arr.pin(n)
    WLA = [p(f"WL_A<{r}>") for r in range(16)]
    WLB = [p(f"WL_B<{r}>") for r in range(16)]
    BLA = [p(f"BL_A<{c}>") for c in range(16)]
    BLBA = [p(f"BLB_A<{c}>") for c in range(16)]
    BLR = [p(f"BL_B<{c}>") for c in range(16)]
    BLBR = [p(f"BLB_B<{c}>") for c in range(16)]
    xVSS, _ = p("VSS")
    xVDD, _ = p("VDD")
    pin_y1 = cells["domem8t_array16"]["pins"]["BL_A<0>"][0][1][1]   # bottom of the M5 bitline pins

    # ---------- left strip: wl_buffer R90, inner column = WL_A (write), outer = WL_B (read)
    wl = cells["wl_buffer"]
    b90 = tbox(wl["bbox"], "R90")
    rel = lambda n: tpt(center(wl["pins"][n][0][1]), "R90")
    ox_in = ab[0] - GAP_ARRAY_STRIP - b90[2]
    ox_out = ox_in + b90[0] - GAP_STRIP_COLS - b90[2]
    x_left = q(ox_out + b90[0] - LEFT_MARGIN)
    strips = {}
    bottoms = []
    for side, WL, ox, wlnet, innet in (("A", WLA, ox_in, "DM_WWLB", "dm_wwl"),
                                       ("B", WLB, ox_out, "DM_RWLB", "dm_rwl")):
        for r in range(16):
            oy = WL[r][1] - rel("WL")[1]
            i = g.place("wl_buffer", f"XDM_{'WWD' if side == 'A' else 'RWD'}_{r}", ox, oy, "R90",
                        {"IN": f"{innet}<{r}>", "WL": f"{wlnet}<{r}>", "VDD": "VDD", "VSS": "VSS"})
            bottoms.append(i.bbox()[1])
            # WL out: M3 to the array's M4 WL pin, VIA3 under the pin
            x, y = g.land(i, "WL", 3)
            g.hline("M3", y, x, WL[r][0], i.conns["WL"])
            # landing moved off the pin row: M3 jog to it. Up to 0.02 the 0.14 line still covers the
            # VIA3 cut, and a jog would only add 0.01..0.04 steps (G.4.M3i, DRC 12/09).
            if abs(y - WL[r][1]) > LW / 2 - CUT / 2 + 1e-6:
                g.vline("M3", WL[r][0], y, WL[r][1], i.conns["WL"])
            g.cut(3, WL[r][0], WL[r][1], i.conns["WL"])
            # IN: M4 to the left edge
            x, y = g.land(i, "IN", 4)
            g.hline("M4", y, x, x_left, i.conns["IN"], ext=0)
            g.pin(i.conns["IN"], "M4", (x_left, y - LW / 2, x_left + 0.3, y + LW / 2), "input")
            # power: VIA1 under an M2 strap
            for n in ("VDD", "VSS"):
                x, y = g.land(i, n, 1)
                g.cut(1, x, y, n)
                strips.setdefault((side, n), {"x": x, "ys": []})["ys"].append(y)
    y_vss_rail = q(min(bottoms) - 0.9)
    y_vdd_rail = q(y_vss_rail - 0.6)
    rail_y = {"VSS": y_vss_rail, "VDD": y_vdd_rail}
    for (side, n), s in strips.items():
        g.vline("M2", s["x"], rail_y[n], max(s["ys"]), n, w=RW)
        g.cut(2, s["x"], rail_y[n], n)
    xs = lambda n: [s["x"] for (sd, nn), s in strips.items() if nn == n]
    g.hline("M3", y_vss_rail, min(xs("VSS")), xVSS, "VSS", w=RW)
    g.hline("M3", y_vdd_rail, min(xs("VDD")), xVDD, "VDD", w=RW)
    for n, x, y in (("VSS", xVSS, y_vss_rail), ("VDD", xVDD, y_vdd_rail)):
        g.cut(3, x, y, n)
        g.pad("M4", x, y, n)
        g.cut(4, x, y, n)

    # ---------- above the array
    pre, sa, wd = cells["bl_precharge"], cells["sense_amp"], cells["write_driver"]
    pin_rel = lambda c, n: center(c["pins"][n][0][1])
    y_pre_rail = q(arr_top + PRE_RAIL_DY)
    y_pre = q(arr_top + PRE_DY - pre["bbox"][1])
    pre_top = y_pre + pre["bbox"][3]
    y_sa = [q(pre_top + ROW_GAP - sa["bbox"][1])]
    y_sa.append(q(y_sa[0] + sa["bbox"][3] + ROW_GAP - sa["bbox"][1]))
    sa_top = y_sa[1] + sa["bbox"][3]
    y_wd = q(sa_top + ROW_GAP - wd["bbox"][1])
    y_top = q(y_wd + wd["bbox"][3] + 0.5)
    m5_ends = {}   # (track net) -> list of y the M5 line must reach

    def m5(net, x, y):
        m5_ends.setdefault((net, x), []).append(y)

    for c in range(16):
        # precharge (port B)
        i = g.place("bl_precharge", f"XDM_PRE_{c}", BLR[c][0] + PRE_BL_DX - pin_rel(pre, "BL")[0],
                    y_pre, "R0", {"BL": f"DM_BLR<{c}>", "BLB": f"DM_BLBR<{c}>", "PRE_B": "DM_PREB",
                                  "VDD": "VDD"})
        for n, trk in (("BL", BLR[c]), ("BLB", BLBR[c])):
            x, y = g.land(i, n, 4)
            g.jog("M4", y, x, trk[0], i.conns[n])
            g.cut(4, trk[0], y, i.conns[n])
            m5(i.conns[n], trk[0], y)
        x, y = g.land(i, "PRE_B", 1)
        g.cut(1, x, y, "DM_PREB")
        g.vline("M2", x, y, y_pre_rail, "DM_PREB")
        g.cut(2, x, y_pre_rail, "DM_PREB")
        g.rail("PRE_B", "M3", y_pre_rail, "DM_PREB", x)
        x, y = g.land(i, "VDD", 2)
        g.cut(2, x, y, "VDD")
        g.rail("PRE_VDD", "M3", y, "VDD", x)

        # sense amp (port B): even columns on the lower row, odd on the upper row
        row = c % 2
        i = g.place("sense_amp", f"XDM_SA_{c}", BLBR[c][0] - pin_rel(sa, "BLB")[0], y_sa[row], "R0",
                    {"BL": f"DM_BLR<{c}>", "BLB": f"DM_BLBR<{c}>", "SAE": "DM_SAEB",
                     "DOUT": f"dm_sensed<{c}>", "DOUTB": f"DM_DOUTB<{c}>", "VDD": "VDD", "VSS": "VSS"})
        x, y = g.land(i, "BLB", 4)
        if abs(x - BLBR[c][0]) > 1e-6:
            g.jog("M4", y, x, BLBR[c][0], i.conns["BLB"])
        g.cut(4, BLBR[c][0], y, i.conns["BLB"])
        m5(i.conns["BLB"], BLBR[c][0], y)
        x, y = g.land(i, "BL", 4)
        g.jog("M4", y, x, BLR[c][0], i.conns["BL"])
        g.cut(4, BLR[c][0], y, i.conns["BL"])
        m5(i.conns["BL"], BLR[c][0], y)
        for n, key in (("SAE", f"SAE{row}"), ("VDD", f"SA_VDD{row}")):
            x, y = g.land(i, n, 2)
            g.cut(2, x, y, i.conns[n])
            g.rail(key, "M3", y, i.conns[n], x)
        # VSS: the cell has its own M2 VSS rail (y 0.015-0.115) with a VIA1 at the pin; a second
        # VIA1 would merge with it (VIA1.W.1, 12/09). VIA2 straight onto that rail, 0.04 from its end.
        x, y = g.land_on_m2(i, SA_VSS_M2, 2, "VSS")
        g.cut(2, x, y, "VSS")
        g.rail(f"SA_VSS{row}", "M3", y, "VSS", x)
        x, y = g.land(i, "DOUT", 4)
        g.cut(4, x, y, i.conns["DOUT"])
        g.vline("M5", x, y, y_top, i.conns["DOUT"], ext=EXT)    # EXT: M5 must enclose the VIA4
        g.pin(i.conns["DOUT"], "M5", (x - LW / 2, y_top - 0.3, x + LW / 2, y_top), "output")

        # write driver (port A)
        i = g.place("write_driver", f"XDM_WD_{c}", BLBA[c][0] - pin_rel(wd, "BLB")[0], y_wd, "R0",
                    {"BL": f"DM_BLA<{c}>", "BLB": f"DM_BLBA<{c}>", "DIN": f"m_wdata<{c}>",
                     "WE": "DM_WE", "VDD": "VDD", "VSS": "VSS"})
        x, y = g.land(i, "BLB", 4)
        if abs(x - BLBA[c][0]) > 1e-6:
            g.jog("M4", y, x, BLBA[c][0], i.conns["BLB"])
        g.cut(4, BLBA[c][0], y, i.conns["BLB"])
        m5(i.conns["BLB"], BLBA[c][0], y)
        x, y = g.land(i, "BL", 4)
        g.jog("M4", y, x, BLA[c][0], i.conns["BL"])
        g.cut(4, BLA[c][0], y, i.conns["BL"])
        m5(i.conns["BL"], BLA[c][0], y)
        x, y = g.land(i, "DIN", 4)          # DIN comes down the BL_B track, free above the SA
        g.jog("M4", y, x, BLR[c][0], i.conns["DIN"])
        g.cut(4, BLR[c][0], y, i.conns["DIN"])
        g.vline("M5", BLR[c][0], y, y_top, i.conns["DIN"], ext=EXT)
        g.pin(i.conns["DIN"], "M5", (BLR[c][0] - LW / 2, y_top - 0.3, BLR[c][0] + LW / 2, y_top), "input")
        for n, key, o in (("WE", "WE", "h"), ("VSS", "WD_VSS", "h"), ("VDD", "WD_VDD", "v")):
            x, y = g.land(i, n, 2, o=o)
            g.cut(2, x, y, i.conns[n])
            g.rail(key, "M3", y, i.conns[n], x)

    # bitlines: M5 from the array pin up to the highest point each net needs
    for (net, x), ys in m5_ends.items():
        g.vline("M5", x, pin_y1, max(ys), net, ext=EXT)

    # ---------- control drivers (top-left), routed on M6 / M7
    cut_drv, wlb = cells["cutb_driver"], cells["wl_buffer"]
    x_drv = q(ox_out + b90[0] + DRV_DX)
    # buffered nets end in B: DM_SAE would equal the port dm_sae for Calibre LVS (case-insensitive)
    tracks = {"DM_PREB": q(ab[0] - TRACK_DX[0]), "DM_SAEB": q(ab[0] - TRACK_DX[1]),
              "DM_WE": q(ab[0] - TRACK_DX[2])}
    y = arr_top + 1.12
    drivers = []
    for name, cell, i_pin, o_pin, innet, outnet in (
            ("XDM_PRED", "cutb_driver", "FBCUT", "CUTB", "dm_pre", "DM_PREB"),
            ("XDM_SAEB", "wl_buffer", "IN", "WL", "dm_sae", "DM_SAEB"),
            ("XDM_WEB", "wl_buffer", "IN", "WL", "dm_wdrv_en", "DM_WE")):
        cc = cells[cell]
        i = g.place(cell, name, x_drv - cc["bbox"][0], y - cc["bbox"][1], "R0",
                    {i_pin: innet, o_pin: outnet, "VDD": "VDD", "VSS": "VSS"})
        drivers.append((i, i_pin, o_pin))
        y = i.bbox()[3] + DRV_GAP
    for i, i_pin, o_pin in drivers:
        x, yy = g.land(i, i_pin, 6)
        g.hline("M6", yy, x, x_left, i.conns[i_pin], w=RW, ext=0)
        g.pin(i.conns[i_pin], "M6", (x_left, yy - RW / 2, x_left + 0.3, yy + RW / 2), "input")
        x, yy = g.land(i, "VSS", 6)
        g.hline("M6", yy, x, xVSS, "VSS", w=RW)
        g.cut(5, xVSS, yy, "VSS")
        x, yy = g.land(i, "VDD", 6)
        g.hline("M6", yy, x, xVDD, "VDD", w=RW)
        g.cut(5, xVDD, yy, "VDD")
        net = i.conns[o_pin]
        x, yy = g.land(i, o_pin, 6)
        t = tracks[net]
        g.hline("M6", yy, x, t, net, w=RW)
        g.cut(6, t, yy, net)
        rys = [r["y"] for r in g.rails.values() if r["net"] == net]
        g.vline("M7", t, min(rys + [yy]), max(rys + [yy]), net, w=RW)
        for ry in rys:          # down from M7 to the M3 rail
            g.stack(t, ry, 3, 7, net)
            for r in g.rails.values():
                if r["net"] == net and abs(r["y"] - ry) < 1e-6:
                    r["xs"].append(t)

    # ---------- M3 rails; VSS rails reach the VSS trunk on the left, VDD rails the VDD trunk
    for key, r in g.rails.items():
        x1, x2 = min(r["xs"]), max(r["xs"])
        if r["net"] == "VSS":
            x1 = min(x1, xVSS)
        if r["net"] == "VDD":
            x2 = max(x2, xVDD)
        g.hline(r["layer"], r["y"], x1, x2, r["net"], w=RW)
        if r["net"] in ("VSS", "VDD"):
            xt = xVSS if r["net"] == "VSS" else xVDD
            g.cut(3, xt, r["y"], r["net"])
            g.pad("M4", xt, r["y"], r["net"])
            g.cut(4, xt, r["y"], r["net"])

    # ---------- M5 supply trunks (the array's straps, extended) and the supply pins
    for n, x, yb in (("VSS", xVSS, y_vss_rail), ("VDD", xVDD, y_vdd_rail)):
        g.rect("M5", x - 0.15, yb - 0.2, x + 0.15, y_top, n)
        g.pin(n, "M5", (x - 0.15, y_top - 0.3, x + 0.15, y_top), "inputOutput")

    absorb_pads(g)
    g.meta = dict(x_left=x_left, y_top=y_top, y_bottom=y_vdd_rail - 0.3, arr=ab, xVSS=xVSS, xVDD=xVDD)
    return g


def absorb_pads(g):
    """Drop a via pad (M2..M7) where a wide line (>= RW) of the same net already encloses the cut by
    0.04 on every side: a 0.14 pad on a 0.20 line leaves 0.03 steps (G.4 short-edge results, 12/09)."""
    wide = {}
    for k, (lay, b, n, kind) in enumerate(g.shapes):
        if kind == "wire" and min(b[2] - b[0], b[3] - b[1]) >= RW - 1e-9:
            wide.setdefault((lay, n), []).append(b)
    keep = []
    for lay, b, n, kind in g.shapes:
        if kind == "pad" and lay != "M1" and (lay, n) in wide:
            cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
            need = (cx - CUT / 2 - 0.04, cy - CUT / 2 - 0.04, cx + CUT / 2 + 0.04, cy + CUT / 2 + 0.04)
            if any(w[0] <= need[0] + 1e-9 and w[1] <= need[1] + 1e-9 and w[2] >= need[2] - 1e-9
                   and w[3] >= need[3] - 1e-9 for w in wide[(lay, n)]):
                continue
        keep.append((lay, b, n, kind))
    g.shapes[:] = keep
    trim_stubs(g)


def trim_stubs(g, short=0.10):
    """A line that runs past a same-net pad by less than `short` (EXT 0.10 beyond a cut vs. a 0.14
    pad: 0.03) leaves a stub with short edges (G.4 results, 12/09). Cut the line back to the pad edge;
    the pad alone encloses the via."""
    pads = {}
    for lay, b, n, kind in g.shapes:
        if kind == "pad":
            pads.setdefault((lay, n), []).append(b)
    out = []
    for lay, b, n, kind in g.shapes:
        if kind == "wire":
            b = list(b)
            horiz = b[2] - b[0] >= b[3] - b[1]
            lo, hi, a0, a1 = (0, 2, 1, 3) if horiz else (1, 3, 0, 2)
            for p in pads.get((lay, n), []):
                if p[a0] > b[a0] + 1e-9 or p[a1] < b[a1] - 1e-9:
                    continue                                   # pad must cover the line's full width
                d = p[lo] - b[lo]                              # line sticks out on the low side
                if 1e-9 < d < short - 1e-9 and b[hi] > p[lo] + 1e-9:
                    b[lo] = p[lo]
                d = b[hi] - p[hi]                              # ... on the high side
                if 1e-9 < d < short - 1e-9 and b[lo] < p[hi] - 1e-9:
                    b[hi] = p[hi]
            b = tuple(b)
        out.append((lay, b, n, kind))
    g.shapes[:] = out


# ---------------------------------------------------------------- self-check
def known_pins(g):
    """Cell and array pins with their nets, so the check sees them too."""
    out = []
    for i in g.insts:
        for name, lst in i.c["pins"].items():
            net = i.conns.get(name) if i.conns else name
            if i.name == "XDM_ARR":
                net = {"WL_A": "DM_WWLB", "WL_B": "DM_RWLB", "BL_A": "DM_BLA", "BLB_A": "DM_BLBA",
                       "BL_B": "DM_BLR", "BLB_B": "DM_BLBR"}.get(name.split("<")[0], name)
                if "<" in name:
                    net += "<" + name.split("<")[1]
            if net is None:
                net = f"{i.name}.{name}"      # unconnected pin: its own net
            for lay, b in lst:
                tb = tbox(b, i.o)
                out.append((lay, (i.x + tb[0], i.y + tb[1], i.x + tb[2], i.y + tb[3]), net, "cellpin"))
    return out


def check_overlap(g):
    """Cell outlines that overlap or come closer than 0.6 um (well spacing is unknown here)."""
    out = []
    bs = [(i, i.bbox()) for i in g.insts]
    for a in range(len(bs)):
        for b in range(a + 1, len(bs)):
            d = gap(bs[a][1], bs[b][1])
            if d < 0.6:
                out.append((bs[a][0].name, bs[b][0].name, d))
    return out


def check(g):
    items = g.shapes + known_pins(g)
    by_layer = {}
    for s in items:
        by_layer.setdefault(s[0], []).append(s)
    errors = []
    for lay, lst in by_layer.items():
        sp = CUT_SPACE if lay.startswith("VIA") else SPACE.get(lay, 0.1)
        lst.sort(key=lambda s: s[1][0])
        for a_i, a in enumerate(lst):
            for b in lst[a_i + 1:]:
                if b[1][0] > a[1][2] + sp:
                    break
                if a[2] == b[2] or (a[3] == "cellpin" and b[3] == "cellpin"):
                    continue
                d = gap(a[1], b[1])
                if d < sp - 1e-9:
                    errors.append((lay, d, a, b))
    return errors


# ---------------------------------------------------------------- SKILL output
def fmt(v):
    return f"{v:.3f}".rstrip("0").rstrip(".") if v != 0 else "0"


def clip(b, cb, m=0.2):
    """Box b clipped to the cell box cb grown by m (only the part near the cell matters)."""
    return (q(max(b[0], cb[0] - m)), q(max(b[1], cb[1] - m)), q(min(b[2], cb[2] + m)), q(min(b[3], cb[3] + m)))


def write_skill(g, path):
    L = []
    w = L.append
    w(";; domem_macro_build.il - GENERATED by scripts/mem_arrays/domem_macro_gen.py from")
    w(";; reports/mem_array/mem_layout_probe.txt. Do not edit; change the generator and run it again.")
    w(";;")
    w(";; Builds final_project_lib/domem_macro: the 16 x 16 DOMEM array with its B08 periphery.")
    w(";; Usage in CIW (copy this file to ~/CRN65GP/; mem_ams_build.il must be in ~/CRN65GP/mem_ams/):")
    w(';;   load("~/CRN65GP/domem_macro_build.il")')
    w(";;   dmCheck()      ; read-only: do the via landings touch M1 / M2 inside the cells? -> domem_macro_check.txt")
    w(";;   dmMap()        ; read-only: M1 / M2 of each cell within 0.5 um of every pin used (dmMapWide: more) -> domem_macro_map.txt")
    w(";;   dmLayout()     ; writes domem_macro/layout (overwrites it)")
    w(";;   dmSchematic()  ; writes domem_macro/schematic and symbol (for LVS)")
    w(";; Then Calibre DRC and LVS (layout vs schematic) on domem_macro.")
    w("")
    w(f'dmLib = "{LIB}"')
    w(f'dmCell = "{CELL}"')
    w('dmMemBuild = "~/CRN65GP/mem_ams/mem_ams_build.il"')
    skill_tables(g, w, "dm", skip=("XDM_ARR",))
    w("")
    w(SKILL_BODY)
    path.write_text("\n".join(L) + "\n", encoding="utf-8")


def skill_tables(g, w, p, skip=()):
    """The data part of a build file: map windows, instances, shapes, pins and the landings to check,
    as SKILL lists named <p>MapWide, <p>Insts, <p>Shapes, <p>Pins, <p>Landings. Instances in `skip`
    (hard macros) get no M2 crossing check."""
    import domem_landing_fix as lf_
    w(f";; {p}Map() window (um) for pins that need a wider look than 0.5 um")
    w(f"{p}MapWide = '(" + " ".join(f'("{c}/{pn}" {r})' for (c, pn), r in lf_.MAP_WIN_WIDE.items()) + ")")
    w("")
    w(";; instances: lib cell name x y orient")
    w(f"{p}Insts = '(")
    for i in g.insts:
        w(f'  ("{g.cells[i.cell]["lib"]}" "{i.cell}" "{i.name}" {fmt(i.x)} {fmt(i.y)} "{i.o}")')
    w(")")
    w(";; shapes: layer x1 y1 x2 y2 (purpose drawing)")
    w(f"{p}Shapes = '(")
    for lay, b, net, kind in g.shapes:
        w(f'  ("{lay}" {" ".join(fmt(v) for v in b)})')
    w(")")
    w(";; pins: net layer x1 y1 x2 y2 direction")
    w(f"{p}Pins = '(")
    for net, lay, b, d in g.pins:
        w(f'  ("{net}" "{lay}" {" ".join(fmt(v) for v in b)} "{d}")')
    w(")")
    # landings, in master coordinates: cell pin pinx piny (layer box)...
    seen, land = set(), []
    for i, pin, net, o1, o, vx, vy in g.landings:
        out = []
        for lay, b, n2, kind in g.shapes:
            if lay in ("M1", "M2") and n2 == net and kind in ("pad", "wire") and gap(b, (vx, vy, vx, vy)) == 0:
                out.append((lay, clip(i.to_master(b), i.c["bbox"])))
        key = (i.cell, pin, tuple(out))
        if key in seen:
            continue
        seen.add(key)
        mp = center(i.c["pins"][pin][0][1])
        land.append((i.cell, i.name, pin, mp, out))
    # M2 straps / jogs that cross a cell (not at its own pin): check them too
    for i in g.insts:
        if i.name in skip:
            continue
        ib = i.bbox()
        for lay, b, net, kind in g.shapes:
            if lay == "M2" and kind == "wire" and gap(b, ib) == 0:
                mb = clip(i.to_master(b), i.c["bbox"])
                key = (i.cell, "crossing", ((lay, mb),))
                if key not in seen:
                    seen.add(key)
                    land.append((i.cell, i.name, "-", None, [(lay, mb)]))
    w(";; landings to check, master coordinates: cell example-instance pin (pinX pinY) ((layer x1 y1 x2 y2) ...)")
    w(f"{p}Landings = '(")
    for cell, iname, pin, mp, out in land:
        pp = f"({fmt(mp[0])} {fmt(mp[1])})" if mp else "nil"
        boxes = " ".join(f'("{lay}" {" ".join(fmt(v) for v in b)})' for lay, b in out)
        w(f'  ("{cell}" "{iname}" "{pin}" {pp} ({boxes}))')
    w(")")


# Shared by every macro build file: damem_macro_gen.py renames dm* -> da* (skill_common).
SKILL_COMMON = r''';; ---------------------------------------------------------------- code
dmSpace = list(list("M1" 0.09) list("M2" 0.10))

procedure(dmGap(a b)
  let((dx dy)
    dx = max(0.0 difference(caar(a) caadr(b)) difference(caar(b) caadr(a)))
    dy = max(0.0 difference(cadar(a) cadadr(b)) difference(cadar(b) cadadr(a)))
    sqrt(plus(times(dx dx) times(dy dy)))))

procedure(dmInBox(p b)
  and(leqp(caar(b) car(p)) leqp(car(p) caadr(b)) leqp(cadar(b) cadr(p)) leqp(cadr(p) cadadr(b))))

;; Every shape on layer lay at or below cv, as list(box where), in cv's coordinates.
procedure(dmFlat(cv xf lay where acc)
  foreach(s cv~>shapes
    when(and(s~>layerName == lay s~>objType != "label")
      acc = cons(list(dbTransformBBox(s~>bBox xf) where) acc)))
  ;; vias are not shapes in OA: a via named like "M2_M1" counts on M1, M2 (its enclosures) and,
  ;; for M2_M1, on VIA1 (its cut). Its bBox is used, which covers both enclosures.
  foreach(v car(errset(cv~>vias))
    let((nm parts)
      nm = car(errset(v~>viaHeader~>viaDefName))
      parts = when(stringp(nm) parseString(nm "_"))
      when(or(member(lay parts) and(lay == "VIA1" nm == "M2_M1"))
        acc = cons(list(dbTransformBBox(v~>bBox xf) sprintf(nil "%s via %s" where nm)) acc))))
  foreach(i cv~>instances
    when(i~>master
      acc = dmFlat(i~>master dbConcatTransform(i~>transform xf) lay
                   if(member(i~>master~>libName list("tsmcN65")) sprintf(nil "device %s" i~>name)
                     sprintf(nil "%s/%s" where i~>name))
                   acc)))
  acc)

;; Can shapes on layers a and b connect by touching? (same layer, or a metal and VIA1 between M1 / M2)
procedure(dmAdj(a b)
  or(a == b
     and(a == "VIA1" or(b == "M1" b == "M2"))
     and(b == "VIA1" or(a == "M1" a == "M2"))))

;; The pin's own net inside the cell: every M1 / VIA1 / M2 shape reached from the M1 under pinp
;; through touching shapes. Returns a list of list(layer box). Labels are not metal (dmFlat).
procedure(dmNet(cv pinp)
  let((all same rest grew)
    foreach(lay list("M1" "VIA1" "M2")
      foreach(f dmFlat(cv list(0:0 "R0" 1.0) lay "cell" nil)
        all = cons(list(lay car(f)) all)))
    foreach(a all
      if(and(car(a) == "M1" dmInBox(pinp cadr(a)))
       then same = cons(a same)
       else rest = cons(a rest)))
    grew = t
    while(grew
      grew = nil
      foreach(a rest
        when(exists(b same and(dmAdj(car(a) car(b)) lessp(dmGap(cadr(a) cadr(b)) 0.0005)))
          same = cons(a same)
          rest = remove(a rest)
          grew = t)))
    same))

;; Read-only. For every via landing (and every M2 strap that crosses a cell), list the M1 / M2
;; of the cell within the spacing rule that is not on the pin's own net (dmNet).
procedure(dmCheck()
  let((p cv flat sp nrisk nsame pinp own nets key box)
    p = outfile("domem_macro_check.txt")
    nets = makeTable("nets" nil)
    nrisk = 0
    nsame = 0
    fprintf(p "domem_macro via-landing check (master coordinates). RISK = a cell shape closer than the\n")
    fprintf(p "spacing rule that is not on the pin's own net (traced from the pin through touching M1 /\n")
    fprintf(p "VIA1 / M2). For M2 straps that cross a cell (pin -) every close shape is listed.\n")
    foreach(l dmLandings
      cv = dbOpenCellViewByType(dmLib nth(0 l) "layout" "" "r")
      pinp = nth(3 l)
      fprintf(p "\n%s %s (e.g. %s) at %L\n" nth(0 l) nth(2 l) nth(1 l) pinp)
      if(!cv then fprintf(p "  cannot open %s/layout\n" nth(0 l))
       else
        own = nil
        when(pinp
          key = strcat(nth(0 l) "/" nth(2 l))
          unless(nets[key] nets[key] = list(dmNet(cv pinp)))
          own = car(nets[key]))
        foreach(pad nth(4 l)
          sp = cadr(assoc(car(pad) dmSpace))
          box = list(list(nth(1 pad) nth(2 pad)) list(nth(3 pad) nth(4 pad)))
          flat = dmFlat(cv list(0:0 "R0" 1.0) car(pad) "cell" nil)
          foreach(f flat
            when(lessp(dmGap(car(f) box) difference(sp 0.0005))
              if(member(list(car(pad) car(f)) own)
               then nsame = plus(nsame 1)
               else
                nrisk = plus(nrisk 1)
                fprintf(p "  RISK %s pad %L near %L (%s)\n" car(pad) cdr(pad) car(f) cadr(f))))))))
    fprintf(p "\n%d RISK lines (%d close shapes skipped: same net as the pin)\n" nrisk nsame)
    close(p)
    printf("DM: wrote domem_macro_check.txt, %d RISK lines\n" nrisk)
    nrisk))

;; Read-only. For every cell pin used: the cell's M1 / M2 (and the vias on them) within 0.5 um of
;; the pin. NET marks the shapes on the pin's own net (dmNet: traced through M1 / VIA1 / M2);
;; near = any other shape. Used by domem_landing_fix.py to design the via landings.
procedure(dmMap()
  let((p cv w pinp seen key flat own r)
    p = outfile("domem_macro_map.txt")
    seen = makeTable("seen" nil)
    fprintf(p "domem_macro pin map (master coordinates of each cell; NET = the pin's own net)\n")
    foreach(l dmLandings
      pinp = nth(3 l)
      key = strcat(nth(0 l) "/" nth(2 l))
      when(and(pinp !seen[key])
        seen[key] = t
        cv = dbOpenCellViewByType(dmLib nth(0 l) "layout" "" "r")
        r = or(cadr(assoc(key dmMapWide)) 0.5)
        fprintf(p "\n%s %s at %L window %g\n" nth(0 l) nth(2 l) pinp r)
        when(cv
          own = dmNet(cv pinp)
          w = list(list(difference(car(pinp) r) difference(cadr(pinp) r))
                   list(plus(car(pinp) r) plus(cadr(pinp) r)))
          foreach(lay list("M1" "M2")
            flat = dmFlat(cv list(0:0 "R0" 1.0) lay "cell" nil)
            foreach(f flat
              when(lessp(dmGap(car(f) w) 0.001)
                fprintf(p "  %s %s %L (%s)\n" if(member(list(lay car(f)) own) "NET " "near") lay car(f) cadr(f))))))))
    close(p)
    printf("DM: wrote domem_macro_map.txt\n")
    t))

procedure(dmLayout()
  let((cv m inst net fig n)
    foreach(x dbGetOpenCellViews()
      when(and(x~>libName == dmLib x~>cellName == dmCell x~>viewName == "layout") dbPurge(x)))
    cv = dbOpenCellViewByType(dmLib dmCell "layout" "maskLayout" "w")
    n = 0
    foreach(i dmInsts
      m = dbOpenCellViewByType(nth(0 i) nth(1 i) "layout" "" "r")
      if(!m then printf("DM ERROR: no layout %s/%s\n" nth(0 i) nth(1 i))
       else
        dbCreateInst(cv m nth(2 i) list(nth(3 i) nth(4 i)) nth(5 i))
        n = plus(n 1)))
    printf("DM: %d instances\n" n)
    foreach(s dmShapes
      dbCreateRect(cv list(nth(0 s) "drawing") list(list(nth(1 s) nth(2 s)) list(nth(3 s) nth(4 s)))))
    printf("DM: %d shapes\n" length(dmShapes))
    foreach(p dmPins
      fig = dbCreateRect(cv list(nth(1 p) "pin") list(list(nth(2 p) nth(3 p)) list(nth(4 p) nth(5 p))))
      net = dbMakeNet(cv nth(0 p))
      unless(net~>term dbCreateTerm(net nth(0 p) nth(6 p)))
      dbCreatePin(net fig)
      dbCreateLabel(cv list(nth(1 p) "pin") list(quotient(plus(nth(2 p) nth(4 p)) 2.0) quotient(plus(nth(3 p) nth(5 p)) 2.0))
                    nth(0 p) "centerCenter" "R0" "roman" 0.1))
    printf("DM: %d pins\n" length(dmPins))
    dbSave(cv)
    dbClose(cv)
    printf("DM: saved %s/%s/layout\n" dmLib dmCell)
    t))

'''

SKILL_DM_SCH = r'''dmPorts = list(
  list("dm_wwl<15:0>" "input") list("dm_rwl<15:0>" "input") list("dm_pre" "input")
  list("dm_sae" "input") list("dm_wdrv_en" "input") list("m_wdata<15:0>" "input")
  list("dm_sensed<15:0>" "output") list("VDD" "inputOutput") list("VSS" "inputOutput"))

procedure(dmSup() list(list("VDD" "VDD") list("VSS" "VSS")))

;; Same cells and nets as the DOMEM part of mem_arrays (mem_ams_build.il), with VDD / VSS pins.
procedure(dmSchematic()
  let((cv x)
    unless(fboundp('memPut) load(dmMemBuild))
    memEnsureSch()
    memFresh(dmLib dmCell "schematic")
    cv = dbOpenCellViewByType(dmLib dmCell "schematic" "schematic" "w")
    x = memPinColumn(cv 0.0 dmPorts)
    x = memColumn(cv x list(
      list(dmLib "wl_buffer"   "XDM_WWD<15:0>" append(list(list("IN" "dm_wwl<15:0>") list("WL" "DM_WWLB<15:0>")) dmSup()))
      list(dmLib "wl_buffer"   "XDM_RWD<15:0>" append(list(list("IN" "dm_rwl<15:0>") list("WL" "DM_RWLB<15:0>")) dmSup()))
      list(dmLib "wl_buffer"   "XDM_WEB"       append(list(list("IN" "dm_wdrv_en") list("WL" "DM_WE")) dmSup()))
      list(dmLib "wl_buffer"   "XDM_SAEB"      append(list(list("IN" "dm_sae") list("WL" "DM_SAEB")) dmSup()))
      list(dmLib "cutb_driver" "XDM_PRED"      append(list(list("FBCUT" "dm_pre") list("CUTB" "DM_PREB")) dmSup()))))
    x = memColumn(cv x list(
      list(dmLib "write_driver" "XDM_WD<15:0>" append(list(list("WE" "DM_WE") list("DIN" "m_wdata<15:0>")
                                                           list("BL" "DM_BLA<15:0>") list("BLB" "DM_BLBA<15:0>")) dmSup()))
      list(dmLib "bl_precharge" "XDM_PRE<15:0>" list(list("PRE_B" "DM_PREB") list("BL" "DM_BLR<15:0>")
                                                    list("BLB" "DM_BLBR<15:0>") list("VDD" "VDD")))
      list(dmLib "sense_amp"    "XDM_SA<15:0>"  append(list(list("SAE" "DM_SAEB") list("BL" "DM_BLR<15:0>") list("BLB" "DM_BLBR<15:0>")
                                                           list("DOUT" "dm_sensed<15:0>") list("DOUTB" "DM_DOUTB<15:0>")) dmSup()))))
    x = memColumn(cv x list(
      list(dmLib "domem8t_array16" "XDM_ARR" append(list(list("WL_A<15:0>" "DM_WWLB<15:0>") list("WL_B<15:0>" "DM_RWLB<15:0>")
                                                         list("BL_A<15:0>" "DM_BLA<15:0>") list("BLB_A<15:0>" "DM_BLBA<15:0>")
                                                         list("BL_B<15:0>" "DM_BLR<15:0>") list("BLB_B<15:0>" "DM_BLBR<15:0>"))
                                                    dmSup()))))
    memFinish(cv)
    memSymbol(dmLib dmCell dmPorts)
    t))
'''
SKILL_BODY = SKILL_COMMON + SKILL_DM_SCH


def skill_common(p, cell):
    """SKILL_COMMON for another macro: procedures and globals dm* -> <p>*, files domem_macro_* -> <cell>_*."""
    s = re.sub(r"\bdm(?=[A-Z])", p, SKILL_COMMON)
    return s.replace("domem_macro", cell).replace('"DM:', f'"{p.upper()}:').replace("DM ERROR", f"{p.upper()} ERROR")


# ---------------------------------------------------------------- preview
COLORS = {"M1": "#888888", "M2": "#2e9d4f", "M3": "#2f6fd6", "M4": "#e08a1e", "M5": "#9b3fc8",
          "M6": "#d63b3b", "M7": "#7a4a20"}


def draw(g, path, window=None, title=""):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.patches import Rectangle
    fig, ax = plt.subplots(figsize=(14, 12) if window is None else (12, 12), dpi=130)
    for i in g.insts:
        b = i.bbox()
        fc = "#f3e6c8" if i.name == "XDM_ARR" else "#e9eef7"
        ax.add_patch(Rectangle((b[0], b[1]), b[2] - b[0], b[3] - b[1], fc=fc, ec="#555", lw=0.6))
        if window is None and i.name == "XDM_ARR":
            ax.text(*center(b), "domem8t_array16\n16 x 16", ha="center", va="center", fontsize=14)
    order = ["M1", "M2", "M3", "M4", "M5", "M6", "M7"]
    for lay in order:
        for l2, b, net, kind in g.shapes:
            if l2 == lay:
                ax.add_patch(Rectangle((b[0], b[1]), b[2] - b[0], b[3] - b[1], fc=COLORS[lay],
                                       ec="none", alpha=0.55 if lay in ("M6", "M7") else 0.8))
    for net, lay, b, d in g.pins:
        ax.add_patch(Rectangle((b[0], b[1]), b[2] - b[0], b[3] - b[1], fc="none", ec="k", lw=0.8))
    if window:
        ax.set_xlim(window[0], window[2])
        ax.set_ylim(window[1], window[3])
        for i in g.insts:
            b = i.bbox()
            if b[2] > window[0] and b[0] < window[2] and b[3] > window[1] and b[1] < window[3]:
                ax.text(b[0] + 0.1, b[3] - 0.1, f"{i.cell}\n{i.name}", fontsize=7, va="top")
    else:
        m = g.meta
        ax.set_xlim(m["x_left"] - 2, m["arr"][2] + 4)
        ax.set_ylim(m["y_bottom"] - 2, m["y_top"] + 2)
    ax.set_aspect("equal")
    ax.set_xlabel("x (um)")
    ax.set_ylabel("y (um)")
    handles = [Rectangle((0, 0), 1, 1, fc=COLORS[l]) for l in order[1:]]
    ax.legend(handles, order[1:], loc="upper right", fontsize=9, framealpha=0.9)
    ax.set_title(title, fontsize=12)
    fig.tight_layout()
    fig.savefig(path)
    plt.close(fig)


def main():
    cells = parse_probe(PROBE)
    g = build(cells)
    errs = check(g)
    m = g.meta
    w = m["arr"][2] + 3.5 - m["x_left"]
    h = m["y_top"] - m["y_bottom"]
    print(f"instances {len(g.insts)}, shapes {len(g.shapes)}, pins {len(g.pins)}, "
          f"landings {len(g.landings)}")
    print(f"macro about {w:.1f} x {h:.1f} um (x {m['x_left']:.2f}..{m['arr'][2] + 3.5:.2f}, "
          f"y {m['y_bottom']:.2f}..{m['y_top']:.2f})")
    print(f"spacing check between generated shapes and known pins: {len(errs)} problem(s)")
    for lay, d, a, b in errs[:40]:
        print(f"  {lay} gap {d:.3f}: {a[2]} {a[1]} {a[3]}  <->  {b[2]} {b[1]} {b[3]}")
    ov = check_overlap(g)
    print(f"cell outlines closer than 0.6 um: {len(ov)}")
    for a, b, d in ov[:20]:
        print(f"  {a} - {b}: {d:.3f}")
    write_skill(g, OUT_IL)
    print(f"wrote {OUT_IL.relative_to(ROOT)}")
    if "--fig" in sys.argv:
        OUT_FIG.mkdir(parents=True, exist_ok=True)
        draw(g, OUT_FIG / "domem_macro_plan.png", title="domem_macro (generated; Calibre DRC 0, LVS CORRECT on 12/09)")
        draw(g, OUT_FIG / "domem_macro_plan_zoom.png", window=(-24, 68, 12, 108),
             title="Zoom: drivers, columns 0-1 periphery")
        draw(g, OUT_FIG / "domem_macro_plan_strip.png", window=(-24, -4.5, -2, 10),
             title="Zoom: wl_buffer strip, rows 0-1")
        print(f"wrote figures in {OUT_FIG.relative_to(ROOT)}")
    return 1 if errs else 0


if __name__ == "__main__":
    sys.exit(main())
