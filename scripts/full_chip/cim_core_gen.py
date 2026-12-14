#!/usr/bin/env python3
"""cim_core_gen.py - cim_core: digital_top + the three memory macros, placed as hard macros and
routed by Innovus (decided 12/10: no separate mem_arrays layout; reports/full_chip/README.md 3).

    py -3 scripts/full_chip/cim_core_gen.py            # from the repo root

Writes scripts/full_chip/cim_core/:
  weight_sram_macro.lef, damem_macro.lef, domem_macro.lef
        abstract of each memory macro for Innovus: size, pins (from the generators: the same data as
        the .il that passed DRC / LVS), OBS on M1-M8 over the whole macro except a slot from each
        pin to the macro edge. Nothing can be routed over a macro (PUF symmetry of the Weight SRAM).
  cim_core_apr.v        netlist for Innovus, signals only (the 7 chip pins of digital_top are wires:
                        cim_core_post.il labels them after the import)
  cim_core_apr_bits.v   the same with bit-level connections to the memory macros (if init_design does
                        not match a bus port of a LEF-only macro)
  cim_core.v            netlist for the Virtuoso schematic import: ports CLK .. DONE_IRQ, VDD_CIM,
                        VDD_DIG, VSS
  cim_core_data.tcl     sizes, orientations, gaps and supply pins for cim_core_apr.tcl
  cim_core_post.il      SKILL for after the import: ccCheck() (placement), ccPower() (supply wires
                        from the memory macros to the core edge, labels VDD_CIM / VDD_DIG / VSS and
                        the chip pins)
  cim_core_plan.json    plan for chip_gen.py (draft size and the CIM | DIG split)
  cim_core_import.liblist  reference libraries for the XStream In of out/cim_core.gds
and reports/full_chip/fig/cim_core_plan.png. digital_top's size is ASSUMED (run 5: 191 x 367 um)
unless reports/full_chip/local/digital_top.lef (from digital_top_lef.tcl on UG) exists. Innovus
computes the real placement from the LEF sizes itself, with the same rules (cim_core_apr.tcl).
"""
import contextlib
import io
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts/mem_arrays"))
import domem_macro_gen as dg  # noqa: E402
import damem_macro_gen as dag  # noqa: E402
import weight_sram_macro_gen as wsg  # noqa: E402

HERE = ROOT / "scripts/full_chip"
OUT = HERE / "cim_core"
FIG = ROOT / "reports/full_chip/fig"
DT_LEF = ROOT / "reports/full_chip/local/digital_top.lef"
DT_RTL = ROOT / "rtl/digital_top.v"

IMPORT_LIB = "final_project_lib"  # XStream In target of out/cim_core.gds (12/13: everything in one library)
DIG_LIB = "final_project_lib"    # library with digital_top (layout, schematic, symbol; imported 12/13)
MACRO_LIB = "final_project_lib"
PLACE_FILE = "~/CRN65GP/full_chip/cim_core_apr/out/cim_core_place.txt"

# ---- floorplan rules (um); cim_core_apr.tcl applies the same rules to the real LEF sizes
#   left column : weight_sram_macro (R0, top at the core's top edge: its VDD / VSS pins are there)
#                 over domem_macro (R180: inputs face right, its VDD / VSS / outputs face down)
#   then        : damem_macro (R0), GAP_DA_TOP below the core's top edge (room for its m_wdata pins)
#   right       : digital_top (R0), at the core's top right corner: its 7 chip pins (right edge) and
#                 its top supply ring are on the core edge, where chip_gen.py looks for them
GAP_COL = 30.0       # left column to damem_macro: WS / DOMEM wires going up or down
GAP_DIG = 30.0       # damem_macro to digital_top: the ~315 memory-side pins of digital_top
GAP_DA_TOP = 30.0    # above damem_macro: its m_wdata (M7) and the WS wires to digital_top
GAP_DM_BOT = 12.0    # below domem_macro: its dm_sensed / m_wdata pins (bottom after R180)
MIN_MID = 20.0       # at least between domem_macro and weight_sram_macro
MIN_DA_BOT = 20.0    # at least below damem_macro: the DOMEM wires to digital_top
ORIENT = {"U_WS": "R0", "U_DM": "R180", "U_DA": "R0", "U_DIG": "R0"}
CELL = {"U_WS": "weight_sram_macro", "U_DM": "domem_macro", "U_DA": "damem_macro", "U_DIG": "digital_top"}
DT_ASSUMED = (191.0, 367.0)      # digital_top run 5 (reports/digital_top/README.md)
SLOT = 0.20          # OBS kept this far from a pin's sides, from the pin to the macro edge
PG_MARGIN = 0.5      # route blockage on each side of a supply wire to the core edge (DOMEM: dm_sensed<15> is 0.875 from VDD)
SPACE = 0.10         # generic metal space for the slot check (domem_macro_gen.SPACE)
GRID = 0.005
LAYERS = ["M1", "M2", "M3", "M4", "M5", "M6", "M7", "M8"]
SUPPLY = {"VDD": "VDD_CIM", "VSS": "VSS"}
CHIP_PINS = [("CLK", "input"), ("RST_N", "input"), ("TEST_SCAN", "input"), ("CS_N", "input"),
             ("MOSI", "input"), ("MISO", "output"), ("DONE_IRQ", "output")]
DIG_SUPPLY = [("DVDD", "VDD_DIG"), ("DVSS", "VSS")]


def q(v):
    return round(round(v / GRID) * GRID, 4)


def f3(v):
    return f"{v:.3f}".rstrip("0").rstrip(".") if "." in f"{v:.3f}" else f"{v:.3f}"


# ---------------------------------------------------------------- the three memory macros
def build_macros():
    out = {}
    with contextlib.redirect_stdout(io.StringIO()):
        for name, mod in (("weight_sram_macro", wsg), ("damem_macro", dag), ("domem_macro", dg)):
            out[name] = mod.build(dg.parse_probe(dg.PROBE))   # fresh probe data: build() may adjust it
    return out


def extent(g):
    """Bounding box of everything the macro's layout holds: shapes, pins and instance boxes."""
    bs = [s[1] for s in g.shapes] + [p[2] for p in g.pins] + [i.bbox() for i in g.insts]
    return (q(min(b[0] for b in bs)), q(min(b[1] for b in bs)), q(max(b[2] for b in bs)), q(max(b[3] for b in bs)))


def lef_name(n):
    return re.sub(r"<(\d+)>", r"[\1]", n)


def side_of(p, box):
    d = {"L": p[0] - box[0], "R": box[2] - p[2], "B": p[1] - box[1], "T": box[3] - p[3]}
    s = min(d, key=d.get)
    return s, d[s]


def slot(p, box, s, m=SLOT):
    """The pin and the way out to the macro edge on side s, widened by m on its sides."""
    if s == "R":
        return (p[0], p[1] - m, box[2], p[3] + m)
    if s == "L":
        return (box[0], p[1] - m, p[2], p[3] + m)
    if s == "T":
        return (p[0] - m, p[1], p[2] + m, box[3])
    return (p[0] - m, box[1], p[2] + m, p[3])


def overlap(a, b, m=0.0):
    return a[0] < b[2] + m and b[0] < a[2] + m and a[1] < b[3] + m and b[1] < a[3] + m


def subtract(box, cuts):
    """box minus the union of the cuts, as rectangles (vertical slabs, merged where equal)."""
    eps = 1e-6
    cuts = [(max(c[0], box[0]), max(c[1], box[1]), min(c[2], box[2]), min(c[3], box[3])) for c in cuts]
    cuts = [c for c in cuts if c[2] > c[0] + eps and c[3] > c[1] + eps]
    xs = sorted({box[0], box[2]} | {c[0] for c in cuts} | {c[2] for c in cuts})
    slabs = []
    for xa, xb in zip(xs, xs[1:]):
        if xb - xa < eps:
            continue
        xm = (xa + xb) / 2
        free, y = [], box[1]
        for a, b in sorted((c[1], c[3]) for c in cuts if c[0] < xm < c[2]):
            if a > y + eps:
                free.append((y, a))
            y = max(y, b)
        if box[3] > y + eps:
            free.append((y, box[3]))
        fr = tuple((round(a, 4), round(b, 4)) for a, b in free)
        if slabs and slabs[-1][2] == fr and abs(slabs[-1][1] - xa) < eps:
            slabs[-1] = (slabs[-1][0], xb, fr)
        else:
            slabs.append((xa, xb, fr))
    return [(xa, a, xb, b) for xa, xb, fr in slabs for a, b in fr]


def covered(r, bs):
    """r fully covered by the union of the boxes bs (wsg._covered)."""
    return wsg._covered(r, bs)


def macro_info(name, g):
    """Pins as the LEF gives them, the OBS cut-outs, and the pin-access check.

    A pin whose own wire runs on to the macro edge is extended to the edge in the LEF (the metal is
    there and the router should see it). The OBS is cut away from each pin out to the macro edge,
    SLOT wider on both sides. The router keeps the space to the OBS, so it can reach metal outside
    a cut-out only across the cut-out's open end; inside a cut-out it sees only the LEF pins, so
    every other metal inside one must be inside a LEF pin of its own net."""
    box = extent(g)
    by_net = defaultdict(list)                     # (net, layer) -> metal boxes (wires and pins)
    for lay, b, n, _ in g.shapes:
        by_net[(n, lay)].append(b)
    for n, lay, b, _ in g.pins:
        by_net[(n, lay)].append(b)
    pins = defaultdict(list)                       # net -> [(layer, LEF box, dir)]
    problems = []
    for n, lay, b, d in g.pins:
        s, dist = side_of(b, box)
        way = slot(b, box, s, 0.0)
        if dist > 1e-6 and covered(way, by_net[(n, lay)]):
            b = tuple(q(v) for v in way)
        elif dist > 0.5:
            problems.append(f"{name} pin {n} ({lay}) is {dist:.3f} um inside side {s}")
        pins[n].append((lay, b, d))
    lefpins = defaultdict(list)                    # (net, layer) -> LEF pin boxes
    for n, rs in pins.items():
        for lay, b, _ in rs:
            lefpins[(n, lay)].append(b)
    cuts = defaultdict(list)
    for n, rs in pins.items():
        for lay, b, _ in rs:
            s, _ = side_of(b, box)
            sl = slot(b, box, s)
            cuts[lay].append(sl)
            ex = (sl[0] + 1e-6, sl[1] + 1e-6, sl[2] - 1e-6, sl[3] - 1e-6)
            for (n2, lay2), bs in by_net.items():
                if lay2 != lay or n2 == n:
                    continue
                for b2 in bs:
                    if not overlap(b2, ex):
                        continue
                    part = (max(b2[0], ex[0]), max(b2[1], ex[1]), min(b2[2], ex[2]), min(b2[3], ex[3]))
                    if part[2] - part[0] > 1e-6 and part[3] - part[1] > 1e-6 and not covered(part, lefpins[(n2, lay)]):
                        problems.append(f"{name} pin {n} ({lay}, side {s}): {n2} {b2} hidden in its cut-out")
    return dict(box=box, pins=pins, cuts=cuts, problems=problems,
                size=(q(box[2] - box[0]), q(box[3] - box[1])))


def write_lef(name, info, path):
    x0, y0, x1, y1 = info["box"]
    w, h = info["size"]
    L = ["VERSION 5.8 ;", 'BUSBITCHARS "[]" ;', 'DIVIDERCHAR "/" ;', "",
         f"# {name}: GENERATED by scripts/full_chip/cim_core_gen.py from the macro generator",
         "# (scripts/mem_arrays/). Coordinates are the cell's own, as in the Virtuoso layout;",
         "# ORIGIN / FOREIGN put its lower-left corner at the placement point.",
         f"MACRO {name}", "  CLASS BLOCK ;", f"  ORIGIN {f3(-x0)} {f3(-y0)} ;",
         f"  FOREIGN {name} {f3(x0)} {f3(y0)} ;", f"  SIZE {f3(w)} BY {f3(h)} ;", "  SYMMETRY X Y ;"]
    dirs = {"input": "INPUT", "output": "OUTPUT", "inputOutput": "INOUT"}
    for n in sorted(info["pins"], key=lambda k: (re.sub(r"<\d+>", "", k), int(re.search(r"<(\d+)>", k).group(1)) if "<" in k else -1)):
        rs = info["pins"][n]
        use = "POWER" if n == "VDD" else "GROUND" if n == "VSS" else "SIGNAL"
        L += [f"  PIN {lef_name(n)}", f"    DIRECTION {dirs.get(rs[0][2], 'INOUT')} ;", f"    USE {use} ;", "    PORT"]
        for lay, b, _ in rs:
            L += [f"      LAYER {lay} ;", f"        RECT {f3(b[0])} {f3(b[1])} {f3(b[2])} {f3(b[3])} ;"]
        L += ["    END", f"  END {lef_name(n)}"]
    L.append("  OBS")
    for lay in LAYERS:
        L.append(f"    LAYER {lay} ;")
        for r in subtract(info["box"], info["cuts"].get(lay, [])):
            L.append(f"      RECT {f3(r[0])} {f3(r[1])} {f3(r[2])} {f3(r[3])} ;")
    L += ["  END", f"END {name}", "", "END LIBRARY"]
    path.write_text("\n".join(L) + "\n", encoding="utf-8", newline="\n")


# ---------------------------------------------------------------- digital_top
def dt_ports():
    """[(name, dir, width or None)] of digital_top, in RTL order."""
    out = []
    txt = DT_RTL.read_text(encoding="utf-8")
    head = txt[txt.index("module digital_top"):txt.index(");", txt.index("module digital_top"))]
    for m in re.finditer(r"^\s*(input|output|inout)\s+wire\s*(?:\[(\d+):(\d+)\])?\s*(\w+)", head, re.M):
        d, msb, lsb, n = m.groups()
        out.append((n, d, None if msb is None else (int(msb), int(lsb))))
    return out


def dt_size():
    """(w, h, assumed?) from reports/full_chip/local/digital_top.lef if it is there."""
    if DT_LEF.exists():
        t = DT_LEF.read_text(encoding="utf-8", errors="replace")
        m = re.search(r"MACRO\s+digital_top\b.*?SIZE\s+([\d.]+)\s+BY\s+([\d.]+)", t, re.S)
        if m:
            return float(m.group(1)), float(m.group(2)), False
    return DT_ASSUMED[0], DT_ASSUMED[1], True


# ---------------------------------------------------------------- floorplan (same rules as cim_core_apr.tcl)
def plan(sz, wdt, hdt):
    (wws, hws), (wdm, hdm), (wda, hda) = sz["weight_sram_macro"], sz["domem_macro"], sz["damem_macro"]
    H = max(hdt, hws + hdm + GAP_DM_BOT + MIN_MID, hda + GAP_DA_TOP + MIN_DA_BOT)
    c1 = max(wws, wdm)
    pos = {"U_WS": (q(c1 - wws), q(H - hws), wws, hws),
           "U_DM": (q(c1 - wdm), q(GAP_DM_BOT), wdm, hdm),
           "U_DA": (q(c1 + GAP_COL), q(H - GAP_DA_TOP - hda), wda, hda)}
    xdt = q(c1 + GAP_COL + wda + GAP_DIG)
    pos["U_DIG"] = (xdt, q(H - hdt), wdt, hdt)
    return dict(W=q(xdt + wdt), H=q(H), pos=pos, split=q(c1 + GAP_COL + wda + GAP_DIG / 2))


def place_box(lefbox, inst, pos):
    """A rectangle given in the macro's 0-based LEF frame -> core coordinates."""
    x, y, w, h = pos[inst]
    a0, b0, a1, b1 = lefbox
    o = ORIENT[inst]
    if o == "R0":
        return (x + a0, y + b0, x + a1, y + b1)
    if o == "MY":
        return (x + w - a1, y + b0, x + w - a0, y + b1)
    if o == "MX":
        return (x + a0, y + h - b1, x + a1, y + h - b0)
    if o == "R180":
        return (x + w - a1, y + h - b1, x + w - a0, y + h - b0)
    raise ValueError(o)


def corridors(infos, P):
    """Supply wire from each memory macro's VDD / VSS pin to the core edge: (inst, net, layer, pin,
    wire) in core coordinates; wire is None when the pin is already on the edge."""
    out = []
    inst_of = {v: k for k, v in CELL.items()}
    for name, info in infos.items():
        inst = inst_of[name]
        x0, y0 = info["box"][:2]
        for n in ("VDD", "VSS"):
            for lay, b, _ in info["pins"].get(n, []):
                r = place_box((b[0] - x0, b[1] - y0, b[2] - x0, b[3] - y0), inst, P["pos"])
                px, py, w, h = P["pos"][inst]
                s, _ = side_of(r, (px, py, px + w, py + h))
                edge = {"T": P["H"] - r[3], "B": r[1], "L": r[0], "R": P["W"] - r[2]}[s]
                wire = None
                if edge > 1e-6:
                    wire = {"T": (r[0], r[1], r[2], P["H"]), "B": (r[0], 0.0, r[2], r[3]),
                            "L": (0.0, r[1], r[2], r[3]), "R": (r[0], r[1], P["W"], r[3])}[s]
                out.append((inst, SUPPLY[n], lay, r, wire, s))
    return out


def plan_checks(infos, P):
    """Every signal pin must face free space inside the core, and no supply corridor may cut a
    signal pin's slot on the same layer."""
    errs = []
    inst_of = {v: k for k, v in CELL.items()}
    cors = corridors(infos, P)
    for name, info in infos.items():
        inst = inst_of[name]
        x0, y0 = info["box"][:2]
        px, py, w, h = P["pos"][inst]
        for n, rs in info["pins"].items():
            for lay, b, _ in rs:
                r = place_box((b[0] - x0, b[1] - y0, b[2] - x0, b[3] - y0), inst, P["pos"])
                s, _ = side_of(r, (px, py, px + w, py + h))
                if n in SUPPLY:
                    continue
                room = {"T": P["H"] - (py + h), "B": py, "L": px, "R": P["W"] - (px + w)}[s]
                if room < 2.0:
                    errs.append(f"{inst} pin {n} faces side {s} with only {room:.1f} um to the core edge")
                for ci, cn, cl, cr, cw, cs in cors:
                    if cw and cl == lay and overlap(cw, r, PG_MARGIN + SLOT):
                        errs.append(f"{inst} pin {n} ({lay}) is within {PG_MARGIN + SLOT} um of the {cn} wire of {ci}")
    return errs


# ---------------------------------------------------------------- netlists
def bus_groups(info):
    """{base: (dir, width or None)} from the macro pins (supplies left out)."""
    g = {}
    for n, rs in info["pins"].items():
        if n in SUPPLY:
            continue
        m = re.match(r"(\w+)<(\d+)>$", n)
        base, idx = (m.group(1), int(m.group(2))) if m else (n, None)
        d = rs[0][2]
        if base in g:
            g[base][1].append(idx)
        else:
            g[base] = (d, [idx])
    return {b: (d, None if idx == [None] else (max(idx), min(idx))) for b, (d, idx) in g.items()}


def write_netlists(infos):
    ports = dt_ports()
    dtp = {n: (d, w) for n, d, w in ports}
    chip = {n for n, _ in CHIP_PINS}
    errs = []
    used = set()
    inst_of = {v: k for k, v in CELL.items()}
    groups = {name: bus_groups(info) for name, info in infos.items()}
    for name, gr in groups.items():
        for base, (d, w) in gr.items():
            if base not in dtp:
                errs.append(f"{name} pin {base}: no digital_top port of that name")
                continue
            dd, dw = dtp[base]
            if dw != w:
                errs.append(f"{name} pin {base}{w}: digital_top has {dw}")
            if (d == "output") == (dd == "output"):
                errs.append(f"{name} pin {base} ({d}) and digital_top {base} ({dd}) drive the same way or both listen")
            used.add(base)
    unused = [n for n, d, w in ports if n not in chip and n not in used]

    def decl(n, w):
        return f"[{w[0]}:{w[1]}] " if w else ""

    def body(with_supply, bits):
        L = []
        hdr = [n for n, _ in CHIP_PINS] + (["VDD_CIM", "VDD_DIG", "VSS"] if with_supply else [])
        L.append(f"module cim_core ({', '.join(hdr)});" if with_supply else "module cim_core;")
        if with_supply:
            for n, d in CHIP_PINS:
                L.append(f"  {d} {n};")
            L.append("  inout VDD_CIM, VDD_DIG, VSS;")
        else:
            L.append("  // digital_top's chip pins: wires here; cim_core_post.il labels them on its pins")
            L.append("  wire " + ", ".join(n for n, _ in CHIP_PINS) + ";")
        for n, d, w in ports:
            if n in used:
                L.append(f"  wire {decl(n, w)}{n};")
        conns = []
        for n, d, w in ports:
            conns.append(f".{n}({n if (n in chip or n in used) else ''})")
        if with_supply:
            conns += [".DVDD(VDD_DIG)", ".DVSS(VSS)"]
        L.append("  digital_top U_DIG (")
        L.append(",\n".join("    " + c for c in conns))
        L.append("  );")
        for name in ("weight_sram_macro", "damem_macro", "domem_macro"):
            cs = []
            for base, (d, w) in sorted(groups[name].items()):
                if bits and w:
                    cs += [f".\\{base}[{k}] ({base}[{k}])" for k in range(w[1], w[0] + 1)]
                else:
                    cs.append(f".{base}({base})")
            if with_supply:
                cs += [".VDD(VDD_CIM)", ".VSS(VSS)"]
            L.append(f"  {name} {inst_of[name]} (")
            L.append(",\n".join("    " + c for c in cs))
            L.append("  );")
        L.append("endmodule")
        return L

    head = ["// GENERATED by scripts/full_chip/cim_core_gen.py. cim_core = digital_top + the three memory",
            "// macros. Unconnected on purpose: " + (", ".join(unused) or "nothing") + "."]
    (OUT / "cim_core_apr.v").write_text("\n".join(head + ["// For Innovus (cim_core_apr.tcl): signals only."] + body(False, False)) + "\n", encoding="utf-8", newline="\n")
    (OUT / "cim_core_apr_bits.v").write_text("\n".join(head + ["// For Innovus, bit-level connections to the memory macros (use if init_design rejects the bus ports)."] + body(False, True)) + "\n", encoding="utf-8", newline="\n")
    (OUT / "cim_core.v").write_text("\n".join(head + ["// For the Virtuoso schematic import (File > Import > Verilog), with supplies."] + body(True, False)) + "\n", encoding="utf-8", newline="\n")
    return errs, unused


# ---------------------------------------------------------------- Innovus data, SKILL, plan json, figure
def write_tcl(infos):
    L = ["# cim_core_data.tcl - GENERATED by scripts/full_chip/cim_core_gen.py; cim_core_apr.tcl sources it.",
         "# Memory macros: instance, cell, orientation, LEF size (um).",
         "set ccData(macros) {"]
    inst_of = {v: k for k, v in CELL.items()}
    for name in ("weight_sram_macro", "domem_macro", "damem_macro"):
        w, h = infos[name]["size"]
        L.append(f"  {{{inst_of[name]} {name} {ORIENT[inst_of[name]]} {f3(w)} {f3(h)}}}")
    L += ["}", "# digital_top: instance, orientation (size from its LEF)",
          f"set ccData(dig) {{U_DIG {ORIENT['U_DIG']}}}",
          "# floorplan rules (um), as in cim_core_gen.py",
          f"array set ccGap {{col {GAP_COL} dig {GAP_DIG} da_top {GAP_DA_TOP} dm_bot {GAP_DM_BOT} mid {MIN_MID} da_bot {MIN_DA_BOT} pg {PG_MARGIN}}}",
          "# supply pins of the memory macros in their 0-based LEF frame: instance, net, layer, x0 y0 x1 y1",
          "set ccData(pg) {"]
    for name in ("weight_sram_macro", "domem_macro", "damem_macro"):
        x0, y0 = infos[name]["box"][:2]
        for n in ("VDD", "VSS"):
            for lay, b, _ in infos[name]["pins"].get(n, []):
                L.append(f"  {{{inst_of[name]} {SUPPLY[n]} {lay} {f3(b[0] - x0)} {f3(b[1] - y0)} {f3(b[2] - x0)} {f3(b[3] - y0)}}}")
    L += ["}", "set ccData(chip_pins) {" + " ".join(n for n, _ in CHIP_PINS) + "}"]
    (OUT / "cim_core_data.tcl").write_text("\n".join(L) + "\n", encoding="utf-8", newline="\n")


def write_skill(infos):
    L = [";; cim_core_post.il - GENERATED by scripts/full_chip/cim_core_gen.py. Do not edit; change the",
         ";; generator and run it again.",
         ";;",
         f";; After the Innovus run (cim_core_apr.tcl) and the import of out/cim_core.gds into {IMPORT_LIB}:",
         ";;   load(\"~/CRN65GP/full_chip/cim_core_apr/cim_core/cim_core_post.il\")",
         ";;   ccCheck()   ; read-only: is every block where Innovus put it?  -> CIW",
         ";;   ccPower()   ; supply wires from the memory macros' VDD / VSS to the core edge, labels and",
         ";;               ; pins VDD_CIM / VDD_DIG / VSS and the 7 chip pins; saves the layout",
         ";;   ccCopyCell(src cell dst)  ; copy an imported layout with its via cells to another library",
         ";;               ; and point the vias at the copies (A3b: \"DIG_IMPORT\" \"digital_top\" \"final_project_lib\")",
         f"ccLib = \"{IMPORT_LIB}\"",
         "ccCell = \"cim_core\"",
         f"ccPlace = \"{PLACE_FILE}\"     ; written by ccExport in Innovus",
         ";; LEF box of each memory macro in the cell's own coordinates",
         "ccMacros = list("]
    for name, info in infos.items():
        b = info["box"]
        L.append(f'  list("{name}" {f3(b[0])} {f3(b[1])} {f3(b[2])} {f3(b[3])})')
    L += ["  )", ";; supply pins of the memory macros (cell coordinates): cell, net, layer, x0 y0 x1 y1", "ccPG = list("]
    for name, info in infos.items():
        for n in ("VDD", "VSS"):
            for lay, b, _ in info["pins"].get(n, []):
                L.append(f'  list("{name}" "{SUPPLY[n]}" "{lay}" {f3(b[0])} {f3(b[1])} {f3(b[2])} {f3(b[3])})')
    L += ["  )",
          "ccDigNets = list(" + " ".join(f'list("{a}" "{b}")' for a, b in DIG_SUPPLY) + ")",
          "ccPorts = list(" + " ".join(f'list("{n}" "{d}")' for n, d in CHIP_PINS) + ")",
          SKILL_POST]
    (OUT / "cim_core_post.il").write_text("\n".join(L) + "\n", encoding="utf-8", newline="\n")


SKILL_POST = r''';; ---------------------------------------------------------------- helpers
;; out/cim_core_place.txt (ccExport in cim_core_apr.tcl):
;;   DIE x0 y0 x1 y1
;;   INST <instance> <cell> <orient> x0 y0 x1 y1      (the placed LEF box)
procedure(ccReadPlace()
  let((p line w out)
    p = infile(simplifyFilename(ccPlace))
    unless(p error("CC: cannot read %s (copy out/cim_core_place.txt of the Innovus run there)" ccPlace))
    while(gets(line p)
      w = parseString(line)
      cond(
        (car(w) == "DIE" out = cons(cons("DIE" mapcar('atof cdr(w))) out))
        (car(w) == "INST"
          out = cons(append(list("INST" nth(1 w) nth(2 w) nth(3 w)) mapcar('atof nthcdr(4 w))) out))))
    close(p)
    reverse(out)))

procedure(ccDie(pl) cdr(car(setof(e pl car(e) == "DIE"))))

procedure(ccInst(cv cell) car(setof(i cv~>instances i~>cellName == cell)))

procedure(ccBox(l) list(list(nth(0 l) nth(1 l)) list(nth(2 l) nth(3 l))))

procedure(ccDiff(a b)
  apply('max list(abs(difference(caar(a) caar(b))) abs(difference(cadar(a) cadar(b)))
                  abs(difference(caadr(a) caadr(b))) abs(difference(cadadr(a) cadadr(b))))))

;; Pin shape + terminal + label (as the macro builders do), on (layer "pin")
procedure(ccPin(cv name dir layer box)
  let((net fig)
    net = dbMakeNet(cv name)
    unless(net~>term dbCreateTerm(net name dir))
    fig = dbCreateRect(cv list(layer "pin") box)
    dbCreatePin(net fig)
    dbCreateLabel(cv list(layer "pin") centerBox(box) name "centerCenter" "R0" "roman" 0.1)))

;; Metal of the master under point pt: list(layer bBox) or nil. The label's own layer first, then
;; M1-M9; purpose drawing, then pin.
procedure(ccMetalAt(master pt lay)
  let((box hits out)
    box = list(list(difference(car(pt) 0.001) difference(cadr(pt) 0.001))
               list(plus(car(pt) 0.001) plus(cadr(pt) 0.001)))
    foreach(l cons(lay list("M1" "M2" "M3" "M4" "M5" "M6" "M7" "M8" "M9"))
      foreach(pu list("drawing" "pin")
        unless(out
          hits = car(errset(dbGetOverlaps(master box list(l pu) 0 0)))
          hits = setof(h hits and(!listp(h) h~>objType != "label" h~>bBox))
          when(hits out = list(l car(hits)~>bBox)))))
    out))

;; Of the labels `name` in labs (digital_top's labels), the one closest to the core edge:
;; list(point metalLayer metalBox distance) in cim_core coordinates, or nil
procedure(ccEdgeLabel(inst labs name die)
  let((best bd pt d m)
    foreach(s setof(s labs s~>theLabel == name)
      pt = dbTransformPoint(s~>xy inst~>transform)
      d = apply('min list(abs(difference(car(pt) nth(0 die))) abs(difference(car(pt) nth(2 die)))
                          abs(difference(cadr(pt) nth(1 die))) abs(difference(cadr(pt) nth(3 die)))))
      when(or(!bd lessp(d bd))
        m = ccMetalAt(inst~>master s~>xy s~>layerName)
        bd = d
        best = list(pt if(m car(m) s~>layerName) if(m dbTransformBBox(cadr(m) inst~>transform) nil) d)))
    best))

;; ---------------------------------------------------------------- ccCheck
;; Each block of out/cim_core_place.txt against the imported layout: a memory macro by its LEF box
;; through the instance transform (this checks ORIGIN / FOREIGN of the LEF), digital_top by its bBox.
;; ccCheck(t) also moves a memory macro that is off (same orientation only) and saves the layout:
;; the routing is right relative to the LEF box, so the cell must sit where the LEF box is.
procedure(ccCheck(@optional fix)
  let((pl cv i m got want d bad tol)
    pl = ccReadPlace()
    cv = dbOpenCellViewByType(ccLib ccCell "layout" "" if(fix "a" "r"))
    unless(cv error("CC: no layout %s/%s (import out/cim_core.gds first)" ccLib ccCell))
    bad = 0
    printf("CC: die %L\n" ccDie(pl))
    foreach(e setof(e pl car(e) == "INST")
      i = ccInst(cv nth(2 e))
      if(!i then
        printf("CC ERROR: no instance of %s in %s/%s\n" nth(2 e) ccLib ccCell)
        bad = plus(bad 1)
       else
        want = ccBox(nthcdr(4 e))
        m = assoc(nth(2 e) ccMacros)
        got = if(m dbTransformBBox(ccBox(cdr(m)) i~>transform) i~>bBox)
        d = ccDiff(got want)
        tol = if(m 0.006 1.0)
        printf("CC: %-6s %s/%s orient %s (Innovus %s)  Innovus %L  layout %L  diff %.3f%s\n" nth(1 e)
               i~>libName i~>cellName i~>orient nth(3 e) want got d if(greaterp(d tol) "  <-- CHECK" ""))
        when(i~>orient != nth(3 e)
          printf("CC ERROR: %s orientation %s in the layout, %s in Innovus\n" nth(1 e) i~>orient nth(3 e))
          bad = plus(bad 1))
        when(greaterp(d tol)
          if(and(fix m i~>orient == nth(3 e)) then
            i~>xy = list(plus(car(i~>xy) difference(caar(want) caar(got)))
                         plus(cadr(i~>xy) difference(cadar(want) cadar(got))))
            printf("CC: moved %s to %L\n" nth(1 e) i~>xy)
           else
            bad = plus(bad 1)))))
    when(fix dbSave(cv))
    dbClose(cv)
    printf("CC: %d problem(s)%s\n" bad if(fix " after the fixes (layout saved)" ""))
    bad))

;; ---------------------------------------------------------------- ccPower
;; Writes into the imported layout (once; it stops if VDD_CIM is already a terminal):
;; - from each VDD / VSS pin of a memory macro, a wire as wide as the pin on the pin's layer, straight
;;   to the core edge (Innovus kept that path free with a route blockage), and a pin + label
;;   VDD_CIM / VSS on its last 0.5 um at the edge;
;; - a pin + label VDD_DIG / VSS over the metal under digital_top's DVDD / DVSS label nearest the core
;;   edge, and one for each chip pin (CLK .. DONE_IRQ) over the metal under digital_top's label of
;;   that name (the same box: no new metal edge).
procedure(ccPower()
  let((pl die cv i r ib s ext pb dg labs e x0 y0 x1 y1 pt n)
    pl = ccReadPlace()
    die = ccDie(pl)
    x0 = nth(0 die) y0 = nth(1 die) x1 = nth(2 die) y1 = nth(3 die)
    cv = dbOpenCellViewByType(ccLib ccCell "layout" "" "a")
    unless(cv error("CC: cannot open %s/%s layout for editing" ccLib ccCell))
    when(setof(x cv~>terminals x~>name == "VDD_CIM")
      dbClose(cv)
      error("CC: %s/%s already has VDD_CIM: ccPower() ran before (import the GDS again to redo it)" ccLib ccCell))
    n = 0
    foreach(p ccPG
      i = ccInst(cv nth(0 p))
      unless(i error("CC: no instance of %s" nth(0 p)))
      r = dbTransformBBox(ccBox(nthcdr(3 p)) i~>transform)
      ib = dbTransformBBox(ccBox(cdr(assoc(nth(0 p) ccMacros))) i~>transform)
      ;; the macro edge the pin is on
      s = car(car(sort(list(list('L difference(caar(r) caar(ib))) list('R difference(caadr(ib) caadr(r)))
                            list('B difference(cadar(r) cadar(ib))) list('T difference(cadadr(ib) cadadr(r))))
                       lambda((a b) lessp(cadr(a) cadr(b))))))
      ext = case(s
        (T list(car(r) list(caadr(r) y1)))
        (B list(list(caar(r) y0) cadr(r)))
        (L list(list(x0 cadar(r)) cadr(r)))
        (R list(car(r) list(x1 cadadr(r)))))
      dbCreateRect(cv list(nth(2 p) "drawing") ext)
      pb = case(s
        (T list(list(caar(ext) max(cadar(ext) difference(y1 0.5))) cadr(ext)))
        (B list(car(ext) list(caadr(ext) min(cadadr(ext) plus(y0 0.5)))))
        (L list(car(ext) list(min(caadr(ext) plus(x0 0.5)) cadadr(ext))))
        (R list(list(max(caar(ext) difference(x1 0.5)) cadar(ext)) cadr(ext))))
      ccPin(cv nth(1 p) "inputOutput" nth(2 p) pb)
      printf("CC: %-7s %s of %s: wire %L, pin at the %L edge\n" nth(1 p) nth(2 p) nth(0 p) ext s)
      n = plus(n 1))
    dg = ccInst(cv "digital_top")
    unless(dg error("CC: no digital_top instance"))
    labs = setof(s dg~>master~>shapes s~>objType == "label")
    foreach(pr append(mapcar(lambda((x) list(car(x) cadr(x) "inputOutput")) ccDigNets)
                      mapcar(lambda((x) list(car(x) car(x) cadr(x))) ccPorts))
      e = ccEdgeLabel(dg labs car(pr) die)
      cond(
        (!e printf("CC ERROR: digital_top has no label %s\n" car(pr)))
        (!nth(2 e) printf("CC ERROR: no metal under digital_top's label %s at %L\n" car(pr) car(e)))
        (t
          pb = nth(2 e)
          when(greaterp(nth(3 e) 2.5)
            printf("CC WARNING: digital_top's label %s nearest the core edge is %.2f um inside (chip_gen wants <= 2.5)\n"
                   car(pr) nth(3 e)))
          ccPin(cv cadr(pr) caddr(pr) nth(1 e) pb)
          printf("CC: %-9s on digital_top's %s: %s %L\n" cadr(pr) car(pr) nth(1 e) pb)
          n = plus(n 1))))
    dbSave(cv)
    dbClose(cv)
    printf("CC: %d pins / wires added, %s/%s/layout saved\n" n ccLib ccCell)
    n))

;; ---------------------------------------------------------------- ccCopyCell
;; Libraries the instances of cv come from
procedure(ccRefLibs(cv)
  let((libs)
    foreach(h cv~>instHeaders unless(member(h~>libName libs) libs = cons(h~>libName libs)))
    libs))

;; Copies cell/layout from the import library src into dst, with every cell of src that it places
;; (the via cells XStream In makes, e.g. cim_core_VIA3), and points those instances at the copies,
;; so dst/cell no longer needs src. Writes nothing if dst already has one of these cells. Cells of
;; other libraries (the macros, tcbn65gplus) stay where they are. Then set ccLib to dst if you run
;; ccCheck / ccPower again.
procedure(ccCopyCell(src cell dst)
  let((cv subs clash ncv)
    unless(ddGetObj(dst) error("CC: no library %s" dst))
    cv = dbOpenCellViewByType(src cell "layout" "" "r")
    unless(cv error("CC: no layout %s/%s" src cell))
    subs = mapcar(lambda((h) h~>cellName) setof(h cv~>instHeaders h~>libName == src))
    clash = setof(c cons(cell subs) ddGetObj(dst c))
    when(clash error("CC: %s already has %L: nothing copied" dst clash))
    foreach(c subs
      unless(dbCopyCellView(dbOpenCellViewByType(src c "layout" "" "r") dst c "layout")
        error("CC: copying %s/%s failed" src c)))
    unless(dbCopyCellView(cv dst cell "layout") error("CC: copying %s/%s failed" src cell))
    ncv = dbOpenCellViewByType(dst cell "layout" "" "a")
    foreach(h setof(h ncv~>instHeaders h~>libName == src)
      printf("CC: %s (%d instances) -> %s/%s: %L\n" h~>cellName length(h~>instances) dst h~>cellName
             dbSetInstHeaderMasterName(h dst h~>cellName h~>viewName)))
    dbSave(ncv)
    printf("CC: %s/%s copied to %s with %d cell(s) of %s; it now uses %L\n" src cell dst length(subs) src
           ccRefLibs(ncv))
    dbClose(ncv)
    t))
'''


def draw(infos, P, assumed, path):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.patches import Rectangle
    fig, ax = plt.subplots(figsize=(9, 7.2))
    ax.add_patch(Rectangle((0, 0), P["W"], P["H"], fill=False, lw=1.2, ec="#333"))
    col = {"U_WS": "#cfe3f7", "U_DM": "#d9f0d3", "U_DA": "#fbe3c8", "U_DIG": "#e6e0f3"}
    lab = {"U_WS": "weight_sram_macro (R0)", "U_DM": "domem_macro (R180)", "U_DA": "damem_macro (R0)",
           "U_DIG": "digital_top (R0)" + ("\nsize ASSUMED (run 5)" if assumed else "")}
    for k, (x, y, w, h) in P["pos"].items():
        ax.add_patch(Rectangle((x, y), w, h, fc=col[k], ec="#555", lw=0.8))
        ax.text(x + w / 2, y + h / 2, f"{lab[k]}\n{w:.1f} x {h:.1f}", ha="center", va="center", fontsize=8)
    inst_of = {v: k for k, v in CELL.items()}
    for name, info in infos.items():
        inst = inst_of[name]
        x0, y0 = info["box"][:2]
        for n, rs in info["pins"].items():
            for lay, b, _ in rs:
                r = place_box((b[0] - x0, b[1] - y0, b[2] - x0, b[3] - y0), inst, P["pos"])
                c = "#d62728" if n in SUPPLY else "#1f77b4"
                ax.add_patch(Rectangle((r[0], r[1]), max(r[2] - r[0], 0.8), max(r[3] - r[1], 0.8), fc=c, ec=c, lw=0.3))
    for ci, cn, cl, cr, cw, cs in corridors(infos, P):
        if cw:
            ax.add_patch(Rectangle((cw[0] - PG_MARGIN, cw[1]), cw[2] - cw[0] + 2 * PG_MARGIN, cw[3] - cw[1],
                                   fc="none", ec="#d62728", lw=0.6, ls="--"))
    ax.axvline(P["split"], color="#d62728", lw=0.6, ls=":")
    ax.text(P["split"] + 2, P["H"] - 6, "CIM | DIG", fontsize=7, color="#d62728")
    ax.set_xlim(-10, P["W"] + 10)
    ax.set_ylim(-10, P["H"] + 10)
    ax.set_aspect("equal")
    ax.set_xlabel("x (um)")
    ax.set_ylabel("y (um)")
    ax.set_title(f"cim_core plan (PROPOSAL): {P['W']:.0f} x {P['H']:.0f} um. Blue: signal pins, red: "
                 "VDD / VSS (dashed: kept free\nfor the supply wire). Innovus routes the signals; "
                 "nothing is routed over a block.", fontsize=8)
    fig.tight_layout()
    fig.savefig(path, dpi=150)
    plt.close(fig)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    gs = build_macros()
    infos = {name: macro_info(name, g) for name, g in gs.items()}
    problems = [p for i in infos.values() for p in i["problems"]]
    for name, info in infos.items():
        write_lef(name, info, OUT / f"{name}.lef")
        print(f"{name}: LEF {info['size'][0]:.3f} x {info['size'][1]:.3f} um, box {info['box']}, "
              f"{len(info['pins'])} pins -> {(OUT / (name + '.lef')).relative_to(ROOT)}")
    wdt, hdt, assumed = dt_size()
    P = plan({n: i["size"] for n, i in infos.items()}, wdt, hdt)
    print(f"digital_top {wdt:.3f} x {hdt:.3f} um ({'ASSUMED, run 5' if assumed else DT_LEF.relative_to(ROOT)})")
    print(f"cim_core {P['W']:.3f} x {P['H']:.3f} um; CIM | DIG split at x = {P['split']:.1f}")
    for k, (x, y, w, h) in P["pos"].items():
        print(f"  {k:6s} {CELL[k]:18s} {ORIENT[k]:4s} at ({x:.3f}, {y:.3f})  {w:.3f} x {h:.3f}")
    for ci, cn, cl, cr, cw, cs in corridors(infos, P):
        print(f"  {cn:7s} of {ci}: {cl} pin on side {cs}" + (f", wire to the edge {tuple(round(v, 3) for v in cw)}" if cw else ", on the core edge"))
    nerr, unused = write_netlists(infos)
    problems += nerr + plan_checks(infos, P)
    print(f"netlists: cim_core_apr.v, cim_core_apr_bits.v, cim_core.v; digital_top outputs left open: {', '.join(unused) or 'none'}")
    write_tcl(infos)
    write_skill(infos)
    # XStream In -> More Options -> Ref Lib File Name: where the 4 referenced cells already are
    (OUT / "cim_core_import.liblist").write_text("\n".join(dict.fromkeys([MACRO_LIB, DIG_LIB, "tcbn65gplus"])) + "\n",
                                                 encoding="utf-8", newline="\n")
    (OUT / "cim_core_plan.json").write_text(json.dumps(
        dict(W=P["W"], H=P["H"], split=P["split"], dt_assumed=assumed,
             parts=[[CELL[k], *v] for k, v in P["pos"].items()]), indent=1) + "\n", encoding="utf-8", newline="\n")
    FIG.mkdir(parents=True, exist_ok=True)
    draw(infos, P, assumed, FIG / "cim_core_plan.png")
    print(f"wrote {OUT.relative_to(ROOT)}/ (LEFs, netlists, cim_core_data.tcl, cim_core_post.il, cim_core_plan.json, liblist) "
          f"and {(FIG / 'cim_core_plan.png').relative_to(ROOT)}")
    print(f"problems: {len(problems)}")
    for p in problems[:40]:
        print("  " + p)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
