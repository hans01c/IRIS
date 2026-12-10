from plan import PLANS
KIND = {"puf_pulldown":"col","bl_precharge":"col","wl_buffer":"row","weight_line_buffer":"row",
        "cutb_driver":"row","write_driver":"col","sense_amp":"col"}
PFX = {"puf_pulldown":"PD","bl_precharge":"PC","wl_buffer":"WB","weight_line_buffer":"WLB",
       "cutb_driver":"CB","write_driver":"WD","sense_amp":"SA"}
DIR = {"puf_pulldown":{"BL":"inputOutput","BLB":"inputOutput","PEVAL":"input"},
       "bl_precharge":{"PRE_B":"input","BL":"inputOutput","BLB":"inputOutput"},
       "wl_buffer":{"IN":"input","WL":"output"},
       "weight_line_buffer":{"W_IN":"input","W_OUT":"output"},
       "cutb_driver":{"FBCUT":"input","CUTB":"output"},
       "write_driver":{"DIN":"input","WE":"input","BL":"inputOutput","BLB":"inputOutput"},
       "sense_amp":{"BL":"input","BLB":"input","SAE":"input","DOUT":"output","DOUTB":"output"}}
q = lambda xs: "list(" + " ".join('"%s"' % x for x in xs) + ")"
def grp(g): return "list(%.3f %s %s)" % (g[0], q(g[1]), q(g[2]))
def row(r): return "list(" + " ".join(grp(g) for g in r) + ")" if r else "nil"
out = ["paDefs = list("]
for name in ["puf_pulldown","bl_precharge","wl_buffer","weight_line_buffer","cutb_driver","write_driver","sense_amp"]:
    pl = PLANS[name]
    pins = " ".join('list("%s" "%s")' % (p, DIR[name].get(p, "inputOutput")) for p in pl["pins"])
    out.append('  list("%s" "%s" "%s"' % (name, PFX[name], KIND[name]))
    out.append('    list(%s)' % pins)
    out.append('    %s' % row(pl["prow"]))
    out.append('    %s' % row(pl["nrow"]))
    out.append('    %s)' % q(pl["tracks"]))
out.append(")")
open("defs.il", "w").write("\n".join(out) + "\n")
print("\n".join(out))
