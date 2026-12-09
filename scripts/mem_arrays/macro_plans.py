#!/usr/bin/env python3
"""macro_plans.py - layout plans for the Weight SRAM macro, the DAMEM macro and the whole mem_arrays.

    py -3 scripts/mem_arrays/macro_plans.py          # from the repo root

Uses the cell sizes and pins in reports/mem_array/mem_layout_probe.txt, the DAMEM fan-out found in
reports/mem_array/dagm_band_probe.txt, and the primitives of domem_macro_gen.py (placement, via
stacks, spacing check). Writes figures to reports/mem_array/fig/:
  weight_sram_array_macro_plan.png (+ _zoom)  Weight SRAM array + B08 periphery
  dagm_macro_plan.png (+ _zoom)               AL dagm_macro (unchanged) + B08 DAMEM periphery
  mem_array_plan.png                          the three macros next to digital_top

These are PLANS: placement and routing with a self-check of the spacing between the shapes drawn
here and the known pins. No SKILL is written yet; that follows once domem_macro passes DRC / LVS.
Unverified assumptions are marked "ASSUMED" below.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import domem_macro_gen as dg  # noqa: E402
from domem_macro_gen import q, tpt, tbox, center, gap, LW, RW, EXT  # noqa: E402

ROOT = dg.ROOT
FIG = ROOT / "reports/mem_array/fig"

# M8 (the 1Z layer) for signals that cross dagm_macro (which uses M1..M7). ASSUMED rules.
M8W, M8S = 0.40, 0.40
CUT7, M7PAD7, M8PAD = 0.36, 0.46, 0.50
SPACE = dict(dg.SPACE, M8=M8S)
COLORS = dict(dg.COLORS, M8="#1aa6a6")


class PlanGen(dg.Gen):
    def __init__(self, cells):
        super().__init__(cells)
        self.extra = []        # known shapes of a hard macro that are not pins: (layer, box, net, "cellpin")

    def stack(self, x, y, lo, hi, net, o1="v", o="v", m2=(0.0, 0.0)):
        if hi <= 7:
            return super().stack(x, y, lo, hi, net, o1, o, m2)
        super().stack(x, y, lo, 6, net, o1, o, m2)
        if lo <= 6:
            self.cut(6, x, y, net)
        self.rect("M7", x - M7PAD7 / 2, y - M7PAD7 / 2, x + M7PAD7 / 2, y + M7PAD7 / 2, net, "pad")
        self.rect("VIA7", x - CUT7 / 2, y - CUT7 / 2, x + CUT7 / 2, y + CUT7 / 2, net, "cut")
        self.rect("M8", x - M8PAD / 2, y - M8PAD / 2, x + M8PAD / 2, y + M8PAD / 2, net, "pad")


def check(g):
    """Spacing between drawn shapes, cell / macro pins and the extra known macro shapes."""
    items = g.shapes + dg.known_pins(g) + g.extra
    by = {}
    for s in items:
        by.setdefault(s[0], []).append(s)
    errs = []
    for lay, lst in by.items():
        sp = dg.CUT_SPACE if lay.startswith("VIA") else SPACE.get(lay, 0.1)
        lst.sort(key=lambda s: s[1][0])
        for a_i, a in enumerate(lst):
            for b in lst[a_i + 1:]:
                if b[1][0] > a[1][2] + sp:
                    break
                if a[2] == b[2] or (a[3] == "cellpin" and b[3] == "cellpin"):
                    continue
                d = gap(a[1], b[1])
                if d < sp - 1e-9:
                    errs.append((lay, d, a, b))
    return errs


def with_fixes(build, cells):
    """Two passes, as domem_macro_gen.build: collect the landings, move the ones domem_macro_map.txt
    says are too close to another net, build again."""
    import domem_landing_fix as lf
    g0 = build(cells, {})
    fixes = lf.landing_offsets(g0.specs) if lf.MAP.exists() else {}
    return build(cells, fixes)


def straps(g, insts, pin, layer, y_to, net):
    """Vertical strap through the `pin` of every instance in a column, down / up to y_to."""
    pts = [i.pin(pin) for i in insts]
    x = pts[0][0]
    top = 1 if layer == "M2" else int(layer[1:])
    for i in insts:
        xx, yy = g.land(i, pin, top)
        if layer == "M2":
            g.cut(1, xx, yy, net)
    ys = [p[1] for p in pts] + [y_to]
    g.vline(layer, x, min(ys), max(ys), net, w=RW)
    return x


# ================================================================ Weight SRAM
WS_ROWS, WS_COLS, WS_RP, WS_CP = 32, 16, 2.68, 3.325


def ws_cells(cells):
    """ASSUMED pins of weight_sram_array (the probe printed only its first 40 labels): BL / BLB on M2
    from the fbc8t cell (x 0.60-0.70 / 2.575-2.675 per column), running the full height; WL / CUTB
    are M3 lines across each row (labels at x 0.05), so they reach both array edges."""
    a = cells["weight_sram_array"]
    for c in range(WS_COLS):
        x0 = WS_CP * c
        a["pins"][f"BL<{c}>"] = [("M2", (x0 + 0.60, -0.25, x0 + 0.70, 0.25))]
        a["pins"][f"BLB<{c}>"] = [("M2", (x0 + 2.575, -0.25, x0 + 2.675, 0.25))]
    for r in range(WS_ROWS):
        for n, y in (("WL", 2.10 + WS_RP * r), ("CUTB", 1.385 + WS_RP * r)):
            a["pins"][f"{n}<{r}>"] = [("M3", (0.0, y - 0.05, 0.6, y + 0.05)),
                                      ("M3", (52.6, y - 0.05, 53.2, y + 0.05))]
    return cells


def build_ws(cells, fixes):
    g = PlanGen(cells)
    g.fixes = fixes
    net = {}
    for c in range(WS_COLS):
        net[f"BL<{c}>"], net[f"BLB<{c}>"] = f"WS_BL<{c}>", f"WS_BLB<{c}>"
    for r in range(WS_ROWS):
        net[f"WL<{r}>"], net[f"CUTB<{r}>"] = f"WS_WLB<{r}>", f"WS_CUTB<{r}>"
    net.update(VDD="VDD", VSS="VSS")
    arr = g.place("weight_sram_array", "XWS_ARR", 0, 0, "R0", net)
    ab = arr.bbox()
    wl, cb = cells["wl_buffer"], cells["cutb_driver"]
    BL = [arr.pin(f"BL<{c}>")[0] for c in range(WS_COLS)]
    BLB = [arr.pin(f"BLB<{c}>")[0] for c in range(WS_COLS)]
    y_wl = [2.10 + WS_RP * r for r in range(WS_ROWS)]
    y_cb = [1.385 + WS_RP * r for r in range(WS_ROWS)]

    # ---- left: 32 wl_buffer R0 in 4 columns (row r in column r % 4, column 0 next to the array).
    # Their WL leaves on M3 into the array's WL line; IN goes up to M5 and crosses the array to the
    # right edge (the side facing digital_top). Power: VSS on M2, VDD on M4 (the cell's own M2 bar
    # sits under x = 1.5, the VDD pin column).
    NCOL, GAP = 4, 1.0
    w = wl["bbox"][2] - wl["bbox"][0]
    x_right_edge = ab[2] + 1.0       # set below, after the CUTB strip
    cols = {k: [] for k in range(NCOL)}
    ox = {k: ab[0] - GAP - (k + 1) * w - k * GAP - wl["bbox"][0] for k in range(NCOL)}
    for r in range(WS_ROWS):
        k = r % NCOL
        i = g.place("wl_buffer", f"XWS_WLD_{r}", ox[k], y_wl[r] - 1.34, "R0",
                    {"IN": f"ws_wl<{r}>", "WL": f"WS_WLB<{r}>", "VDD": "VDD", "VSS": "VSS"})
        cols[k].append(i)
        x, y = g.land(i, "WL", 3)
        g.hline("M3", y, x, ab[0] + 0.3, i.conns["WL"], w=0.10)
    x_left = q(min(ox.values()) + wl["bbox"][0] - 1.5)

    # ---- right: 32 cutb_driver MY (CUTB pin facing the array) in 4 columns
    wc = cb["bbox"][2] - cb["bbox"][0]
    oxc = {k: ab[2] + GAP + k * (wc + GAP) + cb["bbox"][2] for k in range(NCOL)}   # MY: x -> -x
    ccols = {k: [] for k in range(NCOL)}
    for r in range(WS_ROWS):
        k = r % NCOL
        i = g.place("cutb_driver", f"XWS_CUTB_{r}", oxc[k], y_cb[r] - 3.46, "MY",
                    {"FBCUT": f"ws_fbcut<{r}>", "CUTB": f"WS_CUTB<{r}>", "VDD": "VDD", "VSS": "VSS"})
        ccols[k].append(i)
        x, y = g.land(i, "CUTB", 3)
        g.hline("M3", y, x, ab[2] - 0.3, i.conns["CUTB"], w=0.10)
    x_right_edge = q(max(i.bbox()[2] for c in ccols.values() for i in c) + 1.5)
    for r, i in enumerate(sorted((i for c in ccols.values() for i in c), key=lambda i: i.y)):
        x, y = g.land(i, "FBCUT", 4)
        g.hline("M4", y, x, x_right_edge, i.conns["FBCUT"], ext=0)
        g.pin(i.conns["FBCUT"], "M4", (x_right_edge - 0.3, y - LW / 2, x_right_edge, y + LW / 2), "input")
    for k, lst in cols.items():
        for i in lst:
            x, y = g.land(i, "IN", 5)
            g.hline("M5", y, x, x_right_edge, i.conns["IN"], ext=0)
            g.pin(i.conns["IN"], "M5", (x_right_edge - 0.3, y - LW / 2, x_right_edge, y + LW / 2), "input")

    # ---- strip power, up to two M3 rails above the array
    strip_top = max(i.bbox()[3] for c in list(cols.values()) + list(ccols.values()) for i in c)
    y_top_vss, y_top_vdd = q(strip_top + 0.8), q(strip_top + 1.4)
    tops = []
    for k, lst in cols.items():
        tops.append(("VSS", straps(g, lst, "VSS", "M2", y_top_vss, "VSS"), y_top_vss, 2))
        tops.append(("VDD", straps(g, lst, "VDD", "M4", y_top_vdd, "VDD"), y_top_vdd, 4))
    for k, lst in ccols.items():
        tops.append(("VSS", straps(g, lst, "VSS", "M2", y_top_vss, "VSS"), y_top_vss, 2))
        tops.append(("VDD", straps(g, lst, "VDD", "M2", y_top_vdd, "VDD"), y_top_vdd, 2))
    x_vss_trunk = q(ab[0] - 0.5)
    for n, x, y, lay in tops:
        if lay == 2:
            g.cut(2, x, y, n)
        else:
            g.cut(3, x, y, n)
    top_rails = [(n, y, [t[1] for t in tops if t[0] == n] + [x_vss_trunk]) for n, y in
                 (("VSS", y_top_vss), ("VDD", y_top_vdd))]

    # ---- below the array: bitlines on M5, periphery in staggered tiers
    y_stk = q(ab[1] - 0.45)                  # M2 -> M5 stack under each bitline pin
    for c in range(WS_COLS):
        for n, x in ((f"WS_BL<{c}>", BL[c]), (f"WS_BLB<{c}>", BLB[c])):
            g.vline("M2", x, y_stk, ab[1] + 0.2, n, w=0.10, ext=0)
            g.stack(x, y_stk, 2, 5, n)
    # array supply pins (bottom centre, M3 stubs): VSS via M4, VDD via M3, down to two rails
    y_vdd0, y_vss0 = q(y_stk - 0.9), q(y_stk - 1.5)
    g.stack(26.2, 0.05, 3, 4, "VSS", o="h")
    g.vline("M4", 26.2, y_vss0, 0.05, "VSS")
    g.cut(3, 26.2, y_vss0, "VSS")
    g.vline("M3", 26.8, y_vdd0, -0.25, "VDD")
    g.rail("ARR_VDD", "M3", y_vdd0, "VDD", 26.8)
    g.rail("ARR_VSS", "M3", y_vss0, "VSS", 26.2)

    tiers = [("bl_precharge", 2), ("puf_pulldown", 2), ("sense_amp", 3), ("write_driver", 2)]
    conns = {
        "bl_precharge": lambda c: {"BL": f"WS_BL<{c}>", "BLB": f"WS_BLB<{c}>", "PRE_B": "WS_PREB", "VDD": "VDD"},
        "puf_pulldown": lambda c: {"BL": f"WS_BL<{c}>", "BLB": f"WS_BLB<{c}>", "PEVAL": "WS_PEVAL", "VSS": "VSS"},
        "sense_amp": lambda c: {"BL": f"WS_BL<{c}>", "BLB": f"WS_BLB<{c}>", "SAE": "WS_SAEB", "VDD": "VDD",
                                "VSS": "VSS", "DOUT": f"ws_sensed<{c}>", "DOUTB": f"WS_DOUTB<{c}>"},
        "write_driver": lambda c: {"BL": f"WS_BL<{c}>", "BLB": f"WS_BLB<{c}>", "DIN": f"m_wdata<{c}>",
                                   "WE": "WS_WE", "VDD": "VDD", "VSS": "VSS"},
    }
    # pins tied to an M3 rail at the pin's own y (orientation of the M2 pad); the rest need care
    rails_at_pin = {"bl_precharge": [("VDD", "v")], "puf_pulldown": [("PEVAL", "v")],
                    "sense_amp": [("SAE", "v"), ("VSS", "v"), ("VDD", "v")],
                    "write_driver": [("WE", "h"), ("VSS", "h"), ("VDD", "v")]}
    m5_low = {}
    y = y_vss0 - 1.0
    outs = []
    for cell, T in tiers:
        cc = cells[cell]
        h = cc["bbox"][3] - cc["bbox"][1]
        for t in range(T):
            oy = q(y - cc["bbox"][3])
            for c in range(t, WS_COLS, T):
                ori = "MY" if cell == "puf_pulldown" else "R0"     # puf: BLB is left of BL in the cell
                pbl = tpt(center(cc["pins"]["BL"][0][1]), ori)
                oyy = oy if ori == "R0" else oy
                i = g.place(cell, f"XWS_{cell}_{c}", BL[c] - pbl[0], oyy, ori, conns[cell](c))
                for n, trk in (("BL", BL[c]), ("BLB", BLB[c])):
                    x, yy = g.land(i, n, 4)
                    if abs(x - trk) > 1e-6:
                        g.jog("M4", yy, x, trk, i.conns[n])
                    g.cut(4, trk, yy, i.conns[n])
                    m5_low.setdefault((i.conns[n], trk), []).append(yy)
                for n, o in rails_at_pin[cell]:
                    x, yy = g.land(i, n, 2, o=o)
                    g.cut(2, x, yy, i.conns[n])
                    g.rail(f"{cell}{t}_{n}", "M3", yy, i.conns[n], x)
                if cell == "bl_precharge":        # PRE_B shares the BL row: M2 down to a rail below
                    x, yy = g.land(i, "PRE_B", 1)
                    g.cut(1, x, yy, "WS_PREB")
                    yr = q(oy + cc["bbox"][1] - 0.45)
                    g.vline("M2", x, yr, yy, "WS_PREB")
                    g.cut(2, x, yr, "WS_PREB")
                    g.rail(f"pre{t}_PREB", "M3", yr, "WS_PREB", x)
                if cell == "puf_pulldown":        # VSS next to PEVAL: M2 up to a rail above the row
                    x, yy = g.land(i, "VSS", 1)
                    g.cut(1, x, yy, "VSS")
                    yr = q(oy + cc["bbox"][3] + 0.45)
                    g.vline("M2", x, yy, yr, "VSS")
                    g.cut(2, x, yr, "VSS")
                    g.rail(f"puf{t}_VSS", "M3", yr, "VSS", x)
                if cell == "sense_amp":
                    outs.append((g.land(i, "DOUT", 4), i.conns["DOUT"]))
                if cell == "write_driver":
                    x, yy = g.land(i, "DIN", 4)
                    xt = q(BL[c] + 0.65)       # free x between this column's BL and BLB tracks
                    g.jog("M4", yy, x, xt, i.conns["DIN"])
                    g.cut(4, xt, yy, i.conns["DIN"])
                    outs.append(((xt, yy), i.conns["DIN"]))
            y = oy + cc["bbox"][1] - (1.2 if cell in ("bl_precharge", "puf_pulldown") else 1.0)
    y_bot = q(y - 1.0)
    for (n, x), ys in m5_low.items():
        g.vline("M5", x, min(ys), y_stk, n)
    for (x, yy), n in outs:
        if n.startswith("ws_sensed"):
            g.cut(4, x, yy, n)
        g.vline("M5", x, y_bot, yy, n, ext=0)
        g.pin(n, "M5", (x - LW / 2, y_bot, x + LW / 2, y_bot + 0.3), "output" if "sensed" in n else "input")

    # ---- control drivers (right of the tiers): PRE_B, SAE, WE, PEVAL on M6 / M7 tracks
    tier_right = max(i.bbox()[2] for i in g.insts if i.name.startswith("XWS_") and "_" in i.name[4:]
                     and i.cell not in ("wl_buffer", "cutb_driver", "weight_sram_array"))
    x_vdd_trunk = q(tier_right + 0.8)
    t0 = x_vdd_trunk + 0.8
    tracks = {"WS_PEVAL": q(t0), "WS_WE": q(t0 + 0.6), "WS_SAEB": q(t0 + 1.2), "WS_PREB": q(t0 + 1.8)}
    x_drv = q(t0 + 3.0)
    yd = y_vss0 - 1.5
    for name, cell, ip, op, innet, outnet in (
            ("XWS_PRED", "cutb_driver", "FBCUT", "CUTB", "ws_pre", "WS_PREB"),
            ("XWS_SAEB", "wl_buffer", "IN", "WL", "ws_sae", "WS_SAEB"),
            ("XWS_WEB", "wl_buffer", "IN", "WL", "ws_wdrv_en", "WS_WE"),
            ("XWS_PEB", "wl_buffer", "IN", "WL", "puf_eval", "WS_PEVAL")):
        cc = cells[cell]
        i = g.place(cell, name, x_drv - cc["bbox"][0], yd - cc["bbox"][3], "R0",
                    {ip: innet, op: outnet, "VDD": "VDD", "VSS": "VSS"})
        yd = i.bbox()[1] - 1.4
        x, yy = g.land(i, ip, 6)
        g.hline("M6", yy, x, x_right_edge, innet, w=RW, ext=0)
        g.pin(innet, "M6", (x_right_edge - 0.3, yy - RW / 2, x_right_edge, yy + RW / 2), "input")
        for n, xt in (("VSS", x_vss_trunk), ("VDD", x_vdd_trunk)):
            x, yy = g.land(i, n, 6)
            g.hline("M6", yy, x, xt, n, w=RW)
            g.cut(5, xt, yy, n)
        x, yy = g.land(i, op, 6)
        t = tracks[outnet]
        g.hline("M6", yy, x, t, outnet, w=RW)
        g.cut(6, t, yy, outnet)
        rys = [r["y"] for r in g.rails.values() if r["net"] == outnet]
        g.vline("M7", t, min(rys + [yy]), max(rys + [yy]), outnet, w=RW)
        for ry in rys:
            g.stack(t, ry, 3, 7, outnet)
            for r in g.rails.values():
                if r["net"] == outnet and abs(r["y"] - ry) < 1e-6:
                    r["xs"].append(t)
    y_bot = min(y_bot, yd)

    # ---- M3 rails; supply rails reach the trunks (VSS left, VDD right), M5 trunks to the top
    for key, r in g.rails.items():
        x1, x2 = min(r["xs"]), max(r["xs"])
        if r["net"] == "VSS":
            x1 = min(x1, x_vss_trunk)
        if r["net"] == "VDD":
            x2 = max(x2, x_vdd_trunk)
        g.hline("M3", r["y"], x1, x2, r["net"], w=RW)
        if r["net"] in ("VSS", "VDD") and not key.startswith("ARR_"):
            xt = x_vss_trunk if r["net"] == "VSS" else x_vdd_trunk
            g.stack(xt, r["y"], 3, 5, r["net"])
    for n, y, xs in top_rails:
        g.hline("M3", y, min(xs), max(xs + [x_vdd_trunk]), n, w=RW)
    # trunks: M5 under the array (the M5 input lines cross the array), M6 from there to the top
    for n, x, y0 in (("VSS", x_vss_trunk, y_vss0), ("VDD", x_vdd_trunk, y_vdd0)):
        g.stack(x, y0, 3, 6, n)
        yt = y_top_vss if n == "VSS" else y_top_vdd
        g.stack(x, yt, 3, 6, n)
        g.rect("M5", x - 0.15, y_bot, x + 0.15, y0 + 0.2, n)
        g.rect("M6", x - 0.15, y0 - 0.2, x + 0.15, y_top_vdd + 0.5, n)
        g.pin(n, "M6", (x - 0.15, y_top_vdd + 0.2, x + 0.15, y_top_vdd + 0.5), "inputOutput")
    dg.absorb_pads(g)
    g.meta = dict(box=(x_left, y_bot - 0.5, x_right_edge, y_top_vdd + 0.8), arr=ab,
                  label={"XWS_ARR": "weight_sram_array\n32 x 16 fbc8t"})
    return g


# ================================================================ DAMEM (dagm_macro)
DA_N, DA_RP = 16, 17.6


def dagm_known(g):
    """The DAMEM column wiring inside dagm_macro, from dagm_band_probe.txt (12/09): bl<c> on an M4
    spine at x = 15 - c, blb<c> on an M4 spine at x = 100 - c, both running down the whole array,
    and the top fan-out (bl on M3, blb on M5). Added as known shapes so the check sees them."""
    for c in range(DA_N):
        bl, blb = f"DA_BL<{c}>", f"DA_BLB<{c}>"
        g.extra += [("M4", (15 - c, 12.91 + 0.3 * c, 15.18 - c, 277.09 + 0.3 * c), bl, "cellpin"),
                    ("M3", (15 - c, 276.91 + 0.3 * c, 16.87 + 4.3 * c, 277.09 + 0.3 * c), bl, "cellpin"),
                    ("M4", (100 - c, 17.41 - 0.3 * c, 100.18 - c, 281.59 - 0.3 * c), blb, "cellpin"),
                    ("M5", (16.28 + 4.3 * c, 281.41 - 0.3 * c, 100.18 - c, 281.59 - 0.3 * c), blb, "cellpin")]


def build_da(cells, fixes):
    g = PlanGen(cells)
    g.fixes = fixes
    dm = cells["dagm_macro"]
    net = {}
    for p in dm["pins"]:
        base = p.split("<")[0]
        idx = p[len(base):]
        net[p] = {"wl": "DA_WLB", "weight": "DA_W", "bl": "DA_BL", "blb": "DA_BLB"}.get(base, base) + idx
    arr = g.place("dagm_macro", "XDAGM", 0, 0, "R0", net)
    ab = (0.0, 0.0, 112.0, 281.59)
    dagm_known(g)
    wl, wn, wd = cells["wl_buffer"], cells["weight_line_buffer"], cells["write_driver"]
    y_wl = [11.40 + DA_RP * r for r in range(DA_N)]
    y_w = [3.35 + DA_RP * r for r in range(DA_N)]
    x_right = 113.0                                   # macro right edge (dagm ccu_in / grp_sel pins)

    # ---- left strip: wl_buffer (inner column) and weight_line_buffer (outer column), R0, one per row
    ox_wl = -1.0 - wl["bbox"][2]
    ox_wn = ox_wl + wl["bbox"][0] - 1.0 - wn["bbox"][2]
    x_left = q(ox_wn + wn["bbox"][0] - 1.5)
    wls, wns = [], []
    for r in range(DA_N):
        i = g.place("wl_buffer", f"XDA_WLD_{r}", ox_wl, y_wl[r] - 1.34, "R0",
                    {"IN": f"da_wwl<{r}>", "WL": f"DA_WLB<{r}>", "VDD": "VDD", "VSS": "VSS"})
        wls.append(i)
        x, y = g.land(i, "WL", 2)
        g.hline("M2", y, x, 17.2, i.conns["WL"], w=0.18)          # into the row's M2 at x 17.08
        x, y = g.land(i, "IN", 8)
        g.rect("M8", x, y - M8W / 2, x_right, y + M8W / 2, i.conns["IN"])
        g.pin(i.conns["IN"], "M8", (x_right - 0.5, y - M8W / 2, x_right, y + M8W / 2), "input")
        j = g.place("weight_line_buffer", f"XDA_WLN_{r}", ox_wn, y_w[r] - 4.995, "R0",
                    {"W_IN": f"weight_lines<{r}>", "W_OUT": f"DA_W<{r}>", "VDD": "VDD", "VSS": "VSS"})
        wns.append(j)
        x, y = g.land(j, "W_OUT", 2)
        g.hline("M2", y, x, 16.3, j.conns["W_OUT"])
        g.cut(1, 16.3, y, j.conns["W_OUT"])
        g.rect("M1", 16.2, 3.30 + DA_RP * r, 18.25, 3.40 + DA_RP * r, j.conns["W_OUT"])  # into weight<r>
        x, y = g.land(j, "W_IN", 8)
        g.rect("M8", x, y - M8W / 2, x_right, y + M8W / 2, j.conns["W_IN"])
        g.pin(j.conns["W_IN"], "M8", (x_right - 0.5, y - M8W / 2, x_right, y + M8W / 2), "input")

    # ---- above dagm_macro: bitline channel (M5 tracks), write-driver row
    TR0, TRP = 282.3, 0.40
    y_tr = [q(TR0 + TRP * c) for c in range(DA_N)]
    y_row = q(y_tr[-1] + 1.4 - wd["bbox"][1])          # write-driver origin y
    X0, PITCH = 1.0, 6.2
    drv = []
    for c in range(DA_N):
        # column c in slot 15 - c: then bl<c> (spine at x 15 - c) ends left of the driver's BL pin and
        # blb<c> (spine at x 100 - c) starts right of its BLB pin, so both share track c
        i = g.place("write_driver", f"XDA_WD_{c}", X0 - wd["bbox"][0] + PITCH * (DA_N - 1 - c), y_row, "R0",
                    {"BL": f"DA_BL<{c}>", "BLB": f"DA_BLB<{c}>", "DIN": f"m_wdata<{c}>", "WE": "DA_WE",
                     "VDD": "VDD", "VSS": "VSS"})
        drv.append(i)
        for n, xs, ytop in (("BL", 15 - c + 0.09, 277.09 + 0.3 * c), ("BLB", 100 - c + 0.09, 281.59 - 0.3 * c)):
            netn = i.conns[n]
            g.vline("M4", xs, ytop - 0.1, y_tr[c], netn, w=0.18, ext=0.1)     # spine, extended up
            g.pad("M4", xs, y_tr[c], netn, o="h")
            g.cut(4, xs, y_tr[c], netn)
            x, y = g.land(i, n, 6)
            g.hline("M5", y_tr[c], xs, x, netn)
            g.pad("M5", x, y_tr[c], netn, o="h")
            g.cut(5, x, y_tr[c], netn)
            g.vline("M6", x, y_tr[c], y, netn, w=RW)
        for n, o in (("WE", "h"), ("VSS", "h"), ("VDD", "v")):
            x, y = g.land(i, n, 2, o=o)
            g.cut(2, x, y, i.conns[n])
            g.rail(f"wd_{n}", "M3", y, i.conns[n], x)
    # WE buffer above the row, right end: WL down on M4 to the WE rail; VDD / VSS down on M2
    x_web = max(i.bbox()[2] for i in drv) + 1.5 - wl["bbox"][0]
    web = g.place("wl_buffer", "XDA_WEB", x_web, max(i.bbox()[3] for i in drv) + 1.5 - wl["bbox"][1], "R0",
                  {"IN": "da_wdrv_en", "WL": "DA_WE", "VDD": "VDD", "VSS": "VSS"})
    y_top = q(max(i.bbox()[3] for i in drv + [web]) + 1.5)
    for i in drv:
        x, y = g.land(i, "DIN", 7)
        g.vline("M7", x, y, y_top, i.conns["DIN"], w=RW, ext=0)
        g.pin(i.conns["DIN"], "M7", (x - RW / 2, y_top - 0.3, x + RW / 2, y_top), "input")

    i = web
    x, y = g.land(i, "WL", 4)
    yr = g.rails["wd_WE"]["y"]
    g.vline("M4", x, yr, y, "DA_WE")
    g.cut(3, x, yr, "DA_WE")
    g.rail("wd_WE", "M3", yr, "DA_WE", x)
    for n in ("VSS", "VDD"):
        x, y = g.land(i, n, 1)
        g.cut(1, x, y, n)
        yr = g.rails[f"wd_{n}"]["y"]
        g.vline("M2", x, y, yr, n)
        g.cut(2, x, yr, n)
        g.rail(f"wd_{n}", "M3", yr, n, x)
    x, y = g.land(i, "IN", 8)
    g.rect("M8", x, y - M8W / 2, x_right, y + M8W / 2, "da_wdrv_en")
    g.pin("da_wdrv_en", "M8", (x_right - 0.5, y - M8W / 2, x_right, y + M8W / 2), "input")

    # ---- power: dagm VDD / VSS (M6 pins at its top right) up to the driver rails; strip straps
    for n, x in (("VDD", 108.08), ("VSS", 110.68)):
        yr = g.rails[f"wd_{n}"]["y"]
        g.rect("M6", x - 0.4, 280.59, x + 0.4, y_top, n)
        g.stack(x, yr, 3, 6, n)
        g.rails[f"wd_{n}"]["xs"].append(x)
        g.pin(n, "M6", (x - 0.4, y_top - 0.5, x + 0.4, y_top), "inputOutput")
    for lst, pins in ((wls, (("VSS", "M4"), ("VDD", "M4"))), (wns, (("VSS", "M2"), ("VDD", "M2")))):
        for n, lay in pins:
            yr = g.rails[f"wd_{n}"]["y"]
            x = straps(g, lst, n, lay, yr, n)
            if lay == "M2":
                g.cut(2, x, yr, n)
            else:
                g.cut(3, x, yr, n)
            g.rails[f"wd_{n}"]["xs"].append(x)
    for key, r in g.rails.items():
        g.hline("M3", r["y"], min(r["xs"]), max(r["xs"]), r["net"], w=RW)
    dg.absorb_pads(g)
    g.meta = dict(box=(x_left, -1.5, x_right, y_top), arr=ab,
                  label={"XDAGM": "AL dagm_macro (unchanged)\nDAMEM 16x16 + Group MUX"})
    return g


# ================================================================ drawing
def draw(g, path, window=None, title="", extra=True):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.patches import Rectangle
    box = window or g.meta["box"]
    wdt, hgt = box[2] - box[0], box[3] - box[1]
    fs = (12, max(6.0, min(16.0, 12 * hgt / wdt)))
    fig, ax = plt.subplots(figsize=fs, dpi=130)
    labels = g.meta.get("label", {})
    for i in g.insts:
        b = i.bbox()
        big = i.name in labels
        ax.add_patch(Rectangle((b[0], b[1]), b[2] - b[0], b[3] - b[1], fc="#f3e6c8" if big else "#e9eef7",
                               ec="#555", lw=0.6))
        cx, cy = center(b)
        if big and box[0] < cx < box[2] and box[1] < cy < box[3]:
            ax.text(cx, cy, labels[i.name], ha="center", va="center", fontsize=12, clip_on=True)
    if extra:
        for lay, b, n, k in g.extra:
            ax.add_patch(Rectangle((b[0], b[1]), b[2] - b[0], b[3] - b[1], fc=COLORS[lay], ec="none", alpha=0.25))
    order = ["M1", "M2", "M3", "M4", "M5", "M6", "M7", "M8"]
    for lay in order:
        for l2, b, n, k in g.shapes:
            if l2 == lay:
                ax.add_patch(Rectangle((b[0], b[1]), b[2] - b[0], b[3] - b[1], fc=COLORS[lay], ec="none",
                                       alpha=0.5 if lay in ("M6", "M7", "M8") else 0.8))
    for n, lay, b, d in g.pins:
        ax.add_patch(Rectangle((b[0], b[1]), b[2] - b[0], b[3] - b[1], fc="none", ec="k", lw=0.6))
    if window:
        for i in g.insts:
            b = i.bbox()
            if b[2] > box[0] and b[0] < box[2] and b[3] > box[1] and b[1] < box[3] and i.name not in labels:
                ax.text(b[0] + 0.1, b[3] - 0.1, f"{i.cell}\n{i.name}", fontsize=6, va="top")
    ax.set_xlim(box[0] - 1, box[2] + 1)
    ax.set_ylim(box[1] - 1, box[3] + 1)
    ax.set_aspect("equal")
    ax.set_xlabel("x (um)")
    ax.set_ylabel("y (um)")
    ax.legend([Rectangle((0, 0), 1, 1, fc=COLORS[l]) for l in order[1:]], order[1:], loc="upper right",
              fontsize=8, framealpha=0.9)
    ax.set_title(title, fontsize=11)
    fig.savefig(path, bbox_inches="tight")
    plt.close(fig)


def draw_top(macros, path):
    """mem_arrays floorplan: the three macros as boxes, next to digital_top."""
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.patches import Rectangle, FancyArrowPatch
    fig, ax = plt.subplots(figsize=(12, 11), dpi=130)
    col = {"ws": "#dbe8f7", "dm": "#e3f2df", "da": "#f6e3c8"}
    for key, (name, b, txt) in macros.items():
        ax.add_patch(Rectangle((b[0], b[1]), b[2] - b[0], b[3] - b[1], fc=col[key], ec="#333", lw=1.2))
        ax.text(*center(b), f"{name}\n{b[2] - b[0]:.0f} x {b[3] - b[1]:.0f} um\n{txt}", ha="center",
                va="center", fontsize=10)
    xs = [b[0] for _, b, _ in macros.values()] + [b[2] for _, b, _ in macros.values()]
    ys = [b[1] for _, b, _ in macros.values()] + [b[3] for _, b, _ in macros.values()]
    core = (min(xs), min(ys), max(xs), max(ys))
    ax.add_patch(Rectangle((core[0] - 2, core[1] - 2), core[2] - core[0] + 4, core[3] - core[1] + 4,
                           fc="none", ec="k", lw=1.5, ls="--"))
    ax.text(core[0], core[3] + 4, f"mem_arrays about {core[2] - core[0] + 4:.0f} x {core[3] - core[1] + 4:.0f} um "
            f"({(core[2] - core[0] + 4) * (core[3] - core[1] + 4) / 1e3:.1f}k um2)", fontsize=11)
    dt = (core[2] + 10, core[1], core[2] + 10 + 191, core[1] + 367)
    ax.add_patch(Rectangle((dt[0], dt[1]), dt[2] - dt[0], dt[3] - dt[1], fc="#eeeeee", ec="#777", lw=1, ls=":"))
    ax.text(*center(dt), "digital_top (APR)\nabout 191 x 367 um\nmemory pins on its LEFT edge",
            ha="center", va="center", fontsize=10, color="#444")
    ws, dm, da = macros["ws"][1], macros["dm"][1], macros["da"][1]
    for b, lab in ((ws, "ws_* pins (M4 / M5 / M6),\nws_sensed, m_wdata"), (dm, "dm_* pins, dm_sensed")):
        yy = (b[1] + b[3]) / 2
        ax.add_patch(FancyArrowPatch((b[2], yy), (dt[0], yy), arrowstyle="-|>", mutation_scale=14,
                                     color="#1aa6a6", lw=2))
        ax.text((da[0] + da[2]) / 2, yy + 3, f"{lab}\nover dagm_macro on M8 (proposal)", ha="center",
                fontsize=8, color="#106b6b")
    yy = (da[1] + da[3]) / 2 - 40
    ax.add_patch(FancyArrowPatch((da[2], yy), (dt[0], yy), arrowstyle="-|>", mutation_scale=14, color="#d6862f",
                                 lw=2))
    ax.text(da[2] + 2, yy - 10, "ccu_in<127:0>, grp_sel (M3)\nda_* (M8)", fontsize=8, color="#8a4b0f")
    ax.set_xlim(core[0] - 10, dt[2] + 10)
    ax.set_ylim(min(core[1], dt[1]) - 10, max(core[3], dt[3]) + 15)
    ax.set_aspect("equal")
    ax.set_xlabel("x (um)")
    ax.set_ylabel("y (um)")
    ax.set_title("mem_arrays floorplan (proposal, macro sizes from the generators; not checked)", fontsize=11)
    fig.savefig(path, bbox_inches="tight")
    plt.close(fig)


def report(name, g):
    errs = check(g)
    b = g.meta["box"]
    print(f"{name}: {len(g.insts)} instances, {len(g.shapes)} shapes, {len(g.pins)} pins, "
          f"about {b[2] - b[0]:.1f} x {b[3] - b[1]:.1f} um; spacing problems {len(errs)}; "
          f"cells closer than 0.6 um {len(dg.check_overlap(g))}")
    for lay, d, a, bb in errs[:25]:
        print(f"  {lay} gap {d:.3f}: {a[2]} {tuple(round(v, 3) for v in a[1])} {a[3]}  <->  "
              f"{bb[2]} {tuple(round(v, 3) for v in bb[1])} {bb[3]}")
    for a, bb, d in dg.check_overlap(g)[:10]:
        print(f"  overlap {a} - {bb}: {d:.3f}")
    return errs


def main():
    cells = ws_cells(dg.parse_probe(dg.PROBE))
    FIG.mkdir(parents=True, exist_ok=True)
    ws = with_fixes(build_ws, cells)
    da = with_fixes(build_da, cells)
    dm = dg.build(cells)
    n = len(report("weight_sram_macro", ws)) + len(report("damem_macro", da))
    draw(ws, FIG / "weight_sram_array_macro_plan.png",
         title="Weight SRAM macro plan (generated, not yet DRC / LVS checked)")
    draw(ws, FIG / "weight_sram_array_macro_plan_zoom.png", window=(-18, -44, 12, -10),
         title="Zoom: periphery tiers under columns 0-2, left end")
    draw(da, FIG / "dagm_macro_plan.png",
         title="DAMEM macro plan: AL dagm_macro (unchanged) + B08 periphery (generated, not checked)")
    draw(da, FIG / "dagm_macro_plan_zoom.png", window=(-12, 270, 30, 300),
         title="Zoom: top left, bitline spines, channel and the first write drivers")
    # top-level arrangement: left column = Weight SRAM (top) over DOMEM (bottom, mirrored so its
    # inputs face right); right column = DAMEM macro, next to digital_top
    def size(b):
        return b[2] - b[0], b[3] - b[1]
    wsw, wsh = size(ws.meta["box"])
    dmb = (dm.meta["x_left"], dm.meta["y_bottom"], dm.meta["arr"][2] + 3.5, dm.meta["y_top"])
    dmw, dmh = size(dmb)
    daw, dah = size(da.meta["box"])
    lw = max(wsw, dmw)
    gapc = 4.0
    macros = {
        "dm": ("domem_macro (MY)", (lw - dmw, 0, lw, dmh), "DOMEM 16x16 + periphery"),
        "ws": ("weight_sram_macro", (lw - wsw, dmh + gapc, lw, dmh + gapc + wsh), "Weight SRAM 32x16 + periphery"),
        "da": ("damem_macro", (lw + gapc, 0, lw + gapc + daw, dah), "dagm_macro + periphery"),
    }
    draw_top(macros, FIG / "mem_array_plan.png")
    print("wrote figures in", FIG.relative_to(ROOT))
    return 1 if n else 0


if __name__ == "__main__":
    sys.exit(main())
