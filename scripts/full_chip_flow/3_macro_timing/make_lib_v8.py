#!/usr/bin/env python3
"""make_lib_v8.py -- [dtop v8] macro .lib for the real macro layouts, from the stage-2 macros_*.lib.
Usage: python3 make_lib_v8.py <dir with macros_bc/tc/wc.lib> <output dir>
Changes (timing arcs and pin caps kept):
  cell dagm_macro -> da_macro (dagm_macro is the DAMEM + Group MUX core cell in Virtuoso; the full
  macro with its periphery is da_macro)
  area = the layout size: ws_macro 87.8 x 123.0, dm_macro 117.4 x 91.4, da_macro 119.8 x 291.65
  puf_eval capacitance 0 -> 0.00151 (it now drives a wl_buffer input, like ws_sae)"""
import os, re, sys

AREA = {'ws_macro': 87.8 * 123.0, 'dm_macro': 117.4 * 91.4, 'da_macro': 119.8 * 291.65}


def convert(txt):
    n = len(re.findall(r'\bcell\s*\(\s*dagm_macro\s*\)', txt))
    if n != 1:
        raise SystemExit('expected one cell(dagm_macro), found %d' % n)
    txt = re.sub(r'\bdagm_macro\b', 'da_macro', txt)
    for cell, a in AREA.items():
        pat = r'(cell\s*\(\s*%s\s*\)\s*\{\s*area\s*:\s*)[0-9.]+' % cell
        txt, k = re.subn(pat, r'\g<1>%.3f' % a, txt)
        if k != 1:
            raise SystemExit('area of %s not found' % cell)
    txt, k = re.subn(r'(pin\(puf_eval\)\s*\{[^}]*capacitance\s*:\s*)0\.00000', r'\g<1>0.00151', txt)
    if k != 1:
        raise SystemExit('puf_eval capacitance not found')
    return txt


def main():
    src, dst = sys.argv[1], sys.argv[2]
    os.makedirs(dst, exist_ok=True)
    for c in ('bc', 'tc', 'wc'):
        t = open(os.path.join(src, 'macros_%s.lib' % c)).read()
        out = convert(t)
        p = os.path.join(dst, 'macros_v8_%s.lib' % c)
        open(p, 'w').write(out)
        cells = re.findall(r'\bcell\s*\(\s*(\w+)\s*\)\s*\{\s*area\s*:\s*([0-9.]+)', out)
        print('%s: %s' % (p, ', '.join('%s %s' % x for x in cells)))


if __name__ == '__main__':
    main()
