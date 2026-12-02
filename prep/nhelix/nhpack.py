"""Calibrated packing model for parallel helical bundles.

Energy per residue, inter-chain only:
    E = [ krep * ( sum max(0, BBF - d_bb)^2 + sum max(0, CBF - d_cb)^2 )
          - eps * sum_apolar exp(-(d_cb - D0)^2 / 2 SIG^2) ] / Nres
BBF, CBF and DCUT are measured on 15 real bundles (nhcal.json):
    BBF = 3.1 A   closest inter-chain backbone heavy-atom approach
    CBF = 3.5 A   closest inter-chain CB approach
    D0   = 6.2 A  mode of the first-shell core apolar CB-CB distribution
    SIG  = 1.3 A  its width (the reward is a well at the observed distance,
                  so squeezing helices closer than nature does is not rewarded)
Only the backbone and CB are used - both rigid given the backbone - so no
rotamer guessing enters. Nothing about any target structure is used, so the
optimum over R0 is a prediction that can be checked against the real bundles.
"""
import sys; sys.path[:0] = ['/home/claude/phaseB', '/home/claude/phaseB/nh']
import numpy as np, json
import nhgen as G

BBF, CBF, DCUT = 3.1, 3.5, 7.5
D0, SIG = 6.2, 1.3        # measured mode/width of core apolar CB-CB distances
HARD_BB, HARD_CB = 2.6, 3.35
KREP, EPS = 2.0, 1.0
HEPT = 'abcdefg'
APOLAR = {'ALA','VAL','LEU','ILE','MET','PHE','TRP','CYS','TYR'}
PATTERNS = {
    'type1-ad':   dict(a='LEU', d='ILE', e='ALA', g='GLU', b='LYS', c='ALA', f='GLN'),
    'type2-ade':  dict(a='LEU', d='ILE', e='ILE', g='GLU', b='LYS', c='ALA', f='GLN'),
    'type2-adg':  dict(a='LEU', d='ILE', e='ALA', g='LEU', b='LYS', c='ALA', f='GLN'),
    'type3-adeg': dict(a='LEU', d='ILE', e='ILE', g='LEU', b='LYS', c='ALA', f='GLN'),
    'allIle-ad':  dict(a='ILE', d='ILE', e='ALA', g='GLU', b='LYS', c='ALA', f='GLN'),
    'allAla':     dict(a='ALA', d='ALA', e='ALA', g='ALA', b='ALA', c='ALA', f='ALA'),
}


def seq_of(pat, L, start=0):
    p = PATTERNS[pat]
    return [p[HEPT[(start + i) % 7]] for i in range(L)]


def build(n, R0, rpt, phi, L, orient=None):
    g = G.gen(n, R0, rpt, phi, L, orient=orient)
    bb = np.concatenate([g[a] for a in ('N', 'CA', 'C', 'O')], axis=1)   # (n,4L,3)
    return g, bb, g['CB']


def score(n, bb, cb, ap, sym=True):
    """ap: boolean (L,) apolar mask. Uses N-fold symmetry when sym."""
    L = cb.shape[1]
    apap = np.outer(ap, ap)
    Erep = 0.0; natt = 0
    bbmin = 1e9; cbmin = 1e9
    pairs = [(0, j) for j in range(1, n)] if sym else \
            [(i, j) for i in range(n) for j in range(i + 1, n)]
    w = (n / 2.0) if sym else 1.0
    for i, j in pairs:
        D = np.linalg.norm(bb[i][:, None] - bb[j][None], axis=-1)
        bbmin = min(bbmin, float(D.min()))
        Erep += KREP * float((np.maximum(BBF - D, 0) ** 2).sum())
        Dc = np.linalg.norm(cb[i][:, None] - cb[j][None], axis=-1)
        cbmin = min(cbmin, float(Dc.min()))
        Erep += KREP * float((np.maximum(CBF - Dc, 0) ** 2).sum())
        natt += float(np.exp(-((Dc[apap] - D0) ** 2) / (2 * SIG ** 2)).sum())
    nres = n * L
    E = (Erep * w - EPS * natt * w) / nres
    return dict(E=E, Erep=Erep * w / nres, natt=natt * w, cont_per_res=natt * w / nres,
                bbmin=bbmin, cbmin=cbmin,
                hard=bool(bbmin < HARD_BB or cbmin < HARD_CB))


def lumen(bb, cb, rad=1.7):
    pts = np.concatenate([bb.reshape(-1, 3), cb.reshape(-1, 3)])
    zs = pts[:, 2]
    lo, hi = np.percentile(zs, 25), np.percentile(zs, 75)
    free = []
    for z in np.arange(lo, hi + 1e-9, 0.6):
        dz = np.abs(zs - z); m = dz < rad
        if not m.any(): continue
        rh = np.sqrt(np.maximum(rad ** 2 - dz[m] ** 2, 0))
        free.append(float((np.hypot(pts[m, 0], pts[m, 1]) - rh).min()))
    return float(np.median(free)) if free else float('nan')


def opt(n, rpt, pat='type1-ad', L=21, R0s=None, dphi=6.0, start=0, orient=None):
    seq = seq_of(pat, L, start)
    ap = np.array([s in APOLAR for s in seq])
    if R0s is None:
        s = 2 * np.sin(np.pi / n)
        R0s = np.arange(max(3.0, 6.5 / s - 2.0), 13.5 / s + 2.0 + 1e-9, 0.2)
    rows = []
    for R0 in R0s:
        p = G.params(R0, rpt)
        if p['strain'] >= 0.98: continue
        best = None
        for phi in np.arange(0, 360, dphi):
            g, bb, cb = build(n, R0, rpt, float(phi), L, orient)
            s = score(n, bb, cb, ap, sym=orient is None)
            if s['hard']: continue
            if best is None or s['E'] < best['E']:
                best = dict(s, phi=float(phi), bb=bb, cb=cb)
        if best is None: continue
        lm = lumen(best.pop('bb'), best.pop('cb'))
        best.update(R0=float(R0), lumen=lm, alpha=p['alpha'], pitch=p['pitch'],
                    hand=p['hand'], strain=p['strain'], rpt=float(rpt), n=n, pat=pat)
        rows.append(best)
    return rows, (min(rows, key=lambda r: r['E']) if rows else None)


OBS = {2: [4.74, 4.90], 3: [5.99, 6.39, 6.52], 4: [7.36, 7.49], 5: [8.45, 8.47],
       6: [8.90, 9.06, 9.17, 9.21], 7: [9.77], 8: [10.98]}

if __name__ == '__main__':
    import time
    t0 = time.time()
    pat = sys.argv[1] if len(sys.argv) > 1 else 'type1-ad'
    print(f"calibrated packing model, core pattern {pat}")
    print(f"{'N':>2s} {'rpt':>5s} {'R0*':>5s} {'obs R0':>14s} {'phi':>4s} {'alpha':>6s} "
          f"{'E/res':>7s} {'cont/res':>8s} {'lumen':>5s} {'dnn':>5s}")
    for n in range(2, 9):
        for rpt in [3.50, 3.54, 3.58]:
            rows, b = opt(n, rpt, pat)
            if not b: continue
            dnn = 2 * b['R0'] * np.sin(np.pi / n)
            ob = ','.join(f"{x:.2f}" for x in OBS.get(n, []))
            print(f"{n:2d} {rpt:5.2f} {b['R0']:5.2f} {ob:>14s} {b['phi']:4.0f} "
                  f"{b['alpha']:6.2f} {b['E']:7.3f} {b['cont_per_res']:8.2f} "
                  f"{b['lumen']:5.2f} {dnn:5.2f}")
    print(f"{time.time()-t0:.0f}s")
