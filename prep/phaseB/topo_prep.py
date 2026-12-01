import gemmi, numpy as np, json, sys, os
from scipy.spatial import cKDTree
sys.path.insert(0,'/home/claude/sim'); import dssp
sys.path.insert(0,'/home/claude/drug_in')
def b64(a): import base64; return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
TF=json.load(open('tf.json'))
META={
 '1ENH':dict(zh='Engrailed 同源結構域',en='Engrailed homeodomain',kind='天然 · 三螺旋',kindEn='natural · 3 helices',lnk=round(float(np.log(37500)),2),src='Mayor 等 2000，25 °C，k = 37,500 s⁻¹',srcEn='Mayor et al. 2000, 25 °C, k = 37,500 s⁻¹'),
 '2CI2':dict(zh='胰凝乳蛋白酶抑制劑 2（CI2）',en='Chymotrypsin inhibitor 2 (CI2)',kind='天然 · α/β',kindEn='natural · α/β',lnk=3.9,src='Ivankov 等 2003 彙整表',srcEn='Ivankov et al. 2003 compilation'),
 '1SRL':dict(zh='src SH3 結構域',en='src SH3 domain',kind='天然 · 全 β',kindEn='natural · all-β',lnk=4.0,src='Ivankov 等 2003 彙整表',srcEn='Ivankov et al. 2003 compilation'),
 '1PGB':dict(zh='蛋白 G 的 B1 結構域',en='Protein G B1 domain',kind='天然 · α/β',kindEn='natural · α/β',lnk=6.0,src='Ivankov 等 2003 彙整表',srcEn='Ivankov et al. 2003 compilation'),
 '1UBQ':dict(zh='泛素',en='Ubiquitin',kind='天然 · α/β',kindEn='natural · α/β',lnk=5.9,src='Ivankov 等 2003 彙整表',srcEn='Ivankov et al. 2003 compilation'),
 '2A3D':dict(zh='α3D（從頭設計）',en='α3D (de novo design)',kind='設計 · 三螺旋',kindEn='designed · 3 helices',lnk=round(float(np.log(1/3.2e-6)),2),src='Zhu 等 2003，約 50 °C，τ ≈ 3.2 µs（溫度不同，僅供參考）',srcEn='Zhu et al. 2003, ≈50 °C, τ ≈ 3.2 µs (different temperature; indicative only)'),
 '1QYS':dict(zh='Top7（從頭設計）',en='Top7 (de novo design)',kind='設計 · α/β 新拓撲',kindEn='designed · novel α/β fold',lnk=None,src='多相、非兩態摺疊（Watters 等 2007），沒有單一速率',srcEn='multi-phase, not two-state (Watters et al. 2007); no single rate'),
}
NOTES={'1ENH': ('三條螺旋，每條螺旋的接觸都在序列上很近（i 與 i+3、i+4），所以接觸序低。它是已知最快摺疊的天然蛋白之一。', 'Three helices whose contacts are mostly close in sequence (i to i+3, i+4), so its contact order is low. It is one of the fastest-folding natural proteins known.'), '2CI2': ('一條螺旋壓在 β 片層上；片層的股彼此配對時要把序列上相隔很遠的殘基拉在一起。', 'A helix packed on a β-sheet; pairing the sheet’s strands brings residues far apart in sequence together.'), '1SRL': ('全 β 的小桶，五股鏈互相配對，長程接觸最多——七個蛋白裡接觸序最高，實驗上也是摺得最慢的之一。', 'A small all-β barrel of five paired strands with the most long-range contacts — the highest contact order of the seven, and experimentally among the slowest folders.'), '1PGB': ('一條螺旋加四股 β 片層；N 端與 C 端的兩股要平行配對。', 'One helix on a four-stranded sheet; the N- and C-terminal strands must pair in parallel.'), '1UBQ': ('和第一個展品同一個蛋白：β 片層的第一股與最後一股平行配對，是典型的長程接觸。', 'The same protein as the first exhibit: the first and last strands of its sheet pair in parallel, a classic long-range contact.'), '2A3D': ('從頭設計的三螺旋束，接觸序最低；實驗上約 3 微秒就摺好。', 'A de novo designed three-helix bundle with the lowest contact order; experimentally it folds in about 3 microseconds.'), '1QYS': ('電腦設計的新拓撲。接觸序不高，但在 Gō 模型裡會卡在中間態（見 Top7 展品），所以不能只看接觸序。', 'A computer-designed new topology. Its contact order is not high, but in the Gō model it gets stuck in an intermediate (see the Top7 exhibit), so contact order is not the whole story.')}
fpt={}
if os.path.exists('fpt/fpt.log'):
    for l in open('fpt/fpt.log'):
        p=l.split(); fpt.setdefault(p[0],[]).append((int(p[1]),int(p[2])))
out=[]
for id in ['1ENH','2CI2','1SRL','1PGB','1UBQ','2A3D','1QYS']:
    st=gemmi.read_structure(f'{id}.cif.gz'); st.setup_entities(); st.remove_hydrogens(); st.remove_ligands_and_waters()
    res=[r for r in st[0][0] if r.find_atom('CA','*')]; L=len(res)
    g=lambda r,n: np.array(r.find_atom(n,'*').pos.tolist())
    N=np.array([g(r,'N') for r in res]);CA=np.array([g(r,'CA') for r in res]);Cc=np.array([g(r,'C') for r in res]);O=np.array([g(r,'O') for r in res])
    H=np.zeros_like(N); has=np.zeros(L,bool)
    for i in range(1,L):
        if res[i].name=='PRO': continue
        d=Cc[i-1]-O[i-1]; H[i]=N[i]+d/np.linalg.norm(d); has[i]=True
    hb,_=dssp.hbond_matrix(N,None,Cc,O,H); ss=''.join(dssp.assign(hb,has))
    X=[];R=[]
    for i,r in enumerate(res):
        for a in r: X.append(a.pos.tolist()); R.append(i)
    X=np.array(X);R=np.array(R)
    pr=np.array(list(cKDTree(X).query_pairs(6.0))); ds=np.abs(R[pr[:,0]]-R[pr[:,1]]); m=ds>=1
    rco=float(ds[m].mean()/L)
    # Gō contacts (residue pairs) from params
    P=open(f'{id}.params').read().split('\n'); n0,nc=map(int,P[0].split())
    con=[tuple(map(int,l.split()[:2])) for l in P[1+n0:1+n0+nc]]
    cen=CA.mean(0)
    f=fpt.get(id,[]); steps=[s for s,ok in f if ok]; nf=len(steps)
    med=float(np.median(steps)) if nf else None
    # bootstrap CI of median
    ci=None
    if nf>=3:
        rng=np.random.default_rng(1); bs=[np.median(rng.choice(steps,nf)) for _ in range(2000)]; ci=[float(np.percentile(bs,16)),float(np.percentile(bs,84))]
    out.append(dict(id=id,**META[id],story=NOTES[id][0],storyEn=NOTES[id][1],L=L,seq=gemmi.one_letter_code([r.name for r in res]),ss=ss,ca=np.round(CA-cen,3).reshape(-1).tolist(),c=np.round(Cc-cen,3).reshape(-1).tolist(),o=np.round(O-cen,3).reshape(-1).tolist(),
        con=[x for p in con for x in p],rco=round(100*rco,2),tf=round(TF[id],3),runs=len(f),folded=nf,tau=(round(med*0.01,1) if med else None),tauCI=([round(c*0.01,1) for c in ci] if ci else None),
        taus=[round(s*0.01,1) for s in steps]))
def corr(x,y): x=np.array(x);y=np.array(y); return float(np.corrcoef(x,y)[0,1])
sim=[(p['rco'],float(np.log(1/p['tau']))) for p in out if p['tau']]
exp=[(p['rco'],p['lnk']) for p in out if p['lnk'] is not None]
expN=[(p['rco'],p['lnk']) for p in out if p['lnk'] is not None and p['id']!='2A3D']
simL=[(p['L'],float(np.log(1/p['tau']))) for p in out if p['tau']]
R=dict(simR=round(corr(*zip(*sim)),2) if len(sim)>2 else None, simRL=round(corr(*zip(*simL)),2) if len(simL)>2 else None, nRuns=10, expR=round(corr(*zip(*exp)),2), expRnat=round(corr(*zip(*expN)),2))
json.dump(dict(prot=out,stats=R),open('/home/claude/web/topo_data.json','w'),separators=(',',':'),ensure_ascii=False)
print(R); [print(p['id'],p['L'],len(p['con'])//2,p['rco'],p['tf'],p['runs'],p['folded'],p['tau'],p['tauCI'],p['lnk']) for p in out]
