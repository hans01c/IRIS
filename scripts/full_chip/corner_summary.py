#!/usr/bin/env python3
"""corner_summary.py - one markdown table from the per-corner simulator logs of corner_ocean.py.

    python3 corner_summary.py <folder with <corner>.log files> [--csv measures.csv]

Per corner: the result line of our testbench drivers ("AMS PASS" / "AMS FAIL: <n> errors", see
tb/full_chip_ams/ams/chip_host_driver.v), the number of FAIL / ERROR lines, and whether the run
finished. With --csv, measurements exported from ADE (columns: corner, then one column per
measurement) are added. Paths in the kept lines are replaced by <path>; nothing else from the log
is printed. The logs themselves stay on UG (raw tool output, CLAUDE.md).
"""
import csv
import re
import sys
from pathlib import Path

PATH = re.compile(r"(~|\.{0,2})?(/[\w.\-+~$]+){2,}/?")
RESULT = re.compile(r"AMS (PASS|FAIL)\b.*")


def scan(path):
    res, fails, errs, done = "-", 0, 0, False
    for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
        m = RESULT.search(line)
        if m:
            res = PATH.sub("<path>", m.group(0).strip())[:110]
        if re.search(r"\bFAIL\b", line) and "AMS FAIL" not in line:
            fails += 1
        if re.search(r"\bERROR\b", line):
            errs += 1
        if re.search(r"(completes with 0 errors|finished|\$finish|Simulation complete)", line, re.I):
            done = True
    return res, fails, errs, done


def main():
    args = sys.argv[1:]
    meas = {}
    if "--csv" in args:
        i = args.index("--csv")
        with open(args[i + 1], encoding="utf-8") as f:
            rows = list(csv.reader(f))
        head = rows[0][1:]
        for r in rows[1:]:
            meas[r[0]] = dict(zip(head, r[1:]))
        del args[i:i + 2]
    if not args:
        print(__doc__)
        return 1
    logs = sorted(Path(args[0]).glob("*.log"))
    if not logs:
        print(f"no .log files in {args[0]}")
        return 1
    mcols = sorted({k for v in meas.values() for k in v})
    print("| Corner | Result | FAIL lines | ERROR lines | Finished |" + "".join(f" {c} |" for c in mcols))
    print("|---|---|---|---|---|" + "---|" * len(mcols))
    for p in logs:
        res, fails, errs, done = scan(p)
        extra = "".join(f" {meas.get(p.stem, {}).get(c, '-')} |" for c in mcols)
        print(f"| {p.stem} | {res} | {fails} | {errs} | {'yes' if done else 'no'} |{extra}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
