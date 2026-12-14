#!/usr/bin/env python3
"""damem_macro_gen.py - the DAMEM macro: Ana's dagm_macro (unchanged) + the B08 DAMEM periphery.

    py -3 scripts/mem_arrays/damem_macro_gen.py [--fig]      # from the repo root

Reads reports/mem_array/mem_layout_probe.txt (cell sizes and pins) and the dagm_macro facts taken
from dagm_corridor_probe.txt / dagm_band_probe.txt (constants below), places and routes the
periphery, checks the spacing between what it draws, and writes scripts/mem_arrays/damem_macro_build.il.
Same flow as domem_macro_gen.py; the via landings inside our cells are designed by
domem_landing_fix.py from damem_macro_map.txt (daMap()) and domem_macro_map.txt.
If reports/mem_array/damem_macro_near.txt exists (daNear() in Virtuoso: dagm_macro metal next to
every shape drawn over or beside it), it is checked as well.

Floorplan (dagm_macro at (0, 0) R0, nothing inside it changes):
  left        inner column: 16 wl_buffer, WL on M2 straight into row r's wl M2 line;
              outer column: 16 weight_line_buffer, W_OUT on M2 to x 16.3, VIA1, M1 into weight<r>;
              power on M4 straps up to the rails of the driver row
  above       the DAMEM array brings bl<c> / blb<c> to M4 spines at x 15 - c / 100 - c; each spine
              goes up past the top band, VIA4 to M5 track c, M5 to the driver pin, M6 up into the
              driver. One row of 16 write_driver, column c in slot 15 - c; WE buffer above it
  inputs      da_wwl, weight_lines, da_wdrv_en: M8 across dagm_macro to the right edge (ASSUMED M8
              rules); m_wdata on M7 to the top edge
  right       ccu_in<127:0> and grp_sel: dagm_macro's M3 pins extended 1 um to the macro edge
  power       dagm_macro's M6 VDD / VSS pins (top right) extended up to the driver rails and the top
The rules are generic 65 nm numbers with margin, not the deck. Calibre on 12/09: DRC 0 results,
LVS CORRECT (reports/mem_array/README.md, section 5).
"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import domem_macro_gen as dg  # noqa: E402
import domem_landing_fix as lf  # noqa: E402
import macro_plans as mp  # noqa: E402
from domem_macro_gen import q, gap, LW, RW  # noqa: E402

ROOT = dg.ROOT
OUT_IL = ROOT / "scripts/mem_arrays/damem_macro_build.il"
MAP = ROOT / "reports/mem_array/damem_macro_map.txt"
NEAR = ROOT / "reports/mem_array/damem_macro_near.txt"
FIG = ROOT / "reports/mem_array/fig"
LIB, CELL = "final_project_lib", "damem_macro"
M8W = mp.M8W

# ---- dagm_macro facts (dagm_corridor_probe.txt, dagm_band_probe.txt, 12/09); rows repeat every DA_RP
DA_N, DA_RP = 16, 17.6
DAGM_BOX = (0.0, 0.0, 112.0, 281.59)
WL_ROW = (11.31, 11.49)       # row 0: wl M2 line from x 17.08 (damem_row16)
WL_PAD = (17.035, 11.10, 17.21, 11.50)   # row 0: M2 pad of cell c0 on that line (same net)
W_ROW = (3.30, 3.40)          # row 0: weight M1 line from x 18.18
W_PAD = (18.10, 3.285, 18.34, 3.41)      # row 0: M1 pad of cell c0 on that line (same net)
X_W_VIA = 16.3                # VIA1 for weight<r>: left of everything in dagm_macro on M1 / M2
VDD_M6, VSS_M6 = (107.18, 108.98), (109.58, 111.78)   # dagm M6 supply pins, y 280.59..281.59
X_RIGHT = 113.0               # macro right edge

# ---- floorplan knobs (um)
GAP_STRIP = 1.0               # dagm left edge to inner column, and between the columns
LEFT_MARGIN = 1.5
TR0, TRP = 282.3, 0.40        # M5 bitline track c at y TR0 + TRP * c (above dagm's top 281.59)
X0, PITCH = 1.0, 6.2          # write-driver slots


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


def dagm_nets(cells):
    """dagm_macro pin -> our net."""
    out = {}
    for p in cells["dagm_macro"]["pins"]:
        base = p.split("<")[0]
        out[p] = {"wl": "DA_WLB", "weight": "DA_W", "bl": "DA_BL", "blb": "DA_BLB"}.get(base, base) + p[len(base):]
    return out


def right_pin(cells, name):
    """The shape of a dagm_macro pin that reaches its right edge (x 112)."""
    for lay, b in cells["dagm_macro"]["pins"][name]:
        if abs(b[2] - DAGM_BOX[2]) < 1e-6:
            return lay, b
    raise SystemExit(f"dagm_macro pin {name}: no shape on the right edge")


def strap(g, insts, pin, y_to, net):
    """M4 strap through the `pin` of every instance in a column, up to y_to (cells use only M1 / M2,
    so M4 crosses them freely; an M2 strap would cross their own M2)."""
    xs = []
    for i in insts:
        x, y = g.land(i, pin, 4)
        xs.append((x, y))
    x = xs[0][0]
    for xx, y in xs:
        if abs(xx - x) > 1e-6:         # landing moved: M4 jog back to the strap
            g.jog("M4", y, xx, x, net)
    ys = [y for _, y in xs] + [y_to]
    g.vline("M4", x, min(ys), max(ys), net, w=RW)
    return x


def build(cells, fixes=None):
    """fixes None: build once to collect the landings, design the moved ones from the maps, build again."""
    if fixes is None:
        maps = [m for m in (MAP, lf.MAP) if m.exists()]
        fixes = lf.landing_offsets(build(cells, {}).specs, path=maps) if maps else {}
    g = mp.PlanGen(cells)
    g.fixes = fixes
    g.place("dagm_macro", "XDAGM", 0, 0, "R0", dagm_nets(cells))
    dagm_known(g)
    wl, wn, wd = cells["wl_buffer"], cells["weight_line_buffer"], cells["write_driver"]
    rel = lambda c, n: dg.center(c["pins"][n][0][1])

    # ---- left strip: wl_buffer (inner column) and weight_line_buffer (outer column), R0, one per row
    ox_wl = DAGM_BOX[0] - GAP_STRIP - wl["bbox"][2]
    ox_wn = ox_wl + wl["bbox"][0] - GAP_STRIP - wn["bbox"][2]
    x_left = q(ox_wn + wn["bbox"][0] - LEFT_MARGIN)
    wls, wns = [], []
    for r in range(DA_N):
        dy = DA_RP * r
        # wl_buffer: its WL pin on the row's wl line
        y_wl = (WL_ROW[0] + WL_ROW[1]) / 2 + dy
        i = g.place("wl_buffer", f"XDA_WLD_{r}", ox_wl, y_wl - rel(wl, "WL")[1], "R0",
                    {"IN": f"da_wwl<{r}>", "WL": f"DA_WLB<{r}>", "VDD": "VDD", "VSS": "VSS"})
        wls.append(i)
        net = i.conns["WL"]
        x, y = g.land(i, "WL", 2)
        # M2 from the via to inside the cell-c0 pad: bottom flush with the row line, top flush with
        # the pad, so the joint adds no new short edge (the pad's 0.01 step above the line is theirs)
        ylo, yhi = q(WL_ROW[0] + dy), q(WL_PAD[3] + dy)
        if not (ylo - 1e-6 <= y <= yhi + 1e-6):
            g.vline("M2", x, y, (ylo + yhi) / 2, net, ext=0)
        g.rect("M2", x, ylo, (WL_PAD[0] + WL_PAD[2]) / 2, yhi, net)
        x, y = g.land(i, "IN", 8)
        g.rect("M8", x, y - M8W / 2, X_RIGHT, y + M8W / 2, i.conns["IN"])
        g.pin(i.conns["IN"], "M8", (X_RIGHT - 0.5, y - M8W / 2, X_RIGHT, y + M8W / 2), "input")

        # weight_line_buffer: W_OUT on M2 to X_W_VIA, VIA1, M1 into weight<r>
        y_w = (W_ROW[0] + W_ROW[1]) / 2 + dy
        j = g.place("weight_line_buffer", f"XDA_WLN_{r}", ox_wn, y_w - rel(wn, "W_OUT")[1], "R0",
                    {"W_IN": f"weight_lines<{r}>", "W_OUT": f"DA_W<{r}>", "VDD": "VDD", "VSS": "VSS"})
        wns.append(j)
        net = j.conns["W_OUT"]
        x, y = g.land(j, "W_OUT", 2)
        if abs(y - y_w) <= 0.10:          # the 0.38 M2 pad at the via still covers the line at y_w
            g.hline("M2", y_w, x, X_W_VIA, net)
        else:
            g.hline("M2", y, x, X_W_VIA, net)
            g.vline("M2", X_W_VIA, y, y_w, net)
        g.cut(1, X_W_VIA, y_w, net)
        # M1 0.125 high like the c0 pad (flush top and bottom), from 0.10 left of the via into the pad
        g.rect("M1", X_W_VIA - 0.10, W_PAD[1] + dy, (W_PAD[0] + W_PAD[2]) / 2, W_PAD[3] + dy, net)
        x, y = g.land(j, "W_IN", 8)
        g.rect("M8", x, y - M8W / 2, X_RIGHT, y + M8W / 2, j.conns["W_IN"])
        g.pin(j.conns["W_IN"], "M8", (X_RIGHT - 0.5, y - M8W / 2, X_RIGHT, y + M8W / 2), "input")

    # ---- above dagm_macro: bitline channel (M5 tracks), write-driver row
    y_tr = [q(TR0 + TRP * c) for c in range(DA_N)]
    y_row = q(y_tr[-1] + 1.4 - wd["bbox"][1])          # write-driver origin y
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
    # WE buffer above the row, right end: WL, VDD and VSS down on M4 to their rails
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
        # on M4: an M2 line down from VDD would cross the cell's own M2 (y 2.155-2.255) and its VIA1
        # (daCheck 12/09); the cell uses only M1 / M2
        x, y = g.land(i, n, 4)
        yr = g.rails[f"wd_{n}"]["y"]
        g.vline("M4", x, y, yr, n)
        g.cut(3, x, yr, n)
        g.rail(f"wd_{n}", "M3", yr, n, x)
    x, y = g.land(i, "IN", 8)
    g.rect("M8", x, y - M8W / 2, X_RIGHT, y + M8W / 2, "da_wdrv_en")
    g.pin("da_wdrv_en", "M8", (X_RIGHT - 0.5, y - M8W / 2, X_RIGHT, y + M8W / 2), "input")

    # ---- power: dagm VDD / VSS (M6 pins at its top right) up to the driver rails and the top edge;
    # M4 straps through both strip columns up to the rails
    for n, (xa, xb) in (("VDD", VDD_M6), ("VSS", VSS_M6)):
        x = q((xa + xb) / 2)
        yr = g.rails[f"wd_{n}"]["y"]
        g.rect("M6", x - 0.4, 280.59, x + 0.4, y_top, n)
        # down to the M3 rail; four VIA5 cuts in a row under the 0.8 um M6 (one cut gave VIA5.R, 12/09)
        g.cut(3, x, yr, n)
        g.pad("M4", x, yr, n)
        g.cut(4, x, yr, n)
        g.rect("M5", x - 0.39, yr - 0.07, x + 0.39, yr + 0.07, n, "pad")
        for d in (-0.30, -0.10, 0.10, 0.30):
            g.cut(5, x + d, yr, n)
        g.rails[f"wd_{n}"]["xs"].append(x)
        g.pin(n, "M6", (x - 0.4, y_top - 0.5, x + 0.4, y_top), "inputOutput")
    for col in (wls, wns):
        for n in ("VSS", "VDD"):
            yr = g.rails[f"wd_{n}"]["y"]
            x = strap(g, col, n, yr, n)
            g.cut(3, x, yr, n)
            g.rails[f"wd_{n}"]["xs"].append(x)
    for key, r in g.rails.items():
        g.hline("M3", r["y"], min(r["xs"]), max(r["xs"]), r["net"], w=RW)

    # ---- right edge: ccu_in<127:0> and grp_sel, dagm's M3 pins extended to the macro edge
    for name in [f"ccu_in<{k}>" for k in range(128)] + ["grp_sel"]:
        lay, b = right_pin(cells, name)
        g.rect(lay, b[0], b[1], X_RIGHT, b[3], name)
        g.pin(name, lay, (X_RIGHT - 0.3, b[1], X_RIGHT, b[3]), "input" if name == "grp_sel" else "output")

    dg.absorb_pads(g)
    g.meta = dict(box=(x_left, -1.5, X_RIGHT, y_top), arr=DAGM_BOX,
                  label={"XDAGM": "AL dagm_macro (unchanged)\nDAMEM 16x16 + Group MUX"})
    return g


# ---------------------------------------------------------------- daNear() result
def near_check(g, path=NEAR, want=None, what="dagm_macro", rerun="daNear()"):
    """damem_macro_near.txt: for generated shape k, the dagm_macro metal within 0.2 um. A dagm shape
    that touches a generated shape takes its net; then every dagm shape closer than the spacing rule
    to a generated shape of another (or unknown) net is a RISK, and a dagm shape touched by two nets
    is a SHORT. Nets in `want` (default: what must connect into dagm_macro) that touch nothing there
    are OPEN. weight_sram_macro_gen.py uses it for weight_sram_array."""
    index = {(lay, tuple(round(v, 3) for v in b)): k for k, (lay, b, n, kind) in enumerate(g.shapes)}
    hits = {}                      # k -> list of (layer, box, where)
    k, stale = None, 0
    for line in path.read_text(encoding="utf-8").splitlines():
        m = re.match(r"^S \d+ (\S+) ([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+)", line)
        if m:                      # matched by layer and box: still valid after a rebuild
            k = index.get((m[1], tuple(round(float(v), 3) for v in m.groups()[1:5])))
            if k is None:
                stale += 1
            else:
                hits.setdefault(k, [])
            continue
        m = re.match(r"^\s+([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+) (.*)$", line)
        if m and k is not None:
            hits[k].append((g.shapes[k][0], tuple(float(v) for v in m.groups()[:4]), m[5]))
    nets = {}                      # dagm shape -> nets touching it
    for k, lst in hits.items():
        lay, b, net, kind = g.shapes[k]
        for h in lst:
            if gap(b, h[1]) == 0:
                nets.setdefault(h, set()).add(net)
    # a listed shape that touches one of those on the same layer is the same net (weight_sram_array:
    # fbc8t's BLB pin shape lies on the BLB line that our M2 meets, 0.005 um above our M2, 12/09)
    allh = sorted({h for lst in hits.values() for h in lst})
    grew = True
    while grew:
        grew = False
        for a in allh:
            for b2 in allh:
                if a[0] == b2[0] and a is not b2 and nets.get(a) and gap(a[1], b2[1]) == 0 \
                        and not nets[a] <= nets.get(b2, set()):
                    nets.setdefault(b2, set()).update(nets[a])
                    grew = True
    out = []
    for h, ns in nets.items():
        if len(ns) > 1:
            out.append(f"SHORT {h[0]} {h[1]} ({h[2]}) touches {sorted(ns)}")
    for k, lst in hits.items():
        lay, b, net, kind = g.shapes[k]
        sp = mp.SPACE.get(lay, 0.1)
        for h in lst:
            d = gap(b, h[1])
            if 0 < d < sp - 1e-9 and net not in nets.get(h, ()):
                out.append(f"RISK {lay} gap {d:.3f}: {net} {b}  <->  {h[1]} ({h[2]}) net {sorted(nets.get(h, [])) or '?'}")
    touched = {n for ns in nets.values() for n in ns}
    if want is None:
        want = ([f"DA_WLB<{r}>" for r in range(DA_N)] + [f"DA_W<{r}>" for r in range(DA_N)]
                + [f"DA_BL<{c}>" for c in range(DA_N)] + [f"DA_BLB<{c}>" for c in range(DA_N)]
                + [f"ccu_in<{k}>" for k in range(128)] + ["grp_sel", "VDD", "VSS"])
    out += [f"OPEN {n}: touches no {what} metal" for n in want if n not in touched]
    if stale:
        out.append(f"STALE {stale} shape(s) in the file are no longer generated: run {rerun} again")
    return out, len(hits)


# ---------------------------------------------------------------- SKILL output
def write_skill(g, path):
    L = []
    w = L.append
    w(";; damem_macro_build.il - GENERATED by scripts/mem_arrays/damem_macro_gen.py from")
    w(";; reports/mem_array/mem_layout_probe.txt. Do not edit; change the generator and run it again.")
    w(";;")
    w(";; Builds final_project_lib/damem_macro: AL dagm_macro (unchanged) with the B08 DAMEM periphery.")
    w(";; Usage in CIW (copy this file to ~/CRN65GP/; mem_ams_build.il must be in ~/CRN65GP/mem_ams/):")
    w(';;   load("~/CRN65GP/damem_macro_build.il")')
    w(";;   daMap()        ; read-only: M1 / M2 of each cell around every pin used -> damem_macro_map.txt")
    w(";;   daNear()       ; read-only: dagm_macro metal next to the shapes drawn over it -> damem_macro_near.txt")
    w(";;   daCheck()      ; read-only: do the via landings touch M1 / M2 inside the cells? -> damem_macro_check.txt")
    w(";;   daLayout()     ; writes damem_macro/layout (overwrites it)")
    w(";;   daSchematic()  ; writes damem_macro/schematic and symbol (for LVS)")
    w(";; Then Calibre DRC and LVS (layout vs schematic) on damem_macro.")
    w("")
    w(f'daLib = "{LIB}"')
    w(f'daCell = "{CELL}"')
    w('daMemBuild = "~/CRN65GP/mem_ams/mem_ams_build.il"')
    w('daAna = "AL_1388_final_project"')
    w('daIrene = "IL_1388_final_project"')
    w(f"daDagmBox = list({DAGM_BOX[0]} {DAGM_BOX[1]} {DAGM_BOX[2]} {DAGM_BOX[3]})")
    dg.skill_tables(g, w, "da", skip=("XDAGM",))
    w("")
    w(dg.skill_common("da", CELL))
    w(SKILL_DA)
    path.write_text("\n".join(L) + "\n", encoding="utf-8")


SKILL_DA = r''';; ---------------------------------------------------------------- dagm_macro neighbours
daNearD = 0.2
daNearBin = 2.0

procedure(daBinKey(ix iy) sprintf(nil "%d %d" ix iy))

;; Read-only. dagm_macro flattened, per layer, into 2 um bins; for every generated shape within
;; 0.3 um of dagm_macro, the dagm shapes closer than daNearD. -> damem_macro_near.txt
;; (damem_macro_gen.py checks it: same net if they touch, RISK if closer than the rule otherwise).
procedure(daNear()
  let((p cv k lay b bins ix1 ix2 iy1 iy2 key got nk nh box)
    cv = dbOpenCellViewByType(daAna "dagm_macro" "layout" "" "r")
    unless(cv error("DA: cannot open %s/dagm_macro layout" daAna))
    p = outfile("damem_macro_near.txt")
    fprintf(p "damem_macro: dagm_macro metal within %g um of each generated shape k (macro coordinates)\n" daNearD)
    nk = 0
    nh = 0
    foreach(lay list("M1" "M2" "M3" "M4" "M5" "M6" "M7")
      bins = makeTable("bins" nil)
      foreach(f daFlat(cv list(0:0 "R0" 1.0) lay "dagm" nil)
        b = car(f)
        for(ix floor(quotient(caar(b) daNearBin)) floor(quotient(caadr(b) daNearBin))
          for(iy floor(quotient(cadar(b) daNearBin)) floor(quotient(cadadr(b) daNearBin))
            key = daBinKey(ix iy)
            bins[key] = cons(f bins[key]))))
      k = 0
      foreach(s daShapes
        when(and(nth(0 s) == lay
                 lessp(nth(1 s) plus(nth(2 daDagmBox) 0.3)) greaterp(nth(3 s) difference(nth(0 daDagmBox) 0.3))
                 lessp(nth(2 s) plus(nth(3 daDagmBox) 0.3)) greaterp(nth(4 s) difference(nth(1 daDagmBox) 0.3)))
          box = list(list(nth(1 s) nth(2 s)) list(nth(3 s) nth(4 s)))
          got = nil
          for(ix floor(quotient(difference(nth(1 s) daNearD) daNearBin)) floor(quotient(plus(nth(3 s) daNearD) daNearBin))
            for(iy floor(quotient(difference(nth(2 s) daNearD) daNearBin)) floor(quotient(plus(nth(4 s) daNearD) daNearBin))
              foreach(f bins[daBinKey(ix iy)]
                when(and(!memq(f got) lessp(daGap(car(f) box) daNearD))
                  got = cons(f got)))))
          when(got
            nk = plus(nk 1)
            fprintf(p "S %d %s %.4f %.4f %.4f %.4f\n" k lay float(nth(1 s)) float(nth(2 s)) float(nth(3 s)) float(nth(4 s)))
            foreach(f got
              nh = plus(nh 1)
              fprintf(p "  %.4f %.4f %.4f %.4f %s\n" float(caar(car(f))) float(cadar(car(f))) float(caadr(car(f))) float(cadadr(car(f))) cadr(f)))))
        k = plus(k 1)))
    close(p)
    printf("DA: wrote damem_macro_near.txt, %d shapes with %d dagm_macro neighbours\n" nk nh)
    t))

;; ---------------------------------------------------------------- schematic
daPorts = list(
  list("da_wwl<15:0>" "input") list("weight_lines<15:0>" "input") list("da_wdrv_en" "input")
  list("m_wdata<15:0>" "input") list("grp_sel" "input") list("ccu_in<127:0>" "output")
  list("VDD" "inputOutput") list("VSS" "inputOutput"))

procedure(daSup() list(list("VDD" "VDD") list("VSS" "VSS")))

;; dagm_macro terminal base name -> our net base name
daDagmNets = list(list("wl" "DA_WLB") list("weight" "DA_W") list("bl" "DA_BL") list("blb" "DA_BLB")
                  list("ccu_in" "ccu_in") list("grp_sel" "grp_sel") list("VDD" "VDD") list("VSS" "VSS"))

;; The terminals of dagm_macro's symbol wired to our nets, list(list(term net) ...), keeping each
;; terminal's own bus range; nil if the symbol is missing or lacks one of daDagmNets.
procedure(daDagmConns()
  let((m names out t1 ok base n)
    m = and(ddGetObj(daAna "dagm_macro" "symbol") dbOpenCellViewByType(daAna "dagm_macro" "symbol" "" "r"))
    names = and(m m~>terminals~>name)
    ok = and(names t)
    foreach(bn daDagmNets
      base = upperCase(car(bn))
      n = strlen(base)
      t1 = car(setof(x names or(upperCase(x) == base
                                and(greaterp(strlen(x) n) upperCase(substring(x 1 plus(n 1))) == strcat(base "<")))))
      if(t1 then
        out = cons(list(t1 if(greaterp(strlen(t1) n) strcat(cadr(bn) substring(t1 plus(n 1))) cadr(bn))) out)
       else
        ok = nil))
    when(and(ok names)
      printf("DA: dagm_macro symbol terminals %L\n" names))
    and(ok reverse(out))))

;; Same cells and nets as the DAMEM part of mem_arrays (mem_ams_build.il), with VDD / VSS pins.
;; dagm_macro itself if it has a symbol with the expected pins, else its two parts (Irene's array,
;; Ana's group_mux) as in mem_ams_build.il.
procedure(daSchematic()
  let((cv x dc)
    unless(fboundp('memPut) load(daMemBuild))
    memEnsureSch()
    memFresh(daLib daCell "schematic")
    cv = dbOpenCellViewByType(daLib daCell "schematic" "schematic" "w")
    x = memPinColumn(cv 0.0 daPorts)
    x = memColumn(cv x list(
      list(daLib "wl_buffer"          "XDA_WLD<15:0>" append(list(list("IN" "da_wwl<15:0>") list("WL" "DA_WLB<15:0>")) daSup()))
      list(daLib "weight_line_buffer" "XDA_WLN<15:0>" append(list(list("W_IN" "weight_lines<15:0>") list("W_OUT" "DA_W<15:0>")) daSup()))
      list(daLib "wl_buffer"          "XDA_WEB"       append(list(list("IN" "da_wdrv_en") list("WL" "DA_WE")) daSup()))))
    x = memColumn(cv x list(
      list(daLib "write_driver" "XDA_WD<15:0>" append(list(list("WE" "DA_WE") list("DIN" "m_wdata<15:0>")
                                                           list("BL" "DA_BL<15:0>") list("BLB" "DA_BLB<15:0>")) daSup()))))
    dc = daDagmConns()
    if(dc then
      printf("DA: schematic uses %s/dagm_macro\n" daAna)
      x = memColumn(cv x list(list(daAna "dagm_macro" "XDAGM" dc)))
     else
      printf("DA: no %s/dagm_macro symbol with pins wl weight bl blb ccu_in grp_sel VDD VSS: using damem_array16x16 + group_mux\n" daAna)
      x = memColumn(cv x list(
        list(daIrene "damem_array16x16" "XDA_ARR" list(list("wl<15:0>" "DA_WLB<15:0>") list("bl<15:0>" "DA_BL<15:0>")
                                                       list("blb<15:0>" "DA_BLB<15:0>") list("weight<15:0>" "DA_W<15:0>")
                                                       list("dout<255:0>" "DA_DOUT<255:0>") list("vdd" "VDD") list("vss" "VSS")))
        list(daAna "group_mux" "XGMUX" list(list("grp_sel" "grp_sel") list("dout<0:255>" "DA_DOUT<0:255>")
                                            list("ccu_in<0:127>" "ccu_in<0:127>") list("VDD" "VDD") list("VSS" "VSS"))))))
    memFinish(cv)
    memSymbol(daLib daCell daPorts)
    t))
'''


def main():
    cells = dg.parse_probe(dg.PROBE)
    g = build(cells)
    errs = mp.report("damem_macro", g)
    print(f"landings {len(g.landings)}; maps used: "
          + (", ".join(m.name for m in (MAP, lf.MAP) if m.exists()) or "none (default pads)"))
    n_near = 0
    if NEAR.exists():
        out, nk = near_check(g)
        n_near = len(out)
        print(f"daNear: {nk} generated shapes next to dagm_macro metal; {n_near} problem(s)")
        for line in out[:40]:
            print("  " + line)
    else:
        print("daNear: no damem_macro_near.txt yet (run daNear() in Virtuoso)")
    write_skill(g, OUT_IL)
    print(f"wrote {OUT_IL.relative_to(ROOT)}")
    if "--fig" in sys.argv:
        FIG.mkdir(parents=True, exist_ok=True)
        mp.draw(g, FIG / "dagm_macro_plan.png",
                title="damem_macro: AL dagm_macro (unchanged) + B08 periphery (generated; Calibre DRC 0, LVS CORRECT on 12/09)")
        mp.draw(g, FIG / "dagm_macro_plan_zoom.png", window=(-12, 270, 30, 300),
                title="Zoom: top left, bitline spines, channel and the first write drivers")
        print(f"wrote figures in {FIG.relative_to(ROOT)}")
    return 1 if errs or n_near else 0


if __name__ == "__main__":
    sys.exit(main())
