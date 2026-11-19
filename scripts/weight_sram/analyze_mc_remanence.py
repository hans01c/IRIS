"""Weight SRAM array MC: statistics and data-remanence comparison.

Input: ADE Explorer MC result tables exported to CSV (columns Point,Test,Output,Nominal,...),
one CSV per run. MC-A writes Q=0 before PUF eval, MC-B writes Q=1; both must use the same
seed and point count so point k has identical mismatch.

Usage:
    python analyze_mc_remanence.py mc_a_write0.csv            # statistics only
    python analyze_mc_remanence.py mc_a_write0.csv mc_b_write1.csv   # + point-by-point compare
"""
import csv, statistics as st, sys


def load(path):
    d = {}
    for r in csv.reader(open(path)):
        if not r or not r[0].isdigit():
            continue
        try:
            v = float(r[3])
        except ValueError:
            continue  # eval err or waveform row
        d.setdefault(int(r[0]), {})[r[2]] = v
    return d


def stats(d, name):
    print(f"== {name}: {len(d)} points")
    keys = sorted({k for p in d.values() for k in p})
    for k in keys:
        v = [p[k] for p in d.values() if k in p]
        print(f"{k:12s} n={len(v):3d} min={min(v):.4g} mean={st.mean(v):.4g} "
              f"sd={st.pstdev(v):.4g} max={max(v):.4g}")
    q = [p["Qpuf"] for p in d.values() if "Qpuf" in p]
    vdd = max(q)
    ones = sum(x > vdd / 2 for x in q)
    mid = [x for x in q if 0.1 * vdd < x < 0.9 * vdd]
    print(f"Qpuf ones {ones}/{len(q)}  unresolved {len(mid)}")


def compare(a, b):
    diff, dx, dv = [], [], []
    for p in sorted(set(a) & set(b)):
        va, vb = a[p]["Qpuf"], b[p]["Qpuf"]
        vdd = max(va, vb)
        if (va > vdd / 2) != (vb > vdd / 2):
            diff.append(p)
        dx.append(b[p]["dXhold"] - a[p]["dXhold"])
        dv.append(b[p]["dVpuf"] - a[p]["dVpuf"])
    print(f"== B vs A: Qpuf differs at {len(diff)} points {diff}")
    print(f"dXhold B-A mean {st.mean(dx):.3g} sd {st.pstdev(dx):.3g} max|.| {max(map(abs, dx)):.3g}")
    print(f"dVpuf  B-A mean {st.mean(dv):.3g} sd {st.pstdev(dv):.3g} max|.| {max(map(abs, dv)):.3g}")
    weak = sorted(a.items(), key=lambda t: abs(t[1]["dVpuf"]))[:5]
    print("weakest |dVpuf| in A:", [(p, round(v["dVpuf"], 6)) for p, v in weak])


if __name__ == "__main__":
    A = load(sys.argv[1]); stats(A, sys.argv[1])
    if len(sys.argv) > 2:
        B = load(sys.argv[2]); stats(B, sys.argv[2]); compare(A, B)
