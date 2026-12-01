import numpy as np, gemmi, json, itertools
from scipy.optimize import minimize
import crick as K
st=gemmi.read_structure('2A3D.cif.gz'); st.remove_ligands_and_waters(); st.remove_hydrogens()
res=list(st[0][0]); CA=np.array([r['CA'][0].pos.tolist() for r in res])
segs=[(1,19),(27,43),(54,69)]; L=16
idx=[list(range((a+b)//2-L//2,(a+b)//2-L//2+L)) for a,b in segs]
best=None
for order in [(0,1,2),(0,2,1)]:
  Q=np.concatenate([CA[idx[o]] for o in order])
  orient=[1,-1,1] if order==(0,1,2) else [1,1,-1]
  def f(p):
    R0,P,p1,p2,p3,d2,d3=p
    if R0<3 or P<40 or P>5000: return 99
    G=K.gen(3,R0,P,0,L,orient=orient,dz=[0,d2,d3],phis=[p1,p2,p3],atoms=('CA',))['CA'].reshape(-1,3)
    return K.kabsch(G,Q)[3]
  for P0 in [200,1000]:
   for ph in itertools.product(range(0,360,120),repeat=3):
    r=minimize(f,[7,P0,*ph,0,0],method='Nelder-Mead',options=dict(maxiter=3000,xatol=1e-3,fatol=1e-5))
    if best is None or r.fun<best[0]: best=(float(r.fun),r.x.tolist(),order,orient)
print(best)
json.dump(dict(best=best,idx=idx,L=L),open('fit2a3d.json','w'))
