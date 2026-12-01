"""Prepare drug–target complexes: ribbons, pocket, surface, ligand, computed interactions, approach path."""
import sys, json, base64, numpy as np
sys.path.insert(0, '/home/claude/sim')
from dssp import hbond_matrix, assign
from skimage.measure import marching_cubes

def b64(a): return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
VDW = {'C': 1.7, 'N': 1.55, 'O': 1.52, 'S': 1.8, 'P': 1.8, 'F': 1.47, 'CL': 1.75, 'BR': 1.85}
COV = {'C': 0.76, 'N': 0.71, 'O': 0.66, 'S': 1.05, 'P': 1.07, 'F': 0.57, 'CL': 1.02, 'BR': 1.2}
KD = {'ILE': 4.5, 'VAL': 4.2, 'LEU': 3.8, 'PHE': 2.8, 'CYS': 2.5, 'MET': 1.9, 'ALA': 1.8, 'GLY': -0.4, 'THR': -0.7, 'SER': -0.8, 'TRP': -0.9, 'TYR': -1.3, 'PRO': -1.6, 'HIS': -3.2, 'GLU': -3.5, 'GLN': -3.5, 'ASP': -3.5, 'ASN': -3.5, 'LYS': -3.9, 'ARG': -4.5}
RINGS = {'PHE': [['CG', 'CD1', 'CD2', 'CE1', 'CE2', 'CZ']], 'TYR': [['CG', 'CD1', 'CD2', 'CE1', 'CE2', 'CZ']],
         'TRP': [['CD2', 'CE2', 'CE3', 'CZ2', 'CZ3', 'CH2'], ['CG', 'CD1', 'NE1', 'CE2', 'CD2']], 'HIS': [['CG', 'ND1', 'CD2', 'CE1', 'NE2']]}

def parse(path):
    atoms, res_line = [], ''
    for l in open(path):
        if l.startswith('REMARK   2 RESOLUTION'): res_line = l[22:].strip()
        if l.startswith(('ATOM', 'HETATM')):
            if l[16] not in (' ', 'A'): continue
            el = (l[76:78].strip() or l[12:16].strip()[0]).upper()
            if el in ('H', 'D'): continue
            atoms.append(dict(het=l.startswith('HETATM'), name=l[12:16].strip(), res=l[17:20].strip(), ch=l[21], ri=int(l[22:26]), ic=l[26],
                              x=np.array([float(l[30:38]), float(l[38:46]), float(l[46:54])]), el=el))
    return atoms, res_line

def ribbons(prot):
    out = []
    for ch in sorted(set(a['ch'] for a in prot)):
        ca = [a for a in prot if a['ch'] == ch]
        keys = []
        for a in ca:
            k = (a['ri'], a['ic'])
            if k not in keys: keys.append(k)
        get = lambda k, nm: next((a['x'] for a in ca if (a['ri'], a['ic']) == k and a['name'] == nm), None)
        ok = [k for k in keys if all(get(k, nm) is not None for nm in ('N', 'CA', 'C', 'O'))]
        # split into continuous segments (C–N distance)
        segs, cur = [], [ok[0]]
        for a, b in zip(ok, ok[1:]):
            if np.linalg.norm(get(a, 'C') - get(b, 'N')) > 2.0: segs.append(cur); cur = [b]
            else: cur.append(b)
        segs.append(cur)
        for sg in segs:
            if len(sg) < 4: continue
            N_ = np.array([get(k, 'N') for k in sg]); CA = np.array([get(k, 'CA') for k in sg]); C_ = np.array([get(k, 'C') for k in sg]); O_ = np.array([get(k, 'O') for k in sg])
            res = [next(a['res'] for a in ca if (a['ri'], a['ic']) == k) for k in sg]
            H = np.zeros_like(N_); has = np.zeros(len(sg), bool)
            for i in range(1, len(sg)):
                if res[i] == 'PRO': continue
                d = C_[i - 1] - O_[i - 1]; H[i] = N_[i] + d / np.linalg.norm(d); has[i] = True
            hb, _ = hbond_matrix(N_, None, C_, O_, H)
            ss = assign(hb & has[None, :], has)
            out.append(dict(ch=ch, ri=[k[0] for k in sg], res=res, ca=CA, c=C_, o=O_, ss=ss))
    return out

def gauss_surface(X, els, h=1.0, K=1.55, pad=5.0):
    mn, mx = X.min(0) - pad, X.max(0) + pad
    shape = np.ceil((mx - mn) / h).astype(int) + 1
    F = np.zeros(shape, np.float32)
    for x, e in zip(X, els):
        Rr = VDW.get(e, 1.7) + 0.15; cut = Rr * 1.9
        lo = np.maximum(0, np.floor((x - cut - mn) / h).astype(int)); hi = np.minimum(shape - 1, np.ceil((x + cut - mn) / h).astype(int))
        gx = mn[0] + np.arange(lo[0], hi[0] + 1) * h; gy = mn[1] + np.arange(lo[1], hi[1] + 1) * h; gz = mn[2] + np.arange(lo[2], hi[2] + 1) * h
        d2 = (gx[:, None, None] - x[0]) ** 2 + (gy[None, :, None] - x[1]) ** 2 + (gz[None, None, :] - x[2]) ** 2
        v = np.exp(-K * (d2 / Rr ** 2 - 1)); v[d2 > cut * cut] = 0
        F[lo[0]:hi[0] + 1, lo[1]:hi[1] + 1, lo[2]:hi[2] + 1] += v
    verts, faces, _, _ = marching_cubes(F, level=1.0, spacing=(h, h, h))
    g = np.gradient(F, h)
    i0 = np.clip(np.round(verts / h).astype(int), 0, shape - 1)
    n = -np.stack([gi[i0[:, 0], i0[:, 1], i0[:, 2]] for gi in g], 1)
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    verts += mn
    fn = np.cross(verts[faces[:, 1]] - verts[faces[:, 0]], verts[faces[:, 2]] - verts[faces[:, 0]])
    if (np.einsum('ij,ij->i', fn, n[faces[:, 0]]) > 0).mean() < 0.5: faces = faces[:, [0, 2, 1]]
    return verts, n, faces

def sasa(X, R, others, Ro, npts=240):
    i = np.arange(npts) + 0.5; phi = np.arccos(1 - 2 * i / npts); th = np.pi * (1 + 5 ** 0.5) * i
    sph = np.stack([np.cos(th) * np.sin(phi), np.sin(th) * np.sin(phi), np.cos(phi)], 1)
    allX = np.vstack([X, others]) if len(others) else X; allR = np.concatenate([R, Ro]) if len(others) else R
    tot = 0
    for k in range(len(X)):
        r = R[k] + 1.4; pts = X[k] + sph * r
        d = np.linalg.norm(pts[:, None, :] - allX[None], axis=2)
        mask = d < (allR + 1.4)[None, :]; mask[:, k] = False
        tot += (~mask.any(1)).mean() * 4 * np.pi * r * r
    return tot

def ring_list(L, bonds):
    n = len(L); adj = [[] for _ in range(n)]
    for a, b in bonds: adj[a].append(b); adj[b].append(a)
    rings = set()
    def dfs(start, cur, path):
        if len(path) > 6: return
        for nb in adj[cur]:
            if nb == start and len(path) >= 5: rings.add(tuple(sorted(path)))
            elif nb not in path and nb > start: dfs(start, nb, path + [nb])
    for s in range(n): dfs(s, s, [s])
    out = []
    for r in rings:
        P = np.array([L[i]['x'] for i in r]); c = P.mean(0); sv = np.linalg.svd(P - c)
        if sv[1][2] < 0.12 and all(L[i]['el'] in ('C', 'N', 'O', 'S') for i in r):
            out.append(dict(atoms=list(r), c=c, n=sv[2][2]))
    return out

def build(cfg):
    atoms, resl = parse(cfg['file'])
    prot = [a for a in atoms if not a['het'] and a['ch'] in cfg['chains']]
    L = [a for a in atoms if a['het'] and a['res'] == cfg['lig'] and a['ch'] == cfg['ligch'] and (cfg.get('ligri') is None or a['ri'] == cfg['ligri'])]
    wat = [a for a in atoms if a['res'] == 'HOH']
    PX = np.array([a['x'] for a in prot]); LX = np.array([a['x'] for a in L])
    center = PX.mean(0)
    print(cfg['key'], 'protein atoms', len(prot), 'ligand atoms', len(L), resl)
    # ligand bonds
    lb = []
    for i in range(len(L)):
        for j in range(i + 1, len(L)):
            d = np.linalg.norm(LX[i] - LX[j])
            if d < COV.get(L[i]['el'], 0.8) + COV.get(L[j]['el'], 0.8) + 0.42: lb.append((i, j))
    rings = ring_list(L, lb)
    # pocket residues (any heavy atom within 4.5 Å)
    dPL = np.linalg.norm(PX[:, None] - LX[None], axis=2)
    pocket = sorted({(prot[k]['ch'], prot[k]['ri'], prot[k]['ic']) for k in np.where(dPL.min(1) < 4.5)[0]})
    pk_atoms = [k for k, a in enumerate(prot) if (a['ch'], a['ri'], a['ic']) in pocket]
    pk_set = set(pk_atoms)
    pb = []
    for ii, k in enumerate(pk_atoms):
        for k2 in pk_atoms[ii + 1:]:
            a, b = prot[k], prot[k2]
            if abs(a['ri'] - b['ri']) > 1 or a['ch'] != b['ch']: continue
            if np.linalg.norm(a['x'] - b['x']) < COV.get(a['el'], .8) + COV.get(b['el'], .8) + 0.42: pb.append((pk_atoms.index(k), pk_atoms.index(k2)))
    # waters bridging (within 3.4 Å of ligand N/O and of protein N/O)
    bw = []
    for w in wat:
        dl = min((np.linalg.norm(w['x'] - l['x']) for l in L if l['el'] in ('N', 'O')), default=9)
        dp = [(np.linalg.norm(w['x'] - p['x']), p) for p in prot if p['el'] in ('N', 'O')]
        dp = [t for t in dp if t[0] < 3.4]
        if dl < 3.4 and dp: bw.append(w)
    lab = lambda p: f"{p['res'].title()}{p['ri']}{'′' if cfg.get('prime') and p['ch'] == cfg['prime'] else ''}"
    inter = []
    # covalent
    for i, l in enumerate(L):
        for k in np.where(dPL[:, i] < 2.05)[0]:
            p = prot[k]; inter.append(dict(t='cov', li=i, p=p['x'], lab=f"{lab(p)} {p['name']}", d=round(float(dPL[k, i]), 2)))
    # H-bonds (geometric: N/O ··· N/O ≤ 3.4 Å)
    for i, l in enumerate(L):
        if l['el'] not in ('N', 'O', 'F'): continue
        for k in np.where(dPL[:, i] < 3.4)[0]:
            p = prot[k]
            if p['el'] in ('N', 'O') and l['el'] != 'F': inter.append(dict(t='hb', li=i, p=p['x'], lab=f"{lab(p)} {p['name']}", d=round(float(dPL[k, i]), 2)))
        for w in bw:
            d = np.linalg.norm(w['x'] - l['x'])
            if d < 3.4: inter.append(dict(t='hbw', li=i, p=w['x'], lab=f"水分子 {w['ri']}", d=round(float(d), 2)))
    # hydrophobic: closest C···C per residue ≤ 4.0
    best = {}
    for i, l in enumerate(L):
        if l['el'] != 'C': continue
        for k in np.where(dPL[:, i] < 4.0)[0]:
            p = prot[k]
            if p['el'] != 'C' or p['name'] in ('C', 'CA'): continue
            key = (p['ch'], p['ri'])
            if key not in best or dPL[k, i] < best[key][0]: best[key] = (dPL[k, i], i, p)
    for d, i, p in best.values(): inter.append(dict(t='hyd', li=i, p=p['x'], lab=f"{lab(p)} {p['name']}", d=round(float(d), 2)))
    # pi stacking
    for r in rings:
        for (ch, ri, ic) in pocket:
            resatoms = [a for a in prot if a['ch'] == ch and a['ri'] == ri and a['ic'] == ic]
            rn = resatoms[0]['res']
            for ring in RINGS.get(rn, []):
                P = [next((a['x'] for a in resatoms if a['name'] == nm), None) for nm in ring]
                if any(p is None for p in P): continue
                P = np.array(P); c = P.mean(0); nrm = np.linalg.svd(P - c)[2][2]
                d = np.linalg.norm(c - r['c']); ang = np.degrees(np.arccos(abs(nrm @ r['n'])))
                if (d < 5.5 and ang < 35) or (d < 6.0 and ang > 55):
                    inter.append(dict(t='pi', li=-1, lc=r['c'], p=c, lab=f"{rn.title()}{ri}{'′' if cfg.get('prime') and ch == cfg['prime'] else ''} 芳香環", d=round(float(d), 2), kind='平行' if ang < 35 else 'T 形'))
    # buried fraction
    LR = np.array([VDW.get(l['el'], 1.7) for l in L])
    near = PX[dPL.min(1) < 12]; nearR = np.array([VDW.get(prot[k]['el'], 1.7) for k in np.where(dPL.min(1) < 12)[0]])
    s_free = sasa(LX, LR, np.zeros((0, 3)), np.zeros(0)); s_cplx = sasa(LX, LR, near, nearR)
    buried = 1 - s_cplx / s_free
    # approach direction: maximal clearance from the ligand centroid
    lc = LX.mean(0)
    best_dir, best_score = None, -1
    rng = np.random.default_rng(0)
    dirs = rng.normal(size=(600, 3)); dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
    for dv in dirs:
        ts = np.linspace(3, 30, 28)
        pts = lc + ts[:, None] * dv
        clear = np.linalg.norm(pts[:, None] - PX[None], axis=2).min(1)
        score = clear[:10].min() * 2 + clear.min() + 0.3 * (dv @ (lc - center)) / np.linalg.norm(lc - center)
        if score > best_score: best_score, best_dir = score, dv
    # surface
    sv, sn, sf = gauss_surface(PX, [a['el'] for a in prot])
    dsl = np.linalg.norm(sv[:, None] - LX[None], axis=2).min(1)
    # nearest protein atom -> residue hydrophobicity
    from scipy.spatial import cKDTree
    tree = cKDTree(PX); _, nn = tree.query(sv)
    hyd = np.array([KD.get(prot[k]['res'], 0) for k in nn], np.float32)
    rib = ribbons(prot)
    print('  pocket', len(pocket), 'interactions', {t: sum(1 for x in inter if x['t'] == t) for t in ('cov', 'hb', 'hbw', 'hyd', 'pi')}, 'buried %.2f' % buried, 'surf', len(sv), 'rings', len(rings))
    for x in inter:
        if x['t'] in ('cov', 'hb', 'hbw', 'pi'): print('   ', x['t'], L[x['li']]['name'] if x['li'] >= 0 else 'ring', '->', x['lab'], x['d'], x.get('kind', ''))
    C0 = center
    r3 = lambda v: [round(float(t), 3) for t in (np.asarray(v) - C0)]
    q = lambda a: np.round(np.asarray(a) * 20).astype(np.int16)
    return dict(
        key=cfg['key'], res=resl,
        rib=[dict(ch=r['ch'], ss=r['ss'], ri=r['ri'], ca=np.round(r['ca'] - C0, 2).ravel().tolist(), c=np.round(r['c'] - C0, 2).ravel().tolist(), o=np.round(r['o'] - C0, 2).ravel().tolist()) for r in rib],
        lig=dict(el=[l['el'] for l in L], name=[l['name'] for l in L], x=np.round(LX - C0, 3).ravel().tolist(), bonds=[i for b in lb for i in b], rings=[dict(a=r['atoms'], c=r3(r['c']), n=[round(float(t), 3) for t in r['n']]) for r in rings]),
        pocket=dict(list=[dict(ch=c, ri=ri, name=next(a['res'] for a in prot if a['ch'] == c and a['ri'] == ri), lab=f"{next(a['res'] for a in prot if a['ch'] == c and a['ri'] == ri).title()}{ri}{'′' if cfg.get('prime') and c == cfg['prime'] else ''}") for c, ri, ic in pocket],
                    el=[prot[k]['el'] for k in pk_atoms], name=[prot[k]['name'] for k in pk_atoms], res=[prot[k]['res'] for k in pk_atoms], ri=[prot[k]['ri'] for k in pk_atoms], ch=[prot[k]['ch'] for k in pk_atoms],
                    x=np.round(np.array([prot[k]['x'] for k in pk_atoms]) - C0, 3).ravel().tolist(), bonds=[i for b in pb for i in b]),
        water=[r3(w['x']) for w in bw],
        inter=[dict(t=x['t'], li=x['li'], p=r3(x['p']), lc=r3(x['lc']) if 'lc' in x else None, lab=x['lab'], d=x['d'], kind=x.get('kind')) for x in inter],
        buried=round(float(buried), 3), sasaFree=round(float(s_free), 1),
        approach=[round(float(t), 4) for t in best_dir], ligc=r3(lc),
        surf=dict(nv=len(sv), pos=b64(q(sv - C0)), nrm=b64(np.round(sn * 127).astype(np.int8)), idx=b64(sf.astype(np.uint16 if len(sv) < 65536 else np.uint32)),
                  dl=b64(np.clip(np.round(dsl * 4), 0, 255).astype(np.uint8)), hyd=b64(np.round((hyd + 4.5) / 9 * 255).astype(np.uint8))),
        natoms=len(prot), nres=sum(len(r['ri']) for r in rib),
    )

CFG = [
    dict(key='indinavir', file='h_1hsg.pdb', chains='AB', lig='MK1', ligch='B', prime='B'),
    dict(key='imatinib', file='h_1iep.pdb', chains='A', lig='STI', ligch='A'),
    dict(key='nirmatrelvir', file='7si9.pdb', chains='A', lig='4WI', ligch='A'),
    dict(key='donepezil', file='h_1eve.pdb', chains='A', lig='E20', ligch='A'),
    dict(key='methotrexate', file='h_4dfr.pdb', chains='A', lig='MTX', ligch='A'),
]
out = [build(c) for c in CFG]
json.dump(out, open('/home/claude/web/drug_data.json', 'w'), ensure_ascii=False, separators=(',', ':'))
import os; print('KB', os.path.getsize('/home/claude/web/drug_data.json') // 1024)
