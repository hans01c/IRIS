"""splice_srcnet_pex.py - put a PEX (C+CC) ws_macro netlist into a copy of the full-chip LVS source netlist,
so that ppa_v8.py step 7 simulates the extracted Weight SRAM macro (use with ppa_v8.py --srcnet OUT).
Usage: python3 splice_srcnet_pex.py SRCNET PEXNET OUT [--cell ws_macro]
  SRCNET  full-chip LVS source netlist (ppa default /tmp/$USER/calibre_chip_lvs/chip_top.src.net)
  PEXNET  Calibre PEX netlist of ws_macro: extraction C+CC (no R), format HSPICE or SPICE, ground node VSS,
          case-sensitive rules (pex_case.rules). .include files are read in.
What it does: every subckt of PEXNET is renamed pex_<name> (periphery cells shared with dm/da keep their
schematic version), node / instance names are made Spectre-safe, and a new 'ws_macro' subckt with the SAME
pin order as the schematic one calls pex_ws_macro, pins matched by name (case-insensitive, <> [] _ equal).
Prints C total for a check and fails on any pin it cannot match."""
import os, re, sys, argparse

ap = argparse.ArgumentParser()
ap.add_argument('srcnet'); ap.add_argument('pexnet'); ap.add_argument('out')
ap.add_argument('--cell', default='ws_macro')
a = ap.parse_args()


def read_lines(path, seen=None):
    """lines with '+' continuations joined and .include / .inc files read in (recursive)"""
    seen = seen or set()
    path = os.path.abspath(path)
    if path in seen:
        return []
    seen.add(path)
    out = []
    for raw in open(path, errors='replace'):
        s = raw.rstrip('\n')
        if s.startswith('+') and out:
            out[-1] += ' ' + s[1:]
            continue
        m = re.match(r'\s*\.inc(lude)?\s+["\']?([^"\'\s]+)', s, re.I)
        if m:
            f = m.group(2)
            f = f if os.path.isabs(f) else os.path.join(os.path.dirname(path), f)
            out += read_lines(f, seen)
            continue
        out.append(s)
    return out


key = lambda n: re.sub(r'[<>\[\]_]+', '_', n.lower()).strip('_')
safe = lambda n: re.sub(r'[^A-Za-z0-9_<>\[\]!]', '_', n)
NN = {'m': 5, 'c': 3, 'r': 3, 'd': 3, 'q': 4, 'l': 3}      # tokens 1..k-1 are nodes

pex = read_lines(a.pexnet)
subs, cur, ctot, ncap, ndev = {}, None, 0.0, 0, 0
for s in pex:
    t = re.sub(r'\s\$.*$', '', s.strip())
    if not t or t.startswith('*'):
        continue
    low = t.lower()
    if low.startswith('.subckt'):
        p = t.split(); cur = p[1]
        subs[cur] = {'pins': [x for x in p[2:] if '=' not in x], 'body': []}
    elif low.startswith('.ends'):
        cur = None
    elif cur:
        subs[cur]['body'].append(t)
top = next((k for k in subs if k.lower() == a.cell.lower()), None)
assert top, 'no .subckt %s in %s (subckts: %s)' % (a.cell, a.pexnet, list(subs)[:10])
low_names = {k.lower() for k in subs}
blk = []
for n, d in subs.items():
    blk.append('.SUBCKT pex_%s %s' % (n, ' '.join(safe(x) for x in d['pins'])))
    for t in d['body']:
        toks = t.split()
        c0 = toks[0][:1].lower()
        if c0 == 'x':
            prm = [x for x in toks if '=' in x]
            p = [x for x in toks if '=' not in x and x != '/']
            cell = p[-1].lstrip('/')
            cell = 'pex_' + cell if cell.lower() in low_names else cell
            blk.append(' '.join([safe(p[0])] + [safe(x) for x in p[1:-1]] + [cell] + prm))
            if n == top:
                ndev += 1
        elif c0 in NN:
            k = NN[c0]
            blk.append(' '.join(safe(x) if i < k else x for i, x in enumerate(toks)))
            if c0 == 'c' and n == top:
                ncap += 1
                v = re.match(r'([0-9.eE+-]+)([a-zA-Z]*)', toks[3].split('=')[-1]) if len(toks) > 3 else None
                if v:
                    sc = {'f': 1e-15, 'a': 1e-18, 'p': 1e-12, 'n': 1e-9, 'u': 1e-6}.get(v.group(2)[:1].lower(), 1.0)
                    ctot += float(v.group(1)) * sc
            if c0 == 'm' and n == top:
                ndev += 1
        elif c0 == 'r' or t.startswith('.'):
            blk.append(t)
    blk.append('.ENDS pex_%s' % n)
    blk.append('')
if any(l.split()[0][:1].lower() == 'r' for l in blk if l and not l.startswith('.')):
    print('WARNING: PEX netlist has resistors (R+C+CC): it runs, but much slower than C+CC')

src = read_lines(a.srcnet)
# schematic pin order of the cell, and drop its old definition
spins, keep, skip = None, [], False
for s in src:
    t = s.strip(); low = t.lower()
    if low.startswith('.subckt') and t.split()[1].lower() == a.cell.lower():
        spins = [x for x in t.split()[2:] if '=' not in x]; skip = True; continue
    if skip:
        if low.startswith('.ends'):
            skip = False
        continue
    keep.append(s)
assert spins, 'no .subckt %s in %s' % (a.cell, a.srcnet)
pp = {key(x): safe(x) for x in subs[top]['pins']}
miss = [x for x in spins if key(x) not in pp]
extra = sorted(set(pp) - {key(x) for x in spins})
assert not miss, 'schematic pins not found in the PEX top: %s' % miss
if extra:
    print('note: PEX pins not on the schematic cell (left floating inside): %s' % extra)
inv = {key(x): x for x in spins}
call = [inv.get(key(x), 'nc_' + safe(x)) for x in subs[top]['pins']]
wrap = ['.SUBCKT %s %s' % (a.cell, ' '.join(spins)), 'xpex %s pex_%s' % (' '.join(call), top), '.ENDS %s' % a.cell, '']
# put the PEX block + wrapper where the old definition was (before the first .subckt is fine too)
i = next(j for j, s in enumerate(keep) if s.strip().lower().startswith('.subckt'))
out = keep[:i] + ['* ---- %s from PEX %s' % (a.cell, a.pexnet)] + blk + wrap + keep[i:]
open(a.out, 'w').write('\n'.join(out) + '\n')
print('%s: %d PEX subckts, top %s: %d devices, %d caps, C total %.1f fF | pins %d matched'
      % (a.out, len(subs), top, ndev, ncap, ctot * 1e15, len(spins)))
print('next: python3 ppa_v8.py ... --srcnet %s' % os.path.abspath(a.out))
