"""Stage E: V/T reliability. Reference = stage B (1.0 V, 27 C, no noise). Same MC seed -> same cells.
Also combines with stage D noise flips. Usage: python analyze_stage_E.py (inside puf_sim/)"""
import csv, collections, glob, numpy as np
def load(f):
    d = collections.defaultdict(dict)
    for r in csv.DictReader(open(f)):
        if r["Output"] in ("Qfinal","dV","tres") and r["Nominal"]: d[int(r["Point"])][r["Output"]] = float(r["Nominal"])
    return d
B = load("stage_B_1000runs_seed12345.csv"); P = sorted(B)
ref = np.array([B[p]["Qfinal"] > 0.5 for p in P]); t = np.array([B[p]["tres"] for p in P]); dV = np.array([B[p]["dV"] for p in P])
Dn = [load(f) for f in sorted(glob.glob("stage_D_1000runs_noise_seed*.csv"))]
noise_flip = np.array([any((d[p]["Qfinal"] > 0.5) != r for d in Dn) for p, r in zip(P, ref)])
E = {f[8:-4]: load(f) for f in sorted(glob.glob("stage_E_*.csv"))}
any_flip = noise_flip.copy()
for name, d in E.items():
    q = np.array([d[p]["Qfinal"] for p in P]); vdd = max(q)
    b = q > vdd/2; fl = b != ref; unres = np.sum((q > 0.1*vdd) & (q < 0.9*vdd))
    tr = np.array([d[p]["tres"] for p in P])
    any_flip |= fl
    print(f"{name:18s} VDD~{vdd:.2f}  U={b.mean()*100:5.1f}%  flips={fl.sum():3d} ({fl.mean()*100:.1f}%; 1->0 {np.sum(fl&ref)}, 0->1 {np.sum(fl&~ref)})  unresolved={unres}  tres mean {tr.mean()*1e9:.3f} ns  flipped tres_B min {t[fl].min()*1e9 if fl.any() else float('nan'):.3f} ns")
print(f"\ncells flipped in ANY condition (D noise + all E): {any_flip.sum()} ({any_flip.mean()*100:.1f}%)")
print("tres_B of all unstable cells (ns):", np.round(np.sort(t[any_flip])*1e9, 3))
for q in [80, 85, 88, 90, 92, 95]:
    th = np.percentile(t, q); keep = t <= th
    print(f"mask tres > p{q} ({th*1e9:.3f} ns): kept {keep.sum()}, unstable cells kept {np.sum(any_flip & keep)}")
# best possible mask by |dV| ranking too
for q in [80, 85, 90]:
    th = np.percentile(np.abs(dV), 100-q); keep = np.abs(dV) >= th
    print(f"mask smallest {100-q}% |dV_B| (<{th*1e3:.1f} mV): kept {keep.sum()}, unstable kept {np.sum(any_flip & keep)}")
