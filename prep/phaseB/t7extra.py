import numpy as np, json, glob, os, t7ana as A
def FQ(files,T,bins=40,maxrows=40000):
    q=np.concatenate([np.loadtxt(f,usecols=(0,),max_rows=maxrows) for f in files])
    h,e=np.histogram(q,bins=bins,range=(0,1)); P=h/h.sum()
    with np.errstate(divide='ignore'): F=-T*np.log(P)
    F-=np.nanmin(F[np.isfinite(F)]); c=0.5*(e[1:]+e[:-1])
    return dict(q=[round(x,3) for x in c],F=[(round(float(x),3) if np.isfinite(x) and x<7 else None) for x in F]), q
t7,qa=FQ(['t7/eqA_eq.txt'],1.00); ub,qu=FQ(['/home/claude/sim/L103a_eq.txt','/home/claude/sim/L103b_eq.txt'],1.03)
t7.update(zh='Top7，T = 1.00',en='Top7, T = 1.00'); ub.update(zh='泛素，T = 1.03',en='ubiquitin, T = 1.03')
fq=dict(top7=t7,ubq=ub); ex={}
if os.path.exists('t7/eqC_eq.txt'):
    n=sum(1 for _ in open('t7/eqC_eq.txt'))-1
    tb,qc=FQ(['t7/eqC_eq.txt'],0.97,maxrows=n); tb.update(zh='Top7，T = 0.97',en='Top7, T = 0.97'); fq['top7b']=tb
    ex=dict(cI=round(100*float(((qc>=0.40)&(qc<0.65)).mean())),cN=round(100*float((qc>=0.65).mean())),cU=round(100*float((qc<0.40).mean())),cn=n)
iq=[0.40,0.65]
ifrac=round(100*float(((qa>=iq[0])&(qa<iq[1])).mean())); ufrac=round(100*float((qa<iq[0]).mean())); nfrac=round(100*float((qa>=iq[1]).mean()))
ORD=[('C 端半（β3–α2–β4–β5，即 CFr 片段）','C 端半（CFr）','C-terminal half (CFr)','C'),('α2 壓上 β3–β5','α2 壓上 β3–β5','α2 on β3–β5','C'),('β4/β5 髮夾','β4/β5 髮夾','β4/β5 hairpin','C'),('β3/β5 配對','β3/β5 配對','β3/β5 pairing','C'),
  ('N 端半（β1–β2–α1）','N 端半','N-terminal half','N'),('β1/β2 髮夾','β1/β2 髮夾','β1/β2 hairpin','N'),('α1 壓上 β1–β2','α1 壓上 β1–β2','α1 on β1–β2','N'),('β1/β3 接縫','β1/β3 接縫','β1/β3 seam','J'),('α1/α2 接縫','α1/α2 接縫','α1/α2 seam','J')]
runs=[]
for r in sorted(glob.glob('t7/fold_*_log.txt')):
    Q,o,f=A.ana(r[:-8]); T=len(Q); runs.append({k:(v/T if v is not None else 1.0) for k,v in o.items()})
folded=[l for l in open('t7/fold.log') if 'foldedAt=-1' not in l]
rows=[dict(zh=zh,en=en,half=h,u=[round(r[k],3) for r in runs],med=round(float(np.median([r[k] for r in runs])),3)) for k,zh,en,h in ORD]
cfirst=sum(1 for r in runs if r[ORD[0][0]]<r[ORD[4][0]])
out=dict(fq=fq,iq=iq,ifrac=ifrac,ufrac=ufrac,nfrac=nfrac,basins=[['U',0.24],['I',0.54],['N',0.8]],order=rows,nRuns=len(runs),nFolded=len(folded),cFirst=cfirst,**ex)
json.dump(out,open('/home/claude/web/top7_extra.json','w'),ensure_ascii=False,separators=(',',':'))
print({k:v for k,v in out.items() if k not in ('fq','order')})
if 'top7b' in fq: print([(q,f) for q,f in zip(fq['top7b']['q'],fq['top7b']['F'])])
