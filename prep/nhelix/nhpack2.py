"""Data-calibrated united-side-chain packing model for parallel helical bundles.

Particles: backbone heavy atoms (r = 1.7 A) + one sphere per residue at the
side-chain centroid (radius from residue volume, centroid distance from CA
measured on real coiled coils).

Inter-chain energy per residue:
  repulsion  KREP * [ sum max(0, 3.1 - d_bb)^2
                    + sum max(0, LBS*(1.7 + r_j) - d_bs)^2
                    + sum max(0, LSS*(r_i + r_j) - d_ss)^2 ]
  attraction -EPS * sum_apolar exp(-(d_ss - D0)^2 / (2 SIG^2))

All five constants are measured on 15 real bundles (nhcal2.json / nhstat.py):
  LSS = 0.842  closest approach of side-chain spheres, as a fraction of r_i+r_j
               (<1 because real side chains interdigitate rather than bump)
  LBS = 1.07   same for backbone vs side chain
  3.1 A        closest inter-chain backbone heavy-atom approach
  D0  = 5.4 A  mode of the first-shell apolar centroid-centroid distance
  SIG = 1.1 A  its width (first shell runs 4.0-7.7 A, then a clear minimum)

No information about any target structure enters, so the optimum over R0 at
each N is a prediction that can be scored against the real bundles.
"""
import sys; sys.path[:0] = ['/home/claude/phaseB', '/home/claude/phaseB/nh']
import numpy as np, json
import nhgen as G

CAL = json.load(open('/home/claude/phaseB/nh/nhcal2.json'))
RAD = {k: float(v) for k, v in CAL['RAD'].items()}
CENT = {k: float(v) for k, v in CAL['CENT'].items() if k in RAD}
RBB = 1.7
LSS, LBS, BBF = 0.842, 1.07, 3.1
D0, SIG = 5.4, 1.1
KREP, EPS = 2.0, 1.0
HARD_SS, HARD_BB = 0.70, 2.6
APOLAR = {'ALA', 'VAL', 'LEU', 'ILE', 'MET', 'PHE', 'TRP', 'CYS', 'TYR'}
HEPT = 'abcdefg'

PATTERNS = {
    'type1-ad':   dict(a='LEU', d='ILE', e='ALA', g='GLU', b='LYS', c='ALA', f='GLN'),
    'type2-ade':  dict(a='LEU', d='ILE', e='ILE', g='GLU', b='LYS', c='ALA', f='GLN'),
    'type2-adg':  dict(a='LEU', d='ILE', e='ALA', g='LEU', b='LYS', c='ALA', f='GLN'),
    'type3-adeg': dict(a='LEU', d='ILE', e='ILE', g='LEU', b='LYS', c='ALA', f='GLN'),
    'allIle-ad':  dict(a='ILE', d='ILE', e='ALA', g='GLU', b='LYS', c='ALA', f='GLN'),
    'allLeu-ad':  dict(a='LEU', d='LEU', e='ALA', g='GLU', b='LYS', c='ALA', f='GLN'),
    'ala-core':   dict(a='ALA', d='ALA', e='ALA', g='GLU', b='LYS', c='ALA', f='GLN'),
    'big-ad':     dict(a='PHE', d='LEU', e='ALA', g='GLU', b='LYS', c='ALA', f='GLN'),
}


def seq_of(pat, L, start=0):
    p = PATTERNS[pat]
    return [p[HEPT[(start + i) % 7]] for i in range(L)]


def particles(n, R0, rpt, phi, seq, L, orient=None):
    g = G.gen(n, R0, rpt, phi, L, orient=orient)
    bb = np.concatenate([g[a] for a in ('N', 'CA', 'C', 'O')], axis=1)      # (n,4L,3)
    u = g['CB'] - g['CA']
    u /= np.linalg.norm(u, axis=-1, keepdims=True)
    cd = np.array([CENT.get(s, 1.9) for s in seq])[None, :, None]
    sc = g['CA'] + u * cd
    return g, bb, sc


def score(n, bb, sc, rr, ap, sym=True):
    L = sc.shape[1]
    S = rr[:, None] + rr[None, :]
    apap = np.outer(ap, ap)
    Erep = 0.0; att = 0.0
    bbmin = 1e9; ssrat = 9.0
    bur = np.zeros(L)
    pairs = [(0, j) for j in range(1, n)] if sym else \
            [(i, j) for i in range(n) for j in range(i + 1, n)]
    w = (n / 2.0) if sym else 1.0
    for i, j in pairs:
        D = np.linalg.norm(bb[i][:, None] - bb[j][None], axis=-1)
        bbmin = min(bbmin, float(D.min()))
        Erep += float((np.maximum(BBF - D, 0) ** 2).sum())
        Ds = np.linalg.norm(sc[i][:, None] - sc[j][None], axis=-1)
        ssrat = min(ssrat, float((Ds / S).min()))
        Erep += float((np.maximum(LSS * S - Ds, 0) ** 2).sum())
        Db = np.linalg.norm(bb[i][:, None] - sc[j][None], axis=-1)
        Erep += float((np.maximum(LBS * (RBB + rr[None, :]) - Db, 0) ** 2).sum())
        Db2 = np.linalg.norm(bb[j][:, None] - sc[i][None], axis=-1)
        Erep += float((np.maximum(LBS * (RBB + rr[None, :]) - Db2, 0) ** 2).sum())
        wgt = np.exp(-((Ds - D0) ** 2) / (2 * SIG ** 2)) * apap
        att += float(wgt.sum())
        bur += wgt.sum(1) + wgt.sum(0)
    nres = n * L
    E = (KREP * Erep * w - EPS * att * w) / nres
    return dict(E=E, Erep=KREP * Erep * w / nres, Eatt=-EPS * att * w / nres,
                cont=att * w / nres, bbmin=bbmin, ssrat=ssrat,
                hard=bool(bbmin < HARD_BB or ssrat < HARD_SS),
                bur=float(bur.mean()))


def lumen_of(bb, sc, rr, n):
    pts = np.concatenate([bb.reshape(-1, 3), sc.reshape(-1, 3)])
    prad = np.concatenate([np.full(bb.shape[0] * bb.shape[1], RBB), np.tile(rr, n)])
    zs = pts[:, 2]
    lo, hi = np.percentile(zs, 25), np.percentile(zs, 75)
    free = []
    for z in np.arange(lo, hi + 1e-9, 0.6):
        dz = np.abs(zs - z); m = dz < prad
        if not m.any(): continue
        rh = np.sqrt(np.maximum(prad[m] ** 2 - dz[m] ** 2, 0))
        free.append(float((np.hypot(pts[m, 0], pts[m, 1]) - rh).min()))
    return float(np.median(free)) if free else float('nan')


def opt(n, rpt, pat='type1-ad', L=21, R0s=None, dphi=6.0, start=0, orient=None, keep=False):
    seq = seq_of(pat, L, start)
    rr = np.array([RAD.get(s, 2.0) for s in seq])
    ap = np.array([s in APOLAR for s in seq])
    if R0s is None:
        s = 2 * np.sin(np.pi / n)
        R0s = np.arange(max(3.0, 6.0 / s - 1.5), 13.5 / s + 2.0 + 1e-9, 0.2)
    rows = []
    for R0 in R0s:
        p = G.params(R0, rpt)
        if p['strain'] >= 0.98: continue
        best = None
        for phi in np.arange(0, 360, dphi):
            g, bb, sc = particles(n, R0, rpt, float(phi), seq, L, orient)
            s = score(n, bb, sc, rr, ap, sym=orient is None)
            if s['hard']: continue
            if best is None or s['E'] < best['E']:
                best = dict(s, phi=float(phi), _bb=bb, _sc=sc)
        if best is None: continue
        bb = best.pop('_bb'); sc = best.pop('_sc')
        best.update(R0=float(R0), lumen=lumen_of(bb, sc, rr, n), alpha=p['alpha'],
                    pitch=p['pitch'], hand=p['hand'], strain=p['strain'],
                    rpt=float(rpt), n=n, pat=pat,
                    dnn=float(2 * R0 * np.sin(np.pi / n)))
        rows.append(best)
    return rows, (min(rows, key=lambda r: r['E']) if rows else None)


OBS = {2: [4.74, 4.90], 3: [5.99, 6.39, 6.52], 4: [7.36, 7.49], 5: [8.45, 8.47],
       6: [8.90, 9.06, 9.17, 9.21], 7: [9.77], 8: [10.98]}

if __name__ == '__main__':
    import time
    t0 = time.time()
    pats = sys.argv[1].split(',') if len(sys.argv) > 1 else ['type1-ad']
    for pat in pats:
        print(f"\n=== core pattern {pat} ===")
        print(f"{'N':>2s} {'rpt':>5s} {'R0*':>5s} {'obsR0':>6s} {'dR0':>6s} {'phi':>4s} "
              f"{'alpha':>6s} {'E/res':>7s} {'cont':>5s} {'lumen':>5s} {'dnn':>5s} {'ssrat':>5s}")
        errs = []
        for n in range(2, 9):
            bb_ = None
            for rpt in [3.46, 3.50, 3.54, 3.58, 3.62]:
                rows, b = opt(n, rpt, pat)
                if b and (bb_ is None or b['E'] < bb_['E']): bb_ = b
            if not bb_: continue
            ob = float(np.mean(OBS[n])) if n in OBS else float('nan')
            errs.append(bb_['R0'] - ob)
            print(f"{n:2d} {bb_['rpt']:5.2f} {bb_['R0']:5.2f} {ob:6.2f} {bb_['R0']-ob:+6.2f} "
                  f"{bb_['phi']:4.0f} {bb_['alpha']:6.2f} {bb_['E']:7.3f} {bb_['cont']:5.2f} "
                  f"{bb_['lumen']:5.2f} {bb_['dnn']:5.2f} {bb_['ssrat']:5.2f}")
        if errs:
            print(f"R0 prediction error: mean {np.mean(errs):+.2f} A, "
                  f"MAE {np.mean(np.abs(errs)):.2f} A, max |err| {np.max(np.abs(errs)):.2f} A")
    print(f"{time.time()-t0:.0f}s")
