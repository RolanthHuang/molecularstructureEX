import sys, json, gemmi, numpy as np, base64
from scipy.spatial import cKDTree
src = open('/home/claude/drug_in/drug_prep.py').read().split('CFG = [')[0]
exec(src)
s2 = gemmi.read_structure('/home/claude/phaseA/1BL8.cif.gz'); s2.remove_hydrogens()
open('/tmp/_k.pdb', 'w').write(s2.make_pdb_string())
atoms, res_line = parse('/tmp/_k.pdb')
prot = [a for a in atoms if not a['het'] and a['res'] != 'HOH']
ions = [a for a in atoms if a['het'] and a['res'] == 'K']
print(len(prot), 'ions', [(a['ri'], a['x'].round(1).tolist()) for a in ions], res_line)
K = np.array([a['x'] for a in ions])
# axis = principal direction of the 3 ions; check with chain centroids
cen = {c: np.array([a['x'] for a in prot if a['ch'] == c and a['name'] == 'CA']).mean(0) for c in 'ABCD'}
C0 = np.mean(list(cen.values()), 0)
u, s_, vt = np.linalg.svd(np.array(list(cen.values())) - C0); ax = vt[2]   # normal of the plane of the four subunit centroids = 4-fold axis
zfilt = np.mean([a['x'] for a in prot if a['name'] == 'CA' and 75 <= a['ri'] <= 79], 0); zgate = np.mean([a['x'] for a in prot if a['name'] == 'CA' and a['ri'] == 107], 0)
if (zfilt - zgate) @ ax < 0: ax = -ax
perp = lambda v: v - (v @ ax) * ax
ORI = None
ORI = C0
print('axis', ax.round(3), 'ion offsets from axis (Å):', [round(float(np.linalg.norm(perp(k - C0))), 2) for k in K])
ORI = C0
Xp = np.array([a['x'] for a in prot]); Rp = np.array([VDW.get(a['el'], 1.7) for a in prot]); tree = cKDTree(Xp)
z = lambda x: (x - ORI) @ ax
print('ion z (relative to ring centre):', [round(float(z(k)), 2) for k in K])
# pore radius profile (largest sphere within 3 Å of axis, HOLE-like)
zca0 = ((np.array([a['x'] for a in prot if a['name']=='CA']) - ORI) @ ax); zs = np.arange(zca0.min() - 3, zca0.max() + 3.01, 0.5); prof = []
grid = np.array([(i * 0.25, j * 0.25) for i in range(-12, 13) for j in range(-12, 13)])
e1 = np.cross(ax, [1, 0, 0]); e1 /= np.linalg.norm(e1); e2 = np.cross(ax, e1)
for zz in zs:
    c0 = ORI + ax * zz
    P = c0 + grid[:, :1] * e1 + grid[:, 1:] * e2
    d, idx = tree.query(P, k=8)
    rad = (d - Rp[idx]).min(1)
    j = int(np.argmax(rad)); prof.append((float(rad[j]), float(np.linalg.norm(grid[j]))))
r = np.array([p[0] for p in prof]); 
print('r(z) =', [round(v, 1) for v in r[::4]])
print('min r', r.min().round(2), 'at z', zs[r.argmin()])
# filter: residues 75-79; carbonyl O
filt = [a for a in prot if 75 <= a['ri'] <= 79]
coord = []
for i, k in enumerate(K):
    row = []
    for a in prot:
        d = np.linalg.norm(a['x'] - k)
        if d <= 3.4 and a['el'] == 'O': row.append((f"{a['res'].title()}{a['ri']}{a['ch']}", a['name'], round(float(d), 2), a['x'].round(2).tolist()))
    coord.append(sorted(row, key=lambda t: t[2]))
    print('K', i + 1, 'n=', len(row), 'mean d', round(float(np.mean([t[2] for t in row])), 2) if row else None, [(t[0], t[1], t[2]) for t in row])
# ribbons
rib = ribbons(prot)
out_rib = [dict(ch=r['ch'], ri=r['ri'], ca=r['ca'].round(2).ravel().tolist(), c=r['c'].round(2).ravel().tolist(), o=r['o'].round(2).ravel().tolist(), ss=''.join(r['ss']),
                filt=[1 if 75 <= i <= 79 else 0 for i in r['ri']]) for r in rib]
print('chains in ribbons', [(r['ch'], len(r['ri']), ''.join(r['ss']).count('H')) for r in rib])
# sticks for the filter (all atoms of 75-79)
def sticks(L):
    sel = L; b = []
    for i in range(len(sel)):
        for j in range(i + 1, len(sel)):
            if (sel[i]['ch'], sel[i]['ri']) == (sel[j]['ch'], sel[j]['ri']) and np.linalg.norm(sel[i]['x'] - sel[j]['x']) < 1.95: b += [i, j]
            elif sel[i]['ch'] == sel[j]['ch'] and abs(sel[i]['ri'] - sel[j]['ri']) == 1 and {sel[i]['name'], sel[j]['name']} == {'C', 'N'} and np.linalg.norm(sel[i]['x'] - sel[j]['x']) < 1.6: b += [i, j]
    return dict(el=[a['el'] for a in sel], x=[round(float(v), 2) for a in sel for v in a['x']], bonds=b, lab=[f"{a['res'].title()}{a['ri']}{a['ch']}" for a in sel], name=[a['name'] for a in sel])
fs = sticks(filt)
# inner-helix gate residues (A108, A111, V115 etc.) lining the cavity/gate: residues with side chain within 8 Å of axis for z< -2 (below filter)
gate = [a for a in prot if a['ri'] in (100, 104, 107, 108, 111, 115, 118) and a['name'] not in ('N', 'C', 'O')]
gate = [a for a in gate if np.linalg.norm(perp(a['x'] - ORI)) < 9]
gs = sticks(gate); print('gate atoms', len(gs['el']))
# surface coloured by hydrophobicity
X = Xp; els = [a['el'] for a in prot]
v, n, f = gauss_surface(X, els, h=0.8, K=1.55)
t2 = cKDTree(X); _, ia = t2.query(v)
hyd = np.array([KD.get(prot[i]['res'], 0) for i in ia], np.float32); hyd = np.clip((hyd + 4.5) / 9.0, 0, 1) * 255
rad_v = np.linalg.norm(np.array([perp(p - ORI) for p in v]), axis=1)
surf = dict(nv=len(v), pos=b64(np.round(v * 20).astype(np.int16)), nrm=b64(np.round(n * 127).astype(np.int8)), idx=b64(f.astype(np.uint16 if len(v) < 65536 else np.uint32)), hyd=b64(hyd.astype(np.uint8)))
print('surf nv', len(v))
# geometry
ca_all = np.array([a['x'] for a in prot if a['name'] == 'CA'])
zca = z(ca_all)
geom = dict(axis=ax.round(4).tolist(), origin=ORI.round(2).tolist(), zmin=round(float(zca.min()), 1), zmax=round(float(zca.max()), 1), width=round(float(2 * np.percentile(np.linalg.norm([perp(p - ORI) for p in ca_all], axis=1), 99)), 1))
# filter span: Cα of 75..79
fz = z(np.array([a['x'] for a in prot if a['name'] == 'CA' and 75 <= a['ri'] <= 79])); geom['filterZ'] = [round(float(fz.min()), 1), round(float(fz.max()), 1)]
fz0, fz1 = geom['filterZ']; cm = zs < fz0 - 3; cav_i = int(np.argmax(r[cm & (zs > zca0.min())])); zc = zs[cm & (zs > zca0.min())][cav_i]
data = dict(res=res_line, rib=out_rib, filt=fs, gate=gs, ions=[k.round(2).tolist() for k in K], ionZ=[round(float(z(k)), 2) for k in K],
            coord=[[dict(r=t[0], a=t[1], d=t[2], p=t[3]) for t in row] for row in coord],
            prof=dict(z=[round(float(a), 1) for a in zs], r=[round(float(a), 2) for a in r]), surf=surf, geom=geom,
            stats=dict(natoms=len(prot), minR=round(float(r[(zs > fz0 - 1) & (zs < fz1 + 1)].min()), 2), minZ=float(zs[(zs > fz0 - 1) & (zs < fz1 + 1)][r[(zs > fz0 - 1) & (zs < fz1 + 1)].argmin()]), cavR=round(float(r[cm & (zs > zca0.min())].max()), 2), cavZ=float(zc)))
json.dump(data, open('/home/claude/phaseA/kcsa_data.json', 'w'), ensure_ascii=False, separators=(',', ':'))
import os; print('KB', os.path.getsize('/home/claude/phaseA/kcsa_data.json') // 1024, data['stats'], geom)
