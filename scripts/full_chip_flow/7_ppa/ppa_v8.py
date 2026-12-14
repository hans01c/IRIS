#!/usr/bin/env python3
"""ppa_v8.py -- PPA of the chip in one run: digital power with real activity, macro energy in Spectre, PPA table.

Steps (work files in /tmp/$USER/ppa_v8/<stamp>/, results in ~/ppa_v8_results/<stamp>/; design files are only read):
  1. Find files      : digital-top flow (setup.csh), APR v8 netlist and SPEF, testbench, LVS source netlist, Spectre
  2. Delays + SPEF   : Innovus restores the APR v8 signoff database and writes the TT SDF and the typical SPEF
                       (kept in /tmp/$USER/ppa_v8/timing and reused while the database is unchanged)
  3. RTL phases      : RTL run of the chip testbench; boot + key, weight load and compute marks; cycles per plane
  4. Compile gates   : APR v8 netlist (block hierarchy) + cell models + testbench (ModelSim)
  5. Gate sim        : the same test on the netlist; cumulative SAIF at each mark; the macro input pins of job 1
                       are written to a VCD
  6. Power           : PrimePower with the SPEF (TT 1.0 V 25 C)
  7. Macro netlists  : ws_macro, da_macro, dm_macro transistor netlists from the full-chip LVS source netlist
  8. Spectre macros  : each macro driven by its own pin activity from step 4 (PWL), supply energy over job 1
  9. PPA table       : area, frequency, power, energy per plane, GOPS, TOPS/W, TOPS/mm2, cost of security

Usage (ug145 terminal):  python3 ~/CRN65GP/ppa_v8.py
Options: --flow DIR --netlist FILE --spef FILE --sdf FILE --no-sdf --srcnet FILE --ade FILE --spectre PATH --freq MHz
         --no-macro --allow-fail (use the activity even if the gate-level testbench reports FAIL)
"""
import argparse
import datetime
import glob
import gzip
import hashlib
import os
import re
import shutil
import subprocess
import sys
import time

STEPS = [("Find files", 2), ("Delays + SPEF", 8), ("RTL phases", 7), ("Compile gates", 3), ("Gate sim", 36),
         ("Power", 9), ("Macro netlists", 2), ("Spectre macros", 28), ("PPA table", 5)]
TOTAL_W = sum(w for _, w in STEPS)
T0 = time.time()
DONE_W = 0.0
TTY = sys.stdout.isatty()
LIB_DIR = ("/CMC/kits/tsmc_65nm_libs/tcbn65gplus/TSMCHOME/digital/Front_End/"
           "timing_power_noise/NLDM/tcbn65gplus_140b")
CELL_V = "/CMC/kits/tsmc_65nm_libs/tcbn65gplus/TSMCHOME/digital/Front_End/verilog/tcbn65gplus_140b/tcbn65gplus.v"
KEY_INST = ("u_ccu", "u_sec", "u_dc", "u_ws", "u_dagm", "u_dm")
SKIP_DIRS = {"simulation", "CRN65GP", "DBS", "LOG", "work", "work_rtl", "work_apr", "node_modules",
             "Library", "cds_libs", "make", "FF", "SCRIPTS", "TEMPLATES", "EXAMPLES"}
# DAMEM + Group MUX energy from the 8T Group MUX Test B (tb_gm_byte_damem, TT 1.0 V, tskew 0):
# one 16-cell DAMEM row + its weight-line buffer + 8 mux bits use 119.6 fJ over 7 events (3 W edges, 4 S edges).
# Per accepted plane (16 rows): low = 16 rows x 0.5 W toggle x 119.6/7 fJ; high = 16 rows x 119.6 fJ.
DAGM_TESTB_FJ, DAGM_EVENTS, ROWS = 119.6, 7, 16
DAGM_LO_FJ = ROWS * 0.5 * DAGM_TESTB_FJ / DAGM_EVENTS
DAGM_HI_FJ = ROWS * DAGM_TESTB_FJ
MACS_PER_DOT, PLANES_PER_DOT = 16, 8


def fmt(sec):
    sec = int(max(0, sec))
    return f"{sec // 60:02d}:{sec % 60:02d}" if sec < 3600 else f"{sec // 3600}h{sec % 3600 // 60:02d}m"


def termw():
    return max(40, shutil.get_terminal_size((120, 20)).columns - 1)


def bar(step_i, frac, note=""):
    """One progress line: overall %, step name, elapsed, ETA."""
    overall = (DONE_W + STEPS[step_i][1] * min(max(frac, 0.0), 1.0)) / TOTAL_W
    n = int(overall * 30)
    el = time.time() - T0
    eta = el / overall - el if overall > 0.02 else 0
    line = (f"[{'#' * n}{'.' * (30 - n)}] {overall * 100:5.1f}%  step {step_i + 1}/{len(STEPS)} "
            f"{STEPS[step_i][0]:<16} elapsed {fmt(el)}  ETA {fmt(eta) if overall > 0.02 else '--:--'}  {note}")
    if TTY:
        sys.stdout.write("\r" + line[:termw()].ljust(termw()))
        sys.stdout.flush()
    return line


def clear():
    if TTY:
        sys.stdout.write("\r" + " " * termw() + "\r")


def step_done(step_i, msg):
    global DONE_W
    DONE_W += STEPS[step_i][1]
    clear()
    print(f"[done] step {step_i + 1}/{len(STEPS)} {STEPS[step_i][0]}: {msg}")


def info(msg):
    clear()
    print("       " + msg)


def die(msg):
    if TTY:
        sys.stdout.write("\n")
    print("[STOP] " + msg)
    sys.exit(1)


def load_env(flow):
    """Run setup.csh in tcsh and copy its environment (tools on PATH, DESIGN_ROOT, DESIGN_NAME)."""
    if not os.path.isfile(os.path.join(flow, "setup.csh")):
        die(f"no setup.csh in {flow} (use --flow to point to the digital-top flow folder)")
    cmd = f"cd '{flow}' && source setup.csh >& /dev/null && env -0"
    out = subprocess.run(["tcsh", "-c", cmd], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL).stdout
    env = {}
    for item in out.split(b"\0"):
        if b"=" in item:
            k, v = item.split(b"=", 1)
            env[k.decode(errors="replace")] = v.decode(errors="replace")
    if "DESIGN_NAME" not in env:
        die("setup.csh did not set DESIGN_NAME")
    return env


def expand(path, env):
    return re.sub(r"\$\{?(\w+)\}?", lambda m: env.get(m.group(1), m.group(0)), path.strip())


def read_flist(path, env, depth=0, cwd=None, own=False):
    """Entries of a ModelSim .f file. Relative paths: from the folder vlog runs in (the top .f file's folder, where its
    Makefile is) or, for -F files, from the file's own folder; the other folder is tried if the file is not there.
    Nested -f/-F files are read in; -v FILE gives FILE; -y DIR and +incdir+DIR keep their option with the full path."""
    here = os.path.dirname(os.path.abspath(path))
    cwd = cwd or here
    order = [here, cwd] if own else [cwd, here]

    def res(x):
        if os.path.isabs(x):
            return os.path.normpath(x)
        c = [os.path.normpath(os.path.join(b, x)) for b in order]
        return next((y for y in c if os.path.exists(y)), c[0])
    toks = []
    for line in open(path, errors="replace"):
        toks += line.split("//")[0].split()
    out, i = [], 0
    while i < len(toks):
        t = os.path.expanduser(expand(toks[i], env))
        nxt = os.path.expanduser(expand(toks[i + 1], env)) if i + 1 < len(toks) else ""
        if t in ("-f", "-F") and nxt and depth < 5:
            out += read_flist(res(nxt), env, depth + 1, cwd, t == "-F") if os.path.isfile(res(nxt)) else [res(nxt)]
            i += 2
        elif t == "-v" and nxt:
            out.append(res(nxt))
            i += 2
        elif t == "-y" and nxt:
            out.append("-y " + res(nxt))
            i += 2
        elif t.startswith("+incdir+"):
            out.append("+incdir+" + "+".join(res(d) for d in t[8:].split("+") if d))
            i += 1
        elif t.startswith(("-", "+")):
            out.append(t)
            i += 1
        else:
            out.append(res(t))
            i += 1
    return out


def run_stream(cmd, cwd, env, log, on_line, timeout):
    """Run a tool, write everything to log, pass each line to on_line (for progress)."""
    with open(log, "w") as lf:
        p = subprocess.Popen(cmd, cwd=cwd, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                             stderr=subprocess.STDOUT, universal_newlines=True, errors="replace", bufsize=1)
        start = time.time()
        for line in p.stdout:
            lf.write(line)
            on_line(line.rstrip("\n"))
            if time.time() - start > timeout:
                p.kill()
                return -9
        return p.wait()


def run_quiet(cmd, cwd, env, log, step_i, est_sec, timeout, f0=0.0, f1=0.95):
    """Run a tool with no progress output of its own; show elapsed-based progress between f0 and f1."""
    with open(log, "w") as lf:
        p = subprocess.Popen(cmd, cwd=cwd, env=env, stdin=subprocess.DEVNULL, stdout=lf, stderr=subprocess.STDOUT)
        start = time.time()
        while p.poll() is None:
            el = time.time() - start
            bar(step_i, f0 + (f1 - f0) * min(1.0, el / est_sec), f"(running {fmt(el)})")
            if el > timeout:
                p.kill()
                return -9
            time.sleep(1)
        return p.returncode


def find_inst(text, design):
    """Instance name of module `design` in text; handles '#( ... )' parameters with nested parentheses."""
    for m in re.finditer(r"(?<![\w$])" + re.escape(design) + r"(?![\w$])", text):
        i = m.end()
        while i < len(text) and text[i].isspace():
            i += 1
        if i < len(text) and text[i] == "#":
            i += 1
            while i < len(text) and text[i].isspace():
                i += 1
            if i >= len(text) or text[i] != "(":
                continue
            depth = 0
            while i < len(text):
                depth += text[i] == "("
                depth -= text[i] == ")"
                i += 1
                if depth == 0:
                    break
        mm = re.match(r"\s*([A-Za-z_]\w*)\s*\(", text[i:])
        if mm:
            return mm.group(1)
    return None


def strip_comments(t):
    return re.sub(r"//[^\n]*", "", re.sub(r"/\*.*?\*/", "", t, flags=re.S))


def top_body(text, design):
    m = re.search(r"^\s*module\s+" + re.escape(design) + r"\b(.*?)^\s*endmodule", text, re.S | re.M)
    return m.group(1) if m else ""


def walk_files(roots, pred, maxdepth):
    """Yield files under roots (depth-limited, big tool folders skipped) for which pred(dir, name) is true."""
    for root in roots:
        if not os.path.isdir(root):
            continue
        base = root.rstrip("/").count("/")
        for d, dirs, files in os.walk(root, followlinks=False):
            depth = d.count("/") - base
            dirs[:] = [x for x in dirs if depth < maxdepth and x not in SKIP_DIRS and not x.startswith(".")]
            for f in files:
                if pred(d, f):
                    yield os.path.join(d, f)


def score_netlist(path):
    try:
        t = open(path, errors="replace").read()
    except OSError:
        return 0, ""
    return sum(1 for k in KEY_INST if re.search(r"[\s\\]" + k + r"(\s*\(|/)", t)), t


def open_any(path):
    return gzip.open(path, "rt", errors="replace") if path.endswith(".gz") else open(path, errors="replace")


def spef_design(path):
    try:
        with open_any(path) as f:
            head = f.read(4000)
    except OSError:
        return None
    m = re.search(r'\*DESIGN\s+"?([\w$]+)"?', head)
    return m.group(1) if m else None


def md5(path):
    h = hashlib.md5()
    with open(path, "rb") as f:
        for blk in iter(lambda: f.read(1 << 20), b""):
            h.update(blk)
    return h.hexdigest()


# ------------------------------------------------------------------ VCD (phase marks)
def parse_vcd(path, clk_path, mf_path, kv_paths):
    """Stream the VCD. Returns clock period (ns), accepted-plane times (mac_fire = 1 at a clock rise, ns),
    key_valid rise / fall times (ns), end time (ns)."""
    ids, scope, ts_ps, header, tok = {}, [], 1.0, True, []
    want = {clk_path: "clk", mf_path: "mf"}
    want.update({k: "kv" for k in kv_paths})
    role, kvv = {}, {}
    val = {"clk": "x", "mf": "0", "kv": "0"}
    clk_rises, acc, kv_r, kv_f = [], [], [], []
    t, n_rise = 0, 0
    pending_rise, mf_before = False, "0"

    def close_block():
        nonlocal n_rise
        if pending_rise:
            n_rise += 1
            if len(clk_rises) < 64:
                clk_rises.append(t)
            if mf_before == "1":
                acc.append(t)

    with open(path, errors="replace") as f:
        for line in f:
            if header:
                tok += line.split()
                while "$end" in tok:
                    i = tok.index("$end")
                    cmd, tok = tok[:i], tok[i + 1:]
                    if not cmd:
                        continue
                    if cmd[0] == "$timescale":
                        m = re.match(r"(\d+)\s*(fs|ps|ns|us|ms|s)", "".join(cmd[1:]))
                        if m:
                            ts_ps = int(m.group(1)) * {"fs": 1e-3, "ps": 1, "ns": 1e3, "us": 1e6, "ms": 1e9, "s": 1e12}[m.group(2)]
                    elif cmd[0] == "$scope" and len(cmd) >= 3:
                        scope.append(cmd[2])
                    elif cmd[0] == "$upscope" and scope:
                        scope.pop()
                    elif cmd[0] == "$var" and len(cmd) >= 5:
                        full = "/" + "/".join(scope + [cmd[4]])
                        fl = full.lower()
                        for wpath, r in want.items():
                            if wpath and (fl == wpath.lower() or fl.split("/")[-2:] == wpath.lower().split("/")[-2:]):
                                role.setdefault(cmd[3], r)
                    elif cmd[0] == "$enddefinitions":
                        header = False
                continue
            c = line[:1]
            if c == "#":
                close_block()
                t = int(line[1:].strip() or 0)
                pending_rise, mf_before = False, val["mf"]
            elif c in "01xzXZ":
                vid = line[1:].strip()
                r = role.get(vid)
                if r:
                    v = c.lower()
                    if r == "clk" and val["clk"] == "0" and v == "1":
                        pending_rise = True
                    if r == "kv":                       # several key_valid copies (same net): use their OR
                        before = "1" if "1" in kvv.values() else "0"
                        kvv[vid] = v
                        v = "1" if "1" in kvv.values() else "0"
                        if before != "1" and v == "1":
                            kv_r.append(t)
                        if before == "1" and v != "1":
                            kv_f.append(t)
                    val[r] = v
            elif c in "bBrR":
                parts = line.split()
                if len(parts) == 2:
                    r = role.get(parts[1])
                    if r == "mf":
                        val[r] = "1" if "1" in parts[0][1:] else "0"
        close_block()
    k = ts_ps / 1000.0
    per = None
    if len(clk_rises) >= 3:
        d = sorted(clk_rises[i + 1] - clk_rises[i] for i in range(len(clk_rises) - 1))
        per = d[len(d) // 2] * k
    return per, [x * k for x in acc], [x * k for x in kv_r], [x * k for x in kv_f], t * k, n_rise, set(role.values())


# ------------------------------------------------------------------ report parsing
NUM = r"[-+]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?"
UNIT_W = {"W": 1.0, "mW": 1e-3, "uW": 1e-6, "nW": 1e-9, "pW": 1e-12, "fW": 1e-15}


def total_power(txt):
    """Total power in W from a PrimePower or DC report_power."""
    m = re.search(r"^\s*Total Power\s*=\s*(" + NUM + r")\s*(fW|pW|nW|uW|mW|W)?", txt, re.M)
    if m:
        return float(m.group(1)) * UNIT_W.get(m.group(2) or "W", 1.0)
    d = re.search(r"Total Dynamic Power\s*=\s*(" + NUM + r")\s*(fW|pW|nW|uW|mW|W)", txt)
    l = re.search(r"Cell Leakage Power\s*=\s*(" + NUM + r")\s*(fW|pW|nW|uW|mW|W)", txt)
    if d and l:
        return float(d.group(1)) * UNIT_W[d.group(2)] + float(l.group(1)) * UNIT_W[l.group(2)]
    return None


def hier_shares(txt, design):
    """{instance: percent} from a report_power -hierarchy (1 level). Uses the % column if there is one,
    otherwise the last power column divided by the top-level value (same column, same unit)."""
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


def blk_attr_shares(txt, ptot):
    rows = {}
    for m in re.finditer(r"^BLKPWR\s+(\S+)\s+(" + NUM + r")", txt, re.M):
        rows[m.group(1)] = float(m.group(2))
    s = sum(rows.values())
    if not rows or not ptot or s <= 0 or s > 1.01 * ptot:
        return None
    return {k: 100.0 * v / ptot for k, v in rows.items()}


TOP_LEVEL = "(top level: clock tree, syncs, buffers)"
TOP_INST = set()


def split_name(n):
    """Block and sub-block of a leaf cell from its name: 'u_sec/u_core_u_asc_reg_3' -> ('u_sec', 'u_core_u_asc')."""
    n = n.replace("\\/", "/").lstrip("\\").strip()
    if "/" not in n:
        return (n, "(whole instance)") if n in TOP_INST or n in KEY_INST else (None, None)
    blk, rest = n.split("/", 1)
    m = re.match(r"((?:u_[A-Za-z0-9]+_)+)", rest.split("/")[0] + "_")
    return blk, (m.group(1).rstrip("_") if m else "(other)")


def cell_powers_pt(txt):
    out = []
    for m in re.finditer(r"^CELLPWR\s+(\S+)\s+(\S+)", txt, re.M):
        v = m.group(2)
        out.append((m.group(1), float(v) if re.fullmatch(NUM, v) else 0.0))
    return out or None


def cell_powers_dc(txt):
    """Leaf-cell total power (W) from DC report_power -cell (dynamic + leakage, units from the header)."""
    du = re.search(r"Dynamic Power Units\s*=\s*([\d.]+)\s*(fW|pW|nW|uW|mW|W)\b", txt)
    lu = re.search(r"Leakage Power Units\s*=\s*([\d.]+)\s*(fW|pW|nW|uW|mW|W)\b", txt)
    if not du or not lu:
        return None
    du, lu = float(du.group(1)) * UNIT_W[du.group(2)], float(lu.group(1)) * UNIT_W[lu.group(2)]
    row = re.compile(r"^(\S+)\s+(" + NUM + r")\s+(" + NUM + r")\s+(" + NUM + r")\s+\(\s*(?:[\d.]+\s*%|N/A)\s*\)\s+(" + NUM + r")")
    out = []
    for line in txt.splitlines():
        m = row.match(line.strip())
        if m and not m.group(1).startswith("Total"):
            out.append((m.group(1), float(m.group(4)) * du + float(m.group(5)) * lu))
    return out or None


def group_cells(cells, ptot):
    """Block shares (% of the total) and sub-block shares from per-cell powers. None if the sum does not match."""
    tot = sum(v for _, v in cells)
    if tot <= 0 or not ptot:
        return None
    scale = next((10.0 ** k for k in (0, 3, -3, 6, -6, 9, -9, 12, -12) if abs(tot * 10.0 ** k / ptot - 1) < 0.05), None)
    if scale is None:
        return None
    sh, sub = {}, {}
    for n, v in cells:
        b, sb = split_name(n)
        if b is None:
            continue
        sh[b] = sh.get(b, 0.0) + 100 * v / tot
        sub.setdefault(b, {})[sb] = sub.get(b, {}).get(sb, 0.0) + 100 * v / tot
    return (sh, sub) if sh else None


def annot_pct(txt):
    """Best guess of the % of nets annotated from the SAIF (DC report_saif or PrimePower report_switching_activity)."""
    m = re.search(r"^\s*Nets\s+\d+\s*\(\s*(" + NUM + r")%\)", txt, re.M)
    if m:
        return float(m.group(1))
    for line in txt.splitlines():
        if re.search(r"\bnets?\b", line, re.I) and "%" in line:
            m = re.search(r"(" + NUM + r")\s*%", line)
            if m:
                return float(m.group(1))
    return None


TB_PASS = re.compile(r"\bPASS", re.I)
TB_FAIL = re.compile(r"\bFAIL(ED|URE|S)?\b")


def is_fail(line):
    return bool(TB_FAIL.search(line)) and not re.search(r"\b0\s*FAIL|FAIL\w*\s*[:=]?\s*0\b", line)



# ------------------------------------------------------------------ chip facts for the PPA table
# Layout and APR numbers that do not change with this run (chip_top 12/08, APR v8 run 3 12/07).
CHIP = {
    "die_um": (1327.8, 1118.8),           # chip_top with bond pads
    "ring_um": (986.0, 777.0),            # pad ring outer edge
    "core_um": (476.0, 316.6),            # cim_chip_core die
    "macro_um": {"ws_macro": (87.8, 123.0), "dm_macro": (117.4, 91.4), "da_macro": (119.8, 291.65)},
    "macro_bits": {"ws_macro": 32 * 16, "dm_macro": 16 * 16, "da_macro": 16 * 16},
    "ccu_um2": 3135.0, "stdcell_um2": 47834.0, "sec_um2": 20881.0,
    "fmax_mhz": {"SS": 203.0, "TT": 328.0, "FF": 471.0},
    "vectorless_mw": {"SS": 4.16, "TT": 5.01, "FF": 7.54},
}
MACRO_INST = {"u_ws": "ws_macro", "u_dagm": "da_macro", "u_dm": "dm_macro"}
MACRO_NAME = {"ws_macro": "Weight SRAM", "da_macro": "DAMEM + Group MUX", "dm_macro": "DOMEM"}
OPS_PER_PLANE = 2 * MACS_PER_DOT / PLANES_PER_DOT          # 16 MAC x 2 ops over 8 activation bit-planes = 4
VDD_V = 1.0
SETTLE_PS = 1000000.0                                      # inputs held at their first values for 1 us after the DC point
EDGE_PS = 50.0
SAN = str.maketrans({"<": "_", ">": "_", "[": "_", "]": "_", "!": "_g"})


def san(tok):
    return tok.translate(SAN)


def pkey(name):
    """Matching key for a pin or a bus bit: ws_wl<3>, ws_wl[3] and VCD bit 3 of ws_wl all give 'ws_wl_3'."""
    return re.sub(r"_+$", "", san(name.strip()).lower())


def parse_srcnet(path):
    """Subcircuits of a CDL/SPICE netlist: {name: {'pins': [...], 'body': [...]}}, global net names."""
    lines = []
    with open(path, errors="replace") as f:
        for raw in f:
            s = raw.rstrip("\n")
            if s.startswith("+") and lines:
                lines[-1] += " " + s[1:]
            else:
                lines.append(s)
    subs, glob_nets, cur = {}, set(), None
    for s in lines:
        t = s.strip()
        if not t or t.startswith("*"):
            continue
        t = re.sub(r"\s\$.*$", "", t)
        low = t.lower()
        if low.startswith(".subckt"):
            p = t.split()
            cur = p[1]
            subs[cur] = {"pins": [x for x in p[2:] if "=" not in x], "body": []}
        elif low.startswith(".ends"):
            cur = None
        elif low.startswith(".global"):
            glob_nets.update(t.split()[1:])
        elif cur:
            subs[cur]["body"].append(t)
    return subs, glob_nets


def xparts(t):
    """Instance line X... -> (name, nets, cell, params); handles the CDL '/' before the cell name."""
    toks = t.split()
    prm = [x for x in toks if "=" in x]
    p = [x for x in toks if "=" not in x]
    if "/" in p:
        i = p.index("/")
        return p[0], p[1:i], (p[i + 1] if i + 1 < len(p) else ""), prm
    for i, x in enumerate(p):
        if i > 0 and x.startswith("/") and len(x) > 1:
            return p[0], p[1:i], x[1:], prm
    return p[0], p[1:-1], p[-1], prm


def find_subckt(subs, name):
    for k in subs:
        if k.lower() == name.lower():
            return k
    return None


def extract_subckts(subs, top):
    """The subcircuit `top` and everything it instantiates, children first; missing cell names."""
    order, seen, missing = [], set(), set()

    def visit(n):
        if n in seen:
            return
        seen.add(n)
        for t in subs[n]["body"]:
            if t[:1] in "xX":
                c = find_subckt(subs, xparts(t)[2])
                if c:
                    visit(c)
                else:
                    missing.add(xparts(t)[2])
        order.append(n)
    visit(top)
    return order, missing


def write_spice(subs, order, path):
    """Plain SPICE for Spectre (lang=spice): '/' removed from instance lines, bus characters in names replaced."""
    out, used = [], set()
    lo = lambda x: san(x).lower()                     # node and instance names in lower case on both sides
    for n in order:
        out.append(".SUBCKT " + n + " " + " ".join(lo(x) for x in subs[n]["pins"]))
        for t in subs[n]["body"]:
            if t[:1] in "xX":
                nm, nets, cell, prm = xparts(t)
                c = find_subckt(subs, cell) or cell
                out.append(" ".join([lo(nm)] + [lo(x) for x in nets] + [c] + prm))
                used.update(lo(x) for x in nets)
            elif t.startswith("."):
                out.append(t)
            else:
                toks = t.split()
                k = {"m": 5, "q": 4}.get(t[:1].lower(), 3)
                out.append(" ".join([lo(x) if i < k and "=" not in x else x for i, x in enumerate(toks)]))
                used.update(lo(x) for x in toks[1:k] if "=" not in x)
        out.append(".ENDS " + n)
        out.append("")
    open(path, "w").write("\n".join(out) + "\n")
    return used


def model_inputs(text, module):
    """Lower-case input port names of a Verilog module (ANSI or not); empty set if the module is not there."""
    m = re.search(r"^\s*module\s+" + re.escape(module) + r"\b.*?^\s*endmodule\b", strip_comments(text), re.S | re.M)
    if not m:
        return set()
    dirn, ins = None, set()
    for t in re.findall(r"[A-Za-z_]\w*|\[[^\]]*\]|[;,()]", m.group(0)):
        if t in ("input", "output", "inout"):
            dirn = t
        elif t in (";", ")"):
            dirn = None
        elif t in ("wire", "reg", "logic", "signed", "integer", ",", "(") or t.startswith("["):
            continue
        elif dirn == "input":
            ins.add(t.lower())
    return ins


def parse_macro_vcd(path, insts, allow=None):
    """Input-port activity of the macro instances: {inst: {bitkey: {t_ps: '0'/'1'}}}, first and last time (ps).
    allow: {inst: set of input port names}; other variables of that scope are ignored."""
    ids, scope, header, tok, ts = {}, [], True, [], 1.0
    ev = {i: {} for i in insts}
    t, t_first, t_last = 0, None, 0
    with open(path, errors="replace") as f:
        for line in f:
            if header:
                tok += line.split()
                while "$end" in tok:
                    i = tok.index("$end")
                    cmd, tok = tok[:i], tok[i + 1:]
                    if not cmd:
                        continue
                    if cmd[0] == "$timescale":
                        m = re.match(r"(\d+)\s*(fs|ps|ns|us|ms|s)", "".join(cmd[1:]))
                        if m:
                            ts = int(m.group(1)) * {"fs": 1e-3, "ps": 1, "ns": 1e3, "us": 1e6, "ms": 1e9, "s": 1e12}[m.group(2)]
                    elif cmd[0] == "$scope" and len(cmd) >= 3:
                        scope.append(cmd[2])
                    elif cmd[0] == "$upscope" and scope:
                        scope.pop()
                    elif cmd[0] == "$var" and len(cmd) >= 5 and scope and scope[-1] in insts:
                        width, vid, ref = int(cmd[2]), cmd[3], cmd[4]
                        rng = "".join(cmd[5:])
                        m = re.match(r"\[(\d+)(?::(\d+))?\]", rng) or re.search(r"\[(\d+)(?::(\d+))?\]$", ref)
                        ref = re.sub(r"\[.*$", "", ref)
                        if allow and allow.get(scope[-1]) and ref.lower() not in allow[scope[-1]]:
                            continue
                        if width == 1 and not m:
                            bits = [pkey(ref)]
                        else:
                            msb = int(m.group(1)) if m else width - 1
                            lsb = int(m.group(2)) if m and m.group(2) is not None else (msb if m else 0)
                            step = -1 if msb >= lsb else 1
                            bits = [pkey(f"{ref}<{b}>") for b in range(msb, lsb + step, step)]
                        ids.setdefault(vid, []).append((scope[-1], bits))
                    elif cmd[0] == "$enddefinitions":
                        header = False
                continue
            c = line[:1]
            if c == "#":
                t = int(float(line[1:].strip() or 0) * ts)
                if t_first is None:
                    t_first = t
                t_last = t
            elif c in "01xzXZ" and len(line) > 1:
                for inst, bits in ids.get(line[1:].strip(), []):
                    ev[inst].setdefault(bits[0], {})[t] = "1" if c == "1" else "0"
                if t_first is None:
                    t_first = t
            elif c in "bB":
                parts = line.split()
                if len(parts) == 2:
                    for inst, bits in ids.get(parts[1], []):
                        v = parts[0][1:].lower()
                        v = v.rjust(len(bits), "0" if v[:1] in "01" else v[:1])[-len(bits):]
                        for b, ch in zip(bits, v):
                            ev[inst].setdefault(b, {})[t] = "1" if ch == "1" else "0"
                if t_first is None:
                    t_first = t
    return ev, (t_first or 0), t_last


def write_pwl(path, changes, t0):
    """Two-column PWL file (s, V) of one input bit; first value held for SETTLE_PS, 50 ps edges."""
    pts = sorted(changes.items())
    v0 = pts[0][1] if pts and pts[0][0] <= t0 else "0"
    lines = [f"0 {VDD_V if v0 == '1' else 0.0:g}"]
    prev_v, prev_t = v0, 0.0
    toggles = 0
    for i, (t, v) in enumerate(pts):
        if t <= t0 or v == prev_v:
            continue
        tt = SETTLE_PS + (t - t0)
        nxt = next((pts[j][0] for j in range(i + 1, len(pts)) if pts[j][0] > t), None)
        edge = EDGE_PS if nxt is None else min(EDGE_PS, max(1.0, (nxt - t) / 2.0))
        if tt <= prev_t:
            tt = prev_t + 1.0
        lines.append(f"{tt * 1e-12:.12e} {VDD_V if prev_v == '1' else 0.0:g}")      # 13 digits: 1 ps steps stay distinct past 100 us
        lines.append(f"{(tt + edge) * 1e-12:.12e} {VDD_V if v == '1' else 0.0:g}")
        prev_v, prev_t = v, tt + edge
        toggles += 1
    ts = [float(l.split()[0]) for l in lines]
    bad = next((k for k in range(1, len(ts)) if ts[k] <= ts[k - 1]), None)
    if bad is not None:
        raise RuntimeError(f"PWL times not increasing in {path} at line {bad + 1}: {lines[bad - 1]} / {lines[bad]}")
    open(path, "w").write("\n".join(lines) + "\n")
    return toggles


def parse_psf_tran(path, names):
    """{name: [(t, value), ...]} from a psfascii transient file."""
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


def energy_of(trace, t_a, t_b):
    """Energy (J) delivered by a 1.0 V source between t_a and t_b; trace = [(t, I_p)], I_p < 0 when sourcing."""
    e = 0.0
    for (t1, i1), (t2, i2) in zip(trace, trace[1:]):
        lo, hi = max(t1, t_a), min(t2, t_b)
        if hi > lo:
            e += -VDD_V * 0.5 * (i1 + i2) * (hi - lo)
    return e


def model_includes(ade):
    txt = open(ade, errors="replace").read()
    incl = [l.strip() for l in txt.splitlines() if re.match(r'\s*include\s+"', l)]
    use = [l for l in incl if "section" in l] or incl
    return list(dict.fromkeys(re.sub(r"section\s*=\s*(ff|ss|fs|sf)\b(?![_\w])", "section=tt", l) for l in use))


def find_spectre():
    def rank(p):
        mm = re.search(r"/(SPECTRE|MMSIM)[._-]?(\d+)[._]?(\d*)", p, re.I)
        if not mm:
            return (0, 0, 0)
        v = int(mm.group(2))
        v = v / 10 if v > 30 else v
        return (2 if mm.group(1).upper() == "SPECTRE" else 1, v, int(mm.group(3) or 0))
    c = sorted(set(glob.glob("/CMC/tools/cadence/*/tools*/bin/spectre") + glob.glob("/CMC/tools/cadence/*/bin/spectre")
                   + glob.glob("/CMC/tools/cadence/*/*/tools*/bin/spectre")), key=rank)
    on_path = shutil.which("spectre")
    return c[-1] if c and (not on_path or rank(c[-1]) > rank(on_path)) else on_path


def find_ade(user, home):
    pats = [f"/tmp/{user}/simulation/*/spectre/schematic/netlist/input.scs",
            os.path.join(home, "simulation", "*", "spectre", "schematic", "netlist", "input.scs"),
            os.path.join(home, "simulation", "*", "*", "spectre", "schematic", "netlist", "input.scs")]
    cands = []
    for p in pats:
        cands += glob.glob(p)
    for c in sorted(set(cands), key=os.path.getmtime, reverse=True):
        try:
            if model_includes(c):
                return c
        except OSError:
            pass
    return None


def run_spectre(sp, deck, raw, log, cwd, step_i, f0, f1, t_stop_s, timeout, note):
    """Spectre with APS (plain Spectre if APS is refused); progress from the 'time =' lines in its log."""
    tried = []
    for extra in (["+aps"], []):
        cmd = [sp, deck] + extra + ["-format", "psfascii", "-raw", raw, "+log", log]
        tried.append(" ".join(extra) or "plain")
        p = subprocess.Popen(cmd, cwd=cwd, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        start = time.time()
        frac = 0.0
        while p.poll() is None:
            el = time.time() - start
            try:
                with open(log, errors="replace") as lf:
                    lf.seek(max(0, os.path.getsize(log) - 4000))
                    tail = lf.read()
                m = re.findall(r"time\s*=\s*(" + NUM + r")\s*([fpnum]?s)\b", tail)
                if m:
                    v, u = m[-1]
                    tsim = float(v) * {"fs": 1e-15, "ps": 1e-12, "ns": 1e-9, "us": 1e-6, "ms": 1e-3, "s": 1.0}[u]
                    frac = min(0.99, tsim / t_stop_s)
            except (OSError, ValueError):
                pass
            bar(step_i, f0 + (f1 - f0) * frac, f"{note} spectre {' '.join(extra) or 'plain'} {frac * 100:.0f}% of the window, {fmt(el)}")
            if el > timeout:
                p.kill()
                return -9, tried
            time.sleep(2)
        if p.returncode == 0:
            return 0, tried
        txt = open(log, errors="replace").read() if os.path.isfile(log) else ""
        if extra and re.search(r"licen|aps", txt, re.I) and not re.search(r"ERROR \(SFE", txt):
            continue
        return p.returncode, tried
    return 1, tried


def module_text(text, module):
    m = re.search(r"^\s*module\s+" + re.escape(module) + r"\b.*?^\s*endmodule\b", text, re.S | re.M)
    return m.group(0) if m else ""


def net_pins(mtext, net):
    """[(cell, instance, pin)] of every cell pin on `net` inside one module of a gate netlist."""
    out = []
    for m in re.finditer(r"^\s*([A-Za-z_]\w*)\s+(\\\S+|[A-Za-z_][\w$]*)\s*\((.*?)\)\s*;", mtext, re.S | re.M):
        cell, inst, body = m.group(1), m.group(2), m.group(3)
        if cell in ("module", "input", "output", "inout", "wire", "assign"):
            continue
        for pm in re.finditer(r"\.(\w+)\s*\(\s*([^()]*?)\s*\)", body):
            if pm.group(2) == net:
                out.append((cell, inst, pm.group(1)))
    return out


def inst_pins(mtext, inst):
    """{pin: net} of one instance in a module of a gate netlist."""
    m = re.search(r"^\s*[A-Za-z_]\w*\s+" + re.escape(inst) + r"\s*\((.*?)\)\s*;", mtext, re.S | re.M)
    return {pm.group(1): pm.group(2) for pm in re.finditer(r"\.(\w+)\s*\(\s*([^()]*?)\s*\)", m.group(1))} if m else {}


INV_CELL = re.compile(r"^(INV|CKN)\w*$")
OUT_PINS = ("Z", "ZN", "Q", "QN", "CO", "S", "CON")


def leak_power(txt):
    m = re.search(r"Cell Leakage Power\s*=\s*(" + NUM + r")\s*(fW|pW|nW|uW|mW|W)?", txt)
    return float(m.group(1)) * UNIT_W.get(m.group(2) or "W", 1.0) if m else None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--flow")
    ap.add_argument("--netlist")
    ap.add_argument("--spef")
    ap.add_argument("--tb")
    ap.add_argument("--inst")
    ap.add_argument("--define", action="append", default=[], help="extra +define+ for both simulations (e.g. GATE)")
    ap.add_argument("--dc", action="store_true", help="use Design Compiler only (no PrimePower)")
    ap.add_argument("--srcnet", help="full-chip LVS source netlist (default /tmp/$USER/calibre_chip_lvs/chip_top.src.net)")
    ap.add_argument("--ade", help="an ADE netlist (input.scs) with the model include lines")
    ap.add_argument("--spectre")
    ap.add_argument("--freq", type=float, default=200.0, help="clock for the peak numbers, MHz (default 200)")
    ap.add_argument("--no-macro", action="store_true", help="skip the Spectre part")
    ap.add_argument("--sdf", help="SDF for the gate sim (default: written by Innovus from DBS/signoff.enc.dat)")
    ap.add_argument("--no-sdf", action="store_true", help="zero-delay gate sim (no SDF)")
    ap.add_argument("--no-spef", action="store_true", help="no SPEF (e.g. a synthesis netlist): PrimePower without wire capacitance")
    ap.add_argument("--keep", help="folder for the result files (default ~/ppa_v8_results/<stamp>)")
    ap.add_argument("--allow-fail", action="store_true", help="use the activity even if the gate-level testbench reports FAIL")
    a = ap.parse_args()
    stamp = datetime.datetime.now().strftime("%m%d_%H%M%S")
    user = os.environ.get("USER", "user")
    home = os.path.expanduser("~")
    work = f"/tmp/{user}/ppa_v8/{stamp}"
    keep = os.path.abspath(os.path.expanduser(a.keep)) if a.keep else os.path.join(home, "ppa_v8_results", stamp)
    if not a.flow and not a.netlist and os.path.isfile(os.path.join(home, "ci_work", "dtop_flow", "setup.csh")):
        a.flow = os.path.join(home, "ci_work", "dtop_flow")
    os.makedirs(work, exist_ok=True)
    print(f"Chip PPA (APR v8 core in the pad frame)  |  work {work}")

    # ---------------- 1. find files ----------------
    s = 0
    bar(s, 0.05, "(looking for the post-APR netlist)")
    def flow_of(n):
        d = os.path.dirname(n)
        while d not in ("/", "") and not os.path.isfile(os.path.join(d, "setup.csh")):
            d = os.path.dirname(d)
        return d if os.path.isfile(os.path.join(d, "setup.csh")) else os.path.dirname(os.path.dirname(os.path.dirname(n)))

    if a.netlist:
        netlist = os.path.abspath(os.path.expanduser(a.netlist))
        flow = os.path.abspath(os.path.expanduser(a.flow)) if a.flow else flow_of(netlist)
    else:
        roots = [os.path.abspath(os.path.expanduser(a.flow))] if a.flow else [home, f"/tmp/{user}"]
        is_net = lambda d, f: (os.path.basename(d) == "outputs" and os.path.basename(os.path.dirname(d)) == "apr"
                               and f.endswith(".v") and "apr" in f and not re.search(r"virtuoso|lec|phys", f, re.I))
        cands, seen = [], set()
        for p in walk_files(roots, is_net, 7):
            if os.path.realpath(p) in seen:
                continue
            seen.add(os.path.realpath(p))
            sc, _ = score_netlist(p)
            cands.append((sc, os.path.getmtime(p), p))
            bar(s, 0.3, f"(found {len(cands)} netlist(s))")
        cands.sort(reverse=True)
        for sc, mt, p in cands[:6]:
            info(f"netlist candidate: {p}  ({datetime.datetime.fromtimestamp(mt):%m/%d %H:%M}, {sc} of {len(KEY_INST)} chip blocks)")
        if not cands or cands[0][0] < 3:
            die("no digital-top post-APR netlist found under ~ or /tmp/" + user + ". If the APR ran in /tmp on another "
                "machine (e.g. ug237), run this script there, or give --netlist <file> (and --flow <flow folder>).")
        netlist = cands[0][2]
        flow = os.path.abspath(os.path.expanduser(a.flow)) if a.flow else flow_of(netlist)
    env = load_env(flow)
    design = env["DESIGN_NAME"]
    for tool in ("vlog", "vsim"):
        if not shutil.which(tool, path=env.get("PATH", "")):
            die(f"'{tool}' not found after setup.csh")
    def load_netlist(n):
        with open_any(n) as fh:
            t = fh.read()
        if not re.search(r"^\s*module\s+" + re.escape(design) + r"\b", t, re.M):
            die(f"module {design} not found in {n}")
        body = top_body(t, design)
        blk = [(m.group(1), m.group(2)) for m in re.finditer(r"^\s*\\?([A-Za-z_][\w$]*)\s+(u_\w+)\s*\(", body, re.M)]
        fl = {}
        for b in re.findall(r"\\(u_[A-Za-z0-9_]+?)/", body):
            fl[b] = fl.get(b, 0) + 1
        info(f"design {design} | netlist {n} ({os.path.getsize(n) / 1e6:.1f} MB) | instances at top: "
             + ", ".join(f"{i} ({m})" for m, i in blk))
        if fl:
            info("flattened blocks (cell/net names with a block prefix): " + ", ".join(f"{k} ({v})" for k, v in sorted(fl.items(), key=lambda kv: -kv[1])))
        return t, blk, fl

    ntext, blocks, flat = load_netlist(netlist)
    sim = os.path.join(flow, "sim")
    gate_f = next((os.path.join(sim, x) for x in ("sim_post_apr.f", "sim_gate.f", "sim_post_synth.f") if os.path.isfile(os.path.join(sim, x))), None)
    rtl_f = os.path.join(sim, "sim_rtl.f")
    if not gate_f or not os.path.isfile(rtl_f):
        die(f"need sim/sim_rtl.f and sim/sim_post_apr.f (or sim_gate.f / sim_post_synth.f) in {flow}")
    flist = read_flist(gate_f, env)
    is_lib = lambda f: re.search(r"tcbn65gp\w*\.v$", os.path.basename(f)) is not None
    cell_lib = next((f for f in flist if is_lib(f)), CELL_V)
    tb_files = [f for f in flist if not is_lib(f) and not re.search(r"/(apr|synth|lec|LEC)/outputs/|_(apr|synth)\w*\.v(\.gz)?$", f)]
    for f in [x for x in tb_files if not x.startswith(("-", "+"))] + [cell_lib]:
        if not os.path.isfile(f):
            die(f"file in {os.path.basename(gate_f)} not found: {f}")
    tb_text_nc = strip_comments("\n".join(open(f, errors="replace").read() for f in tb_files if not f.startswith(("-", "+"))))
    modules = re.findall(r"^\s*module\s+(\w+)", tb_text_nc, re.M)
    tb = a.tb
    if not tb:
        mkf = os.path.join(sim, "Makefile")
        m = re.search(r"^TB_TOP\s*\??=\s*(\w+)", open(mkf).read(), re.M) if os.path.isfile(mkf) else None
        if m and m.group(1) in modules:
            tb = m.group(1)
        else:
            tops = [x for x in modules if not re.search(r"\b" + x + r"\b\s*(#\s*\(.*?\))?\s*\w+\s*\(",
                                                        tb_text_nc.replace("module " + x, ""), re.S)]
            tbs = [x for x in tops if x.lower().startswith("tb")] or tops
            if len(tbs) != 1:
                die(f"cannot tell the testbench top among {tops or modules} (use --tb)")
            tb = tbs[0]
    inst = a.inst or find_inst(top_body(tb_text_nc, tb), design)
    if not inst:
        die(f"no instance of {design} found in {tb} (use --inst)")
    # +define+ used by the Makefile for the gate sim (e.g. GATE); used for the RTL run too, so both runs do the same test steps
    defs = []
    mkf = os.path.join(sim, "Makefile")
    if os.path.isfile(mkf):
        for line in open(mkf, errors="replace"):
            if "vlog" in line and os.path.basename(gate_f) in line:
                defs += [d.strip("\"'") for d in re.findall(r"[\"']?\+define\+[^\s\"']+", line)]
    defs += ["+define+" + d if not d.startswith("+define+") else d for d in a.define]
    defs = list(dict.fromkeys(defs))
    if defs:
        info(f"defines {' '.join(defs)} (from {'sim/Makefile' if os.path.isfile(mkf) else '--define'}); used for the RTL run and the gate run")
    # the testbench reads signals inside blocks (U_DTOP.u_dc.x): a flat netlist has no such paths -> use the hierarchical
    # netlist of the same APR run (apr/DBS/LEC/*.v.gz, written for LEC)
    tb_g = "\n".join(l for l in tb_text_nc.splitlines())
    refs = sorted(set(re.findall(re.escape(inst) + r"\.(u_\w+)\.", tb_g)) - {i for _, i in blocks})
    if refs:
        apr_dir = os.path.dirname(os.path.dirname(netlist)) if os.path.basename(os.path.dirname(netlist)) == "outputs" else None
        lec = [os.path.join(apr_dir, "DBS", "LEC", x + ".v.gz") for x in ("signoff", "postroute")] if apr_dir else []
        lec = [x for x in lec if os.path.isfile(x)]
        if not lec:
            die(f"the testbench reads signals inside {', '.join(refs)} (e.g. {inst}.{refs[0]}.xxx), but {netlist} has no such "
                f"block (flat netlist). Give a post-APR netlist with the block hierarchy: --netlist <file>")
        info(f"the testbench reads signals inside {', '.join(refs)}, which the flat netlist does not have; "
             f"using the hierarchical netlist of the same APR run: {lec[0]} "
             f"({datetime.datetime.fromtimestamp(os.path.getmtime(lec[0])):%m/%d %H:%M}; flat one "
             f"{datetime.datetime.fromtimestamp(os.path.getmtime(netlist)):%m/%d %H:%M})")
        netlist = lec[0]
        ntext, blocks, flat = load_netlist(netlist)
        miss = sorted(set(refs) - {i for _, i in blocks})
        if miss:
            die(f"{netlist} has no instance {', '.join(miss)} either; give a netlist with the block hierarchy: --netlist <file>")
    # [v8] the APR netlist names the DAMEM macro da_macro (dagm_macro in synthesis); the testbench model is dagm_macro
    if not re.search(r"^\s*\\?da_macro\s+\\?u_dagm\b", ntext, re.M):
        info("WARNING: this netlist has no 'da_macro u_dagm' instance; it may not be the APR v8 netlist")
    tb_all = {f: open(f, errors="replace").read() for f in tb_files if not f.startswith(("-", "+")) and os.path.isfile(f)}
    has = lambda mod: any(re.search(r"^\s*module\s+" + mod + r"\b", strip_comments(t), re.M) for t in tb_all.values())
    if re.search(r"\bda_macro\b", ntext) and not has("da_macro"):
        src = next((f for f, t in tb_all.items() if re.search(r"^\s*module\s+dagm_macro\b", strip_comments(t), re.M)), None)
        if not src:
            die("the netlist uses da_macro, and no testbench file has a da_macro or dagm_macro model")
        body = re.search(r"^\s*module\s+dagm_macro\b.*?^\s*endmodule\b", strip_comments(tb_all[src]), re.S | re.M).group(0)
        mfile = os.path.join(work, "da_macro_model.v")
        open(mfile, "w").write("// dagm_macro model from " + src + ", renamed for the APR v8 netlist\n"
                               + re.sub(r"^(\s*module\s+)dagm_macro\b", r"\1da_macro", body, count=1, flags=re.M) + "\n")
        tb_files.append(mfile)
        info(f"da_macro model: copy of dagm_macro from {os.path.basename(src)} -> {mfile}")
    # [v8] the ASCON handshake monitors read u_dc's ports (asc_start, ...). In the APR v8 netlist an inverter that
    # Innovus inserted drives the asc_start port (the logic in u_sec takes the inverted signal), so the port carries
    # ~asc_start and the monitors (not the design) fail. If the netlist shows such an FE_ inverter, a testbench copy
    # reads the inverter's input net in the gate run (GATE defined); M1-M4 stay on.
    tb_swap = {}
    mon_note = None
    tbf = next((f for f, t in tb_all.items() if "a_start = U_DTOP.u_dc.asc_start" in t.replace("  ", " ").replace("  ", " ")
                or re.search(r"a_start\s*=\s*U_DTOP\.u_dc\.asc_start", t)), None)
    if tbf:
        bmod = dict((i, mm) for mm, i in blocks)
        drv = [x for x in net_pins(module_text(ntext, bmod.get("u_dc", "digital_ctrl")), "asc_start") if x[2] in OUT_PINS]
        sec_in = bmod.get("u_sec", "puf_ascon_top")
        sec_port = "asc_restart" if re.search(r"\.asc_restart\s*\(", top_body(ntext, design)) else "asc_start"
        rcv = net_pins(module_text(ntext, sec_in), sec_port)
        info("u_dc port asc_start driven by: " + (", ".join(f"{c} {i} .{p}" for c, i, p in drv) or "nothing found")
             + f" | u_sec port {sec_port} feeds: " + (", ".join(f"{c} .{p}" for c, i, p in rcv[:4]) or "nothing found"))
        # an inverter that APR put in front of the port (Innovus FE_ name): the monitor reads its input net instead,
        # which is the asc_start signal itself; M1-M4 stay on in the gate run
        inv_drv = [x for x in drv if INV_CELL.match(x[0]) and x[2] == "ZN" and x[1].lstrip("\\").startswith("FE_")]
        src_net = inst_pins(module_text(ntext, bmod.get("u_dc", "digital_ctrl")), inv_drv[0][1]).get("I") if inv_drv else None
        if inv_drv and src_net:
            src_tb = tb_all[tbf]
            ref = "U_DTOP.u_dc." + (src_net + " " if src_net.startswith("\\") else src_net)
            m_decl = re.search(r"a_start\s*=\s*U_DTOP\.u_dc\.asc_start", src_tb)
            i0 = src_tb.rfind("\n", 0, m_decl.start()) + 1
            patched = (src_tb[:i0] + "// [ppa_v8] APR put inverter " + inv_drv[0][0] + " " + inv_drv[0][1].lstrip("\\")
                       + " in front of u_dc's port asc_start; in the gate run the monitors read its input\n"
                       "`ifdef PPA_GATE_NETLIST\n`define PPA_A_START " + ref + "\n`else\n`define PPA_A_START U_DTOP.u_dc.asc_start\n"
                       "`endif\n" + src_tb[i0:m_decl.start()] + "a_start = `PPA_A_START" + src_tb[m_decl.end():])
            pf = os.path.join(work, os.path.basename(tbf))
            open(pf, "w").write(patched)
            tb_swap[tbf] = pf
            tb_files = ["+incdir+" + os.path.dirname(tbf)] + [tb_swap.get(f, f) for f in tb_files]
            mon_note = (f"the ASCON monitors read asc_start at the input of {inv_drv[0][0]} {inv_drv[0][1]}, the inverter APR put "
                        f"in front of u_dc's port (the port itself carries the inverted signal); M1-M4 stay on")
            info(mon_note + f" -> testbench copy {pf}")
        else:
            info("no APR inverter in front of u_dc's asc_start port; the testbench is used as it is")
    net_show = netlist
    if netlist.endswith(".gz"):                           # tools read a plain copy in the work folder
        plain = os.path.join(work, os.path.basename(netlist)[:-3])
        with gzip.open(netlist, "rb") as fi, open(plain, "wb") as fo:
            shutil.copyfileobj(fi, fo)
        netlist = plain
    global TOP_INST
    TOP_INST = {i for _, i in blocks}
    # clock port from the SDC, else CLK
    sdcs = sorted(glob.glob(os.path.join(flow, "synth", "sdc", "*.sdc"))) + sorted(glob.glob(os.path.join(flow, "constraints", "*.sdc")))
    sdc = next((x for x in sdcs if os.path.basename(x) == "constraints.sdc"), sdcs[0] if sdcs else None)
    clk = "CLK"
    if sdc:
        m = re.search(r"create_clock[^\n]*get_ports\s*\{?\s*(\w+)", open(sdc, errors="replace").read())
        clk = m.group(1) if m else clk
    # SPEF (typical corner preferred)
    spef = os.path.abspath(os.path.expanduser(a.spef)) if a.spef else None
    if not spef and not a.no_spef:
        is_spef = lambda d, f: re.search(r"\.spef(\.gz)?$", f, re.I) is not None
        sp = {os.path.realpath(p) for p in walk_files([flow, home, f"/tmp/{user}"], is_spef, 8) if spef_design(p) == design}
        sp = sorted(sp, key=lambda p: (bool(re.search(r"tt|typ|func_tt", os.path.basename(p), re.I)), os.path.getmtime(p)))
        for p in sp[-4:]:
            info(f"SPEF candidate: {p}")
        spef = sp[-1] if sp else None
    # testbench data files ($readmem) -> link into the work folder
    data = sorted(set(re.findall(r"\$readmem[hb]\s*\(\s*\"([^\"]+)\"", tb_text_nc)))
    tb_dirs = [sim] + [os.path.dirname(f) for f in tb_files if not f.startswith(("-", "+"))]

    def find_data(name):
        if os.path.isabs(name):
            return name if os.path.isfile(name) and os.path.getsize(name) > 0 else None
        for d in tb_dirs + [work]:
            c = os.path.join(d, name)
            if os.path.isfile(c) and os.path.getsize(c) > 0:
                return c
        return None

    missing = [n for n in data if not find_data(n)]
    if missing:
        golden = sorted(glob.glob(os.path.join(sim, "*golden*.py")) + glob.glob(os.path.join(sim, "*gen*.py")))
        if not golden:
            die(f"testbench data files not found: {missing}; make them first in {sim}, then rerun")
        info(f"data files {missing} not found; running {os.path.basename(golden[0])} in the work folder")
        rc = run_quiet([sys.executable, golden[0]], work, env, os.path.join(work, "golden.log"), s, 30, 1800)
        missing = [n for n in data if not find_data(n)]
        if rc != 0 or missing:
            die(f"could not make {missing}; see {work}/golden.log")
    for n in data:
        src = find_data(n)
        dst = os.path.join(work, os.path.basename(n)) if not os.path.isabs(n) else None
        if dst and os.path.abspath(src) != os.path.abspath(dst):
            if os.path.lexists(dst):
                os.remove(dst)
            os.symlink(src, dst)
    # md5 of every RTL file (to compare two versions of the same chip)
    rtl_files = [x for x in read_flist(rtl_f, env) if not x.startswith(("-", "+")) and os.path.isfile(x)]
    with open(os.path.join(work, "rtl_md5.txt"), "w") as f:
        for x in rtl_files:
            f.write(f"{md5(x)}  {x}\n")
    info(f"testbench {tb} | DUT /{tb}/{inst} | clock {clk} | SPEF {spef or 'none (no wire capacitance)'} | "
         f"{len(rtl_files)} RTL files listed in rtl_md5.txt")
    # macro part: LVS source netlist, Spectre, model includes
    mac = {"ok": not a.no_macro, "why": "--no-macro" if a.no_macro else ""}
    if mac["ok"]:
        srcnet = os.path.abspath(os.path.expanduser(a.srcnet)) if a.srcnet else f"/tmp/{user}/calibre_chip_lvs/chip_top.src.net"
        if not os.path.isfile(srcnet):
            c = sorted(glob.glob(f"/tmp/{user}/*/*.src.net") + glob.glob(os.path.join(home, "*", "*.src.net")), key=os.path.getmtime)
            c = [x for x in c if os.path.getsize(x) > 1e6]
            srcnet = c[-1] if c else None
        sp = a.spectre or find_spectre()
        ade = os.path.abspath(os.path.expanduser(a.ade)) if a.ade else find_ade(user, home)
        if not srcnet:
            mac.update(ok=False, why="no full-chip LVS source netlist (run the chip LVS again, or give --srcnet)")
        elif not sp:
            mac.update(ok=False, why="spectre not found (run in a terminal where 'which spectre' works, or give --spectre)")
        elif not ade or not model_includes(ade):
            mac.update(ok=False, why="no ADE netlist with model includes (create one netlist in ADE, or give --ade)")
        else:
            mac.update(srcnet=srcnet, sp=sp, incl=model_includes(ade))
            info(f"macros: source netlist {srcnet} ({os.path.getsize(srcnet) / 1e6:.1f} MB) | spectre {sp} | models from {ade}")
    if not mac["ok"]:
        info(f"macro energy part skipped: {mac['why']}")
    step_done(s, "files found")

    # ---------------- 2. delays + SPEF from the APR database ----------------
    # Zero-delay gate sims after CTS can race (clock buffers are only delta cycles), so the gate sim uses the TT SDF.
    s = 1
    sdf = os.path.abspath(os.path.expanduser(a.sdf)) if a.sdf else None
    apr_d = os.path.join(flow, "apr")
    db = os.path.join(apr_d, "DBS", "signoff.enc.dat")
    tdir = f"/tmp/{user}/ppa_v8/timing"
    if a.no_sdf:
        step_done(s, "skipped (--no-sdf): zero-delay gate sim")
    elif sdf:
        step_done(s, f"SDF given: {sdf}")
    else:
        os.makedirs(tdir, exist_ok=True)
        c_sdf, c_spef = os.path.join(tdir, design + "_tt.sdf"), os.path.join(tdir, "rc_typical.spef.gz")
        fresh = lambda f: (os.path.isfile(f) and os.path.getsize(f) > 20 and os.path.isdir(db)
                           and os.path.getmtime(f) > os.path.getmtime(db))
        inv = shutil.which("innovus", path=env.get("PATH", ""))
        if fresh(c_sdf) and fresh(c_spef):
            info(f"reusing {c_sdf} and {c_spef} (newer than {db})")
        elif not os.path.isdir(db):
            info(f"WARNING: no APR database {db}; gate sim stays zero-delay")
        elif not inv:
            info("WARNING: innovus not on PATH after setup.csh; gate sim stays zero-delay")
        else:
            tcl = os.path.join(work, "write_sdf_spef.tcl")
            open(tcl, "w").write(f"""restoreDesign {db} {design}
setExtractRCMode -engine postRoute -effortLevel medium
extractRC
rcOut -rc_corner rc_typical -spef {c_spef}
write_sdf -view func_tt {c_sdf}
puts "PPA_SDF_DONE"
exit
""")
            info(f"Innovus: restore {db}, extract RC, write the func_tt SDF and the rc_typical SPEF (about 5-15 min)")
            run_quiet([inv, "-nowin", "-64", "-init", tcl, "-log", os.path.join(work, "innovus_sdf.log")], tdir, env,
                      os.path.join(work, "innovus_sdf.out"), s, 600, 3 * 3600, 0.02, 0.97)
        if fresh(c_sdf):
            sdf = c_sdf
        if fresh(c_spef) and not a.spef and not a.no_spef:
            spef = c_spef
        if not sdf:
            lg = os.path.join(work, "innovus_sdf.log")
            tail = [l.strip() for l in open(lg, errors="replace")][-200:] if os.path.isfile(lg) else []
            for l in [x for x in tail if re.search(r"\*\*ERROR|Error", x)][:5]:
                info("   " + l[:160])
        step_done(s, f"SDF {sdf or 'none (zero-delay)'} | SPEF {spef or 'none'}")

    nowproc = ("onerror {puts \"DOERR ModelSim script error (see the lines above in this log)\"; quit -f}\n"
               "onbreak {resume}\n"
               "proc to_ns {s} {\n"
               "  set s [string map {, \"\"} [string trim $s]]\n"
               "  set v [lindex $s 0]\n"
               "  set u [expr {[llength $s] > 1 ? [lindex $s 1] : \"ps\"}]\n"
               "  array set k {fs 1e-6 ps 1e-3 ns 1.0 us 1e3 ms 1e6 sec 1e9 s 1e9}\n"
               "  if {![info exists k($u)]} {set u ps}\n"
               "  return [expr {double($v) * $k($u)}]\n"
               "}\n"
               "proc now_ns {} {\n"
               "  if {[catch {set s [uplevel #0 {set now}]}]} { set s [uplevel #0 {set Now}] }\n"
               "  return [to_ns $s]\n"
               "}\n")
    run_loop = """
set prev_t [now_ns]
while {{1}} {{
  set tgt_t [expr {{$prev_t + $chunk_ns}}]
  run ${{chunk_ns}}ns
  set cur_t [now_ns]
  puts "PROG $cur_t"
  if {{$cur_t < $tgt_t - 0.001}} {{ puts "SIMDONE $cur_t"; break }}
  if {{$tot_ns > 0 && $cur_t >= $tot_ns - 0.001}} {{ puts "SIMDONE $cur_t"; break }}
  if {{$tot_ns > 0 && $cur_t > 1.5 * $tot_ns}} {{ puts "SIMCAP $cur_t"; break }}
  if {{$tot_ns == 0 && $cur_t > 1.0e9}} {{ puts "SIMCAP $cur_t"; break }}
  set prev_t $cur_t
}}
"""

    # ---------------- 2. RTL phases ----------------
    s = 2
    dut = f"/{tb}/{inst}"
    open(os.path.join(work, "rtl_phase.do"), "w").write(nowproc + f"""
set tot_ns 0
set chunk_ns 20000.0
set kv [find signals -r {dut}/*key_valid*]
set mf [find signals -r {dut}/*mac_fire*]
set ck [find signals {dut}/{clk}]
puts "SIGKV $kv"
puts "SIGMF $mf"
puts "SIGCK $ck"
vcd file phases.vcd
foreach x [concat $ck $kv $mf] {{ vcd add $x }}
""" + run_loop.format() + """
vcd flush
puts "ENDTIME [now_ns]"
quit -f
""")
    run_quiet(["vlib", "work_rtl"], work, env, os.path.join(work, "rtl_vlib.log"), s, 5, 60, 0.0, 0.02)
    open(os.path.join(work, "rtl.f"), "w").write("\n".join(([f"+incdir+{os.path.dirname(k)}" for k in tb_swap])
                                                         + [tb_swap.get(f, f) for f in read_flist(rtl_f, env)]) + "\n")
    rc = run_quiet(["vlog", "-sv", "-work", "work_rtl"] + defs + ["-f", "rtl.f"], work, env, os.path.join(work, "rtl_vlog.log"), s, 40, 900, 0.02, 0.15)
    errs = [l for l in open(os.path.join(work, "rtl_vlog.log"), errors="replace") if "** Error" in l]
    if rc != 0 or errs:
        die("RTL compile failed, first errors:\n" + "".join(errs[:5]) + f"full log: {work}/rtl_vlog.log")
    st = {"t": 0.0, "sig": {}}
    t_rtl0 = time.time()

    def on_rtl(line):
        line = re.sub(r"(?<=\d),(?=\d{3})", "", re.sub(r"^#\s?", "", line))
        m = re.match(r"PROG\s+(" + NUM + ")", line)
        if m:
            st["t"] = float(m.group(1))
            bar(s, 0.15 + 0.75 * min(0.95, (time.time() - t_rtl0) / 600.0), f"RTL sim {st['t'] / 1000:.0f} us")
        m = re.match(r"(SIGKV|SIGMF|SIGCK)\s*(.*)", line)
        if m:
            st["sig"][m.group(1)] = m.group(2).split()
        if line.startswith("DOERR"):
            st["doerr"] = line
        if line.startswith(("** Error", "** Fatal")):
            st.setdefault("err", []).append(line)
        m = re.match(r"ENDTIME\s+(" + NUM + ")", line)
        if m:
            st["end"] = float(m.group(1))

    run_stream(["vsim", "-c", "-t", "1ps", "-onfinish", "stop", "-voptargs=+acc", "-lib", "work_rtl", tb, "-do", "rtl_phase.do"],
               work, env, os.path.join(work, "rtl_vsim.log"), on_rtl, 3 * 3600)
    if st.get("doerr") or "end" not in st:
        die("RTL run did not finish: " + st.get("doerr", "no ENDTIME")[:200] + "\n" + "\n".join(st.get("err", [])[:5])
            + f"\nfull log: {work}/rtl_vsim.log")
    total_ns = st["end"]
    rl = [re.sub(r"^#\s?", "", l).strip() for l in open(os.path.join(work, "rtl_vsim.log"), errors="replace")]
    rtl_tb = [l for l in rl if (TB_PASS.search(l) or TB_FAIL.search(l)) and not l.startswith(("PROG", "SIMDONE")) and "vsim" not in l]
    rtl_ok = bool([l for l in rtl_tb if TB_PASS.search(l)]) and not [l for l in rtl_tb if is_fail(l)]
    info(f"RTL run of the same test: {'PASS' if rtl_ok else 'FAIL or no PASS line'} ({rtl_tb[-1][:100] if rtl_tb else 'no result line'})")
    kvs, mfs, cks = st["sig"].get("SIGKV", []), st["sig"].get("SIGMF", []), st["sig"].get("SIGCK", [])
    kv_paths = sorted(kvs, key=lambda x: (not re.search(r"sec|puf|key", x.split("/")[-2] if x.count("/") > 1 else "", re.I), len(x)))
    mf_path = (sorted([x for x in mfs if "ccu" in x.lower()], key=len) or sorted(mfs, key=len) or [None])[0]
    ck_path = cks[0] if cks else None
    if not mf_path or not ck_path:
        die(f"mac_fire or the clock was not found in the RTL ({mfs}, {cks}); cannot mark the compute phase. "
            f"See {work}/rtl_vsim.log")
    info(f"phase signals: key_valid {', '.join(kv_paths) or 'not found'} | mac_fire {mf_path} | clock {ck_path}")
    bar(s, 0.92, "(reading phase marks)")
    per, acc, kv_r, kv_f, vend, n_rise, roles = parse_vcd(os.path.join(work, "phases.vcd"), ck_path, mf_path, kv_paths)
    if not per or "mf" not in roles:
        die(f"could not read the clock or mac_fire from {work}/phases.vcd")
    t_key = kv_r[0] if kv_r else None
    kv_off = next((x for x in kv_f if t_key is not None and x > t_key), None)
    rnd = [x for x in acc if (kv_off is None or x < kv_off) and (t_key is None or x > t_key)]
    if not rnd:
        die("no accepted plane (mac_fire = 1 at a clock edge) in the first round of the test; see phases.vcd")
    gap_lim = 100 * per
    bursts, cur = [], [rnd[0]]
    for x in rnd[1:]:
        if x - cur[-1] > gap_lim:
            bursts.append(cur)
            cur = [x]
        else:
            cur.append(x)
    bursts.append(cur)
    t_c0, t_c1 = rnd[0] - per, rnd[-1] + per / 2
    marks = []
    if t_key is not None and t_key < t_c0:
        marks.append(("A", round(t_key, 3)))
    marks += [("B", round(t_c0, 3)), ("C", round(t_c1, 3))]
    info(f"clock {per:.3f} ns ({1000 / per:.1f} MHz) | key_valid {'rises at %.2f us' % (t_key / 1000) if t_key is not None else 'not found'}"
         f" | compute {t_c0 / 1000:.2f}-{t_c1 / 1000:.2f} us: {len(rnd)} accepted planes in {len(bursts)} burst(s) "
         f"({', '.join(str(len(b)) for b in bursts)})")
    gaps = sorted(g for g in (round((b[i + 1] - b[i]) / per) for b in bursts for i in range(len(b) - 1)) if g > 0)
    n_med = gaps[len(gaps) // 2] if gaps else None
    n_min = gaps[0] if gaps else None
    b1 = bursts[0]
    w0 = max(per, b1[0] - 2000.0)
    w1 = min(total_ns - per, b1[-1] + 2000.0)
    if w1 - w0 > 150000.0:
        w1 = b1[min(15, len(b1) - 1)] + 500.0
    w_planes = len([x for x in rnd if w0 <= x <= w1])
    # macro pins are recorded from 1 us before key_valid, so in Spectre the macros are written with the real
    # weights and job-1 activations before job 1; energy per plane is still counted over job 1 only
    w_pre = max(per, t_key - 1000.0) if (t_key is not None and t_key - 1000.0 < w0) else w0
    info(f"clock cycles from one accepted plane to the next inside a job: median {n_med}, min {n_min} | macro window "
         f"(job 1): {w0 / 1000:.2f}-{w1 / 1000:.2f} us, {w_planes} planes; macro pins recorded from {w_pre / 1000:.2f} us"
         + (" (1 us before key_valid: weight load and job-1 activations go into the macros first)" if w_pre < w0 else ""))
    step_done(s, f"test length {total_ns / 1000:.1f} us; marks " + ", ".join(f"{k} {v / 1000:.2f} us" for k, v in marks))

    # ---------------- 3. compile gates ----------------
    s = 3
    open(os.path.join(work, "gate.f"), "w").write("\n".join([cell_lib, netlist] + tb_files) + "\n")
    run_quiet(["vlib", "work_apr"], work, env, os.path.join(work, "gate_vlib.log"), s, 5, 60, 0.0, 0.05)
    rc = run_quiet(["vlog", "-work", "work_apr"] + defs + (["+define+PPA_GATE_NETLIST"] if tb_swap else []) + ["-f", "gate.f"], work, env, os.path.join(work, "gate_vlog.log"), s, 120, 1800, 0.05, 0.98)
    errs = [l for l in open(os.path.join(work, "gate_vlog.log"), errors="replace") if "** Error" in l]
    if rc != 0 or errs:
        die("compile failed, first errors:\n" + "".join(errs[:5]) + f"full log: {work}/gate_vlog.log")
    step_done(s, "compiled")

    # ---------------- 4. gate sim + cumulative SAIF at each mark ----------------
    s = 4
    chunk = max(200.0, total_ns / 60)
    events = list(marks) + ([("VCDON", round(w_pre, 3)), ("VCDOFF", round(w1, 3))] if mac["ok"] else [])
    events.sort(key=lambda e: e[1])
    mk_tcl = " ".join("{%s %.3f}" % m for m in events)
    open(os.path.join(work, "gate_saif.do"), "w").write(nowproc + f"""
set tot_ns {total_ns}
set chunk_ns {chunk}
set added 0
foreach cmd {{
  {{power add -r -in -out -inout -internal {dut}/*}}
  {{power add -in -out -inout -internal -r {dut}/*}}
  {{power add -r {dut}/*}}
}} {{
  if {{!$added && ![catch {{eval $cmd}} err]}} {{ set added 1; puts "PWRADD $cmd" }}
}}
if {{!$added}} {{ power add {dut}/*; puts "PWRADD_NORECURSE" }}
foreach mk {{{mk_tcl}}} {{
  set lab [lindex $mk 0]
  set tm [lindex $mk 1]
  while {{1}} {{
    set cur_t [now_ns]
    if {{$cur_t >= $tm - 0.001}} {{ break }}
    set st [expr {{$tm - $cur_t}}]
    if {{$st > $chunk_ns}} {{ set st $chunk_ns }}
    run [format %.3f $st]ns
    set new_t [now_ns]
    puts "PROG $new_t"
    if {{$new_t < $cur_t + $st - 0.002}} {{ puts "EARLYEND $new_t"; break }}
  }}
  if {{$lab == "VCDON"}} {{
    vcd file macro_in.vcd
    foreach m {{u_ws u_dagm u_dm}} {{
      if {{[catch {{vcd add -in {dut}/$m/*}} e]}} {{
        if {{[catch {{vcd add {dut}/$m/*}} e2]}} {{ puts "VCDADD $m FAIL $e2" }} else {{ puts "VCDADD $m all" }}
      }} else {{ puts "VCDADD $m in" }}
    }}
  }} elseif {{$lab == "VCDOFF"}} {{
    vcd flush
    vcd off
    puts "VCDDONE [now_ns]"
  }} else {{
    power report -all -bsaif cum_$lab.saif
    puts "SAIFMARK $lab [now_ns]"
  }}
}}
""" + run_loop.format() + """
power report -all -bsaif cum_END.saif
puts "SAIFMARK END [now_ns]"
quit -f
""")
    tb_lines, gst = [], {"t": 0.0, "marks": {}}
    t_sim0 = time.time()

    def on_sim(line):
        line = re.sub(r"(?<=\d),(?=\d{3})", "", re.sub(r"^#\s?", "", line))
        m = re.match(r"PROG\s+(" + NUM + ")", line)
        if m:
            gst["t"] = float(m.group(1))
            el = time.time() - t_sim0
            f = gst["t"] / total_ns if total_ns > 0 else 0.5
            bar(s, f, f"sim {gst['t'] / 1000:.0f}/{total_ns / 1000:.0f} us, step ETA {fmt(el / f - el) if f > 0.02 else '--:--'}")
            return
        m = re.match(r"SAIFMARK\s+(\w+)\s+(" + NUM + ")", line)
        if m:
            gst["marks"][m.group(1)] = float(m.group(2))
            return
        if line.startswith("VCDADD"):
            gst.setdefault("vcd", []).append(line.strip())
            return
        for k in ("DOERR", "EARLYEND", "PWRADD", "SIMCAP", "VCDDONE"):
            if line.startswith(k):
                gst[k] = line
                return
        if line.startswith(("** Error", "** Fatal")):
            gst.setdefault("err", []).append(line)
        if (TB_PASS.search(line) or TB_FAIL.search(line)) and not line.startswith(("PROG", "SIMDONE")) and "vsim" not in line:
            tb_lines.append(line.strip())

    sdf_args = ["-sdftyp", f"/{tb}/{inst}={sdf}", "-sdfnoerror", "-sdfnowarn", "+notimingchecks"] if sdf else []
    run_stream(["vsim", "-c", "-t", "1ps", "-onfinish", "stop", "-voptargs=+acc"] + sdf_args + ["-lib", "work_apr", tb, "-do", "gate_saif.do"],
               work, env, os.path.join(work, "gate_vsim.log"), on_sim, 8 * 3600)
    if gst.get("DOERR") or (gst.get("err") and not gst["marks"]):
        die("gate-level sim error: " + gst.get("DOERR", "")[:200] + "\n" + "\n".join(gst.get("err", [])[:5])
            + "\n(if a macro module is 'not found', the sim file list needs the macro behavioral models)"
            + f"\nfull log: {work}/gate_vsim.log")
    if gst.get("EARLYEND"):
        die("the gate-level sim ended before a phase mark (" + gst["EARLYEND"] + "): the gate run is shorter than the RTL run. "
            f"See {work}/gate_vsim.log")
    for l in tb_lines[-6:]:
        info("testbench: " + l[:120])
    if [l for l in tb_lines if is_fail(l)] or not [l for l in tb_lines if TB_PASS.search(l)]:
        fails = [l for l in tb_lines if is_fail(l)]
        msg = (f"the gate-level testbench did not report PASS ({len(fails)} FAIL lines; first: "
               + " | ".join(x[:90] for x in fails[:3]) + f"); RTL run {'PASS' if rtl_ok else 'not PASS'}; "
               + ("SDF " + sdf if sdf else "zero-delay") + f". See {work}/gate_vsim.log")
        if not a.allow_fail:
            die(msg + "  (--allow-fail uses the activity anyway)")
        info("WARNING: " + msg + " -- continuing because of --allow-fail")
    labs = [m[0] for m in marks] + ["END"]
    if [x for x in labs if x not in gst["marks"] or not os.path.isfile(os.path.join(work, f"cum_{x}.saif"))]:
        die(f"a SAIF is missing ({labs} expected); see {work}/gate_vsim.log")
    if gst.get("PWRADD", "").startswith("PWRADD_NORECURSE"):
        info("WARNING: power add -r was refused; only top-level nets were recorded (block numbers will be low)")
    if abs(gst["marks"]["END"] - total_ns) > max(10 * per, 1e-4 * total_ns):
        info(f"WARNING: gate run ended at {gst['marks']['END'] / 1000:.2f} us, RTL at {total_ns / 1000:.2f} us")
    if mac["ok"]:
        info("macro VCD: " + "; ".join(gst.get("vcd", ["no VCDADD line"])) + (" | written" if gst.get("VCDDONE") else " | NOT written"))
    step_done(s, f"{len(labs)} SAIF files, sim ended at {gst['marks']['END'] / 1000:.1f} us")

    # ---------------- 5. power ----------------
    s = 5
    sdc_line = f"if {{[file exists {sdc}]}} {{ if {{[catch {{source {sdc}}} e]}} {{ echo \"SDC_WARN $e\" }} }}" if sdc else ""
    pt = None
    if not a.dc:
        pt = shutil.which("pt_shell", path=env.get("PATH", ""))
        if not pt:
            c = (glob.glob("/CMC/tools/synopsys/*/bin/pt_shell") + glob.glob("/CMC/tools/synopsys/*/*/bin/pt_shell")
                 + glob.glob("/CMC/tools/synopsys/*/*/*/bin/pt_shell"))
            c.sort(key=lambda p: (("2024" in p) or ("2023" in p), p))
            pt = c[-1] if c else None
    tool, res = None, {}
    for x in labs:                                   # no stale reports from an earlier run
        for y in ("total.rpt", "hier.rpt", "annot.rpt", "blk.txt", "cells.txt", "cell.rpt"):
            if os.path.isfile(os.path.join(work, f"{x}_{y}")):
                os.remove(os.path.join(work, f"{x}_{y}"))
    if pt:
        lines = [f"set_app_var search_path [list . {LIB_DIR}]",
                 "set_app_var link_path [list * tcbn65gplustc.db]",
                 "set_app_var power_enable_analysis true",
                 "set_app_var power_analysis_mode averaged",
                 f"read_verilog {netlist}", f"current_design {design}", "link_design", sdc_line]
        if spef:
            lines.append(f"if {{[catch {{read_parasitics {spef}}} e]}} {{ echo \"SPEF_WARN $e\" }}")
        blks = " ".join(i for _, i in blocks if i not in MACRO_INST)
        lines += ["catch {update_timing}",
                  "catch {redirect -file blk_slack.txt { set dp [all_registers -data_pins]; "
                  f"foreach b {{{blks}}} {{ set ep [filter_collection $dp \"full_name=~$b/*\"]; "
                  "if {[sizeof_collection $ep]} { set pth [get_timing_paths -from [all_registers -clock_pins] -to $ep -max_paths 1 -delay_type max]; "
                  "echo \"BLKSLACK $b [get_attribute $pth slack] [get_object_name [get_attribute $pth endpoint]] "
                  "[get_object_name [get_attribute $pth startpoint]]\" } }; "
                  "set ep [remove_from_collection $dp [filter_collection $dp \"full_name=~u_*/*\"]]; "
                  "if {[sizeof_collection $ep]} { set pth [get_timing_paths -from [all_registers -clock_pins] -to $ep -max_paths 1 -delay_type max]; "
                  "echo \"BLKSLACK top [get_attribute $pth slack] [get_object_name [get_attribute $pth endpoint]] "
                  "[get_object_name [get_attribute $pth startpoint]]\" }; "
                  "foreach_in_collection c [get_clocks *] { echo \"CLKPER [get_object_name $c] [get_attribute $c period]\" } }}"]
        for x in labs:
            lines += ["catch {reset_switching_activity}",
                      f"if {{[catch {{read_saif -strip_path {tb}/{inst} cum_{x}.saif}} e]}} {{ echo \"SAIF_ERR $e\" }}",
                      f"catch {{report_switching_activity > {x}_annot.rpt}}",
                      "catch {update_power}",
                      f"if {{[catch {{report_power -nosplit > {x}_total.rpt}}]}} {{ catch {{report_power > {x}_total.rpt}} }}",
                      f"if {{[catch {{report_power -hierarchy -levels 1 -nosplit > {x}_hier.rpt}}]}} "
                      f"{{ catch {{report_power -hierarchy -levels 1 > {x}_hier.rpt}} }}",
                      f"catch {{redirect -file {x}_blk.txt {{ foreach_in_collection c [get_cells -quiet * -filter is_hierarchical==true] "
                      f"{{ set p NA; catch {{set p [get_attribute $c total_power]}}; echo \"BLKPWR [get_object_name $c] $p\" }} }} }}",
                      f"catch {{redirect -file {x}_cells.txt {{ foreach_in_collection c [get_cells -hierarchical -quiet * -filter \"is_hierarchical==false\"] "
                      f"{{ set p NA; catch {{set p [get_attribute $c total_power]}}; echo \"CELLPWR [get_object_name $c] $p\" }} }} }}"]
        lines.append("exit")
        open(os.path.join(work, "pp.tcl"), "w").write("\n".join(lines) + "\n")
        rc = run_quiet([pt, "-f", "pp.tcl"], work, env, os.path.join(work, "pp.log"), s, 300, 4 * 3600)
        if all(os.path.isfile(os.path.join(work, f"{x}_total.rpt")) for x in labs):
            tool = f"PrimePower ({pt})"
        else:
            tail = "".join(open(os.path.join(work, "pp.log"), errors="replace").readlines()[-5:])
            info("PrimePower did not finish (" + tail.strip().replace("\n", " | ")[:200] + "); using Design Compiler")
    if not tool:
        if not shutil.which("dc_shell", path=env.get("PATH", "")):
            die("neither pt_shell nor dc_shell runs; see pp.log")
        lines = [f"set search_path [list . {LIB_DIR}]", "set target_library {tcbn65gplustc.db}",
                 "set link_library [list * tcbn65gplustc.db tcbn65gpluswc.db]",
                 f"read_verilog {netlist}", f"current_design {design}", "link", sdc_line]
        if spef:
            lines.append(f"if {{[catch {{read_parasitics -format SPEF {spef}}} e]}} {{ echo \"SPEF_WARN $e\" }}")
        for x in labs:
            lines += ["catch {reset_switching_activity}",
                      f"read_saif -input cum_{x}.saif -instance_name {tb}/{inst}",
                      f"report_saif -hier > {x}_annot.rpt",
                      f"report_power -nosplit > {x}_total.rpt",
                      f"if {{[catch {{report_power -hier -hier_level 1 -nosplit > {x}_hier.rpt}}]}} "
                      f"{{ catch {{report_power -hier -nosplit > {x}_hier.rpt}} }}",
                      f"if {{[catch {{report_power -cell -flat -nosplit -nworst 10000000 > {x}_cell.rpt}}]}} "
                      f"{{ if {{[catch {{report_power -cell -nosplit -nworst 10000000 > {x}_cell.rpt}}]}} "
                      f"{{ catch {{report_power -cell -nosplit > {x}_cell.rpt}} }} }}"]
        lines.append("exit")
        open(os.path.join(work, "dc_pwr.tcl"), "w").write("\n".join(lines) + "\n")
        run_quiet(["dc_shell", "-64bit", "-f", "dc_pwr.tcl", "-output_log_file", "dc.log"], work, env,
                  os.path.join(work, "dc_stdout.log"), s, 400, 4 * 3600)
        dclog = open(os.path.join(work, "dc.log"), errors="replace").read() if os.path.isfile(os.path.join(work, "dc.log")) else ""
        tool = "Design Compiler" + (" (SPEF read)" if spef and "SPEF_WARN" not in dclog else " (no wire capacitance)")
    for x in labs:
        tot_txt = open(os.path.join(work, f"{x}_total.rpt"), errors="replace").read() if os.path.isfile(os.path.join(work, f"{x}_total.rpt")) else ""
        ptot = total_power(tot_txt)
        if not ptot:
            die(f"cannot read the total power in {work}/{x}_total.rpt; first lines:\n" + "\n".join(tot_txt.splitlines()[:30]))
        htxt = open(os.path.join(work, f"{x}_hier.rpt"), errors="replace").read() if os.path.isfile(os.path.join(work, f"{x}_hier.rpt")) else ""
        btxt = open(os.path.join(work, f"{x}_blk.txt"), errors="replace").read() if os.path.isfile(os.path.join(work, f"{x}_blk.txt")) else ""
        rd = lambda n: open(os.path.join(work, n), errors="replace").read() if os.path.isfile(os.path.join(work, n)) else ""
        cells = cell_powers_pt(rd(f"{x}_cells.txt")) or cell_powers_dc(rd(f"{x}_cell.rpt"))
        g = group_cells(cells, ptot) if cells else None
        if cells and not g:
            info(f"WARNING: per-cell powers for {x} ({len(cells)} cells, sum {sum(v for _, v in cells):.4g}) do not add up to the "
                 f"total {ptot * 1e6:.2f} uW; using the hierarchy report instead")
        elif not cells and flat:
            info(f"WARNING: no per-cell power list for {x} ({x}_cells.txt / {x}_cell.rpt); the netlist is flat, so the "
                 f"blocks without their own instance will show up as top level")
        sh, sub = (g if g else (hier_shares(htxt, design) or blk_attr_shares(btxt, ptot), {}))
        if not sh:
            die(f"cannot read the per-block shares ({x}_cells.txt / {x}_cell.rpt / {x}_hier.rpt in {work}); first lines:\n"
                + "\n".join((rd(f"{x}_cells.txt") or rd(f"{x}_cell.rpt") or htxt).splitlines()[:30]))
        an = annot_pct(open(os.path.join(work, f"{x}_annot.rpt"), errors="replace").read()) if os.path.isfile(os.path.join(work, f"{x}_annot.rpt")) else None
        res[x] = {"p": ptot, "sh": sh, "sub": sub, "an": an, "t": gst["marks"][x], "leak": leak_power(tot_txt)}
        if an is not None and an < 50 and tool.startswith("PrimePower"):
            info(f"WARNING: annotation for {x} looks low ({an:.1f}%); check {x}_annot.rpt")
        elif an is not None and an < 50:
            die(f"only {an:.1f}% of nets took activity from cum_{x}.saif (strip path {tb}/{inst}?); numbers would be "
                f"default activity. See {work}/{x}_annot.rpt")
    step_done(s, f"{tool}; nets annotated " + ", ".join(f"{x} {res[x]['an']:.0f}%" if res[x]["an"] is not None else f"{x} ?" for x in labs))

    # ---------------- 6. macro netlists ----------------
    s = 6
    mres = {}
    if mac["ok"] and not gst.get("VCDDONE"):
        mac.update(ok=False, why="the gate sim did not write the macro VCD")
    if mac["ok"]:
        bar(s, 0.1, "(reading the LVS source netlist)")
        subs, gnets = parse_srcnet(mac["srcnet"])
        bar(s, 0.6, f"({len(subs)} subcircuits)")
        cellof = dict(MACRO_INST)
        for d in subs.values():
            for t in d["body"]:
                if t[:1] in "xX":
                    nm, _, cell, _ = xparts(t)
                    for i in MACRO_INST:
                        if nm.lower() in ("x" + i, i) and find_subckt(subs, cell):
                            cellof[i] = find_subckt(subs, cell)
        allow = {}
        for i, cell in cellof.items():
            c = find_subckt(subs, cell)
            if not c:
                info(f"WARNING: no subcircuit {cell} (for {i}) in {mac['srcnet']}; skipped")
                continue
            order, missing = extract_subckts(subs, c)
            if missing:
                info(f"WARNING: {c} uses cells with no subcircuit in the source netlist: {', '.join(sorted(missing))[:200]}")
            spf = os.path.join(work, f"{c}.sp")
            used = write_spice(subs, order, spf)
            nmos = sum(1 for n in order for t in subs[n]["body"] if t[:1] in "mM")
            ins = set()
            for f, t in tb_all.items():
                ins |= model_inputs(t, c) or model_inputs(t, "dagm_macro" if c.lower() == "da_macro" else c)
            allow[i] = ins
            mres[i] = {"cell": c, "sp": spf, "pins": subs[c]["pins"],
                       "globals": sorted({san(g).lower() for g in gnets} & used)}
            info(f"{i}: {c}, {len(order)} subcircuits ({nmos} transistor lines before flattening), {len(subs[c]['pins'])} pins, "
                 f"{len(ins) or 'all'} input ports in the model -> {spf}")
        step_done(s, f"{len(mres)} macro netlist(s)")
    else:
        step_done(s, "skipped: " + mac["why"])

    # ---------------- 7. Spectre macros ----------------
    s = 7
    if mres:
        bar(s, 0.01, "(reading the macro VCD)")
        ev, vt0, vt1 = parse_macro_vcd(os.path.join(work, "macro_in.vcd"), list(mres), allow)
        win_ps = max(0.0, vt1 - vt0)
        t_end_ps = SETTLE_PS + win_ps + 2000.0
        t_stop = t_end_ps * 1e-12
        cw0 = SETTLE_PS + max(0.0, w0 * 1000.0 - vt0)                 # job-1 counting window, Spectre time (ps)
        cw1 = min(t_end_ps - 1.0, SETTLE_PS + (w1 * 1000.0 - vt0))
        bw = (SETTLE_PS + (t_key * 1000.0 - vt0), SETTLE_PS + (t_c0 * 1000.0 - vt0)) \
            if (t_key is not None and t_key * 1000.0 >= vt0 and t_c0 > t_key) else None
        info(f"macro VCD {vt0 / 1e6:.2f}-{vt1 / 1e6:.2f} us ({win_ps / 1e6:.2f} us); Spectre {t_stop * 1e6:.2f} us "
             f"(first {SETTLE_PS / 1e6:.0f} us: inputs held at their first values); energy per plane counted over "
             f"{(cw0 - SETTLE_PS + vt0) / 1e6:.2f}-{(cw1 - SETTLE_PS + vt0) / 1e6:.2f} us (job 1)")
        for k, (i, m) in enumerate(mres.items()):
            mdir = os.path.join(work, "spectre_" + m["cell"])
            os.makedirs(os.path.join(mdir, "pwl"), exist_ok=True)
            bits = ev.get(i, {})
            conn, srcs, caps, used_bits, toggles = [], [], [], set(), 0
            for pn in m["pins"]:
                kk = pkey(pn)
                if kk in ("vdd", "vdd_cim", "vdd_dig", "vpwr", "avdd", "vdd_g"):
                    conn.append("vdd")
                elif kk in ("vss", "gnd", "vgnd", "avss", "0", "vss_g"):
                    conn.append("0")
                elif kk in bits:
                    node = ("i_" + san(pn)).lower()
                    conn.append(node)
                    toggles += write_pwl(os.path.join(mdir, "pwl", node + ".pwl"), bits[kk], vt0)
                    srcs.append(f'V_{node} ({node} 0) vsource type=pwl file="pwl/{node}.pwl"')
                    used_bits.add(kk)
                else:
                    node = ("o_" + san(pn)).lower()
                    conn.append(node)
                    caps.append(f"C_{node} ({node} 0) capacitor c=1f")
            unused = sorted(set(bits) - used_bits)
            if unused:
                info(f"WARNING: {i}: {len(unused)} input bit(s) in the VCD have no pin on {m['cell']}: {' '.join(unused[:8])}")
            gsrc, saves = [], ["VDDS:p"]
            for g in m["globals"]:
                if re.search(r"vss|gnd", g, re.I):
                    gsrc.append(f"V_{g} ({g} 0) vsource dc=0")
                else:
                    gsrc.append(f"V_{g} ({g} 0) vsource dc={VDD_V}")
                    saves.append(f"V_{g}:p")
            lines = ([f"// ppa_v8.py: {m['cell']} over job 1, inputs from the gate-level sim ({len(srcs)} driven pins)",
                      "simulator lang=spectre", "global 0"] + mac["incl"] + ["simulator lang=spice"]
                     + [f".GLOBAL {g}" for g in m["globals"]] + [f'.include "{m["sp"]}"', f"X0 {' '.join(conn)} {m['cell']}",
                        "simulator lang=spectre", "", f"VDDS (vdd 0) vsource dc={VDD_V}"] + gsrc + srcs + caps
                     + ["", "opts options temp=25 tnom=25 reltol=1e-3",
                        f"tran1 tran stop={t_stop:.6e} errpreset=moderate", "save " + " ".join(saves), ""])
            deck = os.path.join(mdir, m["cell"] + ".scs")
            open(deck, "w").write("\n".join(lines) + "\n")
            raw, log = os.path.join(mdir, "raw"), os.path.join(mdir, "spectre.log")
            f0, f1 = k / len(mres), (k + 1) / len(mres)
            info(f"{i}: {len(srcs)} driven pins, {toggles} input edges, {len(caps)} other pins (1 fF each) -> {deck}")
            rc, tried = run_spectre(mac["sp"], deck, raw, log, mdir, s, f0, f1, t_stop, 3 * 3600, f"{m['cell']} ({k + 1}/{len(mres)})")
            trf = sorted(glob.glob(os.path.join(raw, "tran1*.tran*")) or glob.glob(os.path.join(raw, "*.tran")))
            if rc != 0 or not trf:
                tail = [l.rstrip() for l in open(log, errors="replace")][-400:] if os.path.isfile(log) else []
                errs = [l for l in tail if re.search(r"ERROR|Error|FATAL", l)][:6] or tail[-6:]
                info(f"WARNING: Spectre failed on {m['cell']} (exit {rc}, tried {', '.join(tried)}); log {log}")
                for l in errs:
                    info("   " + l[:160])
                m["ok"] = False
                continue
            tr = parse_psf_tran(trf[0], saves)
            e_win = lambda lo_ps, hi_ps: sum(energy_of(tr[x], lo_ps * 1e-12, hi_ps * 1e-12) for x in saves)
            e_tot = e_win(cw0, cw1)
            t_act = (cw1 - cw0) * 1e-12
            # power with the inputs held, second half of the first 1 us (shows whether the cells settled from the DC point)
            p_pre = e_win(0.5 * SETTLE_PS, SETTLE_PS - 1000.0) / ((0.5 * SETTLE_PS - 1000.0) * 1e-12)
            # leakage: average power in the second half of quiet stretches inside job 1 (no input edge for >= 300 ns),
            # the lowest one; if there is none, the longest gap
            edges = sorted({SETTLE_PS + (t - vt0) for b in bits.values() for t in b if t > vt0})
            bounds = [cw0] + [x for x in edges if cw0 < x < cw1] + [cw1]
            quiet = [(a_, b_) for a_, b_ in zip(bounds, bounds[1:]) if b_ - a_ >= 300000.0]
            if not quiet:
                quiet = sorted(zip(bounds, bounds[1:]), key=lambda q: q[1] - q[0])[-1:]
            cands = []
            for a_, b_ in quiet:
                lo, hi = (a_ + 0.5 * (b_ - a_)) * 1e-12, (b_ - 2000.0) * 1e-12 if b_ - a_ > 8000.0 else b_ * 1e-12
                if hi > lo:
                    cands.append(sum(energy_of(tr[x], lo, hi) for x in saves) / (hi - lo))
            p_leak = min(cands) if cands else 0.0
            p_leak = max(0.0, min(p_leak, e_tot / t_act))
            e_dyn = max(0.0, e_tot - p_leak * t_act)
            longest = max((b_ - a_ for a_, b_ in zip(bounds, bounds[1:])), default=0.0)
            settled = p_pre <= 3.0 * p_leak + 5e-6
            e_b = e_win(*bw) if (bw and settled) else None
            m.update(ok=True, e_tot=e_tot, p_leak=p_leak, e_dyn=e_dyn, toggles=toggles, npts=len(tr["VDDS:p"]),
                     p_avg=e_tot / t_act, n_quiet=len(cands), p_pre=p_pre, e_b=e_b)
            info(f"{i} ({m['cell']}): job 1 {e_tot * 1e9:.4f} nJ (average {e_tot / t_act * 1e6:.2f} uW), leakage "
                 f"{p_leak * 1e6:.3f} uW (from {len(cands)} quiet stretch(es), longest gap {longest / 1000:.0f} ns), dynamic "
                 f"{e_dyn * 1e9:.4f} nJ = {e_dyn / max(1, w_planes) * 1e12:.3f} pJ per plane ({w_planes} planes)")
            info(f"   power with inputs held before the first edge {p_pre * 1e6:.3f} uW"
                 + (f"; weight load (key_valid to compute) {e_b * 1e9:.4f} nJ" if e_b is not None else
                    ("; weight-load energy left out: that power is more than 3x the job-1 leakage + 5 uW, so the cells may "
                     "not have settled from the DC point" if bw else "")))
        n_ok = sum(1 for m in mres.values() if m.get("ok"))
        step_done(s, f"{n_ok} of {len(mres)} macros simulated")
    else:
        step_done(s, "skipped")

    # ---------------- 8. summary and PPA table ----------------
    s = 8
    bar(s, 0.3)
    names = {"A": "Boot + key (PUF read, KDF)", "B": "Weight load (Ascon decrypt + tag)" if "A" in res else "Boot + key + weight load",
             "C": f"Compute ({len(bursts)} job(s))", "END": "Rest of test (tag-fail test, reset, ...)"}
    ecum = {x: res[x]["p"] * res[x]["t"] * 1e-9 for x in labs}            # J, from time 0
    blist = sorted({k for x in labs for k in res[x]["sh"]})
    bcum = {x: {k: res[x]["sh"].get(k, 0.0) / 100 * ecum[x] for k in blist} for x in labs}
    for x in labs:
        bcum[x][TOP_LEVEL] = ecum[x] - sum(bcum[x][k] for k in blist)
    bl = blist + [TOP_LEVEL]
    phases, prev_t, prev_e, prev_b = [], 0.0, 0.0, {k: 0.0 for k in bl}
    for x in labs:
        dt, de = res[x]["t"] - prev_t, ecum[x] - prev_e
        phases.append((x, prev_t, res[x]["t"], dt, de, {k: bcum[x][k] - prev_b[k] for k in bl}))
        prev_t, prev_e, prev_b = res[x]["t"], ecum[x], bcum[x]
    ph = {p[0]: p for p in phases}
    mod = dict((i, m) for m, i in blocks)
    out = []
    w = out.append
    w(f"Digital-top power by phase and block ({stamp})  design {design}")
    w(f"netlist {net_show}")
    w(f"power: {tool}, library tcbn65gplustc (TT 1.0 V 25 C); SPEF: "
      + (f"{spef} (found, not read)" if spef and "no wire capacitance" in tool else (spef or "none (no wire capacitance)")))
    w(f"activity: {tb} on the post-APR netlist (" + (f"SDF TT delays {sdf}" if sdf else "zero-delay gate sim, no glitch power")
      + f"); clock in testbench {per:.3f} ns ({1000 / per:.1f} MHz)")
    w("digital part below: macros are behavioral models in this sim; their energy comes from Spectre (PPA section)")
    if mon_note:
        w("gate run: " + mon_note)
    w("")
    w(f"{'Phase':<44}{'time (us)':>18}{'avg power':>12}{'energy':>12}")
    for x, t0, t1, dt, de, _ in phases:
        w(f"{names[x]:<44}{t0 / 1000:>8.2f} - {t1 / 1000:<8.2f}{de / (dt * 1e-9) * 1e6:>9.1f} uW{de * 1e9:>9.2f} nJ")
    w(f"{'Whole test':<44}{0:>8.2f} - {res['END']['t'] / 1000:<8.2f}{res['END']['p'] * 1e6:>9.1f} uW{ecum['END'] * 1e9:>9.2f} nJ")
    w("")
    w("Phase letters: " + ", ".join(f"{x} = {names[x]}" for x in labs))
    hdr = "".join(f"{x:>11}" for x in labs)
    w(f"{'Energy per block (nJ)':<40}{hdr}{'share in C':>12}")
    ec = ph["C"][4]
    for k in sorted(bl, key=lambda k: -ph["C"][5][k]):
        lab = f"{k} ({mod[k]})" if k in mod else k
        w(f"{lab[:39]:<40}" + "".join(f"{p[5][k] * 1e9:>11.3f}" for p in phases) + f"{100 * ph['C'][5][k] / ec:>11.1f}%")
    w("")
    for b in blist:                                       # inside the big blocks (flattened names u_xxx_ ...)
        subs = sorted({k for x in labs for k in res[x]["sub"].get(b, {})})
        if len(subs) < 2:
            continue
        scum = {x: {k: res[x]["sub"].get(b, {}).get(k, 0.0) / 100 * ecum[x] for k in subs} for x in labs}
        prev = {k: 0.0 for k in subs}
        sph = []
        for x in labs:
            sph.append({k: scum[x][k] - prev[k] for k in subs})
            prev = scum[x]
        w(f"{'Inside ' + b + ' (nJ)':<40}{hdr}")
        for k in sorted(subs, key=lambda k: -sum(d[k] for d in sph))[:12]:
            w(f"  {k[:37]:<38}" + "".join(f"{d[k] * 1e9:>11.3f}" for d in sph))
        w("")
    planes = len(rnd)
    dots = planes / PLANES_PER_DOT
    ops = 2 * MACS_PER_DOT * dots
    e_dot = ec / dots
    dag_lo, dag_hi = planes * DAGM_LO_FJ * 1e-15, planes * DAGM_HI_FJ * 1e-15
    w(f"Compute phase: {planes} accepted planes = {dots:.0f} dot products (8 planes each) = {MACS_PER_DOT * dots:.0f} MAC "
      f"(8b x 8b) = {ops:.0f} ops, in {len(bursts)} burst(s) of {', '.join(str(len(b)) for b in bursts)} planes")
    w(f"  digital logic: {e_dot * 1e12:.2f} pJ per dot product, {ec / len(bursts) * 1e9:.3f} nJ per job (incl. readout between jobs), "
      f"{ops / ec / 1e12:.4g} TOPS/W")
    w(f"  + DAMEM + Group MUX estimate ({DAGM_LO_FJ:.0f}-{DAGM_HI_FJ:.0f} fJ per plane, Test B TT): "
      f"{dag_lo * 1e9:.3f}-{dag_hi * 1e9:.3f} nJ = {100 * dag_lo / ec:.1f}-{100 * dag_hi / ec:.1f}% of the digital compute energy; "
      f"TOPS/W {ops / (ec + dag_hi) / 1e12:.4g}-{ops / (ec + dag_lo) / 1e12:.4g}")
    w(f"  throughput in this testbench: {ops / (ph['C'][3] * 1e-9) / 1e6:.2f} MOPS over the compute window "
      f"(compute window {ph['C'][3] / 1000:.2f} us, of which {planes} cycles accept a plane)")
    w("")
    sec_k = [k for k in bl if k.lower() in ("u_sec",)] or [k for k in bl if "sec" in k.lower()]
    e_load = sum(ph[x][4] for x in ("A", "B") if x in ph)
    t_load = sum(ph[x][3] for x in ("A", "B") if x in ph)
    e_job, t_job = ec / len(bursts), ph["C"][3] / len(bursts)
    w("Cost of security (energy, time):")
    if sec_k:
        k = sec_k[0]
        w(f"  {k}: " + ", ".join(f"{x} {ph[x][5][k] * 1e9:.3f} nJ" for x in labs)
          + f"; in the compute phase it is {100 * ph['C'][5][k] / ec:.1f}% of the energy")
    w(f"  boot + load (phases before compute): {e_load * 1e9:.3f} nJ, {t_load / 1000:.2f} us; one job: {e_job * 1e9:.3f} nJ, {t_job / 1000:.2f} us")
    w("  share of energy and time spent before compute, if the same weights serve k jobs:")
    for kk in (1, 4, 10, 100):
        w(f"    k = {kk:<4} energy {100 * e_load / (e_load + kk * e_job):5.1f}%   time {100 * t_load / (t_load + kk * t_job):5.1f}%")
    w("")
    w("Digital numbers above: gate simulation (" + ("TT SDF" if sdf else "zero delay, no glitch power") + "), power at the testbench clock; the TOPS/W in this block "
      "uses this test's timing (serial I/O bound). The PPA section below uses the peak plane rate and the Spectre macro energy.")
    # ---- PPA (peak compute at --freq) ----
    per_t = 1000.0 / a.freq                                         # ns
    p_c = ph["C"][4] / (ph["C"][3] * 1e-9)                          # W in the compute phase at the testbench clock
    leak_d = res["C"].get("leak") or 0.0
    cyc_c = ph["C"][3] / per
    e_cyc_dyn = max(0.0, p_c - leak_d) * per * 1e-9                  # J per cycle, digital, dynamic
    ccu_k = next((k for k in bl if k.lower() == "u_ccu"), None)
    sec_k2 = next((k for k in bl if k.lower() == "u_sec"), None)
    e_ccu_cyc = ph["C"][5][ccu_k] / cyc_c if ccu_k else 0.0
    n = n_med or 1
    t_plane = n * per_t * 1e-9
    e_dig = n * e_cyc_dyn + leak_d * t_plane
    mac_rows, e_mac = [], 0.0
    for i, m in (mres or {}).items():
        if m.get("ok"):
            e_i = m["e_dyn"] / max(1, w_planes) + m["p_leak"] * t_plane
            mac_rows.append((i, m["cell"], e_i, m["p_leak"]))
            e_mac += e_i
    have_mac = len(mac_rows) == len(MACRO_INST)
    if not have_mac:                                                   # fall back to the DAMEM + Group MUX estimate
        e_mac_est = DAGM_HI_FJ * 1e-15
    e_plane = e_dig + (e_mac if have_mac else e_mac_est)
    gops = OPS_PER_PLANE / t_plane / 1e9
    p_peak = e_plane / t_plane
    tops_w = OPS_PER_PLANE / e_plane / 1e12
    e_ccu_plane = e_dig * ph["C"][5][ccu_k] / ec if (ccu_k and ec > 0) else n * e_ccu_cyc   # same split as the per-block table
    e_cim = e_ccu_plane + sum(e for i, _, e, _ in mac_rows if i in ("u_ws", "u_dagm"))
    tops_w_cim = OPS_PER_PLANE / e_cim / 1e12 if (e_cim > 0 and have_mac) else None
    mm2 = lambda wh: wh[0] * wh[1] * 1e-6
    a_die, a_ring, a_core = mm2(CHIP["die_um"]), mm2(CHIP["ring_um"]), mm2(CHIP["core_um"])
    a_mac = {k: mm2(v) for k, v in CHIP["macro_um"].items()}
    a_cim = a_mac["ws_macro"] + a_mac["da_macro"] + CHIP["ccu_um2"] * 1e-6
    bits = CHIP["macro_bits"]
    w("")
    w(f"PPA at {a.freq:.0f} MHz, TT 1.0 V (peak compute: one plane every {n} cycles, the median spacing inside a job "
      f"in this test; min {n_min})")
    w(f"  energy per plane ({OPS_PER_PLANE:.0f} ops = 16 MAC x 2 / 8 bit-planes):")
    w(f"    digital logic          {e_dig * 1e12:9.3f} pJ  ({n} cycles x {e_cyc_dyn * 1e12:.3f} pJ dynamic + leakage "
      f"{leak_d * 1e6:.1f} uW x {t_plane * 1e9:.1f} ns)")
    if have_mac:
        for i, c, e_i, pl in mac_rows:
            w(f"    {MACRO_NAME[c]:<22} {e_i * 1e12:9.3f} pJ  ({c}, Spectre over job 1: {mres[i]['e_dyn'] * 1e9:.4f} nJ "
              f"dynamic / {w_planes} planes + leakage {pl * 1e6:.3f} uW)")
    else:
        w(f"    macros                 {e_mac_est * 1e12:9.3f} pJ  (Spectre part not complete; DAMEM + Group MUX Test B "
          f"estimate only, Weight SRAM and DOMEM missing)")
    w(f"    total                  {e_plane * 1e12:9.3f} pJ")
    w(f"  peak throughput {gops:.4f} GOPS | power at peak {p_peak * 1e3:.3f} mW | {tops_w:.4f} TOPS/W (SoC) | "
      f"{gops / a_core:.3f} GOPS/mm2 (core) | {gops / a_die:.4f} GOPS/mm2 (die)")
    if tops_w_cim:
        w(f"  CIM datapath (Weight SRAM read + DAMEM / Group MUX + CCU): {e_cim * 1e12:.3f} pJ per plane, "
          f"{tops_w_cim:.4f} TOPS/W, {gops / a_cim:.3f} GOPS/mm2 ({a_cim:.4f} mm2)")
    w("")
    # ---- the table (same rows as the reference chip table where they apply) ----
    a_load_t = ph["A"][3] if "A" in ph else None
    rows = [
        ("Technology", "TSMC 65 nm GP CMOS, 1P9M (simulation, not silicon)"),
        ("Chip area", f"{a_die:.3f} mm2 with bond pads ({CHIP['die_um'][0]:.1f} x {CHIP['die_um'][1]:.1f} um); pad ring "
                      f"{a_ring:.3f} mm2; core {a_core:.4f} mm2"),
        ("CIM macro size", f"{bits['da_macro']} b ({bits['da_macro'] // 8} B), DAMEM 16 x 16"),
        ("CIM macro area", f"{a_mac['da_macro']:.4f} mm2 (DAMEM + Group MUX + periphery); all three macros "
                           f"{sum(a_mac.values()):.4f} mm2"),
        ("Total SRAM", f"{sum(bits.values())} b ({sum(bits.values()) // 8} B): Weight SRAM {bits['ws_macro']}, DAMEM "
                       f"{bits['da_macro']}, DOMEM {bits['dm_macro']}"),
        ("Bit precision", "INT8 activation (unsigned) x INT8 weight (signed), INT32 accumulation"),
        ("Max frequency", f"SS {CHIP['fmax_mhz']['SS']:.0f} / TT {CHIP['fmax_mhz']['TT']:.0f} / FF "
                          f"{CHIP['fmax_mhz']['FF']:.0f} MHz (APR v8 signoff STA, digital top)"),
        ("Supply", "1.0 V core (VDD_DIG, VDD_CIM), 2.5 V I/O"),
        ("Power at peak compute", f"{p_peak * 1e3:.3f} mW at {a.freq:.0f} MHz TT" + ("" if have_mac else " (macros estimated)")),
        ("Peak throughput", f"{gops:.4f} GOPS (8b x 8b, {n} cycles per bit-plane)"),
        ("SoC energy efficiency", f"{tops_w:.4f} TOPS/W ({e_plane * 1e12:.2f} pJ per plane)" + ("" if have_mac else " (macros estimated)")),
        ("CIM datapath efficiency", f"{tops_w_cim:.4f} TOPS/W" if tops_w_cim else "n/a (macro Spectre part missing)"),
        ("Area efficiency", f"{gops / a_core:.3f} GOPS/mm2 (core)" + (f", {gops / a_cim:.3f} GOPS/mm2 (CIM datapath)" if tops_w_cim else "")),
        ("Digital power in the test", f"{p_c * 1e3:.3f} mW in the compute phase at {1000 / per:.0f} MHz (leakage "
                                      f"{leak_d * 1e6:.1f} uW); vectorless at 200 MHz SS/TT/FF {CHIP['vectorless_mw']['SS']}/"
                                      f"{CHIP['vectorless_mw']['TT']}/{CHIP['vectorless_mw']['FF']} mW"),
    ]
    if "A" in ph:
        rows.append(("Boot + key (reset to key ready)", f"{ph['A'][4] * 1e9:.2f} nJ, {ph['A'][3] / 1000:.2f} us at "
                                                   f"{1000 / per:.0f} MHz (digital)"))
    if "B" in ph:
        eb_mac = [mres[i].get("e_b") for i, _, _, _ in mac_rows]
        mac_b = sum(eb_mac) if (have_mac and all(x is not None for x in eb_mac)) else None
        rows.append(("Weight load (Ascon decrypt + tag)", f"{ph['B'][4] * 1e9:.2f} nJ digital"
                     + (f" + {mac_b * 1e9:.2f} nJ macros (Spectre)" if mac_b is not None else "")
                     + f", {ph['B'][3] / 1000:.2f} us at {1000 / per:.0f} MHz"))
    rows.append(("Security logic area", f"{CHIP['sec_um2']:.0f} um2 = {100 * CHIP['sec_um2'] / CHIP['stdcell_um2']:.1f}% of "
                                        f"the standard-cell area"))
    if sec_k2:
        rows.append(("Security logic power share", f"{100 * ph['C'][5][sec_k2] / ec:.1f}% of the digital energy in compute"))
    w("PPA table")
    for k, v in rows:
        w(f"  {k:<36}{v}")
    w("")
    w("Notes: peak numbers assume back-to-back jobs at the plane spacing measured inside a job (serial I/O not "
      "counted); digital energy per cycle from the compute phase of the test (power is flat, clock tree dominated); "
      "macro energy from Spectre (TT models, schematic netlist, no layout parasitics) driven by the gate-level pin "
      "activity from 1 us before key_valid through job 1, so the macros hold the real weights and activations; "
      "energy per plane counted over job 1 only; frequency and area from the layout and APR v8.")
    # ---- per block ----
    BLK_FN = {"u_dc": "digital control: SPI, CSR, input / output buffers, AGU, post-processing",
              "u_ci": "07 CIM interface", "u_pctrl": "08 memory periphery control", "u_ccu": "11 CCU (adder tree + accumulator)",
              "u_sec": "PUF + Ascon (key, weight decryption, tag)", "top": "clock tree, reset / scan synchronizers",
              "u_ws": "Weight SRAM 32 x 16 + periphery", "u_dagm": "DAMEM 16 x 16 + Group MUX + periphery",
              "u_dm": "DOMEM 16 x 16 + periphery"}
    barea, bsub = {}, []
    bfile = os.path.join(flow, "apr", "RPT", "block_area.txt")
    if os.path.isfile(bfile):
        for line in open(bfile, errors="replace"):
            m = re.match(r"^(\w+)\s+(macro|std)\s+(\d+)\s+([\d.]+)", line)
            if m:
                barea[m.group(1)] = float(m.group(4))
            m = re.match(r"^\s+(\w+)\s+(\S+(?: \S+)?)\s+(\d+)\s+([\d.]+)\s+([\d.]+)\s*$", line)
            if m and not m.group(2).startswith("("):
                bsub.append((m.group(1), m.group(2), float(m.group(4)), float(m.group(5))))
    if not barea:
        barea = {"u_sec": CHIP["sec_um2"], "u_ccu": CHIP["ccu_um2"]}
        for k, v in CHIP["macro_um"].items():
            barea[{"ws_macro": "u_ws", "da_macro": "u_dagm", "dm_macro": "u_dm"}[k]] = v[0] * v[1]
    std_tot = sum(v for k, v in barea.items() if k not in MACRO_INST) or CHIP["stdcell_um2"]
    slack, clkper = {}, None
    stxt = open(os.path.join(work, "blk_slack.txt"), errors="replace").read() if os.path.isfile(os.path.join(work, "blk_slack.txt")) else ""
    for m in re.finditer(r"^BLKSLACK\s+(\S+)\s+(" + NUM + r")\s+(\S+)\s+(\S+)", stxt, re.M):
        slack[m.group(1)] = (float(m.group(2)), m.group(3), m.group(4))
    m = re.search(r"^CLKPER\s+\S+\s+(" + NUM + ")", stxt, re.M)
    clkper = float(m.group(1)) if m else None
    keymap = {TOP_LEVEL: "top"}
    t_c_s = ph["C"][3] * 1e-9
    brow = []
    for k in sorted(bl, key=lambda k: -ph["C"][5][k]):
        b = keymap.get(k, k)
        e_c = ph["C"][5][k]
        brow.append((b, BLK_FN.get(b, mod.get(k, "")), barea.get(b), e_c / t_c_s, e_dig * e_c / ec,
                     ph["A"][5][k] if "A" in ph else None, ph["B"][5][k] if "B" in ph else None, slack.get(b)))
    for i, c, e_i, pl in mac_rows:
        brow.append((i, BLK_FN.get(i, c), barea.get(i), None, e_i, None, mres[i].get("e_b"), None))
    w("")
    fmax_of = lambda b, sl: (1000 / (clkper - sl[0]) if (sl and clkper and clkper - sl[0] > 0 and b != "top") else None)
    w(f"Per block (power in the compute phase at {1000 / per:.0f} MHz; energy per plane at {a.freq:.0f} MHz peak; "
      f"boot + key and weight load: digital from the gate sim, macros from Spectre; TT register-to-register setup slack "
      f"at the SDC clock{f' {clkper:g} ns' if clkper else ''} from PrimePower with SPEF, no SI, so fmax here is a little "
      f"higher than the signoff number in the table above)")
    w(f"  {'block':<8}{'area um2':>10}{'% std':>7}{'P comp uW':>11}{'E/plane pJ':>12}{'boot+key nJ':>13}{'w-load nJ':>11}"
      f"{'slack ns':>10}{'fmax MHz':>10}  function")
    for b, fn, ar, pc, ep, ea, eb, sl in brow:
        pct = f"{100 * ar / std_tot:6.1f}" if (ar and b not in MACRO_INST) else "     -"
        fm = f"{fmax_of(b, sl):10.0f}" if fmax_of(b, sl) else f"{'-':>10}"
        w(f"  {b:<8}{(f'{ar:10.1f}' if ar else f'{chr(45):>10}')}{pct:>7}{(f'{pc * 1e6:11.1f}' if pc is not None else f'{chr(45):>11}')}"
          f"{ep * 1e12:12.3f}{(f'{ea * 1e9:13.3f}' if ea is not None else f'{chr(45):>13}')}"
          f"{(f'{eb * 1e9:11.3f}' if eb is not None else f'{chr(45):>11}')}{(f'{sl[0]:10.3f}' if sl else f'{chr(45):>10}')}{fm}  {fn}")
    for b, sl in sorted(slack.items()):
        w(f"  worst register-to-register path into {b}: {sl[2]} -> {sl[1]} (slack {sl[0]:.3f} ns)")
    if "top" in slack:
        w("  top level: only the reset / scan synchronizer flops end there, so no fmax is given for it")
    if bsub:
        w("  sub-blocks (area from APR; their energy per phase is in the 'Inside ...' lists above):")
        for blk, sub, ar, pc_ in bsub:
            w(f"    {blk:<8}{sub:<26}{ar:10.1f} um2 ({pc_:.1f}% of {blk})")
    with open(os.path.join(work, "ppa_blocks.csv"), "w") as f:
        f.write("block,function,area_um2,power_compute_uW,energy_per_plane_pJ,boot_key_nJ,weight_load_nJ,tt_slack_ns,tt_fmax_MHz,worst_path\n")
        for b, fn, ar, pc, ep, ea, eb, sl in brow:
            fm = fmax_of(b, sl) or ""
            f.write(f"{b},\"{fn}\",{ar or ''},{pc * 1e6 if pc is not None else ''},{ep * 1e12:.4f},"
                    f"{ea * 1e9 if ea is not None else ''},{eb * 1e9 if eb is not None else ''},{sl[0] if sl else ''},{fm},"
                    f"\"{(sl[2] + ' -> ' + sl[1]) if sl else ''}\"\n")
    with open(os.path.join(work, "ppa_table.csv"), "w") as f:
        f.write("metric,value\n")
        for k, v in rows:
            f.write(f"\"{k}\",\"{v}\"\n")
    with open(os.path.join(work, "ppa_table.md"), "w") as f:
        f.write(f"# Chip PPA ({stamp})\n\n| Metric | This chip |\n|---|---|\n")
        for k, v in rows:
            f.write(f"| {k} | {v} |\n")
        f.write("\n| Energy per plane | pJ |\n|---|---|\n")
        f.write(f"| Digital logic | {e_dig * 1e12:.3f} |\n")
        for i, c, e_i, _ in mac_rows:
            f.write(f"| {MACRO_NAME[c]} ({c}) | {e_i * 1e12:.3f} |\n")
        f.write(f"| Total | {e_plane * 1e12:.3f} |\n")
        f.write("\n| Block | Function | Area (um2) | Power in compute (uW) | Energy per plane (pJ) | Boot + key (nJ) | "
                "Weight load (nJ) | TT slack (ns) | TT fmax (MHz) |\n|---|---|---|---|---|---|---|---|---|\n")
        for b, fn, ar, pc, ep, ea, eb, sl in brow:
            fm = f"{fmax_of(b, sl):.0f}" if fmax_of(b, sl) else "-"
            f.write(f"| {b} | {fn} | {f'{ar:.1f}' if ar else '-'} | {f'{pc * 1e6:.1f}' if pc is not None else '-'} | "
                    f"{ep * 1e12:.3f} | {f'{ea * 1e9:.3f}' if ea is not None else '-'} | {f'{eb * 1e9:.3f}' if eb is not None else '-'} | "
                    f"{f'{sl[0]:.3f}' if sl else '-'} | {fm} |\n")
    summary = "\n".join(out)
    open(os.path.join(work, "summary.txt"), "w").write(summary + "\n")
    with open(os.path.join(work, "phase_energy.csv"), "w") as f:
        f.write("phase,start_us,end_us,time_us,avg_power_uW,energy_nJ\n")
        for x, t0, t1, dt, de, _ in phases:
            f.write(f"\"{names[x]}\",{t0 / 1000:.3f},{t1 / 1000:.3f},{dt / 1000:.3f},{de / (dt * 1e-9) * 1e6:.2f},{de * 1e9:.4f}\n")
    with open(os.path.join(work, "block_energy_nJ.csv"), "w") as f:
        f.write("block," + ",".join(f"\"{names[x]}\"" for x in labs) + "\n")
        for k in bl:
            f.write(f"\"{k}\"," + ",".join(f"{p[5][k] * 1e9:.4f}" for p in phases) + "\n")
    os.makedirs(keep, exist_ok=True)
    for f in (["summary.txt", "phase_energy.csv", "block_energy_nJ.csv", "rtl_md5.txt", "gate_saif.do", "rtl_phase.do",
               "pp.tcl", "pp.log", "dc_pwr.tcl", "dc.log", "ppa_table.csv", "ppa_table.md", "da_macro_model.v",
               "ppa_blocks.csv", "blk_slack.txt"]
              + [f"{x}_{y}" for x in labs for y in ("total.rpt", "hier.rpt", "annot.rpt", "blk.txt", "cells.txt", "cell.rpt")]):
        if os.path.isfile(os.path.join(work, f)):
            shutil.copy(os.path.join(work, f), keep)
    with open(os.path.join(work, "gate_vsim.log"), errors="replace") as src, open(os.path.join(keep, "gate_vsim_tail.log"), "w") as dst:
        dst.writelines(src.readlines()[-200:])
    for i, m in (mres or {}).items():
        d = os.path.join(work, "spectre_" + m["cell"])
        for fn in (m["cell"] + ".scs", "spectre.log"):
            if os.path.isfile(os.path.join(d, fn)):
                src_f, dst_f = os.path.join(d, fn), os.path.join(keep, m["cell"] + "_" + fn)
                with open(src_f, errors="replace") as fi, open(dst_f, "w") as fo:
                    fo.writelines(fi.readlines()[-300:] if fn.endswith(".log") else fi.readlines())
    tgz = f"/tmp/{user}/ppa_v8_{os.path.basename(keep)}.tgz"
    subprocess.run(["tar", "czf", tgz, "-C", os.path.dirname(keep), os.path.basename(keep)],
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    step_done(s, f"results copied to {keep}")
    print("\n" + summary)
    print(f"\nTotal time {fmt(time.time() - T0)}.  Results: {keep}  (work files stay in {work})")
    print(f"Packed for the Mac: {tgz}")


if __name__ == "__main__":
    main()
