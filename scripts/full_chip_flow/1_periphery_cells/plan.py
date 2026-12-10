# Cell plans for the periphery generator (same data as pa_cells.il) + checks against the B08 periphery README circuits.
from collections import defaultdict
P, N = "p", "n"
# group: (w_um, cols, gates)
PLANS = {
 "puf_pulldown": dict(pins=["BL","BLB","PEVAL","VDD","VSS"], tracks=["PEVAL"],
    prow=[], nrow=[(0.48, ["BL","VSS","BLB"], ["PEVAL","PEVAL"])]),
 "bl_precharge": dict(pins=["PRE_B","BL","BLB","VDD","VSS"], tracks=["BL","PRE_B"],
    prow=[(1.0, ["BL","VDD","BLB","BL"], ["PRE_B","PRE_B","PRE_B"])], nrow=[]),
 "wl_buffer": dict(pins=["IN","WL","VDD","VSS"], tracks=["IN","X","WL"],
    prow=[(0.5, ["VDD","X","VDD"]+["WL","VDD"]*4, ["IN","IN"]+["X"]*8)],
    nrow=[(0.25, ["VSS","X","VSS"]+["WL","VSS"]*4, ["IN","IN"]+["X"]*8)]),
 "weight_line_buffer": dict(pins=["W_IN","W_OUT","VDD","VSS"], tracks=["W_IN","X","W_OUT"],
    prow=[(0.5, ["VDD","X","VDD"]+["W_OUT","VDD"]*4, ["W_IN","W_IN"]+["X"]*8)],
    nrow=[(0.25, ["VSS","X","VSS"]+["W_OUT","VSS"]*4, ["W_IN","W_IN"]+["X"]*8)]),
 "cutb_driver": dict(pins=["FBCUT","CUTB","VDD","VSS"], tracks=["FBCUT","N6","N11","CUTB"],
    prow=[(0.5, ["VDD","N6","VDD"]+["N11","VDD"]*4+["CUTB","VDD"]*4, ["FBCUT"]*2+["N6"]*8+["N11"]*8)],
    nrow=[(0.25, ["VSS","N6","VSS"]+["N11","VSS"]*4+["CUTB","VSS"]*4, ["FBCUT"]*2+["N6"]*8+["N11"]*8)]),
 "write_driver": dict(pins=["DIN","WE","BL","BLB","VDD","VSS"], tracks=["WE","DIN","DINB","WEB"],
    prow=[(1.0, ["DINB","VDD","WEB"], ["DIN","WE"]), (2.0, ["BL","P1","VDD","P2","BLB"], ["WEB","DINB","DIN","WEB"])],
    nrow=[(0.5, ["DINB","VSS","WEB"], ["DIN","WE"]), (1.0, ["BL","N1","VSS","N2","BLB"], ["WE","DINB","DIN","WE"])]),
 "sense_amp": dict(pins=["BL","BLB","SAE","DOUT","DOUTB","VDD","VSS"],
    tracks=["TAIL","BLB","BL","SR","DOUTB","DOUT","NL","SL","NR","SAE"],
    prow=[(1.0, ["SL","VDD","SR"], ["SR","SL"]), (1.0, ["DOUTB","VDD","DOUT"], ["SR","SL"]),
          (0.5, ["SL","VDD","NL"], ["SAE","SAE"]), (0.5, ["SR","VDD","NR"], ["SAE","SAE"])],
    nrow=[(0.5, ["SL","NL","TAIL"], ["SR","BL"]), (0.5, ["TAIL","NR","SR"], ["BLB","SL"]),
          (0.5, ["DOUT","VSS","TAIL"], ["SL","SAE"]), (0.5, ["TAIL","VSS","DOUTB"], ["SAE","SR"])]),
}
# B08 periphery README circuits: (type, sd1, sd2, gate, W_um)
def inv(a, y, wp, wn): return [(P,"VDD",y,a,wp),(N,"VSS",y,a,wn)]
REF = {
 "puf_pulldown": [(N,"BL","VSS","PEVAL",0.48),(N,"BLB","VSS","PEVAL",0.48)],
 "bl_precharge": [(P,"VDD","BL","PRE_B",1.0),(P,"VDD","BLB","PRE_B",1.0),(P,"BL","BLB","PRE_B",1.0)],
 "wl_buffer": inv("IN","X",1.0,0.5)+inv("X","WL",4.0,2.0),
 "weight_line_buffer": inv("W_IN","X",1.0,0.5)+inv("X","W_OUT",4.0,2.0),
 "cutb_driver": inv("FBCUT","N6",1.0,0.5)+inv("N6","N11",4.0,2.0)+inv("N11","CUTB",4.0,2.0),
 "write_driver": inv("DIN","DINB",1.0,0.5)+inv("WE","WEB",1.0,0.5)+[
    (P,"BL","P1","WEB",2.0),(P,"P1","VDD","DINB",2.0),(N,"BL","N1","WE",1.0),(N,"N1","VSS","DINB",1.0),
    (P,"BLB","P2","WEB",2.0),(P,"P2","VDD","DIN",2.0),(N,"BLB","N2","WE",1.0),(N,"N2","VSS","DIN",1.0)],
 "sense_amp": [(N,"TAIL","VSS","SAE",1.0),(N,"NL","TAIL","BL",0.5),(N,"NR","TAIL","BLB",0.5),
    (N,"SL","NL","SR",0.5),(N,"SR","NR","SL",0.5),(P,"SL","VDD","SR",1.0),(P,"SR","VDD","SL",1.0),
    (P,"NL","VDD","SAE",0.5),(P,"NR","VDD","SAE",0.5),(P,"SL","VDD","SAE",0.5),(P,"SR","VDD","SAE",0.5),
    (P,"DOUT","VDD","SL",1.0),(N,"DOUT","VSS","SL",0.5),(P,"DOUTB","VDD","SR",1.0),(N,"DOUTB","VSS","SR",0.5)],
}
def reduce(devs):
    d = defaultdict(float)
    for t,a,b,g,w in devs: d[(t,frozenset((a,b)),g)] += w
    return {k: round(v,4) for k,v in d.items()}
def devices(pl):
    out = []
    for t,row in ((P,pl["prow"]),(N,pl["nrow"])):
        for w,cols,gates in row:
            assert len(cols) == len(gates)+1
            for i,g in enumerate(gates): out.append((t,cols[i],cols[i+1],g,w))
    return out
ok = True
for name, pl in PLANS.items():
    probs = []
    if reduce(devices(pl)) != reduce(REF[name]): probs.append("netlist differs from README")
    pr, nr = pl["prow"], pl["nrow"]
    ng = max(len(pr), len(nr))
    if pr and nr:
        if len(pr) != len(nr): probs.append("group count differs")
        for k in range(min(len(pr),len(nr))):
            if len(pr[k][2]) != len(nr[k][2]): probs.append(f"group {k} gate count differs")
    # columns: (row, x-index) -> net ; gates (x-index) -> (pnet, nnet)
    sd = defaultdict(dict); gate = defaultdict(dict); xs = []
    pos = 0.0
    for k in range(ng):
        g = pr[k] if pr else nr[k]
        n = len(g[2])
        for i in range(n+1):
            for t,row in ((P,pr),(N,nr)):
                if row: sd[(k,i)][t] = row[k][1][i]
        for i in range(n):
            for t,row in ((P,pr),(N,nr)):
                if row: gate[(k,i)][t] = row[k][2][i]
    netx = defaultdict(set); gnets = set(); occ = defaultdict(int)
    for key,d in sd.items():
        for t,nm in d.items():
            netx[nm].add(key); occ[nm] += 1
    for key,d in gate.items():
        for t,nm in d.items(): gnets.add(nm)
    need = set(gnets) | {n for n,s in netx.items() if len(s) > 1}
    need -= {"VDD","VSS"}
    tr = pl["tracks"]; idx = {n:i for i,n in enumerate(tr)}
    if need - set(tr): probs.append(f"missing tracks {need-set(tr)}")
    if set(tr) - need: probs.append(f"unused tracks {set(tr)-need}")
    routed = lambda n: n not in ("VDD","VSS") and (n in need or n in pl["pins"] or occ[n] > 1)
    for key,d in gate.items():
        if len(d) == 2 and d[P] != d[N] and not idx[d[P]] - idx[d[N]] >= 2: probs.append(f"gate {key} {d} order/gap")
    for key,d in sd.items():
        if len(d) == 2 and d[P] != d[N] and routed(d[P]) and routed(d[N]):
            if d[P] in idx and d[N] in idx:
                if idx[d[P]] - idx[d[N]] < 2: probs.append(f"column {key} {d} M3 gap {idx[d[P]]-idx[d[N]]}")
            else: probs.append(f"column {key} {d}: a net without a track")
    for pin in pl["pins"]:
        if pin not in ("VDD","VSS") and pin not in netx and pin not in gnets: probs.append(f"pin {pin} unused")
    print(f"{name:20s} devices {len(devices(pl)):2d}  tracks {len(tr):2d}  " + ("OK" if not probs else "; ".join(probs)))
    ok &= not probs
print("ALL OK" if ok else "PROBLEMS")
