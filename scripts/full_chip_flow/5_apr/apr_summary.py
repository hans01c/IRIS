#!/usr/bin/env python3
"""apr_summary.py -- one-page summary of the stage-3 APR run (LOG/, RPT/, outputs/) ->
apr_summary.txt. Run by run_apr.csh; can be rerun by itself in the apr folder."""
import collections
import glob
import gzip
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
STEPS = ["init", "place", "cts", "postcts_hold", "route", "postroute", "signoff"]
out = []


def read(path):
    if not os.path.isfile(path):
        return None
    op = gzip.open if path.endswith(".gz") else open
    with op(path, "rt", errors="replace") as f:
        return f.read()


def sec(t):
    out.append("")
    out.append(f"== {t}")


def first_path(text):
    if text is None:
        return "report not written"
    if not re.search(r"^Path 1:", text, flags=re.M):
        return "no path (" + " ".join(text.split())[:140] + ")"
    blk = text[text.index("Path 1:"):]
    m2 = re.search(r"^Path 2:", blk, flags=re.M)
    blk = blk[:m2.start()] if m2 else blk
    def g(p):
        m = re.search(p, blk, flags=re.M)
        return m.group(1).strip() if m else "?"
    kind, end, beg = g(r"^Path 1:\s*(.*)$"), g(r"^Endpoint:\s*(.*)$"), g(r"^Beginpoint:\s*(.*)$")
    slk = g(r"^[-=+]?\s*Slack Time\s+([-\d.]+)")
    return f"slack {slk}  {kind}\n        end {end}\n        begin {beg}"


def summary_table(text):
    """WNS / TNS / violating paths (all, reg2reg, ...) and the DRV rows of a timeDesign summary."""
    keep = []
    for l in text.splitlines():
        if re.search(r"^\|\s*(WNS|TNS|Violating Paths|All Paths)", l) or \
           re.search(r"^\|\s*(max_tran|max_cap|max_fanout|max_length)", l) or \
           re.search(r"Density:|Routing Overflow|Setup mode|Hold mode", l):
            keep.append("    " + " ".join(l.split()))
    return keep


out.append("Stage 3 -- APR of the digital top cim_chip_core (3 hard macros), course flow (v5: QRC-level RC corners; v7: hold in all three corners; v8: real macro layouts, floorplan C)")

sec("steps (LOG/<step>.log: finished = DBS saved)")
for s in STEPS:
    log = read(os.path.join(HERE, "LOG", f"{s}.log"))
    if log is None:
        out.append(f"  {s:13s} not run")
        continue
    errs = [l for l in log.splitlines() if l.startswith("**ERROR")]
    done = f"saveDesign ./DBS/{s}.enc" in log
    out.append(f"  {s:13s} {'finished' if done else 'NOT FINISHED'}, {len(errs)} ERROR line(s)")
    out += ["      " + l[:200] for l in errs[:4]]
mk = read(os.path.join(HERE, "LOG", "make_all.log")) or ""
for l in mk.splitlines():
    if re.search(r"make: \*\*\*|Error \d+", l):
        out.append("  make: " + l.strip()[:200])

sec("OCV derates (FF/timingderate.sdc) and CPPR")
t = read(os.path.join(HERE, "FF", "timingderate.sdc")) or ""
der = [l.strip() for l in t.splitlines() if "set_timing_derate" in l]
out.append(f"  {len(der)} set_timing_derate lines" + (" (e.g. " + der[0][:120] + ")" if der else " -- NO DERATE"))
cmds = "".join(read(p) or "" for p in glob.glob(os.path.join(HERE, "LOG", "*.cmd")))
out.append("  setAnalysisMode lines: " + " | ".join(sorted(set(l.strip() for l in cmds.splitlines() if "setAnalysisMode" in l))))
logs = "".join(read(os.path.join(HERE, "LOG", f"{s}.log")) or "" for s in STEPS)
# macro_paths.sdc: the macro-pin max delay must be accepted in every step (v3 lost it: TCLCMD-1313)
sdc = [l for l in logs.splitlines() if ("set_max_delay" in l or "macro_paths.sdc" in l) and ("**ERROR" in l or "**WARN" in l)]
out.append(f"  ERROR / WARN lines about set_max_delay or macro_paths.sdc: {len(sdc)}" + ("" if not sdc else " (e.g. " + sdc[0][:160] + ")"))

sec("RC corners and extraction engines (FF/view_definition.tcl, LOG/<step>.log)")
vd = read(os.path.join(HERE, "FF", "view_definition.tcl")) or ""
for m in re.finditer(r"create_rc_corner -name (\S+)(.*?)(?=\ncreate_|\Z)", vd, flags=re.S):
    body = " ".join(m.group(2).replace("\\", " ").split())
    qx = "qx_tech_file" in body
    fac = re.findall(r"-(preRoute_res|preRoute_cap|postRoute_res|postRoute_cap|postRoute_xcap) \"?([\d. ]+?)\"?(?= -|$)", body)
    out.append(f"  {m.group(1):11s} qrcTechFile: {'yes' if qx else 'NO'}; " + ", ".join(f"{k} {v.split()[0]}" for k, v in fac))
for st in STEPS:
    lg = read(os.path.join(HERE, "LOG", f"{st}.log")) or ""
    eff = sorted(set(re.findall(r"setExtractRCMode .*?-effortLevel (\w+)", lg)))
    tq = len(re.findall(r"Start tQuantus RC extraction", lg))
    iq = len(re.findall(r"IQuantus Extraction", lg))
    if eff or tq or iq:
        out.append(f"  {st:13s} effortLevel {'/'.join(eff) or '-'}; TQuantus runs {tq}; IQuantus lines {iq}")

sec("floorplan, pins, power plan, placement checks (RPT/apr_checks.txt)")
t = read(os.path.join(HERE, "RPT", "apr_checks.txt"))
out += ["  " + l[:220] for l in (t or "apr_checks.txt missing\n").splitlines()]

sec("timing per step (with the derates above) (RPT/<step>.summary.gz; setup unless the name says hold)")
for pre in ["preplace", "place", "cts", "postcts_hold", "postcts_hold_hold", "postroute", "postroute_hold",
            "postroute_hold2", "postroute_hold2_hold", "signoff", "signoff_hold"]:
    cands = sorted(glob.glob(os.path.join(HERE, "RPT", f"{pre}.summary*")))
    if not cands:
        continue
    out.append(f"  {pre}:")
    out += summary_table(read(cands[0]))[:14]

sec("hold fixing (v7: all three hold views, delay cells / small buffers, second post-route pass)")


def views_after(text, head):
    """view names listed on the lines after each 'head' line of an Innovus log"""
    seen = []
    lines = text.splitlines()
    for i, l in enumerate(lines):
        if l.strip().startswith(head):
            for m in lines[i + 1:i + 6]:
                if not m.strip() or m.strip().startswith(("+", "Dominating", "|")):
                    break
                for v in m.split():
                    if re.match(r"^func_\w+$", v) and v not in seen:
                        seen.append(v)
    return seen


for st in ("postcts_hold", "postroute"):
    lg = read(os.path.join(HERE, "LOG", f"{st}.log")) or ""
    if not lg:
        out.append(f"  {st}: log missing")
        continue
    hc = re.findall(r"^\[dtop\] holdFixingCells .*$", lg, flags=re.M)
    tgt = sorted(set(re.findall(r"Hold Target Slack: user slack ([-\d.]+)", lg)))
    out.append(f"  {st}: active hold views {' '.join(views_after(lg, 'Active hold views:')) or '?'}; "
               f"hold views in the reports {' '.join(views_after(lg, 'Hold  views included:')) or '?'}; "
               f"target slack {'/'.join(tgt) or '?'}")
    out.append("    " + (hc[0][:200] if hc else "no [dtop] holdFixingCells line"))
    for n, blk in enumerate(re.split(r"Added a total of", lg)[1:], 1):
        num = re.match(r"\s*(\d+)", blk)
        types = re.findall(r"(\d+) cells? +of type '(\S+)'", blk[:600])
        out.append(f"    hold fix {n}: {num.group(1) if num else '?'} cells added (" +
                   ", ".join(f"{c} x{k}" for k, c in types) + ")")
    for l in re.findall(r"^\[dtop\] (?:hold views before|second hold pass).*$", lg, flags=re.M):
        out.append("    " + l[:200])
t = read(os.path.join(HERE, "RPT", "corners", "hold_cells.rpt"))
if t is None:
    out.append("  RPT/corners/hold_cells.rpt missing")
else:
    rows = [l.split() for l in t.splitlines() if len(l.split()) == 2]
    cnt = collections.Counter(c for _, c in rows)
    out.append(f"  hold-fix cells in the signoff design: {len(rows)} (" + ", ".join(f"{c} x{k}" for c, k in cnt.most_common()) + ")")
    io = [f"{n} ({c})" for n, c in rows if re.search(r"CS_N|MOSI|RST_N|TEST_SCAN|SCLK", n)]
    out.append("    on input-port nets: " + (", ".join(io[:8]) if io else "none"))
for v in ("func_ss", "func_tt", "func_ff"):
    out.append(f"  hold in2reg {v}: " + first_path(read(os.path.join(HERE, "RPT", "corners", f"hold_in2reg_{v}.rpt"))))

sec("signoff timing in the three corners (RPT/corners)")
for pre in ["corners", "corners_hold"]:
    cands = sorted(glob.glob(os.path.join(HERE, "RPT", "corners", f"{pre}.summary*")))
    if cands:
        out.append(f"  {pre}:")
        out += summary_table(read(cands[0]))[:14]
for v in ("func_ss", "func_tt", "func_ff"):
    for k in ("setup", "hold"):
        out.append(f"  {k} {v}: " + first_path(read(os.path.join(HERE, "RPT", "corners", f"{k}_{v}.rpt"))))
for v in ("func_ss", "func_tt", "func_ff"):
    for k in ("setup", "hold"):
        out.append(f"  {k} reg2reg {v}: " + first_path(read(os.path.join(HERE, "RPT", "corners", f"{k}_reg2reg_{v}.rpt"))))
for tag in ("thru_ws_ss", "thru_dm_ss", "thru_dagm_ss", "to_macro_ctrl_ss", "to_macro_ctrl_tt", "to_macro_ctrl_ff"):
    out.append(f"  {tag}: " + first_path(read(os.path.join(HERE, "RPT", "corners", f"{tag}.rpt"))))

sec("physical verification (RPT/signoff.geometry.rpt, signoff.connectivity.rpt)")
t = read(os.path.join(HERE, "RPT", "postroute_geom_fix.txt"))
if t:
    out += ["  post-route geometry fix: " + l.strip()[:200] for l in t.splitlines() if l.strip()]
for p in ("signoff.geometry.rpt", "signoff.connectivity.rpt"):
    t = read(os.path.join(HERE, "RPT", p))
    if t is None:
        out.append(f"  {p}: missing")
        continue
    keep = [l.strip() for l in t.splitlines() if re.search(r"viol|total|found|no .*violation|error|warning", l, re.I)]
    out.append(f"  {p}:")
    out += ["    " + l[:200] for l in keep[:10]] or ["    (no summary lines)"]

sec("area, density, power")
for p in ("signoff.summaryReport.rpt",):
    t = read(os.path.join(HERE, "RPT", p)) or ""
    for l in t.splitlines():
        if re.search(r"Density|Total area of (Standard cells|Macros|Core)|Number of (Standard Cells|Macro)|Total wire length", l, re.I):
            out.append("  " + " ".join(l.split())[:200])
for v in ("func_ss", "func_tt", "func_ff"):
    t = read(os.path.join(HERE, "RPT", "corners", f"power_{v}.rpt")) or ""
    m = re.search(r"^Total Power:\s+([\d.eE+-]+)", t, flags=re.M)
    out.append(f"  power {v} (vectorless): {m.group(1) + ' mW' if m else '-'}")

sec("outputs/")
for p in sorted(glob.glob(os.path.join(HERE, "outputs", "*"))):
    out.append(f"  {os.path.basename(p):40s} {os.path.getsize(p):>12,d} bytes")

warns = collections.Counter()
for s in STEPS:
    log = read(os.path.join(HERE, "LOG", f"{s}.log")) or ""
    warns.update(re.findall(r"^\*\*WARN: \((\S+)\)", log, flags=re.M))
sec("warnings over all steps, by code (top 15)")
out.append("  " + ", ".join(f"{k} x{v}" for k, v in warns.most_common(15)))

text = "\n".join(out) + "\n"
open(os.path.join(HERE, "apr_summary.txt"), "w").write(text)
print(text)
