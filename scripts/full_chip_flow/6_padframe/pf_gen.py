#!/usr/bin/env python3
"""pf_gen.py -- padframe stage A (placement only) for AL_core/chip_top.

Writes pf_build.il (SKILL, run in the CIW) from the plan below, after checking the geometry:
ring sides filled exactly corner to corner, no overlaps between ring cells, core, PCLAMP and decap
rows, everything on a 0.005 grid. Orientation rules come from the PadFrame 2x2 example
(pf_dump2.txt): bottom R0, left R270, right R90, top MX; corners BL R0, BR MY, TL MX, TR R180;
bond pads at the I/O cell origin with the I/O cell orientation.
"""
import sys
from decimal import Decimal as D

IO, BP, ST = "tpfn65gpgv2od3", "tpbn65v", "tcbn65gplus"
H = D("190")            # I/O row height, also corner size
CELL_W = D("30")
W, HH = D("986"), D("777")          # ring outer size
CORE = ("AL_core", "cim_chip_core", D("280"), D("230"), D("476.134"), D("316.6"))
FILLERS = [(D("20"), "PFILLER20"), (D("10"), "PFILLER10"), (D("5"), "PFILLER5"), (D("1"), "PFILLER1"),
           (D("0.5"), "PFILLER05"), (D("0.005"), "PFILLER0005")]
# pads per side: (start along the side, net name, master); start = lower x (top/bottom) or lower y (left/right)
PADS = {
    "top": [(356, "VDDIO_1", "PVDD2POC"), (406, "RST_N", "PDIDGZ"), (456, "TEST_SCAN", "PDDDGZ"),
            (506, "CS_N", "PDIDGZ"), (556, "CLK", "PDIDGZ"), (606, "MOSI", "PDIDGZ"),
            (656, "MISO", "PDO02CDG"), (706, "DONE_IRQ", "PDO02CDG"), (756, "VSSIO_1", "PVSS2DGZ")],
    "bottom": [(546, "VDD_DIG_1", "PVDD1DGZ"), (596, "VDD_DIG_2", "PVDD1DGZ"),
               (646, "VSS_DIG_1", "PVSS1DGZ"), (696, "VSS_DIG_2", "PVSS1DGZ")],
    "left": [(330, "VSS_CIM_1", "PVSS1ANA"), (380, "VSS_CIM_2", "PVSS1ANA"),
             (430, "VDD_CIM_1", "PVDD1ANA"), (480, "VDD_CIM_2", "PVDD1ANA")],
    "right": [(380, "VDDIO_2", "PVDD2DGZ"), (430, "VSSIO_2", "PVSS2DGZ")],
}
PCLAMP = (IO, "PCLAMP1ANA", D("260"), D("367"), "R90", D("106.605"), D("65"))   # x 195-260, y 367-473.605
DCAP = (ST, "DCAP64", D("12.8"), D("1.8"))
BANKS = [("DCAP_CIM", D("200"), D("200"), 5, 52),      # x0, y0, cells per row, rows
         ("DCAP_DIG", D("300"), D("196"), 37, 7)]


def q(v):
    v = D(v).quantize(D("0.001"))
    assert (v * 1000) % 5 == 0, f"off the 0.005 grid: {v}"
    return v


def tf(orient, x, y):
    return {"R0": (x, y), "R90": (-y, x), "R180": (-x, -y), "R270": (y, -x),
            "MX": (x, -y), "MY": (-x, y), "MXR90": (y, x), "MYR90": (-y, -x)}[orient]


def box(orient, ox, oy, x0, y0, x1, y1):
    a = tf(orient, x0, y0)
    b = tf(orient, x1, y1)
    return (ox + min(a[0], b[0]), oy + min(a[1], b[1]), ox + max(a[0], b[0]), oy + max(a[1], b[1]))


SIDE = {  # orientation, origin from (start s, length L)
    "bottom": ("R0", lambda s, L: (s, D(0))),
    "top": ("MX", lambda s, L: (s, HH)),
    "left": ("R270", lambda s, L: (D(0), s + L)),
    "right": ("R90", lambda s, L: (W, s)),
}


def main():
    insts = []   # (lib, cell, name, x, y, orient, kind, rect)

    def add(lib, cell, name, x, y, orient, kind, rect):
        insts.append((lib, cell, name, q(x), q(y), orient, kind, tuple(D(v).quantize(D('0.001')) for v in rect)))

    # corners
    for name, x, y, o in [("CORNER_BL", 0, 0, "R0"), ("CORNER_BR", W, 0, "MY"),
                          ("CORNER_TL", 0, HH, "MX"), ("CORNER_TR", W, HH, "R180")]:
        add(IO, "PCORNER", name, D(x), D(y), o, "ring", box(o, D(x), D(y), 0, 0, H, H))
    # sides: pads, bond pads, fillers
    lo, hi = H, {"top": W - H, "bottom": W - H, "left": HH - H, "right": HH - H}
    nfill = 0
    for side, pads in PADS.items():
        o, org = SIDE[side]
        pos = lo
        segs = []
        for k, (s, net, m) in enumerate(sorted(pads)):
            s = D(s)
            assert s >= pos, f"{side}: pad {net} at {s} overlaps the previous cell (ends {pos})"
            if s > pos:
                segs.append((pos, s - pos))
            ox, oy = org(s, CELL_W)
            add(IO, m, "PAD_" + net, ox, oy, o, "ring", box(o, ox, oy, 0, 0, CELL_W, H))
            bp = "PAD60N" if k % 2 == 0 else "PAD60G"
            ext = D("74.9") if bp == "PAD60N" else D("170.9")
            add(BP, bp, "BP_" + net, ox, oy, o, "bond", box(o, ox, oy, D(-13), -ext, D(43), D("0.75")))
            pos = s + CELL_W
        if hi[side] > pos:
            segs.append((pos, hi[side] - pos))
        for start, length in segs:
            p, rem = start, length
            for w, m in FILLERS:
                while rem >= w:
                    ox, oy = org(p, w)
                    nfill += 1
                    add(IO, m, f"FILL_{side}_{nfill}", ox, oy, o, "ring", box(o, ox, oy, 0, 0, w, H))
                    p += w
                    rem -= w
            assert rem == 0, f"{side}: filler gap left {rem}"
    # core, PCLAMP, decap banks
    lib, cell, cx, cy, cw, ch = CORE
    add(lib, cell, "u_core", cx, cy, "R0", "core", (cx, cy, cx + cw, cy + ch))
    lib, cell, px, py, po, pw, ph = PCLAMP
    add(lib, cell, "PCLAMP_CIM", px, py, po, "core", box(po, px, py, 0, 0, pw, ph))
    lib, cell, dw, dh = DCAP
    for name, x0, y0, ncol, nrow in BANKS:
        for r in range(nrow):
            o = "R0" if r % 2 == 0 else "MX"
            yy = y0 + dh * r if o == "R0" else y0 + dh * (r + 1)
            for c in range(ncol):
                xx = x0 + dw * c
                add(lib, cell, f"{name}_{r}_{c}", xx, yy, o, "core", box(o, xx, yy, 0, 0, dw, dh))

    # checks
    def ov(a, b):
        return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]
    solid = [i for i in insts if i[6] in ("ring", "core")]
    bad = []
    for i in range(len(solid)):
        for j in range(i + 1, len(solid)):
            if ov(solid[i][7], solid[j][7]):
                bad.append((solid[i][2], solid[j][2]))
    ring = [i for i in insts if i[6] == "ring"]
    area = sum((r[7][2] - r[7][0]) * (r[7][3] - r[7][1]) for r in ring)
    ring_area = W * HH - (W - 2 * H) * (HH - 2 * H)
    inner = (H, H, W - H, HH - H)
    for i in insts:
        if i[6] == "core":
            r = i[7]
            assert inner[0] <= r[0] and r[2] <= inner[2] and inner[1] <= r[1] and r[3] <= inner[3], f"{i[2]} not inside the ring"
    die = (min(i[7][0] for i in insts), min(i[7][1] for i in insts), max(i[7][2] for i in insts), max(i[7][3] for i in insts))
    print(f"instances {len(insts)}: ring {len(ring)} (fillers {nfill}), bond pads {sum(1 for i in insts if i[6] == 'bond')}, "
          f"core/PCLAMP/decap {sum(1 for i in insts if i[6] == 'core')}")
    print(f"ring cell area {area} vs ring area {ring_area} -> {'OK' if area == ring_area else 'MISMATCH'}")
    print(f"overlaps between ring/core/PCLAMP/decap: {len(bad)}" + (f" e.g. {bad[:5]}" if bad else ""))
    print(f"die (incl. bond pads) {die[0]} {die[1]} {die[2]} {die[3]} = {die[2]-die[0]} x {die[3]-die[1]} um "
          f"= {(die[2]-die[0])*(die[3]-die[1])/D(10**6):.3f} mm2")
    for name, x0, y0, ncol, nrow in BANKS:
        print(f"{name}: {ncol * nrow} x DCAP64 = {ncol * nrow * D('117.4') / 1000:.1f} pF (117.4 fF each, pf_dcap.txt), "
              f"x {x0}-{x0 + ncol * dw}, y {y0}-{y0 + nrow * dh}")
    if bad or area != ring_area:
        sys.exit(1)

    # SKILL
    rows = "\n".join(f'    ("{l}" "{c}" "{n}" {x} {y} "{o}")' for l, c, n, x, y, o, k, r in insts)
    masters = sorted({(l, c) for l, c, *_ in insts})
    mlist = " ".join(f'("{l}" "{c}")' for l, c in masters)
    il = f''';; pf_build.il -- padframe stage A: placement only (no wires, no labels yet).
;; Builds AL_core/chip_top layout: 4 corners, 19 pads with bond pads, fillers, the core
;; (AL_core/cim_chip_core), one PCLAMP1ANA behind the VDD_CIM / VSS_CIM pads, and two decap banks
;; (DCAP64, about 30 pF each on VDD_CIM and VDD_DIG). Opens every master read-only first.
;; CIW:   load("~/CRN65GP/pf_build.il")
;;        pfBuild()        first time
;;        pfBuild(t)       to rebuild (replaces AL_core/chip_top layout)
;; Ring {W} x {HH} um; die with bond pads {die[2]-die[0]} x {die[3]-die[1]} um.

pfBuildMasters = '({mlist})
pfBuildInsts = '(
{rows}
)

procedure( pfBuild(@optional (overwrite nil))
  let( (lib cell tbl miss cv n bad m inst cnt total pct)
    lib = "AL_core"  cell = "chip_top"
    when(ddGetObj(lib cell "layout") && !overwrite
      error("pfBuild: %s/%s layout exists; run pfBuild(t) to rebuild it" lib cell))
    tbl = makeTable("masters" nil)
    miss = nil
    foreach(lm pfBuildMasters
      m = dbOpenCellViewByType(car(lm) cadr(lm) "layout" nil "r")
      if(m then tbl[strcat(car(lm) "/" cadr(lm))] = m
           else miss = cons(strcat(car(lm) "/" cadr(lm)) miss)))
    when(miss error("pfBuild: cannot open %L -- nothing was built" miss))
    printf("[pfBuild   0%s] %d masters open\\n" "%" length(pfBuildMasters))
    cv = dbOpenCellViewByType(lib cell "layout" "maskLayout" "w")
    unless(cv error("pfBuild: cannot write %s/%s layout" lib cell))
    n = 0  bad = nil  total = length(pfBuildInsts)
    cnt = makeTable("cnt" 0)
    foreach(e pfBuildInsts
      m = tbl[strcat(nth(0 e) "/" nth(1 e))]
      inst = dbCreateInst(cv m nth(2 e) list(nth(3 e) nth(4 e)) nth(5 e))
      if(inst then cnt[nth(1 e)] = cnt[nth(1 e)] + 1 else bad = cons(nth(2 e) bad))
      n = n + 1
      when(remainder(n 100) == 0
        pct = (90 * n) / total
        printf("[pfBuild %3d%s] %d / %d instances\\n" pct "%" n total)))
    dbSave(cv)
    printf("[pfBuild  95%s] saved %s/%s layout, bBox %L\\n" "%" lib cell cv~>bBox)
    foreach(k sort(cnt~>? 'alphalessp) printf("  %-12s %d\\n" k cnt[k]))
    dbClose(cv)
    foreach(k tbl~>? dbClose(tbl[k]))
    if(bad
      then printf("[pfBuild 100%s] done with %d FAILED instances: %L\\n" "%" length(bad) bad)
      else printf("[pfBuild 100%s] done: %d instances, 0 failed\\n" "%" n))
    t))

printf("pf_build.il loaded. Run: pfBuild()\\n")
'''
    open("pf_build.il", "w").write(il)
    print("wrote pf_build.il")


if __name__ == "__main__":
    main()
