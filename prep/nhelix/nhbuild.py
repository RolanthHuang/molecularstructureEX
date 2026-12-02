"""Build candidate N-stranded bundles for N = 2..14.

Geometry comes from empirical laws fitted to the 15 measured real bundles
(neighbour axis spacing d_nn(N) and residues-per-turn rpt(N)), not from the
packing energy - that model reproduces R0 only for N <= 5 (see nhdesign.py).
The calibrated packing model is used here only for what it is reliable for:
rejecting steric clashes. Dynamical stability is then tested separately by
Langevin MD (nhmd.py).

Outputs nhbuild.json: per-N geometry, steric report, lumen, and CA coordinates.
"""
import sys; sys.path[:0] = ['/home/claude/phaseB', '/home/claude/phaseB/nh']
import numpy as np, json
import nhgen as G
from nhdesign import (PATTERNS, seq_of, phi_center, particles, score, lumen_of,
                      RAD, CENT, APOLAR, OBS_DNN, OBS_R0)

# residues per alpha-helical turn, measured (nhgeom.py: 720/w1 / 2)
OBS_RPT = {2: 3.503, 3: 3.520, 4: 3.540, 5: 3.525, 6: 3.520, 7: 3.590, 8: 3.590}
# pattern to use per N: measured for 2-8, trend endpoint for >8
PAT_FOR_N = {2: 'di  (4DZM)', 3: 'tri (4DZL)', 4: 'tet (1GCL)', 5: 'pent(4PN8)',
             6: 'hex (3R46)', 7: 'hept(4PNA)', 8: 'oct (6G67)'}


def fit_laws():
    N = np.array(sorted(OBS_DNN))
    d = np.array([OBS_DNN[n] for n in N])
    # d_nn = dinf + c / N^2 , fitted for N >= 3 (N=2 has only one interface)
    m = N >= 3
    A = np.c_[np.ones(m.sum()), 1.0 / N[m] ** 2]
    coef, *_ = np.linalg.lstsq(A, d[m], rcond=None)
    pred = A @ coef
    r = d[m] - pred
    rp = np.array([OBS_RPT[n] for n in N])
    # rpt: constant 3.52 up to N=6, then a step to 3.59; model as a saturating rise
    A2 = np.c_[np.ones(len(N)), 1.0 - np.exp(-(N - 2) / 4.0)]
    c2, *_ = np.linalg.lstsq(A2, rp, rcond=None)
    return dict(dinf=float(coef[0]), dc=float(coef[1]),
                dnn_rms=float(np.sqrt((r ** 2).mean())),
                rpt0=float(c2[0]), rpt1=float(c2[1]),
                rpt_rms=float(np.sqrt(((rp - A2 @ c2) ** 2).mean())))


L_ = fit_laws()


def dnn_of(n):
    return OBS_DNN[n] if n in OBS_DNN else L_['dinf'] + L_['dc'] / n ** 2


def rpt_of(n):
    return OBS_RPT[n] if n in OBS_RPT else L_['rpt0'] + L_['rpt1'] * (1 - np.exp(-(n - 2) / 4.0))


def build_one(n, L=28, refine=True):
    pat = PAT_FOR_N.get(n, 'oct (6G67)')
    rpt = float(rpt_of(n))
    dnn = float(dnn_of(n))
    R0 = dnn / (2 * np.sin(np.pi / n))
    seq = seq_of(pat, L)
    rr = np.array([RAD[s] for s in seq]); cd = np.array([CENT[s] for s in seq])
    ap = np.array([s in APOLAR for s in seq])
    pc = phi_center(rpt)
    best = None
    phis = np.arange(pc - 40, pc + 40.1, 4.0) if refine else [pc]
    for phi in phis:
        bb, sc = particles(n, R0, rpt, float(phi), cd, L)
        s = score(n, bb, sc, rr, ap)
        if best is None or (s['hard'], s['E']) < (best[0]['hard'], best[0]['E']):
            best = (s, float(phi), bb, sc)
    s, phi, bb, sc = best
    p = G.params(R0, rpt)
    g = G.gen(n, R0, rpt, phi, L)
    return dict(n=n, pat=pat, rpt=round(rpt, 4), R0=round(R0, 3), dnn=round(dnn, 3),
                phi=round(phi, 1), L=L, seq=seq,
                alpha=round(p['alpha'], 2), pitch=round(p['pitch'], 1), hand=p['hand'],
                strain=round(p['strain'], 3),
                E=round(s['E'], 3), Erep=round(s['Erep'], 3), cont=round(s['cont'], 3),
                bbmin=round(s['bbmin'], 2), ssrat=round(s['ssrat'], 3), clash=s['hard'],
                lumen=round(lumen_of(bb, sc, rr, n), 2),
                ca=np.round(g['CA'], 3).reshape(-1).tolist(),
                source='measured' if n in OBS_DNN else 'extrapolated')


if __name__ == '__main__':
    print("empirical laws fitted to the measured bundles:")
    print(f"  d_nn(N) = {L_['dinf']:.2f} + {L_['dc']:.1f}/N^2  A   (rms residual "
          f"{L_['dnn_rms']:.2f} A, N>=3)")
    print(f"  rpt(N)  = {L_['rpt0']:.3f} + {L_['rpt1']:.3f}*(1-exp(-(N-2)/4))   "
          f"(rms {L_['rpt_rms']:.3f})")
    print(f"\n{'N':>2s} {'pattern':12s} {'rpt':>5s} {'R0':>6s} {'dnn':>5s} {'alpha':>6s} "
          f"{'pitch':>7s} {'lumen':>5s} {'bbmin':>5s} {'ssrat':>5s} {'E/res':>7s} "
          f"{'clash':>5s} {'src':>12s}")
    out = []
    for n in range(2, 15):
        b = build_one(n)
        out.append(b)
        print(f"{n:2d} {b['pat']:12s} {b['rpt']:5.3f} {b['R0']:6.2f} {b['dnn']:5.2f} "
              f"{b['alpha']:6.2f} {b['pitch']:7.1f} {b['lumen']:5.2f} {b['bbmin']:5.2f} "
              f"{b['ssrat']:5.3f} {b['E']:7.3f} {str(b['clash']):>5s} {b['source']:>12s}")
    json.dump(dict(laws=L_, builds=out, obs_dnn=OBS_DNN, obs_rpt=OBS_RPT, obs_R0=OBS_R0),
              open('nhbuild.json', 'w'), default=float)
