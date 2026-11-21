"""Model-based preview of enrollment masking (before more noise runs exist).
Per-cell flip probability from the regeneration fit p_i = Phi(-exp(-(tres_i - tc)/tau)) (fit on noise runs vs noiseless B).
Enrollment = N independent noisy reads per cell; mask if any read disagrees.
Reports, vs N: masked share, kept bits, expected noise BER of kept bits, and how many V/T-unstable cells (from E) survive.
Usage: python model_enrollment.py  (new size: B w400, D w400 seeds, E w400 corners)"""
import csv, collections, glob, numpy as np
from scipy.stats import norm
from scipy.optimize import minimize
def load(f):
    d = collections.defaultdict(dict)
    for r in csv.DictReader(open(f)):
        if r.get("Output") in ("Qfinal","tres") and r["Nominal"]: d[int(r["Point"])][r["Output"]] = float(r["Nominal"])
    return d
B = load("stage_B_1000runs_w400_pg120.csv"); P = sorted(B)
ref = np.array([B[p]["Qfinal"]>.5 for p in P]); t = np.array([B[p]["tres"] for p in P])*1e12
D = [load(f) for f in sorted(glob.glob("stage_D_w400_nseed*.csv"))]; R = len(D)
k = np.array([sum((d[p]["Qfinal"]>.5)!=r for d in D) for p,r in zip(P,ref)])
pf = lambda x, tt: np.clip(norm.cdf(-np.exp(-(tt-x[0])/x[1])), 1e-15, 1-1e-15)
nll = lambda x: -np.sum(k*np.log(pf(x,t)) + (R-k)*np.log(1-pf(x,t)))
fit = min((minimize(nll, x0, method="Nelder-Mead") for x0 in [(2500,5),(2510,8),(2490,3)]), key=lambda r: r.fun)
tc, tau = fit.x; p = pf(fit.x, t)
print(f"fit on {R} noise seeds: tc = {tc/1e3:.4f} ns, tau = {tau:.2f} ps; model raw BER {p.mean()*100:.2f}% (observed {k.sum()/(R*len(P))*100:.2f}%)")
E = [load(f) for f in sorted(glob.glob("stage_E_w400_*.csv"))]
eflip = np.zeros(len(P), bool)
for d in E:
    q = np.array([d[pp]["Qfinal"] for pp in P]); eflip |= (q > q.max()/2) != ref
print(f"V/T-unstable cells (any of {len(E)} corners): {eflip.sum()}")
print(f"{'N':>3} {'masked':>7} {'kept':>5} {'BER kept':>9} {'max p kept':>10} {'E-unstable kept (exp.)':>22} {'P_fail rep-3':>12}")
for N in [1, 3, 5, 7, 10, 15, 20, 31, 50]:
    pkeep = (1-p)**N + p**N                      # all N reads agree
    kept = pkeep.sum()
    ber = (pkeep*p).sum()/kept
    # worst-case-ish: P_fail with 384 kept bits at the kept-average BER
    pb = 3*ber**2*(1-ber) + ber**3; pfail = 1-(1-pb)**128
    print(f"{N:>3} {(1-kept/len(P))*100:6.1f}% {kept:5.0f} {ber:9.1e} {np.max(p*pkeep):10.1e} {np.sum(pkeep[eflip]):22.1f} {pfail:12.1e}")

# --- variant: enrollment also reads at VDD 0.9 V and 1.1 V (27 C); the supply is an external pad, temperature is not controllable
names = sorted(glob.glob("stage_E_w400_*.csv")); Eb = {}
for f, d in zip(names, E):
    q = np.array([d[pp]["Qfinal"] for pp in P]); Eb[f] = (q > q.max()/2)
vmask = (Eb["stage_E_w400_vdd0p9_temp27.csv"] != ref) | (Eb["stage_E_w400_vdd1p1_temp27.csv"] != ref)
others = [f for f in names if "temp27" not in f]
oflip = np.zeros(len(P), bool)
for f in others: oflip |= Eb[f] != ref
print(f"\nVariant: + reads at 0.9 V and 1.1 V (27 C). Test on the {len(others)} temperature corners (unstable there: {oflip.sum()})")
for N in [7, 15, 31]:
    pkeep = ((1-p)**N + p**N) * (~vmask)
    print(f"N={N:>2}: masked {(1-pkeep.sum()/len(P))*100:.1f}%, temperature-unstable kept (exp.) {np.sum(pkeep[oflip]):.1f}")
for f in others:
    fl = (Eb[f] != ref)
    for N in [7]:
        pkeep = ((1-p)**N + p**N)*(~vmask)
        print(f"   {f[13:-4]}: flips {fl.sum()}, kept after N={N}+V-enroll (exp.) {np.sum(pkeep[fl]):.1f} -> BER {np.sum(pkeep[fl])/pkeep.sum():.1e}")
