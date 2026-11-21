"""Stage F: butterfly-curve SNM (Seevinck 45-degree rotation) from ADE waveform CSV export.
Columns: /QX_fbc, /QBX_fbc (FBC cell), /Q_sram, /QB_sram (6T); x = vin.
Half A (QIN -> ... -> QBX / QB) and half B (QBIN -> ... -> QX / Q).
Usage: python analyze_stage_F.py stage_F_vwl_0.csv [more.csv]"""
import sys, csv, numpy as np

def load(f):
    r = list(csv.reader(open(f))); h = r[0]; d = np.array([[float(v) for v in row] for row in r[1:] if row])
    return {h[i][:-2]: (d[:, i], d[:, i + 1]) for i in range(0, len(h), 2)}

def snm(x, fA, fB):
    """curve 1: (x, fA(x)); curve 2: (fB(y), y). Returns (upper-left lobe, lower-right lobe) square sides."""
    c1 = np.c_[x, fA]; c2 = np.c_[fB, x]
    rot = lambda c: ((c[:, 1] - c[:, 0]) / np.sqrt(2), (c[:, 0] + c[:, 1]) / np.sqrt(2))
    u1, v1 = rot(c1); u2, v2 = rot(c2)
    o1, o2 = np.argsort(u1), np.argsort(u2)
    ug = np.linspace(max(u1.min(), u2.min()), min(u1.max(), u2.max()), 4001)
    d = np.interp(ug, u1[o1], v1[o1]) - np.interp(ug, u2[o2], v2[o2])
    # the curves cross at u=0 (metastable point); each side is one lobe
    return np.abs(d[ug > 0]).max() / np.sqrt(2), np.abs(d[ug < 0]).max() / np.sqrt(2)

for f in sys.argv[1:]:
    w = load(f)
    # parametric exports name columns "/QX_fbc (wfbc=2e-07)"; plain exports "/QX_fbc"
    sfx = sorted({k[len("/QX_fbc"):] for k in w if k.startswith("/QX_fbc")})
    print(f"== {f}")
    for s in sfx:
        x = w["/QX_fbc" + s][0]
        for name, a, b in [("FBC 8T", "/QBX_fbc", "/QX_fbc"), ("6T", "/QB_sram", "/Q_sram")]:
            ya, yb = w[a + s][1], w[b + s][1]
            s1, s2 = snm(x, ya, yb)
            print(f"  {s.strip() or '-'} {name}: SNM = {min(s1, s2)*1e3:.1f} mV (lobes {s1*1e3:.1f} / {s2*1e3:.1f}); out high {ya.max()*1e3:.0f} mV, out low {ya.min()*1e3:.2f} mV")
