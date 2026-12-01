import numpy as np, gemmi, json
import crick as K
VOL={'ALA':88.6,'VAL':140.0,'LEU':166.7,'ILE':166.7,'ASN':114.1,'GLN':143.8,'GLU':138.4,'LYS':168.6,'ARG':173.4,'MET':162.9,'SER':89.0,'THR':116.1,'TYR':193.6,'PHE':189.9,'TRP':227.8,'ASP':111.1,'HIS':153.2,'GLY':60.1,'CYS':108.5,'PRO':112.7}
def rad(rn): v=max(VOL.get(rn,120)-60.1,10); return (3*v/4/np.pi)**(1/3)
COV={'C':0.76,'N':0.71,'O':0.66,'S':1.05}
def load(id):
    st=gemmi.read_structure(f'{id}.cif.gz'); st.setup_entities(); st.remove_hydrogens(); st.remove_ligands_and_waters(); return st
fits={f['id']:f for f in json.load(open('ccfit.json'))}
cent_d={}  # sidechain centroid distance from CA, data-driven
out={'off':{k:list(v) for k,v in K.OFF.items()},'rise':K.rise,'refs':[]}
def heptad(r): return 'abcdefg'[(r-2)%7]
for id,name in [('2ZTA','GCN4-p1 二聚體'),('1GCM','GCN4-pII 三聚體'),('1GCL','GCN4-pLI 四聚體')]:
    f=fits[id]; n,L,r0=f['n'],f['L'],f['r0']
    st=load(id); chains=[c for c in st[0]][:n]; chains=[chains[i] for i in f['perm']]
    G=K.gen(n,f['R0'],f['P'],f['phi'],L,atoms=('CA',))['CA'].reshape(-1,3)
    Q=np.array([[c[str(i)][0]['CA'][0].pos.tolist() for i in range(r0,r0+L)] for c in chains]).reshape(-1,3)
    R,pc,qc,rms=K.kabsch(Q,G)   # maps real->gen: (x-pc)@R.T + qc
    T=lambda x: (np.asarray(x)-pc)@R.T+qc
    el=[];X=[];ri=[];ci=[];names=[];rib=[];seq=[]
    for k,c in enumerate(chains):
        cs=[];ca=[];cc=[];oo=[]
        for r in c:
            num=r.seqid.num
            if num<1: continue
            t=num-r0
            if r.name=='ACE': continue
            seq.append(dict(k=k,t=t,rn=r.name,h=heptad(num)))
            for a in r:
                el.append(a.element.name); X.append(T(a.pos.tolist())); ri.append(len(seq)-1); ci.append(k); names.append(a.name)
            ca.append(T(r['CA'][0].pos.tolist())); cc.append(T(r['C'][0].pos.tolist())); oo.append(T(r['O'][0].pos.tolist()))
            # centroid distance stats
            sc=[a.pos.tolist() for a in r if a.name not in ('N','CA','C','O')]
            if sc: cent_d.setdefault(r.name,[]).append(np.linalg.norm(np.mean(sc,0)-np.array(r['CA'][0].pos.tolist())))
        rib.append(dict(ca=np.round(ca,3).reshape(-1).tolist(),c=np.round(cc,3).reshape(-1).tolist(),o=np.round(oo,3).reshape(-1).tolist(),ss='H'*len(ca)))
    X=np.array(X); bonds=[]
    for a in range(len(X)):
        for b in range(a+1,min(len(X),a+30)):
            if ci[a]!=ci[b] or abs(ri[a]-ri[b])>1: continue
            if np.linalg.norm(X[a]-X[b])<1.15*(COV.get(el[a],0.76)+COV.get(el[b],0.76)): bonds+= [a,b]
    out['refs'].append(dict(id=id,name=name,n=n,L=L,R0=f['R0'],P=f['P'],phi=f['phi'],rmsd=round(float(rms),2),orient=[1]*n,dz=[0]*n,phis=[f['phi']]*n,
        seq=seq,el=''.join(e[0] for e in el),x=np.round(X,2).reshape(-1).tolist(),bonds=bonds,res=ri,rib=rib))
    print(id,'rmsd',rms,len(X),'atoms')
out['cent']={k:round(float(np.median(v)),2) for k,v in cent_d.items()}
out['rad']={k:round(rad(k),2) for k in VOL}
print(out['cent'])
json.dump(out,open('bundle_base.json','w'))
