import numpy as np, gemmi, json
import crick as K, checks as Ck
B=json.load(open('bundle_base.json'))
COV={'C':0.76,'N':0.71,'O':0.66,'S':1.05}
def bonds_of(X,el,ri):
    b=[]
    for a in range(len(X)):
        for c in range(a+1,min(len(X),a+30)):
            if abs(ri[a]-ri[c])>1: continue
            if np.linalg.norm(X[a]-X[c])<1.15*(COV.get(el[a],0.76)+COV.get(el[c],0.76)): b+=[a,c]
    return b
META={
 '2ZTA':dict(name='GCN4 二聚體',title='GCN4-p1 白胺酸拉鍊（酵母轉錄因子）',sub='2 條平行螺旋 × 31 殘基 · X 光 1.8 Å · PDB 2ZTA',core='VAL/LEU',
   story='白胺酸拉鍊是最簡單的超螺旋：兩條平行的 α 螺旋以每 7 個殘基為一個重複互相纏繞，第 a、d 位的疏水側鏈像拉鍊齒一樣咬合。Crick 在 1953 年寫下的方程式只需三個參數——超螺旋半徑 R₀、螺距 P、相位 φ——就把這 62 個 Cα 擬合到 {rmsd} Å：R₀ = 4.90 Å、P = 144 Å，左旋。拖動任何一個參數，右側的幾何檢查立刻告訴你它還像不像一個真的蛋白。'),
 '1GCM':dict(name='GCN4 三聚體',title='GCN4-pII：核心全換成 Ile',sub='3 條平行螺旋 × 31 殘基 · X 光 1.8 Å · PDB 1GCM',core='ILE/ILE',
   story='把 GCN4 核心的 a、d 位全換成異白胺酸，同一段肽就改組成三聚體。擬合出的超螺旋半徑變成 6.65 Å、螺距 172 Å（Cα 偏差 {rmsd} Å）：多一條螺旋，螺旋就得離軸更遠，彼此間距卻幾乎不變——試著在「自訂設計」把 n 調到 3，看半徑要多大才不相撞。'),
 '1GCL':dict(name='GCN4 四聚體',title='GCN4-pLI：a = Leu、d = Ile',sub='4 條平行螺旋 × 31 殘基 · X 光 2.1 Å · PDB 1GCL',core='LEU/ILE',
   story='a 位 Leu、d 位 Ile 讓同一段肽組成四聚體：R₀ = 7.61 Å、P = 199 Å（Cα 偏差 {rmsd} Å）。四條螺旋圍出的軸心比二聚體寬，是四個結構中軸心空洞最大的一個——拖動半徑時留意「軸心最大空洞半徑」那一行。'),
 '2A3D':dict(name='α3D 三螺旋束',title='α3D：從頭設計的單鏈三螺旋束',sub='73 殘基，3 條螺旋上–下–上 · NMR · PDB 2A3D',core='',
   story='α3D 是 DeGrado 團隊從零設計的蛋白：一條 73 殘基的鏈摺成三條上下交錯的螺旋（Walsh 等 1999），實驗量到它約 3 微秒就能摺好（Zhu 等 2003，約 50 °C）。三條螺旋不是理想的對稱超螺旋，所以擬合差一些：R₀ = 6.79 Å、P = 238 Å，48 個螺旋 Cα 偏差 {rmsd} Å。灰色原子是真實 NMR 結構（含轉角），彩色緞帶是 Crick 模型。'),
}
EN={'2ZTA': {'titleEn': 'GCN4-p1 leucine zipper (yeast transcription factor)', 'subEn': '2 parallel helices × 31 residues · X-ray 1.8 Å · PDB 2ZTA', 'storyEn': 'The leucine zipper is the simplest supercoil: two parallel α-helices wind around each other with a 7-residue repeat, and the hydrophobic side chains at positions a and d interlock like the teeth of a zip. The equations Crick wrote in 1953 need only three parameters — supercoil radius R₀, pitch P and phase φ — to fit these 62 Cα atoms to {rmsd} Å: R₀ = 4.90 Å, P = 144 Å, left-handed. Drag any parameter and the geometric checks on the right tell you at once whether it still looks like a real protein.'}, '1GCM': {'titleEn': 'GCN4-pII: an all-Ile core', 'subEn': '3 parallel helices × 31 residues · X-ray 1.8 Å · PDB 1GCM', 'storyEn': 'Replace every a and d position of the GCN4 core with isoleucine and the same peptide assembles into a trimer instead. The fitted supercoil radius becomes 6.65 Å and the pitch 172 Å (Cα deviation {rmsd} Å): with one more helix, the helices must sit further from the axis, yet their spacing barely changes — try setting n = 3 under “Custom design” and see how large the radius must be to avoid collisions.'}, '1GCL': {'titleEn': 'GCN4-pLI: a = Leu, d = Ile', 'subEn': '4 parallel helices × 31 residues · X-ray 2.1 Å · PDB 1GCL', 'storyEn': 'Leu at a and Ile at d make the same peptide form a tetramer: R₀ = 7.61 Å, P = 199 Å (Cα deviation {rmsd} Å). The four helices enclose a wider axis than the dimer, giving the largest axial cavity of the four structures — watch the “largest axial cavity radius” row as you drag the radius.'}, '2A3D': {'titleEn': 'α3D: a de novo designed single-chain three-helix bundle', 'subEn': '73 residues, 3 helices up–down–up · NMR · PDB 2A3D', 'storyEn': 'α3D was designed from scratch by DeGrado’s group: one 73-residue chain folds into three alternating helices (Walsh et al. 1999), and experiments show it folds in about 3 microseconds (Zhu et al. 2003, at about 50 °C). Its three helices are not an ideal symmetric supercoil, so the fit is looser: R₀ = 6.79 Å, P = 238 Å, with {rmsd} Å deviation over 48 helix Cα atoms. Grey atoms are the real NMR structure (turns included); coloured ribbons are the Crick model.'}}
refs=[]
for r in B['refs']:
    n,L=r['n'],r['L']; rn=[[None]*L for _ in range(n)]; hp=[['?']*L for _ in range(n)]
    for s in r['seq']:
        if 0<=s['t']<L: rn[s['k']][s['t']]=s['rn']; hp[s['k']][s['t']]=s['h']
    ca=np.array([np.array(r['rib'][k]['ca']).reshape(-1,3)[:L] for k in range(n)]).reshape(-1)
    m={**META[r['id']],**EN[r['id']]}
    refs.append(dict(id=r['id'],**m,n=n,L=L,R0=r['R0'],P=r['P'],phi=r['phi'],phis=r['phis'],orient=r['orient'],dz=r['dz'],rmsd=r['rmsd'],
        hel=[dict(rn=rn[k],hep=''.join(hp[k])) for k in range(n)],ca=np.round(ca,3).tolist(),el=r['el'],x=r['x'],bonds=r['bonds']))
# α3D
F=json.load(open('fit2a3d.json')); rms,p,order,orient=F['best']; idx=F['idx']; L=F['L']
R0,P,p1,p2,p3,d2,d3=p
st=gemmi.read_structure('2A3D.cif.gz'); st.remove_ligands_and_waters(); st.remove_hydrogens()
res=list(st[0][0]); CA=np.array([r['CA'][0].pos.tolist() for r in res])
Q=np.concatenate([CA[idx[o]] for o in order])
g=K.gen(3,R0,P,0,L,orient=orient,dz=[0,d2,d3],phis=[p1,p2,p3])
Rm,pc,qc,rr=K.kabsch(Q,g['CA'].reshape(-1,3)); T=lambda x:(np.asarray(x)-pc)@Rm.T+qc
el=[];X=[];ri=[]
for i,r in enumerate(res):
    for a in r: el.append(a.element.name); X.append(T(a.pos.tolist())); ri.append(i)
X=np.array(X)
hel=[]
for k,o in enumerate(order):
    ids=idx[o]; rn=[res[i].name for i in ids]
    inw=[]
    for t in range(L):
        ca=g['CA'][k,t]; cb=g['CB'][k,t]; v=(cb-ca)[:2]; w=-ca[:2]; inw.append(np.degrees(np.arccos(np.clip(v@w/np.linalg.norm(v)/np.linalg.norm(w),-1,1))))
    core=[t for t in range(L) if inw[t]<62]
    hep=['?']*L
    for i,t in enumerate(core):
        if i>0: hep[t]='d' if t-core[i-1]==3 else 'a'
        else: hep[t]='a' if (len(core)>1 and core[1]-t==3) else 'd'
    for t in range(L):
        if hep[t]=='?': hep[t]='x'
    hel.append(dict(rn=rn,hep=''.join(hep)))
    print(k,''.join(hep),[round(v) for v in inw])
refs.append(dict(id='2A3D',**META['2A3D'],**EN['2A3D'],n=3,L=L,R0=round(R0,2),P=round(P,1),phi=round(p1%360,1),phis=[round(p1,1),round(p2,1),round(p3,1)],orient=orient,dz=[0,round(d2,2),round(d3,2)],rmsd=round(rms,2),
    hel=hel,ca=np.round(g['CA'].reshape(-1)*0+np.concatenate([T(CA[idx[o]]) for o in order]).reshape(-1),3).tolist(),el=''.join(e[0] for e in el),x=np.round(X,2).reshape(-1).tolist(),bonds=bonds_of(X,el,ri)))
out=dict(off=B['off'],rise=B['rise'],cent=B['cent'],rad=B['rad'],refs=refs)
json.dump(out,open('/home/claude/web/bundle_data.json','w'),separators=(',',':'),ensure_ascii=False)
# checks on all refs at fit
for r in refs:
    seqs=[h['rn'] for h in r['hel']]; hep=[h['hep'] for h in r['hel']]
    gg,cen,rr_=Ck.build(r['n'],r['R0'],r['P'],r['phis'],r['L'],r['orient'],r['dz'],seqs)
    print(r['id'],Ck.checks(gg,cen,rr_,hep),Ck.core2(gg,hep))
import os; print(os.path.getsize('/home/claude/web/bundle_data.json')//1024,'KB')
