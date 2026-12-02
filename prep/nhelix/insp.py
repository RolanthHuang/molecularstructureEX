import gemmi, numpy as np, glob, sys
AA3={'ALA':'A','ARG':'R','ASN':'N','ASP':'D','CYS':'C','GLN':'Q','GLU':'E','GLY':'G','HIS':'H','ILE':'I','LEU':'L','LYS':'K','MET':'M','PHE':'F','PRO':'P','SER':'S','THR':'T','TRP':'W','TYR':'Y','VAL':'V'}
for f in sorted(glob.glob('*.cif.gz')):
    id=f.split('.')[0]
    try:
        doc=gemmi.cif.read(f); blk=doc.sole_block()
        title=(blk.find_value('_struct.title') or '').strip('"\' ')
        st=gemmi.read_structure(f); st.setup_entities(); st.remove_hydrogens(); st.remove_ligands_and_waters()
        m=st[0]; info=[]
        axes=[];cents=[];seqs=[]
        for ch in m:
            ca=np.array([r['CA'][0].pos.tolist() for r in ch if r.find_atom('CA','*')])
            sq=''.join(AA3.get(r.name,'x') for r in ch if r.find_atom('CA','*'))
            if len(ca)<12: continue
            c=ca.mean(0); u,s,vt=np.linalg.svd(ca-c); ax=vt[0]
            if np.dot(ca[-1]-ca[0],ax)<0: ax=-ax
            lin=s[0]/np.sqrt((s**2).sum())
            axes.append(ax);cents.append(c);seqs.append(sq); info.append((ch.name,len(ca),round(float(lin),3)))
        if not axes: print(id,'no helices'); continue
        A=np.array(axes);C=np.array(cents); ref=A[0]
        par=[round(float(np.degrees(np.arccos(np.clip(a@ref,-1,1)))),0) for a in A]
        # bundle axis
        bc=C.mean(0); sgn=np.sign(A@ref); bax=(A*sgn[:,None]).mean(0); bax/=np.linalg.norm(bax)
        rad=[round(float(np.linalg.norm((c-bc)-((c-bc)@bax)*bax)),2) for c in C]
        print(f"{id} n={len(axes)} R0={rad} ang={par} len={[i[1] for i in info]} lin={[i[2] for i in info]}")
        print(f"   {title[:110]}")
        print(f"   seq0={seqs[0][:50]}")
    except Exception as e: print(id,'ERR',e)
