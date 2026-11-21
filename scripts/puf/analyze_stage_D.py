"""Stage D: per-cell flip analysis of FBC SRAM-PUF under transient noise.
Reference = stage B (mismatch only, no noise). R noise seeds re-evaluate the same 1000 mismatch samples.
Usage: python analyze_stage_D.py  (run inside puf_sim/)"""
import csv, collections, glob, numpy as np
from math import comb

def load(f):
    d = collections.defaultdict(dict)
    for r in csv.DictReader(open(f)):
        if r["Output"] in ("Qfinal", "dV", "tres") and r["Nominal"]:
            d[int(r["Point"])][r["Output"]] = float(r["Nominal"])
    return d

B = load("stage_B_1000runs_seed12345.csv")
files = sorted(glob.glob("stage_D_1000runs_noise_seed*.csv"))
D = [load(f) for f in files]
P = sorted(set(B).intersection(*[set(d) for d in D]))
N, R = len(P), len(D)
ref = np.array([B[p]["Qfinal"] > 0.5 for p in P])
trB = np.array([B[p]["tres"] for p in P]); dVB = np.array([B[p]["dV"] for p in P])
bits = np.array([[d[p]["Qfinal"] > 0.5 for p in P] for d in D])            # R x N
unres = sum(np.sum([(0.1 < d[p]["Qfinal"] < 0.9) for p in P]) for d in D)
flips = bits != ref                                                         # R x N
nflip = flips.sum(0)
print(f"cells N={N}, noise seeds R={R}, unresolved evaluations={unres}")
for i, f in enumerate(files):
    u = bits[i].mean(); fl = flips[i].sum()
    print(f"  {f}: U={u*100:.1f}%  flips={fl} (1->0: {np.sum(flips[i] & ref)}, 0->1: {np.sum(flips[i] & ~ref)}), mean dV={np.mean([D[i][p]['dV'] for p in P])*1e3:.2f} mV")
ber = flips.mean()
print(f"raw BER vs noise-free reference: {flips.sum()}/{N*R} = {ber*100:.2f}%")
print(f"cells that flipped at least once: {np.sum(nflip>0)} ({np.mean(nflip>0)*100:.1f}%)")
print("histogram of flip counts (0..R):", np.bincount(nflip, minlength=R+1))
# majority-of-R vs reference (does the noisy majority recover the enrolled bit?)
maj = bits.sum(0) > R/2
print(f"majority-of-{R} disagrees with reference: {np.sum(maj!=ref)} cells")
# relation to tres
order = np.argsort(trB)
for q in [50, 80, 90, 95, 97, 99]:
    th = np.percentile(trB, q)
    sel = trB <= th
    print(f"keep cells with tres <= p{q} ({th*1e9:.3f} ns): kept {sel.sum()}, flips among kept {flips[:, sel].sum()}, flipped cells removed {np.sum((nflip>0)&~sel)}/{np.sum(nflip>0)}")
print("tres of flipping cells (ns):", np.round(np.sort(trB[nflip>0])*1e9, 3))
print("|dV_B| of flipping cells (mV):", np.round(np.sort(np.abs(dVB[nflip>0]))*1e3, 1))
# TMV-7 projection using per-cell p estimate (Bayesian, Beta(0.5,0.5) prior to avoid p=0)
p_hat = (nflip + 0.5) / (R + 1)
def tmv(p, M=7): return sum(comb(M, k) * p**k * (1-p)**(M-k) for k in range((M+1)//2, M+1))
print(f"mean p_hat (Jeffreys) = {p_hat.mean()*100:.2f}%  (upper-biased for cells with 0 flips)")
for mask_q in [100, 95, 90, 80]:
    sel = trB <= np.percentile(trB, mask_q)
    pk = p_hat[sel]; pt = tmv(pk)
    print(f"mask slowest {100-mask_q:2d}%: kept {sel.sum()}, TMV-7 mean bit error {pt.mean():.2e}, P(128-bit key error) ~ {1-np.prod(1-np.sort(pt)[::-1][:128]):.2e} (worst 128)")
