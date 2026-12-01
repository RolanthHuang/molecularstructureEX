import numpy as np, json, crick as K
B=json.load(open('bundle_base.json')); CENT=B['cent']; RAD=B['rad']
def build(n,R0,P,phis,L,orient,dz,seqs):
    g=K.gen(n,R0,P,0,L,orient=orient,dz=dz,phis=phis)
    cen=np.zeros((n,L,3)); rr=np.zeros((n,L))
    for k in range(n):
        for t in range(L):
            rn=seqs[k][t]; u=g['CB'][k,t]-g['CA'][k,t]; u/=np.linalg.norm(u)
            cen[k,t]=g['CA'][k,t]+u*CENT.get(rn,1.52); rr[k,t]=RAD.get(rn,2.0)
    return g,cen,rr
def checks(g,cen,rr,hep):
    n,L,_=g['CA'].shape
    bb=np.concatenate([g[a] for a in ('N','CA','C','O')],1)  # n, 4L,3
    bbmin=1e9; cbmin=1e9
    for i in range(n):
        for j in range(i+1,n):
            d=np.linalg.norm(bb[i][:,None]-bb[j][None],axis=-1).min(); bbmin=min(bbmin,d)
            cbmin=min(cbmin,np.linalg.norm(g['CB'][i][:,None]-g['CB'][j][None],axis=-1).min())
    # side-chain centroid overlaps between helices
    ov=[];core_contacts=[]
    for i in range(n):
        for t in range(L):
            c=0
            for j in range(n):
                if j==i: continue
                d=np.linalg.norm(cen[j]-cen[i,t],axis=-1); s=rr[j]+rr[i,t]
                ov.extend((s-d)[ (s-d)>0 ].tolist() if j>i else [])
                c+=int(((d<s+1.0)).sum())
            if hep[i][t] in 'ad': core_contacts.append(c)
    maxov=max(ov) if ov else 0
    # axial cavity: per z slice, free radius around axis
    pts=np.concatenate([bb.reshape(-1,3),cen.reshape(-1,3)]); rad=np.concatenate([np.full(bb.reshape(-1,3).shape[0],1.7),rr.reshape(-1)])
    zs=np.arange(pts[:,2].min()+6,pts[:,2].max()-6,0.5); free=[]
    for z in zs:
        dz=np.abs(pts[:,2]-z); m=dz<rad
        rh=np.sqrt(np.maximum(rad[m]**2-dz[m]**2,0)); free.append((np.hypot(pts[m,0],pts[m,1])-rh).min())
    return dict(bbmin=round(float(bbmin),2),cbmin=round(float(cbmin),2),maxov=round(float(maxov),2),core=round(float(np.mean(core_contacts)),2),cav=round(float(max(free)),2),cavmean=round(float(np.mean(free)),2))
if __name__=='__main__':
    for r in B['refs']:
        n,L=r['n'],r['L']
        seqs=[[None]*L for _ in range(n)]; hep=[['?']*L for _ in range(n)]
        for s in r['seq']:
            if 0<=s['t']<L: seqs[s['k']][s['t']]=s['rn']; hep[s['k']][s['t']]=s['h']
        g,cen,rr=build(n,r['R0'],r['P'],r['phis'],L,r['orient'],r['dz'],seqs)
        print(r['id'],checks(g,cen,rr,hep))
        for R0 in [3.5,5,6.5,8,10]:
            g,cen,rr=build(n,R0,r['P'],r['phis'],L,r['orient'],r['dz'],seqs); print('   R0',R0,checks(g,cen,rr,hep))

def core2(g,hep):
    n,L,_=g['CA'].shape; ds=[];inw=[]
    for i in range(n):
        for t in range(L):
            if hep[i][t] not in 'ad': continue
            others=np.concatenate([g['CB'][j] for j in range(n) if j!=i])
            ds.append(np.linalg.norm(others-g['CB'][i,t],axis=1).min())
            ca=g['CA'][i,t]; cb=g['CB'][i,t]; v=cb-ca; v[2]=0; w=-ca.copy(); w[2]=0
            inw.append(np.degrees(np.arccos(np.clip(v@w/np.linalg.norm(v)/np.linalg.norm(w),-1,1))))
    return round(float(np.mean(ds)),2), round(float(np.mean(np.array(inw)<70)),2), round(float(np.mean(inw)),1)
