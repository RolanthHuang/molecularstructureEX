"""Calibrate a united-side-chain packing model on the real bundles.

Representation: backbone heavy atoms (r = 1.7 A) + one sphere per residue at the
side-chain centroid, radius from the residue's volume. Measures, over all
inter-chain pairs in 15 real bundles:
  * d / (r_i + r_j) for side-chain pairs      -> hard-contact scale lambda
  * the same for backbone-side-chain pairs
  * apolar centroid-centroid distance distribution -> well centre and width
  * centroid distance from CA per residue type (so the model places them right)
"""
import sys; sys.path[:0] = ['/home/claude/phaseB', '/home/claude/phaseB/nh']
import numpy as np, glob, json
from nhreal import full
from nhgeom import NAMES

VOL = {'ALA':88.6,'VAL':140.0,'LEU':166.7,'ILE':166.7,'ASN':114.1,'GLN':143.8,'GLU':138.4,
       'LYS':168.6,'ARG':173.4,'MET':162.9,'SER':89.0,'THR':116.1,'TYR':193.6,'PHE':189.9,
       'TRP':227.8,'ASP':111.1,'HIS':153.2,'GLY':60.1,'CYS':108.5,'PRO':112.7}
RAD = {k: (3 * max(v - 60.1, 10) / 4 / np.pi) ** (1 / 3) for k, v in VOL.items()}
APOLAR = {'ALA','VAL','LEU','ILE','MET','PHE','TRP','CYS','TYR'}
BBN = {'N', 'CA', 'C', 'O'}
RBB = 1.7

ratios_ss, ratios_bs, ap_d, cent_d = [], [], [], {}
per = {}
for f in sorted(glob.glob('a_*.cif.gz')):
    id = f[2:].split('.')[0]
    chains, _, _ = full(f)
    if len(chains) < 2: continue
    bbs, scs, rs, aps = [], [], [], []
    for c in chains:
        b = []
        for r in c['res']:
            for a in r:
                if a.name in BBN: b.append(a.pos.tolist())
        bbs.append(np.array(b))
        scs.append(c['sc'])
        rs.append(np.array([RAD.get(r.name, 2.0) for r in c['res']]))
        aps.append(np.array([r.name in APOLAR for r in c['res']]))
        for r, s in zip(c['res'], c['sc']):
            if r.name == 'GLY': continue
            cent_d.setdefault(r.name, []).append(float(np.linalg.norm(s - r['CA'][0].pos.tolist())))
    n = len(chains); rss, rbs, apd = [], [], []
    for i in range(n):
        for j in range(i + 1, n):
            D = np.linalg.norm(scs[i][:, None] - scs[j][None], axis=-1)
            S = rs[i][:, None] + rs[j][None]
            m = D < 14
            rss += (D[m] / S[m]).tolist()
            am = np.outer(aps[i], aps[j]) & (D < 14)
            apd += D[am].tolist()
            Db = np.linalg.norm(bbs[i][:, None] - scs[j][None], axis=-1)
            Sb = RBB + rs[j][None]
            mb = Db < 12
            rbs += (Db[mb] / np.broadcast_to(Sb, Db.shape)[mb]).tolist()
            Db2 = np.linalg.norm(bbs[j][:, None] - scs[i][None], axis=-1)
            Sb2 = RBB + rs[i][None]
            mb2 = Db2 < 12
            rbs += (Db2[mb2] / np.broadcast_to(Sb2, Db2.shape)[mb2]).tolist()
    ratios_ss += rss; ratios_bs += rbs; ap_d += apd
    per[id] = dict(n=n, ss_p1=round(float(np.percentile(rss, 1)), 3),
                   ss_min=round(float(min(rss)), 3),
                   bs_p1=round(float(np.percentile(rbs, 1)), 3))
    print(f"{id} {NAMES.get(id,('?',0))[0]:20s} N={n} sc/sc d/sigma p0.5/p1/p5={np.percentile(rss,[0.5,1,5]).round(3)} "
          f"bb/sc p1={per[id]['bs_p1']:.3f}")

ss = np.array(ratios_ss); bs = np.array(ratios_bs); apd = np.array(ap_d)
lam = float(np.percentile(ss, 1))
h, e = np.histogram(apd[apd < 14], bins=28, range=(0, 14))
mid = (e[:-1] + e[1:]) / 2
peak = mid[np.argmax(h[:20])]
sel = apd[(apd > peak - 2.5) & (apd < peak + 2.5)]
cal = dict(lam_ss=round(lam, 3), lam_ss_p05=round(float(np.percentile(ss, 0.5)), 3),
           lam_bs=round(float(np.percentile(bs, 1)), 3),
           D0=round(float(peak), 2), SIG=round(float(sel.std()), 2),
           RBB=RBB, RAD={k: round(v, 2) for k, v in RAD.items()},
           CENT={k: round(float(np.median(v)), 2) for k, v in sorted(cent_d.items())},
           per_structure=per)
print('\nlambda_ss(p1) =', cal['lam_ss'], ' lambda_bs(p1) =', cal['lam_bs'],
      ' apolar centroid well D0 =', cal['D0'], 'SIG =', cal['SIG'])
print('apolar centroid-centroid histogram 0-14 A:', ' '.join(str(int(x)) for x in h))
print('CENT:', cal['CENT'])
json.dump(cal, open('nhcal2.json', 'w'))
