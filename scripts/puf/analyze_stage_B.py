"""Analyze ADE Explorer MC export (Detail CSV) for the FBC SRAM-PUF cell, stage B (mismatch only).
Usage: python analyze_stage_B.py stage_B_1000runs_seed12345.csv"""
import sys, csv, collections, numpy as np
from scipy.stats import binomtest, norm, pearsonr

rows = collections.defaultdict(dict)
for r in csv.DictReader(open(sys.argv[1])):
    if r["Output"] in ("Qfinal", "dV", "tres") and r["Nominal"]:
        rows[int(r["Point"])][r["Output"]] = float(r["Nominal"])
pts = sorted(p for p in rows if len(rows[p]) == 3)
Q = np.array([rows[p]["Qfinal"] for p in pts]); dV = np.array([rows[p]["dV"] for p in pts]); tr = np.array([rows[p]["tres"] for p in pts])
N = len(pts); bit = (Q > 0.5).astype(int)
print(f"N = {N}")
print(f"unresolved (0.1<Q<0.9): {np.sum((Q>0.1)&(Q<0.9))}")
k = bit.sum(); ci = binomtest(k, N).proportion_ci(0.95)
print(f"uniformity U = {k}/{N} = {k/N:.3f}, 95% CI [{ci.low:.3f}, {ci.high:.3f}]")
print(f"sign(dV) agrees with bit: {np.mean((dV>0)==(bit==1)):.4f}")
print(f"dV: mean {dV.mean()*1e3:.2f} mV, std {dV.std()*1e3:.2f} mV, min {dV.min()*1e3:.1f}, max {dV.max()*1e3:.1f}")
print(f"tres: mean {tr.mean()*1e9:.4f} ns, std {tr.std()*1e12:.2f} ps, min {tr.min()*1e9:.3f}, max {tr.max()*1e9:.3f}; unique values: {len(np.unique(tr))}")
r, _ = pearsonr(np.log(np.abs(dV)), tr); print(f"corr(ln|dV|, tres) = {r:.3f}")
for th in [1e-3, 5e-3, 10e-3, 20e-3, 50e-3]:
    print(f"|dV| < {th*1e3:4.0f} mV: {np.mean(np.abs(dV)<th)*100:5.1f}%")
# bias test: Gaussian fit of dV should be centred at 0
print(f"dV mean / (std/sqrt N) = {dV.mean()/(dV.std()/np.sqrt(N)):.2f} (|.|<2 => no significant offset)")
# flip-probability preview: p_i = Phi(-|dV_i|/sigma_n) for assumed noise sigma_n at the same time point
for sn in [1e-3, 3e-3, 10e-3]:
    p = norm.cdf(-np.abs(dV)/sn)
    print(f"sigma_n={sn*1e3:4.0f} mV -> raw BER {p.mean()*100:.2f}%, bits with p>1%: {np.mean(p>0.01)*100:.1f}%")
