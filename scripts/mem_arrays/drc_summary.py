#!/usr/bin/env python3
"""drc_summary.py - shorten a Calibre DRC ASCII results database to: rule name, count, locations.

The rule descriptions from the TSMC deck (the text lines under each rule, which quote rule values)
are dropped on purpose: they are PDK material under NDA. What is kept is our own layout data.

    python3 drc_summary.py <cell>.drc.results [out.txt] [--max 20]

Output, one block per rule that has results:
    RULE <name>  count <n>
      <x1> <y1> <x2> <y2>  [cell <name>]      (bounding box of each result, um, top-cell coordinates
                                               unless a cell is given)
"""
import sys


def boxes_from(vals):
    xs, ys = vals[0::2], vals[1::2]
    return (min(xs), min(ys), max(xs), max(ys))


def parse(path):
    lines = open(path, encoding="utf-8", errors="replace").read().splitlines()
    head = lines[0].split()
    prec = float(head[1]) if len(head) > 1 else 1000.0
    rules, i, n = [], 1, len(lines)
    while i < n:
        name = lines[i].strip()
        i += 1
        if i >= n or not name:
            continue
        counts = lines[i].split()
        i += 1
        try:
            cnt, ntext = int(counts[0]), int(counts[2])
        except (IndexError, ValueError):
            continue
        i += ntext                                   # deck text (rule values): skipped
        res, cell = [], None
        while i < n:
            t = lines[i].split()
            if not t:
                i += 1
                continue
            if t[0] in ("p", "e") and len(t) >= 3 and t[1].isdigit():
                k = int(t[2])
                i += 1
                rcell, xf = None, None
                # optional "CN <cell> c|nc [a b c d tx ty]": coordinates given in that cell's space
                if i < n and lines[i].split()[:1] == ["CN"]:
                    cn = lines[i].split()
                    rcell = cn[1]
                    if len(cn) >= 9 and cn[2] == "c":
                        xf = [float(v) for v in cn[3:9]]
                    i += 1
                vals = []
                got = 0
                while got < k and i < n:
                    parts = lines[i].split()
                    try:
                        nums = [float(v) for v in parts[:4 if t[0] == "e" else 2]]
                    except ValueError:
                        break
                    for a in range(0, len(nums), 2):
                        x, y = nums[a], nums[a + 1]
                        if xf:
                            x, y = xf[0] * x + xf[1] * y + xf[4], xf[2] * x + xf[3] * y + xf[5]
                        vals += [x / prec, y / prec]
                    got += 1
                    i += 1
                if vals:
                    res.append((boxes_from(vals), rcell or cell))
            elif t[0] == "CN":
                cell = t[1]
                i += 1
            elif t[0].isdigit() or t[0].startswith("-") or t[0].startswith("{") or t[0].startswith("("):
                i += 1                               # property / transform lines
            else:
                break                                # next rule
        rules.append((name, cnt, res))
    return rules


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    mx = 20
    if "--max" in sys.argv:
        mx = int(sys.argv[sys.argv.index("--max") + 1])
        args = [a for a in args if a != str(mx)]
    src = args[0]
    out = args[1] if len(args) > 1 else src.rsplit("/", 1)[-1].split(".")[0] + "_drc_summary.txt"
    rules = parse(src)
    hit = [r for r in rules if r[1] > 0]
    with open(out, "w") as f:
        f.write(f"DRC summary of {src.rsplit('/', 1)[-1]}: {len(hit)} rules with results, "
                f"{sum(r[1] for r in hit)} results (deck text removed)\n")
        for name, cnt, res in sorted(hit, key=lambda r: -r[1]):
            f.write(f"\nRULE {name}  count {cnt}\n")
            for b, cell in res[:mx]:
                f.write(f"  {b[0]:.3f} {b[1]:.3f} {b[2]:.3f} {b[3]:.3f}" + (f"  cell {cell}" if cell else "") + "\n")
            if len(res) > mx:
                f.write(f"  ... {len(res) - mx} more\n")
    print(f"wrote {out}: {len(hit)} rules, {sum(r[1] for r in hit)} results")


if __name__ == "__main__":
    main()
