"""Side-chain repacking for idealized bundles.

An idealized Crick bundle places every side-chain centroid rigidly along CA->CB,
which collides where a real protein simply picks another rotamer. This module
gives each residue a small cone of candidate centroid directions (0, 20, 35 deg
off CA->CB, six azimuths) and greedily picks the one that minimizes the
inter-chain packing energy, exploiting N-fold symmetry so that only one chain's
residues have to be chosen.

After repacking, the side-chain closest-approach ratio becomes comparable with
the 0.842 measured on real bundles, so it can be used as a steric criterion.
"""
import sys; sys.path[:0] = ['/home/claude/phaseB', '/home/claude/phaseB/nh']
import numpy as np, json
import nhgen as G
from nhdesign import RAD, CENT, APOLAR, RBB, LSS, LBS, BBF, D0, SIG, KREP, EPS

NTH = (0.0, 20.0, 35.0)
NAZ = 6


def cone_dirs(u, d1):
    """Directions: u itself, then NTH[1:] x NAZ around it."""
    u = u / np.linalg.norm(u)
    a = np.cross(u, d1); na = np.linalg.norm(a)
    if na < 1e-6:
        a = np.cross(u, [1., 0., 0.]); na = np.linalg.norm(a)
    a /= na; b = np.cross(u, a)
    out = [u]
    for th in NTH[1:]:
        ct, st = np.cos(np.radians(th)), np.sin(np.radians(th))
        for k in range(NAZ):
            ps = 2 * np.pi * k / NAZ
            out.append(ct * u + st * (np.cos(ps) * a + np.sin(ps) * b))
    return np.array(out)


def repack(n, R0, rpt, phi, seq, L, passes=3):
    g = G.gen(n, R0, rpt, phi, L)
    CA, CB = g['CA'], g['CB']
    bb = np.concatenate([g[a] for a in ('N', 'CA', 'C', 'O')], axis=1)      # (n,4L,3)
    rr = np.array([RAD[s] for s in seq])
    cd = np.array([CENT[s] for s in seq])
    ap = np.array([s in APOLAR for s in seq])
    # candidate directions per residue of chain 0, and the rotation that maps
    # chain 0 -> chain k (rigid rotation about z by 2*pi*k/n)
    rot = []
    for k in range(n):
        t = 2 * np.pi * k / n
        c, s = np.cos(t), np.sin(t)
        rot.append(np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.]]))
    cands = []
    for t in range(L):
        u = CB[0, t] - CA[0, t]
        d1 = CA[0, min(t + 1, L - 1)] - CA[0, max(t - 1, 0)]
        cands.append(cone_dirs(u, d1))
    pick = [0] * L

    def sc_all(pick):
        s0 = np.array([CA[0, t] + cands[t][pick[t]] * cd[t] for t in range(L)])
        return np.array([s0 @ rot[k].T for k in range(n)])

    others = np.arange(1, n)
    for _ in range(passes):
        sc = sc_all(pick)
        for t in range(L):
            bestE, bestI = None, pick[t]
            for i in range(len(cands[t])):
                p = CA[0, t] + cands[t][i] * cd[t]
                E = 0.0
                for k in others:
                    d = np.linalg.norm(sc[k] - p, axis=-1)
                    sg = rr[t] + rr
                    E += KREP * float((np.maximum(LSS * sg - d, 0) ** 2).sum())
                    if ap[t]:
                        E -= EPS * float((np.exp(-((d - D0) ** 2) / (2 * SIG ** 2)) * ap).sum())
                    db = np.linalg.norm(bb[k] - p, axis=-1)
                    E += KREP * float((np.maximum(LBS * (RBB + rr[t]) - db, 0) ** 2).sum())
                if bestE is None or E < bestE: bestE, bestI = E, i
            pick[t] = bestI
            sc = sc_all(pick)
    sc = sc_all(pick)
    # final report
    S = (rr[:, None] + rr[None, :])[None]
    Ds = np.linalg.norm(sc[0][None, :, None, :] - sc[1:][:, None, :, :], axis=-1)
    ssrat = float((Ds / S).min())
    Erep = float((np.maximum(LSS * S - Ds, 0) ** 2).sum())
    Db = np.linalg.norm(bb[0][None, :, None, :] - sc[1:][:, None, :, :], axis=-1)
    Erep += float((np.maximum(LBS * (RBB + rr)[None, None, :] - Db, 0) ** 2).sum())
    Db2 = np.linalg.norm(sc[0][None, :, None, :] - bb[1:][:, None, :, :], axis=-1)
    Erep += float((np.maximum(LBS * (RBB + rr)[None, :, None] - Db2, 0) ** 2).sum())
    D = np.linalg.norm(bb[0][None, :, None, :] - bb[1:][:, None, :, :], axis=-1)
    bbmin = float(D.min())
    Erep += float((np.maximum(BBF - D, 0) ** 2).sum())
    att = float((np.exp(-((Ds - D0) ** 2) / (2 * SIG ** 2)) * np.outer(ap, ap)[None]).sum())
    w = n / 2.0; nres = n * L
    tilt = [float(NTH[0] if p == 0 else NTH[1 + (p - 1) // NAZ]) for p in pick]
    return dict(E=(KREP * Erep - EPS * att) * w / nres, Erep=KREP * Erep * w / nres,
                cont=att * w / nres, bbmin=bbmin, ssrat=ssrat,
                moved=float(np.mean([t > 0 for t in tilt])),
                mean_tilt=float(np.mean(tilt)), sc=sc, g=g, rr=rr, pick=pick)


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


if __name__ == '__main__':
    from nhbuild import dnn_of, rpt_of, PAT_FOR_N
    from nhdesign import seq_of, phi_center
    print(f"{'N':>2s} {'pattern':12s} {'R0':>6s} {'bbmin':>5s} {'ssrat0':>6s} {'ssrat':>6s} "
          f"{'moved':>5s} {'tilt':>5s} {'E/res':>7s} {'cont':>5s} {'lumen':>5s}")
    from nhdesign import particles, score
    out = []
    for n in range(2, 16):
        rpt = float(rpt_of(n)); dnn = float(dnn_of(n))
        R0 = dnn / (2 * np.sin(np.pi / n))
        pat = PAT_FOR_N.get(n, 'oct (6G67)')
        seq = seq_of(pat, 28)
        phi = phi_center(rpt)
        rr0 = np.array([RAD[s] for s in seq]); cd = np.array([CENT[s] for s in seq])
        ap = np.array([s in APOLAR for s in seq])
        bb0, sc0 = particles(n, R0, rpt, phi, cd, 28)
        s0 = score(n, bb0, sc0, rr0, ap)
        r = repack(n, R0, rpt, phi, seq, 28)
        bb = np.concatenate([r['g'][a] for a in ('N', 'CA', 'C', 'O')], axis=1)
        lm = lumen_of(bb, r['sc'], r['rr'], n)
        print(f"{n:2d} {pat:12s} {R0:6.2f} {r['bbmin']:5.2f} {s0['ssrat']:6.3f} "
              f"{r['ssrat']:6.3f} {r['moved']:5.2f} {r['mean_tilt']:5.1f} {r['E']:7.3f} "
              f"{r['cont']:5.2f} {lm:5.2f}")
        out.append(dict(n=n, pat=pat, R0=round(R0, 3), rpt=round(rpt, 4), dnn=round(dnn, 3),
                        phi=round(phi, 1), bbmin=round(r['bbmin'], 2),
                        ssrat0=round(s0['ssrat'], 3), ssrat=round(r['ssrat'], 3),
                        moved=round(r['moved'], 3), tilt=round(r['mean_tilt'], 1),
                        E=round(r['E'], 3), cont=round(r['cont'], 3), lumen=round(lm, 2),
                        source='measured' if n <= 8 else 'extrapolated'))
    json.dump(out, open('nhrepack.json', 'w'), default=float)
