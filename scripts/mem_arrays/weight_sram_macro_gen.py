#!/usr/bin/env python3
"""weight_sram_macro_gen.py - the Weight SRAM macro: Alex's weight_sram_array (unchanged) + the B08
Weight SRAM periphery.

    py -3 scripts/mem_arrays/weight_sram_macro_gen.py [--fig]      # from the repo root

Same flow as damem_macro_gen.py: reads reports/mem_array/mem_layout_probe.txt (cell sizes and pins),
places and routes, checks the spacing between what it draws, and writes
scripts/mem_arrays/weight_sram_macro_build.il. The via landings inside our cells are designed by
domem_landing_fix.py from weight_sram_macro_map.txt (wsMap()), damem_macro_map.txt and
domem_macro_map.txt. If reports/mem_array/weight_sram_macro_near.txt exists (wsNear(): the array metal
next to every shape drawn at its edge), it is checked as well.

PUF symmetry (reports/puf/results_stage_C.md: Q / QB load mismatch <= 0.05 fF; Alex,
reports/weight_sram/results_layout_pex.md 6.4: no routing over the array on M1-M4, better M5 too):
  - Nothing is drawn over the 32 x 16 fbc8t cells, on any layer. The row drivers sit on the RIGHT,
    the side their inputs come from, so no input crosses the array. The only shapes inside the cell
    area are 0.10 um continuations of the array's own lines at its edge (M2 bitlines at the bottom;
    M3 WL, CUTB and VSS at the right), same net and same width. over_array() stops on anything else.
  - Column periphery: each cell is centred on its column (BL and BLB via points symmetric about the
    column middle), so BL and BLB get M4 jogs of the same length; both M5 tracks of a column cover
    the same y range (the shorter one is extended); DIN (M5) and DOUT (M6) run down column middles.
    What is left (via types inside the cells, a few M4 crossings) is listed per column in
    reports/mem_array/weight_sram_macro_symmetry.txt.

Floorplan (macro coordinates = the fbc8t tiles' frame: tile (row 0, column 0) at (0, 0); row 0 at the
bottom, column 0 at the left. Alex's weight_sram_array of 12/08 has its tiles at (0, ARR_Y0) inside
its own cell, so XWS_ARR is placed at (0, -ARR_Y0), R0):
  right    inner 4 columns: 32 wl_buffer MY (row r in column r % 4), WL on M3 into the row line;
           trunk band: VSS / VDD M6 trunks, bottom to top of the macro;
           outer 4 columns: 32 cutb_driver MY, CUTB on M3 into the row line (over the wl_buffers).
           Inputs ws_wl / ws_fbcut on M5 to the right edge, power on M4 straps up to two M3 rails
           above the strip. Each driver sits D_WL / D_CB off its row line (short M3 jog) so that none
           of its via pads meets a line passing over it (see D_WL).
  gap      array VSS: M3 stubs on its row-boundary VSS rails, M4 line up to the top VSS rail
  below    bitlines: the array's M2 continued down, M2 -> M5 stack, M5 tracks; tiers bl_precharge x2,
           puf_pulldown (MY) x2, sense_amp x3, write_driver x2, M3 rails per tier;
           array VDD: M3 down from its VDD pin to a rail
  right of the tiers, below the strip: PRE_B / PEVAL / SAE / WE drivers on M7 tracks into the rails
Rules: generic 65 nm numbers with margin (domem_macro_gen.py), not the deck. Calibre (12/10): DRC 0
results, LVS CORRECT.
"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import domem_macro_gen as dg  # noqa: E402
import domem_landing_fix as lf  # noqa: E402
import macro_plans as mp  # noqa: E402
import damem_macro_gen as dag  # noqa: E402
from domem_macro_gen import q, gap, tpt, center, LW, RW, EXT  # noqa: E402

ROOT = dg.ROOT
OUT_IL = ROOT / "scripts/mem_arrays/weight_sram_macro_build.il"
MAP = ROOT / "reports/mem_array/weight_sram_macro_map.txt"
NEAR = ROOT / "reports/mem_array/weight_sram_macro_near.txt"
SYM = ROOT / "reports/mem_array/weight_sram_macro_symmetry.txt"
FIG = ROOT / "reports/mem_array/fig"
LIB, CELL = "final_project_lib", "weight_sram_macro"

# ---- weight_sram_array facts (mem_layout_probe.txt; results_layout_pex.md 6.3)
ROWS, COLS, RP, CP = 32, 16, 2.68, 3.325
CORE = (0.0, 0.0, COLS * CP, ROWS * RP)     # the fbc8t cells, 53.2 x 85.76
# Alex's layout of 12/08 19:22 (wsAlexCheck 12/10): bBox (0, 0)-(53.2, 86.46), the fbc8t mosaic at
# (0, 0.35), M3 VDD lines at y 0.05-0.15 and 86.31-86.41, BL / BLB M2 continued to y 0 and 86.46.
# Until 12/10 a Virtuoso session still held the older copy with the tiles at (0, 0) (wsNear, wsEdge
# read that), while Calibre streamed the saved one: the 95 M3.S.1 at the right edge were that 0.35 um.
ARR_Y0 = 0.35                               # tile origin inside weight_sram_array
ARR_BOX = (0.0, -ARR_Y0, 53.2, 86.46 - ARR_Y0)   # weight_sram_array bBox, macro coordinates
X_BL, X_BLB, X_VDD2 = 0.65, 2.625, 1.64     # per column: M2 BL, BLB, VDD centre lines (0.10 wide)
Y_WL, Y_CB = 2.10, 1.385                    # per row: M3 WL, CUTB centre lines (0.10 wide)
VDD_LINE = (0.0, 0.05 - ARR_Y0, 53.2, 0.15 - ARR_Y0)   # M3 VDD line under the cells (pin at x 25.5-27.5)
X_VDD_DROP = (26.3, 26.9)                   # M3 down from the VDD pin, between BLB<7> and BL<8>
EDGE_IN = 0.10                              # continuations of the array's lines reach this far into the cells

# ---- floorplan knobs (um)
GAP_ARR = 2.0          # array right edge to the first driver column (Alex: 2-3 um to other blocks)
X_GV = CORE[2] + 1.0   # array VSS: M4 line in that gap
NCOL, GAP_COL = 4, 1.0
# Driver pin offset from its row line. Lines passing over a driver column: WL (y 2.10 in the row) over
# the wl_buffer columns, CUTB (1.385) over both. Pads ('h', 0.14 high) of every via must keep 0.10 to
# them. Searched on a 5 nm grid (pin y in the row, mod 2.68): with no offset the wl_buffer IN pad sits
# on the CUTB line; D_WL -0.34 / D_CB +0.15 leaves >= 0.155 um everywhere. Also keeps IN / FBCUT M5
# lines and pads 0.9 um apart.
D_WL, D_CB = -0.34, 0.15
# array VDD: a short M3 drop from its VDD pin to an M3 rail across all 16 columns, between the array
# and the bitline stacks, so every BL and BLB line crosses it the same way (a drop that ran down to
# the stacks sat next to BL<8> only)
Y_VDD0 = -0.7          # array VDD rail
X_VDD0 = -0.5          # its left end, left of column 0
Y_STK = -1.1           # M2 -> M5 bitline stack, below that rail
TRUNK_W = 0.8
PADH = 0.07            # half height of an 'h' pad
TIER_GAP = 0.8         # between the extents of two tiers (cells, pads and rails)
TAG = {"bl_precharge": "PRE", "puf_pulldown": "PUF", "sense_amp": "SA", "write_driver": "WD"}
# (cell, tiers, orientation, extra room above / below the cell outline for rails and pads)
TIERS = (("bl_precharge", 2, "R0", 0.1, 0.6), ("puf_pulldown", 2, "MY", 0.6, 0.25),
         ("sense_amp", 3, "R0", 0.0, 0.0), ("write_driver", 2, "R0", 0.0, 0.0))
SA_VSS_M2 = dg.SA_VSS_M2


def x_mid(c):
    """Middle of column c: half way between its BL and BLB lines."""
    return CP * c + (X_BL + X_BLB) / 2


def ws_nets():
    """weight_sram_array terminal -> our net."""
    net = {"VDD": "VDD", "VSS": "VSS"}
    for c in range(COLS):
        net[f"BL<{c}>"], net[f"BLB<{c}>"] = f"WS_BL<{c}>", f"WS_BLB<{c}>"
    for r in range(ROWS):
        net[f"WL<{r}>"], net[f"CUTB<{r}>"] = f"WS_WLB<{r}>", f"WS_CUTB<{r}>"
    return net


def array_known(g):
    """The array metal at its right and bottom edges (fbc8t: M3 WL / CUTB / VSS lines run to both
    cell edges, M2 BL / BLB / VDD to the top and bottom edges), so the spacing check sees it."""
    e = CORE[2]
    for r in range(ROWS):
        y0 = RP * r
        g.extra += [("M3", (e - 0.6, y0 + Y_WL - 0.05, e, y0 + Y_WL + 0.05), f"WS_WLB<{r}>", "cellpin"),
                    ("M3", (e - 0.6, y0 + Y_CB - 0.05, e, y0 + Y_CB + 0.05), f"WS_CUTB<{r}>", "cellpin")]
    for r in range(ROWS + 1):
        y0 = RP * r
        g.extra.append(("M3", (e - 0.6, max(CORE[1], y0 - 0.10), e, min(CORE[3], y0 + 0.10)), "VSS", "cellpin"))
    for c in range(COLS):
        x0 = CP * c
        g.extra += [("M2", (x0 + X_BL - 0.05, ARR_BOX[1], x0 + X_BL + 0.05, 0.6), f"WS_BL<{c}>", "cellpin"),
                    ("M2", (x0 + X_BLB - 0.05, ARR_BOX[1], x0 + X_BLB + 0.05, 0.6), f"WS_BLB<{c}>", "cellpin"),
                    ("M2", (x0 + X_VDD2 - 0.05, -0.25, x0 + X_VDD2 + 0.05, 0.6), "VDD", "cellpin")]
        # Alex's M3_M2 via from that stub onto the VDD line (12/08: at (1.64, 0.14) in his cell)
        g.extra += [(lay, (x0 + X_VDD2 - 0.09, q(0.05 - ARR_Y0), x0 + X_VDD2 + 0.09, q(0.23 - ARR_Y0)), "VDD", "cellpin")
                    for lay in ("M2", "M3")]
    g.extra += [("M3", VDD_LINE, "VDD", "cellpin"), ("M3", (CORE[0], CORE[1], CORE[2], 0.10), "VSS", "cellpin")]


def via_at(g, i, pin, top, o1="v", o="v"):
    """Where g.land(i, pin, top, o1=o1, o=o) will put the via (draws nothing)."""
    x, y = i.pin(pin)
    turn = i.o in ("R90", "R270")
    sw = {"v": "h", "h": "v"}
    f = g.fixes.get((i.cell, pin, sw[o1] if turn else o1, sw[o] if turn else o, top))
    if f:
        gx, gy = tpt((f[0], f[1]), i.o)
        return q(x + gx), q(y + gy)
    return x, y


def up(g, i, pin, top, o="v"):
    """M1 -> M2 landing as the maps allow (its M2 pad turns if it must), then VIA2 and a stack up to
    `top` with M3.. pads of orientation o, whatever the M2 pad did."""
    net = i.conns[pin]
    x, y = g.land(i, pin, 2)
    if top > 2:
        g.cut(2, x, y, net)
        g.stack(x, y, 3, top, net, o=o)
    return x, y


def trunk_via(g, xt, y, net):
    """M5 onto a 0.8 um M6 trunk: a 0.78 um M5 pad and four VIA5 cuts in a row (a single cut under
    the wide M6 gave VIA5.R, DAMEM and here, 12/09; same pad and cuts as damem_macro_gen.py)."""
    g.rect("M5", xt - 0.39, y - 0.07, xt + 0.39, y + 0.07, net, "pad")
    for d in (-0.30, -0.10, 0.10, 0.30):
        g.cut(5, xt + d, y, net)


def build(cells, fixes=None):
    """fixes None: build once to collect the landings, design the moved ones from the maps, build again."""
    if fixes is None:
        maps = [m for m in (MAP, dag.MAP, lf.MAP) if m.exists()]
        fixes = lf.landing_offsets(build(cells, {}).specs, path=maps) if maps else {}
    # mem_layout_probe.txt predates Alex's 12/08 layout: its bBox and VDD / VSS pins for the array are
    # in the older frame (tiles at 0); move them into the saved cell's frame (tiles at ARR_Y0)
    # (once: build() calls itself, and macro_plans.py passes the same dict on)
    arr = cells["weight_sram_array"]
    if not arr.get("alex_1208"):
        pins = {n: [(lay, (b[0], q(b[1] + ARR_Y0), b[2], q(b[3] + ARR_Y0))) for lay, b in v]
                for n, v in arr["pins"].items()}
        cells["weight_sram_array"] = dict(arr, pins=pins, bbox=(0.0, 0.0, ARR_BOX[2], ARR_BOX[3] + ARR_Y0),
                                          alex_1208=True)
    g = mp.PlanGen(cells)
    g.fixes = fixes
    g.place("weight_sram_array", "XWS_ARR", 0, -ARR_Y0, "R0", ws_nets())
    array_known(g)
    wl, cb = cells["wl_buffer"], cells["cutb_driver"]

    # ================================================================ right: row drivers (MY)
    # MY: a cell spans x (ox - bbox[2]) .. (ox - bbox[0])
    ox_wl, x = [], CORE[2] + GAP_ARR
    for k in range(NCOL):
        ox_wl.append(q(x + wl["bbox"][2]))
        x = ox_wl[-1] - wl["bbox"][0] + GAP_COL
    x_tv = q(ox_wl[-1] - wl["bbox"][0] + 1.0 + TRUNK_W / 2)      # VSS trunk
    x_td = q(x_tv + TRUNK_W + 0.4)                                # VDD trunk
    ox_cb, x = [], x_td + TRUNK_W / 2 + 1.0
    for k in range(NCOL):
        ox_cb.append(q(x + cb["bbox"][2]))
        x = ox_cb[-1] - cb["bbox"][0] + GAP_COL
    x_right = q(x - GAP_COL + 1.5)

    sup = {}                    # (kind, column, net) -> VIA3 points on the power pins
    strip = []
    for r in range(ROWS):
        k = r % NCOL
        for kind, cell, ox, out, inp, yline, d, outnet, innet in (
                ("wl", "wl_buffer", ox_wl[k], "WL", "IN", Y_WL + RP * r, D_WL, f"WS_WLB<{r}>", f"ws_wl<{r}>"),
                ("cb", "cutb_driver", ox_cb[k], "CUTB", "FBCUT", Y_CB + RP * r, D_CB, f"WS_CUTB<{r}>",
                 f"ws_fbcut<{r}>")):
            cc = cells[cell]
            py = center(cc["pins"][out][0][1])[1]
            i = g.place(cell, f"XWS_{'WLD' if kind == 'wl' else 'CUTB'}_{r}", ox, yline + d - py, "MY",
                        {inp: innet, out: outnet, "VDD": "VDD", "VSS": "VSS"})
            strip.append(i)
            # output: M3 pad, a short M3 jog to the row line, the line into the array (0.10 like theirs)
            x, y = up(g, i, out, 3, o="h")
            dy = y - yline
            if abs(dy) < 0.12 - 1e-9:
                raise SystemExit(f"{i.name}: via {dy:+.3f} from its row line; the pad would leave short steps")
            lo, hi = (y, yline + 0.05) if dy < 0 else (yline - 0.05, y)
            # gap between the 'h' pad and the 0.10 line: under the M3 space it is a notch of one
            # polygon (DRC 12/10: M3.S.1 x 32, every cutb_driver, D_CB +0.15 left 0.025 um); then the
            # jog is as wide as the pad and fills it
            notch = abs(dy) - dg.PAD[0] / 2 - 0.05
            hw = dg.PAD[1] / 2 if notch < dg.SPACE["M3"] - 1e-9 else LW / 2
            g.rect("M3", x - hw, lo, x + hw, hi, outnet)
            g.rect("M3", CORE[2] - EDGE_IN, yline - 0.05, x + LW / 2, yline + 0.05, outnet)
            # input: M5 to the right edge
            x, y = up(g, i, inp, 5, o="h")
            g.hline("M5", y, x, x_right, innet, ext=0)
            g.pin(innet, "M5", (x_right - 0.3, y - LW / 2, x_right, y + LW / 2), "input")
            # power: VIA3 under the column's M4 strap
            for n in ("VDD", "VSS"):
                x, y = up(g, i, n, 3, o="h")
                g.cut(3, x, y, n)
                sup.setdefault((kind, k, n), []).append((x, y))
    strip_top = max(i.bbox()[3] for i in strip)
    strip_bot = min(i.bbox()[1] for i in strip)
    y_tv, y_td = q(strip_top + 0.8), q(strip_top + 1.4)          # top VSS / VDD rails
    for (kind, k, n), pts in sup.items():
        xs = {p[0] for p in pts}
        if len(xs) > 1:
            raise SystemExit(f"{kind} column {k} {n}: landings at different x {sorted(xs)}")
        x = pts[0][0]
        yr = y_tv if n == "VSS" else y_td
        g.vline("M4", x, min(p[1] for p in pts), yr, n, w=RW)
        g.cut(3, x, yr, n)
        g.rail(f"top_{n}", "M3", yr, n, x)

    # ---- array VSS: M3 stubs on the row-boundary rails, M4 line in the gap, up to the top VSS rail
    for r in range(1, ROWS):
        y = RP * r
        g.rect("M3", CORE[2] - EDGE_IN, y - 0.10, X_GV + 0.15, y + 0.10, "VSS")
        g.cut(3, X_GV, y, "VSS")
    g.vline("M4", X_GV, RP, y_tv, "VSS", w=0.30)
    g.cut(3, X_GV, y_tv, "VSS")
    g.rail("top_VSS", "M3", y_tv, "VSS", X_GV)

    # ================================================================ below: bitlines and tiers
    for c in range(COLS):
        for n, x in ((f"WS_BL<{c}>", X_BL + CP * c), (f"WS_BLB<{c}>", X_BLB + CP * c)):
            g.rect("M2", x - 0.05, Y_STK, x + 0.05, CORE[1] + EDGE_IN, n)     # the array's line, continued
            g.stack(x, Y_STK, 2, 5, n, o="h")
    # array VDD: M3 from its VDD pin down to a rail across all columns
    g.rect("M3", X_VDD_DROP[0], Y_VDD0, X_VDD_DROP[1], VDD_LINE[3], "VDD")
    g.rail("ARR_VDD", "M3", Y_VDD0, "VDD", sum(X_VDD_DROP) / 2)
    g.rail("ARR_VDD", "M3", Y_VDD0, "VDD", X_VDD0)

    conns = {
        "bl_precharge": lambda c: {"BL": f"WS_BL<{c}>", "BLB": f"WS_BLB<{c}>", "PRE_B": "WS_PREB", "VDD": "VDD"},
        "puf_pulldown": lambda c: {"BL": f"WS_BL<{c}>", "BLB": f"WS_BLB<{c}>", "PEVAL": "WS_PEVAL", "VSS": "VSS"},
        "sense_amp": lambda c: {"BL": f"WS_BL<{c}>", "BLB": f"WS_BLB<{c}>", "SAE": "WS_SAEB", "VDD": "VDD",
                                "VSS": "VSS", "DOUT": f"ws_sensed<{c}>", "DOUTB": f"WS_DOUTB<{c}>"},
        "write_driver": lambda c: {"BL": f"WS_BL<{c}>", "BLB": f"WS_BLB<{c}>", "DIN": f"m_wdata<{c}>",
                                   "WE": "WS_WE", "VDD": "VDD", "VSS": "VSS"},
    }
    vias4 = {c: [] for c in range(COLS)}      # VIA4 y on either track of column c
    outs = []                                 # (layer, x, y, net): DIN / DOUT down to the bottom edge
    tier_cells = []
    y = q(Y_STK - PADH - TIER_GAP)            # top of the next tier's extent
    for cell, T, ori, above, below in TIERS:
        cc = cells[cell]
        for t in range(T):
            oy = q(y - above - cc["bbox"][3])
            for c in range(t, COLS, T):
                # centre the cell: its BL and BLB via points symmetric about the column middle
                probe = dg.Inst(cells, cell, "probe", 0, 0, ori, {})
                vb, vbb = via_at(g, probe, "BL", 2), via_at(g, probe, "BLB", 2)
                i = g.place(cell, f"XWS_{TAG[cell]}_{c}", q(x_mid(c) - (vb[0] + vbb[0]) / 2), oy, ori, conns[cell](c))
                tier_cells.append(i)
                for n, trk in (("BL", X_BL + CP * c), ("BLB", X_BLB + CP * c)):
                    x, yy = up(g, i, n, 4, o="v")
                    g.jog("M4", yy, x, trk, i.conns[n])
                    g.cut(4, trk, yy, i.conns[n])
                    vias4[c].append(yy)
                if cell == "bl_precharge":
                    x, yy = g.land(i, "VDD", 2)
                    g.cut(2, x, yy, "VDD")
                    g.rail(f"pre{t}_VDD", "M3", yy, "VDD", x)
                    x, yy = g.land(i, "PRE_B", 1)          # PRE_B shares the BL row: M2 down to a rail below
                    g.cut(1, x, yy, "WS_PREB")
                    yr = q(oy + cc["bbox"][1] - 0.45)
                    g.vline("M2", x, yr, yy, "WS_PREB")
                    g.cut(2, x, yr, "WS_PREB")
                    g.rail(f"pre{t}_PREB", "M3", yr, "WS_PREB", x)
                elif cell == "puf_pulldown":
                    x, yy = g.land(i, "PEVAL", 2)
                    g.cut(2, x, yy, "WS_PEVAL")
                    g.rail(f"puf{t}_PEVAL", "M3", yy, "WS_PEVAL", x)
                    x, yy = g.land(i, "VSS", 1)            # VSS next to PEVAL: M2 up to a rail above
                    g.cut(1, x, yy, "VSS")
                    yr = q(oy + cc["bbox"][3] + 0.45)
                    g.vline("M2", x, yy, yr, "VSS")
                    g.cut(2, x, yr, "VSS")
                    g.rail(f"puf{t}_VSS", "M3", yr, "VSS", x)
                elif cell == "sense_amp":
                    for n in ("SAE", "VDD"):
                        x, yy = g.land(i, n, 2)
                        g.cut(2, x, yy, i.conns[n])
                        g.rail(f"sa{t}_{n}", "M3", yy, i.conns[n], x)
                    # VSS: VIA2 straight onto the cell's own M2 VSS rail (a second VIA1 merges, DOMEM 12/09)
                    x, yy = g.land_on_m2(i, SA_VSS_M2, 2, "VSS")
                    g.cut(2, x, yy, "VSS")
                    g.rail(f"sa{t}_VSS", "M3", yy, "VSS", x)
                    # DOUT: M4 to the middle of the next column, down on M6
                    x, yy = up(g, i, "DOUT", 4, o="v")
                    xt = q(x_mid(c + 1))
                    g.jog("M4", yy, x, xt, i.conns["DOUT"])
                    g.stack(xt, yy, 4, 6, i.conns["DOUT"])
                    outs.append(("M6", xt, yy, i.conns["DOUT"]))
                else:
                    for n, o in (("WE", "h"), ("VSS", "h"), ("VDD", "v")):
                        x, yy = g.land(i, n, 2, o=o)
                        g.cut(2, x, yy, i.conns[n])
                        g.rail(f"wd{t}_{n}", "M3", yy, i.conns[n], x)
                    # DIN: M4 to the middle of its column, down on M5
                    x, yy = up(g, i, "DIN", 4, o="v")
                    xt = q(x_mid(c))
                    g.jog("M4", yy, x, xt, i.conns["DIN"])
                    g.cut(4, xt, yy, i.conns["DIN"])
                    outs.append(("M5", xt, yy, i.conns["DIN"]))
            y = q(oy + cc["bbox"][1] - below - TIER_GAP)
    # both M5 tracks of a column from the stack down to the lowest VIA4 of either
    for c in range(COLS):
        for n, x in ((f"WS_BL<{c}>", X_BL + CP * c), (f"WS_BLB<{c}>", X_BLB + CP * c)):
            g.vline("M5", x, min(vias4[c]), Y_STK, n)
    y_tiers = y

    # ================================================================ control drivers, trunks
    tier_right = max(i.bbox()[2] for i in tier_cells)
    tracks = {}
    xk = x_td + TRUNK_W / 2 + 0.8
    for nm in ("WS_PREB", "WS_PEVAL", "WS_SAEB", "WS_WE"):
        tracks[nm] = q(xk)
        xk += 0.6
    x_drv = q(xk + 1.2)
    rail_ys = [r["y"] for r in g.rails.values() if r["y"] < CORE[1]]
    yd = strip_bot - 1.5
    drivers = []
    for name, cell, ip, op, innet, outnet in (
            ("XWS_PRED", "cutb_driver", "FBCUT", "CUTB", "ws_pre", "WS_PREB"),
            ("XWS_PEB", "wl_buffer", "IN", "WL", "puf_eval", "WS_PEVAL"),
            ("XWS_SAEB", "wl_buffer", "IN", "WL", "ws_sae", "WS_SAEB"),
            ("XWS_WEB", "wl_buffer", "IN", "WL", "ws_wdrv_en", "WS_WE")):
        cc = cells[cell]
        oy = q(yd - cc["bbox"][3])
        # its pins' horizontals pass the tracks' and trunks' via stacks on every rail: keep 0.5 away
        pys = [center(cc["pins"][p][0][1])[1] for p in (ip, op, "VDD", "VSS")]
        while any(abs(oy + p - ry) < 0.5 for p in pys for ry in rail_ys):
            oy = q(oy - 0.05)
        i = g.place(cell, name, x_drv - cc["bbox"][0], oy, "R0",
                    {ip: innet, op: outnet, "VDD": "VDD", "VSS": "VSS"})
        drivers.append(i)
        yd = i.bbox()[1] - 1.4
        x, yy = up(g, i, ip, 5, o="h")
        g.hline("M5", yy, x, x_right, innet, ext=0)
        g.pin(innet, "M5", (x_right - 0.3, yy - LW / 2, x_right, yy + LW / 2), "input")
        for n, xt in (("VSS", x_tv), ("VDD", x_td)):
            x, yy = up(g, i, n, 5, o="h")
            g.hline("M5", yy, x, xt, n)
            trunk_via(g, xt, yy, n)
        x, yy = up(g, i, op, 6, o="h")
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
    y_bot = q(min(y_tiers, min(i.bbox()[1] for i in drivers)) - 0.5)
    y_top = q(y_td + 0.6)

    # ---- M3 rails; supply rails into the trunks
    for key, r in g.rails.items():
        if r["net"] in ("VSS", "VDD"):
            xt = x_tv if r["net"] == "VSS" else x_td
            r["xs"].append(xt)
            g.cut(3, xt, r["y"], r["net"])            # the rail (0.20) is the M3 pad
            g.pad("M4", xt, r["y"], r["net"])
            g.cut(4, xt, r["y"], r["net"])
            trunk_via(g, xt, r["y"], r["net"])
        g.hline("M3", r["y"], min(r["xs"]), max(r["xs"]), r["net"], w=RW)
    for n, xt in (("VSS", x_tv), ("VDD", x_td)):
        g.rect("M6", xt - TRUNK_W / 2, y_bot, xt + TRUNK_W / 2, y_top, n)
        g.pin(n, "M6", (xt - TRUNK_W / 2, y_top - 0.5, xt + TRUNK_W / 2, y_top), "inputOutput")
    # ---- DIN (M5) / DOUT (M6) down to the bottom edge
    for lay, x, yy, n in outs:
        w = LW if lay == "M5" else RW
        g.rect(lay, x - w / 2, y_bot, x + w / 2, yy + EXT, n)
        g.pin(n, lay, (x - w / 2, y_bot, x + w / 2, y_bot + 0.3), "output" if "sensed" in n else "input")

    dg.absorb_pads(g)
    x_left = q(min(min(i.bbox()[0] for i in g.insts), min(b[0] for _, b, _, _ in g.shapes)) - 1.0)
    g.meta = dict(box=(x_left, y_bot, x_right, y_top), arr=ARR_BOX, tier_right=tier_right,
                  label={"XWS_ARR": "SJ weight_sram_array (unchanged)\n32 x 16 fbc8t"})
    return g


# ---------------------------------------------------------------- checks
def _covered(r, bs):
    """Is rectangle r covered by the union of the boxes bs?"""
    xs = sorted({r[0], r[2]} | {b[k] for b in bs for k in (0, 2) if r[0] < b[k] < r[2]})
    ys = sorted({r[1], r[3]} | {b[k] for b in bs for k in (1, 3) if r[1] < b[k] < r[3]})
    return all(any(b[0] <= (xs[i] + xs[i + 1]) / 2 <= b[2] and b[1] <= (ys[j] + ys[j + 1]) / 2 <= b[3] for b in bs)
               for i in range(len(xs) - 1) for j in range(len(ys) - 1))


def notches(g):
    """Same-net gaps under the space (mp.report skips same-net pairs): Calibre sees them as notches of
    one polygon (M3.S.1 x 32, 12/10). A gap is fine when other shapes of that net cover it."""
    out, eps = [], 1e-6
    for lay in ("M2", "M3", "M4", "M5", "M6", "M7"):
        s_min = dg.SPACE[lay]
        bynet = {}
        for s in g.shapes:
            if s[0] == lay:
                bynet.setdefault(s[2], []).append(s[1])
        for net, bs in bynet.items():
            bs = sorted(bs)
            for ia, a in enumerate(bs):
                for b in bs[ia + 1:]:
                    if b[0] > a[2] + s_min:
                        break
                    dx, dy = max(a[0] - b[2], b[0] - a[2], 0), max(a[1] - b[3], b[1] - a[3], 0)
                    d = (dx * dx + dy * dy) ** 0.5
                    if not eps < d < s_min - eps:
                        continue
                    if dx > eps and dy > eps:
                        out.append(f"{lay} {net}: {a} / {b} corner gap {d:.3f}")
                        continue
                    if dy > eps:
                        lo, hi = (a, b) if a[3] <= b[1] else (b, a)
                        r = (max(a[0], b[0]), lo[3], min(a[2], b[2]), hi[1])
                    else:
                        lo, hi = (a, b) if a[2] <= b[0] else (b, a)
                        r = (lo[2], max(a[1], b[1]), hi[0], min(a[3], b[3]))
                    if not _covered(r, bs):
                        out.append(f"{lay} {net}: {a} / {b} gap {d:.3f}")
    return out


def over_array(g):
    """Every generated shape that reaches into the fbc8t cells, except the 0.10 um continuations of
    the array's own lines at its edge (M2 bitlines at the bottom, M3 at the right)."""
    out = []
    for lay, b, net, kind in g.shapes:
        ox = min(b[2], CORE[2]) - max(b[0], CORE[0])
        oy = min(b[3], CORE[3]) - max(b[1], CORE[1])
        if ox <= 1e-9 or oy <= 1e-9:
            continue
        stub = ((lay == "M2" and re.match(r"WS_BLB?<", net) and b[1] < CORE[1] and oy <= EDGE_IN + 1e-9)
                or (lay == "M3" and b[2] > CORE[2] and ox <= EDGE_IN + 1e-9))
        if not stub:
            out.append(f"OVER ARRAY {lay} {net} {b} ({ox:.3f} x {oy:.3f} um inside the cells)")
    return out


def symmetry(g):
    """Per column: what we draw on BL vs BLB. Lengths per layer (wires and pads), vias per layer,
    same-layer neighbours of other nets within 1 um (sum of parallel length / spacing), and the area
    where another net crosses on the layer above or below. Cells' own insides not included."""
    metal = [(lay, b, n) for lay, b, n, k in g.shapes if lay.startswith("M")]
    by = {}
    for s in metal:
        by.setdefault(s[0], []).append(s)

    def stats(net):
        L, V, par, cross = {}, {}, 0.0, 0.0
        for lay, b, n, k in g.shapes:
            if n != net:
                continue
            if lay.startswith("VIA"):
                V[lay] = V.get(lay, 0) + 1
                continue
            L[lay] = L.get(lay, 0.0) + max(b[2] - b[0], b[3] - b[1])
            for o_lay, o, on in by.get(lay, []):
                if on == net:
                    continue
                xo, yo = min(b[2], o[2]) - max(b[0], o[0]), min(b[3], o[3]) - max(b[1], o[1])
                if xo > 0 and 0 < -yo < 1.0:
                    par += xo / -yo
                elif yo > 0 and 0 < -xo < 1.0:
                    par += yo / -xo
            k = int(lay[1:])
            for adj in (f"M{k - 1}", f"M{k + 1}"):
                for o_lay, o, on in by.get(adj, []):
                    if on != net:
                        xo, yo = min(b[2], o[2]) - max(b[0], o[0]), min(b[3], o[3]) - max(b[1], o[1])
                        if xo > 0 and yo > 0:
                            cross += xo * yo
        return L, V, par, cross

    lines = ["weight_sram_macro: BL vs BLB per column, generated shapes only (weight_sram_macro_gen.py)",
             "len = wire + pad length per layer (um); vias per layer; par = sum(parallel length / spacing)",
             "to other nets on the same layer within 1 um; cross = area (um2) where another net crosses on",
             "the layer above or below.", ""]
    hdr = f"{'col':>3} {'net':4} " + " ".join(f"{l:>7}" for l in ("M2", "M3", "M4", "M5")) + \
        "  " + " ".join(f"{v:>5}" for v in ("V1", "V2", "V3", "V4")) + f" {'par':>7} {'cross':>7}"
    lines.append(hdr)
    worst = {"len": 0.0, "via": 0, "par": 0.0, "cross": 0.0}
    for c in range(COLS):
        rows = []
        for tag, net in (("BL", f"WS_BL<{c}>"), ("BLB", f"WS_BLB<{c}>")):
            L, V, par, cross = stats(net)
            rows.append((L, V, par, cross))
            lines.append(f"{c:>3} {tag:4} " + " ".join(f"{L.get(l, 0):7.3f}" for l in ("M2", "M3", "M4", "M5"))
                         + "  " + " ".join(f"{V.get(v, 0):5d}" for v in ("VIA1", "VIA2", "VIA3", "VIA4"))
                         + f" {par:7.3f} {cross:7.4f}")
        (La, Va, pa, ca), (Lb, Vb, pb, cbx) = rows
        dl = max(abs(La.get(l, 0) - Lb.get(l, 0)) for l in ("M2", "M3", "M4", "M5"))
        dv = max(abs(Va.get(v, 0) - Vb.get(v, 0)) for v in ("VIA1", "VIA2", "VIA3", "VIA4"))
        worst["len"] = max(worst["len"], dl)
        worst["via"] = max(worst["via"], dv)
        worst["par"] = max(worst["par"], abs(pa - pb))
        worst["cross"] = max(worst["cross"], abs(ca - cbx))
        lines.append(f"    diff  max layer length {dl:.3f} um, vias {dv}, par {pa - pb:+.3f}, cross {ca - cbx:+.4f} um2")
    lines += ["", f"worst over the columns: length {worst['len']:.3f} um, vias {worst['via']}, "
                  f"par {worst['par']:.3f}, cross {worst['cross']:.4f} um2"]
    return lines, worst


# ---------------------------------------------------------------- SKILL output
FLAT_INST = '''  foreach(i cv~>instances
    when(i~>master
      acc = wsFlat(i~>master dbConcatTransform(i~>transform xf) lay
                   if(member(i~>master~>libName list("tsmcN65")) sprintf(nil "device %s" i~>name)
                     sprintf(nil "%s/%s" where i~>name))
                   acc)))
  acc)'''

FLAT_INST_MOSAIC = '''  foreach(i cv~>instances
    when(i~>master
      if(i~>transform then
        acc = wsFlat(i~>master dbConcatTransform(i~>transform xf) lay
                     if(member(i~>master~>libName list("tsmcN65")) sprintf(nil "device %s" i~>name)
                       sprintf(nil "%s/%s" where i~>name))
                     acc)
       else
        foreach(tx wsTiles(i)
          acc = wsFlat(i~>master dbConcatTransform(tx xf) lay sprintf(nil "%s/%s" where i~>name) acc)))))
  acc)

;; weight_sram_array holds its 512 fbc8t as one mosaic: that instance has no transform (wsNear()
;; stopped with "dbConcatTransform: Invalid transform - nil", 12/09). One transform per tile.
procedure(wsTiles(i)
  let((m xy nr nc ux uy ori out)
    m = cond((i~>objType == "mosaic" i)
             (car(errset(i~>mosaic)))
             (t car(car(errset(i~>cellView~>mosaics)))))
    if(!m then
      printf("WS ERROR: instance %s has no transform and no mosaic: skipped\\n" i~>name)
     else
      xy = m~>xy
      nr = m~>rows
      nc = m~>columns
      ux = m~>uX
      uy = m~>uY
      ori = or(car(errset(i~>orient)) car(errset(m~>orient)) "R0")
      unless(and(listp(xy) integerp(nr) integerp(nc) numberp(ux) numberp(uy))
        printf("WS ERROR: mosaic %s: xy %L rows %L columns %L uX %L uY %L; its attributes: %L\\n"
               i~>name xy nr nc ux uy car(errset(m~>?)))
        nr = 0
        nc = 0)
      unless(wsTileSeen
        printf("WS: mosaic %s: %L rows x %L columns, pitch x %L y %L, origin %L, %L\\n" i~>name nr nc ux uy xy ori)
        wsTileSeen = t)
      for(r 0 difference(nr 1)
        for(c 0 difference(nc 1)
          out = cons(list(list(plus(car(xy) times(c ux)) plus(cadr(xy) times(r uy))) ori 1.0) out))))
    out))
wsTileSeen = nil'''


def skill_flat_mosaic(common):
    """wsFlat that also expands a mosaic (weight_sram_array); the shared one (DOMEM / DAMEM) stays."""
    if common.count(FLAT_INST) != 1:
        raise SystemExit("skill_flat_mosaic: the instance loop of wsFlat changed in domem_macro_gen.py")
    return common.replace(FLAT_INST, FLAT_INST_MOSAIC)


def skill_near():
    """daNear() of damem_macro_gen.py, pointed at weight_sram_array."""
    s = dag.SKILL_DA
    s = s[s.index(";; ---------------------------------------------------------------- dagm_macro neighbours"):
          s.index(";; ---------------------------------------------------------------- schematic")]
    for a, b in (('daAna "dagm_macro"', 'wsAlex "weight_sram_array"'), ("daAna", "wsAlex"),
                 ("damem_macro_near.txt", "weight_sram_macro_near.txt"), ("damem_macro:", "weight_sram_macro:"),
                 ("damem_macro_gen.py", "weight_sram_macro_gen.py"), ("daDagmBox", "wsArrBox"),
                 ('"dagm"', '"arr"'), ("dagm_macro", "weight_sram_array"), ("dagm shapes", "array shapes"),
                 ('"DA:', '"WS:')):
        s = s.replace(a, b)
    s = re.sub(r"\bda(?=[A-Z])", "ws", s)
    # the array is not at (0, 0) here: flatten it through XWS_ARR's own placement (wsArrXf)
    flat = 'wsFlat(cv list(0:0 "R0" 1.0) lay "arr" nil)'
    if s.count(flat) != 1:
        raise SystemExit("skill_near: the array flatten call of daNear() changed in damem_macro_gen.py")
    return s.replace(flat, 'wsFlat(cv wsArrXf lay "arr" nil)')


def write_skill(g, path):
    L = []
    w = L.append
    w(";; weight_sram_macro_build.il - GENERATED by scripts/mem_arrays/weight_sram_macro_gen.py from")
    w(";; reports/mem_array/mem_layout_probe.txt. Do not edit; change the generator and run it again.")
    w(";;")
    w(";; Builds final_project_lib/weight_sram_macro: SJ weight_sram_array (unchanged) with the B08 periphery.")
    w(";; Usage in CIW (copy this file to ~/CRN65GP/; mem_ams_build.il must be in ~/CRN65GP/mem_ams/):")
    w(';;   load("~/CRN65GP/weight_sram_macro_build.il")')
    w(";;   wsMap()        ; read-only: M1 / M2 of each cell around every pin used -> weight_sram_macro_map.txt")
    w(";;   wsNear()       ; read-only: array metal next to the shapes drawn at its edge -> weight_sram_macro_near.txt")
    w(";;   wsCheck()      ; read-only: do the via landings touch M1 / M2 inside the cells? -> weight_sram_macro_check.txt")
    w(";;   wsLayout()     ; writes weight_sram_macro/layout (overwrites it)")
    w(";;   wsEdge()       ; read-only: XWS_ARR / mosaic position, M3 at the array's right edge -> weight_sram_macro_edge.txt")
    w(";;   wsCellDump()   ; read-only: the mosaic's attributes, fbc8t M2 / M3 and vias -> weight_sram_fbc8t_dump.txt")
    w(";;   wsAlexCheck()  ; read-only: SJ lib cell views by save time, weight_sram_array/layout in full -> weight_sram_alex_layout.txt")
    w(";;   wsSchematic()  ; writes weight_sram_macro/schematic and symbol (for LVS)")
    w(";; Then Calibre DRC and LVS (layout vs schematic) on weight_sram_macro.")
    w("")
    w(f'wsLib = "{LIB}"')
    w(f'wsCell = "{CELL}"')
    w('wsMemBuild = "~/CRN65GP/mem_ams/mem_ams_build.il"')
    w('wsAlex = "SJ_1388_final_project"')
    w(f"wsArrBox = list({ARR_BOX[0]} {ARR_BOX[1]} {ARR_BOX[2]} {ARR_BOX[3]})")
    arr = next(i for i in g.insts if i.name == "XWS_ARR")
    w(f'wsArrXf = list(list({arr.x} {arr.y}) "{arr.o}" 1.0)      ; XWS_ARR placement (wsNear)')
    dg.skill_tables(g, w, "ws", skip=("XWS_ARR",))
    w("")
    w(skill_flat_mosaic(dg.skill_common("ws", CELL)))
    w(skill_near())
    w(SKILL_WS)
    path.write_text("\n".join(L) + "\n", encoding="utf-8")


SKILL_WS = r''';; ---------------------------------------------------------------- array position
;; Read-only. Where XWS_ARR and its mosaic really are in weight_sram_macro/layout, and every M3 shape
;; (ours and the array's, flattened through that instance) at the array's right edge, rows 0 and 1.
;; DRC 12/09 (M3.S.1 x 95) came from Alex's array of 12/08 (tiles at (0, 0.35)) while this session
;; still held the older copy (tiles at 0): run it after reopening Virtuoso, or it reads that copy.
;; -> weight_sram_macro_edge.txt
procedure(wsEdge()
  let((cv a p n box)
    cv = dbOpenCellViewByType(wsLib wsCell "layout" "" "r")
    unless(cv error("WS: cannot open %s/%s layout" wsLib wsCell))
    p = outfile("weight_sram_macro_edge.txt")
    foreach(i cv~>instances
      when(i~>name == "XWS_ARR"
        fprintf(p "XWS_ARR %s/%s xy %L orient %L bBox %L\n" i~>libName i~>cellName i~>xy i~>orient i~>bBox)))
    a = dbOpenCellViewByType(wsAlex "weight_sram_array" "layout" "" "r")
    when(a
      fprintf(p "weight_sram_array bBox %L\n" a~>bBox)
      foreach(m car(errset(a~>mosaics))
        fprintf(p "mosaic %s xy %L orient %L rows %L columns %L uX %L uY %L bBox %L\n" m~>name m~>xy
                car(errset(m~>orient)) m~>rows m~>columns m~>uX m~>uY car(errset(m~>bBox)))))
    box = list(list(52.7 0.9) list(53.6 3.3))
    n = 0
    foreach(f wsFlat(cv list(0:0 "R0" 1.0) "M3" "macro" nil)
      when(lessp(wsGap(car(f) box) 0.0005)
        fprintf(p "  M3 %L %s\n" car(f) cadr(f))
        n = plus(n 1)))
    close(p)
    printf("WS: wrote weight_sram_macro_edge.txt, %d M3 shapes at the array's right edge\n" n)
    t))

;; Read-only. What OA holds for the array: every attribute of the mosaic (its orient is nil), and
;; fbc8t's M2 / M3 shapes and vias with their headers (cell coordinates).
;; -> weight_sram_fbc8t_dump.txt (Alex's cell: keep local)
procedure(wsCellDump()
  let((a f p vh)
    p = outfile("weight_sram_fbc8t_dump.txt")
    a = dbOpenCellViewByType(wsAlex "weight_sram_array" "layout" "" "r")
    when(a
      foreach(m car(errset(a~>mosaics))
        fprintf(p "mosaic %s: %L\n" m~>name car(errset(m~>??)))))
    f = dbOpenCellViewByType(wsAlex "fbc8t" "layout" "" "r")
    unless(f error("WS: cannot open %s/fbc8t layout" wsAlex))
    fprintf(p "fbc8t bBox %L\n" f~>bBox)
    foreach(s f~>shapes
      when(member(s~>layerName list("M2" "M3"))
        fprintf(p "%s %s %s %L points %L width %L\n" s~>layerName s~>purpose s~>objType s~>bBox
                car(errset(s~>points)) car(errset(s~>width)))))
    foreach(v car(errset(f~>vias))
      vh = v~>viaHeader
      fprintf(p "via %L xy %L orient %L bBox %L\n  header %L\n" car(errset(vh~>viaDefName))
              car(errset(v~>xy)) car(errset(v~>orient)) v~>bBox car(errset(vh~>??))))
    close(p)
    printf("WS: wrote weight_sram_fbc8t_dump.txt\n")
    t))

;; ---------------------------------------------------------------- Alex's library, read-only
;; What SJ_1388_final_project holds now: every cell view with the time its .oa file was last written
;; (newest first), and weight_sram_array/layout in full: mosaics, instances per master, its own
;; shapes, vias, terminals / pins and labels. -> weight_sram_alex_layout.txt
procedure(wsAlexCheck()
  let((p lib rows cv tm path tbl xs ys oris k)
    p = outfile("weight_sram_alex_layout.txt")
    lib = ddGetObj(wsAlex)
    unless(lib error("WS: no library %s" wsAlex))
    foreach(c lib~>cells
      foreach(v c~>views
        foreach(f v~>files
          when(and(stringp(f~>name) rexMatchp("\\.oa$" f~>name))
            path = f~>readPath
            tm = or(when(path car(errset(fileTimeModified(path)))) 0)
            rows = cons(list(tm c~>name v~>name) rows)))))
    rows = sort(rows lambda((a b) greaterp(car(a) car(b))))
    fprintf(p "%s: %d cell views, newest first\n" wsAlex length(rows))
    foreach(r rows
      fprintf(p "  %s  %s/%s\n" if(plusp(car(r)) timeToString(car(r)) "?") cadr(r) caddr(r)))
    cv = dbOpenCellViewByType(wsAlex "weight_sram_array" "layout" "" "r")
    unless(cv error("WS: cannot open %s/weight_sram_array layout" wsAlex))
    fprintf(p "\nweight_sram_array/layout bBox %L\n" cv~>bBox)
    foreach(m cv~>mosaics
      fprintf(p "mosaic %s: %s/%s %L rows x %L columns, xy %L, uX %L uY %L, tileArray %L, bBox %L\n"
              m~>name m~>libName m~>cellName m~>rows m~>columns m~>xy m~>uX m~>uY m~>tileArray m~>bBox))
    tbl = makeTable("masters" nil)
    foreach(i cv~>instances
      unless(i~>objType == "mosaic"
        k = sprintf(nil "%s/%s" i~>libName i~>cellName)
        tbl[k] = cons(i tbl[k])))
    foreach(k tbl
      xs = mapcar(lambda((i) car(i~>xy)) tbl[k])
      ys = mapcar(lambda((i) cadr(i~>xy)) tbl[k])
      oris = nil
      foreach(i tbl[k] unless(member(i~>orient oris) oris = cons(i~>orient oris)))
      fprintf(p "instances of %s: %d, origins x %g..%g y %g..%g, orient %L\n" k length(tbl[k])
              apply('min xs) apply('max xs) apply('min ys) apply('max ys) oris))
    fprintf(p "own shapes:\n")
    foreach(s cv~>shapes
      unless(s~>objType == "label"
        fprintf(p "  %s %s %s %L\n" s~>layerName s~>purpose s~>objType s~>bBox)))
    fprintf(p "vias:\n")
    foreach(v car(errset(cv~>vias))
      fprintf(p "  %s xy %L bBox %L\n" car(errset(v~>viaHeader~>viaDefName)) v~>xy v~>bBox))
    fprintf(p "terminals:\n")
    foreach(trm cv~>terminals
      foreach(pn trm~>pins
        fprintf(p "  %s %s %L\n" trm~>name pn~>fig~>layerName pn~>fig~>bBox)))
    fprintf(p "labels:\n")
    foreach(s cv~>shapes
      when(s~>objType == "label"
        fprintf(p "  %s %s %s %L\n" s~>theLabel s~>layerName s~>purpose s~>xy)))
    close(p)
    dbClose(cv)
    printf("WS: wrote weight_sram_alex_layout.txt\n")
    t))

;; ---------------------------------------------------------------- schematic
wsPorts = list(
  list("ws_wl<31:0>" "input") list("ws_fbcut<31:0>" "input") list("ws_pre" "input") list("ws_sae" "input")
  list("ws_wdrv_en" "input") list("puf_eval" "input") list("m_wdata<15:0>" "input")
  list("ws_sensed<15:0>" "output") list("VDD" "inputOutput") list("VSS" "inputOutput"))

procedure(wsSup() list(list("VDD" "VDD") list("VSS" "VSS")))

wsArrPins = list(list("WL<31:0>" "WS_WLB<31:0>") list("CUTB<31:0>" "WS_CUTB<31:0>")
                 list("BL<15:0>" "WS_BL<15:0>") list("BLB<15:0>" "WS_BLB<15:0>")
                 list("VDD" "VDD") list("VSS" "VSS"))

;; Same cells and nets as the Weight SRAM part of mem_arrays (mem_ams_build.il), with VDD / VSS pins.
;; Buffered nets end in B (WS_SAEB): Calibre LVS is case-insensitive, WS_SAE would be the port ws_sae.
procedure(wsSchematic()
  let((cv x)
    unless(fboundp('memPut) load(wsMemBuild))
    unless(memHasPins(wsAlex "weight_sram_array" mapcar('car wsArrPins))
      error("WS: %s/weight_sram_array symbol lacks one of %L" wsAlex mapcar('car wsArrPins)))
    memEnsureSch()
    memFresh(wsLib wsCell "schematic")
    cv = dbOpenCellViewByType(wsLib wsCell "schematic" "schematic" "w")
    x = memPinColumn(cv 0.0 wsPorts)
    x = memColumn(cv x list(
      list(wsLib "wl_buffer"   "XWS_WLD<31:0>"  append(list(list("IN" "ws_wl<31:0>") list("WL" "WS_WLB<31:0>")) wsSup()))
      list(wsLib "cutb_driver" "XWS_CUTB<31:0>" append(list(list("FBCUT" "ws_fbcut<31:0>") list("CUTB" "WS_CUTB<31:0>")) wsSup()))
      list(wsLib "cutb_driver" "XWS_PRED"       append(list(list("FBCUT" "ws_pre") list("CUTB" "WS_PREB")) wsSup()))
      list(wsLib "wl_buffer"   "XWS_PEB"        append(list(list("IN" "puf_eval") list("WL" "WS_PEVAL")) wsSup()))
      list(wsLib "wl_buffer"   "XWS_SAEB"       append(list(list("IN" "ws_sae") list("WL" "WS_SAEB")) wsSup()))
      list(wsLib "wl_buffer"   "XWS_WEB"        append(list(list("IN" "ws_wdrv_en") list("WL" "WS_WE")) wsSup()))))
    x = memColumn(cv x list(
      list(wsLib "bl_precharge" "XWS_PRE<15:0>" list(list("PRE_B" "WS_PREB") list("BL" "WS_BL<15:0>")
                                                    list("BLB" "WS_BLB<15:0>") list("VDD" "VDD")))
      list(wsLib "puf_pulldown" "XWS_PUF<15:0>" list(list("PEVAL" "WS_PEVAL") list("BL" "WS_BL<15:0>")
                                                    list("BLB" "WS_BLB<15:0>") list("VSS" "VSS")))
      list(wsLib "sense_amp"    "XWS_SA<15:0>"  append(list(list("SAE" "WS_SAEB") list("BL" "WS_BL<15:0>") list("BLB" "WS_BLB<15:0>")
                                                           list("DOUT" "ws_sensed<15:0>") list("DOUTB" "WS_DOUTB<15:0>")) wsSup()))
      list(wsLib "write_driver" "XWS_WD<15:0>"  append(list(list("WE" "WS_WE") list("DIN" "m_wdata<15:0>")
                                                           list("BL" "WS_BL<15:0>") list("BLB" "WS_BLB<15:0>")) wsSup()))))
    x = memColumn(cv x list(list(wsAlex "weight_sram_array" "XWS_ARR" wsArrPins)))
    memFinish(cv)
    memSymbol(wsLib wsCell wsPorts)
    t))
'''


def main():
    cells = dg.parse_probe(dg.PROBE)
    g = build(cells)
    errs = mp.report("weight_sram_macro", g)
    print(f"landings {len(g.landings)}; maps used: "
          + (", ".join(m.name for m in (MAP, dag.MAP, lf.MAP) if m.exists()) or "none (default pads)"))
    over = over_array(g)
    print(f"over the array: {len(over)} shape(s) (only the 0.10 um edge continuations allowed)")
    for line in over[:20]:
        print("  " + line)
    nt = notches(g)
    print(f"same-net notches (gap under the space, not filled): {len(nt)}")
    for line in nt[:20]:
        print("  " + line)
    lines, worst = symmetry(g)
    SYM.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"BL / BLB symmetry: {lines[-1]}  ({SYM.relative_to(ROOT)})")
    n_near = 0
    if NEAR.exists():
        want = ([f"WS_WLB<{r}>" for r in range(ROWS)] + [f"WS_CUTB<{r}>" for r in range(ROWS)]
                + [f"WS_BL<{c}>" for c in range(COLS)] + [f"WS_BLB<{c}>" for c in range(COLS)] + ["VDD", "VSS"])
        out, nk = dag.near_check(g, NEAR, want=want, what="weight_sram_array", rerun="wsNear()")
        n_near = len(out)
        print(f"wsNear: {nk} generated shapes next to weight_sram_array metal; {n_near} problem(s)")
        for line in out[:40]:
            print("  " + line)
    else:
        print("wsNear: no weight_sram_macro_near.txt yet (run wsNear() in Virtuoso)")
    write_skill(g, OUT_IL)
    print(f"wrote {OUT_IL.relative_to(ROOT)}")
    if "--fig" in sys.argv:
        FIG.mkdir(parents=True, exist_ok=True)
        mp.draw(g, FIG / "weight_sram_array_macro_plan.png",
                title="weight_sram_macro: SJ weight_sram_array (unchanged) + B08 periphery (Calibre DRC 0, LVS CORRECT, 12/10)")
        mp.draw(g, FIG / "weight_sram_array_macro_plan_zoom.png", window=(-3, -26, 14, 1),
                title="Zoom: columns 0-3, bitline stacks and the first tiers")
        mp.draw(g, FIG / "weight_sram_array_macro_plan_strip.png", window=(50, -2, 82, 12),
                title="Zoom: right strip, rows 0-3 (wl_buffer, trunks, cutb_driver)")
        print(f"wrote figures in {FIG.relative_to(ROOT)}")
    return 1 if errs or over or n_near else 0


if __name__ == "__main__":
    sys.exit(main())
