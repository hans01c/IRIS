#!/usr/bin/env python3
"""pf_dcap.py -- capacitance and leakage of the tcbn65gplus decap cells at TT, 1.0 V.

Why: the TSMC I/O app note asks for at least 20 pF between the core-side supply and ground pins
of each supply pad pair (PVDD1ANA/PVSS1ANA for VDD_CIM, and the digital PVDD1DGZ/PVSS1DGZ for
VDD_DIG). This measures what one decap cell gives, so the decap banks can be sized.

Run in a VNC terminal on ug145 where 'which spectre' works (for example an xterm started from
the Virtuoso CIW with  system("xterm &") ):
    python3 ~/CRN65GP/pf_dcap.py
Output: ~/CRN65GP/pf_dcap.txt   (work files in /tmp/$USER/pf_dcap)
Options: --ade input.scs (an ADE netlist with the model include lines)  --spi FILE  --lef FILE
         --spectre PATH
Read-only for every library file; it only writes the output file and the work folder.
"""
import argparse
import glob
import math
import os
import re
import shutil
import subprocess
import sys
import time

STEPS = [("Find files", 5), ("Build deck", 5), ("Spectre", 80), ("Summary", 10)]
TOTAL_W = sum(w for _, w in STEPS)
T0 = time.time()
DONE_W = 0.0
TTY = sys.stdout.isatty()
VDD = 1.0
FREQ = 1.0e6
SPI_DEF = ("/CMC/kits/tsmc_65nm_libs/OA_libs/tcbn65gplus/tcbn65gplus_200a/TSMCHOME/digital/Back_End/spice/"
           "tcbn65gplus_200a/tcbn65gplus_200a.spi")
LEF_DEF = ("/nfs/vrg/cmc/cmc/kits/tsmc_65nm_libs/OA_libs/tcbn65gplus/tcbn65gplus_200a/TSMCHOME/digital/Back_End/lef/"
           "tcbn65gplus_200a/lef/tcbn65gplus_9lmT2.lef")
DCAP_RE = re.compile(r"^G?DCAP\d*\w*$", re.I)
NUM = r"[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?"


def fmt(sec):
    sec = int(max(0, sec))
    return f"{sec // 60:d}:{sec % 60:02d}"


def bar(step_i, frac, msg=""):
    w = DONE_W + STEPS[step_i][1] * max(0.0, min(1.0, frac))
    pct = 100.0 * w / TOTAL_W
    el = time.time() - T0
    eta = el * (100.0 - pct) / pct if pct > 1 else 0
    n = int(pct / 100 * 30)
    line = (f"[{'#' * n}{'.' * (30 - n)}] {pct:5.1f}%  step {step_i + 1}/{len(STEPS)} {STEPS[step_i][0]:<10s}"
            f"  elapsed {fmt(el)}  ETA {fmt(eta)}  {msg}")
    if TTY:
        sys.stdout.write("\r" + line[:150].ljust(150))
        sys.stdout.flush()
    else:
        print(line)


def step_done(step_i, msg=""):
    global DONE_W
    bar(step_i, 1.0, msg)
    DONE_W += STEPS[step_i][1]
    if TTY:
        sys.stdout.write("\n")


def info(msg):
    if TTY:
        sys.stdout.write("\r" + " " * 150 + "\r")
    print("  " + msg)


def die(msg):
    if TTY:
        sys.stdout.write("\n")
    print("FAIL: " + msg)
    sys.exit(1)


def read_spi_subckts(path):
    """{name: [pins]} for every .SUBCKT whose name looks like a decap cell."""
    subs, cur = {}, None
    with open(path, errors="replace") as f:
        for ln in f:
            s = ln.strip()
            if cur and s.startswith("+"):
                subs[cur] += s[1:].split()
                continue
            cur = None
            m = re.match(r"\.subckt\s+(\S+)\s*(.*)", s, re.I)
            if m and DCAP_RE.match(m.group(1)):
                cur = m.group(1)
                subs[cur] = [p for p in m.group(2).split() if "=" not in p]
    return subs


def read_lef_sizes(path, names):
    sizes, cur = {}, None
    if not path or not os.path.isfile(path):
        return sizes
    want = {n.upper() for n in names}
    with open(path, errors="replace") as f:
        for ln in f:
            m = re.match(r"\s*MACRO\s+(\S+)", ln)
            if m:
                cur = m.group(1) if m.group(1).upper() in want else None
                continue
            if cur:
                m = re.match(rf"\s*SIZE\s+({NUM})\s+BY\s+({NUM})", ln)
                if m:
                    sizes[cur.upper()] = (float(m.group(1)), float(m.group(2)))
    return sizes


def model_includes(ade):
    txt = open(ade, errors="replace").read()
    incl = [l.strip() for l in txt.splitlines() if re.match(r'\s*include\s+"', l)]
    use = [l for l in incl if "section" in l] or incl
    out = []
    for l in dict.fromkeys(use):
        l = re.sub(r"section\s*=\s*(ff|ss|fs|sf)\b(?![_\w])", "section=tt", l)
        out.append(l)
    return list(dict.fromkeys(out))


def parse_psf(path, names):
    """{name: value} from a psfascii file; complex values become (re, im)."""
    vals = {}
    if not os.path.isfile(path):
        return vals
    txt = open(path, errors="replace").read()
    for n in names:
        m = re.search(r'"%s"\s*\(\s*(%s)\s+(%s)\s*\)' % (re.escape(n), NUM, NUM), txt)
        if m:
            vals[n] = (float(m.group(1)), float(m.group(2)))
            continue
        m = re.search(r'"%s"\s+(%s)\s*$' % (re.escape(n), NUM), txt, re.M)
        if m:
            vals[n] = float(m.group(1))
    return vals


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ade")
    ap.add_argument("--spi")
    ap.add_argument("--lef")
    ap.add_argument("--spectre")
    a = ap.parse_args()
    user = os.environ.get("USER", "user")
    home = os.path.expanduser("~")
    out_txt = os.path.join(home, "CRN65GP", "pf_dcap.txt")
    work = f"/tmp/{user}/pf_dcap"
    os.makedirs(work, exist_ok=True)

    # 1. files
    bar(0, 0.1, "SPICE netlist")
    spi = os.path.abspath(os.path.expanduser(a.spi)) if a.spi else SPI_DEF
    if not os.path.isfile(spi):
        c = sorted(glob.glob("/CMC/kits/tsmc_65nm_libs/OA_libs/tcbn65gplus/*/TSMCHOME/digital/Back_End/spice/*/*.spi"))
        if not c:
            die("standard-cell SPICE netlist not found; give --spi <file>")
        spi = c[-1]
    subs = read_spi_subckts(spi)
    if not subs:
        die(f"no DCAP subckt in {spi}")
    bar(0, 0.4, "ADE netlist with model includes")
    ade = os.path.abspath(os.path.expanduser(a.ade)) if a.ade else None
    if not ade:
        pats = [f"/tmp/{user}/simulation/*/spectre/schematic/netlist/input.scs",
                os.path.join(home, "simulation", "*", "spectre", "schematic", "netlist", "input.scs"),
                os.path.join(home, "simulation", "*", "*", "spectre", "schematic", "netlist", "input.scs")]
        cands = []
        for p in pats:
            cands += glob.glob(p)
        for c in sorted(set(cands), key=os.path.getmtime, reverse=True):
            if model_includes(c):
                ade = c
                break
    if not ade or not os.path.isfile(ade):
        die("no ADE netlist with model include lines found. In Virtuoso open any ADE state of a transistor "
            "testbench, Simulation -> Netlist -> Create, then rerun (or give --ade <input.scs>)")
    incl = model_includes(ade)
    if not incl:
        die(f"no model include line in {ade}")
    bar(0, 0.7, "spectre")

    def sp_rank(p):
        mm = re.search(r"/(SPECTRE|MMSIM)[._-]?(\d+)[._]?(\d*)", p, re.I)
        if not mm:
            return (0, 0, 0)
        v = int(mm.group(2))
        v = v / 10 if v > 30 else v
        return (2 if mm.group(1).upper() == "SPECTRE" else 1, v, int(mm.group(3) or 0))
    sps = sorted(set(glob.glob("/CMC/tools/cadence/*/tools*/bin/spectre") + glob.glob("/CMC/tools/cadence/*/bin/spectre")
                     + glob.glob("/CMC/tools/cadence/*/*/tools*/bin/spectre")), key=sp_rank)
    on_path = shutil.which("spectre")
    sp = a.spectre or (sps[-1] if sps and (not on_path or sp_rank(sps[-1]) > sp_rank(on_path)) else on_path)
    if not sp:
        die("spectre not found; run this in a terminal where 'which spectre' works, or give --spectre <path>")
    lef = os.path.abspath(os.path.expanduser(a.lef)) if a.lef else LEF_DEF
    if not os.path.isfile(lef):
        c = sorted(glob.glob("/CMC/kits/tsmc_65nm_libs/OA_libs/tcbn65gplus/*/TSMCHOME/digital/Back_End/lef/*/lef/*9lm*.lef"))
        lef = c[-1] if c else None
    sizes = read_lef_sizes(lef, subs)
    info(f"SPICE {spi}")
    info(f"decap cells: {' '.join(sorted(subs))}")
    info(f"models from {ade}: {len(incl)} include line(s), first: {incl[0]}")
    info(f"spectre {sp}")
    info(f"LEF {lef} ({len(sizes)} sizes)")
    step_done(0)

    # 2. deck: every decap cell on its own 1.0 V source; DC operating point and AC at 1 MHz
    cells = sorted(subs)
    lines = ["// pf_dcap.py: decap cells at TT, 1.0 V", "simulator lang=spectre", "global 0"] + incl + [
        "simulator lang=spice", f'.include "{spi}"', "simulator lang=spectre", ""]
    saves = []
    for i, c in enumerate(cells):
        pins = subs[c]
        conn = []
        for p in pins:
            pu = p.upper()
            if pu in ("VDD", "VPP", "VDDC"):
                conn.append(f"n{i}")
            elif pu in ("VSS", "VBB", "GND", "VSSC"):
                conn.append("0")
            else:
                die(f"{c}: pin {p} is neither a supply nor a ground ({' '.join(pins)})")
        lines.append(f"V{i} (n{i} 0) vsource dc={VDD} mag=1")
        lines.append(f"X{i} ({' '.join(conn)}) {c}")
        saves.append(f"V{i}:p")
        bar(1, (i + 1) / len(cells), c)
    lines += ["", "save " + " ".join(saves), "op1 dc", f"ac1 ac values=[{FREQ:g}]", ""]
    deck = os.path.join(work, "pf_dcap.scs")
    open(deck, "w").write("\n".join(lines) + "\n")
    step_done(1, deck)

    # 3. spectre
    raw = os.path.join(work, "pf_dcap.raw")
    log = os.path.join(work, "spectre.log")
    cmd = [sp, deck, "-format", "psfascii", "-raw", raw, "+log", log]
    p = subprocess.Popen(cmd, cwd=work, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    t1 = time.time()
    while p.poll() is None:
        el = time.time() - t1
        bar(2, min(0.95, el / 60.0), f"running {fmt(el)}")
        time.sleep(0.5)
    if p.returncode != 0:
        tail = open(log, errors="replace").read().splitlines()[-25:] if os.path.isfile(log) else []
        print()
        print("\n".join(tail))
        die(f"spectre exit {p.returncode}; log {log}")
    step_done(2, f"exit 0, {fmt(time.time() - t1)}")

    # 4. results
    dcf = glob.glob(os.path.join(raw, "op1*.dc")) or glob.glob(os.path.join(raw, "*.dc"))
    acf = glob.glob(os.path.join(raw, "ac1*.ac")) or glob.glob(os.path.join(raw, "*.ac"))
    dcv = parse_psf(dcf[0], saves) if dcf else {}
    acv = parse_psf(acf[0], saves) if acf else {}
    rows = []
    for i, c in enumerate(cells):
        s = saves[i]
        cap = None
        if isinstance(acv.get(s), tuple):
            cap = abs(acv[s][1]) / (2 * math.pi * FREQ * 1.0) * 1e15        # fF (AC magnitude 1 V)
        leak = abs(dcv[s]) * 1e9 if isinstance(dcv.get(s), float) else None  # nA
        w, h = sizes.get(c.upper(), (None, None))
        area = w * h if w else None
        rows.append((c, w, h, area, cap, leak))
        bar(3, (i + 1) / len(cells), c)
    out = [f"# pf_dcap.py {time.strftime('%Y-%m-%d %H:%M')}  TT, {VDD} V, AC at {FREQ:g} Hz",
           f"# SPICE {spi}", f"# models {incl[0]}", f"# spectre {sp}", "",
           f"{'cell':<14s} {'w um':>7s} {'h um':>6s} {'area um2':>9s} {'C fF':>9s} {'fF/um2':>7s} {'leak nA':>9s}"]
    best = None
    for c, w, h, area, cap, leak in rows:
        dens = cap / area if (cap and area) else None
        out.append(f"{c:<14s} {w if w else float('nan'):7.2f} {h if h else float('nan'):6.2f} "
                   f"{area if area else float('nan'):9.2f} {cap if cap is not None else float('nan'):9.1f} "
                   f"{dens if dens else float('nan'):7.2f} {leak if leak is not None else float('nan'):9.2f}")
        if dens and (best is None or dens > best[4] / best[3]):
            best = (c, w, h, area, cap, leak)
    out.append("")
    if best:
        c, w, h, area, cap, leak = best
        for target in (20.0, 30.0):
            n = math.ceil(target * 1000 / cap)
            out.append(f"{target:.0f} pF with {c}: {n} cells, {n * area:,.0f} um2 of rows, leakage {n * (leak or 0) / 1000:.2f} uA")
    else:
        out.append("no capacitance values parsed; see " + raw)
    open(out_txt, "w").write("\n".join(out) + "\n")
    step_done(3, out_txt)
    print()
    print("\n".join(out))
    print(f"\n[done 100%  {fmt(time.time() - T0)}]  -> {out_txt}")


if __name__ == "__main__":
    main()
