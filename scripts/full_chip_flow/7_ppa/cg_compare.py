#!/usr/bin/env python3
"""Clock gating what-if for the digital top (cim_chip_core).

Synthesizes the design three ways with the flow's own synth.tcl, each in its own copy under /tmp/$USER/cg/<stamp>:
  base  no clock gating (the flow as it is)
  sec   clock gating only inside the security block (u_sec: PUF control + Ascon)
  all   clock gating in every block
Each netlist then gets the same test and power run as ppa_v8.py (gate sim with the synthesis SDF, PrimePower TT,
no SPEF, no macros). The synthesis netlists have no clock tree and no wires, so the script also scales the post-APR
block energies of a reference ppa_v8 run by the per-block change it measured (an estimate, labelled as such).
Nothing under the flow folder (~/ci_work/dtop_flow) is written.

Usage:  python3 cg_compare.py [--flow DIR] [--ppa ppa_v8.py] [--ref ~/ppa_v8_results/<stamp>] [--serial]
"""
import argparse, csv, datetime, glob, os, re, shutil, subprocess, sys, tarfile, time

STEPS = [("Find files", 2), ("Copy the flow", 1), ("Synthesis (3 runs)", 42), ("Gate sim + power (3 runs)", 52), ("Compare", 3)]
TOTAL = sum(w for _, w in STEPS)
VARIANTS = [("base", "no clock gating"), ("sec", "security block gated"), ("all", "all blocks gated")]
BLOCKS = ["u_dc", "u_ci", "u_pctrl", "u_ccu", "u_sec"]
PPA_W = [2, 8, 7, 3, 36, 9, 0, 0, 5]          # ppa_v8 step weights with --no-macro (its steps 7, 8 are skipped)
T0 = time.time()
DONE = [0.0]


def fmt(sec):
    sec = int(max(0, sec))
    return f"{sec // 60:02d}:{sec % 60:02d}" if sec < 3600 else f"{sec // 3600}:{sec % 3600 // 60:02d}:{sec % 60:02d}"


def bar(i, frac, note=""):
    p = (DONE[0] + STEPS[i][1] * min(max(frac, 0.0), 1.0)) / TOTAL
    el = time.time() - T0
    eta = fmt(el / p - el) if p > 0.03 else "--:--"
    n = int(30 * p)
    line = f"[{'#' * n}{'.' * (30 - n)}] {100 * p:5.1f}% | {fmt(el)} | ETA {eta} | step {i + 1}/{len(STEPS)} {STEPS[i][0]} {note}"
    sys.stdout.write("\r" + line[:160].ljust(160)); sys.stdout.flush()


def info(msg):
    sys.stdout.write("\r" + " " * 160 + "\r       " + msg + "\n"); sys.stdout.flush()


def done(i, msg):
    DONE[0] += STEPS[i][1]
    sys.stdout.write("\r" + " " * 160 + "\r" + f"[done] step {i + 1}/{len(STEPS)} {STEPS[i][0]}: {msg}\n"); sys.stdout.flush()


def die(msg):
    sys.stdout.write("\n"); print("STOP: " + msg); sys.exit(1)


def load_env(flow):
    cmd = f"cd '{flow}' && source setup.csh >& /dev/null && env"
    out = subprocess.run(["tcsh", "-c", cmd], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL).stdout.decode(errors="replace")
    env = {}
    for ln in out.splitlines():
        if "=" in ln and re.match(r"^[A-Za-z_][A-Za-z0-9_]*=", ln):
            k, v = ln.split("=", 1)
            env[k] = v
    if "DESIGN_NAME" not in env:
        die(f"setup.csh in {flow} did not set DESIGN_NAME")
    return env


def patch_synth(src, dst, mode):
    out = []
    for ln in open(src).read().splitlines():
        if re.match(r"\s*compile_ultra\b", ln) and mode != "base":
            out += ["# [cg_compare] clock gating: latch + AND gate (same function as an integrated clock gate, no test pin,",
                    "# so DC adds no test port to the design)",
                    "set_clock_gating_style -sequential_cell latch -positive_edge_logic {and} -negative_edge_logic {or} -control_point none -minimum_bitwidth 3",
                    'puts "CGSTYLE latch + AND"']
            if mode == "sec":
                out += ["if {[catch {set_clock_gating_objects -exclude [get_cells {u_dc u_ci u_pctrl u_ccu}]} e]} {",
                        '    puts "CGOBJ_FAIL $e"', '} else { puts "CGOBJ_OK" }']
            ln = ln.rstrip() + " -gate_clock"
        if re.match(r"\s*exit\s*$", ln):
            out += ["# [cg_compare] SDF for the gate sim; clock gating counts",
                    "write_sdf -version 2.1 $OUTPUT_DIR/${TOP_DESIGN}_synth.sdf",
                    "catch {report_clock_gating > $REPORT_DIR/${TOP_DESIGN}_clock_gating.rpt}",
                    'set icg [get_cells -quiet -hierarchical -filter "is_hierarchical == false && full_name =~ *clk_gate* && is_sequential == true"]',
                    'puts "CGCOUNT total [sizeof_collection $icg]"',
                    "set regs [all_registers -edge_triggered]",
                    "set gp {}",
                    "if {[sizeof_collection $icg] > 0} {",
                    '    catch {set gp [all_fanout -from [get_pins -of_objects $icg -filter "pin_direction == out"] -endpoints_only -flat]}',
                    "}",
                    "foreach b {u_dc u_ci u_pctrl u_ccu u_sec} {",
                    '    set nr [sizeof_collection [filter_collection $regs "full_name =~ $b/*"]]',
                    '    set ng 0; catch {set ng [sizeof_collection [filter_collection $gp "full_name =~ $b/*"]]}',
                    '    puts "CGREGS $b [sizeof_collection [filter_collection $icg "full_name =~ $b/*"]] $ng $nr"',
                    "}"]
        out.append(ln)
    if mode != "base" and not any("-gate_clock" in l for l in out):
        die(f"no compile_ultra line in {src}")
    open(dst, "w").write("\n".join(out) + "\n")


def strip_macros(raw, out, macros=("ws_macro", "dagm_macro", "dm_macro", "da_macro")):
    skip = False
    pat = re.compile(r"^module\s+(%s)[\s(]" % "|".join(macros))
    with open(raw) as fi, open(out, "w") as fo:
        for ln in fi:
            if pat.match(ln):
                skip = True
            if not skip:
                fo.write(ln)
            if skip and ln.startswith("endmodule"):
                skip = False


def fix_sdf(src, dst):
    """One value per triplet (the max, i.e. the synthesis WC corner), and zero delay through the clock-gating cells,
    as a balanced clock tree would give after CTS (else the gated flops get their clock late and the gate sim races)."""
    trip = re.compile(r"\(\s*([-+0-9.eE]*)\s*:\s*([-+0-9.eE]*)\s*:\s*([-+0-9.eE]*)\s*\)")

    def one(m):
        v = m.group(3) or m.group(2) or m.group(1)
        return f"({v}:{v}:{v})" if v else m.group(0)
    ct, inst, n0 = "", "", 0
    with open(src) as fi, open(dst, "w") as fo:
        for ln in fi:
            m = re.search(r'\(CELLTYPE\s+"([^"]+)"', ln)
            if m:
                ct = m.group(1)
            m = re.search(r"\(INSTANCE\s*([^)]*)\)", ln)
            if m:
                inst = m.group(1).strip()
            icg = ct.startswith("CKLNQD") or "clk_gate" in inst
            if "(IOPATH" in ln and icg:
                ln = trip.sub("(0:0:0)", ln); n0 += 1
            elif "(INTERCONNECT" in ln and "clk_gate" in ln.split("(INTERCONNECT", 1)[1].split()[0]:
                ln = trip.sub("(0:0:0)", ln); n0 += 1
            else:
                ln = trip.sub(one, ln)
            fo.write(ln)
    return n0


def dc_numbers(rep_dir, design, log):
    r = {"area": None, "wns": None, "cg": {}, "style": "", "objfail": False}
    a = os.path.join(rep_dir, f"{design}_area.rpt")
    if os.path.isfile(a):
        m = re.search(r"Total cell area:\s*([\d.]+)", open(a).read())
        r["area"] = float(m.group(1)) if m else None
    q = os.path.join(rep_dir, f"{design}_qor_real.rpt")
    if os.path.isfile(q):
        v = [float(x) for x in re.findall(r"Critical Path Slack:\s*(-?[\d.]+)", open(q).read())]
        r["wns"] = min(v) if v else None
    t = open(log, errors="replace").read() if os.path.isfile(log) else ""
    m = re.search(r"CGCOUNT total (\d+)", t)
    r["icg"] = int(m.group(1)) if m else 0
    r["cg"] = {m.group(1): (int(m.group(2)), int(m.group(3)), int(m.group(4))) for m in re.finditer(r"CGREGS (\w+) (\d+) (\d+) (\d+)", t)}
    m = re.search(r"CGSTYLE (.+)", t)
    r["style"] = m.group(1).strip() if m else ""
    r["objfail"] = "CGOBJ_FAIL" in t
    return r


def read_ppa(d):
    r = {"blk": {}}
    ph = os.path.join(d, "phase_energy.csv")
    if os.path.isfile(ph):
        for row in csv.reader(open(ph)):
            if row and row[0].startswith("Compute"):
                r["p_uW"], r["e_nJ"] = float(row[4]), float(row[5])
    be = os.path.join(d, "block_energy_nJ.csv")
    if os.path.isfile(be):
        # older ppa_v8 runs wrote phase and block names with commas unquoted, so count the four phase values from the end
        for row in list(csv.reader(open(be)))[1:]:
            nums = []
            for x in reversed(row):
                try:
                    nums.insert(0, float(x))
                except ValueError:
                    break
            if len(nums) == 4:
                key = row[0] if row[0].startswith("u_") else "top"
                r["blk"][key] = nums[2]                      # phases: boot + key, weight load, compute, rest
    sm = os.path.join(d, "summary.txt")
    if os.path.isfile(sm):
        t = open(sm).read()
        m = re.search(r"digital logic\s+([\d.]+) pJ", t)
        r["dig_pJ"] = float(m.group(1)) if m else None
        m = re.search(r"\n\s+total\s+([\d.]+) pJ", t)
        r["tot_pJ"] = float(m.group(1)) if m else None
        m = re.search(r"leakage ([\d.]+) uW x", t)
        r["leak_uW"] = float(m.group(1)) if m else None
        m = re.search(r"testbench: (.*)", t)
    return r


def run_all(jobs, step, note_of, serial, retry_pat=None):
    """jobs: {name: dict(cmd, cwd, env, log, frac_fn)}; runs them together (or one by one), returns {name: rc}.
    A job whose log matches retry_pat (e.g. no license) is run again alone after the others."""
    rc, order = {}, list(jobs)

    def start(n):
        j = jobs[n]
        j["t"] = time.time()
        j["p"] = subprocess.Popen(j["cmd"], cwd=j["cwd"], env=j["env"], stdin=subprocess.DEVNULL,
                                  stdout=open(j["log"], "w"), stderr=subprocess.STDOUT)
    pending = list(order)
    running = []
    retried = set()
    while pending or running:
        while pending and (not running or not serial):
            n = pending.pop(0); start(n); running.append(n)
            if not serial:
                time.sleep(2)                      # ppa_v8 names its work folder by the second
        for n in list(running):
            j = jobs[n]
            if j["p"].poll() is not None:
                running.remove(n)
                code = j["p"].returncode
                txt = open(j["log"], errors="replace").read()[-20000:] if os.path.isfile(j["log"]) else ""
                if code != 0 and retry_pat and re.search(retry_pat, txt) and n not in retried:
                    info(f"{n}: {note_of(n)} could not get a license while the others ran; it runs again alone")
                    retried.add(n); serial = True; pending.append(n)
                else:
                    rc[n] = code
        def st(n):
            if n in rc:
                return 1.0, "done"
            if n in running:
                f_ = jobs[n]["frac"]()
                return f_, "%.0f%%" % (100 * f_)
            return 0.0, "waiting"
        fr = sum(st(n)[0] for n in order) / len(order)
        bar(step, fr, " | ".join(n + " " + st(n)[1] for n in order))
        time.sleep(1)
    return rc


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--flow", default=os.path.expanduser("~/ci_work/dtop_flow"))
    ap.add_argument("--ppa", help="ppa_v8.py (default: next to this script, then ~/CRN65GP)")
    ap.add_argument("--ref", help="post-APR ppa_v8 result folder for the scaled estimate (default ~/ppa_v8_results/1208_104751, "
                                  "else the newest)")
    ap.add_argument("--serial", action="store_true", help="one tool run at a time (default: the three variants together)")
    ap.add_argument("--reuse", help="an earlier /tmp/$USER/cg/<stamp>: keep its synthesis results")
    a = ap.parse_args()
    user = os.environ.get("USER", "user")
    home = os.path.expanduser("~")
    flow = os.path.abspath(os.path.expanduser(a.flow))
    stamp = datetime.datetime.now().strftime("%m%d_%H%M%S")
    work = os.path.abspath(a.reuse) if a.reuse else f"/tmp/{user}/cg/{stamp}"
    os.makedirs(work, exist_ok=True)
    print(f"Clock gating what-if (synthesis netlists)  |  work {work}")

    # 1. find files
    s = 0
    bar(s, 0.2)
    for x in ("setup.csh", "synth/synth.tcl", "rtl/rtl.f", "sim"):
        if not os.path.exists(os.path.join(flow, x)):
            die(f"{flow}/{x} not found (use --flow)")
    env = load_env(flow)
    design = env["DESIGN_NAME"]
    dc = shutil.which("dc_shell", path=env.get("PATH", ""))
    if not dc:
        die("dc_shell not found after setup.csh")
    here = os.path.dirname(os.path.abspath(__file__))
    ppa = a.ppa or next((p for p in (os.path.join(here, "ppa_v8.py"), os.path.join(home, "CRN65GP", "ppa_v8.py")) if os.path.isfile(p)), None)
    if not ppa:
        die("ppa_v8.py not found (use --ppa)")
    if "--keep" not in open(ppa).read():
        die(f"{ppa} is an older version (no --keep / --no-spef); copy the new ppa_v8.py first")
    ref = a.ref or (os.path.join(home, "ppa_v8_results", "1208_104751")
                    if os.path.isfile(os.path.join(home, "ppa_v8_results", "1208_104751", "block_energy_nJ.csv")) else None)
    if not ref:
        c = sorted(glob.glob(os.path.join(home, "ppa_v8_results", "*", "block_energy_nJ.csv")), key=os.path.getmtime)
        ref = os.path.dirname(c[-1]) if c else None
    info(f"flow {flow} | design {design} | dc_shell {dc}")
    info(f"ppa {ppa} | post-APR reference {ref or 'none (no scaled estimate)'}")
    done(s, "ok")

    # 2. copy the flow
    s = 1
    for v, _ in VARIANTS:
        d = os.path.join(work, v)
        if a.reuse and os.path.isfile(os.path.join(d, "synth", "outputs", f"{design}_synth.sdf")):
            continue
        if os.path.isdir(d):
            shutil.rmtree(d)
        os.makedirs(d)
        shutil.copytree(os.path.join(flow, "rtl"), os.path.join(d, "rtl"))
        if os.path.isdir(os.path.join(flow, "scripts")):
            shutil.copytree(os.path.join(flow, "scripts"), os.path.join(d, "scripts"))
        shutil.copytree(os.path.join(flow, "synth"), os.path.join(d, "synth"),
                        ignore=shutil.ignore_patterns("outputs", "reports", "logs", "alib-*", "*.svf", "*.mr", "*.syn", "*.pvl", "*.log"))
        for sub in ("outputs", "reports", "logs"):
            os.makedirs(os.path.join(d, "synth", sub), exist_ok=True)
        patch_synth(os.path.join(flow, "synth", "synth.tcl"), os.path.join(d, "synth", "synth.tcl"), v)
    done(s, f"{len(VARIANTS)} copies in {work}")

    # 3. synthesis
    s = 2
    jobs = {}
    for v, name in VARIANTS:
        d = os.path.join(work, v, "synth")
        if a.reuse and os.path.isfile(os.path.join(d, "outputs", f"{design}_synth.sdf")):
            continue
        lg = os.path.join(d, "logs", "synth.log")
        jobs[v] = dict(cmd=[dc, "-64bit", "-f", "synth.tcl", "-output_log_file", lg], cwd=d,
                       env=dict(env, DESIGN_ROOT=os.path.join(work, v)), log=os.path.join(d, "logs", "dc_stdout.log"))
        jobs[v]["frac"] = (lambda j: (lambda: min(0.95, (time.time() - j["t"]) / 1200.0)))(jobs[v])
    rc = run_all(jobs, s, dict(VARIANTS).get, a.serial, r"(?i)unable to checkout|license") if jobs else {}
    syn = {}
    for v, name in VARIANTS:
        d = os.path.join(work, v, "synth")
        raw = os.path.join(d, "outputs", f"{design}_synth_raw.v")
        lg = os.path.join(d, "logs", "synth.log")
        if rc.get(v, 0) != 0 or not os.path.isfile(raw):
            errs = [l.rstrip() for l in open(lg, errors="replace") if re.match(r"\s*Error", l)][:5] if os.path.isfile(lg) else []
            die(f"synthesis ({name}) failed (exit {rc.get(v)}); log {lg}\n" + "\n".join(errs))
        net = os.path.join(d, "outputs", f"{design}_synth.v")
        strip_macros(raw, net)
        sdf0 = os.path.join(d, "outputs", f"{design}_synth.sdf")
        sdf = os.path.join(d, "outputs", f"{design}_synth_sim.sdf")
        nz = fix_sdf(sdf0, sdf) if os.path.isfile(sdf0) else None
        r = dc_numbers(os.path.join(d, "reports"), design, lg)
        r.update(net=net, sdf=sdf if nz is not None else None, nz=nz)
        syn[v] = r
        gated = sum(x[1] for x in r["cg"].values()); regs = sum(x[2] for x in r["cg"].values())
        info(f"{name}: cell area {r['area'] or 0:,.1f} um2, setup WNS {r['wns']} ns, "
             + (f"{r['icg']} clock gates, {gated} of {regs} block registers gated ({r['style']})" if v != "base" else f"{regs} block registers")
             + ("" if r["sdf"] else ", NO SDF (zero-delay gate sim)"))
        if v == "sec" and (r["objfail"] or any(r["cg"].get(b, (0, 0, 0))[0] for b in BLOCKS if b != "u_sec")):
            info("   note: DC also put clock gates outside u_sec in the 'security block' run (the exclude did not hold)")
    done(s, ", ".join(f"{v} {syn[v]['icg']} gates" for v, _ in VARIANTS))

    # 4. gate sim + power with ppa_v8
    s = 3
    cw = [sum(PPA_W[:k]) / sum(PPA_W) for k in range(len(PPA_W) + 1)]
    jobs = {}
    for v, name in VARIANTS:
        keep = os.path.join(work, v, f"ppa_{v}")
        cmd = [sys.executable, "-u", ppa, "--flow", flow, "--netlist", syn[v]["net"], "--no-spef", "--no-macro", "--keep", keep]
        cmd += ["--sdf", syn[v]["sdf"]] if syn[v]["sdf"] else ["--no-sdf"]
        lg = os.path.join(work, f"ppa_{v}.log")
        jobs[v] = dict(cmd=cmd, cwd=work, env=os.environ.copy(), log=lg, keep=keep)

        def frac(j=jobs[v]):
            try:
                txt = open(j["log"], errors="replace").read()
            except OSError:
                return 0.0
            k = max([int(m) for m in re.findall(r"\[done\] step (\d+)/\d+", txt)] or [0])
            nxt = cw[min(k + 1, len(PPA_W))] - cw[k]
            return min(0.99, cw[k] + 0.5 * nxt)
        jobs[v]["frac"] = frac
    rc = run_all(jobs, s, dict(VARIANTS).get, a.serial, r"(?i)unable to checkout|license.*(fail|not available)")
    pw = {}
    for v, name in VARIANTS:
        j = jobs[v]
        txt = open(j["log"], errors="replace").read()
        if rc.get(v) != 0 or not os.path.isfile(os.path.join(j["keep"], "phase_energy.csv")):
            tail = [l.rstrip() for l in txt.splitlines() if l.strip()][-8:]
            die(f"ppa_v8 ({name}) stopped (exit {rc.get(v)}); log {j['log']}\n" + "\n".join(tail))
        pw[v] = read_ppa(j["keep"])
        tb = re.findall(r"^\s*testbench: (.*)$", txt, re.M)
        pw[v]["tb"] = tb[0].strip() if tb else ""
        info(f"{name}: {pw[v]['tb'][:90] or 'testbench ran'} | compute {pw[v].get('p_uW', 0):.1f} uW at 100 MHz")
        if re.search(r"FAIL", pw[v]["tb"]):
            info(f"   WARNING: the gate-level test failed on the {name} netlist; its activity may not be right")
    done(s, ", ".join(f"{v} {pw[v].get('p_uW', 0):.0f} uW" for v, _ in VARIANTS))

    # 5. compare
    s = 4
    out = []
    w = out.append
    keys = [v for v, _ in VARIANTS]
    hdr = [n for _, n in VARIANTS]
    col = lambda x: f"{x:>24}"
    row = lambda label, vals: w(f"{label:36}" + "".join(col(x) for x in vals))
    b0 = pw["base"]
    w(f"Clock gating what-if ({stamp}), design {design}")
    w("A) Synthesis netlists: DC compile_ultra (WC library, ideal clock, no clock tree, no wires); gate sim with the DC SDF")
    w("   (clock-gate delays set to 0, as a balanced clock tree would give); PrimePower TT 1.0 V 25 C without SPEF; same test")
    w("   as ppa_v8. Compare the columns with each other.")
    w("")
    row("", hdr)
    row("clock gates (ICG cells)", [str(syn[k]["icg"]) for k in keys])
    for b in BLOCKS:
        row(f"  {b} gated / registers", [f"{syn[k]['cg'].get(b, (0, 0, 0))[1]} / {syn[k]['cg'].get(b, (0, 0, 0))[2]}" for k in keys])
    row("cell area (um2, DC)", [f"{syn[k]['area'] or 0:,.1f}" for k in keys])
    row("setup WNS (ns, DC, 5 ns clock)", [str(syn[k]["wns"]) for k in keys])
    row("testbench", [("PASS" if "PASS" in pw[k]["tb"] else ("FAIL" if "FAIL" in pw[k]["tb"] else "?")) for k in keys])

    def rel(k, x, b, unit_fmt="{:,.1f}"):
        if x is None:
            return "n/a"
        return unit_fmt.format(x) + (f" ({100 * (x - b) / b:+.1f}%)" if b and k != "base" else "")
    row("digital power, compute (uW, 100 MHz)", [rel(k, pw[k].get("p_uW"), b0.get("p_uW")) for k in keys])
    row("leakage (uW)", [rel(k, pw[k].get("leak_uW"), b0.get("leak_uW")) for k in keys])
    w("")
    w("   compute-phase energy by block (nJ, 4 jobs) and share of the digital total")
    blks = sorted(b0["blk"], key=lambda b: -b0["blk"][b])
    for b in blks:
        row(f"  {b}", [(f"{pw[k]['blk'][b]:,.1f} ({100 * pw[k]['blk'][b] / pw[k]['e_nJ']:.1f}%)"
                        if b in pw[k]["blk"] and pw[k].get("e_nJ") else "n/a") for k in keys])
    row("  total", [rel(k, pw[k].get("e_nJ"), b0.get("e_nJ")) for k in keys])
    if ref and os.path.isfile(os.path.join(ref, "block_energy_nJ.csv")):
        R = read_ppa(ref)
        w("")
        w(f"B) Estimate for the post-APR chip: block energies of {ref} (compute phase, with clock tree and SPEF) times the change")
        w("   that block shows in A); the top level (clock tree root, syncs) scaled by the change of all blocks together.")
        w("   An estimate, not a run: the clock tree after CTS would change with the gates.")
        w("")
        row("", ["post-APR (reference)"] + hdr[1:])
        est = {}
        for k in keys[1:]:
            e = {}
            bs = [b for b in R["blk"] if b != "top"]
            for b in bs:
                ratio = pw[k]["blk"].get(b, 0) / b0["blk"][b] if b0["blk"].get(b) else 1.0
                e[b] = R["blk"][b] * ratio
            sb = sum(b0["blk"].get(b, 0) for b in bs); sk = sum(pw[k]["blk"].get(b, 0) for b in bs)
            e["top"] = R["blk"].get("top", 0) * (sk / sb if sb else 1.0)
            est[k] = e
        for b in sorted(R["blk"], key=lambda b: -R["blk"][b]):
            tot_r = sum(R["blk"].values())
            row(f"  {b}", [f"{R['blk'][b]:,.1f} ({100 * R['blk'][b] / tot_r:.1f}%)"]
                + [f"{est[k][b]:,.1f} ({100 * est[k][b] / sum(est[k].values()):.1f}%)" for k in keys[1:]])
        tot_r = sum(R["blk"].values())
        row("  total (nJ, compute phase)", [f"{tot_r:,.1f}"] + [f"{sum(est[k].values()):,.1f} ({100 * (sum(est[k].values()) - tot_r) / tot_r:+.1f}%)" for k in keys[1:]])
        if R.get("dig_pJ") and R.get("tot_pJ"):
            mac = R["tot_pJ"] - R["dig_pJ"]
            vals = [f"{R['tot_pJ']:.1f} pJ, {4 / R['tot_pJ']:.4f} TOPS/W"]
            for k in keys[1:]:
                e_pl = R["dig_pJ"] * sum(est[k].values()) / tot_r + mac
                vals.append(f"{e_pl:.1f} pJ, {4 / e_pl:.4f} TOPS/W")
            row("  per plane at 200 MHz (SoC)", vals)
            sec_r = R["blk"].get("u_sec", 0) / tot_r
            row("  security share of digital energy", [f"{100 * sec_r:.1f}%"] + [f"{100 * est[k].get('u_sec', 0) / sum(est[k].values()):.1f}%" for k in keys[1:]])
    txt = "\n".join(out)
    open(os.path.join(work, "cg_compare.txt"), "w").write(txt + "\n")
    with open(os.path.join(work, "cg_compare.csv"), "w") as f:
        f.write("variant,icg,area_um2,wns_ns,p_comp_uW,leak_uW,e_comp_nJ," + ",".join(f'"{b}"' for b in blks) + "\n")
        for k in keys:
            f.write(f"{k},{syn[k]['icg']},{syn[k]['area']},{syn[k]['wns']},{pw[k].get('p_uW')},{pw[k].get('leak_uW')},{pw[k].get('e_nJ')},"
                    + ",".join(str(pw[k]["blk"].get(b, "")) for b in blks) + "\n")
    tgz = f"/tmp/{user}/cg_{os.path.basename(work)}.tgz"
    with tarfile.open(tgz, "w:gz") as t:
        base = f"cg_{os.path.basename(work)}"
        t.add(os.path.join(work, "cg_compare.txt"), arcname=f"{base}/cg_compare.txt")
        t.add(os.path.join(work, "cg_compare.csv"), arcname=f"{base}/cg_compare.csv")
        for k in keys:
            for f in glob.glob(os.path.join(work, k, "synth", "reports", "*")):
                t.add(f, arcname=f"{base}/{k}/synth_reports/{os.path.basename(f)}")
            for f in ("summary.txt", "phase_energy.csv", "block_energy_nJ.csv", "C_hier.rpt", "C_total.rpt", "pp.log"):
                p_ = os.path.join(work, k, f"ppa_{k}", f)
                if os.path.isfile(p_):
                    t.add(p_, arcname=f"{base}/{k}/ppa/{f}")
    done(s, "table below")
    print("\n" + txt)
    print(f"\nTotal time {fmt(time.time() - T0)}.  Results: {work}/cg_compare.txt  |  Packed for the Mac: {tgz}")


if __name__ == "__main__":
    main()
