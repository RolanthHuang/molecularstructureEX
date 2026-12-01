import numpy as np
D2R=np.pi/180
def nerf(a,b,c,bond,ang,tor):
    bc=c-b; bc/=np.linalg.norm(bc); n=np.cross(b-a,bc); n/=np.linalg.norm(n); m=np.cross(n,bc)
    d2=np.array([-bond*np.cos(ang*D2R), bond*np.sin(ang*D2R)*np.cos(tor*D2R), bond*np.sin(ang*D2R)*np.sin(tor*D2R)])
    return c+ d2[0]*bc + d2[1]*m + d2[2]*n
def ideal_helix(n=24,phi=-57.8,psi=-47.0):
    N=[np.array([0,0,0.])];CA=[np.array([1.458,0,0.])];C=[CA[0]+np.array([0.55,1.42,0])]
    O=[];CB=[]
    for i in range(n):
        if i>0:
            N.append(nerf(N[-1],CA[-1],C[-1],1.329,116.2,psi))
            CA.append(nerf(CA[-1],C[-1],N[-1],1.458,121.7,180.0))
            C.append(nerf(C[-1],N[-1],CA[-1],1.525,111.2,phi))
    # O and CB
    for i in range(n):
        nxt = N[i+1] if i+1<n else nerf(N[i],CA[i],C[i],1.329,116.2,psi)
        O.append(nerf(nxt,CA[i],C[i],1.231,120.5,180.0))
        CB.append(nerf(C[i],N[i],CA[i],1.53,110.5,-122.6))
    return {k:np.array(v) for k,v in dict(N=N,CA=CA,C=C,O=O,CB=CB).items()}
def helix_axis(CA):
    # local axis points via bisector method
    P=[]
    for i in range(1,len(CA)-1):
        b=(CA[i-1]-CA[i])+(CA[i+1]-CA[i]); P.append(CA[i]+b/np.linalg.norm(b)*0)  # placeholder
    c=CA.mean(0); u,s,vt=np.linalg.svd(CA-c); ax=vt[0]
    if np.dot(CA[-1]-CA[0],ax)<0: ax=-ax
    # refine: center so that CA radial distance constant -> fit circle in projection
    Pp=CA-c-np.outer((CA-c)@ax,ax)
    e1=np.cross(ax,[1,0,0]); e1/=np.linalg.norm(e1); e2=np.cross(ax,e1)
    xy=np.c_[Pp@e1,Pp@e2]; A=np.c_[2*xy,np.ones(len(xy))]; bb=(xy**2).sum(1)
    sol=np.linalg.lstsq(A,bb,rcond=None)[0]; cen=c+sol[0]*e1+sol[1]*e2
    return cen,ax
h=ideal_helix()
cen,ax=helix_axis(h['CA'])
def cyl(X):
    v=X-cen; z=v@ax; r=v-np.outer(z,ax); return np.linalg.norm(r,axis=1), r, z
rCA,vCA,zCA=cyl(h['CA'])
OFF={}
for k in ['N','CA','C','O','CB']:
    r,v,z=cyl(h[k]); dph=[];dz=[]
    for i in range(4,20):
        u=vCA[i]/np.linalg.norm(vCA[i]); w=np.cross(ax,u)
        dph.append(np.arctan2(v[i]@w, v[i]@u)); dz.append(z[i]-zCA[i])
    OFF[k]=(float(np.mean(r[4:20])), float(np.degrees(np.mean(dph))), float(np.mean(dz)))
rise=float(np.mean(np.diff(zCA[4:20])))
tw=[]
for i in range(4,19):
    u=vCA[i];w=np.cross(ax,u/np.linalg.norm(u)); tw.append(np.degrees(np.arctan2(vCA[i+1]@w,vCA[i+1]@u/1)))
if __name__=='__main__':
    print('rise',rise,'twist',np.mean(tw)); print(OFF)

def gen(n,R0,P,phi1,L,orient=None,dz=None,phis=None,w1=102.857,d=None,atoms=('N','CA','C','O','CB')):
    """Crick-style bundle. returns dict atom->(n,L,3). Left-handed supercoil for P>0."""
    d = d or rise
    al=np.arctan2(2*np.pi*R0,P)  # pitch angle
    kap=d*np.sin(al)/R0; hz=d*np.cos(al)
    orient=orient or [1]*n; dz=dz or [0]*n; phis=phis or [phi1]*n
    out={a:np.zeros((n,L,3)) for a in atoms}
    for k in range(n):
        th0=2*np.pi*k/n; sg=orient[k]
        for t in range(L):
            s=sg*(t - (L-1)/2) + dz[k]/hz
            th=th0 - s*kap; Cp=np.array([R0*np.cos(th),R0*np.sin(th),s*hz])
            T=np.array([R0*np.sin(th)*kap, -R0*np.cos(th)*kap, hz])*sg; T/=np.linalg.norm(T)
            uo=np.array([np.cos(th),np.sin(th),0.]); uo-=T*(uo@T); uo/=np.linalg.norm(uo)
            v=np.cross(T,uo)
            for a in atoms:
                r,dp,zz=OFF[a]; ps=(w1*t+phis[k]+dp)*D2R
                out[a][k,t]=Cp+r*(np.cos(ps)*uo+np.sin(ps)*v)+zz*T
    return out
def kabsch(P,Q):
    pc=P.mean(0);qc=Q.mean(0); H=(P-pc).T@(Q-qc); U,S,Vt=np.linalg.svd(H); dd=np.sign(np.linalg.det(Vt.T@U.T))
    Dm=np.diag([1,1,dd]); R=Vt.T@Dm@U.T; return R,pc,qc, np.sqrt((( (P-pc)@R.T - (Q-qc))**2).sum(1).mean())
