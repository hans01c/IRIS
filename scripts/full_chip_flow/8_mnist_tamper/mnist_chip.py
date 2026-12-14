#!/usr/bin/env python3
"""mnist_chip.py -- MNIST on the chip: the 7 signal I/O pads + the post-APR core netlist, gate sim with the Innovus
TT SDF, digital power with PrimePower (SPEF, TT 1.0 V 25 C), energy and time per image.

What is simulated
  chip_top = the 7 signal pads of the pad frame (cell types read from the full-chip LVS source netlist, models from
  the TSMC I/O library) + cim_chip_core (APR v8 netlist, block hierarchy kept, TT SDF from the signoff database).
  The three SRAM macros are the behavioural models of the flow (sim/macro_models.v): their energy comes from the
  Spectre numbers of ppa_v8 run 1208_104751 (per bit-plane + leakage), as stated in the summary.
  Not in the power numbers: the pads (3.3 V I/O) and the host processor that adds the partial sums.

Steps (work files in /tmp/$USER/mnist_chip/<stamp>; design files are only read)
  1. Find files    : flow, APR netlist, I/O pad models, LVS source netlist, PrimePower, the MNIST test files
  2. Delays + SPEF : the TT SDF and SPEF that ppa_v8 wrote (/tmp/$USER/ppa_v8/timing), or Innovus writes them again
  3. Pad wrapper   : chip_top_pads.v with the pad cell of each signal as in the chip schematic
  4. Compile       : cells, pads, netlist, macro models, wrapper, tb_mnist.v (ModelSim)
  5. Gate sim      : all 398 weight loads of the 784-32-10 MLP, 2 test images per job; every output byte checked;
                     cumulative SAIF at 7 points (boot, load 0, its jobs, load 199, its jobs, end)
  6. Power         : PrimePower, one run per SAIF
  7. Report        : energy per load / job / image at the test clock (100 MHz) and at 200 MHz

Usage (ug145 terminal, same machine as the ppa_v8 run):  python3 mnist_chip.py [--mode power|check|tamper] [--images N]
  --mode power   (default) the run above: gate sim with SAIF marks + PrimePower, energy per image (--images 2..8)
  --mode check   gate sim only, no SAIF and no power: every output byte of N test images checked (--images 2..100,
                 even); the summary lists the class of each image
  --mode tamper  gate sim only: after boot, load --tamper-load is sent with ciphertext bit --tamper-bit flipped
                 (default load 396, bit 104: the worst single bit of the Python sweep). Checks that the tag check
                 sets AUTH_ERROR, clears the weight SRAM and refuses START / READ_OUT; then RST_N, boot, the same
                 load untouched and its jobs (every byte checked)
Options: --netlist FILE --sdf FILE --spef FILE --padlib FILE --srcnet FILE --images N --tb-mhz 100|50|25
"""
import argparse, datetime, glob, gzip, os, re, shutil, subprocess, sys, tarfile, time

STEPS = [("Find files", 2), ("Delays + SPEF", 4), ("Pad wrapper", 1), ("Compile", 3), ("Gate sim", 72),
         ("Power", 15), ("Report", 3)]
TOTAL_W = sum(w for _, w in STEPS)
T0 = time.time()
DONE = [0.0]
CELL_V = "/CMC/kits/tsmc_65nm_libs/tcbn65gplus/TSMCHOME/digital/Front_End/verilog/tcbn65gplus_140b/tcbn65gplus.v"
LIB_DIR = "/CMC/kits/tsmc_65nm_libs/tcbn65gplus/TSMCHOME/digital/Front_End/timing_power_noise/NLDM/tcbn65gplus_140b"
PAD_ROOTS = ["/CMC/kits/tsmc_65nm_libs", "/nfs/vrg/cmc/cmc/kits/tsmc_65nm_libs"]
PAD_LIB = "tpfn65gpgv2od3"
SIGNALS = ["CLK", "RST_N", "TEST_SCAN", "CS_N", "MOSI", "MISO", "DONE_IRQ"]
OUTPUTS = {"MISO", "DONE_IRQ"}
# pad cells from the pad frame build (padframe log), used only if the LVS source netlist is not found
PAD_FALLBACK = {"RST_N": "PDIDGZ", "TEST_SCAN": "PDDDGZ", "CS_N": "PDIDGZ", "CLK": "PDIDGZ", "MOSI": "PDIDGZ",
                "MISO": "PDO02CDG", "DONE_IRQ": "PDO02CDG"}
# macros (Spectre, ppa_v8 run 1208_104751, TT 1.0 V): dynamic energy per accepted bit-plane and leakage
MACRO_PLANE_J = (0.869 + 0.541 + 0.276) * 1e-12
MACRO_LEAK_W = (39.879 + 6.688 + 5.906) * 1e-6
PLANES_PER_JOB = 64
TB_CLK_NS = 10.0                       # testbench clock period (set from --tb-mhz)
F_PEAK = 200e6
EST = {"reload": 98.96, "batch8": 32.89, "batch": 27.36}   # earlier estimate (RTL cycles x energy per cycle), uJ
NUM = r"[-+]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?"
UNIT_W = {"W": 1.0, "mW": 1e-3, "uW": 1e-6, "nW": 1e-9, "pW": 1e-12, "fW": 1e-15}
MARKS = [(1, "boot done"), (2, "weights of load 0 done"), (3, "jobs of load 0 done"), (4, "start of load 199"),
         (5, "weights of load 199 done"), (6, "jobs of load 199 done"), (99, "end")]


def fmt(sec):
    sec = int(max(0, sec))
    return "%02d:%02d" % (sec // 60, sec % 60) if sec < 3600 else "%d:%02d:%02d" % (sec // 3600, sec % 3600 // 60, sec % 60)


def bar(i, frac, note=""):
    p = (DONE[0] + STEPS[i][1] * min(max(frac, 0.0), 1.0)) / TOTAL_W
    el = time.time() - T0
    eta = fmt(el / p - el) if p > 0.03 else "--:--"
    n = int(30 * p)
    line = "[%s%s] %5.1f%% | %s | ETA %s | step %d/%d %s %s" % ("#" * n, "." * (30 - n), 100 * p, fmt(el), eta,
                                                                i + 1, len(STEPS), STEPS[i][0], note)
    sys.stdout.write("\r" + line[:150].ljust(150)); sys.stdout.flush()


def info(msg):
    sys.stdout.write("\r" + " " * 150 + "\r       " + msg + "\n"); sys.stdout.flush()


def done(i, msg):
    DONE[0] += STEPS[i][1]
    sys.stdout.write("\r" + " " * 150 + "\r" + "[done] step %d/%d %s: %s\n" % (i + 1, len(STEPS), STEPS[i][0], msg))
    sys.stdout.flush()


def die(msg):
    sys.stdout.write("\n"); print("STOP: " + msg); sys.exit(1)


def load_env(flow):
    if not os.path.isfile(os.path.join(flow, "setup.csh")):
        die("no setup.csh in %s (use --flow)" % flow)
    out = subprocess.run(["tcsh", "-c", "cd '%s' && source setup.csh >& /dev/null && env -0" % flow],
                         stdout=subprocess.PIPE, stderr=subprocess.DEVNULL).stdout
    env = {}
    for item in out.split(b"\0"):
        if b"=" in item:
            k, v = item.split(b"=", 1)
            env[k.decode(errors="replace")] = v.decode(errors="replace")
    if "DESIGN_NAME" not in env:
        die("setup.csh did not set DESIGN_NAME")
    return env


def run_quiet(cmd, cwd, env, log, i, est, f0=0.0, f1=0.95, timeout=4 * 3600):
    with open(log, "w") as lf:
        p = subprocess.Popen(cmd, cwd=cwd, env=env, stdin=subprocess.DEVNULL, stdout=lf, stderr=subprocess.STDOUT)
        t = time.time()
        while p.poll() is None:
            el = time.time() - t
            bar(i, f0 + (f1 - f0) * min(1.0, el / est), "(running %s)" % fmt(el))
            if el > timeout:
                p.kill(); return -9
            time.sleep(1)
        return p.returncode


def strip_comments(t):
    return re.sub(r"//[^\n]*", "", re.sub(r"/\*.*?\*/", "", t, flags=re.S))


def module_ports(text, name):
    m = re.search(r"^\s*module\s+" + re.escape(name) + r"\s*(#\s*\(.*?\))?\s*\((.*?)\)\s*;", strip_comments(text), re.S | re.M)
    if not m:
        return None
    ports = []
    for p in m.group(2).split(","):
        w = re.findall(r"[A-Za-z_][\w$]*", p)
        if w:
            ports.append(w[-1])
    return ports


def total_power(txt):
    m = re.search(r"^\s*Total Power\s*=\s*(" + NUM + r")\s*(fW|pW|nW|uW|mW|W)?", txt, re.M)
    if m:
        return float(m.group(1)) * UNIT_W.get(m.group(2) or "W", 1.0)
    d = re.search(r"Total Dynamic Power\s*=\s*(" + NUM + r")\s*(fW|pW|nW|uW|mW|W)", txt)
    l = re.search(r"Cell Leakage Power\s*=\s*(" + NUM + r")\s*(fW|pW|nW|uW|mW|W)", txt)
    if d and l:
        return float(d.group(1)) * UNIT_W[d.group(2)] + float(l.group(1)) * UNIT_W[l.group(2)]
    return None


def leak_power(txt):
    m = re.search(r"Cell Leakage Power\s*=\s*(" + NUM + r")\s*(fW|pW|nW|uW|mW|W)?", txt)
    return float(m.group(1)) * UNIT_W.get(m.group(2) or "W", 1.0) if m else None


def hier_shares(txt, design):
    tokre = re.compile(r"^(" + NUM + r")(fW|pW|nW|uW|mW|W)?$")
    rows, top = {}, None
    for line in txt.splitlines():
        t = line.split()
        if len(t) < 3 or not re.match(r"[A-Za-z_]", t[0]):
            continue
        vals = []
        for x in t[1:]:
            m = tokre.match(x)
            if m:
                vals.append((float(m.group(1)) * UNIT_W[m.group(2)]) if m.group(2) else float(m.group(1)))
        if len(vals) < 2:
            continue
        if t[0] == design and top is None:
            top = vals
        elif top is not None and line.startswith((" ", "\t")):
            rows.setdefault(t[0], vals)
    if top is None or not rows:
        return None
    if abs(top[-1] - 100) <= 1.0 and all(0 <= v[-1] <= 100.5 for v in rows.values()) and sum(v[-1] for v in rows.values()) <= 101:
        return {k: v[-1] for k, v in rows.items()}
    if top[-1] > 0:
        sh = {k: 100.0 * v[-1] / top[-1] for k, v in rows.items()}
        if all(x >= 0 for x in sh.values()) and sum(sh.values()) <= 101:
            return sh
    return None


def annot_pct(txt):
    m = re.search(r"^\s*Nets\s+\d+\s*\(\s*(" + NUM + r")%\)", txt, re.M)
    if m:
        return float(m.group(1))
    for line in txt.splitlines():
        if re.search(r"\bnets?\b", line, re.I) and "%" in line:
            m = re.search(r"(" + NUM + r")\s*%", line)
            if m:
                return float(m.group(1))
    return None


def find_padlib(user_path):
    if user_path:
        return os.path.abspath(os.path.expanduser(user_path))
    cands = []
    for root in PAD_ROOTS:
        if not os.path.isdir(root):
            continue
        for dpath, dnames, fnames in os.walk(root):
            depth = dpath[len(root):].count(os.sep)
            if PAD_LIB not in dpath[len(root):]:
                dnames[:] = [d for d in dnames if PAD_LIB in d or d == "OA_libs"]
            if depth > 9:
                dnames[:] = []
            for f in fnames:
                if f.endswith(".v") and f.startswith(PAD_LIB):
                    cands.append(os.path.join(dpath, f))
    good = []
    for c in cands:
        try:
            t = open(c, errors="replace").read()
        except OSError:
            continue
        if re.search(r"^\s*module\s+PDIDGZ\b", t, re.M):
            good.append(c)
    good.sort(key=lambda p: ("pwr" in os.path.basename(p).lower(), len(os.path.basename(p)), p))
    return good[0] if good else None


def pads_from_srcnet(path):
    """[(instance, cell, {pin: net})] for the signal pads in the full-chip LVS source netlist (SPICE / CDL)."""
    lines = []
    for ln in open(path, errors="replace"):
        ln = ln.rstrip("\n")
        if ln.startswith("+") and lines:
            lines[-1] += " " + ln[1:]
        else:
            lines.append(ln)
    subpins, insts = {}, []
    for ln in lines:
        t = ln.split()
        if not t or t[0].startswith("*"):
            continue
        if t[0].upper() == ".SUBCKT":
            subpins[t[1].upper()] = [x for x in t[2:] if "=" not in x and x.upper() != "$PINS"]
        elif t[0][0] in "Xx":
            insts.append(t)
    out = []
    for t in insts:
        name = t[0]
        if "/" in t:
            k = t.index("/")
            cell, nets = t[k + 1], t[1:k]
            pins = dict(zip(subpins.get(cell.upper(), []), nets))
        elif "$PINS" in [x.upper() for x in t]:
            k = [x.upper() for x in t].index("$PINS")
            cell = t[k - 1]
            pins = dict(x.split("=", 1) for x in t[k + 1:] if "=" in x)
        else:
            body = [x for x in t[1:] if "=" not in x]
            if not body:
                continue
            cell, nets = body[-1], body[:-1]
            pins = dict(zip(subpins.get(cell.upper(), []), nets))
        if cell.upper() in ("PDIDGZ", "PDDDGZ", "PDUDGZ", "PDO02CDG", "PDO04CDG", "PDO08CDG", "PDO12CDG", "PDO16CDG", "PDO24CDG"):
            out.append((name, cell.upper(), {k.upper(): v for k, v in pins.items()}))
    return out


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser()
    ap.add_argument("--flow", default=os.path.expanduser("~/ci_work/dtop_flow"))
    ap.add_argument("--netlist"); ap.add_argument("--sdf"); ap.add_argument("--spef")
    ap.add_argument("--padlib"); ap.add_argument("--srcnet")
    ap.add_argument("--cells", default=CELL_V, help="standard-cell Verilog models")
    ap.add_argument("--images", type=int, default=8, help="test images (even): 2..8 in power mode, 2..100 in check mode")
    ap.add_argument("--mode", default="power", choices=("power", "check", "tamper"))
    ap.add_argument("--tamper-load", type=int, default=396)
    ap.add_argument("--tamper-bit", type=int, default=104)
    ap.add_argument("--tb-mhz", type=float, default=100.0, choices=(100.0, 50.0, 25.0),
                    help="testbench clock (default 100 MHz, as in ppa_v8); lower it if the pad delays break the serial timing")
    a = ap.parse_args()
    user = os.environ.get("USER", "user")
    home = os.path.expanduser("~")
    stamp = datetime.datetime.now().strftime("%m%d_%H%M%S")
    work = "/tmp/%s/mnist_chip/%s" % (user, stamp)
    keep = os.path.join(home, "mnist_chip_results", stamp)
    while os.path.exists(work):                      # two runs started in the same second
        work += "_1"; keep += "_1"; stamp += "_1"
    os.makedirs(work)
    if a.images < 2 or a.images % 2:
        die("--images must be an even number >= 2")
    if a.mode == "power" and a.images > 8:
        die("power mode takes up to 8 images (use --mode check for more)")
    if a.mode == "tamper":
        a.images = 8
        if not (0 <= a.tamper_load < 398 and 0 <= a.tamper_bit < 512):
            die("--tamper-load 0..397, --tamper-bit 0..511")
    njobs = a.images // 2
    if a.mode != "power":
        STEPS[4] = ("Gate sim", 86)
        STEPS[5] = ("Power (not in %s mode)" % a.mode, 0)
        global TOTAL_W
        TOTAL_W = sum(w for _, w in STEPS)
    global TB_CLK_NS
    TB_CLK_NS = 1000.0 / a.tb_mhz
    print("MNIST on the chip (I/O pads + post-APR core), mode %s  |  work %s" % (a.mode, work))

    # ---------------- 1. find files ----------------
    s = 0
    bar(s, 0.05)
    flow = os.path.abspath(os.path.expanduser(a.flow))
    env = load_env(flow)
    design = env["DESIGN_NAME"]
    for tool in ("vlib", "vlog", "vsim"):
        if not shutil.which(tool, path=env.get("PATH", "")):
            die("%s not found after setup.csh" % tool)
    pkg = {k: os.path.join(here, k) for k in ("tb_mnist.v", "mnist_vec.hex", "mnist_expect.txt")}
    for p in pkg.values():
        if not os.path.isfile(p):
            die("missing " + p)
    with open(pkg["mnist_vec.hex"]) as f:
        head = [int(f.readline(), 16) for _ in range(4)]
    if head[0] != 0x4D4E4931:
        die("mnist_vec.hex has the wrong format")
    if njobs > head[2]:
        die("mnist_vec.hex holds %d images; asked for %d" % (2 * head[2], a.images))
    if a.netlist:
        netlist = os.path.abspath(os.path.expanduser(a.netlist))
    else:
        c = [os.path.join(flow, "apr", "DBS", "LEC", "signoff.v.gz")] + sorted(glob.glob(os.path.join(flow, "apr", "outputs", "*.v")), key=os.path.getmtime, reverse=True)
        netlist = next((x for x in c if os.path.isfile(x)), None)
    if not netlist or not os.path.isfile(netlist):
        die("no post-APR netlist (looked for %s/apr/DBS/LEC/signoff.v.gz); give --netlist" % flow)
    plain = os.path.join(work, design + "_apr.v")
    if netlist.endswith(".gz"):
        with gzip.open(netlist, "rb") as fi, open(plain, "wb") as fo:
            shutil.copyfileobj(fi, fo)
    else:
        shutil.copy2(netlist, plain)
    ntext = open(plain, errors="replace").read()
    core_ports = module_ports(ntext, design)
    if not core_ports:
        die("module %s not found in %s" % (design, netlist))
    miss = [x for x in SIGNALS if x not in core_ports]
    if miss:
        die("core ports %s not in the netlist's %s ports %s" % (miss, design, core_ports))
    blocks = re.findall(r"^\s*\\?([A-Za-z_]\w*)\s+(u_\w+)\s*\(", strip_comments(ntext.split("module " + design, 1)[1].split("endmodule", 1)[0]), re.M)
    cell_v = os.path.abspath(os.path.expanduser(a.cells))
    if not os.path.isfile(cell_v):
        die("cell models not found: " + cell_v)
    mm = os.path.join(flow, "sim", "macro_models.v")
    if not os.path.isfile(mm):
        die("no macro models " + mm)
    mtext = open(mm, errors="replace").read()
    macro_files = [mm]
    if re.search(r"^\s*\\?da_macro\s", ntext, re.M) and not re.search(r"^\s*module\s+da_macro\b", strip_comments(mtext), re.M):
        body = re.search(r"^\s*module\s+dagm_macro\b.*?^\s*endmodule\b", strip_comments(mtext), re.S | re.M)
        if not body:
            die("the netlist uses da_macro and macro_models.v has no da_macro or dagm_macro model")
        dm = os.path.join(work, "da_macro_model.v")
        open(dm, "w").write("// dagm_macro model from %s, renamed for the APR v8 netlist\n" % mm
                            + re.sub(r"^(\s*module\s+)dagm_macro\b", r"\1da_macro", body.group(0), count=1, flags=re.M) + "\n")
        macro_files.append(dm)
    bar(s, 0.3, "(looking for the I/O pad models)")
    padlib = find_padlib(a.padlib)
    if not padlib or not os.path.isfile(padlib):
        die("no Verilog model of the I/O library %s (module PDIDGZ) under %s; give --padlib <file.v>" % (PAD_LIB, " or ".join(PAD_ROOTS)))
    srcnet = os.path.abspath(os.path.expanduser(a.srcnet)) if a.srcnet else "/tmp/%s/calibre_chip_lvs/chip_top.src.net" % user
    if not os.path.isfile(srcnet):
        c = sorted(glob.glob("/tmp/%s/calibre_chip_lvs/*.src.net" % user) + glob.glob("/tmp/%s/*/chip_top*.src.net" % user), key=os.path.getmtime)
        srcnet = c[-1] if c else None
    pt = shutil.which("pt_shell", path=env.get("PATH", ""))
    if not pt:
        c = (glob.glob("/CMC/tools/synopsys/*/bin/pt_shell") + glob.glob("/CMC/tools/synopsys/*/*/bin/pt_shell")
             + glob.glob("/CMC/tools/synopsys/*/*/*/bin/pt_shell"))
        c.sort(key=lambda p: (("2024" in p) or ("2023" in p), p))
        pt = c[-1] if c else None
    if not pt:
        die("pt_shell (PrimePower) not found")
    sdcs = sorted(glob.glob(os.path.join(flow, "synth", "sdc", "*.sdc")))
    sdc = next((x for x in sdcs if os.path.basename(x) == "constraints.sdc"), sdcs[0] if sdcs else None)
    info("design %s | netlist %s | blocks %s" % (design, netlist, ", ".join(i for _, i in blocks)))
    info("pad models %s | LVS source netlist %s | PrimePower %s" % (padlib, srcnet or "not found", pt))
    done(s, "files found")

    # ---------------- 2. SDF + SPEF ----------------
    s = 1
    tdir = "/tmp/%s/ppa_v8/timing" % user
    db = os.path.join(flow, "apr", "DBS", "signoff.enc.dat")
    c_sdf, c_spef = os.path.join(tdir, design + "_tt.sdf"), os.path.join(tdir, "rc_typical.spef.gz")
    fresh = lambda f: os.path.isfile(f) and os.path.getsize(f) > 20 and (not os.path.isdir(db) or os.path.getmtime(f) > os.path.getmtime(db))
    sdf = os.path.abspath(os.path.expanduser(a.sdf)) if a.sdf else None
    spef = os.path.abspath(os.path.expanduser(a.spef)) if a.spef else None
    if not (sdf and spef) and not (fresh(c_sdf) and fresh(c_spef)):
        inv = shutil.which("innovus", path=env.get("PATH", ""))
        if not os.path.isdir(db) or not inv:
            die("no TT SDF / SPEF in %s and cannot write them (database %s, innovus %s); run this on the machine of the "
                "ppa_v8 run (ug145) or give --sdf and --spef" % (tdir, db, inv or "not found"))
        os.makedirs(tdir, exist_ok=True)
        tcl = os.path.join(work, "write_sdf_spef.tcl")
        open(tcl, "w").write("restoreDesign %s %s\nsetExtractRCMode -engine postRoute -effortLevel medium\nextractRC\n"
                             "rcOut -rc_corner rc_typical -spef %s\nwrite_sdf -view func_tt %s\nexit\n" % (db, design, c_spef, c_sdf))
        info("Innovus: restore the signoff database, write the func_tt SDF and the rc_typical SPEF (about 5-15 min)")
        run_quiet([inv, "-nowin", "-64", "-init", tcl, "-log", os.path.join(work, "innovus_sdf.log")], tdir, env,
                  os.path.join(work, "innovus_sdf.out"), s, 600)
        if not (fresh(c_sdf) and fresh(c_spef)):
            die("Innovus did not write the SDF / SPEF; see %s/innovus_sdf.log" % work)
    sdf = sdf or c_sdf
    spef = spef or c_spef
    done(s, "SDF %s | SPEF %s" % (sdf, spef))

    # ---------------- 3. pad wrapper ----------------
    s = 2
    ptext = open(padlib, errors="replace").read()
    pads, src = {}, "pad frame build (fallback list)"
    if srcnet:
        found = pads_from_srcnet(srcnet)
        for inst, cell, pins in found:
            for pnet in (pins.get("PAD", ""), pins.get("C", ""), pins.get("I", "")):
                nm = re.sub(r"_C$", "", pnet.upper().lstrip("\\").split("!")[0])
                if nm in SIGNALS:
                    pads[nm] = (cell, inst)
                    break
        if set(pads) == set(SIGNALS):
            src = "full-chip LVS source netlist " + srcnet
        else:
            info("WARNING: the LVS source netlist gave pads for %s only; using the pad frame list" % sorted(pads))
            pads = {}
    if not pads:
        pads = {k: (v, "-") for k, v in PAD_FALLBACK.items()}
    v = ["// chip_top_pads.v -- the 7 signal I/O pads of the pad frame around the post-APR core (written by mnist_chip.py)",
         "// pad cells from: " + src, "// models: " + padlib,
         "module chip_top (" + ", ".join(SIGNALS) + ");",
         "    input  " + ", ".join(x for x in SIGNALS if x not in OUTPUTS) + ";",
         "    output " + ", ".join(x for x in SIGNALS if x in OUTPUTS) + ";",
         "    wire   " + ", ".join(x + "_c" for x in SIGNALS) + ";"]
    warn = []
    for sig in SIGNALS:
        cell = pads[sig][0]
        ports = module_ports(ptext, cell)
        if not ports:
            die("no module %s in %s" % (cell, padlib))
        inside = "I" if sig in OUTPUTS else "C"
        if "PAD" not in ports or inside not in ports:
            die("%s ports %s: expected PAD and %s" % (cell, ports, inside))
        extra = [p for p in ports if p not in ("PAD", inside)]
        if extra:
            warn.append("%s %s: ports %s left open" % (cell, sig, extra))
        v.append("    %-9s p_%s (.PAD(%s), .%s(%s_c));" % (cell, sig.lower(), sig, inside, sig))
    v.append("    %s u_core (%s);" % (design, ", ".join(".%s(%s_c)" % (x, x) for x in SIGNALS)))
    v.append("endmodule")
    wrapper = os.path.join(work, "chip_top_pads.v")
    open(wrapper, "w").write("\n".join(v) + "\n")
    for w in warn:
        info("WARNING: " + w)
    done(s, "; ".join("%s %s" % (k, pads[k][0]) for k in SIGNALS) + " (from " + ("LVS source netlist" if "LVS" in src else "pad frame list") + ")")

    # ---------------- 4. compile ----------------
    s = 3
    for k, p in pkg.items():
        shutil.copy2(p, work)
    cmds = [(["vlib", "cells"], 1), (["vlib", "pads"], 1), (["vlib", "work_chip"], 1),
            (["vlog", "-work", "cells", "-timescale", "1ns/1ps", cell_v], 60),
            (["vlog", "-work", "pads", "-timescale", "1ns/1ps", padlib], 20),
            (["vlog", "-work", "work_chip", "-timescale", "1ns/1ps", "+define+WITH_PADS", plain] + macro_files + [wrapper, "tb_mnist.v"], 120)]
    tot = sum(e for _, e in cmds); acc = 0
    for n, (cmd, est) in enumerate(cmds):
        log = os.path.join(work, "compile_%d.log" % n)
        rc = run_quiet(cmd, work, env, log, s, est, acc / tot, (acc + est) / tot)
        acc += est
        errs = [l for l in open(log, errors="replace") if "** Error" in l]
        if rc != 0 or errs:
            die("compile failed (%s):\n%s full log: %s" % (" ".join(cmd[:3]), "".join(errs[:5]), log))
    done(s, "cells, pads, netlist, macro models, wrapper, testbench")

    # ---------------- 5. gate sim ----------------
    s = 4
    dut = "/tb_mnist/U_CHIP/u_core"
    if a.mode != "power":
        open(os.path.join(work, "gate.do"), "w").write("""onerror {puts "DOERR ModelSim script error"; quit -f}
onbreak {resume}
run -all
quit -f
""")
    else:
      open(os.path.join(work, "gate.do"), "w").write("""onerror {puts "DOERR ModelSim script error"; quit -f}
onbreak {resume}
proc now_ns {} {
  if {[catch {set t [uplevel #0 {set now}]}]} { set t [uplevel #0 {set Now}] }
  set t [string map {, ""} [string trim $t]]
  set v [lindex $t 0]
  set u [expr {[llength $t] > 1 ? [lindex $t 1] : "ps"}]
  array set k {fs 1e-6 ps 1e-3 ns 1.0 us 1e3 ms 1e6 sec 1e9 s 1e9}
  if {![info exists k($u)]} {set u ps}
  return [expr {double($v) * $k($u)}]
}
set added 0
foreach cmd {
  {power add -r -in -out -inout -internal %(dut)s/*}
  {power add -in -out -inout -internal -r %(dut)s/*}
  {power add -r %(dut)s/*}
} {
  if {!$added && ![catch {eval $cmd} err]} { set added 1; puts "PWRADD $cmd" }
}
if {!$added} { puts "PWRADD_FAIL" }
set last -1
set n 0
while {1} {
  run -all
  set m [string trim [examine -radix decimal /tb_mnist/mark_id]]
  regexp {(-?[0-9]+)} $m -> m
  incr n
  if {$m == $last || $n > 20} { puts "MARKLOOP_STOP $m"; break }
  set last $m
  power report -all -bsaif cum_$m.saif
  puts "SAIFMARK $m [now_ns]"
  if {$m >= 98} { break }
}
quit -f
""" % {"dut": dut})
    st = {"loads": 0, "nl": 398, "marks": {}, "tb": [], "err": []}
    t_sim = time.time()
    cmd = ["vsim", "-c", "-t", "1ps", "-onfinish", "stop", "-voptargs=+acc", "-sdftyp", "%s=%s" % (dut, sdf),
           "-sdfnoerror", "-sdfnowarn", "+notimingchecks", "-L", "cells", "-L", "pads", "-lib", "work_chip", "tb_mnist",
           "+NJOBS=%d" % njobs, "+HALF_NS=%g" % (TB_CLK_NS / 2), "-do", "gate.do"]
    if a.mode == "power":
        cmd.insert(-2, "+SAIFMARKS")
    if a.mode == "tamper":
        cmd[-2:-2] = ["+TAMPER_LOAD=%d" % a.tamper_load, "+TAMPER_BIT=%d" % a.tamper_bit]
    with open(os.path.join(work, "gate_vsim.log"), "w") as lf:
        p = subprocess.Popen(cmd, cwd=work, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                             stderr=subprocess.STDOUT, universal_newlines=True, bufsize=1)
        for line in p.stdout:
            lf.write(line)
            ln = re.sub(r"^#\s?", "", line.rstrip("\n"))
            m = re.match(r"PROGRESS (\d+) (\d+)", ln)
            if m:
                st["loads"], st["nl"] = int(m.group(1)), int(m.group(2))
                f = st["loads"] / max(st["nl"], 1)
                el = time.time() - t_sim
                bar(s, f, "load %d/%d, step ETA %s" % (st["loads"], st["nl"], fmt(el / f - el) if f > 0.02 else "--:--"))
                continue
            m = re.match(r"SAIFMARK (\d+) (" + NUM + ")", ln)
            if m:
                st["marks"][int(m.group(1))] = float(m.group(2)); continue
            m = re.match(r"MARK (\d+) cycle (\d+)", ln)
            if m:
                st.setdefault("cyc", {})[int(m.group(1))] = int(m.group(2)); continue
            if ln.startswith(("DOERR", "MARKLOOP_STOP", "PWRADD_FAIL")):
                st["err"].append(ln)
            if ln.startswith(("** Error", "** Fatal")):
                st["err"].append(ln)
            if ln.startswith("FAIL t=") and not st.get("killed"):
                st["tb"].append(ln.strip()); st["killed"] = True
                p.kill()
                hint = (" A failure this early (load %d) is often the pad delays against the serial timing: run again "
                        "with --tb-mhz 50." % st["loads"]) if st["loads"] < 2 and a.tb_mhz > 50 else ""
                die("the gate-level testbench reported a failure: " + ln.strip()[:150] + "." + hint +
                    " Log: %s/gate_vsim.log" % work)
            if re.match(r"(MNIST run|CLOCK|BOOT|CYCLES|frames|PASS|FAIL|  load |TAMPER)", ln):
                st["tb"].append(ln.strip())
        p.wait()
    tbtxt = "\n".join(st["tb"])
    if a.mode != "power":
        if a.mode == "tamper":
            ok = re.search(r"TAMPER PASS", tbtxt)
            msg = "tampered load refused, untouched load right after reset"
        else:
            ok = re.search(r"PASS: (\d+) loads, (\d+) jobs, (\d+) output bytes", tbtxt)
            msg = ("PASS %s loads, %s jobs, %s output bytes" % ok.groups()) if ok else ""
        if not ok:
            die("the gate-level run did not PASS:\n  " + "\n  ".join((st["tb"] + st["err"])[-12:]) + "\nlog: %s/gate_vsim.log" % work)
        done(s, "%s; sim %s" % (msg, fmt(time.time() - t_sim)))
        done(5, "not in %s mode" % a.mode)
        s = 6
        out = ["MNIST on the chip (I/O pads + post-APR core), mode %s, run %s" % (a.mode, stamp),
               "netlist %s | SDF %s" % (netlist, sdf),
               "pads: " + ", ".join("%s %s" % (k, pads[k][0]) for k in SIGNALS) + "; models " + padlib, "",
               "Gate-level run (post-APR netlist with TT SDF, pads with their library models, macros = behavioural models)"]
        out += ["  " + l for l in st["tb"]]
        if a.mode == "check":
            nimg = 2 * njobs; right = 0; rows = []
            for ln in open(os.path.join(work, "mnist_expect.txt")):
                if not ln.startswith("#") and ln.strip():
                    im, lab, pr = map(int, ln.split())
                    if im < nimg:
                        right += (lab == pr); rows.append((im, lab, pr))
            out += ["", "Every output byte matched the bit-exact model, so the chip's classes are the model's classes:",
                    "  %d of %d test images classified right" % (right, nimg),
                    "  wrong: " + (", ".join("image %d (label %d, chip %d)" % r for r in rows if r[1] != r[2]) or "none")]
            out += ["  image %d: label %d, chip %d" % r for r in rows]
        txt = "\n".join(out) + "\n"
        open(os.path.join(work, "summary.txt"), "w").write(txt)
        os.makedirs(keep, exist_ok=True)
        for f in ("summary.txt", "chip_top_pads.v", "gate.do"):
            if os.path.isfile(os.path.join(work, f)):
                shutil.copy2(os.path.join(work, f), keep)
        tgz = "/tmp/%s/mnist_chip_%s.tgz" % (user, stamp)
        with tarfile.open(tgz, "w:gz") as tf:
            tf.add(keep, arcname="mnist_chip_%s" % stamp)
        done(s, "summary written")
        print("")
        print(txt)
        print("Results: %s (and %s)" % (keep, tgz))
        print("Total time " + fmt(time.time() - T0))
        return
    ok = re.search(r"PASS: (\d+) loads, (\d+) jobs, (\d+) output bytes", tbtxt)
    if not ok:
        die("the gate-level run did not PASS:\n  " + "\n  ".join((st["tb"] + st["err"])[-12:]) + "\nlog: %s/gate_vsim.log" % work)
    need = [k for k, _ in MARKS]
    if [k for k in need if k not in st["marks"] or not os.path.isfile(os.path.join(work, "cum_%d.saif" % k))]:
        die("SAIF files missing (got marks %s); see %s/gate_vsim.log" % (sorted(st["marks"]), work))
    done(s, "PASS %s loads, %s jobs, %s output bytes; sim %s" % (ok.group(1), ok.group(2), ok.group(3), fmt(time.time() - t_sim)))

    # ---------------- 6. power ----------------
    s = 5
    lines = ["set_app_var search_path [list . %s]" % LIB_DIR, "set_app_var link_path [list * tcbn65gplustc.db]",
             "set_app_var power_enable_analysis true", "set_app_var power_analysis_mode averaged",
             "read_verilog %s" % plain, "current_design %s" % design, "link_design"]
    if sdc:
        lines.append("if {[catch {source %s} e]} { echo \"SDC_WARN $e\" }" % sdc)
    lines.append("if {[catch {read_parasitics %s} e]} { echo \"SPEF_WARN $e\" }" % spef)
    for k in need:
        lines += ["catch {reset_switching_activity}",
                  "if {[catch {read_saif -strip_path tb_mnist/U_CHIP/u_core cum_%d.saif} e]} { echo \"SAIF_ERR $e\" }" % k,
                  "catch {report_switching_activity > m%d_annot.rpt}" % k, "catch {update_power}",
                  "if {[catch {report_power -nosplit > m%d_total.rpt}]} { catch {report_power > m%d_total.rpt} }" % (k, k),
                  "if {[catch {report_power -hierarchy -levels 1 -nosplit > m%d_hier.rpt}]} { catch {report_power -hierarchy -levels 1 > m%d_hier.rpt} }" % (k, k)]
    lines.append("exit")
    open(os.path.join(work, "pp.tcl"), "w").write("\n".join(lines) + "\n")
    run_quiet([pt, "-f", "pp.tcl"], work, env, os.path.join(work, "pp.log"), s, 420)
    res = {}
    for k in need:
        rd = lambda n: open(os.path.join(work, n), errors="replace").read() if os.path.isfile(os.path.join(work, n)) else ""
        tt = rd("m%d_total.rpt" % k)
        ptot, pl = total_power(tt), leak_power(tt)
        if not ptot:
            die("no total power in %s/m%d_total.rpt (see pp.log)" % (work, k))
        res[k] = {"p": ptot, "pl": pl or 0.0, "t": st["marks"][k] * 1e-9, "an": annot_pct(rd("m%d_annot.rpt" % k)),
                  "sh": hier_shares(rd("m%d_hier.rpt" % k), design) or {}}
    low = [k for k in need if res[k]["an"] is not None and res[k]["an"] < 50]
    if low:
        info("WARNING: few nets annotated from the SAIF at marks %s (see m*_annot.rpt)" % low)
    done(s, "nets annotated " + ", ".join("%d: %s" % (k, ("%.0f%%" % res[k]["an"]) if res[k]["an"] is not None else "?") for k in need))

    # ---------------- 7. report ----------------
    s = 6
    blks = [i for m, i in blocks if i not in ("u_ws", "u_dagm", "u_dm") and not re.match(r"^[A-Z0-9_]+$", m)]

    def cum(k):
        r = res[k]
        e = r["p"] * r["t"]; el = r["pl"] * r["t"]
        eb = {b: r["sh"].get(b, 0.0) / 100.0 * e for b in blks}
        return e, el, r["t"], eb

    cycm = st.get("cyc", {})

    def win(k0, k1):
        e1, l1, t1, b1 = cum(k1)
        c1 = cycm.get(k1, t1 / (TB_CLK_NS * 1e-9))
        if k0 is None:
            return e1, l1, t1, b1, c1
        e0, l0, t0, b0 = cum(k0)
        c0 = cycm.get(k0, t0 / (TB_CLK_NS * 1e-9))
        return e1 - e0, l1 - l0, t1 - t0, {b: b1[b] - b0[b] for b in blks}, c1 - c0

    def at200(w, planes):
        e, el, t, _, c = w
        t2 = c / F_PEAK                                  # same cycles at 200 MHz
        dig = (e - el) + el * t2 / t if t > 0 else 0.0
        return dig + planes * MACRO_PLANE_J + MACRO_LEAK_W * t2, t2

    W = {"boot": win(None, 1), "load0": win(1, 2), "jobs0": win(2, 3), "loadm": win(4, 5), "jobsm": win(5, 6),
         "mnist": win(1, 99)}
    nl = st["nl"]; nimg = 2 * njobs; jobs = nl * njobs
    cyc = lambda w: w[4]
    e_load = [at200(W["load0"], 0)[0], at200(W["loadm"], 0)[0]]
    e_load_avg = sum(e_load) / 2
    c_load = (cyc(W["load0"]) + cyc(W["loadm"])) / 2
    e_mn, t_mn = at200(W["mnist"], jobs * PLANES_PER_JOB)
    e_job = (e_mn - nl * e_load_avg) / jobs
    c_job = (cyc(W["mnist"]) - nl * c_load) / jobs
    per_img = {"run": (e_mn / nimg, t_mn / nimg),
               "reload": (nl * (e_load_avg + e_job), nl * (c_load + c_job) / F_PEAK),
               "batch": (nl / 2 * e_job, nl / 2 * c_job / F_PEAK)}
    out = []
    w = out.append
    w("MNIST on the chip (I/O pads + post-APR core)  run %s" % stamp)
    w("netlist %s | SDF %s | SPEF %s" % (netlist, sdf, spef))
    w("pads: " + ", ".join("%s %s" % (k, pads[k][0]) for k in SIGNALS) + " (cell types from the " +
      ("full-chip LVS source netlist" if "LVS" in src else "pad frame list") + "; models " + padlib + ")")
    w("network: MLP 784-32-10, U8 activations x S8 weights; %d weight loads (64 B, Ascon-AEAD128 + tag each), "
      "%d jobs per load (2 images per job), %d test images" % (nl, njobs, nimg))
    w("")
    w("Gate-level run (post-APR netlist with TT SDF, pads with their library models, macros = behavioural models)")
    for l in st["tb"]:
        w("  " + l)
    w("")
    w("Digital energy per part at the test clock (%.0f MHz), PrimePower TT 1.0 V 25 C with SPEF:" % a.tb_mhz)
    w("  %-34s %10s %10s %12s %10s" % ("part", "time (us)", "cycles", "energy (nJ)", "power (mW)"))
    for key, lab in (("boot", "boot + key"), ("load0", "weight load 0 (layer 1, chunk 0)"), ("jobs0", "jobs of load 0 (%d)" % njobs),
                     ("loadm", "weight load 199 (layer 1, chunk 24)"), ("jobsm", "jobs of load 199 (%d)" % njobs),
                     ("mnist", "all MNIST loads + jobs")):
        e, el, t, _, _ = W[key]
        w("  %-34s %10.2f %10.0f %12.2f %10.3f" % (lab, t * 1e6, cyc(W[key]), e * 1e9, e / t * 1e3 if t else 0))
    an = [res[k]["an"] for k in need if res[k]["an"] is not None]
    w("  nets annotated from the SAIF: %s" % (("%.1f-%.1f%%" % (min(an), max(an))) if an else "not read"))
    w("")
    w("Per image at 200 MHz TT (digital from the run above: dynamic energy per cycle kept, leakage x time at 200 MHz;")
    w("+ macros: %.3f pJ per bit-plane + %.1f uW leakage, Spectre ppa_v8 1208_104751; weight-SRAM write energy and pads not included)" % (MACRO_PLANE_J * 1e12, MACRO_LEAK_W * 1e6))
    w("  one weight load %.1f nJ, %.0f cycles; one job (64 planes) %.1f nJ, %.0f cycles" % (e_load_avg * 1e9, c_load, e_job * 1e9, c_job))
    for key, lab in (("run", "this run (%d images, weights loaded once for all of them)" % nimg),
                     ("reload", "weights reloaded for every image"), ("batch", "large batch (weight loads shared, 2 images per job)")):
        e, t = per_img[key]
        w("  %-58s %9.2f uJ %8.2f ms %8.1f images/s" % (lab, e * 1e6, t * 1e3, 1 / t if t else 0))
    w("  earlier estimate from RTL cycles x energy per cycle: reload %.2f, batch of 8 %.2f, large batch %.2f uJ" % (EST["reload"], EST["batch8"], EST["batch"]))
    w("")
    e, el, t, eb, _ = W["mnist"]
    w("Digital energy by block over the MNIST part (%.0f MHz test clock):" % a.tb_mhz)
    for b in sorted(blks, key=lambda b: -eb[b]):
        w("  %-8s %10.1f nJ  %5.1f%%" % (b, eb[b] * 1e9, 100 * eb[b] / e if e else 0))
    rest = e - sum(eb.values())
    w("  %-8s %10.1f nJ  %5.1f%%  (clock tree, synchronizers, buffers)" % ("top", rest * 1e9, 100 * rest / e if e else 0))
    w("")
    w("Test images (label, class from the chip outputs + host sums):")
    for ln in open(os.path.join(work, "mnist_expect.txt")):
        if not ln.startswith("#") and ln.strip():
            im, lab, pr = ln.split()
            if int(im) < nimg:
                w("  image %s: label %s, predicted %s" % (im, lab, pr))
    txt = "\n".join(out) + "\n"
    open(os.path.join(work, "summary.txt"), "w").write(txt)
    with open(os.path.join(work, "energy.csv"), "w") as f:
        f.write("part,time_us,cycles,energy_nJ_testclock\n")
        for key in W:
            f.write("%s,%.4f,%.0f,%.4f\n" % (key, W[key][2] * 1e6, cyc(W[key]), W[key][0] * 1e9))
        for key in per_img:
            f.write("per_image_200MHz_%s,%.4f,,%.4f\n" % (key, per_img[key][1] * 1e6, per_img[key][0] * 1e9))
    os.makedirs(keep, exist_ok=True)
    files = ["summary.txt", "energy.csv", "chip_top_pads.v", "gate.do", "pp.tcl"] + ["m%d_%s.rpt" % (k, x) for k in need for x in ("total", "hier", "annot")]
    for f in files:
        if os.path.isfile(os.path.join(work, f)):
            shutil.copy2(os.path.join(work, f), keep)
    tgz = "/tmp/%s/mnist_chip_%s.tgz" % (user, stamp)
    with tarfile.open(tgz, "w:gz") as tf:
        tf.add(keep, arcname="mnist_chip_%s" % stamp)
    done(s, "summary written")
    print("")
    print(txt)
    print("Results: %s (and %s)" % (keep, tgz))
    print("Total time " + fmt(time.time() - T0))


if __name__ == "__main__":
    main()
