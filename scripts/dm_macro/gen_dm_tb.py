#!/usr/bin/env python3
"""gen_dm_tb.py - stimulus, save list and ADE outputs for the dm_macro (DOMEM) testbench.

The tb schematic holds only the macro (instance IDM), a vdc V_VDD (DC = vdd) on net VDD, VSS on gnd!,
and a wire label on every macro pin with the pin's own name. Everything else comes from the files
this script writes (ADE: Setup -> Simulation Files -> Definition Files, and Outputs -> Import):

  dm_stim<sfx>.scs      pwl sources on every input pin, load caps on dm_sensed<15:0>
  dm_save<sfx>.scs      Spectre save of every signal the outputs use (use with Save = selected)
  dm_outputs<sfx>.csv   ADE outputs: timing, bitline margins, read words, energy, leakage
  dm_ic<sfx>.scs        only with --init ic: initial state of all 256 cells
  dm_plan<sfx>.md/json  the cycle table, expected read words and the checks (json: dm_tb_report.py)

The sequence follows rtl/periph_ctrl.v, one clock per phase (T_DM_WR = T_DM_RD = 24'h111111):
  WRITE  PREP GAP ACCESS RELEASE RECOVER        dm_wdrv_en in PREP..RELEASE, dm_wwl[row] in ACCESS
  READ   PREP GAP ACCESS SENSE CAPTURE RELEASE RECOVER
         dm_pre in PREP, dm_rwl[row] in ACCESS..CAPTURE, dm_sae in SENSE..CAPTURE;
         dm_sensed is captured at the clock edge that ends CAPTURE.
Controls change tco after each clock edge (they come from flops through gates and wires).

Usage:
  python3 gen_dm_tb.py                                   # defaults: --out tb, init by a write of all rows
  python3 gen_dm_tb.py --nodes dm_nodes_calibre.json --init ic --sfx _calibre --out tb
"""
import argparse, json, os

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument('--out', default='tb', help='output folder (default tb)')
ap.add_argument('--sfx', default='', help='file name suffix, e.g. _calibre')
ap.add_argument('--tclk', type=float, default=5e-9, help='clock period (default 5 ns = 200 MHz)')
ap.add_argument('--tco', type=float, default=0.5e-9, help='control delay after the clock edge (default 0.5 ns, assumed)')
ap.add_argument('--tr', type=float, default=50e-12, help='input edge time (default 50 ps)')
ap.add_argument('--cload', default='5f', help='load on each dm_sensed pin (default 5f)')
ap.add_argument('--ops', default='W0:5555,R0,R1,W0:AAAA,R0',
                help='operations: Wrow:hexdata or Rrow (default W0:5555,R0,R1,W0:AAAA,R0)')
ap.add_argument('--init', choices=['write', 'ic'], default='write',
                help='start state: write = all 16 rows written at once in the first cycles (no node names '
                     'needed); ic = initial conditions on the cell nodes (needs --nodes)')
ap.add_argument('--init-data', default='AAAA', help='hex word every row holds at the start (default AAAA)')
ap.add_argument('--cols', default='0,15', help='columns measured in detail (default 0,15: near and far end of the WL)')
ap.add_argument('--inst', default='IDM', help='macro instance name in the tb (default IDM)')
ap.add_argument('--supply', default='V_VDD', help='supply source instance in the tb (default V_VDD)')
ap.add_argument('--nodes', help='dm_nodes.json from dm_nodes.py: adds cell-node outputs (write time, read disturb)')
ap.add_argument('--dv-min', type=float, default=0.05, help='bitline difference the sense amp needs, V (default 0.05, B08 test)')
a = ap.parse_args()

T, TCO, TR = a.tclk, a.tco, a.tr
INST, SUP = a.inst, a.supply
COLS = [int(c) for c in a.cols.split(',')]
INIT = int(a.init_data, 16)
NODES = None
if a.nodes:
    NODES = json.load(open(a.nodes))['cells']
if a.init == 'ic' and not NODES:
    ap.error('--init ic needs --nodes (run dm_nodes.py first)')


def g(x):
    """time in seconds, short"""
    return '%.6g' % x


HALF = '(VAR("vdd") / 2)'
VDD = 'VAR("vdd")'


def vt(sig):
    return 'VT("%s")' % sig


def pin(name):                       # top-level net
    return '/' + name


def net(name):                       # net inside the macro
    return '/%s/%s' % (INST, name)


def cross(sig, t0, t1, lvl, edge):
    return 'cross(clip(%s %s %s) %s 1 "%s")' % (vt(sig), g(t0), g(t1), lvl, edge)


def cell(r, c, n):
    """ADE path of a cell node (Q or QB), or None"""
    if not NODES:
        return None
    e = NODES.get('%d,%d' % (r, c))
    return e[n]['ade'] if e and n in e else None


# ------------------------------------------------------------------ schedule
ops = []
for tok in a.ops.split(','):
    tok = tok.strip().upper()
    if tok[0] == 'W':
        row, data = tok[1:].split(':')
        ops.append(('W', int(row), int(data, 16)))
    elif tok[0] == 'R':
        ops.append(('R', int(tok[1:]), None))
    else:
        ap.error('bad op ' + tok)
    if not 0 <= ops[-1][1] <= 15:
        ap.error('row out of range in ' + tok)

hi = {}                              # signal -> list of [c0, c1) high intervals, in cycles
def on(sig, c0, c1):
    hi.setdefault(sig, []).append((c0, c1))

wdata = [(0, INIT if a.init == 'write' else 0)]       # (cycle, word on m_wdata from that cycle)
table = []                           # (cycle, phase, op, active signals)
mem = [INIT] * 16
plan_ops = []
cyc = 0
if a.init == 'write':
    on('dm_wdrv_en', 0, 3)
    for r in range(16):
        on('dm_wwl<%d>' % r, 1, 2)
    table += [(0, 'INIT prep', 'write all rows 0x%04X' % INIT, 'dm_wdrv_en'),
              (1, 'INIT access', '', 'dm_wdrv_en, dm_wwl<15:0>'),
              (2, 'INIT release', '', 'dm_wdrv_en'),
              (3, 'INIT recover', '', '-')]
    cyc = 4
else:
    table.append((0, 'IDLE', 'start from dm_ic (all rows 0x%04X)' % INIT, '-'))
    cyc = 1

for k, (kind, r, d) in enumerate(ops, 1):
    s = cyc
    if kind == 'W':
        wdata.append((s, d))
        on('dm_wdrv_en', s, s + 4)
        on('dm_wwl<%d>' % r, s + 2, s + 3)
        names = ['PREP', 'GAP', 'ACCESS', 'RELEASE', 'RECOVER']
        acts = ['dm_wdrv_en', 'dm_wdrv_en', 'dm_wdrv_en, dm_wwl<%d>' % r, 'dm_wdrv_en', '-']
        old = mem[r]
        mem[r] = d
        plan_ops.append({'id': 'W%d' % k, 'kind': 'W', 'row': r, 'data': d, 'old': old, 'start': s, 'len': 5})
        desc = 'W%d: write row %d = 0x%04X (was 0x%04X)' % (k, r, d, old)
    else:
        on('dm_pre', s, s + 1)
        on('dm_rwl<%d>' % r, s + 2, s + 5)
        on('dm_sae', s + 3, s + 5)
        names = ['PREP', 'GAP', 'ACCESS', 'SENSE', 'CAPTURE', 'RELEASE', 'RECOVER']
        acts = ['dm_pre', '-', 'dm_rwl<%d>' % r, 'dm_rwl<%d>, dm_sae' % r, 'dm_rwl<%d>, dm_sae (captured at the end)' % r,
                '-', '-']
        plan_ops.append({'id': 'R%d' % k, 'kind': 'R', 'row': r, 'expect': mem[r], 'start': s, 'len': 7})
        desc = 'R%d: read row %d, expect 0x%04X' % (k, r, mem[r])
    for i, (n, act) in enumerate(zip(names, acts)):
        table.append((s + i, n, desc if i == 0 else '', act))
    cyc += len(names)
idle0 = cyc
table += [(cyc, 'IDLE', 'leakage window', '-'), (cyc + 1, 'IDLE', '', '-')]
NCYC = cyc + 2
TSTOP = NCYC * T

# ------------------------------------------------------------------ stimulus
def pwl_intervals(iv):
    iv = sorted(iv)
    merged = []
    for c0, c1 in iv:
        if merged and c0 <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(merged[-1][1], c1))
        else:
            merged.append((c0, c1))
    pts = ['0 0']
    for c0, c1 in merged:
        t0, t1 = c0 * T + TCO, c1 * T + TCO
        pts += ['%s 0' % g(t0), '%s vdd' % g(t0 + TR), '%s vdd' % g(t1), '%s 0' % g(t1 + TR)]
    return pts


def esc(n):
    return n.replace('<', '\\<').replace('>', '\\>')


def iname(n):
    return 'V_' + n.replace('<', '_').replace('>', '')


inputs = ['dm_wwl<%d>' % r for r in range(16)] + ['dm_rwl<%d>' % r for r in range(16)] + \
         ['dm_pre', 'dm_sae', 'dm_wdrv_en']
os.makedirs(a.out, exist_ok=True)
L = ['// dm_macro tb stimulus, written by scripts/dm_macro/gen_dm_tb.py; do not edit by hand.',
     '// ops %s, init %s 0x%04X, tclk %s, tco %s, edges %s; tran stop = %s'
     % (a.ops, a.init, INIT, g(T), g(TCO), g(TR), g(TSTOP)),
     '// Uses the design variable vdd. Add this file in ADE: Setup -> Simulation Files -> Definition Files.',
     'simulator lang=spectre']
for n in inputs:
    if n in hi:
        L.append('%s (%s 0) vsource type=pwl wave=[%s]' % (iname(n), esc(n), ' '.join(pwl_intervals(hi[n]))))
    else:
        L.append('%s (%s 0) vsource dc=0' % (iname(n), esc(n)))
for c in range(16):
    pts, prev = [], None
    for cy, word in wdata:
        b = (word >> c) & 1
        if prev is None:
            pts.append('0 %s' % ('vdd' if b else '0'))
        elif b != prev:
            t0 = cy * T + TCO
            pts += ['%s %s' % (g(t0), 'vdd' if prev else '0'), '%s %s' % (g(t0 + TR), 'vdd' if b else '0')]
        prev = b
    n = 'm_wdata<%d>' % c
    L.append('%s (%s 0) vsource type=pwl wave=[%s]' % (iname(n), esc(n), ' '.join(pts)))
for c in range(16):
    L.append('C_dm_sensed_%d (%s 0) capacitor c=%s' % (c, esc('dm_sensed<%d>' % c), a.cload))
stim = os.path.join(a.out, 'dm_stim%s.scs' % a.sfx)
open(stim, 'w', newline='\n').write('\n'.join(L) + '\n')

# ------------------------------------------------------------------ outputs
OUT = []                             # (name, expression)
plot = []                            # waveforms to plot (net rows)
for p in ['dm_wdrv_en', 'dm_wwl<0>', 'dm_pre', 'dm_rwl<0>', 'dm_sae']:
    plot.append(pin(p))
for n in ['we', 'wwl<0>', 'preb', 'rwl<0>', 'sae']:
    plot.append(net(n))
for c in COLS:
    plot += [net('bla<%d>' % c), net('blba<%d>' % c), net('blr<%d>' % c), net('blbr<%d>' % c), pin('dm_sensed<%d>' % c)]
    for r in sorted({o['row'] for o in plan_ops}):
        for q in ('Q', 'QB'):
            if cell(r, c, q):
                plot.append(cell(r, c, q))
E = '((- %s) * integ(IT("/%s/PLUS") %s %s))'
checks = []
for o in plan_ops:
    s, r, k = o['start'], o['row'], o['id']
    t_op0, t_op1 = s * T, (s + o['len']) * T
    if o['kind'] == 'W':
        a0, a1 = (s + 2) * T, (s + 3) * T
        wl_int = cross(net('wwl<%d>' % r), a0, a1 + TCO, HALF, 'rising')
        OUT.append(('%s_t_wl' % k, '(%s - %s)' % (wl_int, cross(pin('dm_wwl<%d>' % r), a0, a1, HALF, 'rising'))))
        checks.append({'out': '%s_t_wl' % k, 'max': T, 'what': 'dm_wwl pin to internal wwl, within a clock'})
        en = cross(pin('dm_wdrv_en'), s * T, (s + 1) * T, HALF, 'rising')
        for c in COLS:
            b, ob = (o['data'] >> c) & 1, (o['old'] >> c) & 1
            low = 'blba<%d>' % c if b else 'bla<%d>' % c          # data 1 -> BLB_A low -> Q = 1
            OUT.append(('%s_t_bl_c%d' % (k, c), '(%s - %s)' % (cross(net(low), s * T, (s + 2) * T, '(0.1 * %s)' % VDD,
                                                                      'falling'), en)))
            checks.append({'out': '%s_t_bl_c%d' % (k, c), 'max': 2 * T,
                           'what': 'write driver pulls %s to 10 %% VDD before the WL rises (PREP + GAP)' % low})
            OUT.append(('%s_Vbl_c%d' % (k, c), 'value(%s %s)' % (vt(net(low)), wl_int)))
            checks.append({'out': '%s_Vbl_c%d' % (k, c), 'max': 0.1, 'what': '%s at the WL rise' % low})
            q = cell(r, c, 'Q')
            if q and b != ob:
                OUT.append(('%s_t_write_c%d' % (k, c), '(%s - %s)' % (
                    cross(q, a0, a1 + T, HALF, 'rising' if b else 'falling'), wl_int)))
                checks.append({'out': '%s_t_write_c%d' % (k, c), 'max': T - 2 * TR,
                               'what': 'cell flips while the WL is on (ACCESS)'})
        OUT.append(('%s_E' % k, E % (VDD, SUP, g(t_op0), g(t_op1))))
    else:
        tc = (s + 5) * T                                           # capture edge
        a0 = (s + 2) * T
        rwl_int = cross(net('rwl<%d>' % r), a0, a0 + T, HALF, 'rising')
        sae_int = cross(net('sae'), (s + 3) * T, (s + 4) * T, HALF, 'rising')
        OUT.append(('%s_t_rwl' % k, '(%s - %s)' % (rwl_int, cross(pin('dm_rwl<%d>' % r), a0, a0 + T, HALF, 'rising'))))
        checks.append({'out': '%s_t_rwl' % k, 'max': T, 'what': 'dm_rwl pin to internal rwl, within a clock'})
        tpre = (s + 1) * T + TCO
        for c in COLS:
            b = (o['expect'] >> c) & 1
            blr, blbr = net('blr<%d>' % c), net('blbr<%d>' % c)
            hi_, lo_ = (blr, blbr) if b else (blbr, blr)             # Q = 1 keeps BL_B high
            OUT.append(('%s_Vpre_c%d' % (k, c), '(%s - min(value(%s %s) value(%s %s)))'
                        % (VDD, vt(blr), g(tpre), vt(blbr), g(tpre))))
            checks.append({'out': '%s_Vpre_c%d' % (k, c), 'max': 0.01, 'what': 'BL_B pair within 10 mV of VDD when precharge ends'})
            OUT.append(('%s_dV_c%d' % (k, c), 'value((%s - %s) %s)' % (vt(hi_), vt(lo_), sae_int)))
            checks.append({'out': '%s_dV_c%d' % (k, c), 'min': a.dv_min,
                           'what': 'bitline difference at SAE, right sign (assumed sense-amp need)'})
            for mv in (50, 100):
                OUT.append(('%s_t%dmV_c%d' % (k, mv, c), '(cross(clip(abs((%s - %s)) %s %s) %g 1 "rising") - %s)'
                            % (vt(blr), vt(blbr), g(a0), g(tc), mv / 1000.0, rwl_int)))
            checks.append({'out': '%s_t%dmV_c%d' % (k, 50, c), 'max': T, 'what': '50 mV within ACCESS'})
            lowq = cell(r, c, 'QB' if b else 'Q')
            if lowq:
                OUT.append(('%s_bump_c%d' % (k, c), 'ymax(clip(%s %s %s))' % (vt(lowq), g(a0), g(tc + T))))
                checks.append({'out': '%s_bump_c%d' % (k, c), 'max': 0.3,
                               'what': 'rise of the 0 node during the read (read disturb), V (limit assumed)'})
        tsm = tc - 50e-12
        bitv = ['(value(%s %s) / %s)' % (vt(pin('dm_sensed<%d>' % c)), g(tsm), VDD) for c in range(16)]
        OUT.append(('%s_word' % k, '(' + ' + '.join('%s * %d' % (bv, 1 << c) for c, bv in enumerate(bitv)) + ')'))
        checks.append({'out': '%s_word' % k, 'eq': o['expect'], 'what': 'read word at the capture edge'})
        OUT.append(('%s_nerr' % k, '(' + ' + '.join('abs((%s - %d))' % (bv, (o['expect'] >> c) & 1)
                                                    for c, bv in enumerate(bitv)) + ')'))
        checks.append({'out': '%s_nerr' % k, 'max': 0.5, 'what': 'sum of bit errors at the capture edge'})
        ones = [c for c in range(16) if (o['expect'] >> c) & 1]
        if ones:
            mc = max([c for c in COLS if c in ones] or ones)
            sen = pin('dm_sensed<%d>' % mc)
            rise = cross(sen, (s + 3) * T, tc, HALF, 'rising')
            OUT.append(('%s_t_sense_c%d' % (k, mc), '(%s - %s)' % (rise, cross(pin('dm_sae'), (s + 3) * T, (s + 4) * T,
                                                                                  HALF, 'rising'))))
            OUT.append(('%s_setup_c%d' % (k, mc), '(%s - %s)' % (g(tc), rise)))
            checks.append({'out': '%s_setup_c%d' % (k, mc), 'min': 0.0, 'what': 'dm_sensed valid before the capture edge'})
            OUT.append(('%s_hold_c%d' % (k, mc), '(%s - %s)' % (cross(sen, tc, tc + T, HALF, 'falling'), g(tc))))
            checks.append({'out': '%s_hold_c%d' % (k, mc), 'min': 0.0, 'what': 'dm_sensed still valid after the capture edge'})
        OUT.append(('%s_E' % k, E % (VDD, SUP, g(t_op0), g(t_op1))))
OUT.append(('P_leak', '((- %s) * average(clip(IT("/%s/PLUS") %s %s)))' % (VDD, SUP, g(idle0 * T + 1e-9), g(TSTOP))))
for o in plan_ops:
    OUT.append(('%s_Edyn' % o['id'], '(%s_E - (P_leak * %s))' % (o['id'], g(o['len'] * T))))

with open(os.path.join(a.out, 'dm_outputs%s.csv' % a.sfx), 'w', newline='\n') as f:
    f.write('Name,Type,Output,Plot,Save\n')
    for p in plot:
        f.write(',net,%s,t,\n' % p)
    for n, e in OUT:
        f.write('%s,expr,%s,t,\n' % (n, e))

# ------------------------------------------------------------------ save list
import re
sigs = set(plot)
for _, e in OUT:
    sigs.update(re.findall(r'VT\("([^"]+)"\)', e))
cur = set(re.findall(r'IT\("/([^"/]+)/PLUS"\)', ' '.join(e for _, e in OUT)))


def ade2scs(p):
    for r in range(16):
        for c in range(16):
            for q in ('Q', 'QB'):
                if NODES and cell(r, c, q) == p:
                    return NODES['%d,%d' % (r, c)][q]['scs']
    return '.'.join(esc(x) for x in p.strip('/').split('/'))


S = ['// dm_macro tb: Spectre save of every signal dm_outputs%s.csv uses (gen_dm_tb.py).' % a.sfx,
     '// ADE: Definition Files, next to dm_stim%s.scs; Outputs -> Save All -> select "selected".' % a.sfx,
     'simulator lang=spectre']
names = sorted(ade2scs(p) for p in sigs) + ['%s:p' % c for c in sorted(cur)]
for i in range(0, len(names), 8):
    S.append('save ' + ' '.join(names[i:i + 8]))
open(os.path.join(a.out, 'dm_save%s.scs' % a.sfx), 'w', newline='\n').write('\n'.join(S) + '\n')

# ------------------------------------------------------------------ initial conditions
if a.init == 'ic':
    I = ['// dm_macro tb: every cell starts resolved at 0x%04X (gen_dm_tb.py --init ic).' % INIT,
         '// ADE: Definition Files; tran ic = all (default), skipdc = no.', 'simulator lang=spectre']
    for r in range(16):
        parts = []
        for c in range(16):
            e = NODES.get('%d,%d' % (r, c))
            if not e:
                continue
            b = (INIT >> c) & 1
            parts += ['%s=%s' % (e['Q']['scs'], 'vdd' if b else '0'), '%s=%s' % (e['QB']['scs'], '0' if b else 'vdd')]
        if parts:
            I.append('ic ' + ' '.join(parts))
    open(os.path.join(a.out, 'dm_ic%s.scs' % a.sfx), 'w', newline='\n').write('\n'.join(I) + '\n')

# ------------------------------------------------------------------ plan
plan = {'tclk': T, 'tco': TCO, 'tr': TR, 'tstop': TSTOP, 'init': a.init, 'init_data': INIT, 'cols': COLS,
        'ops': plan_ops, 'checks': checks, 'outputs': [n for n, _ in OUT]}
json.dump(plan, open(os.path.join(a.out, 'dm_plan%s.json' % a.sfx), 'w'), indent=1)
M = ['# dm_macro testbench plan%s' % (' (%s)' % a.sfx.strip('_') if a.sfx else ''), '',
     'Written by `gen_dm_tb.py`. Clock %s ns (one phase per clock, as `T_DM_WR` / `T_DM_RD` = `24\'h111111`), '
     'controls change %s ns after each edge, edges %s ps. **Transient stop time: %s ns.**'
     % (g(T * 1e9), g(TCO * 1e9), g(TR * 1e12), g(TSTOP * 1e9)), '',
     'Start state: %s.' % ('all 16 rows written with 0x%04X in cycles 0-3 (every word line on at once)' % INIT
                           if a.init == 'write' else 'initial conditions, every row 0x%04X (`dm_ic%s.scs`)' % (INIT, a.sfx)),
     '', '| Cycle | t (ns) | Phase | Operation | Controls high |', '|---|---|---|---|---|']
for cy, ph, op, act in table:
    M.append('| %d | %s | %s | %s | %s |' % (cy, g(cy * T * 1e9), ph, op, act))
M += ['', 'Polarity used: `m_wdata<c>` = 1 pulls BL_A-bar (`blba<c>`) low and stores Q = 1; a stored 1 keeps '
      '`blr<c>` high on a read and gives `dm_sensed<c>` = 1 (as `macro_models.v`). If the first read word comes out '
      'inverted, this assumption is wrong: check the write driver and sense amp polarity before anything else.', '',
      '## Checks (`dm_tb_report.py`)', '', '| Output | Pass if | What |', '|---|---|---|']
for ch in checks:
    cond = ('= 0x%04X' % ch['eq']) if 'eq' in ch else ('< %s' % g(ch['max'])) if 'max' in ch else ('> %s' % g(ch['min']))
    M.append('| `%s` | %s | %s |' % (ch['out'], cond, ch['what']))
open(os.path.join(a.out, 'dm_plan%s.md' % a.sfx), 'w', newline='\n', encoding='utf-8').write('\n'.join(M) + '\n')

print('wrote %s/: dm_stim%s.scs, dm_save%s.scs, dm_outputs%s.csv (%d outputs, %d waveforms), dm_plan%s.md/json%s'
      % (a.out, a.sfx, a.sfx, a.sfx, len(OUT), len(plot), a.sfx, (', dm_ic%s.scs' % a.sfx) if a.init == 'ic' else ''))
print('transient stop time %s ns, %d cycles' % (g(TSTOP * 1e9), NCYC))
