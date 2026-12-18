#!/usr/bin/env python3
"""dm_tb_report.py - ADE results of the dm_macro tb -> one markdown table with the checks of the plan.

  python3 dm_tb_report.py tb/dm_plan.json sch=results_sch.csv pex=results_pex.csv > dm_tb_results.md

PLAN is the dm_plan*.json gen_dm_tb.py wrote with the outputs. Each further argument is LABEL=CSV
(or just CSV), an ADE Explorer / Assembler results export (right-click the results -> Export -> CSV).
The three usual layouts are read: one row per output with one column per corner ("Output" header),
one row per corner with one column per output, and the point / test / output / value rows of a
Monte Carlo export. Units: times in ps, voltages in mV, energy in fJ, power in uW, read words in hex.
ADE exports 4 significant digits, so a word above 9999 is compared within that resolution and shown
as "(4 digits)"; `_nerr` (one count per wrong bit) is the bit-exact check.
Only design-level numbers come out, so the table may go into reports/dm_macro/.
"""
import csv, json, math, re, sys

SI = {'a': 1e-18, 'f': 1e-15, 'p': 1e-12, 'n': 1e-9, 'u': 1e-6, 'm': 1e-3, 'k': 1e3, 'M': 1e6, 'G': 1e9}
SKIP_COLS = {'spec', 'weight', 'pass/fail', 'min', 'max', 'mean', 'std', 'unit', 'units', 'plot', 'save', 'type'}


def num(s):
    s = (s or '').strip()
    if not s:
        return None
    try:
        return float(s)
    except ValueError:
        m = re.match(r'^([-+0-9.eE]+)\s*([afpnumkMG])?[a-zA-Z]*$', s)
        if m:
            try:
                return float(m.group(1)) * SI.get(m.group(2) or '', 1.0)
            except ValueError:
                return None
    return None


def load(path, outs):
    """{column label: {output: value}}"""
    rows = [r for r in csv.reader(open(path, newline='', errors='replace')) if any(c.strip() for c in r)]
    res = {}
    for h, r in enumerate(rows):
        low = [c.strip().lower() for c in r]
        if 'output' in low:                                  # one row per output
            io = low.index('output')
            ipt = low.index('point') if 'point' in low else None
            cols = [j for j in range(io + 1, len(r)) if low[j] and low[j] not in SKIP_COLS]
            pts = {rr[ipt] for rr in rows[h + 1:] if ipt is not None and len(rr) > ipt}
            for rr in rows[h + 1:]:
                if len(rr) <= io or rr[io].strip() not in outs:
                    continue
                for j in cols:
                    if j < len(rr):
                        lab = r[j].strip() + ((' p' + rr[ipt]) if ipt is not None and len(pts) > 1 else '')
                        res.setdefault(lab, {})[rr[io].strip()] = num(rr[j])
            return res
        hit = [j for j, c in enumerate(r) if c.strip() in outs]
        if len(hit) >= 3:                                    # one row per corner
            other = [j for j in range(len(r)) if j not in hit]
            for k, rr in enumerate(rows[h + 1:], 1):
                lab = ' '.join(rr[j].strip() for j in other if j < len(rr) and rr[j].strip()) or 'row%d' % k
                res[lab] = {r[j].strip(): num(rr[j]) for j in hit if j < len(rr)}
            return res
    for rr in rows:                                          # Monte Carlo: point, test, output, value
        if len(rr) >= 4 and rr[0].strip().isdigit() and rr[2].strip() in outs:
            res.setdefault('pt' + rr[0].strip(), {})[rr[2].strip()] = num(rr[3])
    return res


def fmt(name, v):
    if v is None:
        return 'err'
    if name.endswith('_word'):
        w = int(round(v))
        return '0x%04X%s' % (w & 0xFFFF, '' if abs(v - w) < 0.25 else ' (?%.2f)' % v)
    if name.endswith('_nerr'):
        return '%.2f' % v
    if re.search(r'_E(dyn)?$', name):
        return '%.1f' % (v * 1e15)
    if name.startswith('P_'):
        return '%.2f' % (v * 1e6)
    if re.search(r'_(dV|Vpre|Vbl|bump)_', name):
        return '%.1f' % (v * 1e3)
    return '%.1f' % (v * 1e12)


def unit(name):
    if name.endswith('_word') or name.endswith('_nerr'):
        return ''
    if re.search(r'_E(dyn)?$', name):
        return 'fJ'
    if name.startswith('P_'):
        return 'uW'
    if re.search(r'_(dV|Vpre|Vbl|bump)_', name):
        return 'mV'
    return 'ps'


def cond(ch):
    n = ch['out']
    if 'eq' in ch:
        return '= 0x%04X' % ch['eq']
    if 'max' in ch:
        return '< %s %s' % (fmt(n, ch['max']).split(' ')[0], unit(n))
    return '> %s %s' % (fmt(n, ch['min']).split(' ')[0], unit(n))


def word_step(v):
    """ADE exports 4 significant digits: 21845 comes out as 21.85e3. Half the last digit is the
    resolution of an exported word; `_nerr` (one count per wrong bit) stays the bit-exact check."""
    if not v:
        return 0.25
    return max(0.25, 0.5 * 10 ** (math.floor(math.log10(abs(v))) - 3))


def word_ok(ch, v):
    return v is not None and abs(v - ch['eq']) <= word_step(v)


def ok(ch, v):
    if v is None:
        return False
    if 'eq' in ch:
        return word_ok(ch, v)
    if 'max' in ch:
        return v < ch['max']
    return v > ch['min']


if len(sys.argv) < 3:
    sys.exit(__doc__)
plan = json.load(open(sys.argv[1]))
outs = plan['outputs']
checks = {c['out']: c for c in plan['checks']}
cols = []                                                    # (label, {output: value})
for arg in sys.argv[2:]:
    lab, _, path = arg.rpartition('=')
    data = load(path, set(outs))
    if not data:
        sys.exit('%s: no output of the plan found (wrong plan, or an export layout this script does not know)' % path)
    for k, d in data.items():
        cols.append(('%s %s' % (lab, k) if lab else k, d))

L = ['| Output | Unit | Pass if | ' + ' | '.join(c[0] for c in cols) + ' |',
     '|---|---|---|' + '---|' * len(cols)]
fails = []
for n in outs:
    ch = checks.get(n)
    cells = []
    for lab, d in cols:
        if n not in d:                                       # not in this export: no verdict
            cells.append('-')
            continue
        v = d[n]
        s = fmt(n, v)
        if ch and 'eq' in ch and word_ok(ch, v) and word_step(v) > 0.25:
            s = '0x%04X (4 digits)' % ch['eq']               # rounded export, matches within resolution
        if ch and not ok(ch, v):
            s = '**%s FAIL**' % s
            fails.append((n, lab, s))
        cells.append(s)
    L.append('| `%s` | %s | %s | %s |' % (n, unit(n), cond(ch) if ch else '', ' | '.join(cells)))
print('dm_macro tb: tclk %.3g ns, %d checks x %d columns, %d fail' % (plan['tclk'] * 1e9, len(checks), len(cols), len(fails)))
print()
print('\n'.join(L))
if fails:
    print('\nFailing:')
    for n, lab, s in fails:
        print('- `%s` at %s: %s (%s)' % (n, lab, s.replace('**', ''), checks[n]['what']))
