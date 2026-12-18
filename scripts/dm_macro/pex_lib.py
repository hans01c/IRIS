#!/usr/bin/env python3
"""pex_lib.py -- compare and merge the macro .lib files (our own macros only).

compare: one markdown table per cell: each timing table of each output (value at the middle
         input transition and middle load, and the largest value), the input pin capacitances,
         leakage and area, old -> new with the change in %. This is what goes into
         reports/dm_macro/ (no standard-cell data in it).
    python3 pex_lib.py compare OLD.lib NEW.lib [--cell dm_macro ...] [--title "wc: v8 -> PEX"]

merge:   the .lib for STA: OLD with the named cells replaced by their NEW version. The area of
         OLD is kept (macros_v8_*.lib has the layout sizes). Stops if the pins differ.
    python3 pex_lib.py merge OLD.lib NEW.lib OUT.lib --cell dm_macro [--cell ...]
"""
import argparse
import re
import sys

GROUP = re.compile(r'\s*(?:(\})|([A-Za-z_]\w*)\s*\(([^)]*)\)\s*(\{|;)|([A-Za-z_][\w.]*)\s*:\s*("[^"]*"|[^;{}]*?)\s*;)', re.S)
TABLES = ("cell_rise", "cell_fall", "rise_transition", "fall_transition")


class Group:
    def __init__(self, kind, arg):
        self.kind, self.arg, self.attrs, self.cplx, self.kids = kind, arg.strip().strip('"'), {}, {}, []

    def find(self, kind):
        return [k for k in self.kids if k.kind == kind]


def parse(text):
    """Minimal Liberty parser for the groups make_lib.py writes."""
    text = re.sub(r"/\*.*?\*/", " ", text, flags=re.S).replace("\\\n", " ")
    root = Group("root", "")
    stack, pos = [root], 0
    while True:
        m = GROUP.match(text, pos)
        if not m:
            rest = text[pos:].strip()
            if rest:
                raise SystemExit(f"cannot parse near: {rest[:80]!r}")
            break
        pos = m.end()
        if m.group(1):
            stack.pop()
        elif m.group(2):
            if m.group(4) == "{":
                g = Group(m.group(2), m.group(3))
                stack[-1].kids.append(g)
                stack.append(g)
            else:
                stack[-1].cplx[m.group(2)] = m.group(3)
        else:
            stack[-1].attrs[m.group(5)] = m.group(6).strip().strip('"')
    return root


def cell_span(text, cell):
    m = re.search(r"\bcell\s*\(\s*%s\s*\)\s*\{" % re.escape(cell), text)
    if not m:
        raise SystemExit(f"cell({cell}) not found")
    i, depth = m.end(), 1
    while depth:
        if i >= len(text):
            raise SystemExit(f"cell({cell}): no closing brace")
        depth += {"{": 1, "}": -1}.get(text[i], 0)
        i += 1
    return m.start(), i


def cell_of(text, cell):
    s, e = cell_span(text, cell)
    return parse(text[s:e]).kids[0]


def values(g):
    rows = re.findall(r'"([^"]*)"', g.cplx.get("values", ""))
    return [[float(v) for v in r.split(",")] for r in rows]


def summary(c):
    """{(kind, name, ...): value} for one cell."""
    out = {("area",): float(c.attrs.get("area", "nan"))}
    if "cell_leakage_power" in c.attrs:
        out[("leakage",)] = float(c.attrs["cell_leakage_power"])
    for p in c.find("pin") + c.find("bus"):
        if p.attrs.get("direction") == "input" and "capacitance" in p.attrs:
            out[("cap", p.arg)] = float(p.attrs["capacitance"])
        if p.attrs.get("direction") != "output":
            continue
        timings = [(p.arg, t) for t in p.find("timing")] + [(q.arg, t) for q in p.find("pin") for t in q.find("timing")]
        for pin, t in timings:
            rel = t.attrs.get("related_pin", "?")
            for tab in TABLES:
                for g in t.find(tab):
                    v = values(g)
                    if not v:
                        continue
                    mid = v[len(v) // 2][len(v[0]) // 2]
                    key_mid = ("mid", p.arg, rel, tab)
                    key_max = ("max", p.arg, rel, tab)
                    out[key_mid] = max(out.get(key_mid, mid), mid)        # worst bit of the bus
                    out[key_max] = max(out.get(key_max, max(map(max, v))), max(map(max, v)))
    return out


def label(k):
    if k[0] in ("mid", "max"):
        where = "middle transition and load" if k[0] == "mid" else "largest value"
        return f"{k[1]} {k[3]} from {k[2]} ({where}), ns"
    if k[0] == "cap":
        return f"{k[1]} input capacitance, pF"
    return {"area": "area, um2", "leakage": "leakage (library unit)"}[k[0]]


def compare(a):
    old, new = open(a.old).read(), open(a.new).read()
    cells = a.cell or sorted(set(re.findall(r"\bcell\s*\(\s*(\w+)\s*\)", old)) & set(re.findall(r"\bcell\s*\(\s*(\w+)\s*\)", new)))
    if a.title:
        print(f"### {a.title}\n")
    for cell in cells:
        so, sn = summary(cell_of(old, cell)), summary(cell_of(new, cell))
        print(f"**{cell}**\n\n| Quantity | Old | New | Change |\n|---|---|---|---|")
        order = {"mid": 0, "max": 1, "cap": 2, "leakage": 3, "area": 4}
        for k in sorted(set(so) | set(sn), key=lambda k: (order[k[0]], k[1:])):
            o, n = so.get(k), sn.get(k)
            ch = f"{(n - o) / o * 100:+.1f} %" if o and n is not None else "-"
            fo = f"{o:.6g}" if o is not None else "-"
            fn = f"{n:.6g}" if n is not None else "-"
            print(f"| {label(k)} | {fo} | {fn} | {ch} |")
        print()
    return 0


def pins(c):
    return sorted((p.kind, p.arg, p.attrs.get("direction")) for p in c.find("pin") + c.find("bus"))


def merge(a):
    old, new = open(a.old).read(), open(a.new).read()
    out = old
    for cell in a.cell:
        co, cn = cell_of(old, cell), cell_of(new, cell)
        if pins(co) != pins(cn):
            raise SystemExit(f"{cell}: pins differ\n old {pins(co)}\n new {pins(cn)}")
        s, e = cell_span(new, cell)
        block = new[s:e]
        block, k = re.subn(r"(\barea\s*:\s*)[0-9.eE+-]+", lambda m: m.group(1) + co.attrs["area"], block, count=1)
        if k != 1:
            raise SystemExit(f"{cell}: no area in the new cell")
        s, e = cell_span(out, cell)
        out = out[:s] + block + out[e:]
        print(f"{cell}: replaced (area {co.attrs['area']} kept)")
    m = re.search(r"\blibrary\s*\(\s*(\w+)\s*\)", out)
    if m:
        out = out[:m.start(1)] + m.group(1) + "_pex" + out[m.end(1):]
    head = f"/* {a.out}: {a.old} with {', '.join(a.cell)} from {a.new} (pex_lib.py merge) */\n"
    body = re.sub(r"/\*.*?\*/", " ", out, flags=re.S)
    if body.count("{") != body.count("}"):
        raise SystemExit("merged library: braces do not balance")
    for cell in a.cell:
        cell_of(out, cell)                                         # the new cells still parse
    open(a.out, "w").write(head + out)
    print(f"wrote {a.out}")
    return 0


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("compare")
    p.add_argument("old")
    p.add_argument("new")
    p.add_argument("--cell", action="append", default=[])
    p.add_argument("--title", default="")
    p = sub.add_parser("merge")
    p.add_argument("old")
    p.add_argument("new")
    p.add_argument("out")
    p.add_argument("--cell", action="append", required=True)
    a = ap.parse_args()
    return compare(a) if a.cmd == "compare" else merge(a)


if __name__ == "__main__":
    sys.exit(main())
