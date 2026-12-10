#!/usr/bin/env python3
"""pf_wire_gen.py -- padframe stage B: wires, vias and pins on top of the stage A placement.

Writes pf_wire.il. Geometry in chip coordinates (AL_core/chip_top). Inputs are the facts from
pf_dump.txt / pf_dump3.txt / apr_checks.txt (pin boxes, ring and stripe positions, via defs).
Checks before writing: spacing between different nets on each layer, nothing inside a pad cell
except over its own pin box, nothing inside the PCLAMP except over its own pin boxes, nothing
inside the core except M8 and the M8-M7 vias on known rings / stripes, signal wires do not cross.
"""
import sys

H, W, HH = 190.0, 986.0, 777.0
CX, CY = 280.0, 230.0                      # core origin
CORE = (280.0, 230.0, 756.0, 546.6)
SH, VI = [], []                            # shapes (layer, x0, y0, x1, y1, net, kind), vias (def, x, y, net)


def G(v):
    """snap to the 0.005 um manufacturing grid"""
    return round(round(v / 0.005) * 0.005, 3)


def R(layer, x0, y0, x1, y1, net, kind="w"):
    x0, x1 = sorted((x0, x1))
    y0, y1 = sorted((y0, y1))
    SH.append((layer, G(x0), G(y0), G(x1), G(y1), net, kind))


def V(vdef, x, y, net):
    VI.append((vdef, G(x), G(y), net))


# via cut size and cut space inside a 4-cut group: design-rule numbers, not in the repo.
# Copy tech_local_template.py to tech_local.py (git-ignored) and fill them in.
from tech_local import CUT, CSP
OFF2 = (CUT + CSP) / 2        # 2 x 2 group: cut centres at +-OFF2
OFF4 = [-1.5 * (CUT + CSP), -0.5 * (CUT + CSP), 0.5 * (CUT + CSP), 1.5 * (CUT + CSP)]   # 1 x 4 row


def V2x2(vdef, x, y, net):
    for dx in (-OFF2, OFF2):
        for dy in (-OFF2, OFF2):
            V(vdef, x + dx, y + dy, net)


def V1x4(vdef, x, y, net):
    for dx in OFF4:
        V(vdef, x + dx, y, net)


def grid(a0, a1, pitch):
    n = max(1, int((a1 - a0) / pitch) + 1)
    span = (n - 1) * pitch
    s = (a0 + a1) / 2 - span / 2
    return [s + i * pitch for i in range(n)]


def stack(x0, y0, x1, y1, lo, hi, net, pitch=1.0, p8=1.5):
    """pads on layers lo+1..hi and vias between each pair, inside box (x0..x1, y0..y1)."""
    for L in range(lo + 1, hi + 1):
        R(f"M{L}", x0, y0, x1, y1, net, "pad")
    for L in range(lo, hi):
        vd = f"M{L + 1}_M{L}"
        if L + 1 >= 8:                        # via7: single cuts
            for x in grid(x0 + 0.35, x1 - 0.35, p8):
                for y in grid(y0 + 0.35, y1 - 0.35, p8):
                    V(vd, x, y, net)
        else:                                 # via1..via6: 2 x 2 groups
            for x in grid(x0 + 0.4, x1 - 0.4, pitch):
                for y in grid(y0 + 0.4, y1 - 0.4, pitch):
                    V2x2(vd, x, y, net)


# ---------------------------------------------------------------- pads (from pf_build / pf_gen)
def tf_bottom(x0):
    return lambda x, y: (x0 + x, y)


def tf_top(x0):
    return lambda x, y: (x0 + x, HH - y)


def tf_left(Y):
    return lambda x, y: (y, Y - x)


def box(t, x0, y0, x1, y1):
    a, b = t(x0, y0), t(x1, y1)
    return (min(a[0], b[0]), min(a[1], b[1]), max(a[0], b[0]), max(a[1], b[1]))


VDD_BOX = [(2.545, 8.595), (12.0, 18.0), (21.405, 27.455)]          # PVDD1DGZ VDD / PVDD1ANA AVDD, y 186.06-190
VSS_BOX = [(4.735, 7.665), (9.135, 12.065), (13.535, 16.465), (17.935, 20.865), (22.335, 25.265)]
PADCELLS = []      # (name, rect) for the intrusion check
TOP = [(356, "VDDIO_1"), (406, "RST_N"), (456, "TEST_SCAN"), (506, "CS_N"), (556, "CLK"), (606, "MOSI"),
       (656, "MISO"), (706, "DONE_IRQ"), (756, "VSSIO_1")]
for x0, n in TOP:
    PADCELLS.append((n, (x0, HH - H, x0 + 30, HH)))
BOT = [(546, "VDD_DIG_1", "VDD!"), (596, "VDD_DIG_2", "VDD!"), (646, "VSS_DIG_1", "VSS!"), (696, "VSS_DIG_2", "VSS!")]
for x0, n, _ in BOT:
    PADCELLS.append((n, (x0, 0, x0 + 30, H)))
LEFT = [(360, "VSS_CIM_1", "VSS!"), (410, "VSS_CIM_2", "VSS!"), (460, "VDD_CIM_1", "VDD_CIM"), (510, "VDD_CIM_2", "VDD_CIM")]
for Y, n, _ in LEFT:
    PADCELLS.append((n, (0, Y - 30, H, Y)))
PADCELLS += [("VDDIO_2", (W - H, 380, W, 410)), ("VSSIO_2", (W - H, 430, W, 460))]
PIN_OK = []        # rectangles inside pad cells that the generated shapes may cover (pin boxes)

# ---------------------------------------------------------------- core landing facts
RING_Y = {"VDD_CIM": (231.8, 233.4), "VDD!": (233.9, 235.5), "VSS!": (236.0, 237.6)}     # bottom M7 rings
STRIPE = {"VDD_CIM": [(446.8, 447.8, 407.1), (532.1, 533.1, 756.0)], "VSS!": [(363.2, 364.2, 377.5)]}   # x end in chip coordinates
VIA6_X = [549.4 + 20 * k for k in range(10)] + [551.6 + 20 * k for k in range(10)]        # column vias at the bottom ring
M7_OK = []         # M7 areas where via7 enclosures may land (net, rect)

# ---------------------------------------------------------------- bottom supply pads -> M8 straps -> bottom rings
# DCAP rows (R0 / MX alternating from y0): the M1 rail strip that is solid across every cell is the
# abutment strip b +- 0.165 at each row boundary b = y0 + 1.8 i (even i VSS, odd i VDD). The wider part
# of the rail is not solid near the cell edges, so nothing is drawn on M1 outside these strips.
STRIP = 0.165


def strips(y0, nrow):
    b = [y0 + 1.8 * i for i in range(nrow + 1)]
    return [y for i, y in enumerate(b) if i % 2], [y for i, y in enumerate(b) if i % 2 == 0]    # VDD, VSS


DIG_Y0, DIG_N, DIG_X = 196.0, 7, (300.0, 300.0 + 37 * 12.8)
CIM_Y0, CIM_N, CIM_X = 200.0, 52, (200.0, 200.0 + 5 * 12.8)
DIG_VDD_B, DIG_VSS_B = strips(DIG_Y0, DIG_N)
CIM_VDD_B, CIM_VSS_B = strips(CIM_Y0, CIM_N)
DIG_TOP = DIG_Y0 + 1.8 * DIG_N + 0.2
BANKS = [(DIG_X[0], DIG_Y0 - 0.3, DIG_X[1], DIG_Y0 + 1.8 * DIG_N + 0.3), (CIM_X[0], CIM_Y0 - 0.3, CIM_X[1], CIM_Y0 + 1.8 * CIM_N + 0.3)]

STRAP = {"VDD_DIG_1": (556.0, 562.0), "VDD_DIG_2": (601.0, 607.0), "VSS_DIG_1": (658.0, 664.0), "VSS_DIG_2": (701.5, 707.5)}
for x0, n, net in BOT:
    t = tf_bottom(x0)
    boxes = VDD_BOX if net == "VDD!" else VSS_BOX
    yb = 186.06 if net == "VDD!" else 186.32
    xs = []
    for bx0, bx1 in boxes:
        bb = box(t, bx0, yb, bx1, 190.0)
        PIN_OK.append(("M2", bb))
        R("M2", bb[0], bb[1], bb[2], DIG_TOP, net, "stub")
        for b in (DIG_VDD_B if net == "VDD!" else DIG_VSS_B):     # VIA1 rows onto the rail strips
            for x in grid(bb[0] + 0.6, bb[2] - 0.6, 1.5):
                V1x4("M2_M1", x, b, net)
        stack(bb[0] + 0.25, 190.5, bb[2] - 0.25, 194.3, 2, 7, net)
        xs.append((bb[0] + 0.25, bb[2] - 0.25))
    R("M8", xs[0][0], 190.5, xs[-1][1], 194.3, net, "pad")
    for a, b in xs:                                 # the M7->M8 vias of each stub
        for x in grid(a + 0.35, b - 0.35, 1.5):
            for y in grid(190.85, 193.95, 1.5):
                V("M8_M7", x, y, net)
    s0, s1 = STRAP[n]
    ry0, ry1 = RING_Y[net]
    R("M8", s0, 190.5, s1, ry1 + 0.2, net, "strap")
    yc = (ry0 + ry1) / 2
    for x in grid(s0 + 0.6, s1 - 0.6, 1.5):
        assert all(abs(x - v) > 1.4 and abs(x - (v + 1.2)) > 1.4 for v in VIA6_X), (n, x)
        V("M8_M7", x, yc, net)
    M7_OK.append((net, (s0, ry0, s1, ry1)))

# ---------------------------------------------------------------- DCAP banks
# DIG bank: tied by the bottom pad M2 stubs above (VIA1 rows on the strips). Nothing else here.
# CIM bank, VDD_CIM: strips extended right 264 -> 266.6 on M1, VIA1 rows to an M2 bar, then a
# stack M2 -> M8 into the VDD_CIM M8 bar.
VB = (264.4, CIM_VDD_B[0] - STRIP, 266.6, CIM_VDD_B[-1] + STRIP)
for y in CIM_VDD_B:
    R("M1", CIM_X[1], y - STRIP, VB[2], y + STRIP, "VDD_CIM", "railext")
    V1x4("M2_M1", 265.5, y, "VDD_CIM")
R("M2", *VB, "VDD_CIM", "bar")
stack(*VB, 2, 8, "VDD_CIM", pitch=1.5)
# CIM bank, VSS: strips extended left 200 -> 191.2 on M1, VIA1 + VIA2 rows on a small M2 pad, into the
# VSS M3 bar (x 191.2 - 193.2).
for y in CIM_VSS_B:
    R("M1", 191.2, y - STRIP, CIM_X[0], y + STRIP, "VSS!", "railext")
    R("M2", 191.5, y - STRIP, 192.9, y + STRIP, "VSS!", "pad")
    V1x4("M2_M1", 192.2, y, "VSS!")
    V1x4("M3_M2", 192.2, y, "VSS!")

# ---------------------------------------------------------------- left pads, PCLAMP (Approach A), M8 to the core
PCL = lambda x, y: (260.0 - y, 367.0 + x)                          # PCLAMP1ANA R90 at (260, 367)
VSSESD = [(8.96, 12.64), (15.09, 19.81), (21.76, 25.44), (27.89, 31.1), (33.55, 37.23), (39.68, 43.36),
          (46.35, 50.03), (52.48, 54.32), (55.91, 57.41)]
VDDESD = [(64.105, 69.105), (73.105, 78.105), (82.105, 87.105), (91.105, 96.105)]
PCL_RECT = (195.0, 367.0, 260.0, 473.605)
for (a, b) in VSSESD:
    PIN_OK.append(("M3", (195.0, 367 + a, 204.0, 367 + b)))
    PIN_OK.append(("M3", (251.0, 367 + a, 260.0, 367 + b)))
for (a, b) in VDDESD:
    PIN_OK.append(("M3", (195.0, 367 + a, 204.0, 367 + b)))
    PIN_OK.append(("M3", (251.0, 367 + a, 260.0, 367 + b)))
# M3 bars in the strip between the pad edge (190) and the PCLAMP (195)
R("M3", 191.2, 199.5, 193.2, 424.61, "VSS!", "bar")
R("M3", 191.2, 430.905, 193.2, 507.655, "VDD_CIM", "bar")
for Y, n, net in LEFT:
    t = tf_left(Y)
    boxes, yb = (VSS_BOX, 184.06) if net == "VSS!" else (VDD_BOX, 186.06)
    for bx0, bx1 in boxes:
        bb = box(t, bx0, yb, bx1, 190.0)
        PIN_OK.append(("M2", bb))
        R("M2", bb[0], bb[1], 194.0, bb[3], net, "stub")
        for y in grid(bb[1] + 0.4, bb[3] - 0.4, 1.0):
            V2x2("M3_M2", 192.2, y, net)
# fingers into the PCLAMP pin boxes, pad side (from the bar) and core side (to the M8 stacks)
for (a, b), net in [(ab, "VSS!") for ab in VSSESD] + [(ab, "VDD_CIM") for ab in VDDESD]:
    y0, y1 = 367 + a + 0.2, 367 + b - 0.2
    R("M3", 191.2, y0, 203.5, y1, net, "finger")
    xe = 274.7 if net == "VSS!" else 266.7
    R("M3", 251.5, y0, xe, y1, net, "finger")
    xs = (271.3, 274.7) if net == "VSS!" else (263.3, 266.7)
    stack(xs[0], y0, xs[1], y1, 3, 8, net, pitch=1.0, p8=1.2)
# M8 bars and stubs onto the core stripes
R("M8", 263.0, 200.0, 267.0, 534.0, "VDD_CIM", "bar")
R("M8", 271.0, 362.7, 275.0, 424.61, "VSS!", "bar")
for net, lst in STRIPE.items():
    for (y0, y1, xend) in lst:
        yc = (y0 + y1) / 2
        xa = 263.0 if net == "VDD_CIM" else 271.0
        R("M8", xa, yc - 1.0, 300.0, yc + 1.0, net, "stub8")
        for x in grid(290.0, 298.0, 1.5):
            V("M8_M7", x, yc, net)
        M7_OK.append((net, (280.0, y0, xend, y1)))

# ---------------------------------------------------------------- signals: M4 (same width as the core pins), one track each
SIG = [  # name, pad x0, pin x offset, core pin x, track y
    ("RST_N", 406, 27.25, 342.1, 552.0), ("TEST_SCAN", 456, 27.25, 350.1, 556.0), ("CS_N", 506, 27.25, 358.1, 560.0),
    ("CLK", 556, 27.25, 366.1, 564.0), ("MOSI", 606, 27.25, 374.1, 568.0), ("MISO", 656, 2.385, 382.1, 572.0),
    ("DONE_IRQ", 706, 2.385, 390.1, 552.0)]
SEG = []
w2 = 0.05
for name, x0, off, cx, ty in SIG:
    net = name + "_c"
    xp, xc = x0 + off, CX + cx
    ytop = HH - 189.5
    PIN_OK.append(("M4", (x0 + off - 1.385, HH - 190.0, x0 + off + 1.385, HH - 189.0)))
    R("M4", xp - w2, ty - w2, xp + w2, ytop, net, "sig")
    R("M4", min(xp, xc) - w2, ty - w2, max(xp, xc) + w2, ty + w2, net, "sig")
    R("M4", xc - w2, CORE[3], xc + w2, ty + w2, net, "sig")
    SEG += [(net, ("v", xp, ty, ytop)), (net, ("h", ty, min(xp, xc), max(xp, xc))), (net, ("v", xc, CORE[3], ty))]

# ---------------------------------------------------------------- pins (as in the PadFrame 2x2 example)
PINS = []
for x0, n in TOP:
    if n in ("VDDIO_1", "VSSIO_1"):
        continue
    d = "output" if n in ("MISO", "DONE_IRQ") else "input"
    PINS.append((n, d, "M2", (x0 + 12.21, HH - 1.75, x0 + 17.79, HH - 0.75)))
PINS.append(("VDDPST!", "inputOutput", "M3", (356 + 5.0, HH - 86.685, 356 + 25.0, HH - 78.685)))
PINS.append(("VSSPST!", "inputOutput", "M3", (756 + 5.0, HH - 86.685, 756 + 25.0, HH - 78.685)))
PINS.append(("POC!", "inputOutput", "M3", (356 + 29.328, HH - 188.195, 356 + 30.092, HH - 187.945)))
PINS.append(("VDD!", "inputOutput", "M2", (558.2, 190.1, 563.8, 190.4)))
PINS.append(("VSS!", "inputOutput", "M2", (659.735, 190.1, 662.265, 190.4)))
PINS.append(("VDD_CIM", "inputOutput", "M2", (190.1, 442.2, 190.4, 447.8)))


# ================================================================ checks
def gap(a, b):
    dx = max(0.0, max(a[1], b[1]) - min(a[3], b[3]))
    dy = max(0.0, max(a[2], b[2]) - min(a[4], b[4]))
    return (dx * dx + dy * dy) ** 0.5


def inside(r, R_):
    return r[0] >= R_[0] - 1e-6 and r[1] >= R_[1] - 1e-6 and r[2] <= R_[2] + 1e-6 and r[3] <= R_[3] + 1e-6


def ov(r, R_):
    return r[0] < R_[2] - 1e-6 and R_[0] < r[2] - 1e-6 and r[1] < R_[3] - 1e-6 and R_[1] < r[3] - 1e-6


def clip(r, R_):
    return (max(r[0], R_[0]), max(r[1], R_[1]), min(r[2], R_[2]), min(r[3], R_[3]))


errs = []
bylayer = {}
for s in SH:
    bylayer.setdefault(s[0], []).append(s)
for L, lst in bylayer.items():
    need = 3.0 if L in ("M8", "M9") else 0.5
    if L == "M1":
        need = 0.4
    for i in range(len(lst)):
        for j in range(i + 1, len(lst)):
            a, b = lst[i], lst[j]
            if a[5] != b[5] and gap(a, b) < need:
                errs.append(f"spacing {L} {a[5]} {a[1:5]} vs {b[5]} {b[1:5]} = {gap(a, b):.3f}")
# intrusion into pad cells: only over own pin boxes
for s in SH:
    r = s[1:5]
    for n, pc in PADCELLS:
        if ov(r, pc):
            part = clip(r, pc)
            if not any(L == s[0] and inside(part, pb) for L, pb in PIN_OK):
                errs.append(f"inside pad {n}: {s}")
    if ov(r, PCL_RECT):
        part = clip(r, PCL_RECT)
        if s[0] != "M8" and not any(L == s[0] and inside(part, pb) for L, pb in PIN_OK):
            errs.append(f"inside PCLAMP: {s}")
    if ov(r, CORE) and s[0] != "M8":
        errs.append(f"inside core (not M8): {s}")
for vd, x, y, net in VI:
    if CORE[0] < x < CORE[2] and CORE[1] < y < CORE[3]:
        if vd != "M8_M7" or not any(n == net and R_[0] <= x <= R_[2] and R_[1] + 0.22 <= y <= R_[3] - 0.22 for n, R_ in M7_OK):
            errs.append(f"via inside core not on its own M7: {vd} {x} {y} {net}")
# grid, M1 inside the DCAP banks only on the rail strips, VIA1 on a strip of its own net
for s_ in SH:
    for v in s_[1:5]:
        if abs(v / 0.005 - round(v / 0.005)) > 1e-6:
            errs.append(f"off grid: {s_}")
for vd, x, y, net in VI:
    if abs(x / 0.005 - round(x / 0.005)) > 1e-6 or abs(y / 0.005 - round(y / 0.005)) > 1e-6:
        errs.append(f"via off grid: {vd} {x} {y}")
for s_ in SH:
    if s_[0] == "M1" and any(ov(s_[1:5], B) for B in BANKS):
        errs.append(f"M1 inside a DCAP bank: {s_}")
OWN = {"VDD!": DIG_VDD_B, "VSS!": DIG_VSS_B}
for vd, x, y, net in VI:
    if vd != "M2_M1":
        continue
    if DIG_X[0] < x < DIG_X[1] and DIG_Y0 - 1 < y < DIG_TOP + 1:
        ok = any(abs(y - b) < 1e-6 for b in OWN[net])
    elif x < 270:
        ok = any(abs(y - b) < 1e-6 for b in (CIM_VDD_B if net == "VDD_CIM" else CIM_VSS_B))
    else:
        ok = False
    if not ok:
        errs.append(f"VIA1 not on its own strip: {x} {y} {net}")
# vias of different nets: cut-to-cut space
import collections
cell = collections.defaultdict(list)
for v in VI:
    cell[(v[0], int(v[1] // 2), int(v[2] // 2))].append(v)
for (vd, cx, cy), lst in cell.items():
    near = [w for dx in (-1, 0, 1) for dy in (-1, 0, 1) for w in cell.get((vd, cx + dx, cy + dy), [])]
    for a_ in lst:
        for b_ in near:
            if a_[3] != b_[3] and abs(a_[1] - b_[1]) < 1.0 and abs(a_[2] - b_[2]) < 1.0:
                errs.append(f"vias of different nets close: {a_} {b_}")
# signal crossings
for i in range(len(SEG)):
    for j in range(i + 1, len(SEG)):
        (na, a), (nb, b) = SEG[i], SEG[j]
        if na == nb:
            continue
        if a[0] == "v" and b[0] == "h":
            a, b = b, a
        if a[0] == "h" and b[0] == "v":
            if a[2] - 0.2 <= b[1] <= a[3] + 0.2 and min(b[2], b[3]) - 0.2 <= a[1] <= max(b[2], b[3]) + 0.2:
                errs.append(f"signal cross {na} {nb}")
print(f"shapes {len(SH)}, vias {len(VI)}, pins {len(PINS)}")
for L in sorted(bylayer):
    print(f"  {L}: {len(bylayer[L])}")
print(f"check errors: {len(errs)}")
for e in errs[:30]:
    print("  " + e)
if errs:
    sys.exit(1)

# ================================================================ SKILL
rows = "\n".join(f'    ("{L}" {x0} {y0} {x1} {y1})' for L, x0, y0, x1, y1, net, k in SH)
vias = "\n".join(f'    ("{vd}" {x} {y})' for vd, x, y, net in VI)
pins = "\n".join(f'    ("{n}" "{d}" "{L}" {b[0]} {b[1]} {b[2]} {b[3]})' for n, d, L, b in PINS)
il = f''';; pf_wire.il -- padframe stage B: wires, vias and pins on AL_core/chip_top (run after pfBuild).
;; Signals: M4 (same width as the core pins), pad C / I pin -> core pin. Supplies: pad M2 pins -> via stacks -> M8 ->
;; M8-M7 vias on the core rings (VDD_DIG, VSS) and stripes (VDD_CIM, VSS). PCLAMP1ANA tied to the
;; VDD_CIM / VSS_CIM pads with M3 (Approach A) and to the core through M8. Decap rails tied with via
;; stacks. Pins as in the PadFrame 2x2 example.
;; v2: on the 0.005 grid; via1..via6 in groups of 4 (2x2 or 1x4); decap rails tapped only
;;     on their abutment strips (no M1 inside the decap banks).
;; CIW:   load("~/CRN65GP/pf_wire.il")
;;        pfWire()
;; To redo: pfBuild(t) then pfWire().
;; {len(SH)} shapes, {len(VI)} vias, {len(PINS)} pins.

pfWireShapes = '(
{rows}
)
pfWireVias = '(
{vias}
)
pfWirePins = '(
{pins}
)

procedure( pfWire()
  let( (cv tf vd tbl n nv bad e net fig pct total lx ly)
    cv = dbOpenCellViewByType("AL_core" "chip_top" "layout" nil "a")
    unless(cv error("pfWire: cannot open AL_core/chip_top layout for edit"))
    when(dbGetPropByName(cv "pfWire")
      error("pfWire: already wired; run pfBuild(t) first, then pfWire()"))
    tf = techGetTechFile(cv)
    tbl = makeTable("vd" nil)
    foreach(e pfWireVias
      unless(tbl[car(e)]
        vd = techFindViaDefByName(tf car(e))
        unless(vd error("pfWire: via definition %s not found" car(e)))
        tbl[car(e)] = vd))
    printf("[pfWire   0%s] via definitions ok\\n" "%")
    n = 0  bad = 0  total = length(pfWireShapes) + length(pfWireVias)
    foreach(e pfWireShapes
      unless(dbCreateRect(cv list(nth(0 e) "drawing") list(list(nth(1 e) nth(2 e)) list(nth(3 e) nth(4 e))))
        bad = bad + 1)
      n = n + 1
      when(remainder(n 500) == 0
        pct = (90 * n) / total
        printf("[pfWire %3d%s] %d / %d\\n" pct "%" n total)))
    nv = 0
    foreach(e pfWireVias
      if(dbCreateVia(cv tbl[nth(0 e)] list(nth(1 e) nth(2 e)) "R0")
        then nv = nv + 1 else bad = bad + 1)
      n = n + 1
      when(remainder(n 500) == 0
        pct = (90 * n) / total
        printf("[pfWire %3d%s] %d / %d\\n" pct "%" n total)))
    foreach(e pfWirePins
      net = dbMakeNet(cv nth(0 e))
      unless(net~>term dbCreateTerm(net nth(0 e) nth(1 e)))
      fig = dbCreateRect(cv list(nth(2 e) "pin") list(list(nth(3 e) nth(4 e)) list(nth(5 e) nth(6 e))))
      dbCreatePin(net fig nth(0 e))
      lx = nth(3 e) + nth(5 e)
      ly = nth(4 e) + nth(6 e)
      lx = lx / 2.0
      ly = ly / 2.0
      dbCreateLabel(cv list(nth(2 e) "pin") list(lx ly) nth(0 e) "centerCenter" "R0" "stick" 0.5))
    dbReplaceProp(cv "pfWire" "string" "v2")
    dbSave(cv)
    printf("[pfWire  95%s] saved: %d shapes, %d vias, %d pins, %d failed\\n" "%"
           length(pfWireShapes) nv length(pfWirePins) bad)
    dbClose(cv)
    printf("[pfWire 100%s] done\\n" "%")
    t))

printf("pf_wire.il loaded. Run: pfWire()\\n")
'''
open("pf_wire.il", "w").write(il)
print("wrote pf_wire.il")
