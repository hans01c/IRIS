#!/usr/bin/env python3
"""check_netlist.py -- checks on the digital-top netlist before APR. Read-only.

Usage: python3 check_netlist.py <netlist.v> [macro_bb.v]

Checks (each line says OK or PROBLEM):
  1. the three macro modules are not defined in the netlist (APR must take
     them from LEF), and each is instantiated exactly once;
  2. every macro pin from macro_bb.v is connected, to a non-empty net;
  3. the five block instances are still there (hierarchy kept);
  4. no assign statements (APR and LVS want one driver per net, no aliases);
  5. names that differ only in case inside one module (Calibre LVS ignores
     case: this is the RAW_VALID / raw_valid lesson from 07);
  6. constants 1'b0 / 1'b1 left in the netlist (APR has to add tie cells for
     them: information, not a problem).
Exit code 0 when nothing is a PROBLEM.
"""
import os
import re
import sys

MACROS = {"u_ws": "ws_macro", "u_dagm": "dagm_macro", "u_dm": "dm_macro"}
BLOCKS = {"u_dc", "u_ci", "u_pctrl", "u_ccu", "u_sec"}


def strip_comments(text):
    text = re.sub(r"/\*.*?\*/", " ", text, flags=re.S)
    return re.sub(r"//[^\n]*", " ", text)


def macro_ports(bb_path):
    """Port names per macro module from macro_bb.v."""
    ports = {}
    text = strip_comments(open(bb_path).read())
    for m in re.finditer(r"\bmodule\s+(\w+)\s*\((.*?)\);", text, flags=re.S):
        names = re.findall(r"\b(?:input|output|inout)\s+(?:wire\s+)?(?:\[[^\]]*\]\s*)?(\w+)", m.group(2))
        ports[m.group(1)] = names
    return ports


def modules(text):
    """(name, body) for every module in the netlist."""
    return [(m.group(1), m.group(2)) for m in
            re.finditer(r"\bmodule\s+(\\\S+|\w+)(.*?)\bendmodule\b", text, flags=re.S)]


def instances(body):
    """(cell, inst, connections text) for every instance in a module body."""
    out = []
    for m in re.finditer(r"(?m)^\s*(\\?\S+)\s+(\\?\S+)\s*\((.*?)\)\s*;", body, flags=re.S):
        cell, inst = m.group(1), m.group(2)
        if cell in ("input", "output", "inout", "wire", "reg", "assign", "supply0", "supply1", "tri"):
            continue
        out.append((cell, inst, m.group(3)))
    return out


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    net_path = sys.argv[1]
    here = os.path.dirname(os.path.abspath(__file__))
    bb_path = sys.argv[2] if len(sys.argv) > 2 else os.path.join(here, "..", "rtl", "macro_bb.v")
    text = strip_comments(open(net_path).read())
    ports = macro_ports(bb_path)
    mods = modules(text)
    names = [n for n, _ in mods]
    problems = 0

    def say(ok, msg):
        nonlocal problems
        if not ok:
            problems += 1
        print(("OK       " if ok else "PROBLEM  ") + msg)

    print(f"netlist: {net_path}")
    print(f"modules: {len(mods)}")
    top = names[-1] if names else "?"
    for n, b in mods:
        if n == os.environ.get("DESIGN_NAME", "cim_chip_core"):
            top = n
    top_body = dict(mods).get(top, "")
    print(f"top: {top}")

    # 1-2. macros
    insts = instances(top_body)
    for inst, cell in MACROS.items():
        say(cell not in names, f"{cell}: no module definition in the netlist")
        found = [c for c in insts if c[1] == inst and c[0] == cell]
        say(len(found) == 1, f"{cell} {inst}: instantiated once in {top} (found {len(found)})")
        if found:
            conns = dict(re.findall(r"\.(\w+)\s*\(\s*(.*?)\s*\)\s*(?=,|$)", found[0][2], flags=re.S))
            missing = [p for p in ports.get(cell, []) if p not in conns]
            empty = [p for p in ports.get(cell, []) if p in conns and not conns[p]]
            say(not missing and not empty,
                f"{inst}: {len(ports.get(cell, []))} pins, missing {missing or 'none'}, empty {empty or 'none'}")

    # 3. blocks
    inst_names = {c[1] for c in insts}
    for b in sorted(BLOCKS):
        say(b in inst_names, f"block instance {b} kept")

    # 4. assign
    n_assign = len(re.findall(r"(?m)^\s*assign\b", text))
    say(n_assign == 0, f"assign statements: {n_assign}")

    # 5. case clashes per module
    clash_total = 0
    for n, b in mods:
        ids = set(re.findall(r"\\\S+|[A-Za-z_][A-Za-z0-9_$]*", b))
        low = {}
        for i in ids:
            low.setdefault(i.lower(), set()).add(i)
        clashes = [sorted(v) for v in low.values() if len(v) > 1]
        if clashes:
            clash_total += len(clashes)
            print(f"         {n}: {clashes[:5]}{' ...' if len(clashes) > 5 else ''}")
    say(clash_total == 0, f"names that differ only in case: {clash_total}")

    # 6. constants
    n_const = len(re.findall(r"1'b[01]", text))
    print(f"INFO     constants 1'b0/1'b1 in the netlist: {n_const} (APR adds tie cells)")

    print("RESULT   " + ("no problems" if problems == 0 else f"{problems} problem(s)"))
    return 0 if problems == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
