#!/usr/bin/env python3
"""domem_landing_fix.py - check and move the DOMEM via landings against domem_macro_map.txt.

domem_macro_map.txt (from dmMap() in domem_macro_build.il) lists, for every cell pin the macro
lands on, the cell's own M1 / M2 shapes within 0.5 um of the pin, in master coordinates. "OWN"
shapes contain the pin point. Shapes on the same layer that touch an OWN shape (directly or through
other touching shapes) are the same net; every other shape is treated as another net.

For each landing (cell, pin, pad orientation, top layer) this script checks the M1 pad and the M2
pad against the other-net shapes. When one is too close it searches, on the 5 nm grid, for the
nearest via point inside the pin's own M1 where both pads fit, and prints the offset.

    py -3 scripts/mem_arrays/domem_landing_fix.py           # report
Used by domem_macro_gen.py through landing_offsets().
Unverified: the map only sees 0.5 um around each pin; dmCheck() in Virtuoso is the real check.
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MAP = ROOT / "reports/mem_array/domem_macro_map.txt"

GRID = 0.005
M1PAD = (0.10, 0.18)
PAD = (0.14, 0.38)
SP = {"M1": 0.09, "M2": 0.10}
MIN_METAL = 0.085      # anything narrower is a label, not metal (M1 / M2 minimum width 0.09 / 0.10)
MARGIN = 0.005         # keep this much more than the spacing rule (no landing exactly at the minimum)
SEARCH = 0.30          # how far from the pin the via may move (um)
MAP_WIN = 0.5          # dmMap() lists shapes within this distance of each pin ...
# ... except for these pins, where the near metal leaves no room: there dmMap() looks further and the
# via may move up to (window - 0.15). write_driver BLB: a 0.09-wide M1 strip with other-net M1 0.115
# below and 0.18 above near the pin; only its far end (x ~4.1) is free.
MAP_WIN_WIDE = {("write_driver", "BLB"): 1.4}
# Pins whose M1 sits right against the cell's own VIA1 (the via's bBox is larger than its M1, so the
# map cannot show where the M1 ends): no M1 patch; VIA2 onto the pin's own M2 line, clear of the
# cell's VIA1 cuts (DAMEM DRC 12/09: M1.S.1 0.01 gaps at W_IN, VIA1.W.1 at VSS).
FORCE_M2 = {("weight_line_buffer", "W_IN"), ("weight_line_buffer", "VSS")}


# Cell vias the first map did not list (dmMap() before 12/09 skipped OA vias); found by dmCheck().
# A via's bBox covers its M1 and M2 enclosures, so it is listed on both layers. A map written by the
# newer dmMap() lists vias itself ("via M2_M1"), and these entries are then only duplicates.
EXTRA = {
    ("write_driver", "BLB"): [(2.955, 1.785, 3.135, 1.965)],
    ("write_driver", "WE"): [(1.565, 0.015, 1.745, 0.195)],
}
M2_SLIDE = 0.10        # an M2 pad may slide this far along its long side (via enclosure stays >= 0.04)


def parse_map(path=MAP):
    out, cur = {}, None
    num = r"(-?[\d.]+)"
    for line in path.read_text(encoding="utf-8").splitlines():
        m = re.match(rf"^(\S+) (\S+) at \({num} {num}\)(?: window {num})?", line)
        if m:
            cur = {"pt": (float(m[3]), float(m[4])), "own": [], "near": [],
                   "win": float(m[5]) if m[5] else MAP_WIN, "key": (m[1], m[2])}
            out.setdefault((m[1], m[2]), cur)
            continue
        m = re.match(rf"^\s+(OWN|NET|near)\s+(M\d) \(\({num} {num}\) \({num} {num}\)\) \((.*)\)", line)
        if m and cur is not None and out.get(next(reversed(out))) is cur:
            b = tuple(float(v) for v in m.groups()[2:6])
            if min(b[2] - b[0], b[3] - b[1]) < MIN_METAL:
                continue        # text label bounding box (older maps list labels too), not metal
            if m[1] == "NET":
                cur["traced"] = True
            cur["own" if m[1] in ("OWN", "NET") else "near"].append((m[2], b, m[7]))
    for key, boxes in EXTRA.items():
        if key in out:
            for b in boxes:
                for lay in ("M1", "M2"):
                    out[key]["near"].append((lay, b, "cell via (from dmCheck)"))
    # dmMap() lists the pin shapes (purpose "pin") as metal. Calibre does not: in weight_line_buffer
    # the 0.2 um pin squares are larger than the metal under them, and landings designed on them left
    # 0.01 gaps and 0.045 steps (DAMEM DRC 12/09). Drop a pin shape (mem_layout_probe.txt) that sticks
    # out of the other metal listed; one that lies inside it changes nothing and stays.
    # Not for domem_macro_map.txt: DOMEM passed DRC / LVS with its landings as they are (only
    # bl_precharge VDD has a pin 5 nm wider than its metal, and that landing is clean).
    pins = probe_pins() if Path(path).resolve() != MAP.resolve() else {}
    for (cell, _), e in out.items():
        for kind in ("own", "near"):
            keep = []
            for sh in e[kind]:
                is_pin = any(sh[0] == lay and all(abs(u - v) < 1e-4 for u, v in zip(sh[1], b))
                             for lay, b in pins.get(cell, []))
                others = [o[1] for k2 in ("own", "near") for o in e[k2] if o[0] == sh[0] and o is not sh]
                if is_pin and not covered(sh[1], others):
                    continue
                keep.append(sh)
            e[kind] = keep
    return out


def covered(b, boxes, step=0.005):
    """Is box b inside the union of boxes (checked on a 5 nm grid of points)?"""
    nx = max(1, round((b[2] - b[0]) / step))
    ny = max(1, round((b[3] - b[1]) / step))
    for i in range(nx + 1):
        for j in range(ny + 1):
            x, y = b[0] + (b[2] - b[0]) * i / nx, b[1] + (b[3] - b[1]) * j / ny
            if not any(o[0] - 1e-6 <= x <= o[2] + 1e-6 and o[1] - 1e-6 <= y <= o[3] + 1e-6 for o in boxes):
                return False
    return True


def probe_pins():
    """cell -> [(layer, box)] of every pin shape in mem_layout_probe.txt."""
    probe = ROOT / "reports/mem_array/mem_layout_probe.txt"
    out, cell = {}, None
    if not probe.exists():
        return out
    box = r"\(([-\d.]+) ([-\d.]+)\)-\(([-\d.]+) ([-\d.]+)\)"
    for line in probe.read_text(encoding="utf-8").splitlines():
        m = re.match(r"^== \S+/(\S+)", line)
        if m:
            cell = m[1]
            continue
        m = re.match(r"^\s+pin \S+\s+(\S+) pin " + box, line)
        if m and cell:
            out.setdefault(cell, []).append((m[1], tuple(float(v) for v in m.groups()[1:5])))
    return out


def touch(a, b):
    return a[0] <= b[2] + 1e-9 and b[0] <= a[2] + 1e-9 and a[1] <= b[3] + 1e-9 and b[1] <= a[3] + 1e-9


def gap(a, b):
    dx = max(0.0, a[0] - b[2], b[0] - a[2])
    dy = max(0.0, a[1] - b[3], b[1] - a[3])
    return (dx * dx + dy * dy) ** 0.5


def split(entry):
    """-> (same-net shapes by layer, other-net shapes by layer). A map from the newer dmMap() marks
    the pin's net itself (NET, traced in Virtuoso); for an older map, shapes that touch an OWN shape
    on the same layer are taken as the same net."""
    same = {"M1": [], "M2": []}
    for lay, b, _ in entry["own"]:
        same[lay].append(b)
    rest = list(entry["near"])
    grew = not entry.get("traced")
    while grew:
        grew = False
        for s in list(rest):
            lay, b, _ = s
            if any(touch(b, o) for o in same[lay]):
                same[lay].append(b)
                rest.remove(s)
                grew = True
    other = {"M1": [], "M2": []}
    for lay, b, _ in rest:
        other[lay].append(b)
    return same, other


def pad_box(lay, x, y, o):
    w, h = M1PAD if lay == "M1" else PAD
    if o == "h":
        w, h = h, w
    return (x - w / 2, y - h / 2, x + w / 2, y + h / 2)


def slid(box, o, sh):
    """Pad box moved by sh along its long side (y for 'v', x for 'h')."""
    return (box[0], box[1] + sh, box[2], box[3] + sh) if o == "v" else (box[0] + sh, box[1], box[2] + sh, box[3])


def problems(entry, x, y, o1, o, top, bridge=None, sh=0.0):
    """Other-net shapes too close to the pads (and the M1 bridge) at via point (x, y), master coordinates."""
    same, other = split(entry)
    out = []
    for lay, ori in (("M1", o1), ("M2", o)):
        if lay == "M2" and top < 2:
            continue
        pb = pad_box(lay, x, y, ori)
        if lay == "M2":
            pb = slid(pb, ori, sh)
        boxes = [pb] + ([bridge] if lay == "M1" and bridge else [])
        for p in boxes:
            for b in other[lay]:
                d = gap(p, b)
                if d < SP[lay] + MARGIN - 1e-9:
                    out.append((lay, round(d, 3), b))
    return out


def bridge_to_own(entry, x, y, o1):
    """M1 piece joining the pad at (x, y) to the pin's own M1: None if the pad already touches it,
    False if no straight bridge of width >= 0.09 fits, else the bridge box (it reaches the via centre)."""
    same, _ = split(entry)
    p = pad_box("M1", x, y, o1)
    if any(touch(p, s) for s in same["M1"]):
        return None
    best = False
    for s in same["M1"]:
        y1, y2 = max(p[1], s[1]), min(p[3], s[3])
        if y2 - y1 >= 0.09 - 1e-9:                      # side by side: horizontal bridge
            br = (min(x, s[2]), y1, max(x, s[0]), y2)
        else:
            x1, x2 = max(p[0], s[0]), min(p[2], s[2])
            if x2 - x1 < 0.09 - 1e-9:
                continue
            br = (x1, min(y, s[3]), x2, max(y, s[1]))  # one above the other: vertical bridge
        ln = max(br[2] - br[0], br[3] - br[1])
        if best is False or ln < best[0]:
            best = (ln, tuple(round(v, 4) for v in br))
    return best if best is False else best[1]


def search(entry, o1, o, top):
    """Cheapest via point -> (cost, dx, dy, o1, o, bridge) with no problem; tries both pad
    orientations and, where the pad does not reach the pin's own M1, a straight M1 bridge."""
    px, py = entry["pt"]
    n = int(SEARCH / GRID)
    best = None
    for i in range(-n, n + 1):
        for j in range(-n, n + 1):
            dx, dy = i * GRID, j * GRID
            d = (dx * dx + dy * dy) ** 0.5
            if d > SEARCH or (best and d >= best[0]):
                continue
            x, y = px + dx, py + dy
            for a in (o1, "h" if o1 == "v" else "v"):
                br = bridge_to_own(entry, x, y, a)
                if br is False:
                    continue
                cost = d + (3 * max(br[2] - br[0], br[3] - br[1]) if br else 0)
                if best and cost >= best[0]:
                    continue
                done = False
                for b in (o, "h" if o == "v" else "v"):
                    for k in sorted(range(-int(M2_SLIDE / GRID), int(M2_SLIDE / GRID) + 1), key=abs):
                        sh = round(k * GRID, 3)
                        if top < 2 and sh:
                            break
                        if not problems(entry, x, y, a, b, top, br, sh):
                            best = (cost + abs(sh), round(dx, 3), round(dy, 3), a, b, br, sh)
                            done = True
                            break
                    if done:
                        break
    return best


# ---------------------------------------------------------------- M1 patch design (12/09)
# The first DRC of domem_macro (12/09) flagged every fixed-size M1 pad: a 0.10 pad on a 0.09 pin
# line leaves 5-45 nm steps (short-edge rule) and narrow notches (M1 space). Now each landing gets an
# M1 patch built from the pin's own metal: every patch edge is flush with an edge of that metal or at
# least MIN_EDGE away from it, and a 5 nm raster of the merged metal must show no new edge shorter
# than MIN_EDGE and no new gap narrower than the M1 space (+ margin). The deck values are not used;
# MIN_EDGE is a guess with margin from the DRC result locations.
MIN_EDGE = 0.10
ENC2 = 0.04            # VIA1 enclosure on two opposite sides (0 on the other two)
WIN = 0.6              # raster window half size around the pin (um)


def _raster(boxes, w0, n):
    import numpy as np
    a = np.zeros((n, n), dtype=bool)
    for b in boxes:
        i0, i1 = round((b[0] - w0[0]) / GRID), round((b[2] - w0[0]) / GRID)
        j0, j1 = round((b[1] - w0[1]) / GRID), round((b[3] - w0[1]) / GRID)
        i0, j0, i1, j1 = max(i0, 0), max(j0, 0), min(i1, n), min(j1, n)
        if i1 > i0 and j1 > j0:
            a[j0:j1, i0:i1] = True
    return a


def _features(a, min_edge_px, min_gap_px):
    """Short edges and narrow gaps of a raster (rows = y). Features touching the window border are
    ignored. Returns a set of tuples, comparable between two rasters of the same window."""
    import numpy as np
    n = a.shape[0]
    out = set()
    for axis, arr in ((0, a), (1, a.T)):
        d = arr[1:].astype(np.int8) - arr[:-1].astype(np.int8)        # boundary between line k and k+1
        for k in range(d.shape[0]):
            row = d[k]
            nz = np.flatnonzero(row)
            if nz.size == 0:
                continue
            start = nz[0]
            for idx in range(1, nz.size + 1):
                end_run = idx == nz.size or nz[idx] != nz[idx - 1] + 1 or row[nz[idx]] != row[nz[idx - 1]]
                if end_run:
                    s0, s1 = start, nz[idx - 1] + 1
                    if s1 - s0 < min_edge_px and s0 > 0 and s1 < n:
                        out.add(("edge", axis, k, s0, s1, int(row[s0])))
                    if idx < nz.size:
                        start = nz[idx]
        for k in range(arr.shape[0]):                                 # gaps along each line
            line = arr[k]
            m = np.flatnonzero(line)
            if m.size < 2:
                continue
            g = np.diff(m) - 1
            for t in np.flatnonzero((g > 0) & (g < min_gap_px)):
                out.add(("gap", axis, k, int(m[t]), int(m[t + 1])))
    return out


def design(entry, o, top):
    """M1 patch + VIA1 point (+ M2 pad) for one landing, master coordinates.
    -> (cost, dx, dy, patch, o2, slide, min_edge) or None."""
    if entry.get("key") in FORCE_M2:
        return on_m2_clear(entry, top)
    same, other = split(entry)
    px, py = entry["pt"]
    S, O1, O2 = same["M1"], other["M1"], other["M2"]
    n = int(round(2 * WIN / GRID))
    w0 = (round(px / GRID) * GRID - WIN, round(py / GRID) * GRID - WIN)
    base_all = S + O1
    win = entry.get("win", MAP_WIN)
    search = SEARCH if win <= MAP_WIN + 1e-9 else win - 0.15
    known = (px - win + 0.10, py - win + 0.10, px + win - 0.10, py + win - 0.10)   # map shows all metal here
    near = [b for b in S if gap(b, (px, py, px, py)) < search + 0.05]
    xs, ys = set(), set()
    for b in near:
        for e in (b[0], b[2]):
            for off in (0.0, -0.10, 0.10, -0.15, 0.15, -0.19, 0.19, -0.20, 0.20):
                xs.add(round((e + off) / GRID) * GRID)
        for e in (b[1], b[3]):
            for off in (0.0, -0.10, 0.10, -0.15, 0.15, -0.19, 0.19, -0.20, 0.20):
                ys.add(round((e + off) / GRID) * GRID)
    xs = sorted(v for v in xs if abs(v - px) <= search + 0.15)
    ys = sorted(v for v in ys if abs(v - py) <= search + 0.15)
    # patch edges across a long line need no alignment: free positions every 25 nm too
    free = [k * 0.025 for k in range(-12, 13)]
    widths = (0.10, 0.19, 0.20, 0.25, 0.29)

    def pairs(edges, c):
        out = set()
        for e in edges:
            for w in widths:
                out.add((round(e, 4), round(e + w, 4)))
                out.add((round(e - w, 4), round(e, 4)))
        for a in edges:
            for b in edges:
                if 0.10 - 1e-9 <= b - a <= 0.30 + 1e-9:
                    out.add((round(a, 4), round(b, 4)))
        for f in free:
            for w in widths:
                a = round((c + f) / GRID) * GRID
                out.add((round(a, 4), round(a + w, 4)))
        return out

    # other-net spacing: the rule + margin, or no worse than the pin's metal already is
    def allowed(b):
        return min(SP["M1"] + MARGIN, min((gap(s_, b) for s_ in S), default=9.0))
    lim = [(b, allowed(b) - 1e-9) for b in O1]
    # VIA1 cuts already in the cell (any net): a new cut must not touch or crowd one (two touching
    # cuts merge into one wide cut: VIA1.W.1)
    cell_cuts = cell_vias(entry)
    cands = []
    for x0, x1 in pairs(xs, px):
        w = x1 - x0
        for y0, y1 in pairs(ys, py):
            if True:
                if True:
                    h = y1 - y0
                    if max(w, h) < 0.10 + 2 * ENC2 - 1e-9:
                        continue
                    p = (x0, y0, x1, y1)
                    if not any(min(p[2], s[2]) - max(p[0], s[0]) > 1e-9 and min(p[3], s[3]) - max(p[1], s[1]) > 1e-9
                               for s in S):
                        continue                       # must overlap the pin's own metal
                    cx = round(((x0 + x1) / 2) / GRID) * GRID
                    cy = round(((y0 + y1) / 2) / GRID) * GRID
                    c = (cx - CUT / 2, cy - CUT / 2, cx + CUT / 2, cy + CUT / 2)
                    ex = min(c[0] - x0, x1 - c[2])
                    ey = min(c[1] - y0, y1 - c[3])
                    if min(ex, ey) < -1e-9 or max(ex, ey) < ENC2 - 1e-9:
                        continue
                    d = ((cx - px) ** 2 + (cy - py) ** 2) ** 0.5
                    if d > search:
                        continue
                    if p[0] < known[0] or p[1] < known[1] or p[2] > known[2] or p[3] > known[3]:
                        continue
                    if any(gap(p, b) < l for b, l in lim):
                        continue
                    if any(gap(c, v) < VIA_SP + MARGIN - 1e-9 for v in cell_cuts):
                        continue
                    aligned = sum(1 for v in (x0, x1) if any(abs(v - e) < 1e-6 for e in xs)) + \
                        sum(1 for v in (y0, y1) if any(abs(v - e) < 1e-6 for e in ys))
                    cands.append((d + 2 * w * h + 0.03 * (4 - aligned), cx, cy, p))
    cands.sort()
    for min_edge in (MIN_EDGE, 0.09):
        ep, gp = int(round(min_edge / GRID)), int(round((SP["M1"] + MARGIN) / GRID))
        for cost, cx, cy, p in cands:
            o2, sh = o, 0.0
            if top >= 2:
                ok = False
                for b2 in (o, "h" if o == "v" else "v"):
                    for k in sorted(range(-int(M2_SLIDE / GRID), int(M2_SLIDE / GRID) + 1), key=abs):
                        shk = round(k * GRID, 3)
                        pb = slid(pad_box("M2", cx, cy, b2), b2, shk)
                        if pb[0] >= known[0] and pb[1] >= known[1] and pb[2] <= known[2] and pb[3] <= known[3] \
                                and all(gap(pb, b) >= SP["M2"] + MARGIN - 1e-9 for b in O2):
                            o2, sh, ok = b2, shk, True
                            break
                    if ok:
                        break
                if not ok:
                    continue
            # raster only around the patch (0.25 um margin): what the patch can change
            sw0 = (round((p[0] - 0.25) / GRID) * GRID, round((p[1] - 0.25) / GRID) * GRID)
            sn = int(round((max(p[2] - p[0], p[3] - p[1]) + 0.5) / GRID)) + 2
            if _features(_raster(base_all + [p], sw0, sn), ep, gp) - _features(_raster(base_all, sw0, sn), ep, gp):
                continue
            return (cost, round(cx - px, 3), round(cy - py, 3), tuple(round(v, 4) for v in p), o2, sh, min_edge)
    return on_m2(entry, top)


VIA_SP = 0.10          # VIA1 to VIA1 space (assumed, like the other generic rules)


def cell_vias(entry):
    """VIA1 cuts of the cell in the map window: each 'via M2_M1' box less its enclosure (up to 0.04 a
    side). A multi-cut via (weight_line_buffer VSS: 0.18 x 0.42, two cuts) then covers all its cuts;
    taking only the centre missed one (VIA1.W.1, DAMEM DRC 12/09)."""
    out = set()
    for kind in ("own", "near"):
        for lay, b, desc in entry[kind]:
            if lay == "M1" and "M2_M1" in desc:
                ex = min(0.04, max(0.0, (b[2] - b[0] - CUT) / 2))
                ey = min(0.04, max(0.0, (b[3] - b[1] - CUT) / 2))
                out.add(tuple(round(v, 4) for v in (b[0] + ex, b[1] + ey, b[2] - ex, b[3] - ey)))
    return sorted(out)


def on_m2(entry, top):
    """No clean M1 patch: VIA2 straight onto an M2 line of the pin's own net (traced map only), no
    M1, no VIA1, no M2 pad. -> (cost, dx, dy, None, 'v', 0.0, 0.0) or None."""
    if top < 2 or not entry.get("traced"):
        return None
    same, other = split(entry)
    px, py = entry["pt"]
    best = None
    for b in same["M2"]:
        w, h = b[2] - b[0], b[3] - b[1]
        if min(w, h) < CUT - 1e-9:
            continue
        # cut inside the line, >= 0.04 from its ends along the long side
        if h >= w:
            cx = round(((b[0] + b[2]) / 2) / GRID) * GRID
            lo, hi = b[1] + CUT / 2 + ENC2, b[3] - CUT / 2 - ENC2
            pts = [(cx, round(v / GRID) * GRID) for v in (py, lo, hi, (lo + hi) / 2)]
        else:
            cy = round(((b[1] + b[3]) / 2) / GRID) * GRID
            lo, hi = b[0] + CUT / 2 + ENC2, b[2] - CUT / 2 - ENC2
            pts = [(round(v / GRID) * GRID, cy) for v in (px, lo, hi, (lo + hi) / 2)]
        lo, hi = round(lo, 4), round(hi, 4)
        if hi < lo - 1e-9:
            continue
        for x, y in pts:
            x = min(max(x, b[0] + CUT / 2), b[2] - CUT / 2)
            y = min(max(y, b[1] + CUT / 2), b[3] - CUT / 2)
            if h >= w:
                y = min(max(y, lo), hi)
            else:
                x = min(max(x, lo), hi)
            d = ((x - px) ** 2 + (y - py) ** 2) ** 0.5
            if d <= max(0.6, entry.get("win", MAP_WIN) - 0.15) and (best is None or d < best[0]):
                best = (d, round(x - px, 3), round(y - py, 3), None, "v", 0.0, 0.0)
    return best



def on_m2_clear(entry, top):
    """VIA2 on an M2 line of the pin's own net (no via bBoxes), every 0.05 along it, at least VIA_SP
    from every VIA1 cut of the cell; the point nearest the pin. -> as on_m2, or None."""
    if top < 2:
        return None
    same, other = split(entry)
    px, py = entry["pt"]
    vias = cell_vias(entry)
    lines = [b for lay, b, desc in entry["own"] if lay == "M2" and "via" not in desc]
    best = None
    for b in lines:
        w, h = b[2] - b[0], b[3] - b[1]
        if min(w, h) < CUT - 1e-9:
            continue
        vert = h >= w
        lo = (b[1] if vert else b[0]) + CUT / 2 + ENC2
        hi = (b[3] if vert else b[2]) - CUT / 2 - ENC2
        c = round(((b[0] + b[2]) / 2 if vert else (b[1] + b[3]) / 2) / GRID) * GRID
        k = 0
        while lo + 0.05 * k <= hi + 1e-9:
            v = round((lo + 0.05 * k) / GRID) * GRID
            k += 1
            x, y = (c, v) if vert else (v, c)
            cut = (x - CUT / 2, y - CUT / 2, x + CUT / 2, y + CUT / 2)
            if any(gap(cut, cv) < VIA_SP - 1e-9 for cv in vias):
                continue
            d = ((x - px) ** 2 + (y - py) ** 2) ** 0.5
            if d <= max(0.6, entry.get("win", MAP_WIN) - 0.15) and (best is None or d < best[0]):
                best = (d, round(x - px, 3), round(y - py, 3), None, "v", 0.0, 0.0)
    return best


CUT = 0.10


def landing_offsets(specs, path=MAP, verbose=False):
    """specs: iterable of (cell, pin, o1, o, top), orientations in master coordinates.
    -> {spec: (dx, dy, m1_patch, o2, m2_slide)} for every landing found in the map (master
    coordinates): the via moves by (dx, dy), M1 is the patch, the M2 pad has orientation o2 and
    slides by m2_slide along its long side. path may be a list of maps (the first one that has a
    cell / pin wins): the entries are in master coordinates, so any macro's map fits any macro."""
    m = {}
    for one in (path if isinstance(path, (list, tuple)) else [path]):
        for k, v in parse_map(one).items():
            m.setdefault(k, v)
    fixes, report = {}, []
    for spec in sorted(set(specs)):
        cell, pin, o1, o, top = spec
        tag = f"{cell:13s} {pin:6s} (up to M{top})"
        e = m.get((cell, pin))
        if e is None:
            report.append(f"{tag} not in map: default pads")
            continue
        b = design(e, o, top)
        if b is None:
            report.append(f"{tag} PROBLEM: no clean M1 patch found; default pads kept")
            continue
        fixes[spec] = (b[1], b[2], b[3], b[4], b[5])
        if b[3] is None:
            report.append(f"{tag} VIA2 on the cell's own M2 of this net, at ({b[1]:+.3f}, {b[2]:+.3f}) from the pin")
            continue
        report.append(f"{tag} via ({b[1]:+.3f}, {b[2]:+.3f}), M1 patch {b[3]}, M2 pad {b[4]}"
                      + (f" slid {b[5]:+.3f}" if b[5] else "") + (f"  (min edge relaxed to {b[6]})" if 0 < b[6] < MIN_EDGE else ""))
    if verbose:
        print("\n".join(report))
    return fixes


if __name__ == "__main__":
    import sys
    sys.path.insert(0, str(Path(__file__).parent))
    import domem_macro_gen as dg
    g = dg.build(dg.parse_probe(dg.PROBE), fixes={})
    landing_offsets(g.specs, verbose=True)
