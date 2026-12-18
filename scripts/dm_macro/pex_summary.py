#!/usr/bin/env python3
"""pex_summary.py - shorten a Calibre PEX netlist to counts and our own net names.

Kept:    number of devices (M / X lines), resistors and capacitors; total capacitance; the
         capacitance to each port of the top subcircuit (our net names) and the largest nets.
Dropped: everything else (no file paths, no model cards, no device parameters). The netlist itself
         stays on UG: it is raw tool output with paths (CLAUDE.md).

    python3 pex_summary.py <cell>.pex.netlist [<cell>.pex.netlist.pex ...] [--top 15]

Input: SPICE / HSPICE format (Calibre PEX output format HSPICE). The CALIBREVIEW netlist is Calibre's
own format (';' comments, no .subckt) and is not read: it gives "?" and zero R / C.

A node is counted for the net in front of its first ':' (Calibre names a net's pieces
NET:1, NET:2, ...; TO CONFIRM against the first real netlist). Output goes to stdout (markdown).
"""
import re
import sys
from collections import Counter

UNIT = {"a": 1e-18, "f": 1e-15, "p": 1e-12, "n": 1e-9, "u": 1e-6, "m": 1e-3, "k": 1e3, "meg": 1e6, "g": 1e9}
NUM = re.compile(r"^([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)(meg|[afpnumkg])?", re.I)


def value(tok):
    tok = tok.split("=", 1)[-1]
    m = NUM.match(tok)
    if not m:
        return None
    return float(m.group(1)) * UNIT.get((m.group(2) or "").lower(), 1.0)


def net_of(node):
    n = node.split(":", 1)[0]
    return n[2:] if n.lower().startswith("n_") else n


def logical_lines(path):
    """Token lists of the netlist's statements: '+' continuation lines joined, comments skipped."""
    cur = None
    for raw in open(path, encoding="utf-8", errors="replace"):
        line = raw.strip()
        if not line or line.startswith(("*", "$", "//")):
            continue
        if line.startswith("+"):
            if cur is not None:
                cur += " " + line[1:]
            continue
        if cur is not None:
            yield cur.split("$", 1)[0].split()
        cur = line
    if cur is not None:
        yield cur.split("$", 1)[0].split()


def main():
    args = sys.argv[1:]
    top = 15
    if "--top" in args:
        i = args.index("--top")
        top = int(args[i + 1])
        del args[i:i + 2]
    if not args:
        print(__doc__)
        return 1
    dev, res, cap = Counter(), 0, 0
    ctot, rmax = 0.0, 0.0
    cnet = Counter()
    ports, sub = [], None
    for path in args:
        for t in logical_lines(path):
            if not t:
                continue
            k = t[0][0].upper()
            if t[0].lower() == ".subckt" and sub is None:
                sub = t[1] if len(t) > 1 else "?"
                ports = [p for p in t[2:] if "=" not in p]
            elif k in "MX" and len(t) > 2:
                dev[k] += 1
            elif k == "R" and len(t) >= 4:
                res += 1
                v = value(t[3])
                if v is not None:
                    rmax = max(rmax, v)
            elif k == "C" and len(t) >= 4:
                cap += 1
                v = value(t[3])
                if v is not None:
                    ctot += v
                    for node in t[1:3]:
                        if node not in ("0", "gnd!"):
                            cnet[net_of(node)] += v
    print(f"# PEX summary: {sub or '?'}\n")
    print("| Item | Value |\n|---|---|")
    print(f"| Devices (M lines / X lines) | {dev['M']} / {dev['X']} |")
    print(f"| Resistors | {res} (largest {rmax:.1f} ohm) |")
    print(f"| Capacitors | {cap} (total {ctot * 1e15:.1f} fF) |")
    if ports:
        print("\n| Port | C (fF) |\n|---|---|")
        for p in ports:
            print(f"| {p} | {cnet.get(p, 0.0) * 1e15:.2f} |")
    print(f"\n| Net (largest {top}) | C (fF) |\n|---|---|")
    for n, v in cnet.most_common(top):
        print(f"| {n} | {v * 1e15:.2f} |")
    return 0


if __name__ == "__main__":
    sys.exit(main())
