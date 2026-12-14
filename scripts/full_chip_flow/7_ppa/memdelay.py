#!/usr/bin/env python3
"""Read delay of the two memory macros (ws_macro = weight SRAM / PUF, dm_macro = output memory) from Spectre.

Reuses the Spectre decks of an earlier ppa_v8 run (same transistor netlist, same pin waveforms from the gate-level
sim, so the cells hold the real weights). Each deck runs again with the node voltages saved for the last read
accesses of job 1, and with each sensed output loaded by its wire from the APR SPEF plus its receiver pins.
Measured per read: word line rise -> sense enable rise (set by the control, in cycles) and sense enable rise ->
sensed output crossing 50 % (the macro's own read delay). Nothing in the ppa_v8 folders is changed.

Usage:  python3 memdelay.py [--work /tmp/$USER/ppa_v8/<stamp>] [--reads 24] [--spef FILE] [--cload-ff X]
"""
import argparse, glob, gzip, os, re, shutil, statistics, subprocess, sys, tarfile, time, datetime

STEPS = [("Find files", 2), ("Loads from SPEF", 6), ("Spectre", 84), ("Measure", 6), ("Pack", 2)]
TOTAL = sum(w for _, w in STEPS)
T0 = time.time()
DONE = [0.0]
NUM = r"[-+]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?"
VDD = 1.0
MACROS = {"ws_macro": ("u_ws", "ws"), "dm_macro": ("u_dm", "dm")}   # cell: (instance in the digital top, pin prefix)


def fmt(s):
    s = int(max(0, s))
    return f"{s // 60:02d}:{s % 60:02d}" if s < 3600 else f"{s // 3600}:{s % 3600 // 60:02d}:{s % 60:02d}"


def bar(i, frac, note=""):
    p = (DONE[0] + STEPS[i][1] * min(max(frac, 0.0), 1.0)) / TOTAL
    el = time.time() - T0
    eta = fmt(el / p - el) if p > 0.03 else "--:--"
    n = int(30 * p)
    line = f"[{'#' * n}{'.' * (30 - n)}] {100 * p:5.1f}% | {fmt(el)} | ETA {eta} | step {i + 1}/{len(STEPS)} {STEPS[i][0]} {note}"
    sys.stdout.write("\r" + line[:150].ljust(150)); sys.stdout.flush()


def info(msg):
    sys.stdout.write("\r" + " " * 150 + "\r       " + msg + "\n"); sys.stdout.flush()


def done(i, msg):
    DONE[0] += STEPS[i][1]
    sys.stdout.write("\r" + " " * 150 + "\r" + f"[done] step {i + 1}/{len(STEPS)} {STEPS[i][0]}: {msg}\n"); sys.stdout.flush()


def die(msg):
    sys.stdout.write("\n"); print("STOP: " + msg); sys.exit(1)


def read_pwl(path):
    pts = []
    for ln in open(path):
        p = ln.split()
        if len(p) >= 2:
            pts.append((float(p[0]), float(p[1])))
    return pts


def rise_times(pts):
    """50 % crossing times of the rising edges of a PWL."""
    out = []
    for (t1, v1), (t2, v2) in zip(pts, pts[1:]):
        if v1 < 0.5 * VDD <= v2 and t2 > t1:
            out.append(t1 + (0.5 * VDD - v1) / (v2 - v1) * (t2 - t1))
    return out


def spef_loads(path, insts):
    """{(inst, pin_prefix, bit): (wire_ff, n_receivers, pin_ff_or_None)} for the nets on the sensed-output pins."""
    want = {i for i, _ in insts}
    pref = {i: p for i, p in insts}
    names, cunit, out = {}, 1e-12, {}
    opener = gzip.open if path.endswith(".gz") else open
    sect, net, conns = None, None, []

    def name_of(tok):
        return names.get(tok, tok).replace("\\", "")

    def finish():
        if net is None:
            return
        drv = None
        rec, pinc = 0, 0.0
        has_l = True
        for kind, tok, dirn, lval in conns:
            if kind != "*I":
                continue
            inst, _, pin = tok.rpartition(":")
            inst = name_of(inst); pin = pin.replace("\\", "")
            if inst in want and dirn == "O":
                m = re.match(re.escape(pref[inst]) + r"_sensed\[(\d+)\]$", pin)
                if m:
                    drv = (inst, pref[inst], int(m.group(1)))
            elif dirn == "I":
                rec += 1
                if lval is None:
                    has_l = False
                else:
                    pinc += lval
        if drv:
            out[drv] = (net[1] * cunit * 1e15, rec, pinc * cunit * 1e15 if has_l and rec else None)

    with opener(path, "rt", errors="replace") as f:
        for ln in f:
            if ln.startswith("*C_UNIT"):
                p = ln.split()
                cunit = float(p[1]) * {"PF": 1e-12, "FF": 1e-15, "NF": 1e-9}.get(p[2].upper(), 1e-12)
            elif ln.startswith("*NAME_MAP"):
                sect = "map"; continue
            elif ln.startswith("*D_NET"):
                finish()
                p = ln.split()
                net, conns, sect = (p[1], float(p[2])), [], "net"
                continue
            elif ln.startswith("*CONN"):
                sect = "conn"; continue
            elif ln.startswith(("*CAP", "*RES", "*END")):
                if sect == "conn":
                    sect = "body"
                if ln.startswith("*END"):
                    finish(); net = None
                continue
            if sect == "map" and ln.startswith("*"):
                p = ln.split(None, 1)
                if len(p) == 2 and p[0][1:].isdigit():
                    names[p[0]] = p[1].strip()
                elif ln.startswith(("*PORTS", "*POWER", "*GROUND", "*D_NET")):
                    sect = None
            elif sect == "conn" and ln.startswith(("*I", "*P")):
                p = ln.split()
                lv = None
                if "*L" in p:
                    try:
                        lv = float(p[p.index("*L") + 1])
                    except (ValueError, IndexError):
                        lv = None
                conns.append((p[0], p[1], p[2] if len(p) > 2 else "", lv))
    finish()
    return out


def parse_psf(path, names):
    out = {n: [] for n in names}
    t, in_val = None, False
    with open(path, errors="replace") as f:
        for line in f:
            if not in_val:
                in_val = line.startswith("VALUE")
                continue
            p = line.split()
            if len(p) < 2:
                continue
            k = p[0].strip('"')
            if k == "time":
                t = float(p[1])
            elif k in out and t is not None:
                try:
                    out[k].append((t, float(p[1])))
                except ValueError:
                    pass
    return out


def crossings(tr, lo, hi, direction=None):
    """50 % crossing times of a saved trace within (lo, hi]; direction 'r', 'f' or None (both) -> [(t, 'r'|'f')]."""
    res = []
    for (t1, v1), (t2, v2) in zip(tr, tr[1:]):
        if t2 <= lo or t1 > hi:
            continue
        for d, ok in (("r", v1 < 0.5 * VDD <= v2), ("f", v1 > 0.5 * VDD >= v2)):
            if ok and (direction in (None, d)) and v2 != v1:
                tc = t1 + (0.5 * VDD - v1) / (v2 - v1) * (t2 - t1)
                if lo < tc <= hi:
                    res.append((tc, d))
    return res


def value_at(tr, t):
    for (t1, v1), (t2, v2) in zip(tr, tr[1:]):
        if t1 <= t <= t2:
            return v1 + (v2 - v1) * (t - t1) / (t2 - t1) if t2 > t1 else v2
    return tr[-1][1] if tr else None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", help="ppa_v8 work folder (default: the newest /tmp/$USER/ppa_v8/<stamp> with Spectre decks)")
    ap.add_argument("--flow", default=os.path.expanduser("~/ci_work/dtop_flow"), help="flow with setup.csh (for spectre)")
    ap.add_argument("--spectre", help="spectre binary (default: from setup.csh)")
    ap.add_argument("--reads", type=int, default=24, help="read accesses measured per macro (the last ones of job 1)")
    ap.add_argument("--spef", help="APR SPEF for the output loads (default /tmp/$USER/ppa_v8/timing/rc_typical.spef.gz)")
    ap.add_argument("--pin-ff", type=float, default=1.0, help="receiver pin capacitance if the SPEF has no *L (fF each)")
    ap.add_argument("--cload-ff", type=float, help="use this load on every sensed output instead of the SPEF")
    a = ap.parse_args()
    user = os.environ.get("USER", "user")
    stamp = datetime.datetime.now().strftime("%m%d_%H%M%S")
    out_dir = f"/tmp/{user}/memdelay/{stamp}"
    os.makedirs(out_dir, exist_ok=True)
    print(f"Memory read delay (Spectre, ws_macro and dm_macro)  |  work {out_dir}")

    # 1. find files
    s = 0
    bar(s, 0.2)
    if a.work:
        work = os.path.abspath(a.work)
    else:
        cands = [d for d in glob.glob(f"/tmp/{user}/ppa_v8/[0-9]*_[0-9]*")
                 if all(os.path.isfile(os.path.join(d, f"spectre_{c}", f"{c}.scs")) for c in MACROS)]
        if not cands:
            die(f"no ppa_v8 work folder with Spectre decks under /tmp/{user}/ppa_v8 (the /tmp files may have been cleaned). "
                "Run ppa_v8.py again on this machine, then this script.")
        work = max(cands, key=os.path.getmtime)
    for c in MACROS:
        d = os.path.join(work, f"spectre_{c}")
        if not os.path.isfile(os.path.join(d, f"{c}.scs")) or not os.path.isdir(os.path.join(d, "pwl")):
            die(f"{d} has no {c}.scs or pwl/ folder")
        inc = re.findall(r'^\.include\s+"([^"]+)"', open(os.path.join(d, f"{c}.scs")).read(), re.M)
        miss = [x for x in inc if not os.path.isfile(x)]
        if miss:
            die(f"the {c} deck includes {miss[0]}, which is gone; run ppa_v8.py again, then this script")
    sp = a.spectre
    if not sp:
        cmd = f"cd '{a.flow}' && source setup.csh >& /dev/null && which spectre"
        r = subprocess.run(["tcsh", "-c", cmd], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        sp = r.stdout.decode().strip().splitlines()[-1] if r.returncode == 0 and r.stdout.strip() else shutil.which("spectre")
    if not sp or not os.path.exists(sp):
        die("spectre not found (give --spectre PATH or --flow with setup.csh)")
    info(f"ppa_v8 run {work} | spectre {sp}")
    done(s, "ok")

    # 2. loads
    s = 1
    loads, how = {}, ""
    if a.cload_ff is not None:
        how = f"{a.cload_ff:g} fF on every sensed output (--cload-ff)"
    else:
        spef = a.spef or next((p for p in [f"/tmp/{user}/ppa_v8/timing/rc_typical.spef.gz"] if os.path.isfile(p)), None)
        if spef and os.path.isfile(spef):
            bar(s, 0.3, "(reading the SPEF)")
            raw = spef_loads(spef, list(MACROS.values()))
            for k, (w, n, pc) in raw.items():
                loads[k] = (w + (pc if pc is not None else n * a.pin_ff), w, n, pc)
            if loads:
                lv = [v[0] for v in loads.values()]
                pin_note = "pin caps from the SPEF *L" if all(v[3] is not None for v in loads.values()) \
                    else f"{a.pin_ff:g} fF per receiver pin"
                how = (f"wire from the SPEF + {pin_note} ({os.path.basename(spef)}): {len(loads)} nets, "
                       f"{min(lv):.2f}-{max(lv):.2f} fF")
        if not loads:
            how = "1 fF on every sensed output (no SPEF found; same as the energy run)"
    info("output load: " + how)
    done(s, how.split(":")[0])

    # 3. Spectre, both macros at the same time
    s = 2
    runs = {}
    for c, (inst, pfx) in MACROS.items():
        src = os.path.join(work, f"spectre_{c}")
        d = os.path.join(out_dir, c)
        os.makedirs(d, exist_ok=True)
        pwl = os.path.join(d, "pwl")
        if not os.path.lexists(pwl):
            os.symlink(os.path.join(src, "pwl"), pwl)
        deck = open(os.path.join(src, f"{c}.scs")).read().splitlines()
        drv = [m.group(1) for m in (re.match(r"^V_\S+\s+\((\S+)\s+0\)\s+vsource\s+type=pwl", l) for l in deck) if m]
        outs = [m.group(1) for m in (re.match(r"^C_\S+\s+\((o_\S*_sensed_\d+_)\s+0\)", l) for l in deck) if m]
        sae = next((n for n in drv if re.search(r"_sae$", n)), None)
        wls = [n for n in drv if re.search(r"_(rwl|wl)_\d+_$", n) and "wwl" not in n]
        stop0 = float(re.search(r"tran\s+stop=(" + NUM + ")", "\n".join(deck)).group(1))
        if not sae or not outs:
            info(f"{c}: no sense-enable input or sensed outputs in the deck; skipped")
            continue
        edges = rise_times(read_pwl(os.path.join(src, "pwl", f"{sae}.pwl")))
        if len(edges) < 1:
            info(f"{c}: sense enable never rises in this run (no read in the window); skipped")
            continue
        pick = edges[-a.reads:]
        t_on = max(0.0, pick[0] - 30e-9)
        t_stop = min(stop0, pick[-1] + 40e-9)
        new = []
        for l in deck:
            m = re.match(r"^(C_\S+\s+\((o_\S*_sensed_(\d+)_)\s+0\)\s+capacitor\s+c=)\S+", l)
            if m and (a.cload_ff is not None or loads):
                cf = a.cload_ff if a.cload_ff is not None else loads.get((inst, pfx, int(m.group(3))), (1.0,))[0]
                l = f"{m.group(1)}{cf:.4g}f"
            if re.match(r"^tran1\s+tran\b", l):
                l = f"tran1 tran stop={t_stop:.6e} outputstart={t_on:.6e} errpreset=moderate"
            if l.startswith("save "):
                l = "save " + " ".join([sae] + wls + outs)
            new.append(l)
        dk = os.path.join(d, f"{c}.scs")
        open(dk, "w").write("\n".join(new) + "\n")
        log = os.path.join(d, "spectre.log")
        p = subprocess.Popen([sp, dk, "+aps", "-format", "psfascii", "-raw", os.path.join(d, "raw"), "+log", log], cwd=d,
                             stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        runs[c] = dict(p=p, d=d, log=log, sae=sae, wls=wls, outs=outs, t_stop=t_stop, t_on=t_on, n=len(pick),
                       n_all=len(edges), inst=inst, pfx=pfx, frac=0.0, aps=True, dk=dk)
        info(f"{c}: {len(edges)} reads in the run; measuring the last {len(pick)} "
             f"({t_on * 1e6:.3f}-{t_stop * 1e6:.3f} us); {len(outs)} outputs, {len(wls)} read word lines")
    if not runs:
        die("no macro to simulate")
    t_sp = time.time()
    while any(r["p"].poll() is None for r in runs.values()):
        for c, r in runs.items():
            if r["p"].poll() is None:
                try:
                    with open(r["log"], errors="replace") as lf:
                        lf.seek(max(0, os.path.getsize(r["log"]) - 4000))
                        m = re.findall(r"time\s*=\s*(" + NUM + r")\s*([fpnum]?s)\b", lf.read())
                    if m:
                        v, u = m[-1]
                        r["frac"] = min(0.99, float(v) * {"fs": 1e-15, "ps": 1e-12, "ns": 1e-9, "us": 1e-6, "ms": 1e-3,
                                                         "s": 1.0}[u] / r["t_stop"])
                except (OSError, ValueError):
                    pass
            elif r["p"].returncode != 0 and r["aps"]:
                txt = open(r["log"], errors="replace").read() if os.path.isfile(r["log"]) else ""
                if re.search(r"licen|aps", txt, re.I):
                    info(f"{c}: APS refused; running plain Spectre")
                    r["aps"] = False
                    r["p"] = subprocess.Popen([sp, r["dk"], "-format", "psfascii", "-raw", os.path.join(r["d"], "raw"),
                                               "+log", r["log"]], cwd=r["d"], stdin=subprocess.DEVNULL,
                                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            else:
                r["frac"] = 1.0
        fr = sum(r["frac"] for r in runs.values()) / len(runs)
        bar(s, fr, " | ".join(f"{c} {100 * r['frac']:.0f}%" for c, r in runs.items()) + f" ({fmt(time.time() - t_sp)})")
        time.sleep(2)
    for c, r in runs.items():
        r["ok"] = r["p"].returncode == 0 and bool(glob.glob(os.path.join(r["d"], "raw", "tran1*.tran*")))
        if not r["ok"]:
            tail = [l.rstrip() for l in open(r["log"], errors="replace")][-300:] if os.path.isfile(r["log"]) else []
            errs = [l for l in tail if re.search(r"ERROR|FATAL", l)][:4] or tail[-4:]
            info(f"WARNING: Spectre failed on {c} (exit {r['p'].returncode}); log {r['log']}")
            for l in errs:
                info("   " + l[:150])
    done(s, ", ".join(f"{c} {'ok' if r['ok'] else 'FAILED'}" for c, r in runs.items()) + f" in {fmt(time.time() - t_sp)}")

    # 4. measure
    s = 3
    rep = [f"Memory read delay ({stamp}), Spectre TT 1.0 V 25 C, schematic netlist (no layout parasitics inside the macro),",
           f"inputs = pin waveforms of job 1 from the gate-level sim ({work}); output load: {how}.",
           "WL -> SAE: word line 50 % rise to sense enable 50 % rise (set by the control logic, whole clock cycles).",
           "SAE -> out: sense enable 50 % rise to the sensed output crossing 50 %, outputs that change in that read only.", ""]
    csv_rows = ["macro,read,t_sae_ns,wl,wl_to_sae_ns,bit,dir,sae_to_out_ps"]
    summary = {}
    for k, (c, r) in enumerate(runs.items()):
        if not r["ok"]:
            rep.append(f"{c}: Spectre failed, see {r['log']}"); continue
        trf = sorted(glob.glob(os.path.join(r["d"], "raw", "tran1*.tran*")))[0]
        bar(s, k / len(runs), f"(reading {c})")
        tr = parse_psf(trf, [r["sae"]] + r["wls"] + r["outs"])
        sae_r = [t for t, _ in crossings(tr[r["sae"]], r["t_on"], r["t_stop"], "r")]
        sae_f = [t for t, _ in crossings(tr[r["sae"]], r["t_on"], r["t_stop"], "f")]
        d_all, wl2sae, n_none = [], [], 0
        for j, ts in enumerate(sae_r):
            tf = next((x for x in sae_f if x > ts), ts + 5e-9)
            hi = min(tf, ts + 5e-9)
            wl = next((w for w in r["wls"] if tr[w] and (value_at(tr[w], ts) or 0) > 0.5 * VDD), None)
            ws_ = None
            if wl:
                rr = [t for t, _ in crossings(tr[wl], r["t_on"] - 1, ts, "r")]
                ws_ = (ts - rr[-1]) * 1e9 if rr else None
                if ws_ is not None:
                    wl2sae.append(ws_)
            got = 0
            for o in r["outs"]:
                cr = crossings(tr[o], ts, hi)
                if cr:
                    t1, dirn = cr[0]
                    d_ps = (t1 - ts) * 1e12
                    d_all.append((d_ps, dirn))
                    got += 1
                    csv_rows.append(f"{c},{j},{ts * 1e9:.4f},{wl or ''},{'' if ws_ is None else f'{ws_:.4f}'},"
                                    f"{o},{dirn},{d_ps:.2f}")
            n_none += got == 0
        if d_all:
            dv = [x for x, _ in d_all]
            rise = [x for x, d in d_all if d == "r"]; fall = [x for x, d in d_all if d == "f"]
            summary[c] = dict(n_reads=len(sae_r), n_tr=len(dv), med=statistics.median(dv), mx=max(dv), mn=min(dv),
                              rise=max(rise) if rise else None, fall=max(fall) if fall else None,
                              wl2sae=statistics.median(wl2sae) if wl2sae else None)
            sm = summary[c]
            rep.append(f"{c} ({r['inst']}): {sm['n_reads']} reads measured (of {r['n_all']} in the run), {sm['n_tr']} output transitions")
            fp = lambda v, u: "-" if v is None else f"{v:.1f} {u}"
            rep.append(f"   SAE -> out: median {sm['med']:.1f} ps, max {sm['mx']:.1f} ps (min {sm['mn']:.1f} ps); "
                       f"slowest rise {fp(sm['rise'], 'ps')}, slowest fall {fp(sm['fall'], 'ps')}")
            w2s = "-" if sm["wl2sae"] is None else f"{sm['wl2sae']:.2f} ns"
            rep.append(f"   WL -> SAE (control timing): {w2s}" + (f"; {n_none} read(s) where no output changed" if n_none else ""))
        else:
            rep.append(f"{c} ({r['inst']}): {len(sae_r)} sense-enable pulses, but no output crossed 50 % within 5 ns of one "
                       "(outputs did not change, or the sense amp did not resolve); see the CSV and the raw data in " + r["d"])
    done(s, "; ".join(f"{c} max {v['mx']:.0f} ps" for c, v in summary.items()) or "no delay measured")

    # 5. pack
    s = 4
    txt = "\n".join(rep)
    open(os.path.join(out_dir, "memdelay.txt"), "w").write(txt + "\n")
    open(os.path.join(out_dir, "memdelay.csv"), "w").write("\n".join(csv_rows) + "\n")
    tgz = f"/tmp/{user}/memdelay_{stamp}.tgz"
    with tarfile.open(tgz, "w:gz") as t:
        t.add(os.path.join(out_dir, "memdelay.txt"), arcname=f"memdelay_{stamp}/memdelay.txt")
        t.add(os.path.join(out_dir, "memdelay.csv"), arcname=f"memdelay_{stamp}/memdelay.csv")
        for c, r in runs.items():
            t.add(r["dk"], arcname=f"memdelay_{stamp}/{c}.scs")
            if os.path.isfile(r["log"]):
                lines = open(r["log"], errors="replace").readlines()[-300:]
                p_ = os.path.join(out_dir, f"{c}_spectre_tail.log"); open(p_, "w").writelines(lines)
                t.add(p_, arcname=f"memdelay_{stamp}/{c}_spectre_tail.log")
    done(s, tgz)
    print("\n" + txt)
    print(f"\nTotal time {fmt(time.time() - T0)}.  Results: {out_dir}/memdelay.txt  |  Packed: {tgz}")


if __name__ == "__main__":
    main()
