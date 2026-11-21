"""Stage C: load asymmetry (extra cap dC on Q), per-cell comparison with stage B (same MC seed 12345).
Usage: python analyze_stage_C.py  (run in puf_sim/)"""
import csv, collections, numpy as np
from scipy.stats import norm, binomtest

def load(f):
    rows = collections.defaultdict(dict)
    for r in csv.DictReader(open(f)):
        if r["Output"] in ("Qfinal", "dV", "tres") and r["Nominal"]:
            rows[int(r["Point"])][r["Output"]] = float(r["Nominal"])
    return {p: v for p, v in rows.items() if len(v) == 3}

B = load("stage_B_1000runs_seed12345.csv")
sigB = np.std([v["dV"] for v in B.values()])
for dC, f in [(0.05, "stage_C_0p05fF_200runs.csv"), (0.1, "stage_C_0p1fF_200runs.csv"), (0.2, "stage_C_0p2fF_200runs.csv")]:
    C = load(f); pts = sorted(set(C) & set(B))
    bB = np.array([B[p]["Qfinal"] > .5 for p in pts]); bC = np.array([C[p]["Qfinal"] > .5 for p in pts])
    dvB = np.array([B[p]["dV"] for p in pts]); dvC = np.array([C[p]["dV"] for p in pts])
    sh = dvC - dvB; k = bC.sum(); ci = binomtest(int(k), len(pts)).proportion_ci(0.95)
    flip = bB != bC
    print(f"dC={dC} fF: N={len(pts)}, U_B={bB.mean():.3f}, U_C={k/len(pts):.3f} CI[{ci.low:.3f},{ci.high:.3f}], unresolved={np.sum([(.1<C[p]['Qfinal']<.9) for p in pts])}")
    print(f"   dV shift per cell: mean {sh.mean()*1e3:.1f} mV, std {sh.std()*1e3:.2f} mV")
    print(f"   flips vs B: {flip.sum()} (0->1: {(flip&bC).sum()}, 1->0: {(flip&~bC).sum()}); B dV of flipped cells: [{dvB[flip].min()*1e3:.1f}, {dvB[flip].max()*1e3:.1f}] mV" if flip.any() else "   no flips")
    print(f"   U-inferred offset sigma_B*PhiInv(U)-shift: {sigB*(norm.ppf(k/len(pts))-norm.ppf(bB.mean()))*1e3:.1f} mV")
    trall = np.array([v["tres"] for v in B.values()])
    pc = [(trall < B[p]["tres"]).mean() * 100 for p, f_ in zip(pts, flip) if f_]
    if pc: print(f"   flipped cells tres_B percentile: min {min(pc):.0f}, median {np.median(pc):.0f}, in slowest 15%: {sum(x >= 85 for x in pc)}/{len(pc)}")
