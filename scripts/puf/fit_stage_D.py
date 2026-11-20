"""Fit flip probability vs tres with the regeneration model:
|Vos| = V0*exp(-(tres-t0)/tau),  p = Phi(-|Vos|/sigma_n)  =>  p(t) = Phi(-exp(-(t - tc)/tau))
tc = tres at which |Vos| = sigma_n (p = Phi(-1) = 16%). Fit tc, tau by maximum likelihood on all R*N evaluations."""
import numpy as np, csv, collections, glob
from scipy.stats import norm
from scipy.optimize import minimize
from math import comb
def load(f):
    d = collections.defaultdict(dict)
    for r in csv.DictReader(open(f)):
        if r["Output"] in ("Qfinal","tres") and r["Nominal"]: d[int(r["Point"])][r["Output"]] = float(r["Nominal"])
    return d
B = load("stage_B_1000runs_seed12345.csv"); D = [load(f) for f in sorted(glob.glob("stage_D_1000runs_noise_seed*.csv"))]
P = sorted(B); R = len(D)
ref = np.array([B[p]["Qfinal"]>0.5 for p in P]); t = np.array([B[p]["tres"] for p in P])*1e12  # ps
k = np.array([sum((d[p]["Qfinal"]>0.5)!=r for d in D) for p,r in zip(P,ref)])
def pf(params, tt):
    tc, tau = params
    return np.clip(norm.cdf(-np.exp(-(tt-tc)/tau)), 1e-15, 1-1e-15)
def nll(params):
    p = pf(params, t); return -np.sum(k*np.log(p) + (R-k)*np.log(1-p))
best = min((minimize(nll, x0, method="Nelder-Mead") for x0 in [(2500,5),(2510,10),(2490,3)]), key=lambda r: r.fun)
tc, tau = best.x; print(f"fit: tc = {tc/1e3:.4f} ns, tau = {tau:.2f} ps, NLL = {best.fun:.1f}")
for tt in [2470, 2480, 2485, 2489, 2495, 2500, 2510]:
    print(f"  tres={tt/1e3:.3f} ns -> p_flip = {pf(best.x, np.array([tt]))[0]:.2e}")
p = pf(best.x, t)
print(f"model raw BER (all cells) = {p.mean()*100:.2f}%  (observed {k.sum()/(R*len(P))*100:.2f}%)")
def tmv(p, M): return sum(comb(M, j)*p**j*(1-p)**(M-j) for j in range((M+1)//2, M+1))
for mask in [0, 5, 10, 15, 20]:
    sel = t <= np.percentile(t, 100-mask)
    for M in [1, 7, 15]:
        pt = tmv(p[sel], M)
        worst = np.sort(pt)[::-1][:128]
        print(f"mask {mask:2d}% kept {sel.sum():4d}  TMV-{M:2d}: mean bit err {pt.mean():.1e}, max {pt.max():.1e}, P(key err, worst-128 bits) {1-np.prod(1-worst):.1e}")
# bootstrap-ish sensitivity: tau +-30%
for s in [0.7, 1.3]:
    p2 = pf((tc, tau*s), t); sel = t <= np.percentile(t, 90)
    print(f"sensitivity tau x{s}: mask10% TMV-7 max bit err {tmv(p2[sel],7).max():.1e}")
