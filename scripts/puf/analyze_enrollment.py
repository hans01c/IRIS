"""Enrollment weak-bit masking by repeated evaluation (what the chip can actually do; it cannot measure t_res).
Enrollment: evaluate every cell N times (noise on, nominal V/T). Key bit = majority of the N reads.
A cell is masked if ANY of its N reads disagrees with the others.
Test: every other run (noise seeds / V/T corners); a failure = a kept cell whose bit differs from its enrolled bit.
Compares with an 'oracle' t_res mask of the same size (from the noiseless B run).
Usage (inside puf_sim/):
  python analyze_enrollment.py --enroll stage_D_w400_nseed3.csv ... --test stage_D_w400_nseed1.csv stage_E_w400_*.csv
"""
import argparse, csv, collections, glob, itertools, numpy as np
ap = argparse.ArgumentParser()
ap.add_argument("--enroll", nargs="+", required=True)
ap.add_argument("--test", nargs="+", required=True)
ap.add_argument("--ref", default="stage_B_1000runs_w400_pg120.csv", help="noiseless run, only for the t_res oracle")
a = ap.parse_args()
def load(f):
    d = collections.defaultdict(dict)
    for r in csv.DictReader(open(f)):
        if r.get("Output") in ("Qfinal", "tres") and r["Nominal"]: d[int(r["Point"])][r["Output"]] = float(r["Nominal"])
    if not d: raise SystemExit(f"{f}: no per-point data (export the Detail view, not the summary)")
    return d
B = load(a.ref); P = sorted(B); t = np.array([B[p]["tres"] for p in P])
def bits(f):
    d = load(f); q = np.array([d[p]["Qfinal"] for p in P]); return q > q.max() / 2
enr = np.array([bits(f) for f in sorted(set(sum([glob.glob(x) for x in a.enroll], [])))])
tst = {f: bits(f) for f in sorted(set(sum([glob.glob(x) for x in a.test], [])))}
print(f"cells {len(P)}, enrollment reads available {len(enr)}, test runs {len(tst)}")
print(f"{'N':>2} {'masked':>7} {'kept':>5} {'fails(any test)':>16} {'fail rate':>10} | {'t_res mask same size: fails':>28}")
for N in range(1, len(enr) + 1):
    e = enr[:N]; key = e.sum(0) * 2 > N            # majority (ties -> 0)
    masked = (e != e[0]).any(0)                      # any disagreement among the N reads
    kept = ~masked
    fails = np.zeros(len(P), bool); nfail = 0
    for b in tst.values(): f = (b != key) & kept; fails |= f; nfail += f.sum()
    obs = kept.sum() * len(tst)
    # oracle: mask the same number of slowest-t_res cells, key = its own enrollment majority
    k = masked.sum(); ok = np.ones(len(P), bool)
    if k: ok[np.argsort(-t)[:k]] = False
    of = np.zeros(len(P), bool)
    for b in tst.values(): of |= (b != key) & ok
    print(f"{N:>2} {masked.mean()*100:6.1f}% {kept.sum():>5} {fails.sum():>9} cells {nfail/obs:10.2e} | {of.sum():>22} cells")
# rule-of-three upper bound for the largest N
print(f"\n0 failures in n observations -> 95% upper bound ~ 3/n; n = kept x test runs = {kept.sum()*len(tst)} -> {3/(kept.sum()*len(tst)):.1e}")
