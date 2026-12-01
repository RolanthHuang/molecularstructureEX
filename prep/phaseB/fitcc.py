import numpy as np, gemmi, itertools, json
from scipy.optimize import minimize
import crick as K
def load(id):
    st=gemmi.read_structure(f'{id}.cif.gz'); st.setup_entities(); st.remove_hydrogens(); st.remove_ligands_and_waters()
    return st
def fit_cc(id, n, r0, r1):
    st=load(id); m=st[0]; chains=[c for c in m][:n]
    CA=np.array([[c[str(i)][0]['CA'][0].pos.tolist() for i in range(r0,r1+1)] for c in chains])
    L=r1-r0+1; best=None
    for perm in itertools.permutations(range(n)):
        if perm[0]!=0: continue
        Q=CA[list(perm)].reshape(-1,3)
        def f(p):
            R0,P,phi=p
            if R0<2 or P<40: return 99
            G=K.gen(n,R0,P,phi,L,atoms=('CA',))['CA'].reshape(-1,3)
            return K.kabsch(G,Q)[3]
        for R0 in [5,6.5,7.5]:
            for phi in range(-180,180,30):
                res=minimize(f,[R0,150,phi],method='Nelder-Mead',options=dict(xatol=1e-3,fatol=1e-4,maxiter=3000))
                if best is None or res.fun<best[0]: best=(res.fun,res.x,perm)
    rms,(R0,P,phi),perm=best
    return dict(id=id,n=n,L=L,r0=r0,rmsd=round(float(rms),3),R0=round(float(R0),2),P=round(float(P),1),phi=round(float(phi)%360,1),perm=list(perm))
if __name__=='__main__':
    R=[fit_cc('2ZTA',2,1,31),fit_cc('1GCM',3,1,31),fit_cc('1GCL',4,1,31)]
    for r in R: print(r)
    json.dump(R,open('ccfit.json','w'))
