#!/usr/bin/env python3
"""gds_probe.py - what Calibre really checks: the array placement and the M2 / M3 at one spot of a
GDS file (the layout file Calibre Interactive exported, e.g. weight_sram_macro.calibre.db).

Weight SRAM macro, 12/10: Virtuoso (wsEdge, wsCellDump) has XWS_ARR and its fbc8t mosaic at (0, 0)
and no gap at the array's right edge, but Calibre reports 95 M3.S.1 there, exactly as if the fbc8t
tiles sat 0.35 um higher. This reads the GDS itself and prints:
  - the GDS units and every structure whose name contains 'fbc8t' or 'weight_sram' (a renamed copy
    such as fbc8t_1 points to two different fbc8t in one export);
  - every placement of weight_sram_array and of fbc8t (SREF / AREF: origin, rows x columns, pitch,
    rotation, mirror);
  - the extent of fbc8t's own M2 / M3 (cell coordinates: 0 .. 3.325 x 0 .. 2.68 expected);
  - every M2 / M3 shape, flattened to top-cell coordinates, inside a window (default: the array's
    right edge, rows 0 and 1).
M2 and M3 are found by their GDS layer numbers, taken from two shapes the generator draws in the top
cell (the WL<0> line and the BL<0> extension), so no layer map is needed. Only M2 / M3 are printed:
nothing from the transistor (PDK) cells.

    python3 gds_probe.py [layout file | directory] [report.txt] [--top weight_sram_macro] [--window x1 y1 x2 y2]

A directory (default: the current one) is searched for weight_sram_macro.calibre.db, then the newest
*.calibre.db / *.gds (also one level down): give the Calibre DRC run directory, where
weight_sram_macro.drc.results is. With a second argument the report goes to that file.
"""
import math
import struct
import sys
from collections import defaultdict

REC = {0x00: "HEADER", 0x01: "BGNLIB", 0x02: "LIBNAME", 0x03: "UNITS", 0x04: "ENDLIB", 0x05: "BGNSTR",
       0x06: "STRNAME", 0x07: "ENDSTR", 0x08: "BOUNDARY", 0x09: "PATH", 0x0A: "SREF", 0x0B: "AREF",
       0x0C: "TEXT", 0x0D: "LAYER", 0x0E: "DATATYPE", 0x0F: "WIDTH", 0x10: "XY", 0x11: "ENDEL",
       0x12: "SNAME", 0x13: "COLROW", 0x15: "NODE", 0x16: "TEXTTYPE", 0x19: "STRING", 0x1A: "STRANS",
       0x1B: "MAG", 0x1C: "ANGLE", 0x21: "PATHTYPE", 0x2D: "BOX", 0x2E: "BOXTYPE", 0x30: "BGNEXTN",
       0x31: "ENDEXTN"}
# shapes the generator draws in the top cell (weight_sram_macro_gen.py): layer finder
KNOWN = {"M3": (53.1, 2.05, 56.13, 2.15), "M2": (0.60, -1.1, 0.70, 0.1)}


def real8(b):
    if not any(b):
        return 0.0
    sign = -1.0 if b[0] & 0x80 else 1.0
    exp = (b[0] & 0x7F) - 64
    mant = int.from_bytes(b[1:8], "big") / float(1 << 56)
    return sign * mant * 16.0 ** exp


def records(data):
    i, n = 0, len(data)
    while i + 4 <= n:
        ln, rt, dt = struct.unpack(">HBB", data[i:i + 4])
        if ln < 4:
            break
        body = data[i + 4:i + ln]
        if dt == 2:
            val = list(struct.unpack(f">{len(body) // 2}h", body))
        elif dt == 3:
            val = list(struct.unpack(f">{len(body) // 4}i", body))
        elif dt == 5:
            val = [real8(body[k:k + 8]) for k in range(0, len(body), 8)]
        elif dt == 6:
            val = body.rstrip(b"\0").decode("ascii", "replace")
        elif dt == 1:
            val = struct.unpack(">H", body)[0]
        else:
            val = None
        yield REC.get(rt, f"0x{rt:02x}"), val
        i += ln


def parse(path):
    data = open(path, "rb").read()
    if data[:13] == b"%SEMI-OASIS\r\n":
        raise SystemExit(f"{path} is OASIS, not GDS: export GDS in Calibre Interactive (Inputs: Format GDSII)")
    structs, names, um = {}, [], 1e-3
    cur = el = None
    for rt, v in records(data):
        if rt == "UNITS":
            um = v[1] / 1e-6                      # metres per database unit -> um
        elif rt == "BGNSTR":
            cur = {"shapes": [], "refs": []}
        elif rt == "STRNAME":
            names.append(v)
            structs[v] = cur
        elif rt in ("BOUNDARY", "PATH", "BOX", "SREF", "AREF", "TEXT", "NODE"):
            el = {"kind": rt, "layer": None, "dt": 0, "w": 0, "pt": 0, "bx": 0, "ex": 0, "strans": 0,
                  "mag": 1.0, "angle": 0.0, "colrow": None, "sname": None, "xy": []}
        elif el is not None and rt in ("LAYER", "DATATYPE", "TEXTTYPE", "BOXTYPE", "WIDTH", "PATHTYPE",
                                       "BGNEXTN", "ENDEXTN", "XY", "SNAME", "COLROW", "STRANS", "MAG", "ANGLE"):
            key = {"LAYER": "layer", "DATATYPE": "dt", "TEXTTYPE": "dt", "BOXTYPE": "dt", "WIDTH": "w",
                   "PATHTYPE": "pt", "BGNEXTN": "bx", "ENDEXTN": "ex", "XY": "xy", "SNAME": "sname",
                   "COLROW": "colrow", "STRANS": "strans", "MAG": "mag", "ANGLE": "angle"}[rt]
            el[key] = v[0] if isinstance(v, list) and key not in ("xy", "colrow") else v
        elif rt == "ENDEL" and el is not None:
            pts = [(el["xy"][k] * um, el["xy"][k + 1] * um) for k in range(0, len(el["xy"]), 2)]
            if el["kind"] in ("SREF", "AREF"):
                cur["refs"].append(dict(el, pts=pts))
            elif el["kind"] in ("BOUNDARY", "BOX"):
                cur["shapes"].append(((el["layer"], el["dt"]), bbox(pts), len(pts)))
            elif el["kind"] == "PATH":
                for b in path_boxes(pts, abs(el["w"]) * um, el["pt"], el["bx"] * um, el["ex"] * um):
                    cur["shapes"].append(((el["layer"], el["dt"]), b, 0))
            el = None
    return structs, names, um


def bbox(pts):
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    return (min(xs), min(ys), max(xs), max(ys))


def path_boxes(pts, w, pt, bx, ex):
    out, h = [], w / 2
    for k in range(len(pts) - 1):
        (x1, y1), (x2, y2) = pts[k], pts[k + 1]
        e1 = h if pt == 2 else (bx if pt == 4 and k == 0 else 0.0)
        e2 = h if pt == 2 else (ex if pt == 4 and k == len(pts) - 2 else 0.0)
        if abs(y1 - y2) < 1e-9:                    # horizontal
            lo, hi = (x1 - e1, x2 + e2) if x2 >= x1 else (x2 - e2, x1 + e1)
            out.append((lo, y1 - h, hi, y1 + h))
        elif abs(x1 - x2) < 1e-9:                  # vertical
            lo, hi = (y1 - e1, y2 + e2) if y2 >= y1 else (y2 - e2, y1 + e1)
            out.append((x1 - h, lo, x1 + h, hi))
        else:                                      # diagonal: its bounding box
            out.append((min(x1, x2) - h, min(y1, y2) - h, max(x1, x2) + h, max(y1, y2) + h))
    return out


def ref_tf(r):
    """2x2 matrix of a reference: mirror about x (STRANS bit 15), magnify, rotate."""
    m = r["mag"] or 1.0
    a = math.radians(r["angle"] or 0.0)
    c, s = round(math.cos(a), 12), round(math.sin(a), 12)
    f = -1.0 if (r["strans"] or 0) & 0x8000 else 1.0
    return (m * c, -m * s * f, m * s, m * c * f)


def placements(r):
    """Origins of every copy of a reference (an AREF has rows x columns)."""
    if r["kind"] == "SREF":
        return [r["pts"][0]]
    cols, rows = r["colrow"]
    (ox, oy), (cx, cy), (rx, ry) = r["pts"][:3]
    du = ((cx - ox) / cols, (cy - oy) / cols)
    dv = ((rx - ox) / rows, (ry - oy) / rows)
    return [(ox + i * du[0] + j * dv[0], oy + i * du[1] + j * dv[1]) for j in range(rows) for i in range(cols)]


def apply(t, p):
    a, b, c, d, tx, ty = t
    return (a * p[0] + b * p[1] + tx, c * p[0] + d * p[1] + ty)


def tbox(t, b):
    pts = [apply(t, (b[0], b[1])), apply(t, (b[2], b[1])), apply(t, (b[0], b[3])), apply(t, (b[2], b[3]))]
    return bbox(pts)


def compose(p, m, o):
    """p(m(x) + o): parent transform p after a reference with matrix m and origin o."""
    a, b, c, d, tx, ty = p
    m0, m1, m2, m3 = m
    return (a * m0 + b * m2, a * m1 + b * m3, c * m0 + d * m2, c * m1 + d * m3,
            a * o[0] + b * o[1] + tx, c * o[0] + d * o[1] + ty)


def main():
    import glob
    import os
    args, pos, top, win, k = sys.argv[1:], [], "weight_sram_macro", (52.7, 0.9, 53.6, 3.3), 0
    while k < len(args):
        if args[k] == "--top":
            top, k = args[k + 1], k + 2
        elif args[k] == "--window":
            win, k = tuple(float(v) for v in args[k + 1:k + 5]), k + 5
        else:
            pos, k = pos + [args[k]], k + 1
    src = pos[0] if pos else "."
    if os.path.isdir(src):
        # a directory (the Calibre DRC run directory): the layout Calibre Interactive exported there
        cands = [os.path.join(src, f) for f in (f"{top}.calibre.db", f"{top}.gds")
                 if os.path.isfile(os.path.join(src, f))]
        for pat in ("*.calibre.db", "*.gds", "*/*.calibre.db", "*/*.gds"):
            cands += sorted(glob.glob(os.path.join(src, pat)), key=os.path.getmtime, reverse=True)
        if not cands:
            raise SystemExit(f"no {top}.calibre.db / *.gds in {src}: give the directory Calibre DRC ran in "
                             f"(where {top}.drc.results is), or the layout file itself\n" + __doc__)
        src = cands[0]
    if len(pos) > 1:                               # second argument: write the report there
        sys.stdout = open(pos[1], "w")
    print(f"(layout file {src})")
    path = src
    structs, names, um = parse(path)
    print(f"{path}: {len(names)} structures, 1 database unit = {um * 1000:g} nm")
    dup = sorted(n for n in set(names) if names.count(n) > 1)
    if dup:
        print(f"  structure names defined more than once: {dup}")
    print("  structures named like fbc8t / weight_sram: "
          + ", ".join(n for n in names if "fbc8t" in n or "weight_sram" in n))
    if top not in structs:
        raise SystemExit(f"no structure {top}; top-level candidates: "
                         + ", ".join(n for n in names if n not in {r['sname'] for s in structs.values() for r in s['refs']}))

    # M2 / M3 layer numbers from the generator's own shapes in the top cell
    lay = {}
    for nm, kb in KNOWN.items():
        for ld, b, _ in structs[top]["shapes"]:
            if all(abs(b[k] - kb[k]) < 0.002 for k in range(4)):
                lay[nm] = ld
                break
    if len(lay) < 2:
        raise SystemExit(f"could not find the generator's WL<0> (M3) / BL<0> (M2) shapes in {top}: found {lay}")
    want = {v: k for k, v in lay.items()}
    print(f"  M3 = GDS {lay['M3'][0]};{lay['M3'][1]}, M2 = GDS {lay['M2'][0]};{lay['M2'][1]} (from {top}'s own shapes)")

    # placements of the array and its cell
    for parent, s in structs.items():
        for r in s["refs"]:
            if r["sname"] and ("fbc8t" in r["sname"] or "weight_sram_array" in r["sname"]):
                m = ref_tf(r)
                extra = ""
                if r["kind"] == "AREF":
                    cols, rows = r["colrow"]
                    (ox, oy), (cx, cy), (rx, ry) = r["pts"][:3]
                    extra = (f" {rows} rows x {cols} columns, column step ({(cx - ox) / cols:.4f}, {(cy - oy) / cols:.4f})"
                             f" row step ({(rx - ox) / rows:.4f}, {(ry - oy) / rows:.4f})")
                print(f"  {parent} -> {r['sname']}: {r['kind']} at ({r['pts'][0][0]:.4f}, {r['pts'][0][1]:.4f})"
                      f" angle {r['angle'] or 0:g} mirror {'yes' if (r['strans'] or 0) & 0x8000 else 'no'}{extra}"
                      + ("" if m == (1.0, 0.0, 0.0, 1.0) else f" matrix {m}"))
    for n in names:
        if "fbc8t" in n:
            own = [b for ld, b, _ in structs[n]["shapes"] if ld in want]
            if own:
                print(f"  {n}: own M2 / M3 extent ({min(b[0] for b in own):.4f}, {min(b[1] for b in own):.4f})"
                      f" - ({max(b[2] for b in own):.4f}, {max(b[3] for b in own):.4f})")

    # bounding boxes on M2 / M3 (for pruning), then the window, flattened
    memo = {}

    def sbox(n):
        if n in memo:
            return memo[n]
        memo[n] = None
        s = structs.get(n)
        bs = [b for ld, b, _ in s["shapes"] if ld in want] if s else []
        for r in (s["refs"] if s else []):
            cb = sbox(r["sname"])
            if cb is None:
                continue
            m = ref_tf(r)
            for o in (placements(r)[0], placements(r)[-1]) if r["kind"] == "AREF" else placements(r):
                bs.append(tbox(m + o, cb))
            if r["kind"] == "AREF":
                ps = placements(r)
                cols, rows = r["colrow"]
                bs += [tbox(m + ps[cols - 1], cb), tbox(m + ps[-cols], cb)]
        memo[n] = bbox([(b[0], b[1]) for b in bs] + [(b[2], b[3]) for b in bs]) if bs else None
        return memo[n]

    def hit(b):
        return b[0] < win[2] and b[2] > win[0] and b[1] < win[3] and b[3] > win[1]

    found = []

    def walk(n, t, where):
        s = structs.get(n)
        if not s:
            return
        for ld, b, nv in s["shapes"]:
            if ld in want:
                tb = tbox(t, b)
                if hit(tb):
                    found.append((want[ld], tb, where, nv))
        for r in s["refs"]:
            cb = sbox(r["sname"])
            if cb is None:
                continue
            m = ref_tf(r)
            ps = placements(r)
            cols = r["colrow"][0] if r["kind"] == "AREF" else 1
            for k, o in enumerate(ps):
                ct = compose(t, m, o)
                if hit(tbox(ct, cb)):
                    tag = f"{r['sname']}[c{k % cols} r{k // cols}]" if r["kind"] == "AREF" else r["sname"]
                    walk(r["sname"], ct, f"{where}/{tag}")

    walk(top, (1.0, 0.0, 0.0, 1.0, 0.0, 0.0), top)
    print(f"  M2 / M3 in the window x {win[0]}..{win[2]}, y {win[1]}..{win[3]} (top-cell um): {len(found)}")
    for nm, b, where, nv in sorted(found, key=lambda f: (f[0], f[1][1], f[1][0])):
        poly = f"  ({nv}-point polygon, bounding box)" if nv > 5 else ""
        print(f"    {nm} ({b[0]:.4f}, {b[1]:.4f}) - ({b[2]:.4f}, {b[3]:.4f})  {where}{poly}")


if __name__ == "__main__":
    main()
