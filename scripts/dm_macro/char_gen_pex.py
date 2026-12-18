#!/usr/bin/env python3
"""char_gen_pex.py -- characterize the FINAL memory macros (AL_periph) and their extracted views
with Ana's scripts (scripts/full_chip_flow/3_macro_timing/char_gen.py and make_lib.py), without
changing those scripts.

Why: the macro .lib of the final chip (macros_v8_*.lib) holds the timing of the stage-2 macro
schematics in AL_top; make_lib_v8.py only changed the areas. This wrapper runs the same stimulus
and measurements on <lib>/<cell>/<view>, with view = schematic (baseline) or calibre (PEX).

What it changes, at run time only:
  * only the macros named with --macros are characterized (char_gen.py always does all three);
  * the netlist is the newest input.scs under <root>/netlist_<cell>/ (written by pex_netlist.ocn);
  * the supplies may be called VDD / VSS: the final macros and their calibre views have supply
    pins, the stage-2 schematics used the globals VDD! / gnd!;
  * the OCEAN scripts simulate <lib>/<cell>/<view> instead of AL_top/<macro>/schematic and are
    written into --out, not next to char_gen.py; make_lib.py also writes into --out;
  * --extra adds corners (for example sf, fs, a cold SS) to wc / tc / bc. Their .lib files are
    only for comparison; STA uses wc / tc / bc.

Usage on UG (Python 3; char_gen.py and make_lib.py next to this script, or give --flow):
  1. CIW: load("pex_netlist.ocn")  (netlists <lib>/<cell>/<view> into /tmp/<user>_pex_<view>)
  2. python3 char_gen_pex.py gen --flow <dir> --macros dm_macro --lib dm_pex --view calibre
  3. CIW: load("<out>/char_test.ocn"), look at the printed checks, then load("<out>/char_run.ocn")
  4. python3 char_gen_pex.py lib --flow <dir> --view calibre --lef <dir>/mac_v8.lef
     -> <out>/macros_wc.lib, macros_tc.lib, macros_bc.lib, make_lib_report.txt
Defaults: --root /tmp/<user>_pex_<view>, --out ./out_<view>. The macro keys are the ones of
char_gen.py: ws_macro, dagm_macro, dm_macro; --cell dagm_macro=da_macro maps a key to another
cell name. Steps and checks: scripts/dm_macro/README.md.
"""
import argparse
import getpass
import importlib.util
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
# char_gen.py next to this script (the UG work folder), else the repo copy
REPO_FLOW = HERE if os.path.isfile(os.path.join(HERE, "char_gen.py")) else \
    os.path.join(HERE, "..", "full_chip_flow", "3_macro_timing")
VDD_NAMES = ["VDD", "vdd"]
GND_NAMES = ["VSS", "vss", "GND", "gnd"]
STDLIB_TC = "tcbn65gplustc.lib"


def load(flow, name):
    path = os.path.join(flow, name + ".py")
    if not os.path.isfile(path):
        sys.exit(f"{path} not found: give the folder with char_gen.py and make_lib.py as --flow")
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def parse_extra(text):
    """'sf:sf:1.0:25,ss_cold:ss:0.9:0' -> char_gen CORNERS entries."""
    out = []
    for item in filter(None, (x.strip() for x in text.split(","))):
        f = item.split(":")
        if len(f) != 4:
            sys.exit(f"--extra: '{item}' is not name:section:vdd:temp")
        out.append((f[0], f[1], float(f[2]), float(f[3]), STDLIB_TC))
    return out


def gen(a):
    cg = load(a.flow, "char_gen")
    cells = dict(c.split("=", 1) for c in a.cell)
    unknown = [m for m in a.macros if m not in cg.MACROS]
    if unknown:
        sys.exit(f"--macros {unknown}: char_gen.py knows {list(cg.MACROS)}")
    cg.MACROS = {m: cg.MACROS[m] for m in a.macros}
    cg.CORNERS = list(cg.CORNERS) + parse_extra(a.extra)

    def find_netlist(root, macro):
        cell = cells.get(macro, macro)
        pat = os.path.join(root, f"netlist_{cell}", "**", "input.scs")
        cands = [c for c in cg.glob.glob(pat, recursive=True) if os.path.isfile(c)]
        if not cands:
            sys.exit(f"no netlist for {a.lib}/{cell}/{a.view} under {root}/netlist_{cell}: "
                     f"run pex_netlist.ocn in the CIW first")
        return max(cands, key=os.path.getmtime)

    orig_name_map = cg.name_map

    def name_map(text):
        nm = orig_name_map(text)
        for alias, names in (("VDD!", VDD_NAMES), ("gnd!", GND_NAMES)):
            if alias not in nm:
                for n in names:
                    if n in nm:
                        nm[alias] = nm[n]
                        break
        return nm

    cg.find_netlist = find_netlist
    cg.name_map = name_map
    os.makedirs(a.out, exist_ok=True)
    cg.__file__ = os.path.join(os.path.abspath(a.out), "char_gen.py")   # char_gen writes next to __file__
    argv = ["char_gen.py", "--root", a.root]
    if a.model:
        argv += ["--model", a.model]
    if a.libdir:
        argv += ["--libdir", a.libdir]
    sys.argv = argv
    cg.main()

    first = cells.get(a.macros[0], a.macros[0])
    pat = re.compile(r'design\("AL_top" "(\w+)" "schematic"\)')

    def repl(m):
        cell = cells.get(m.group(1), m.group(1)) if m.group(1) in a.macros else first
        return f'design("{a.lib}" "{cell}" "{a.view}")'

    for name in ("char_run.ocn", "char_test.ocn"):
        path = os.path.join(a.out, name)
        txt = open(path).read()
        txt, n = pat.subn(repl, txt)
        if "AL_top" in txt or n == 0:
            sys.exit(f"{path}: could not retarget the design lines ({n} replaced)")
        head = (f";; char_gen_pex.py: design = {a.lib}/<cell>/{a.view}, macros {', '.join(a.macros)}, "
                f"corners {', '.join(c[0] for c in cg.CORNERS)}\n")
        open(path, "w").write(head + txt)
        print(f"{path}: {n} design lines -> {a.lib}/<cell>/{a.view}")
    print(f"next, in the CIW: load(\"{os.path.abspath(os.path.join(a.out, 'char_test.ocn'))}\"), "
          f"then char_run.ocn; then: python3 char_gen_pex.py lib --view {a.view} ...")


def lib(a):
    ml = load(a.flow, "make_lib")
    os.makedirs(a.out, exist_ok=True)
    ml.HERE = os.path.abspath(a.out)                                   # make_lib writes into HERE
    argv = ["make_lib.py", "--root", a.root]
    if a.lef:
        argv += ["--lef", a.lef]
    if a.libdir:
        argv += ["--libdir", a.libdir]
    sys.argv = argv
    return ml.main()


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    for name in ("gen", "lib"):
        p = sub.add_parser(name)
        p.add_argument("--flow", default=REPO_FLOW, help="folder with char_gen.py and make_lib.py")
        p.add_argument("--view", default="calibre", help="calibre (PEX) or schematic (baseline)")
        p.add_argument("--root", default=None, help="work folder, default /tmp/<user>_pex_<view>")
        p.add_argument("--out", default=None, help="output folder, default ./out_<view>")
        p.add_argument("--libdir", default=None, help="std-cell .lib folder (default: char_gen.py's)")
        if name == "gen":
            p.add_argument("--macros", nargs="+", default=["dm_macro"])
            p.add_argument("--lib", default="dm_pex", help="library that holds <cell>/<view>")
            p.add_argument("--cell", action="append", default=[], help="key=cell, e.g. dagm_macro=da_macro")
            p.add_argument("--extra", default="", help="extra corners name:section:vdd:temp,...")
            p.add_argument("--model", default=None, help="Spectre model library (default: char_gen.py's)")
        else:
            p.add_argument("--lef", default=None, help="LEF with the macro sizes (mac_v8.lef)")
    a = ap.parse_args()
    a.root = a.root or f"/tmp/{getpass.getuser()}_pex_{a.view}"
    a.out = a.out or os.path.join(os.getcwd(), f"out_{a.view}")
    return gen(a) if a.cmd == "gen" else lib(a)


if __name__ == "__main__":
    sys.exit(main())
