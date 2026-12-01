import numpy as np, json, sys, glob
sys.path.insert(0,'top7'); import groups as G
from scipy.ndimage import gaussian_filter1d
nat=json.load(open('top7/native.json')); C=np.array(nat['contacts']); n=nat['N']
A0=np.loadtxt('top7/params.txt',skiprows=1,max_rows=n); sig=np.linalg.norm(A0[C[:,0]]-A0[C[:,1]],axis=1)
def ana(run):
    X=np.fromfile(run+'_traj.bin',dtype=np.float32).reshape(-1,n,3); log=np.loadtxt(run+'_log.txt')
    a0=int(np.argmax(log[:,4]<log[0,4]-1e-6)) or len(X); X=X[:a0]
    d=np.linalg.norm(X[:,C[:,0]]-X[:,C[:,1]],axis=2); f=d<1.2*sig
    Q=f.mean(1); out={}
    for k,m in {**G.halves,**G.masks}.items():
        q=gaussian_filter1d(f[:,m].mean(1),5); above=np.where(q<0.5)[0]
        out[k]=int(above[-1]+1) if len(above) and above[-1]<len(q)-1 else (0 if not len(above) else None)
    return Q,out,f
if __name__=='__main__':
    for r in sorted(glob.glob('t7/fold_*_log.txt')):
        run=r[:-8]; Q,o,f=ana(run)
        tot=len(Q)
        print(run, tot, {k[:10]:(round(v/tot,2) if v is not None else None) for k,v in o.items()})
