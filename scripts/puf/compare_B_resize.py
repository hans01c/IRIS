"""Compare stage B rerun at wfbc 400n / wpg 120n against original B (same LDS seed 12345).
Usage: python compare_B_resize.py (inside puf_sim/)"""
import csv, collections, glob, numpy as np
from scipy.stats import pearsonr
def load(f, keys=("Qfinal","dV","tres","QXpre","QBXpre")):
    d = collections.defaultdict(dict)
    for r in csv.DictReader(open(f)):
        if r["Output"] in keys and r["Nominal"]: d[int(r["Point"])][r["Output"]] = float(r["Nominal"])
    return d
O = load("stage_B_1000runs_seed12345.csv"); N = load("stage_B_1000runs_w400_pg120.csv"); P = sorted(set(O) & set(N))
g = lambda d, k: np.array([d[p][k] for p in P])
bo, bn = g(O,"Qfinal") > .5, g(N,"Qfinal") > .5
dvo, dvn, to, tn = g(O,"dV"), g(N,"dV"), g(O,"tres"), g(N,"tres")
qx, qbx = g(N,"QXpre"), g(N,"QBXpre")
print(f"points {len(P)}; same bit as old B: {np.mean(bo==bn)*100:.1f}% ({np.sum(bo!=bn)} differ)")
print(f"corr dV old/new {pearsonr(dvo,dvn)[0]:.3f}; slope {np.polyfit(dvo,dvn,1)[0]:.3f}")
print(f"QXpre max {qx.max()*1e6:.1f} uV, QBXpre max {qbx.max()*1e6:.1f} uV")
# unstable set from D+E
Dn = [load(f) for f in sorted(glob.glob("stage_D_1000runs_noise_seed*.csv"))]
E = [load(f) for f in sorted(glob.glob("stage_E_*.csv"))]
uns = np.zeros(len(P), bool)
for d in Dn: uns |= (g(d,"Qfinal") > .5) != bo
for d in E:
    q = g(d,"Qfinal"); uns |= (q > q.max()/2) != bo
print(f"old unstable cells {uns.sum()}; of them bit changed in new: {np.sum(uns & (bo!=bn))}")
print(f"changed bits: old |dV| median {np.median(np.abs(dvo[bo!=bn]))*1e3:.1f} mV, old tres pct of changed (min) {np.mean(to < to[bo!=bn].min())*100:.0f}")
# relative spread: |dV|/sigma
for name, dv in (("old", dvo), ("new", dvn)):
    s = dv.std(); print(f"{name}: sigma {s*1e3:.1f} mV; frac |dV|<0.05 sigma {np.mean(np.abs(dv)<0.05*s)*100:.1f}%, <0.1 sigma {np.mean(np.abs(dv)<0.1*s)*100:.1f}%")
for q in (85, 90):
    print(f"new tres p{q} = {np.percentile(tn,q)*1e9:.3f} ns (old {np.percentile(to,q)*1e9:.3f})")
