import sys, json, gemmi, numpy as np, io, base64
from scipy.spatial import cKDTree
src = open('/home/claude/drug_in/drug_prep.py').read().split('CFG = [')[0]
exec(src)
orig_parse = parse
s2 = gemmi.read_structure('/home/claude/phaseA/1VFB.cif.gz'); s2.remove_hydrogens()
open('/tmp/_ab.pdb', 'w').write(s2.make_pdb_string())
atoms, res_line = orig_parse('/tmp/_ab.pdb')
prot = [a for a in atoms if not a['het'] and a['res'] != 'HOH']
wat = [a for a in atoms if a['res'] == 'HOH']
print('prot atoms', len(prot), 'waters', len(wat), res_line)
MOL = lambda a: 1 if a['ch'] == 'C' else 0
ab = [a for a in prot if a['ch'] in 'AB']; ag = [a for a in prot if a['ch'] == 'C']
seqs = {}
for ch in 'ABC':
    ks = []
    for a in prot:
        if a['ch'] == ch and (a['ri'], a['ic']) not in ks: ks.append((a['ri'], a['ic']))
    seqs[ch] = ks
print({k: len(v) for k, v in seqs.items()})
one = {'ALA':'A','ARG':'R','ASN':'N','ASP':'D','CYS':'C','GLN':'Q','GLU':'E','GLY':'G','HIS':'H','ILE':'I','LEU':'L','LYS':'K','MET':'M','PHE':'F','PRO':'P','SER':'S','THR':'T','TRP':'W','TYR':'Y','VAL':'V'}
def seqstr(ch):
    return ''.join(one.get(next(a['res'] for a in prot if a['ch'] == ch and (a['ri'], a['ic']) == k), 'X') for k in seqs[ch])
CDRM = {('A', 'L1'): 'RASGNIHNYLA', ('A', 'L2'): 'YTTTLAD', ('A', 'L3'): 'QHFWSTPRT', ('B', 'H1'): 'GFSLTGYGVN', ('B', 'H2'): 'MIWGDGNTDYNSALKS', ('B', 'H3'): 'ERDYRLDY'}
cdr = {}   # (ch, ri, ic) -> name
for (ch, nm), m in CDRM.items():
    s = seqstr(ch); i = s.index(m)
    for k in seqs[ch][i:i + len(m)]: cdr[(ch,) + k] = nm
    print(ch, nm, m, seqs[ch][i][0], '-', seqs[ch][i + len(m) - 1][0])
resname = {(a['ch'], a['ri'], a['ic']): a['res'] for a in prot}
lab = lambda a: f"{a['res'].title()}{a['ri']}" + ('' if a['ch'] == 'C' else ('L' if a['ch'] == 'A' else 'H'))
rib = ribbons(prot)
for r in rib:
    r['cdr'] = [cdr.get((r['ch'], ri, ' '), '') for ri in r['ri']]
    r['mol'] = 1 if r['ch'] == 'C' else 0
    print(r['ch'], len(r['ri']), ''.join(r['ss']).count('E'), ''.join(r['ss']).count('H'))
# ---- interface contacts
XA = np.array([a['x'] for a in ab]); XG = np.array([a['x'] for a in ag])
tA, tG = cKDTree(XA), cKDTree(XG)
pairs = tA.query_ball_tree(tG, 4.5)
inter = []
HB = ('N', 'O'); POS = {('LYS','NZ'), ('ARG','NH1'), ('ARG','NH2'), ('ARG','NE')}; NEG = {('ASP','OD1'), ('ASP','OD2'), ('GLU','OE1'), ('GLU','OE2')}
hydC = set()
seenhyd = set()
for i, js in enumerate(pairs):
    for j in js:
        a, g = ab[i], ag[j]; d = float(np.linalg.norm(a['x'] - g['x']))
        if a['el'] in HB and g['el'] in HB and d <= 3.4:
            sb = ((a['res'], a['name']) in POS and (g['res'], g['name']) in NEG) or ((a['res'], a['name']) in NEG and (g['res'], g['name']) in POS)
            inter.append(dict(t='sb' if sb else 'hb', a=a['x'].round(2).tolist(), b=g['x'].round(2).tolist(), la=lab(a), lb=lab(g), na=a['name'], nb=g['name'], d=round(d, 2), cdr=cdr.get((a['ch'], a['ri'], a['ic']), '')))
        elif a['el'] == 'C' and g['el'] == 'C' and d <= 4.0:
            key = (a['ch'], a['ri'], g['ri'])
            if key in seenhyd: continue
            seenhyd.add(key)
            inter.append(dict(t='hyd', a=a['x'].round(2).tolist(), b=g['x'].round(2).tolist(), la=lab(a), lb=lab(g), na=a['name'], nb=g['name'], d=round(d, 2), cdr=cdr.get((a['ch'], a['ri'], a['ic']), '')))
# salt bridges up to 4.0 (N–O)
for i, js in enumerate(pairs):
    for j in js:
        a, g = ab[i], ag[j]; d = float(np.linalg.norm(a['x'] - g['x']))
        sb = ((a['res'], a['name']) in POS and (g['res'], g['name']) in NEG) or ((a['res'], a['name']) in NEG and (g['res'], g['name']) in POS)
        if sb and 3.4 < d <= 4.0:
            inter.append(dict(t='sb', a=a['x'].round(2).tolist(), b=g['x'].round(2).tolist(), la=lab(a), lb=lab(g), na=a['name'], nb=g['name'], d=round(d, 2), cdr=cdr.get((a['ch'], a['ri'], a['ic']), '')))
# water-mediated: waters within 3.4 of N/O on both sides
W = np.array([w['x'] for w in wat]); wt = cKDTree(W)
isNO = lambda L: np.array([a['el'] in HB for a in L])
NOA, NOG = isNO(ab), isNO(ag)
iw = []
for wi, w in enumerate(wat):
    da = [(i, np.linalg.norm(ab[i]['x'] - w['x'])) for i in tA.query_ball_point(w['x'], 3.4) if NOA[i]]
    dg = [(j, np.linalg.norm(ag[j]['x'] - w['x'])) for j in tG.query_ball_point(w['x'], 3.4) if NOG[j]]
    if da and dg: iw.append(wi); i, d1 = min(da, key=lambda t: t[1]); j, d2 = min(dg, key=lambda t: t[1])
    if da and dg:
        inter.append(dict(t='hbw', a=ab[i]['x'].round(2).tolist(), b=ag[j]['x'].round(2).tolist(), w=w['x'].round(2).tolist(), la=lab(ab[i]), lb=lab(ag[j]), na=ab[i]['name'], nb=ag[j]['name'], d=round(d1 + d2, 2), cdr=cdr.get((ab[i]['ch'], ab[i]['ri'], ab[i]['ic']), '')))
print('interface waters', len(iw))
cnt = {t: sum(1 for x in inter if x['t'] == t) for t in ('hb', 'sb', 'hyd', 'hbw')}; print(cnt)
# ---- buried surface area
R = lambda L: np.array([VDW.get(a['el'], 1.7) for a in L])
sA = sasa(XA, R(ab), np.zeros((0, 3)), np.zeros(0)); sG = sasa(XG, R(ag), np.zeros((0, 3)), np.zeros(0))
cA = sasa(XA, R(ab), XG, R(ag)); cG = sasa(XG, R(ag), XA, R(ab))
dbA, dbG = sA - cA, sG - cG; print('dBSA ab/ag', round(dbA), round(dbG))
# interface residues
def ifres(L, tree):
    out = {}
    for a in L:
        if tree.query_ball_point(a['x'], 4.5): out.setdefault((a['ch'], a['ri'], a['ic']), a['res'])
    return out
fa = ifres(ab, tG); fg = ifres(ag, tA)
print('paratope res', len(fa), 'epitope res', len(fg))
# CDR contribution by dBSA-ish: count contacts residues per CDR
percdr = {}
for k in fa: percdr[cdr.get(k, 'fw')] = percdr.get(cdr.get(k, 'fw'), 0) + 1
print(percdr)
# ---- side chains of interface residues
BB = {'N', 'C', 'O'}
def sidegroup(L, keys):
    sel = [a for a in L if (a['ch'], a['ri'], a['ic']) in keys and a['name'] not in BB]
    idx = {id(a): i for i, a in enumerate(sel)}
    bonds = []
    for i in range(len(sel)):
        for j in range(i + 1, len(sel)):
            if (sel[i]['ch'], sel[i]['ri']) == (sel[j]['ch'], sel[j]['ri']) and np.linalg.norm(sel[i]['x'] - sel[j]['x']) < 1.95: bonds += [i, j]
    # connect CA-CB across: CA present as sel (name CA not in BB) ok
    return dict(el=[a['el'] for a in sel], x=[round(float(v), 2) for a in sel for v in a['x']], bonds=bonds,
                lab=[lab(a) for a in sel], cdr=[cdr.get((a['ch'], a['ri'], a['ic']), '') for a in sel])
sideA = sidegroup(ab, fa); sideG = sidegroup(ag, fg)
# ---- surfaces (per molecule), colour class and interface flag
def surf(L, other_tree, clsf):
    X = np.array([a['x'] for a in L]); els = [a['el'] for a in L]
    v, n, f = gauss_surface(X, els, h=0.9, K=1.55)
    t = cKDTree(X); _, ia = t.query(v)
    cls = np.array([clsf(L[i]) for i in ia], np.uint8)
    d, _ = other_tree.query(v); ifc = np.clip((6.0 - d) / 6.0, 0, 1) * 255
    return dict(nv=len(v), pos=b64(np.round(v * 20).astype(np.int16)), nrm=b64(np.round(n * 127).astype(np.int8)),
                idx=b64(f.astype(np.uint16 if len(v) < 65536 else np.uint32)), cls=b64(cls), ifc=b64(ifc.astype(np.uint8)))
surfA = surf(ab, tG, lambda a: (0 if a['ch'] == 'A' else 1) if cdr.get((a['ch'], a['ri'], a['ic']), '') == '' else 2 + int(cdr[(a['ch'], a['ri'], a['ic'])][1]) - 1 + (0 if a['ch'] == 'A' else 3))
surfG = surf(ag, tA, lambda a: 0)
print('surf nv', surfA['nv'], surfG['nv'])
# geometry
ia = np.array([a['x'] for a in ab if (a['ch'], a['ri'], a['ic']) in fa]).mean(0); ig = np.array([a['x'] for a in ag if (a['ch'], a['ri'], a['ic']) in fg]).mean(0)
nrm = ig - ia; nrm /= np.linalg.norm(nrm)
mid = (ia + ig) / 2
# push HEL along nrm: how far until no atom pair < 4.5 -> use 30
def sep_ok():
    for dd in np.arange(0, 40, 1.0):
        if tA.query_ball_tree(cKDTree(XG + nrm * dd), 4.5) and not any(tA.query_ball_tree(cKDTree(XG + nrm * dd), 4.5)): return dd
d = dict(res=res_line, rib=[dict(mol=r['mol'], ch=r['ch'], ri=r['ri'], res=r['res'], ca=r['ca'].round(2).ravel().tolist(), c=r['c'].round(2).ravel().tolist(), o=r['o'].round(2).ravel().tolist(), ss=''.join(r['ss']), cdr=r['cdr']) for r in rib],
         sideA=sideA, sideG=sideG, surfA=surfA, surfG=surfG, inter=inter, water=[wat[i]['x'].round(2).tolist() for i in iw],
         stats=dict(dbsaA=round(dbA), dbsaG=round(dbG), nHb=cnt['hb'], nSb=cnt['sb'], nHyd=cnt['hyd'], nW=len(iw), nPara=len(fa), nEpi=len(fg), percdr=percdr,
                    natoms=len(prot), nres=[len(seqs[c]) for c in 'ABC']),
         geom=dict(normal=nrm.round(4).tolist(), mid=mid.round(2).tolist(), ia=ia.round(2).tolist(), ig=ig.round(2).tolist()),
         para=sorted(f"{v.title()}{k[1]}{'L' if k[0]=='A' else 'H'}" for k, v in fa.items()), epi=sorted((f"{v.title()}{k[1]}" for k, v in fg.items()), key=lambda s: int(''.join(c for c in s if c.isdigit()))))
json.dump(d, open('/home/claude/phaseA/ab_data.json', 'w'), ensure_ascii=False, separators=(',', ':'))
import os; print('KB', os.path.getsize('/home/claude/phaseA/ab_data.json') // 1024)
print('epi', d['epi']); print('para', d['para'])
