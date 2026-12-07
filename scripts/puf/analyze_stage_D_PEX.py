"""Compare a noisy/corner run against the noiseless reference B, cell by cell (calibre view or schematic).
Prints U, flip count and direction, mean dV shift, each flipped cell with its B dV and t_res percentile, and pre-discharge/hold stats.
Usage: python analyze_stage_D_PEX.py stage_B_PEX.csv stage_D_PEX_nseed1.csv
"""
import csv,sys,collections,statistics as st
def load(fn):
    d=collections.defaultdict(dict)
    for r in csv.reader(open(fn)):
        if len(r)<4 or not r[0].isdigit(): continue
        try: d[int(r[0])][r[2]]=float(r[3])
        except: d[int(r[0])][r[2]]=None
    return d
B=load(sys.argv[1]); D=load(sys.argv[2])
pts=sorted(set(B)&set(D)); print('n',len(B),len(D),len(pts))
bad=[p for p in pts if B[p].get('Qfinal') is None or D[p].get('Qfinal') is None]
print('err pts',bad)
ok=[p for p in pts if p not in bad]
bb=lambda v: 1 if v>0.5 else 0
flips=[p for p in ok if bb(B[p]['Qfinal'])!=bb(D[p]['Qfinal'])]
print('U B',sum(bb(B[p]['Qfinal']) for p in ok)/len(ok),'U D',sum(bb(D[p]['Qfinal']) for p in ok)/len(ok))
print('flips',len(flips),len(flips)/len(ok), '0->1',sum(1 for p in flips if bb(D[p]['Qfinal'])==1))
dd=[D[p]['dV']-B[p]['dV'] for p in ok if D[p].get('dV') is not None and B[p].get('dV') is not None]
print('dV shift mean %.2f mV sd %.2f'%(st.mean(dd)*1e3,st.pstdev(dd)*1e3))
tr=sorted(B[p]['tres'] for p in ok if B[p].get('tres'))
for p in flips: 
    rank=sum(1 for t in tr if t<B[p]['tres'])/len(tr)
    print(p,'B dV %.1f mV tres %.3f ns pct %.2f | D dV %.1f'%(B[p]['dV']*1e3,B[p]['tres']*1e9,rank,D[p]['dV']*1e3))
for k in ['QXpre','QBXpre','dXhold']:
    v=[D[p][k] for p in ok if D[p].get(k) is not None]; w=[B[p][k] for p in ok if B[p].get(k) is not None]
    print(k,'D max|%.3g| mean %.3g ; B max|%.3g|'%(max(map(abs,v)),st.mean(v),max(map(abs,w))))
