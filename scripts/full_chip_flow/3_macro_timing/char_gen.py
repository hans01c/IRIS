#!/usr/bin/env python3
"""char_gen.py -- step 2 of the macro characterization (run in the terminal, after char_netlist.ocn).

Reads the 3 macro netlists made by char_netlist.ocn (exact net names), the standard-cell .lib
header (slew thresholds, units), and writes into the work folder /tmp/<user>_char:
  stim_<macro>_<corner>_s<i>.scs   Spectre stimulus for one run: supply, a PWL source on every
                                   input pin, output loads, save statements
  char_plan.json                   what each run measures (read by make_lib.py)
and into this folder:
  char_test.ocn                    step 3a, run in the CIW: one run per macro (tc, 0.08 ns), results
                                   printed in the CIW and in char_test.csv -- a quick check first
  char_run.ocn                     step 3b, run in the CIW: every run + every measurement -> CSV
Models: each run uses the model list ADE gives a new session (the PDK default, the same list as in
the ADE netlists: crn65gplus_2d5_lk_v1d0.scs, section tt plus the tt_* device sections) and
only swaps the core-device section tt for the corner section (ss / tt / ff).

Runs: 3 macros x 3 corners (wc SS 0.9 V 125 C, tc TT 1.0 V 25 C, bc FF 1.1 V 0 C, as the
tcbn65gplus libraries) x 3 input transitions. In one run four output bits carry the four
load values, so a run gives a whole row of the delay table.
Usage: python3 char_gen.py [--root /tmp/<user>_char] [--model <spectre model file>]
"""
import argparse
import getpass
import glob
import json
import os
import re
import sys

LIBDIR = ("/nfs/vrg/cmc/cmc/kits/tsmc_65nm_libs/OA_libs/tcbn65gplus/tcbn65gplus_200a/TSMCHOME/digital/"
          "Front_End/timing_power_noise/NLDM/tcbn65gplus_140b")
MODEL = ("/nfs/vrg/cmc/cmc/kits/tsmc_65nm/CRN65GP-OA/TN65CMSP018K3_V1.0C/models/spectre/"
         "crn65gplus_2d5_lk_v1d0.scs")
CORNERS = [  # name, model section, V, T, std-cell library used for the header
    ("wc", "ss", 0.9, 125.0, "tcbn65gpluswc.lib"),
    ("tc", "tt", 1.0, 25.0, "tcbn65gplustc.lib"),
    ("bc", "ff", 1.1, 0.0, "tcbn65gplusbc.lib"),
]
SLEWS = [0.02, 0.08, 0.20]          # ns, table index_1 (input transition, library definition)
LOADS = [0.002, 0.008, 0.020, 0.050]  # pF, table index_2
TEST_CORNER, TEST_SLEW = "tc", 1     # the run per macro in char_test.ocn
LOAD_MIN = 0.002                      # pF on every other output
TR0 = 0.05                            # ns, ramp of the set-up edges (not measured)
CAP_RAMP = 0.10                       # ns, ramp used for the pin-capacitance windows

MACROS = {
    "ws_macro": {
        "inputs": [("m_wdata", 16), ("ws_wl", 32), ("ws_pre", 0), ("ws_sae", 0), ("ws_wdrv_en", 0),
                   ("ws_fbcut", 32), ("puf_eval", 0)],
        "outputs": [("ws_sensed", 16)],
        "init": {"m_wdata": 0x5555},
        # write row 0, precharge, read row 0, then the measured sense-enable edges
        "events": [(2, "ws_wdrv_en", 1), (3, "ws_wl<0>", 1), (8, "ws_wl<0>", 0), (9, "ws_wdrv_en", 0),
                   (10, "ws_pre", 1), (15, "ws_pre", 0), (20, "ws_wl<0>", 1),
                   (25, "ws_sae", 1, "S"), (35, "ws_sae", 0, "S"), (36, "ws_wl<0>", 0)],
        "loaded": ["ws_sensed<0>", "ws_sensed<2>", "ws_sensed<4>", "ws_sensed<6>"],
        "arcs": [  # related pin, its edge time, output edge, window end, timing sense, liberty table
            {"rel": "ws_sae", "t": 25, "out_dir": "rise", "end": 34.9, "sense": "positive_unate", "table": "rise"},
            {"rel": "ws_sae", "t": 35, "out_dir": "fall", "end": 39.9, "sense": "positive_unate", "table": "fall"},
        ],
        "checks": [("ws_sensed<0>", 30, "high", "read of a 1"), ("ws_sensed<1>", 30, "low", "read of a 0")],
        "caps": [("m_wdata<1>", 40), ("ws_wl<1>", 42), ("ws_fbcut<1>", 44), ("ws_pre", 46),
                 ("ws_sae", 48), ("ws_wdrv_en", 50), ("puf_eval", 52)],
        "leak": (56, 59.5), "stop": 60,
    },
    "dagm_macro": {
        "inputs": [("m_wdata", 16), ("da_wwl", 16), ("da_wdrv_en", 0), ("weight_lines", 16), ("grp_sel", 0)],
        "outputs": [("ccu_in", 128)],
        "init": {"m_wdata": 0x00FF},
        # write row 0 = 0x00FF; weight line 0 on/off (grp_sel = 0 picks the 1s); then grp_sel on/off
        "events": [(2, "da_wdrv_en", 1), (3, "da_wwl<0>", 1), (8, "da_wwl<0>", 0), (9, "da_wdrv_en", 0),
                   (12, "weight_lines<0>", 1, "S"), (18, "weight_lines<0>", 0, "S"),
                   (22, "weight_lines<0>", 1), (26, "grp_sel", 1, "S"), (32, "grp_sel", 0, "S"),
                   (46, "weight_lines<0>", 0)],
        "loaded": ["ccu_in<0>", "ccu_in<2>", "ccu_in<4>", "ccu_in<6>"],
        "arcs": [
            {"rel": "weight_lines", "t": 12, "out_dir": "fall", "end": 17.9, "sense": "negative_unate", "table": "fall"},
            {"rel": "weight_lines", "t": 18, "out_dir": "rise", "end": 21.9, "sense": "negative_unate", "table": "rise"},
            {"rel": "grp_sel", "t": 26, "out_dir": "rise", "end": 31.9, "sense": "non_unate", "table": "rise"},
            {"rel": "grp_sel", "t": 32, "out_dir": "fall", "end": 35.9, "sense": "non_unate", "table": "fall"},
        ],
        "checks": [("ccu_in<0>", 15, "low", "row 0 bit 0 = NOT(1 AND 1)"),
                   ("ccu_in<8>", 15, "high", "row 1 has weight line 0")],
        "caps": [("m_wdata<8>", 36), ("da_wwl<1>", 38), ("da_wdrv_en", 40), ("weight_lines<1>", 42),
                 ("grp_sel", 44)],
        "leak": (48, 51.5), "stop": 52,
    },
    "dm_macro": {
        "inputs": [("m_wdata", 16), ("dm_wwl", 16), ("dm_rwl", 16), ("dm_pre", 0), ("dm_sae", 0),
                   ("dm_wdrv_en", 0)],
        "outputs": [("dm_sensed", 16)],
        "init": {"m_wdata": 0x5555},
        "events": [(2, "dm_wdrv_en", 1), (3, "dm_wwl<0>", 1), (8, "dm_wwl<0>", 0), (9, "dm_wdrv_en", 0),
                   (10, "dm_pre", 1), (15, "dm_pre", 0), (20, "dm_rwl<0>", 1),
                   (25, "dm_sae", 1, "S"), (35, "dm_sae", 0, "S"), (36, "dm_rwl<0>", 0)],
        "loaded": ["dm_sensed<0>", "dm_sensed<2>", "dm_sensed<4>", "dm_sensed<6>"],
        "arcs": [
            {"rel": "dm_sae", "t": 25, "out_dir": "rise", "end": 34.9, "sense": "positive_unate", "table": "rise"},
            {"rel": "dm_sae", "t": 35, "out_dir": "fall", "end": 39.9, "sense": "positive_unate", "table": "fall"},
        ],
        "checks": [("dm_sensed<0>", 30, "high", "read of a 1"), ("dm_sensed<1>", 30, "low", "read of a 0")],
        "caps": [("m_wdata<1>", 40), ("dm_wwl<1>", 42), ("dm_rwl<1>", 44), ("dm_pre", 46), ("dm_sae", 48),
                 ("dm_wdrv_en", 50)],
        "leak": (54, 57.5), "stop": 58,
    },
}


def lib_header(path):
    """Units and thresholds from the library-level part of a standard-cell .lib (everything before
    the first cell; comments removed; a value ends at ';' or at the end of its line -- the
    tcbn65gplus headers write the thresholds without ';' and after the wire-load tables)."""
    lines = []
    with open(path, errors="replace") as f:
        for line in f:
            if re.match(r"\s*cell\s*\(", line):
                break
            lines.append(line)
    text = re.sub(r"/\*.*?\*/", " ", "".join(lines), flags=re.S)
    def raw(key):
        m = re.search(r"^\s*" + key + r"\s*:\s*([^;\n]*?)\s*;?\s*$", text, flags=re.M)
        return m.group(1).strip().strip('"') if m else None
    def num(key, default):
        v = raw(key)
        try:
            return float(v)
        except (TypeError, ValueError):
            return default
    def s(key, default):
        return raw(key) or default
    cap = re.search(r"capacitive_load_unit\s*\(\s*([\d.]+)\s*,\s*(\w+)\s*\)", text)
    return {
        "slew_lo": num("slew_lower_threshold_pct_rise", 30.0) / 100.0,
        "slew_hi": num("slew_upper_threshold_pct_rise", 70.0) / 100.0,
        "derate": num("slew_derate_from_library", 1.0),
        "in_th": num("input_threshold_pct_rise", 50.0) / 100.0,
        "out_th": num("output_threshold_pct_rise", 50.0) / 100.0,
        "time_unit": s("time_unit", "1ns"),
        "voltage_unit": s("voltage_unit", "1V"),
        "current_unit": s("current_unit", "1mA"),
        "pulling_resistance_unit": s("pulling_resistance_unit", "1kohm"),
        "leakage_power_unit": s("leakage_power_unit", "1nW"),
        "cap_unit": (float(cap.group(1)), cap.group(2)) if cap else (1.0, "pf"),
        "default_max_transition": num("default_max_transition", 0.5),
        "nom_process": num("nom_process", 1.0),
        "nom_voltage": num("nom_voltage", 1.0),
        "nom_temperature": num("nom_temperature", 25.0),
        "header_text_lines": len(lines),
    }


def find_netlist(root, macro):
    """The newest input.scs ADE wrote for this macro: under the work folder, or in the default ADE
    project folder ~/simulation/<macro>/spectre/schematic/netlist (where createNetlist puts it)."""
    pats = [os.path.join(root, "**", macro, "spectre", "schematic", "netlist", "input.scs"),
            os.path.join(root, f"netlist_{macro}", "**", "input.scs"),
            os.path.join(os.path.expanduser("~"), "simulation", macro, "spectre", "schematic", "netlist", "input.scs")]
    cands = []
    for p in pats:
        cands += [c for c in glob.glob(p, recursive=True) if os.path.isfile(c)]
    if not cands:
        sys.exit(f"no netlist (input.scs) for {macro}: run char_netlist.ocn in the CIW first")
    return max(cands, key=os.path.getmtime)


def name_map(netlist_text):
    """Every net token in the netlist, unescaped -> as written."""
    out = {}
    for m in re.finditer(r"^\s*global\s+(.*)$", netlist_text, flags=re.M):
        for t in m.group(1).split():
            out.setdefault(t.replace("\\", ""), t)
    for m in re.finditer(r"\(([^()]*)\)", netlist_text):   # the spelling used in node lists wins
        for t in m.group(1).split():
            if t != "\\":
                out[t.replace("\\", "")] = t
    return out


def bits(name, width):
    return [name] if width == 0 else [f"{name}<{i}>" for i in range(width)]


def ident(name):
    return re.sub(r"[^A-Za-z0-9_]", "_", name).strip("_")


SPECTRE_PRIMITIVES = {"vsource", "isource", "capacitor", "resistor", "inductor", "vcvs", "vccs",
                      "ccvs", "cccs", "diode", "switch", "port", "iprobe", "mutual_inductor"}
CORE_DEVICES = re.compile(r"^[np]ch(_lvt|_hvt)?(_mac)?$")


def used_models(text):
    """Model / subcircuit names the netlist instances use that the netlist does not define."""
    defined = set(re.findall(r"^\s*(?:inline\s+)?subckt\s+(\S+)", text, flags=re.M))
    used = set()
    for m in re.finditer(r"^\s*[A-Za-z_]\S*\s+\(([^()]*)\)[ \t]*(?:\\[ \t]*\n\s*)?([A-Za-z_]\S*)", text, flags=re.M):
        used.add(m.group(2))
    return sorted(u for u in used if u not in defined and u not in SPECTRE_PRIMITIVES)


def model_library(path):
    """Sections of the Spectre model library: name -> (names defined directly, sections it includes
    from the same file, other files it includes). None if the file cannot be read."""
    try:
        lines = open(path, errors="replace").read().splitlines()
    except OSError:
        return None
    me = os.path.basename(path)
    secs, cur = {}, None
    for ln in lines:
        m = re.match(r"\s*section\s+(\w+)", ln)
        if m:
            cur = m.group(1)
            secs.setdefault(cur, (set(), [], []))
            continue
        if re.match(r"\s*endsection\b", ln):
            cur = None
            continue
        if cur is None:
            continue
        m = re.match(r"\s*(?:inline\s+)?subckt\s+(\w+)", ln) or re.match(r"\s*model\s+([\w.]+)", ln)
        if m:
            secs[cur][0].add(re.sub(r"\.\d+$", "", m.group(1)))
            continue
        m = re.match(r'\s*include\s+"([^"]+)"(?:\s+section\s*=\s*(\w+))?', ln)
        if m:
            if os.path.basename(m.group(1)) == me and m.group(2):
                secs[cur][1].append(m.group(2))
            else:
                secs[cur][2].append(os.path.basename(m.group(1)))
    return secs


def section_defines(lib, sec, seen=None):
    """Names a section defines, following its includes inside the same file."""
    seen = seen if seen is not None else set()
    if sec in seen or sec not in lib:
        return set(), []
    seen.add(sec)
    names, others = set(lib[sec][0]), list(lib[sec][2])
    for sub in lib[sec][1]:
        n, o = section_defines(lib, sub, seen)
        names |= n
        others += o
    return names, others


def pwl(points):
    return "[" + " ".join(f"{t:.6g}n {v:.6g}" for t, v in points) + "]"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=f"/tmp/{getpass.getuser()}_char")
    ap.add_argument("--libdir", default=LIBDIR)
    ap.add_argument("--model", default=MODEL, help="Spectre model library file")
    a = ap.parse_args()
    hdr = lib_header(os.path.join(a.libdir, "tcbn65gplustc.lib"))
    span = hdr["slew_hi"] - hdr["slew_lo"]
    plan = {"root": a.root, "slews": SLEWS, "loads": LOADS, "load_min": LOAD_MIN, "hdr": hdr,
            "corners": [{"name": c[0], "section": c[1], "vdd": c[2], "temp": c[3], "stdlib": c[4]} for c in CORNERS],
            "macros": {}, "runs": []}
    report = [f"std-cell thresholds: slew {hdr['slew_lo']:.2f}-{hdr['slew_hi']:.2f}, derate {hdr['derate']}, "
              f"delay {hdr['in_th']:.2f}/{hdr['out_th']:.2f}; units {hdr['time_unit']} {hdr['cap_unit']} "
              f"{hdr['leakage_power_unit']}"]
    lib = model_library(a.model)
    if lib is None:
        sys.exit(f"cannot read the model file {a.model}")
    lost = [c[1] for c in CORNERS if c[1] not in lib]
    if lost:
        sys.exit(f"model sections {lost} are not in {a.model} (found: {sorted(lib)[:40]})")
    report.append(f"model file {a.model}: sections {', '.join(c[1] for c in CORNERS)} found "
                  f"({len(lib)} sections in the file)")
    sec_names = {c[1]: section_defines(lib, c[1]) for c in CORNERS}
    ocn = [";; char_run.ocn -- step 3: every characterization run and measurement (generated by char_gen.py).",
           ";; Run in the CIW:  load(\"~/CRN65GP/pd_char/char_run.ocn\")   (about 20-30 minutes, the CIW is busy)",
           f"charCsv = \"{a.root}/char_results.csv\"",
           "charOldProj = envGetVal(\"asimenv.startup\" \"projectDir\")",
           f"envSetVal(\"asimenv.startup\" \"projectDir\" 'string \"{a.root}\")",
           "charPort = outfile(charCsv \"w\")",
           "fprintf(charPort \"macro,corner,slew,kind,pin,related,dir,value\\n\")",
           "procedure(charW(m c s k p r d v) fprintf(charPort \"%s,%s,%d,%s,%s,%s,%s,%L\\n\" m c s k p r d v))",
           "procedure(charX(net t1 t2 lev dir) let((w) w = clip(VT(net) t1 t2) when(w cross(w lev 1 dir))))",
           "procedure(charI(src t1 t2) let((w) w = getData(strcat(src \":p\") ?result 'tran) when(w clip(w t1 t2))))",
           f"charModelPath = \"{a.model}\"",
           ";; the model list a new ADE session gets (PDK default); every run swaps only section tt",
           "simulator('spectre)",
           "design(\"AL_top\" \"ws_macro\" \"schematic\")",
           "charDefModels = modelFile()",
           "charHasTT = nil",
           "foreach(m charDefModels when(and(listp(m) equal(cadr(m) \"tt\")) charHasTT = t))",
           "printf(\"CHAR: the session model list has %d entries, section tt %s\\n\" length(charDefModels) "
           "if(charHasTT \"found\" \"NOT found (each run will use only the corner section)\"))",
           "procedure(charCorner(sec) let((new)",
           "  new = if(charHasTT then foreach(mapcar m charDefModels "
           "if(and(listp(m) equal(cadr(m) \"tt\")) list(car(m) sec) m)) else list(list(charModelPath sec)))",
           "  apply('modelFile new)",
           "  printf(\"CHAR: models = %d entries, core section %s\\n\" length(new) sec)))",
           ""]
    tst = [x for x in ocn]
    tst[0] = ";; char_test.ocn -- step 3a: one run per macro (tc, 0.08 ns input transition), generated by char_gen.py."
    tst[1] = ";; Run in the CIW:  load(\"~/CRN65GP/pd_char/char_test.ocn\")   (about 1-2 minutes); every value is printed"
    tst[2] = f"charCsv = \"{a.root}/char_test.csv\""
    tst[7] = ("procedure(charW(m c s k p r d v) fprintf(charPort \"%s,%s,%d,%s,%s,%s,%s,%L\\n\" m c s k p r d v) "
              "printf(\"CHAR TEST: %s %s %s %s %s = %L\\n\" m k p r d v))")
    for macro, spec in MACROS.items():
        nl = find_netlist(a.root, macro)
        text = open(nl, errors="replace").read()
        nm = name_map(text)
        missing_in, found = [], {}
        ins = [b for (n, w) in spec["inputs"] for b in bits(n, w)]
        outs = [b for (n, w) in spec["outputs"] for b in bits(n, w)]
        for b in ins + outs:
            if b in nm:
                found[b] = nm[b]
            else:
                missing_in.append(b)
        models = used_models(text)
        odd = [x for x in models if not CORE_DEVICES.match(x)]
        report.append(f"{macro}: devices used {models}" +
                      (f"  WARNING: not core 1.0 V devices, may need another model section: {odd}" if odd else ""))
        for c in CORNERS:
            names, others = sec_names[c[1]]
            miss = [x for x in models if x not in names]
            if miss:
                report.append(f"  NOTE: section {c[1]} does not define {miss} directly"
                              + (f" (it also includes {sorted(set(others))})" if others else ""))
        vdd_tok = nm.get("VDD!")
        gnd_tok = nm.get("gnd!")
        if not vdd_tok:
            sys.exit(f"{macro}: VDD! not found in {nl}")
        report.append(f"{macro}: netlist {nl}; {len(found)} of {len(ins)+len(outs)} pin nets found; "
                      f"not in the netlist (not connected inside): {missing_in or 'none'}; "
                      f"gnd! {'is a net' if gnd_tok else 'is node 0'}")
        bad = [b for b in missing_in if b != "puf_eval"]
        if bad:
            sys.exit(f"{macro}: pin nets missing from the netlist: {bad}")
        plan["macros"][macro] = {"inputs": spec["inputs"], "outputs": spec["outputs"], "arcs": spec["arcs"],
                                 "caps": [c for c in spec["caps"] if c[0] in found], "loaded": spec["loaded"],
                                 "checks": spec["checks"], "not_connected": missing_in}
        for (cname, section, vdd, temp, _) in CORNERS:
            for si, slew in enumerate(SLEWS):
                tr = slew * hdr["derate"] / span       # full-swing ramp time for this library transition
                # waveforms
                wav = {b: [(0.0, 0.0)] for b in ins}
                for name, val in spec["init"].items():
                    for i in range(16):
                        b = f"{name}<{i}>"
                        if b in wav and (val >> i) & 1:
                            wav[b] = [(0.0, vdd)]
                for ev in spec["events"]:
                    t, pin, val = ev[0], ev[1], ev[2]
                    r = tr if len(ev) > 3 and ev[3] == "S" else TR0
                    prev = wav[pin][-1][1]
                    wav[pin] += [(t, prev), (t + r, val * vdd)]
                for pin, t in spec["caps"]:
                    if pin not in found:
                        continue
                    prev = wav[pin][-1][1]
                    hi = vdd if prev < vdd / 2 else 0.0
                    wav[pin] += [(t, prev), (t + CAP_RAMP, hi), (t + 1.0, hi), (t + 1.0 + CAP_RAMP, prev)]
                lines = [f"// {macro} {cname} slew {slew} ns (ramp {tr:.4f} ns), generated by char_gen.py",
                         "simulator lang=spectre",
                         f"V_VDD ({vdd_tok} 0) vsource dc={vdd}"]
                if gnd_tok:
                    lines.append(f"V_GND ({gnd_tok} 0) vsource dc=0")
                for b in ins:
                    if b not in found:
                        continue
                    w = wav[b]
                    if len(w) == 1:
                        lines.append(f"V_{ident(b)} ({found[b]} 0) vsource dc={w[0][1]}")
                    else:
                        lines.append(f"V_{ident(b)} ({found[b]} 0) vsource type=pwl wave={pwl(w)}")
                for b in outs:
                    c = LOADS[spec["loaded"].index(b)] if b in spec["loaded"] else LOAD_MIN
                    lines.append(f"C_{ident(b)} ({found[b]} 0) capacitor c={c}p")
                saves = ["V_VDD:p"] + [f"V_{ident(p)}:p" for p, _ in spec["caps"] if p in found]
                nets = sorted({found[b] for b in spec["loaded"]} |
                              {found[c[0]] for c in spec["checks"]} |
                              {found[x["rel"] if x["rel"] in found else x["rel"] + "<0>"] for x in spec["arcs"]})
                lines.append("save " + " ".join(saves + nets))
                stim = os.path.join(a.root, f"stim_{macro}_{cname}_s{si}.scs")
                open(stim, "w").write("\n".join(lines) + "\n")
                res = os.path.join(a.root, f"run_{macro}_{cname}_s{si}")
                plan["runs"].append({"macro": macro, "corner": cname, "slew": si, "stim": stim, "tr": tr})
                # OCEAN run + measurements
                blk = [f";; ---- {macro} {cname} slew {si}",
                        "simulator('spectre)",
                        f"design(\"AL_top\" \"{macro}\" \"schematic\")",
                        f"resultsDir(\"{res}\")",
                        f"charCorner(\"{section}\")",
                        f"definitionFile(\"{stim}\")",
                        f"temp({temp})",
                        "saveOption('save \"selected\")",
                        f"analysis('tran ?stop \"{spec['stop']}n\" ?errpreset \"moderate\")",
                        f"printf(\"CHAR: running {macro} {cname} slew {si}\\n\")",
                        "if(run() then",
                        "selectResult('tran)"]
                lo, hi_, th = hdr["slew_lo"] * vdd, hdr["slew_hi"] * vdd, hdr["out_th"] * vdd
                for arc in spec["arcs"]:
                    t0 = arc["t"]
                    tin = t0 + tr * hdr["in_th"]
                    d = "rising" if arc["out_dir"] == "rise" else "falling"
                    rel = arc["rel"]
                    for b in spec["loaded"]:
                        net = "/" + b
                        blk += [f"charW(\"{macro}\" \"{cname}\" {si} \"delay\" \"{b}\" \"{rel}\" \"{arc['out_dir']}\" "
                                f"let((x) x = charX(\"{net}\" {t0}e-9 {arc['end']}e-9 {th} \"{d}\") when(x times(difference(x {tin}e-9) 1e9))))",
                                f"charW(\"{macro}\" \"{cname}\" {si} \"trans\" \"{b}\" \"{rel}\" \"{arc['out_dir']}\" "
                                f"let((a1 a2) a1 = charX(\"{net}\" {t0}e-9 {arc['end']}e-9 {lo if d == 'rising' else hi_} \"{d}\") "
                                f"a2 = charX(\"{net}\" {t0}e-9 {arc['end']}e-9 {hi_ if d == 'rising' else lo} \"{d}\") "
                                f"when(and(a1 a2) quotient(times(difference(a2 a1) 1e9) {hdr['derate']}))))"]
                for (pin, t, want, why) in spec["checks"]:
                    blk.append(f"charW(\"{macro}\" \"{cname}\" {si} \"check_{want}\" \"{pin}\" \"-\" \"-\" "
                               f"quotient(value(VT(\"/{pin}\") {t}e-9) {vdd}))")
                for (pin, t) in spec["caps"]:
                    if pin not in found:
                        continue
                    src = "V_" + ident(pin)
                    blk.append(f"charW(\"{macro}\" \"{cname}\" {si} \"cap\" \"{pin}\" \"-\" \"-\" "
                               f"let((w) w = charI(\"{src}\" {t - 0.05}e-9 {t + 0.9}e-9) when(w times(quotient(abs(integ(w)) {vdd}) 1e12))))")
                l1, l2 = spec["leak"]
                blk.append(f"charW(\"{macro}\" \"{cname}\" {si} \"leak\" \"VDD\" \"-\" \"-\" "
                           f"let((w) w = charI(\"V_VDD\" {l1}e-9 {l2}e-9) when(w times(abs(average(w)) {vdd} 1e9))))")
                blk += ["else",
                        f"charW(\"{macro}\" \"{cname}\" {si} \"run_failed\" \"-\" \"-\" \"-\" 1)",
                        f"printf(\"CHAR ERROR: {macro} {cname} slew {si} did not run (log: {res}/psf/spectre.out)\\n\"))",
                        ""]
                ocn += blk
                if cname == TEST_CORNER and si == TEST_SLEW:
                    tst += [x.replace(res, os.path.join(a.root, f"run_test_{macro}")) for x in blk]
    tst += ["close(charPort)",
            "when(charOldProj envSetVal(\"asimenv.startup\" \"projectDir\" 'string charOldProj))",
            "printf(\"CHAR TEST: done, results also in %s\\n\" charCsv)"]
    ocn += ["close(charPort)",
            "when(charOldProj envSetVal(\"asimenv.startup\" \"projectDir\" 'string charOldProj))",
            f"printf(\"CHAR: done, results in %s; next, in the terminal: python3 make_lib.py\\n\" charCsv)"]
    open(os.path.join(a.root, "char_plan.json"), "w").write(json.dumps(plan, indent=1))
    here = os.path.dirname(os.path.abspath(__file__))
    open(os.path.join(here, "char_run.ocn"), "w").write("\n".join(ocn) + "\n")
    open(os.path.join(here, "char_test.ocn"), "w").write("\n".join(tst) + "\n")
    report.append(f"{len(plan['runs'])} runs; stimulus files and char_plan.json in {a.root}; char_test.ocn and char_run.ocn in {here}")
    print("\n".join(report))
    open(os.path.join(here, "char_gen_report.txt"), "w").write("\n".join(report) + "\n")


if __name__ == "__main__":
    main()
