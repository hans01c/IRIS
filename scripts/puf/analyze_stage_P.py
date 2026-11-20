"""Stage P: process corners. Per-file PUF stats vs TT (stage B, new sizing).
Usage (inside puf_sim/): python analyze_stage_P.py stage_P_ss.csv stage_P_ff.csv [stage_P_sf.csv stage_P_fs.csv]
"""
import sys, csv, collections, math, numpy as np
def load(f):
    d = collections.defaultdict(dict)
    for r in csv.DictReader(open(f)):
        o = r.get("Output")
        if o in ("Qfinal", "tres", "dV", "QXpre", "QBXpre"):
            try: d[int(r["Point"])][o] = float(r["Nominal"])
            except ValueError: d[int(r["Point"])][o] = float("nan")
    if not d: raise SystemExit(f"{f}: no per-point data (export the Detail view, not the summary)")
    return d
ref = load("stage_B_1000runs_w400_pg120.csv"); P = sorted(ref)
qref = np.array([ref[p]["Qfinal"] > .5 for p in P])
print(f"{'file':28} {'pts':>4} {'U':>6} {'95% CI':>13} {'meta':>4} {'tres mean':>9} {'sd':>6} {'max':>7} {'tres nan':>8} {'pre max':>8} {'diff vs TT':>10}")
for f in ["stage_B_1000runs_w400_pg120.csv"] + sys.argv[1:]:
    d = load(f); pts = [p for p in P if p in d]
    q = np.array([d[p].get("Qfinal", np.nan) for p in pts]); t = np.array([d[p].get("tres", np.nan) for p in pts])
    pre = np.array([max(abs(d[p].get("QXpre", 0)), abs(d[p].get("QBXpre", 0))) for p in pts])
    vdd = np.nanmax(q); b = q > vdd / 2; meta = int(((q > .1 * vdd) & (q < .9 * vdd)).sum())
    n = len(b); U = b.mean(); ci = 1.96 * math.sqrt(U * (1 - U) / n)
    diff = int((b != qref[[P.index(p) for p in pts]]).sum())
    print(f"{f[:28]:28} {n:>4} {U*100:5.1f}% {100*(U-ci):5.1f}-{100*(U+ci):5.1f}% {meta:>4} {np.nanmean(t)*1e9:8.4f}n {np.nanstd(t)*1e12:5.1f}p {np.nanmax(t)*1e9:6.3f}n {int(np.isnan(t).sum()):>8} {pre.max()*1e6:6.0f}uV {diff:>10}")
print("\nPass: U CI contains 50% (or 45-55%), meta = 0, tres max well before 4 ns (Qfinal sample), pre max << 10 mV.")
print("'diff vs TT' is informational only: a different corner is a different chip, so flips vs TT are expected.")
