"""analyze_ws_macro_sa.py - sense amp readout check of the post-PEX ws_macro (reports/weight_sram/results_ws_macro_sa.md).

Reads ADE Assembler CSV exports made with reports/weight_sram/setup/ws_macro_outputs_all.csv.
  python3 analyze_ws_macro_sa.py MC.csv [--vdd 0.85]                    # one MC run (written as A): read / PUF readback errors, U
  python3 analyze_ws_macro_sa.py A.csv B.csv --vdd 1.0                   # MC pair, same seed, data inverted:
                                                                        # PUF bits that differ between A and B (remanence)
Row 0 is written 0/1 alternating: A = <*8>(D1,WDLB) -> odd columns 1; B = <*8>(WDLB,D1) -> even columns 1."""
import csv, sys, argparse, collections


def load(path):
    D = collections.defaultdict(dict)
    for r in csv.reader(open(path)):
        if len(r) < 4 or not r[0].isdigit():
            continue
        try:
            D[int(r[0])][r[2]] = float(r[3])
        except ValueError:
            pass
    return D


def bits(d, vdd):
    return [int(d['Qpuf' if c == 0 else 'Qpuf_c%d' % c] > vdd / 2) for c in range(16)]


def check(D, vdd, odd_one):
    rd = pr = ones = 0
    for p in sorted(D):
        d, q = D[p], bits(D[p], vdd)
        ones += sum(q)
        for c in range(16):
            want = c % 2 if odd_one else 1 - c % 2
            if round(d['rd_c%d' % c] / vdd) != want:
                rd += 1
            if int(d['pufrd_c%d' % c] > vdd / 2) != q[c]:
                pr += 1
    n = 16 * len(D)
    dv = [abs(D[p]['dV_at_sae']) for p in D if 'dV_at_sae' in D[p]]
    print('%d points: read errors %d/%d, PUF readback errors %d/%d, U %d/%d = %.1f %%, min |dV_at_sae| %.1f mV'
          % (len(D), rd, n, pr, n, ones, n, 100.0 * ones / n, 1e3 * min(dv) if dv else float('nan')))


ap = argparse.ArgumentParser()
ap.add_argument('csv', nargs='+')
ap.add_argument('--vdd', type=float, default=1.0)
a = ap.parse_args()
if len(a.csv) == 1:
    check(load(a.csv[0]), a.vdd, True)
else:
    A, B = load(a.csv[0]), load(a.csv[1])
    check(A, a.vdd, True); check(B, a.vdd, False)
    flips = follow = 0; per = [0] * 16
    for p in sorted(set(A) & set(B)):
        qa, qb = bits(A[p], a.vdd), bits(B[p], a.vdd)
        for c in range(16):
            if qa[c] != qb[c]:
                flips += 1; per[c] += 1
                follow += qa[c] == c % 2          # A wrote c%2, B wrote 1-c%2
    n = 16 * len(set(A) & set(B))
    print('A vs B: %d/%d PUF bits differ (%.1f %%), %d of them follow the written data; per column %s'
          % (flips, n, 100.0 * flips / n, follow, per))
