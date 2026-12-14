#!/usr/bin/env python3
"""make_lib.py -- step 4 of the macro characterization: OCEAN results -> Liberty (.lib).

Reads <root>/char_results.csv and <root>/char_plan.json (from char_run.ocn / char_gen.py), the
header of the matching tcbn65gplus library for each corner, and ../pd_macros/macros.lef (areas).
Writes, in this folder:
  macros_wc.lib  macros_tc.lib  macros_bc.lib   one library per corner, the 3 macro cells each
  make_lib_report.txt                           every table, the checks, anything missing
Usage: python3 make_lib.py [--root /tmp/<user>_char]

Each cell has: area (from the LEF), leakage, power/ground pins VDD/VSS, input pin capacitance
(one bit measured per bus, used for every bit), and NLDM tables (input transition x output load):
  ws_macro   ws_sae -> ws_sensed[*]            positive_unate
  dagm_macro weight_lines[k] -> ccu_in[8k..8k+7] negative_unate, grp_sel -> ccu_in[*] non_unate
  dm_macro   dm_sae -> dm_sensed[*]            positive_unate
No timing arcs from the write controls (wordlines, write enable, write data, precharge, feedback
cut): periph_ctrl times those by clock phases; the SDC for APR constrains them.
"""
import argparse
import csv
import getpass
import json
import math
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))


def fnum(x):
    try:
        v = float(x)
        return v if math.isfinite(v) else None
    except (TypeError, ValueError):
        return None


HEADER_KEYS = ("delay_model", "time_unit", "voltage_unit", "current_unit", "pulling_resistance_unit",
               "leakage_power_unit", "slew_lower_threshold_pct_rise", "slew_upper_threshold_pct_rise",
               "slew_lower_threshold_pct_fall", "slew_upper_threshold_pct_fall", "slew_derate_from_library",
               "input_threshold_pct_rise", "input_threshold_pct_fall", "output_threshold_pct_rise",
               "output_threshold_pct_fall", "nom_process", "nom_voltage", "nom_temperature")


def std_header(path):
    """Library-level attributes of a std-cell .lib, read from everything before the first cell
    (comments removed; a value ends at ';' or at the end of its line -- the tcbn65gplus headers
    write the thresholds without ';'). Returns (clean attribute lines, values, leakage scale)."""
    lines = []
    with open(path, errors="replace") as f:
        for line in f:
            if re.match(r"\s*cell\s*\(", line):
                break
            lines.append(line)
    text = re.sub(r"/\*.*?\*/", " ", "".join(lines), flags=re.S)
    vals = {}
    for key in HEADER_KEYS:
        m = re.search(r"^\s*" + key + r"\s*:\s*([^;\n]*?)\s*;?\s*$", text, flags=re.M)
        if m:
            vals[key] = m.group(1).strip()
    keep = [f"  {k} : {vals[k]};" for k in HEADER_KEYS if k in vals]
    m = re.search(r"^\s*capacitive_load_unit\s*\(([^)]*)\)", text, flags=re.M)
    if m:
        keep.append(f"  capacitive_load_unit({m.group(1).strip()});")
    oc = re.search(r"^\s*(operating_conditions\s*\([^)]*\)\s*\{[^{}]*\})", text, flags=re.M)
    if oc:
        keep.append("  " + " ".join(oc.group(1).split()))
    m = re.search(r"^\s*default_operating_conditions\s*:\s*([^;\n]*?)\s*;?\s*$", text, flags=re.M)
    if m and oc:
        keep.append(f"  default_operating_conditions : {m.group(1).strip()};")
    leak = re.match(r'"?\s*1\s*([munp]?)W', vals.get("leakage_power_unit", "1nW"))
    scale = {"m": 1e6, "u": 1e3, "n": 1.0, "p": 1e-3}.get(leak.group(1) if leak else "n", 1.0)
    return keep, vals, scale


def lef_areas(path):
    areas = {}
    if os.path.exists(path):
        text = open(path).read()
        for m in re.finditer(r"MACRO\s+(\S+).*?SIZE\s+([\d.]+)\s+BY\s+([\d.]+)", text, flags=re.S):
            areas[m.group(1)] = float(m.group(2)) * float(m.group(3))
    return areas


def table(name, slews, loads, rows):
    vals = ", \\\n          ".join('"' + ", ".join(f"{v:.5f}" for v in r) + '"' for r in rows)
    return (f"        {name}(macro_delay_{len(slews)}x{len(loads)}) {{\n"
            f"          index_1(\"{', '.join(str(s) for s in slews)}\");\n"
            f"          index_2(\"{', '.join(str(l) for l in loads)}\");\n"
            f"          values({vals});\n        }}\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=f"/tmp/{getpass.getuser()}_char")
    ap.add_argument("--lef", default=os.path.join(HERE, "..", "pd_macros", "macros.lef"))
    ap.add_argument("--libdir", default=None, help="override the std-cell .lib folder (testing)")
    a = ap.parse_args()
    plan = json.load(open(os.path.join(a.root, "char_plan.json")))
    rows = list(csv.DictReader(open(os.path.join(a.root, "char_results.csv"))))
    if os.path.getmtime(os.path.join(a.root, "char_plan.json")) > os.path.getmtime(os.path.join(a.root, "char_results.csv")):
        sys.exit("char_plan.json is newer than char_results.csv (char_gen.py was run again after the "
                 "simulations): run char_run.ocn again first, so the results match the plan")
    libdir = a.libdir or ("/nfs/vrg/cmc/cmc/kits/tsmc_65nm_libs/OA_libs/tcbn65gplus/tcbn65gplus_200a/TSMCHOME/"
                          "digital/Front_End/timing_power_noise/NLDM/tcbn65gplus_140b")
    slews, loads = plan["slews"], plan["loads"]
    areas = lef_areas(a.lef)
    rep, problems = [], []

    def get(macro, corner, kind, pin=None, rel=None, d=None, slew=None):
        out = []
        for r in rows:
            if r["macro"] != macro or r["corner"] != corner or r["kind"] != kind:
                continue
            if pin is not None and r["pin"] != pin:
                continue
            if rel is not None and r["related"] != rel:
                continue
            if d is not None and r["dir"] != d:
                continue
            if slew is not None and int(r["slew"]) != slew:
                continue
            out.append(fnum(r["value"]))
        return out

    for r in rows:
        if r["kind"] == "run_failed":
            problems.append(f"run failed: {r['macro']} {r['corner']} slew {r['slew']}")

    for c in plan["corners"]:
        cn, vdd = c["name"], c["vdd"]
        keep, hv, lscale = std_header(os.path.join(libdir, c["stdlib"]))
        nomv = fnum(hv.get("nom_voltage"))
        # Library transition = (time between the slew thresholds) / slew_derate_from_library.
        # char_run.ocn measured the time between the thresholds and divided by the derate that
        # char_gen.py used (plan hdr); the input ramps were made with that same derate. Convert
        # both to this std-cell library's derate so the macro tables mean what its cells mean.
        lib_derate = fnum(hv.get("slew_derate_from_library")) or 1.0
        f_slew = plan["hdr"]["derate"] / lib_derate
        lslews = [round(x * f_slew, 6) for x in slews]
        for k, want in (("slew_lower_threshold_pct_rise", plan["hdr"]["slew_lo"] * 100),
                        ("slew_upper_threshold_pct_rise", plan["hdr"]["slew_hi"] * 100),
                        ("input_threshold_pct_rise", plan["hdr"]["in_th"] * 100),
                        ("output_threshold_pct_rise", plan["hdr"]["out_th"] * 100)):
            got = fnum(hv.get(k))
            if got is None or abs(got - want) > 1e-6:
                problems.append(f"{cn}: {k} is {hv.get(k)} in {c['stdlib']} but {want} was used in characterization")
        if nomv is not None and abs(nomv - vdd) > 1e-6:
            problems.append(f"{cn}: std-cell library nom_voltage {nomv} differs from the corner {vdd}")
        L = [f"library(cim_macros_{cn}) {{", "  /* hard macros of the digital top: ws_macro, dagm_macro, dm_macro;",
             f"     characterized with Spectre on the schematics, corner {cn} ({c['section'].upper()} {vdd} V "
             f"{c['temp']} C), same units and thresholds as {c['stdlib']} */"]
        L += keep
        L += [f"  voltage_map(VDD, {vdd});", "  voltage_map(VSS, 0.0);"]
        for w in (16, 32, 128):
            L.append(f"  type(bus{w}) {{ base_type : array; data_type : bit; bit_width : {w}; "
                     f"bit_from : {w - 1}; bit_to : 0; downto : true; }}")
        L += [f"  lu_table_template(macro_delay_{len(slews)}x{len(loads)}) {{",
              "    variable_1 : input_net_transition;", "    variable_2 : total_output_net_capacitance;",
              f"    index_1(\"{', '.join(str(s) for s in lslews)}\");",
              f"    index_2(\"{', '.join(str(l) for l in loads)}\");", "  }"]
        rep.append(f"==== corner {cn}: {c['section'].upper()} {vdd} V {c['temp']} C")
        rep.append(f"  ({c['stdlib']}: slew thresholds {hv.get('slew_lower_threshold_pct_rise')}-"
                   f"{hv.get('slew_upper_threshold_pct_rise')} %, slew_derate_from_library {lib_derate}; "
                   f"characterized with derate {plan['hdr']['derate']} -> input transition index "
                   f"{lslews} ns, output transitions x {f_slew:g})")
        for macro, m in plan["macros"].items():
            caps = {}
            for pin, _t in m["caps"]:
                v = [x for x in get(macro, cn, "cap", pin=pin) if x is not None]
                caps[pin.split("<")[0]] = sum(v) / len(v) if v else None
            leak = [x for x in get(macro, cn, "leak") if x is not None]
            leak_nw = sum(leak) / len(leak) if leak else None
            for (pin, t, want, why) in m["checks"]:
                vals = [x for x in get(macro, cn, f"check_{want}", pin=pin) if x is not None]
                ok = vals and all((v > 0.8) if want == "high" else (v < 0.2) for v in vals)
                rep.append(f"  {macro} check {pin} {want} ({why}): {'PASS' if ok else 'FAIL'} {vals}")
                if not ok:
                    problems.append(f"{cn} {macro}: check {pin} {want} failed {vals}")
            # tables per (related, dir)
            tabs = {}
            for arc in m["arcs"]:
                for kind in ("delay", "trans"):
                    grid = []
                    for si in range(len(slews)):
                        row = []
                        for b in m["loaded"]:
                            v = get(macro, cn, kind, pin=b, rel=arc["rel"], d=arc["out_dir"], slew=si)
                            row.append(v[0] if v else None)
                        grid.append(row)
                    missing = sum(1 for r in grid for v in r if v is None)
                    if missing:
                        problems.append(f"{cn} {macro} {arc['rel']} {arc['out_dir']} {kind}: {missing} value(s) missing")
                    for r in grid:
                        for j in range(1, len(r)):
                            if r[j] is not None and r[j - 1] is not None and r[j] < r[j - 1] - 1e-4:
                                problems.append(f"{cn} {macro} {arc['rel']} {arc['out_dir']} {kind}: not increasing with load {r}")
                    grid = [[(v if v is not None else float('nan')) * (f_slew if kind == "trans" else 1.0)
                             for v in r] for r in grid]
                    tabs[(arc["rel"], arc["out_dir"], kind)] = (grid, arc["sense"])
                    rep.append(f"  {macro} {arc['rel']} -> out {arc['out_dir']} {kind} (ns), rows = input transition "
                               f"{lslews}, cols = load {loads}:")
                    for r in grid:
                        rep.append("      " + "  ".join(f"{v:8.4f}" for v in r))
            leak_txt = f"{leak_nw:.3f} nW" if leak_nw is not None else "-"
            rep.append(f"  {macro} pin capacitance (pF): " +
                       ", ".join(f"{k} {v:.5f}" if v is not None else f"{k} -" for k, v in caps.items()) +
                       f"; leakage {leak_txt}")
            if leak_nw is None:
                problems.append(f"{cn} {macro}: leakage missing")
            # cell
            area = areas.get(macro)
            if area is None:
                problems.append(f"{macro}: no area (macros.lef not found at {a.lef})")
                area = 0.0
            L += [f"  cell({macro}) {{", f"    area : {area:.3f};", "    dont_touch : true;", "    dont_use : true;",
                  "    is_macro_cell : true;", "    interface_timing : true;"]
            if leak_nw is not None:
                L.append(f"    cell_leakage_power : {leak_nw / lscale:.4f};")
            L += ["    pg_pin(VDD) { voltage_name : VDD; pg_type : primary_power; }",
                  "    pg_pin(VSS) { voltage_name : VSS; pg_type : primary_ground; }"]
            for (name, w) in m["inputs"]:
                cap = caps.get(name)
                if name in [x.split("<")[0] for x in m["not_connected"]]:
                    cap = 0.0
                if cap is None:
                    problems.append(f"{cn} {macro}: no capacitance for {name}; 0.001 pF used")
                    cap = 0.001
                body = (f"direction : input; capacitance : {cap:.5f}; max_transition : {max(lslews) * 1.25:.3f}; "
                        "related_power_pin : VDD; related_ground_pin : VSS;")
                if w:
                    L.append(f"    bus({name}) {{ bus_type : bus{w}; {body} }}")
                else:
                    L.append(f"    pin({name}) {{ {body} }}")

            def arc_text(rel_pin, rel, sense):
                rise = tabs[(rel, "rise", "delay")][0]
                rtr = tabs[(rel, "rise", "trans")][0]
                fall = tabs[(rel, "fall", "delay")][0]
                ftr = tabs[(rel, "fall", "trans")][0]
                return (f"      timing() {{\n        related_pin : \"{rel_pin}\";\n        timing_sense : {sense};\n"
                        f"        timing_type : combinational;\n"
                        + table("cell_rise", lslews, loads, rise) + table("rise_transition", lslews, loads, rtr)
                        + table("cell_fall", lslews, loads, fall) + table("fall_transition", lslews, loads, ftr)
                        + "      }\n")

            for (name, w) in m["outputs"]:
                head = (f"    bus({name}) {{\n      bus_type : bus{w};\n      direction : output;\n"
                        f"      max_capacitance : {max(loads):.3f};\n      related_power_pin : VDD;\n"
                        f"      related_ground_pin : VSS;\n")
                if macro == "dagm_macro":
                    pins = []
                    for b in range(w):
                        k = b // 8
                        pins.append(f"      pin({name}[{b}]) {{\n"
                                    + arc_text(f"weight_lines[{k}]", "weight_lines", "negative_unate").replace("\n      ", "\n        ")
                                    + arc_text("grp_sel", "grp_sel", "non_unate").replace("\n      ", "\n        ")
                                    + "      }\n")
                    L.append(head + "".join(pins) + "    }")
                else:
                    rel = m["arcs"][0]["rel"]
                    L.append(head + arc_text(rel, rel, m["arcs"][0]["sense"]) + "    }")
            L.append("  }")
        L.append("}")
        out = os.path.join(HERE, f"macros_{cn}.lib")
        open(out, "w").write("\n".join(L) + "\n")
        rep.append(f"  written: {out}")
    rep.append("")
    rep.append("PROBLEMS: " + ("none" if not problems else str(len(problems))))
    rep += ["  " + p for p in problems]
    open(os.path.join(HERE, "make_lib_report.txt"), "w").write("\n".join(rep) + "\n")
    print("\n".join(rep))
    return 0 if not problems else 1


if __name__ == "__main__":
    sys.exit(main())
