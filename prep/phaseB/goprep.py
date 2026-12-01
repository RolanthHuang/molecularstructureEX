import gemmi, numpy as np, sys, json
def prep(id, chain=None, out=None):
    st=gemmi.read_structure(f'/home/claude/phaseB/{id}.cif.gz'); st.setup_entities(); st.remove_hydrogens(); st.remove_ligands_and_waters()
    m=st[0]; ch=m[chain] if chain else m[0]
    res=[r for r in ch if r.find_atom('CA','*')]
    ca=np.array([r['CA'][0].pos.tolist() for r in res])
    hx=[];hr=[]
    for i,r in enumerate(res):
        for a in r: hx.append(a.pos.tolist()); hr.append(i)
    hx=np.array(hx);hr=np.array(hr)
    from scipy.spatial import cKDTree
    t=cKDTree(hx); C=set()
    for a,b in t.query_pairs(4.5):
        i,j=sorted((hr[a],hr[b]))
        if j-i>3: C.add((int(i),int(j)))
    C=sorted(C); N=len(res)
    rco=sum(j-i for i,j in C)/(len(C)*N)
    with open(out or f'{id}.params','w') as f:
        f.write(f'{N} {len(C)}\n')
        for p in ca: f.write(f'{p[0]:.4f} {p[1]:.4f} {p[2]:.4f}\n')
        for i,j in C: f.write(f'{i} {j} {np.linalg.norm(ca[i]-ca[j]):.4f}\n')
    return dict(id=id,N=N,nc=len(C),rco=rco,seq=gemmi.one_letter_code([r.name for r in res]))
if __name__=='__main__':
    R=[prep(i) for i in sys.argv[1:]]
    for r in R: print(r['id'],r['N'],r['nc'],round(r['rco'],4))
    json.dump(R,open('goprep.json','w'))
