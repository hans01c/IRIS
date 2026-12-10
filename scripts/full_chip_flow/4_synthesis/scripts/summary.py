#!/usr/bin/env python3
"""summary.py -- one-page summary of the digital-top stage-1 run. Read-only.

Usage (from dtop_flow, after run_dtop.csh):  python3 scripts/summary.py
Reads sim/*.log, synth/reports/*.rpt and synth/logs/synth.log, prints:
simulation results, area per block, timing (QoR), what is unconstrained,
the netlist check, and the floorplan fit check against the core floorplan
draft (355 x 270 um opening, 8 um ring margin -> 86,106 um2 usable).
"""
import os
import re

TOP = os.environ.get("DESIGN_NAME", "cim_chip_core")
BLOCKS = [("u_dc", "digital_ctrl (01-06, 13, 14)"), ("u_ci", "cim_if (07)"),
          ("u_pctrl", "periph_ctrl (08)"), ("u_ccu", "ccu (11)"), ("u_sec", "puf_ascon_top (PUF + ASCON)")]
# black-box sizes used for the LEF (core floorplan draft), um x um
MACROS = [("u_ws", "ws_macro", 52.0, 73.0), ("u_dagm", "dagm_macro", 53.0, 61.0), ("u_dm", "dm_macro", 62.0, 49.0)]
USABLE = 86106.0
UTIL = 0.70
R = "synth/reports"


def read(path):
    try:
        return open(path, errors="replace").read()
    except OSError:
        return None


def sim_line(path):
    t = read(path)
    if t is None:
        return "not run (no " + path + ")"
    m = re.findall(r"^(?:# )?((?:PASS|FAIL):.*)$", t, flags=re.M)
    if m:
        return m[-1].strip()
    err = re.findall(r"\*\* (?:Error|Fatal).*", t)
    return ("no PASS/FAIL line; first error: " + err[0]) if err else "no PASS/FAIL line"


def area_hier():
    t = read(f"{R}/{TOP}_area_hier.rpt")
    if t is None:
        return None, {}
    vals = {}
    for line in t.splitlines():
        m = re.match(r"^(\S+)\s+([\d.]+)\s+([\d.]+)", line)
        if m:
            vals[m.group(1)] = float(m.group(2))
    total = vals.get(TOP)
    if total is None:
        t2 = read(f"{R}/{TOP}_area.rpt") or ""
        m = re.search(r"Total cell area:\s+([\d.]+)", t2)
        total = float(m.group(1)) if m else None
    return total, vals


def qor(name="qor"):
    t = read(f"{R}/{TOP}_{name}.rpt")
    if t is None:
        return {}
    keys = ["Critical Path Slack", "Total Negative Slack", "No. of Violating Paths",
            "Worst Hold Violation", "Total Hold Violation", "No. of Hold Violations",
            "Leaf Cell Count", "Sequential Cell Count", "Buf/Inv Cell Count"]
    out = {}
    for k in keys:
        m = re.findall(r"(?m)^\s*" + re.escape(k) + r":\s+(-?[\d.]+)", t)
        if m:
            out[k] = m if len(m) > 1 else m[0]
    return out


def unconstrained():
    """Endpoints check_timing lists as unconstrained (DC lists the item names
    it checks as 'Information: Checking ...'; only lists under a Warning count)."""
    t = read(f"{R}/{TOP}_check_timing.rpt")
    if t is None:
        return "not found"
    lines = t.splitlines()
    out = []
    for i, line in enumerate(lines):
        if line.startswith("Warning") and "not constrained" in line:
            n = 0
            for nxt in lines[i + 1:]:
                if nxt.startswith(("Warning", "Information")):
                    break
                x = nxt.strip()
                if not x or set(x) <= set("-") or x.lower().replace(" ", "") == "endpoint":
                    continue
                n += 1
            out.append(f"{line.strip()[:90]}  ({n} listed)")
    return "\n    ".join(out) if out else "none listed"


def worst_paths():
    """Worst setup path per block (start, end, slack) and the hold violators."""
    rows = []
    for inst, _ in BLOCKS:
        t = read(f"{R}/{TOP}_setup_to_{inst}.rpt")
        if t is None:
            rows.append(f"  {inst:8s} not found")
            continue
        sp = re.search(r"Startpoint:\s+(\S+)", t)
        ep = re.search(r"Endpoint:\s+(\S+)", t)
        sl = re.search(r"slack \((\w+)\)\s+(-?[\d.]+)", t)
        rows.append(f"  {inst:8s} slack {sl.group(2) if sl else '?':>6s}  {sp.group(1) if sp else '?'} -> {ep.group(1) if ep else '?'}")
    t = read(f"{R}/{TOP}_constraints.rpt") or ""
    hold = re.findall(r"^\s+(\S+)\s+[\d.-]+\s+[\d.-]+\s*[rf]?\s+(-[\d.]+)\s+\(VIOLATED\)", t, flags=re.M)
    return rows, hold


def main():
    print(f"== {TOP} digital top, stage 1 (synthesis) summary")
    print()
    print("-- simulation (tb_chip_core)")
    print("  RTL  :", sim_line("sim/rtl_sim.log"))
    print("  gate :", sim_line("sim/gate_sim.log"))
    print("  expected: RTL PASS 1500 frames / 1652 checks; gate PASS 1058 frames / 1196 checks")
    print()

    total, vals = area_hier()
    print("-- cell area (um2, DC, WC library)")
    if total is None:
        print("  area report not found")
    else:
        for inst, name in BLOCKS:
            v = vals.get(inst)
            print(f"  {inst:8s} {name:32s} {v:12,.2f}" if v is not None else f"  {inst:8s} {name:32s}    not found")
        print(f"  {'top':8s} {'whole digital top':32s} {total:12,.2f}")
    print()

    q = qor()
    print("-- timing as compiled: setup uncertainty 0.50 ns (0.10 + 0.40 synthesis margin)")
    if not q:
        print("  qor report not found")
    for k, v in q.items():
        print(f"  {k:24s} {v}")
    t = read(f"{R}/{TOP}_constraints.rpt") or ""
    print(f"  VIOLATED in report_constraint: {t.count('VIOLATED')}")
    qr = qor("qor_real")
    print("-- timing at the real constraint: setup uncertainty 0.10 ns (what APR starts from)")
    if not qr:
        print("  qor_real report not found")
    for k in ("Critical Path Slack", "Total Negative Slack", "No. of Violating Paths"):
        if k in qr:
            print(f"  {k:24s} {qr[k]}")
    print()

    rows, hold = worst_paths()
    print("-- worst setup path ending in each block (as compiled, 0.50 ns uncertainty)")
    for r in rows:
        print(r)
    print("  hold violators: " + (", ".join(f"{e} {v}" for e, v in hold) if hold else "none"))
    print()

    print("-- unconstrained endpoints (check_timing)")
    print("    " + unconstrained())
    print("    note: the macro pins are not listed here; a black-box pin is not a timing")
    print("    endpoint in DC. The periph_ctrl <-> macro paths are timed in APR with the .lib.")
    print()

    print("-- netlist check (scripts/check_netlist.py)")
    t = read(f"{R}/{TOP}_netlist_check.rpt")
    if t is None:
        print("  not found")
    else:
        for line in t.splitlines():
            if line.startswith(("PROBLEM", "RESULT", "INFO")):
                print("  " + line)
    print()

    log = read("synth/logs/synth.log") or ""
    errs = re.findall(r"^Error:.*$", log, flags=re.M)
    print(f"-- DC log: {len(errs)} Error lines" + (f"; first: {errs[0][:100]}" if errs else ""))
    print()

    print("-- floorplan fit (core floorplan draft: 355 x 270 um opening, 86,106 um2 usable)")
    macro_area = sum(w * h for _, _, w, h in MACROS)
    for inst, cell, w, h in MACROS:
        print(f"  {cell:11s} {w:5.1f} x {h:5.1f} um = {w*h:8,.0f} um2 (black-box size from the draft)")
    if total is not None:
        foot = total / UTIL
        need = foot + macro_area
        print(f"  std cells {total:,.0f} / {UTIL:.2f} utilization = {foot:,.0f} um2")
        print(f"  + macros {macro_area:,.0f} = {need:,.0f} um2 = {100*need/USABLE:.1f} % of the usable core")
        room = USABLE - macro_area
        print(f"  utilization needed to fit (no halos, no rings): {total/room:.2f}")
        print("  -> " + ("fits at 0.70" if need <= USABLE else "does NOT fit at 0.70 in this opening"))


if __name__ == "__main__":
    main()
