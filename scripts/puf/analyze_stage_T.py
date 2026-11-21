import csv,re,sys,collections,numpy as np
def load(f):
    d=collections.defaultdict(dict); key=None
    for r in csv.reader(open(f)):
        if not r: continue
        if r[0].startswith('Parameters'):
            m=re.search(r"thold=([^,\"]+)",r[0]); mi=re.search(r"mc_iteration=(\d+)",r[0])
            if not mi: key=None; continue
            it=int(mi.group(1))
            key=(m.group(1) if m else 'B', it); continue
        if r[0]=='Point' or key is None: continue
        if r[2].startswith('/'): continue
        try: d[key][r[2]]=float(r[3])
        except: d[key][r[2]]=None
    return d
T=load(sys.argv[1]); B=load(sys.argv[2])
ths=sorted({k[0] for k in T}, key=lambda s: float(s.replace('p','e-12').replace('n','e-9')))
print('thold values',ths, {t:sum(1 for k in T if k[0]==t) for t in ths})
bit=lambda v: None if v is None else int(v>0.5)
ref={k[1]:bit(v.get('Qfinal')) for k,v in B.items()}
Bt={k[1]:v.get('tres') for k,v in B.items()}
base={k[1]:bit(v.get('Qfinal')) for k,v in T.items() if k[0]==ths[0]}
mis=lambda b:[i for i,x in b.items() if x is None]
for t in ths:
    pts={k[1]:v for k,v in T.items() if k[0]==t}
    b={i:bit(v.get('Qfinal')) for i,v in pts.items()}
    q=np.array([v.get('Qfinal') for v in pts.values() if v.get('Qfinal') is not None])
    meta=int(((q>0.1)&(q<0.9)).sum())
    U=np.mean([x for x in b.values() if x is not None])
    vsB=[i for i in b if b[i] is not None and ref.get(i) is not None and b[i]!=ref[i]]
    vs0=[i for i in b if b[i] is not None and base.get(i) is not None and b[i]!=base[i]]
    def arr(name): return np.array([v.get(name) for v in pts.values() if v.get(name) is not None])
    dx=arr('dXhold'); qx=arr('QXhold'); qbx=arr('QBXhold'); dv=arr('dV'); tr=arr('tres')
    errs={n:sum(1 for v in pts.values() if v.get(n) is None) for n in ['Qfinal','dV','tres','QXhold','dXhold']}
    print(f"\nthold={t} n={len(pts)} U={U*100:.1f}% meta={meta} diff_vs_B={len(vsB)} diff_vs_200p={len(vs0)} errs={errs}")
    print(f"  QXhold mean {qx.mean()*1e3:.3f} mV max {qx.max()*1e3:.3f}; QBXhold mean {qbx.mean()*1e3:.3f} max {qbx.max()*1e3:.3f}")
    print(f"  dXhold mean {dx.mean()*1e3:.4f} mV sd {dx.std()*1e3:.4f} mV max|.| {abs(dx).max()*1e3:.4f}")
    print(f"  dV sd {dv.std()*1e3:.1f} mV; tres mean {tr.mean()*1e9:.4f} ns sd {tr.std()*1e12:.1f} ps max {tr.max()*1e9:.4f}")
    if vs0:
        # rank of flipped cells' B tres
        allt=sorted(x for x in Bt.values() if x is not None)
        rk=[100*sum(1 for x in allt if x<Bt[i])/len(allt) if Bt.get(i) else None for i in vs0]
        print('  flipped vs 200p:',vs0[:30],' B tres percentile:',[round(r,1) if r is not None else None for r in rk[:30]])
