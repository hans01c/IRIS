#!/usr/bin/env python3
"""sta_summary.py - the digital_top corner table (markdown) from sta_corners.tcl's summary.txt.

    python3 sta_summary.py <APR folder>/RPT/sta_corners/summary.txt

Only design-level totals: per analysis view and check, the worst slack and the number of violating
paths among the reported ones (sta_corners.tcl reports up to 500 per view). Nothing about single
standard cells, so the table may go into the repo (CLAUDE.md: design-level totals only).
"""
import sys


def main():
    if len(sys.argv) != 2:
        print(__doc__)
        return 1
    rows = []
    for line in open(sys.argv[1], encoding="utf-8"):
        t = line.split()
        if len(t) == 5 and not line.startswith("#"):
            rows.append(t)
    if not rows:
        print("no rows (did sta_corners.tcl finish?)")
        return 1
    print("| Analysis view | Check | Worst slack (ns) | Violating paths (of reported) |")
    print("|---|---|---|---|")
    for v, chk, worst, nviol, npath in rows:
        print(f"| {v} | {chk} | {worst} | {nviol} of {npath} |")
    bad = [r for r in rows if r[2] not in ("-",) and float(r[2]) < 0]
    print(f"\n{len(bad)} of {len(rows)} view / check pairs have negative slack.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
