"""Design scan: for each N, search sequence pattern x repeat x R0 x register and
report the best parallel bundle under the data-calibrated packing model.

The seven reference patterns are the registers measured on the real bundles
(nhreg.py): a and d always carry large apolar residues, while the flanking e
and g positions change with N - charged for N = 2-4, apolar at g for N = 5,
alanine for N = 6-8. Three extra patterns probe what N > 8 would need.

Validation: for N = 2..8 the predicted R0 and the predicted best pattern are
compared with the observed ones.
"""
import sys; sys.path[:0] = ['/home/claude/phaseB', '/home/claude/phaseB/nh']
import numpy as np, json, time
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

# patterns as measured on real structures (a=0, b=1, ... g=6)
PATTERNS = {
    'di  (4DZM)':   dict(a='ILE', d='LEU', e='LYS', g='GLU', b='ALA', c='ALA', f='GLN'),
    'tri (4DZL)':   dict(a='ILE', d='ILE', e='LYS', g='GLU', b='ALA', c='ALA', f='GLN'),
    'tet (1GCL)':   dict(a='LEU', d='ILE', e='GLU', g='LYS', b='LYS', c='GLN', f='ASP'),
    'pent(4PN8)':   dict(a='LEU', d='ILE', e='GLU', g='ILE', b='GLN', c='LYS', f='GLN'),
    'hex (3R46)':   dict(a='LEU', d='ILE', e='ALA', g='GLU', b='LYS', c='ALA', f='GLN'),
    'hept(4PNA)':   dict(a='LEU', d='ILE', e='ALA', g='ALA', b='LYS', c='GLU', f='GLN'),
    'oct (6G67)':   dict(a='ILE', d='ILE', e='ALA', g='ALA', b='LYS', c='GLU', f='GLN'),
    'big-core':     dict(a='PHE', d='LEU', e='ALA', g='ALA', b='LYS', c='GLU', f='GLN'),
    'trp-core':     dict(a='TRP', d='LEU', e='ALA', g='ALA', b='LYS', c='GLU', f='GLN'),
    'ala-flank':    dict(a='LEU', d='LEU', e='ALA', g='ALA', b='ALA', c='GLU', f='GLN'),
}
OBS_R0 = {2: 4.82, 3: 6.30, 4: 7.43, 5: 8.46, 6: 9.09, 7: 9.77, 8: 10.98}
OBS_PAT = {2: 'di', 3: 'tri', 4: 'tet', 5: 'pent', 6: 'hex', 7: 'hept', 8: 'oct'}
OBS_DNN = {2: 9.46, 3: 10.81, 4: 10.07, 5: 9.05, 6: 8.64, 7: 8.23, 8: 8.11}


def seq_of(pat, L):
    p = PATTERNS[pat]
    return [p[HEPT[i % 7]] for i in range(L)]


def phi_center(rpt):
    w1 = 360.0 / rpt
    m = ((3 * w1 + 180) % 360) - 180
    return 180.0 - m / 2.0


def particles(n, R0, rpt, phi, cd, L):
    g = G.gen(n, R0, rpt, phi, L)
    bb = np.concatenate([g[a] for a in ('N', 'CA', 'C', 'O')], axis=1)
    u = g['CB'] - g['CA']
    u /= np.linalg.norm(u, axis=-1, keepdims=True)
    return bb, g['CA'] + u * cd[None, :, None]


def score(n, bb, sc, rr, ap):
    """Chain 0 against chains 1..n-1, vectorized; symmetric bundle."""
    L = sc.shape[1]
    S = (rr[:, None] + rr[None, :])[None]                       # (1,L,L)
    apap = np.outer(ap, ap)[None]
    D = np.linalg.norm(bb[0][None, :, None, :] - bb[1:][:, None, :, :], axis=-1)
    bbmin = float(D.min())
    Erep = float((np.maximum(BBF - D, 0) ** 2).sum())
    Ds = np.linalg.norm(sc[0][None, :, None, :] - sc[1:][:, None, :, :], axis=-1)
    ssrat = float((Ds / S).min())
    Erep += float((np.maximum(LSS * S - Ds, 0) ** 2).sum())
    Db = np.linalg.norm(bb[0][None, :, None, :] - sc[1:][:, None, :, :], axis=-1)
    Erep += float((np.maximum(LBS * (RBB + rr)[None, None, :] - Db, 0) ** 2).sum())
    Db2 = np.linalg.norm(sc[0][None, :, None, :] - bb[1:][:, None, :, :], axis=-1)
    Erep += float((np.maximum(LBS * (RBB + rr)[None, :, None] - Db2, 0) ** 2).sum())
    att = float((np.exp(-((Ds - D0) ** 2) / (2 * SIG ** 2)) * apap).sum())
    w = n / 2.0
    nres = n * L
    return dict(E=(KREP * Erep - EPS * att) * w / nres, Erep=KREP * Erep * w / nres,
                cont=att * w / nres, bbmin=bbmin, ssrat=ssrat,
                hard=bool(bbmin < HARD_BB or ssrat < HARD_SS))


def lumen_of(bb, sc, rr, n):
    pts = np.concatenate([bb.reshape(-1, 3), sc.reshape(-1, 3)])
    prad = np.concatenate([np.full(bb.shape[0] * bb.shape[1], RBB), np.tile(rr, n)])
    zs = pts[:, 2]
    lo, hi = np.percentile(zs, 25), np.percentile(zs, 75)
    free = []
    for z in np.arange(lo, hi + 1e-9, 0.7):
        dz = np.abs(zs - z); m = dz < prad
        if not m.any(): continue
        rh = np.sqrt(np.maximum(prad[m] ** 2 - dz[m] ** 2, 0))
        free.append(float((np.hypot(pts[m, 0], pts[m, 1]) - rh).min()))
    return float(np.median(free)) if free else float('nan')


def opt(n, pat, rpts=(3.46, 3.50, 3.54, 3.58, 3.62, 3.667), L=15,
        dnn=(7.4, 12.2), dR=0.2, dphi=9.0, phiwin=45.0):
    seq = seq_of(pat, L)
    rr = np.array([RAD[s] for s in seq])
    cd = np.array([CENT[s] for s in seq])
    ap = np.array([s in APOLAR for s in seq])
    s2 = 2 * np.sin(np.pi / n)
    R0s = np.arange(max(3.0, dnn[0] / s2 - 0.6), dnn[1] / s2 + 0.6 + 1e-9, dR)
    rows = []
    for rpt in rpts:
        pc = phi_center(rpt)
        phis = np.arange(pc - phiwin, pc + phiwin + 1e-9, dphi)
        for R0 in R0s:
            p = G.params(R0, rpt)
            if p['strain'] >= 0.98: continue
            best = None
            for phi in phis:
                bb, sc = particles(n, R0, rpt, float(phi), cd, L)
                s = score(n, bb, sc, rr, ap)
                if s['hard']: continue
                if best is None or s['E'] < best['E']:
                    best = dict(s, phi=float(phi), _bb=bb, _sc=sc)
            if best is None: continue
            bb = best.pop('_bb'); sc = best.pop('_sc')
            best.update(R0=float(R0), rpt=float(rpt), n=n, pat=pat,
                        lumen=lumen_of(bb, sc, rr, n), alpha=p['alpha'],
                        pitch=p['pitch'], hand=p['hand'], strain=p['strain'],
                        dnn=float(2 * R0 * np.sin(np.pi / n)))
            rows.append(best)
    return rows, (min(rows, key=lambda r: r['E']) if rows else None)


def rnd(d, k=3):
    return {kk: (round(vv, k) if isinstance(vv, float) else vv) for kk, vv in d.items()}


if __name__ == '__main__':
    t0 = time.time()
    Ns = range(2, 15)
    allbest, store = {}, {}
    print(f"{'N':>2s} {'best pattern':12s} {'rpt':>5s} {'R0*':>5s} {'obs':>5s} {'dR0':>6s} "
          f"{'dnn':>5s} {'obs':>5s} {'alpha':>6s} {'E/res':>7s} {'cont':>5s} {'lumen':>5s} {'hand':>5s}")
    for n in Ns:
        per = {}
        for pat in PATTERNS:
            rows, b = opt(n, pat)
            if b: per[pat] = b; store[f"{n}|{pat}"] = [rnd(r) for r in rows]
        if not per: print(f"{n:2d}  no feasible geometry"); continue
        b = min(per.values(), key=lambda r: r['E'])
        allbest[n] = dict(best=rnd(b), per_pattern={k: rnd(v) for k, v in per.items()})
        ob = OBS_R0.get(n); od = OBS_DNN.get(n)
        print(f"{n:2d} {b['pat']:12s} {b['rpt']:5.2f} {b['R0']:5.2f} "
              f"{(f'{ob:5.2f}' if ob else '    -')} "
              f"{(f'{b['R0']-ob:+6.2f}' if ob else '     -')} "
              f"{b['dnn']:5.2f} {(f'{od:5.2f}' if od else '    -')} {b['alpha']:6.2f} "
              f"{b['E']:7.3f} {b['cont']:5.2f} {b['lumen']:5.2f} {b['hand']:5s}")
    errs = [allbest[n]['best']['R0'] - OBS_R0[n] for n in OBS_R0 if n in allbest]
    hit = sum(1 for n in OBS_PAT if n in allbest and allbest[n]['best']['pat'].startswith(OBS_PAT[n]))
    print(f"\nR0 error: mean {np.mean(errs):+.2f} A  MAE {np.mean(np.abs(errs)):.2f} A  "
          f"max {np.max(np.abs(errs)):.2f} A   |  best-pattern matches observed: {hit}/{len(OBS_PAT)}")
    json.dump(dict(best=allbest, rows=store, patterns=PATTERNS,
                   cal=dict(LSS=LSS, LBS=LBS, BBF=BBF, D0=D0, SIG=SIG, KREP=KREP, EPS=EPS)),
              open('nhdesign.json', 'w'), default=float)
    print(f"{time.time()-t0:.0f}s")
