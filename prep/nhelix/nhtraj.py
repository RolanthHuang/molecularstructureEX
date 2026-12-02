"""Does a simulated bundle keep the geometry it was designed with?

Reads the CA trajectories written by go_nh 'traj' and measures, frame by frame,
the same quantities that were measured on the real structures: supercoil radius
R0 (median distance of each chain's local helix axis from the bundle axis),
neighbour axis spacing, and the free radius of the axial lumen. If a wide-lumen
bundle were unstable in the model it would buckle inward and these would drift.
"""
import sys; sys.path[:0] = ['/home/claude/phaseB', '/home/claude/phaseB/nh']
import numpy as np, json, os
from nhgeom import local_axis, W

def frames(pre, nres):
    b = np.fromfile(f'{pre}_traj.bin', dtype=np.float32)
    nf = b.size // (nres * 3)
    return b[:nf * nres * 3].reshape(nf, nres, 3).astype(float)

def geom(X, n, L):
    """X: (nres,3) CA coords. Returns R0, dnn, lumen (CA-only estimate)."""
    ch = X.reshape(n, L, 3)
    axp = [local_axis(ch[k]) for k in range(n)]
    P = np.concatenate(axp)
    c0 = P.mean(0)
    # bundle axis = mean of the chains' OWN axes. A single helix is strongly
    # elongated so its own SVD axis is reliable, whereas the SVD of all axis
    # points together picks the radial direction once the bundle is wide.
    axs = []
    for k in range(n):
        q = axp[k] - axp[k].mean(0)
        a = np.linalg.svd(q)[2][0]
        if (ch[k][-1] - ch[k][0]) @ a < 0: a = -a
        axs.append(a)
    ax = np.mean(axs, 0); ax /= np.linalg.norm(ax)
    e1 = np.cross(ax, [0., 0., 1.])
    if np.linalg.norm(e1) < .3: e1 = np.cross(ax, [1., 0., 0.])
    e1 /= np.linalg.norm(e1); e2 = np.cross(ax, e1)
    R0s, phis = [], []
    for k in range(n):
        v = axp[k] - c0
        z = v @ ax
        r = v - np.outer(z, ax)
        rad = np.hypot(r @ e1, r @ e2)
        R0s.append(float(np.median(rad)))
        i = int(np.argmin(np.abs(z - np.median(z))))
        phis.append(float(np.arctan2(r[i] @ e2, r[i] @ e1)))
    order = np.argsort(phis)
    dnn = []
    for k in range(n):
        a = axp[order[k]]; b = axp[order[(k + 1) % n]]
        dnn.append(float(np.linalg.norm(a[:, None] - b[None], axis=-1).min()))
    # lumen from CA atoms only (radius 1.9 A sphere per CA), comparable across frames
    v = X - c0; z = v @ ax; r = v - np.outer(z, ax)
    rad = np.hypot(r @ e1, r @ e2)
    lo, hi = np.percentile(z, 25), np.percentile(z, 75)
    free = []
    for zz in np.arange(lo, hi + 1e-9, 1.0):
        dz = np.abs(z - zz); m = dz < 1.9
        if not m.any(): continue
        rh = np.sqrt(np.maximum(1.9 ** 2 - dz[m] ** 2, 0))
        free.append(float((rad[m] - rh).min()))
    return (float(np.median(R0s)), float(np.median(dnn)),
            float(np.median(free)) if free else float('nan'))

if __name__ == '__main__':
    prep = {int(k): v for k, v in json.load(open('nhmd_prep.json')).items()}
    out = {}
    for pre, n in (('tj_N4', 4), ('tj_N8', 8), ('tj_N12', 12)):
        if not os.path.exists(f'{pre}_traj.bin'): print(pre, 'missing'); continue
        L = prep[n]['L']; nres = n * L
        X = frames(pre, nres)
        log = np.loadtxt(f'{pre}_log.txt')
        des = geom(X[0], n, L)      # frame 0 is near the designed structure
        g = np.array([geom(x, n, L) for x in X[::2]])
        keep = ~np.isnan(g).any(1)
        g = g[keep]
        print(f"{pre} N={n} frames={len(X)}  designed R0={des[0]:.2f} dnn={des[1]:.2f} "
              f"lumen(CA)={des[2]:.2f}")
        print(f"   simulated  R0={g[:,0].mean():.2f}+-{g[:,0].std():.2f}  "
              f"dnn={g[:,1].mean():.2f}+-{g[:,1].std():.2f}  "
              f"lumen={g[:,2].mean():.2f}+-{g[:,2].std():.2f}  "
              f"Q={log[:,1].mean():.3f} Qint={log[:,2].mean():.3f} "
              f"nbound={log[:,5].mean():.2f}")
        out[n] = dict(designed=dict(R0=des[0], dnn=des[1], lumen=des[2]),
                      sim=dict(R0=[float(g[:,0].mean()), float(g[:,0].std())],
                               dnn=[float(g[:,1].mean()), float(g[:,1].std())],
                               lumen=[float(g[:,2].mean()), float(g[:,2].std())]),
                      Q=float(log[:,1].mean()), Qint=float(log[:,2].mean()),
                      nbound=float(log[:,5].mean()),
                      series=dict(R0=g[:,0].round(2).tolist(), lumen=g[:,2].round(2).tolist(),
                                  Qint=log[::2,2].round(3).tolist()))
    json.dump(out, open('nhtraj.json', 'w'), default=float)
