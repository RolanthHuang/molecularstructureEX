"""Generalized Crick generator for N-stranded bundles, parameterized the way a
designer thinks: (N, R0, residues-per-turn, phase) -> coordinates.

omega1 = 360/resPerTurn  (deg/residue, local frame)
omega0 = ALPHA_TWIST - omega1   (deg/residue, supercoil; negative = left-handed)
sin(alpha) = |omega0_rad| * R0 / rise      (pitch angle)
Backbone/CB atoms are placed from the cylindrical offsets measured on an ideal
alpha-helix in crick.py (OFF), so the local geometry matches a real helix.
"""
import numpy as np
import sys
sys.path[:0]=['/home/claude/phaseB','/home/claude/phaseB/nh']
import crick as K

D2R = np.pi / 180
ALPHA_TWIST = 99.1          # deg/residue: relaxed alpha-helix, lab frame
RISE = K.rise               # ~1.5 A per residue along the chain
OFF = K.OFF                 # atom -> (radius, phase offset deg, z offset)
ATOMS = ('N', 'CA', 'C', 'O', 'CB')


def params(R0, rpt, rise=RISE):
    """rpt = residues per alpha-helical turn (3.50 = heptad, 3.667 = hendecad)."""
    w1 = 360.0 / rpt                       # deg/res, local frame
    w0 = ALPHA_TWIST - w1                  # deg/res, supercoil (signed)
    s = np.clip(w0 * D2R * R0 / rise, -1, 1)
    alpha = np.arcsin(s)                   # signed pitch angle
    pitch = 2 * np.pi * R0 / np.tan(alpha) if abs(alpha) > 1e-9 else np.inf
    return dict(w0=w0, w1=w1, alpha=float(np.degrees(alpha)),
                pitch=float(abs(pitch)), hand='right' if w0 > 0 else 'left',
                strain=float(abs(w0 * D2R * R0 / rise)))


def gen(n, R0, rpt, phi=0., L=30, orient=None, dz=None, phis=None,
        rise=RISE, atoms=ATOMS, sym=True):
    """Returns {atom: (n, L, 3)}. Chains evenly spaced; orient=+/-1 per chain."""
    p = params(R0, rpt, rise)
    al = p['alpha'] * D2R                       # signed
    kap = rise * np.sin(al) / R0 if R0 > 0 else 0.   # azimuthal rad per residue
    hz = rise * np.cos(al)
    orient = orient or [1] * n
    dz = dz or [0.] * n
    phis = phis if phis is not None else [phi] * n
    sg = np.asarray(orient, float)[:, None]                      # (n,1)
    th0 = (2 * np.pi * np.arange(n) / n if sym else np.zeros(n))[:, None]
    t = np.arange(L, dtype=float)[None, :]                       # (1,L)
    s = sg * (t - (L - 1) / 2) + (np.asarray(dz, float)[:, None] / hz if hz else 0.)
    th = th0 - s * kap                                           # (n,L)
    ct, st_ = np.cos(th), np.sin(th)
    Cp = np.stack([R0 * ct, R0 * st_, s * hz], -1)               # (n,L,3)
    T = np.stack([R0 * st_ * kap, -R0 * ct * kap, np.full_like(th, hz)], -1) * sg[..., None]
    T /= np.linalg.norm(T, axis=-1, keepdims=True)
    uo = np.stack([ct, st_, np.zeros_like(th)], -1)
    uo -= T * (uo * T).sum(-1, keepdims=True)
    uo /= np.linalg.norm(uo, axis=-1, keepdims=True)
    v = np.cross(T, uo)
    ph = np.asarray(phis, float)[:, None]
    out = {}
    for a in atoms:
        r, dp, zz = OFF[a]
        ps = (p['w1'] * t * sg + ph + dp) * D2R                  # (n,L)
        out[a] = Cp + r * (np.cos(ps)[..., None] * uo + np.sin(ps)[..., None] * v) + zz * T
    return out


# ---------- fitting a real bundle ----------
def fit(Q, n, L, R0g=None, rptg=3.5, orient=None, free_phase=False):
    """Q: (n, L, 3) CA coordinates, chains already in cyclic order.
    Fits R0, residues-per-turn, global phase (+ per-chain phase if free_phase)."""
    from scipy.optimize import minimize
    Qf = Q.reshape(-1, 3)
    R0g = R0g or float(np.median(np.linalg.norm(Q.mean(1) - Q.mean((0, 1)), axis=-1)))

    def model(p):
        R0, rpt = p[0], p[1]
        if free_phase:
            phis = list(p[2:2 + n])
        else:
            phis = [p[2]] * n
        return gen(n, R0, rpt, 0, L, orient=orient, phis=phis, atoms=('CA',))['CA'].reshape(-1, 3)

    def f(p):
        if not (2 < p[0] < 30 and 3.2 < p[1] < 4.0): return 99.
        return K.kabsch(model(p), Qf)[3]

    best = None
    for r0 in ([R0g] if R0g else [5, 7, 9]):
        for ph in range(0, 360, 30):
            x0 = [r0, rptg] + ([ph] * n if free_phase else [ph])
            res = minimize(f, x0, method='Nelder-Mead',
                           options=dict(xatol=1e-3, fatol=1e-4, maxiter=6000, maxfev=6000))
            if best is None or res.fun < best.fun: best = res
    p = best.x
    return dict(rmsd=float(best.fun), R0=float(p[0]), rpt=float(p[1]),
                phis=[float(x) % 360 for x in (p[2:2 + n] if free_phase else [p[2]] * n)],
                **params(float(p[0]), float(p[1])))


if __name__ == '__main__':
    import json, gemmi
    # self-check: generated bundle should reproduce its own parameters
    for (n, R0, rpt) in [(2, 4.9, 3.5), (5, 8.5, 3.52), (7, 9.8, 3.59), (4, 7.4, 3.667)]:
        p = params(R0, rpt)
        print(f"N={n} R0={R0} rpt={rpt} -> alpha={p['alpha']:6.2f} P={p['pitch']:7.1f} "
              f"{p['hand']:5s} w0={p['w0']:+.2f} strain={p['strain']:.3f}")
    # round-trip: generate then fit
    g = gen(5, 8.47, 3.52, 20., 30)
    r = fit(g['CA'], 5, 30, R0g=8.4)
    print('round-trip fit', {k: round(v, 3) if isinstance(v, float) else v
                             for k, v in r.items() if k in ('rmsd', 'R0', 'rpt', 'alpha')})
