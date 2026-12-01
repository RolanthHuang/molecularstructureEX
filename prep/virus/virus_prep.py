"""Prepare icosahedral capsid data (asymmetric unit + BIOMT) for the virus exhibit."""
import sys, json, base64, numpy as np
sys.path.insert(0, '/home/claude/sim')
from dssp import hbond_matrix, assign
from skimage.measure import marching_cubes

def b64(a): return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()

def parse(path):
    atoms, ops, cur = [], {}, None
    in_bm1 = False
    for l in open(path):
        if l.startswith('REMARK 350 BIOMOLECULE:'):
            in_bm1 = l.split(':')[1].strip() == '1'
        if l.startswith('REMARK 350') and 'BIOMT' in l and in_bm1:
            f = l.split(); row = int(f[2][-1]) - 1; n = int(f[3])
            ops.setdefault(n, np.zeros((3, 4)))[row] = [float(x) for x in f[4:8]]
        if l.startswith(('ATOM', 'HETATM')):
            res = l[17:20].strip()
            if res in ('HOH', 'SO4', 'CA', 'NA', 'CL'): continue
            alt = l[16]
            if alt not in (' ', 'A'): continue
            el = l[76:78].strip() or l[12:16].strip()[0]
            if el == 'H': continue
            atoms.append(dict(name=l[12:16].strip(), res=res, ch=l[21], ri=int(l[22:26]), x=np.array([float(l[30:38]), float(l[38:46]), float(l[46:54])]), el=el))
    return atoms, [ops[k] for k in sorted(ops)]

NUC = {'A', 'U', 'G', 'C', 'DA', 'DT', 'DG', 'DC'}
VDW = {'C': 1.7, 'N': 1.55, 'O': 1.52, 'S': 1.8, 'P': 1.8}

def build(path, key):
    atoms, ops = parse(path)
    X = np.array([a['x'] for a in atoms])
    chains = sorted(set(a['ch'] for a in atoms))
    print(key, 'atoms', len(atoms), 'chains', chains, 'ops', len(ops))
    R = np.array([o[:, :3] for o in ops]); T = np.array([o[:, 3] for o in ops])
    cen = X.mean(0)
    allc = np.einsum('kij,j->ki', R, cen) + T
    print('  assembly centre', allc.mean(0).round(2), ' AU centroid radius', np.linalg.norm(allc - allc.mean(0), axis=1).mean().round(1))
    origin = allc.mean(0)
    # shift so the capsid centre is at the origin: x' = x - origin for every generated copy -> T' = T - origin
    T = T - origin
    rad = np.linalg.norm(np.einsum('kij,nj->kni', R, X) + T[:, None, :], axis=2)
    print('  radius min/max', rad.min().round(1), rad.max().round(1))

    out_ch = []
    for ch in chains:
        ca = [a for a in atoms if a['ch'] == ch]
        isna = ca[0]['res'] in NUC
        rids = []
        for a in ca:
            if a['ri'] not in rids: rids.append(a['ri'])
        get = lambda ri, nm: next((a['x'] for a in ca if a['ri'] == ri and a['name'] == nm), None)
        if not isna:
            ok = [ri for ri in rids if all(get(ri, nm) is not None for nm in ('N', 'CA', 'C', 'O'))]
            N_ = np.array([get(ri, 'N') for ri in ok]); CA = np.array([get(ri, 'CA') for ri in ok])
            C_ = np.array([get(ri, 'C') for ri in ok]); O_ = np.array([get(ri, 'O') for ri in ok])
            H = np.zeros_like(N_); has = np.zeros(len(ok), bool)
            res = [next(a['res'] for a in ca if a['ri'] == ri) for ri in ok]
            for i in range(1, len(ok)):
                if res[i] == 'PRO' or ok[i] - ok[i - 1] != 1: continue
                d = C_[i - 1] - O_[i - 1]; H[i] = N_[i] + d / np.linalg.norm(d); has[i] = True
            hb, _ = hbond_matrix(N_, None, C_, O_, H)
            ss = assign(hb & has[None, :], has)
            brk = [i for i in range(1, len(ok)) if ok[i] - ok[i - 1] != 1]
            out_ch.append(dict(id=ch, type='protein', n=len(ok), ca=np.round(CA, 2).ravel().tolist(), c=np.round(C_, 2).ravel().tolist(),
                               o=np.round(O_, 2).ravel().tolist(), ss=ss, breaks=brk, first=ok[0], last=ok[-1]))
            print('  chain', ch, len(ok), 'res', ss.count('H'), 'H', ss.count('E'), 'E', 'breaks', brk)
        else:
            P, C1, BC, BN = [], [], [], []
            for ri in rids:
                ra = [a for a in ca if a['ri'] == ri]
                p = get(ri, 'P'); c1 = get(ri, "C1'") if get(ri, "C1'") is not None else get(ri, 'C1*')
                base = np.array([a['x'] for a in ra if a['name'] in ('N1', 'C2', 'N3', 'C4', 'C5', 'C6', 'N7', 'C8', 'N9')])
                if c1 is None or len(base) < 5: continue
                bc = base.mean(0); nrm = np.linalg.svd(base - bc)[2][2]
                P.append(p if p is not None else get(ri, "O5'") if get(ri, "O5'") is not None else c1); C1.append(c1); BC.append(bc); BN.append(nrm)
            out_ch.append(dict(id=ch, type='rna', n=len(C1), p=np.round(P, 2).ravel().tolist(), c1=np.round(C1, 2).ravel().tolist(),
                               bc=np.round(BC, 2).ravel().tolist(), bn=np.round(BN, 3).ravel().tolist(), res=[next(a['res'] for a in ca if a['ri'] == ri) for ri in rids][:len(C1)]))
            print('  RNA chain', ch, len(C1), 'nt')

    # Gaussian surface of the asymmetric unit
    h, K, pad = 1.0, 1.55, 5.0
    mn, mx = X.min(0) - pad, X.max(0) + pad
    shape = np.ceil((mx - mn) / h).astype(int) + 1
    F = np.zeros(shape, np.float32)
    chid = np.array([chains.index(a['ch']) for a in atoms])
    W = np.zeros((len(chains),) + tuple(shape), np.float32)
    for k, a in enumerate(atoms):
        Rr = VDW.get(a['el'], 1.7) + 0.15; cut = Rr * 1.9
        lo = np.maximum(0, np.floor((a['x'] - cut - mn) / h).astype(int)); hi = np.minimum(shape - 1, np.ceil((a['x'] + cut - mn) / h).astype(int))
        gx = mn[0] + np.arange(lo[0], hi[0] + 1) * h; gy = mn[1] + np.arange(lo[1], hi[1] + 1) * h; gz = mn[2] + np.arange(lo[2], hi[2] + 1) * h
        d2 = (gx[:, None, None] - a['x'][0]) ** 2 + (gy[None, :, None] - a['x'][1]) ** 2 + (gz[None, None, :] - a['x'][2]) ** 2
        v = np.exp(-K * (d2 / Rr ** 2 - 1)); v[d2 > cut * cut] = 0
        F[lo[0]:hi[0] + 1, lo[1]:hi[1] + 1, lo[2]:hi[2] + 1] += v
        W[chid[k], lo[0]:hi[0] + 1, lo[1]:hi[1] + 1, lo[2]:hi[2] + 1] += v
    verts, faces, _, _ = marching_cubes(F, level=1.0, spacing=(h, h, h))
    gxF, gyF, gzF = np.gradient(F, h)
    gv = (verts / h)
    i0 = np.clip(np.floor(gv).astype(int), 0, shape - 2); fr = gv - i0
    def tri(G):  # trilinear interpolation of a gradient component
        out = 0
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1):
                    w = (fr[:, 0] if dx else 1 - fr[:, 0]) * (fr[:, 1] if dy else 1 - fr[:, 1]) * (fr[:, 2] if dz else 1 - fr[:, 2])
                    out = out + w * G[i0[:, 0] + dx, i0[:, 1] + dy, i0[:, 2] + dz]
        return out
    normals = -np.stack([tri(gxF), tri(gyF), tri(gzF)], 1)
    normals /= np.linalg.norm(normals, axis=1, keepdims=True) + 1e-9
    verts += mn
    fn = np.cross(verts[faces[:, 1]] - verts[faces[:, 0]], verts[faces[:, 2]] - verts[faces[:, 0]])
    agree = np.einsum('ij,ij->i', fn, normals[faces[:, 0]] + normals[faces[:, 1]] + normals[faces[:, 2]])
    print('  winding agreement', round(float((agree > 0).mean()), 3))
    if (agree > 0).mean() < 0.5: faces = faces[:, [0, 2, 1]]
    # chain id per vertex: argmax of per-chain density at nearest grid point
    gi = np.clip(np.round((verts - mn) / h).astype(int), 0, shape - 1)
    vch = W[:, gi[:, 0], gi[:, 1], gi[:, 2]].argmax(0).astype(np.uint8)
    print('  surface verts', len(verts), 'tris', len(faces))

    # icosahedral 5-fold axes from the rotations
    axes = []
    for Rk in R:
        ang = np.degrees(np.arccos(np.clip((np.trace(Rk) - 1) / 2, -1, 1)))
        if abs(ang - 72) < 2:
            w, v = np.linalg.eig(Rk); ax = np.real(v[:, np.argmin(np.abs(w - 1))]); ax /= np.linalg.norm(ax)
            if not any(abs(abs(ax @ b) - 1) < 1e-3 for b in axes): axes.append(ax)
    print('  5-fold axes', len(axes))

    q = lambda a, s: np.round(np.asarray(a) * s).astype(np.int16)
    return dict(
        key=key, chains=chains, ch=out_ch,
        ops=[np.round(np.hstack([R[k], T[k][:, None]]), 5).ravel().tolist() for k in range(len(R))],
        atoms=dict(xyz=b64(q(X, 20)), el=''.join(a['el'][0] for a in atoms), ch=b64(chid.astype(np.uint8))),
        surf=dict(pos=b64(q(verts, 20)), nrm=b64(np.round(normals * 127).astype(np.int8)), idx=b64(faces.astype(np.uint16 if len(verts) < 65536 else np.uint32)), ch=b64(vch), nv=len(verts), nf=len(faces)),
        axes5=np.round(np.array(axes), 5).tolist(), rmin=float(rad.min()), rmax=float(rad.max()), natoms=len(atoms),
    )

out = [build('2ms2.pdb', 'ms2'), build('1a34.pdb', 'stmv')]
json.dump(out, open('/home/claude/web/virus_data.json', 'w'), separators=(',', ':'))
import os; print('KB', os.path.getsize('/home/claude/web/virus_data.json') // 1024)
