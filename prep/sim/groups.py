import numpy as np, json
nat=json.load(open('native.json')); C=np.array(nat['contacts'])
A0=np.loadtxt('params.txt',skiprows=1,max_rows=76)
sig=np.linalg.norm(A0[C[:,0]]-A0[C[:,1]],axis=1)
def R(a,b): return set(range(a,b+1))
G={'β1/β2 髮夾':(R(0,7),R(9,17)),'α1 螺旋':(R(21,34),R(21,34)),'β1/β5 平行':(R(0,7),R(62,72)),'β3/β5':(R(38,45),R(62,72)),'β3/β4 髮夾':(R(38,45),R(46,51)),'α1–β 片層堆疊':(R(21,34),R(0,17)|R(38,72))}
masks={k:np.array([(i in a and j in b) or (i in b and j in a) for i,j in C]) for k,(a,b) in G.items()}
def groupQ(traj):
    d=np.linalg.norm(traj[:,C[:,0]]-traj[:,C[:,1]],axis=2)
    f=d<1.2*sig
    return {k:f[:,m].mean(1) for k,m in masks.items()}, f
