"""Nucleotide-pair templates from the Dickerson–Drew dodecamer (1BNA) + average step transform."""
import numpy as np, json
from scipy.spatial.transform import Rotation as Rot

atoms = []
for l in open('1bna.pdb'):
    if l.startswith('ATOM'):
        atoms.append(dict(name=l[12:16].strip(), res=l[17:20].strip(), ch=l[21], ri=int(l[22:26]),
                          x=np.array([float(l[30:38]), float(l[38:46]), float(l[46:54])]), el=(l[76:78].strip() or l[12:16].strip()[0])))
def resatoms(ri): return [a for a in atoms if a['ri'] == ri]
def get(ri, nm): return [a['x'] for a in atoms if a['ri'] == ri and a['name'] == nm][0]
BASE = {'N9', 'C8', 'N7', 'C5', 'C6', 'N6', 'O6', 'N1', 'C2', 'N2', 'N3', 'C4', 'O4', 'N4', 'O2', 'C7', 'C5M'}

def frame(i):
    j = 25 - i
    c1, c2 = get(i, "C1'"), get(j, "C1'")
    o = 0.5 * (c1 + c2)
    y = (c1 - c2); y /= np.linalg.norm(y)
    pts = np.array([a['x'] for a in resatoms(i) + resatoms(j) if a['name'] in BASE])
    pts = pts - pts.mean(0)
    z = np.linalg.svd(pts)[2][2]
    nxt = get(i + 1, "C1'") - c1 if i < 12 else c1 - get(i - 1, "C1'")
    if z @ nxt < 0: z = -z
    z = z - (z @ y) * y; z /= np.linalg.norm(z)
    x = np.cross(y, z)
    return o, np.stack([x, y, z])  # rows = axes

F = {i: frame(i) for i in range(1, 13)}
# average step transform in local coordinates over central steps
Rs, ts = [], []
for i in range(2, 11):
    (o1, R1), (o2, R2) = F[i], F[i + 1]
    Rl = R2 @ R1.T          # rows of R2 expressed... (world -> local1 -> local2)
    Rloc = R1 @ R2.T        # rotation taking local2 axes into local1 coords
    Rs.append(Rot.from_matrix(Rloc.T)); ts.append(R1 @ (o2 - o1))
Rm = Rot.from_quat(np.mean([r.as_quat() * np.sign(r.as_quat()[3]) for r in Rs], axis=0))
tm = np.mean(ts, axis=0)
rv = Rm.as_rotvec()
print('step: twist(deg about local z approx)', np.degrees(np.linalg.norm(rv)), 'axis', rv / np.linalg.norm(rv), 't', tm)

TEMPL = {'A': 6, 'T': 7, 'G': 10, 'C': 9}
out = {'step': {'R': Rm.as_matrix().tolist(), 't': tm.tolist()}, 'tpl': {}}
for b, i in TEMPL.items():
    j = 25 - i
    o, R = F[i]
    def loc(ri, strand):
        return [dict(n=a['name'], e=a['el'], s=strand, p=[round(float(v), 3) for v in R @ (a['x'] - o)]) for a in resatoms(ri)]
    out['tpl'][b] = loc(i, 0) + loc(j, 1)
    print(b, resatoms(i)[0]['res'], '+', resatoms(j)[0]['res'], len(out['tpl'][b]), 'atoms')

# test: build random 20-mer, check O3'-P links
def build(seq):
    Rk, ok = np.eye(3), np.zeros(3)
    Rstep = Rm.as_matrix()
    allp = []
    for k, b in enumerate(seq):
        for a in out['tpl'][b]:
            allp.append((k, a['s'], a['n'], ok + Rk.T @ np.array(a['p'])))
        ok = ok + Rk.T @ tm
        Rk = Rstep @ Rk
    return allp
seq = 'ATGCGTACGTTAGCCATGCA'
P = build(seq)
d1, d2 = [], []
for k in range(len(seq) - 1):
    o3 = [p for (kk, s, n, p) in P if kk == k and s == 0 and n == "O3'"][0]
    pn = [p for (kk, s, n, p) in P if kk == k + 1 and s == 0 and n == 'P'][0]
    d1.append(np.linalg.norm(o3 - pn))
    o3b = [p for (kk, s, n, p) in P if kk == k + 1 and s == 1 and n == "O3'"][0]
    pb = [p for (kk, s, n, p) in P if kk == k and s == 1 and n == 'P'][0]
    d2.append(np.linalg.norm(o3b - pb))
print('strand I O3-P', np.round(d1, 2)); print('strand II O3-P', np.round(d2, 2))
json.dump(out, open('/home/claude/web/bdna_tpl.json', 'w'), separators=(',', ':'))

# ---------- v2: shared sugar-phosphate backbone, base-specific bases, bond-preserving step ----------
from scipy.optimize import minimize
BB = {"P", "OP1", "OP2", "O5'", "C5'", "C4'", "O4'", "C3'", "O3'", "C2'", "C1'"}
sh = out['tpl']['A']
shared = {s: {a['n']: np.array(a['p']) for a in sh if a['s'] == s and a['n'] in BB} for s in (0, 1)}
tpl2 = {}
for b, lst in out['tpl'].items():
    res = []
    for s in (0, 1):
        own = {a['n']: np.array(a['p']) for a in lst if a['s'] == s}
        off = shared[s]["C1'"] - own["C1'"]
        for n_, p in shared[s].items():
            el = [a['e'] for a in sh if a['s'] == s and a['n'] == n_][0]
            res.append(dict(n=n_, e=el, s=s, p=p))
        for a in lst:
            if a['s'] == s and a['n'] not in BB:
                res.append(dict(n=a['n'], e=a['e'], s=s, p=np.array(a['p']) + off))
    tpl2[b] = res
Rstep = Rm.as_matrix()
t2 = tm.copy()
# keep the crystal-average step (rise 3.33 Å) and instead relax each strand's P so that O3'–P = 1.61 Å
def fixP(s, prevO3):
    bb = shared[s]
    tgt = [(prevO3, 1.61), (bb["O5'"], 1.60), (bb['OP1'], 1.49), (bb['OP2'], 1.49)]
    f = lambda x: sum((np.linalg.norm(x - q) - d) ** 2 for q, d in tgt)
    x = minimize(f, bb['P']).x
    print('strand', s, 'P moved', round(float(np.linalg.norm(x - bb['P'])), 3), [round(float(np.linalg.norm(x - q)), 3) for q, _ in tgt])
    return x
newP0 = fixP(0, Rstep @ (shared[0]["O3'"] - t2))
newP1 = fixP(1, t2 + Rstep.T @ shared[1]["O3'"])
for b, lst in tpl2.items():
    for a in lst:
        if a['n'] == 'P': a['p'] = newP0 if a['s'] == 0 else newP1
out2 = {'step': {'R': Rstep.tolist(), 't': t2.tolist()},
        'tpl': {b: [dict(n=a['n'], e=a['e'], s=a['s'], p=[round(float(v), 3) for v in a['p']]) for a in lst] for b, lst in tpl2.items()}}
# check base-pair H-bond distances
HBP = {'A': [('N6', 'O4'), ('N1', 'N3')], 'T': [('O4', 'N6'), ('N3', 'N1')], 'G': [('O6', 'N4'), ('N1', 'N3'), ('N2', 'O2')], 'C': [('N4', 'O6'), ('N3', 'N1'), ('O2', 'N2')]}
for b, lst in tpl2.items():
    P0 = {a['n']: a['p'] for a in lst if a['s'] == 0}; P1 = {a['n']: a['p'] for a in lst if a['s'] == 1}
    print(b, [round(float(np.linalg.norm(P0[x] - P1[y])), 2) for x, y in HBP[b]], 'glyco I', round(float(np.linalg.norm(P0["C1'"] - P0.get('N9', P0.get('N1')))), 2))
out2['hb'] = HBP
json.dump(out2, open('/home/claude/web/bdna_tpl.json', 'w'), separators=(',', ':'))
