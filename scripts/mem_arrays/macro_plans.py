#!/usr/bin/env python3
"""macro_plans.py - shared plan primitives for the mem_arrays macros, and the mem_arrays floorplan.

    py -3 scripts/mem_arrays/macro_plans.py          # from the repo root

PlanGen (domem_macro_gen.Gen plus M8 via stacks and known macro shapes), the spacing check, the
figure helpers. weight_sram_macro_gen.py and damem_macro_gen.py build their macros with them (and
draw their own figures with --fig); this script builds all three macros and draws
reports/mem_array/fig/mem_array_plan.png, the three macros next to digital_top (a proposal).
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
# VIA7 enclosure 0.10 on every side: 0.05 (M7) / 0.07 (M8) gave VIA7.EN.2 and M8.EN.2 (DAMEM DRC 12/09)
CUT7, M7PAD7, M8PAD = 0.36, 0.56, 0.56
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
            # two VIA6 cuts along the M6 pad: one cut under the wide M7 pad gave VIA6.R (DAMEM DRC 12/09)
            for d in (-0.10, 0.10):
                self.cut(6, x + (d if o == "h" else 0.0), y + (0.0 if o == "h" else d), net)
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


# The Weight SRAM macro is built by weight_sram_macro_gen.py, the DAMEM macro by damem_macro_gen.py.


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
                ax.text(b[0] + 0.1, b[3] - 0.1, f"{i.cell}\n{i.name}", fontsize=6, va="top", clip_on=True)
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
    for b, lab in ((ws, "ws_* inputs (M5, right edge),\nws_sensed (M6), m_wdata (M5) at the bottom"), (dm, "dm_* pins, dm_sensed")):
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
    cells = dg.parse_probe(dg.PROBE)
    FIG.mkdir(parents=True, exist_ok=True)
    import weight_sram_macro_gen as wsg      # both import this module; loaded here to avoid a cycle
    import damem_macro_gen as dag
    ws = wsg.build(cells)
    da = dag.build(cells)
    dm = dg.build(cells)
    n = len(report("weight_sram_macro", ws)) + len(report("damem_macro", da))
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
