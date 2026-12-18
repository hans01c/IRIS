#!/usr/bin/env python3
"""dm_nodes.py - find the storage nodes (Q, QB) of all 256 DOMEM cells in the dm_macro tb netlist.

Row and column come from the wiring, not from instance names (in the array, I11 is row 9): a cell is
in row r if its WL_A pin reaches the macro net wwl<r>, and in column c if its BL_A pin reaches bla<c>.
Q is the node the BL_A access transistor connects to, QB the one of BLB_A.

  1. Schematic netlist (ADE netlist of the tb with dm_macro as schematic):
       python3 dm_nodes.py SCH_input.scs -o dm_nodes_schematic.json
  2. Calibre view (PEX) netlist of the same tb: the extracted macro is flat, so the hierarchical names
     from step 1 are looked up in it as flat names (XARR/I11/I3/Q -> XARR_I11_I3_Q, the form seen in
     Alex's ws_macro calibre view; a few other forms are tried too):
       python3 dm_nodes.py SCH_input.scs --pex PEX_input.scs -o dm_nodes_calibre.json
Then: gen_dm_tb.py --nodes dm_nodes_<view>.json --init ic --sfx _<view>

Where the netlist is: in ADE Explorer, Simulation -> Netlist -> Create, then the input.scs under the
run's netlist/ folder (or: find /tmp/$USER* -name input.scs -newer <some file>).
The json holds ADE paths and Spectre names: {"cells": {"r,c": {"Q": {"ade":..., "scs":...}, "QB": {...}}}}.
"""
import argparse, json, re, sys
from collections import defaultdict

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument('sch', nargs='+', help='schematic netlist file(s) of the tb (input.scs and any includes)')
ap.add_argument('--pex', nargs='+', help='netlist file(s) of the tb with the calibre view')
ap.add_argument('-o', '--out', default='dm_nodes.json')
ap.add_argument('--inst', default='IDM', help='macro instance in the tb (default IDM)')
ap.add_argument('--wl', default='WL_A', help='cell pin of the write word line (default WL_A)')
ap.add_argument('--bl', default='BL_A', help='cell pin on the Q side, port A (default BL_A)')
ap.add_argument('--blb', default='BLB_A', help='cell pin on the QB side, port A (default BLB_A)')
ap.add_argument('--wlnet', default='wwl', help='macro net of the write word lines (default wwl)')
ap.add_argument('--blnet', default='bla', help='macro net of the port-A bitlines (default bla)')
a = ap.parse_args()


def unesc(s):
    return s.replace('\\', '')


def logical_lines(files):
    """Spectre lines with comments removed and '\\' continuations joined"""
    out, buf = [], ''
    for fn in files:
        for raw in open(fn, errors='replace'):
            line = raw.rstrip('\n')
            s = line.strip()
            if not buf and (s.startswith('//') or s.startswith('*')):
                continue
            if '//' in line:
                line = line[:line.index('//')]
            if line.rstrip().endswith('\\') and not line.rstrip().endswith('\\\\'):
                st = line.rstrip()
                # a trailing backslash is a continuation unless it escapes a name character (\< \>)
                buf += st[:-1] + ' '
                continue
            buf += line
            if buf.strip():
                out.append(buf.strip())
            buf = ''
    if buf.strip():
        out.append(buf.strip())
    return out


def parse(files):
    """subckts {name: {'ports': [...], 'inst': [(name, [nodes], master)]}} and top-level instances"""
    subs, top, cur = {}, [], None
    for ln in logical_lines(files):
        tok = ln.split()
        kw = tok[0].lower()
        if kw in ('subckt', 'inline') and len(tok) > 1:
            if kw == 'inline':
                tok = tok[1:]
            ports = ln[ln.index(tok[1]) + len(tok[1]):]
            ports = ports.replace('(', ' ').replace(')', ' ').split()
            cur = tok[1]
            subs[cur] = {'ports': ports, 'inst': []}
            continue
        if kw == 'ends':
            cur = None
            continue
        m = re.match(r'^(\S+)\s*\(([^)]*)\)\s*(\S+)', ln)
        if not m:
            continue
        name, nodes, master = m.group(1), m.group(2).split(), m.group(3)
        (subs[cur]['inst'] if cur else top).append((name, nodes, master))
    return subs, top


def idx(net, base):
    m = re.match(r'^%s<(\d+)>$' % re.escape(base), unesc(net), re.I)
    return int(m.group(1)) if m else None


subs, top = parse(a.sch)
inst = [i for i in top if unesc(i[0]) == a.inst]
if not inst:
    sys.exit('no top-level instance %s in %s (top instances: %s)' % (a.inst, a.sch, ', '.join(i[0] for i in top[:20])))
macro = inst[0][2]
if macro not in subs:
    sys.exit('subckt %s (master of %s) not in the schematic netlist' % (macro, a.inst))


def is_cell(sc):
    up = [unesc(p).upper() for p in subs[sc]['ports']]
    return a.wl.upper() in up and a.bl.upper() in up and a.blb.upper() in up


def q_nodes(sc):
    """internal nodes on the far side of the BL_A and BLB_A access transistors"""
    ports = subs[sc]['ports']
    pu = {unesc(p).upper(): p for p in ports}
    res = {}
    for key, pinname in (('Q', a.bl), ('QB', a.blb)):
        p = pu[pinname.upper()]
        for name, nodes, master in subs[sc]['inst']:
            if master in subs or len(nodes) < 3:
                continue
            d, s_ = nodes[0], nodes[2]
            if d == p and s_ not in ports:
                res[key] = s_
            elif s_ == p and d not in ports:
                res[key] = d
            if key in res:
                break
    return res


cells = {}                       # (r, c) -> {'path': [inst names], 'Q': node, 'QB': node}
skipped = []


def walk(sc, path, netmap):
    for name, nodes, master in subs[sc]['inst']:
        if master not in subs:
            continue
        ports = subs[master]['ports']
        m = {p: netmap.get(n, n) for p, n in zip(ports, nodes)}
        if is_cell(master):
            pu = {unesc(p).upper(): v for p, v in m.items()}
            r, c = idx(pu[a.wl.upper()], a.wlnet), idx(pu[a.bl.upper()], a.blnet)
            qn = q_nodes(master)
            if r is None or c is None or len(qn) < 2:
                skipped.append(1)
                if len(skipped) <= 5:
                    print('skip %s: %s=%s %s=%s Q/QB=%s' % ('/'.join(path + [name]), a.wl, pu[a.wl.upper()],
                                                         a.bl, pu[a.bl.upper()], qn))
                continue
            if (r, c) in cells:
                sys.exit('two cells at row %d col %d: %s and %s' % (r, c, cells[(r, c)]['path'], path + [name]))
            cells[(r, c)] = {'path': path + [name], 'Q': qn['Q'], 'QB': qn['QB'], 'master': master}
        else:
            walk(master, path + [name], m)


walk(macro, [], {})
if len(skipped) > 5:
    print('... %d cells skipped in all' % len(skipped))
print('schematic: %d cells found under %s (%s)' % (len(cells), a.inst, macro))
if not cells:
    sys.exit('no cell with pins %s/%s/%s found; set --wl/--bl/--blb' % (a.wl, a.bl, a.blb))
missing = [(r, c) for r in range(16) for c in range(16) if (r, c) not in cells]
if missing:
    print('missing %d cells, e.g. %s' % (len(missing), missing[:8]))
ex = cells[min(cells)]
print('example: row %d col %d = %s (%s), Q node %s, QB node %s'
      % (min(cells)[0], min(cells)[1], '/'.join(unesc(x) for x in ex['path']), ex['master'], ex['Q'], ex['QB']))

out = {}
if not a.pex:
    for (r, c), e in cells.items():
        out['%d,%d' % (r, c)] = {q: {'ade': '/' + '/'.join(unesc(x) for x in [a.inst] + e['path'] + [e[q]]),
                                     'scs': '.'.join([a.inst] + e['path'] + [e[q]])} for q in ('Q', 'QB')}
    view = 'schematic'
else:
    psubs, ptop = parse(a.pex)
    pinst = [i for i in ptop if unesc(i[0]) == a.inst]
    if not pinst or pinst[0][2] not in psubs:
        sys.exit('instance %s or its subckt not found in the PEX netlist' % a.inst)
    psc = psubs[pinst[0][2]]
    tokens = {}
    for n in psc['ports']:
        tokens.setdefault(unesc(n), n)
    for _, nodes, _ in psc['inst']:
        for n in nodes:
            tokens.setdefault(unesc(n), n)
    base = defaultdict(list)                 # name without a subnode suffix -> tokens
    for u in tokens:
        base[re.split(r'[:#]', u)[0]].append(u)
    print('PEX: subckt %s, %d instances, %d nodes' % (pinst[0][2], len(psc['inst']), len(tokens)))

    def forms(parts):
        u = [unesc(p) for p in parts]
        flat = lambda xs, sep: sep.join(x.replace('<', '_').replace('>', '_') for x in xs)
        xp = [x if x.upper().startswith('X') else 'X' + x for x in u[:-1]] + [u[-1]]
        f = [flat(u, '_'), '/'.join(u), flat(xp, '_'), '/'.join(xp), '.'.join(u)]
        return f + [x.upper() for x in f]

    hits, rule_used, miss = 0, defaultdict(int), []
    for (r, c), e in sorted(cells.items()):
        ent = {}
        for q in ('Q', 'QB'):
            found = None
            for k, f in enumerate(forms(e['path'] + [e[q]])):
                if f in tokens:
                    found = f
                elif f in base:
                    found = sorted(base[f], key=len)[0]
                if found:
                    rule_used[k] += 1
                    break
            if found:
                ent[q] = {'ade': '/%s/%s' % (a.inst, found), 'scs': '%s.%s' % (a.inst, tokens[found])}
                hits += 1
            else:
                miss.append((r, c, q, forms(e['path'] + [e[q]])[0]))
        if len(ent) == 2:
            out['%d,%d' % (r, c)] = ent
    print('PEX: %d of %d cell nodes found (name forms used: %s)' % (hits, 2 * len(cells), dict(rule_used)))
    if miss:
        print('not found, e.g.:')
        for r, c, q, f in miss[:5]:
            tail = re.escape(f.split('_')[-1])
            near = [u for u in tokens if re.search(r'(^|[_/])%s$' % tail, u)][:6]
            print('  row %d col %d %s: tried %s; nodes ending like it: %s' % (r, c, q, f, near or '-'))
    view = 'calibre'

json.dump({'view': view, 'inst': a.inst, 'cells': out}, open(a.out, 'w'), indent=0)
print('wrote %s: %d cells' % (a.out, len(out)))
if len(out) < 256:
    print('WARNING: not all 256 cells; --init ic would leave the rest unset (use --init write)')
