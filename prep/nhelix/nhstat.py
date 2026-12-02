"""Measure inter-chain contact statistics on the real bundles, so the packing
energy used for design is calibrated on data rather than guessed:
 - closest approach of backbone heavy atoms between neighbouring helices
 - closest approach of CB atoms
 - CB-CB distance distribution for apolar pairs that face the core
Outputs nhcal.json with the floors and the contact cutoff.
"""
import sys; sys.path[:0] = ['/home/claude/phaseB', '/home/claude/phaseB/nh']
import gemmi, numpy as np, glob, json
from nhgeom import NAMES
from nhreal import full, AA3
from nhgeom import local_axis, bundle_frame, cyl, W

BB = {'N', 'CA', 'C', 'O'}


def stats(path):
    chains, X, cid = full(path)
    if len(chains) < 2: return None
    for c in chains: c['axp'] = local_axis(c['ca'])
    c0, ax = bundle_frame(chains)
    e1 = np.cross(ax, [0., 0., 1.])
    if np.linalg.norm(e1) < .3: e1 = np.cross(ax, [1., 0., 0.])
    e1 /= np.linalg.norm(e1); e2 = np.cross(ax, e1)
    n = len(chains)
    # per-chain backbone and CB arrays
    bb, cb, ap, inw = [], [], [], []
    for c in chains:
        b = []
        for r in c['res']:
            for a in r:
                if a.name in BB: b.append(a.pos.tolist())
        bb.append(np.array(b))
        cb.append(c['cb'])
        ap.append(np.array([s in 'AVLIMFWCY' for s in c['seq']]))
        # inward-facing test
        axp = c['axp']; half = (W - 1) // 2; ii = []
        for t in range(len(c['ca'])):
            j = min(max(t - half, 0), len(axp) - 1)
            a_pt = axp[j]
            d = axp[min(j + 1, len(axp) - 1)] - axp[max(j - 1, 0)]
            d /= np.linalg.norm(d) + 1e-9
            v = c['cb'][t] - c['ca'][t]; v -= d * (v @ d)
            w = (c0 + ((a_pt - c0) @ ax) * ax) - a_pt; w -= d * (w @ d)
            nv, nw = np.linalg.norm(v), np.linalg.norm(w)
            ii.append(float(np.degrees(np.arccos(np.clip(v @ w / (nv * nw + 1e-9), -1, 1))))
                      if nv > 1e-6 and nw > 1e-6 else 180.)
        inw.append(np.array(ii))
    bbmin, cbmin, core_d, all_d = 1e9, 1e9, [], []
    for i in range(n):
        for j in range(i + 1, n):
            D = np.linalg.norm(bb[i][:, None] - bb[j][None], axis=-1)
            bbmin = min(bbmin, float(D.min()))
            Dc = np.linalg.norm(cb[i][:, None] - cb[j][None], axis=-1)
            if Dc.size: cbmin = min(cbmin, float(Dc.min()))
            m = np.outer(ap[i], ap[j]) & (Dc < 14)
            all_d += Dc[Dc < 14].tolist()
            mc = m & np.outer(inw[i] < 70, inw[j] < 70)
            core_d += Dc[mc].tolist()
    return dict(n=n, bbmin=round(bbmin, 2), cbmin=round(cbmin, 2),
                core_d=core_d, all_d=all_d,
                ncore=int(sum((v < 70).sum() for v in inw)))


if __name__ == '__main__':
    res, CORE, BBM, CBM = {}, [], [], []
    for f in sorted(glob.glob('a_*.cif.gz')):
        id = f[2:].split('.')[0]
        try: s = stats(f)
        except Exception as e:
            print(id, 'ERR', type(e).__name__, e); continue
        if not s: continue
        nm = NAMES.get(id, ('?', 0))[0]
        cd = np.array(s['core_d'])
        q = np.percentile(cd, [1, 5, 25, 50]) if cd.size else [np.nan] * 4
        print(f"{id} {nm:20s} N={s['n']} bbmin={s['bbmin']:5.2f} cbmin={s['cbmin']:5.2f} "
              f"core CB-CB p1/p5/p25/med={q[0]:5.2f}/{q[1]:5.2f}/{q[2]:5.2f}/{q[3]:5.2f} "
              f"ncore={s['ncore']:3d} npair<8A={int((cd<8).sum()):4d}")
        res[id] = dict(n=s['n'], bbmin=s['bbmin'], cbmin=s['cbmin'], ncore=s['ncore'],
                       core_lt8=int((cd < 8).sum()))
        CORE += s['core_d']; BBM.append(s['bbmin']); CBM.append(s['cbmin'])
    CORE = np.array(CORE)
    cal = dict(bb_floor=round(float(np.percentile(BBM, 5)), 2),
               bb_floor_min=round(float(min(BBM)), 2),
               cb_floor=round(float(np.percentile(CBM, 5)), 2),
               cb_floor_min=round(float(min(CBM)), 2),
               core_p1=round(float(np.percentile(CORE, 1)), 2),
               core_p5=round(float(np.percentile(CORE, 5)), 2),
               core_mode=round(float(np.median(CORE[CORE < 10])), 2),
               per_structure=res)
    print('\ncalibration', {k: v for k, v in cal.items() if k != 'per_structure'})
    h, e = np.histogram(CORE[CORE < 14], bins=28, range=(0, 14))
    print('core CB-CB histogram (0-14 A, 0.5 A bins):')
    print(' '.join(f"{int(x)}" for x in h))
    json.dump(cal, open('nhcal.json', 'w'))
