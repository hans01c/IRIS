import csv,math,sys,collections
f=sys.argv[1]
d=collections.defaultdict(dict)
for r in csv.reader(open(f)):
    if len(r)<4 or not r[0].isdigit(): continue
    try: d[r[2]][int(r[0])]=float(r[3])
    except: d[r[2]][int(r[0])]=r[3]
def num(k): return {p:v for p,v in d[k].items() if isinstance(v,float)}
cols=['Qpuf']+['Qpuf_c%d'%c for c in range(1,16)]
pts=sorted(set.intersection(*[set(num(c)) for c in cols]))
print('points complete',len(pts))
bits={c:[1 if num(c)[p]>0.5 else 0 for p in pts] for c in cols}
tot=sum(sum(v) for v in bits.values()); N=len(pts)*16
U=tot/N; ci=1.96*math.sqrt(U*(1-U)/N); print('U',tot,N,U,U-ci,U+ci)
per=[sum(bits[c][i] for c in cols) for i in range(len(pts))]
import statistics as s; print('per point',per, 'sd',s.stdev(per))
no=num('n_ones'); print('n_ones check', all(abs(no[p]-per[i])<0.1 for i,p in enumerate(pts)))
for c in cols: print(c,sum(bits[c]),len(pts))
for k in ['t_pf_eval','dXhold','QXpre','QBXpre','BLpre','Qrest_puf','t_100mV','t_200mV','t_write','t_pre_w','t_pre_r','t_cutb_up','t_cutb_rise','P_leak','E_puf','E_read','E_write']:
    v=list(num(k).values())
    if v: print(k,len(v),'min',min(v),'mean',s.mean(v),'max',max(v),'sd',s.pstdev(v))
    else: print(k,'none', list(d[k].values())[:3])
# failures / eval err
for k in d:
    bad=[p for p,v in d[k].items() if not isinstance(v,float)]
    if bad and k[0]!='/': print('nonnum',k,len(bad),list(d[k].values())[:2])
