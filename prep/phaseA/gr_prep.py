import sys, json, gemmi, numpy as np, base64
from scipy.spatial import cKDTree
src = open('/home/claude/drug_in/drug_prep.py').read().split('CFG = [')[0]
exec(src)
s2 = gemmi.read_structure('/home/claude/phaseA/1AON.cif.gz'); s2.remove_hydrogens()
open('/tmp/_gr.pdb', 'w').write(s2.make_pdb_string())
atoms, res_line = parse('/tmp/_gr.pdb')
prot = [a for a in atoms if not a['het']]
adp = [a for a in atoms if a['het'] and a['res'] == 'ADP']
mg = [a for a in atoms if a['het'] and a['res'] == 'MG']
print('prot', len(prot), 'adp atoms', len(adp), res_line)
CIS = 'ABCDEFG'; TRANS = 'HIJKLMN'; ES = 'OPQRSTU'
ca = {c: np.array([a['x'] for a in prot if a['ch'] == c and a['name'] == 'CA']) for c in CIS + TRANS + ES}
cen = {c: ca[c].mean(0) for c in ca}
cC = np.mean([cen[c] for c in CIS], 0); cT = np.mean([cen[c] for c in TRANS], 0); cE = np.mean([cen[c] for c in ES], 0)
ax = cT - cC; Lr = np.linalg.norm(ax); ax /= Lr   # points from cis toward trans
print('ring separation', round(Lr, 1), 'GroES offset from cis ring along axis', round(float((cE - cC) @ ax), 1))
# which ring touches GroES?
tr = cKDTree(np.array([a['x'] for a in prot if a['ch'] in ES]))
for nm, grp in (('A-G', CIS), ('H-N', TRANS)):
    X = np.array([a['x'] for a in prot if a['ch'] in grp])
    print(nm, 'contacts with GroES', sum(len(v) > 0 for v in tr.query_ball_point(X, 4.0)))
# 7-fold sanity: angles of ring chain centroids around axis
def perp(v): return v - (v @ ax) * ax
ref = perp(cen['A'] - cC); ref /= np.linalg.norm(ref); ref2 = np.cross(ax, ref)
ang = lambda c: np.degrees(np.arctan2(perp(cen[c] - cC) @ ref2, perp(cen[c] - cC) @ ref)) % 360
print('cis angles', sorted(round(ang(c)) for c in CIS))
# domains by residue number (Braig 1994 / Xu 1997): equatorial 2-133 & 409-525, intermediate 134-190 & 365-408, apical 191-364
def dom(ri): return 2 if 191 <= ri <= 364 else 1 if (134 <= ri <= 190 or 365 <= ri <= 408) else 0
rib = ribbons(prot)
out_rib = []
for r in rib:
    c = r['ch']; ring = 0 if c in CIS else 1 if c in TRANS else 2
    out_rib.append(dict(ch=c, ring=ring, ri=r['ri'], ca=r['ca'].round(2).ravel().tolist(), c=r['c'].round(2).ravel().tolist(), o=r['o'].round(2).ravel().tolist(), ss=''.join(r['ss']),
                        dom=[dom(i) if ring < 2 else 3 for i in r['ri']]))

perp_arr = lambda V: V - (V @ ax)[:, None] * ax[None]
Xall = np.array([a['x'] for a in prot]); chs = np.array([a['ch'] for a in prot]); Rall = np.array([VDW.get(a['el'], 1.7) for a in prot])
tree = cKDTree(Xall)
npts = 120
i_ = np.arange(npts) + 0.5; phi_ = np.arccos(1 - 2 * i_ / npts); th_ = np.pi * (1 + 5 ** 0.5) * i_
SPH = np.stack([np.cos(th_) * np.sin(phi_), np.sin(th_) * np.sin(phi_), np.cos(phi_)], 1)
def sasa_atoms(idx, mask):
    """SASA per atom (idx) when only atoms with mask True are present."""
    out = np.zeros(len(idx))
    for n, k in enumerate(idx):
        r = Rall[k] + 1.4; pts = Xall[k] + SPH * r
        nb = [j for j in tree.query_ball_point(Xall[k], r + 1.7 + 1.4 + 0.1) if j != k and mask[j]]
        if not nb: out[n] = 4 * np.pi * r * r; continue
        d = np.linalg.norm(pts[:, None, :] - Xall[nb][None], axis=2)
        free = ~(d < (Rall[nb] + 1.4)[None]).any(1)
        out[n] = free.mean() * 4 * np.pi * r * r
    return out
isES = np.isin(chs, list(ES)); isCIS = np.isin(chs, list(CIS)); isTR = np.isin(chs, list(TRANS))
# --- GroES / cis-ring interface
tES = cKDTree(Xall[isES]); tCIS = cKDTree(Xall[isCIS])
near_es = np.array([i for i in np.where(isES)[0] if tCIS.query_ball_point(Xall[i], 6.0)])
near_ci = np.array([i for i in np.where(isCIS)[0] if tES.query_ball_point(Xall[i], 6.0)])
sA = sasa_atoms(near_es, isES).sum(); cA = sasa_atoms(near_es, isES | isCIS).sum()
sB = sasa_atoms(near_ci, isCIS).sum(); cB = sasa_atoms(near_ci, isES | isCIS).sum()
bsa_es, bsa_ci = sA - cA, sB - cB
print('BSA GroES side', round(bsa_es), 'cis-ring side', round(bsa_ci), 'near atoms', len(near_es), len(near_ci))
# contacts GroES residue -- GroEL residue (<=4.0, C-C / any)
from collections import Counter
cnt = Counter(); pair_ch = {}
for i in np.where(isES)[0]:
    for j in tCIS.query_ball_point(Xall[i], 4.0):
        jj = np.where(isCIS)[0][j]
        key = (prot[i]['res'], prot[i]['ri'], prot[jj]['res'], prot[jj]['ri'])
        cnt[key] += 1; pair_ch.setdefault(key, set()).add(prot[jj]['ch'])
res_pairs = {}
for (r1, i1, r2, i2), n in cnt.items():
    res_pairs.setdefault((r1, i1), Counter())[(r2, i2)] += n
print('GroES residues touching cis ring:', len(res_pairs))
top = sorted(((sum(c.values()), k, c.most_common(2)) for k, c in res_pairs.items()), reverse=True)[:12]
for t in top: print(t)
# GroEL residues contacting GroES, by residue number, counted over the 7 chains
gl = Counter()
for (r1, i1, r2, i2), n in cnt.items(): gl[(r2, i2)] += len(pair_ch[(r1, i1, r2, i2)])
print('GroEL residues contacting GroES (unique number):', len(gl))
print(sorted(gl.items(), key=lambda t: -t[1])[:15])
# --- cavity-lining apical hydrophobic residues, per ring
KDH = {'ILE', 'VAL', 'LEU', 'PHE', 'MET', 'ALA', 'CYS', 'TRP'}
byres = {}
for k, a in enumerate(prot): byres.setdefault((a['ch'], a['ri'], a['ic']), []).append(k)
def lining(group):
    rows = {}
    cG = {c: (cC if c in CIS else cC + ax * Lr) for c in group}
    mask_all = np.ones(len(prot), bool)
    for (ch, ri, ic), ks in byres.items():
        if ch not in group or not (191 <= ri <= 364) or prot[ks[0]]['res'] not in KDH: continue
        names = {prot[k]['name']: k for k in ks}
        if 'CA' not in names: continue
        sc = [k for k in ks if prot[k]['name'] not in ('N', 'C', 'O', 'CA')]
        if not sc: continue
        ca_ = Xall[names['CA']]; scx = Xall[sc].mean(0)
        o = cG[ch]
        rad = lambda x: np.linalg.norm((x - o) - ((x - o) @ ax) * ax)
        if rad(scx) > rad(ca_) - 1.5: continue    # side chain must point toward the axis
        sa = sasa_atoms(np.array(sc), mask_all).sum()
        if sa < 15: continue
        rows.setdefault((prot[ks[0]]['res'], ri), []).append((ch, sa))
    return rows
Lc = lining(CIS); Lt = lining(TRANS)
def summ(L): return sorted(((k, len(v), float(np.mean([s for _, s in v]))) for k, v in L.items() if len(v) >= 5), key=lambda t: t[0][1])
print('cis lining (>=5 chains):', [(f'{k[0]}{k[1]}', n, round(s)) for k, n, s in summ(Lc)])
print('trans lining (>=5 chains):', [(f'{k[0]}{k[1]}', n, round(s)) for k, n, s in summ(Lt)])
# --- geometry numbers
radC = np.linalg.norm(perp_arr(np.vstack([ca[c] for c in CIS + TRANS]) - cC), axis=1)
zall = (Xall - cC) @ ax
geom = dict(axis=ax.round(4).tolist(), cisC=cC.round(2).tolist(), transC=cT.round(2).tolist(), esC=cE.round(2).tolist(), ringSep=round(Lr, 1), esOff=round(float((cE - cC) @ ax), 1),
            outerD=round(float(2 * np.percentile(radC, 99)), 1), zmin=round(float(zall.min()), 1), zmax=round(float(zall.max()), 1))
print(geom)
# --- ADP / Mg
def bonds_of(L, cut=1.95):
    X = np.array([a['x'] for a in L]); b = []
    for i in range(len(L)):
        for j in range(i + 1, len(L)):
            if np.linalg.norm(X[i] - X[j]) < cut: b += [i, j]
    return b
adpL = []
for c in CIS:
    L = [a for a in adp if a['ch'] == c]
    if not L: continue
    adpL.append(dict(ch=c, el=[a['el'] for a in L], x=[round(float(v), 2) for a in L for v in a['x']], bonds=bonds_of(L)))
mgL = [[round(float(v), 2) for v in a['x']] for a in mg]
# lining side chains to draw (cis and trans) from selected residues with >=5 chain occurrence
def sticks_for(L, group):
    keys = {k for k, n, s in summ(L)}; ks_ = []
    for (ch, ri, ic), ks in byres.items():
        if ch in group and (prot[ks[0]]['res'], ri) in keys: ks_ += [k for k in ks if prot[k]['name'] not in ('N', 'C', 'O')]
    sel = ks_; idm = {k: i for i, k in enumerate(sel)}; b = []
    for i, k in enumerate(sel):
        for j in range(i + 1, len(sel)):
            kk = sel[j]
            if (prot[k]['ch'], prot[k]['ri']) == (prot[kk]['ch'], prot[kk]['ri']) and np.linalg.norm(Xall[k] - Xall[kk]) < 1.95: b += [i, j]
    return dict(el=[prot[k]['el'] for k in sel], x=[round(float(v), 2) for k in sel for v in Xall[k]], bonds=b)
data = dict(res=res_line, rib=out_rib, adp=adpL, mg=mgL, geom=geom,
            sideCis=sticks_for(Lc, CIS), sideTrans=sticks_for(Lt, TRANS),
            linCis=[dict(r=f'{k[0].title()}{k[1]}', n=n, sasa=round(s)) for k, n, s in summ(Lc)], linTrans=[dict(r=f'{k[0].title()}{k[1]}', n=n, sasa=round(s)) for k, n, s in summ(Lt)],
            esTop=[dict(es=f'{k[0].title()}{k[1]}', n=n, partners=[f'{p[0][0].title()}{p[0][1]}' for p in pc]) for n, k, pc in top],
            contactEL=[dict(r=f'{k[0].title()}{k[1]}', n=n) for k, n in sorted(gl.items(), key=lambda t: -t[1])[:12]],
            stats=dict(natoms=len(prot), nres=[524 * 7, 524 * 7, 97 * 7], bsaEs=round(bsa_es), bsaCis=round(bsa_ci), nEsRes=len(res_pairs), nGlRes=len(gl), nAdp=len(adpL)))
json.dump(data, open('/home/claude/phaseA/gr_data.json', 'w'), ensure_ascii=False, separators=(',', ':'))
import os; print('KB', os.path.getsize('/home/claude/phaseA/gr_data.json') // 1024)
