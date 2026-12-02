import sys; sys.path[:0]=['/home/claude/phaseB','/home/claude/phaseB/nh']
"""Geometric analysis of N-stranded parallel helical bundles (N>=2).
Direct measurement, no fitting: local helix axes from sliding-window centroids,
then bundle axis, R0, supercoil pitch/handedness, neighbour spacing, lumen radius,
and the implied sequence repeat (residues per 2 alpha-turns).
"""
import gemmi, numpy as np, glob, json, sys

AA3 = {'ALA':'A','ARG':'R','ASN':'N','ASP':'D','CYS':'C','GLN':'Q','GLU':'E','GLY':'G','HIS':'H',
       'ILE':'I','LEU':'L','LYS':'K','MET':'M','PHE':'F','PRO':'P','SER':'S','THR':'T','TRP':'W',
       'TYR':'Y','VAL':'V','MSE':'M'}
W = 11          # window length for local axis (~3 alpha-turns)
ALPHA_TWIST = 99.1   # deg/residue, relaxed alpha-helix in the lab frame


def chains_ca(path):
    st = gemmi.read_structure(path)
    st.setup_entities(); st.remove_hydrogens(); st.remove_ligands_and_waters()
    out = []
    for mdl in st:
        for ch in mdl:
            ca, seq, num = [], [], []
            for r in ch:
                a = r.find_atom('CA', '*')
                if a is None: continue
                ca.append(a.pos.tolist()); seq.append(AA3.get(r.name, 'x')); num.append(r.seqid.num)
            if len(ca) >= 2 * W:
                out.append(dict(name=ch.name, ca=np.array(ca), seq=''.join(seq), num=num))
        break
    return out, st


def local_axis(ca):
    """Sliding-window centroids ~ points on the local helix axis."""
    n = len(ca)
    P = np.array([ca[i:i + W].mean(0) for i in range(n - W + 1)])
    return P                        # len n-W+1, indexed at residue i+(W-1)/2


def bundle_frame(chains):
    """Bundle axis = principal axis of all local-axis points; centre = their centroid."""
    P = np.concatenate([c['axp'] for c in chains])
    c0 = P.mean(0)
    # mean of the chains' own axes: robust even when the bundle is wider than
    # it is long, where an SVD over all axis points would pick a radial direction
    axs = []
    for c in chains:
        q = c['axp'] - c['axp'].mean(0)
        a = np.linalg.svd(q)[2][0]
        if (c['ca'][-1] - c['ca'][0]) @ a < 0: a = -a
        axs.append(a)
    ax = np.mean(axs, 0)
    if np.linalg.norm(ax) < 0.2:          # antiparallel bundle: fall back to SVD
        ax = np.linalg.svd(P - c0)[2][0]
        d = sum(np.sign((c['ca'][-1] - c['ca'][0]) @ ax) for c in chains)
        if d < 0: ax = -ax
    ax /= np.linalg.norm(ax)
    # refine centre: the bundle axis should pass through the mean of per-slice chain centroids
    return c0, ax


def cyl(P, c0, ax, e1, e2):
    v = P - c0
    z = v @ ax
    r = v - np.outer(z, ax)
    return np.hypot(r @ e1, r @ e2), np.arctan2(r @ e2, r @ e1), z


def analyse(path, want_n=None):
    chains, st = chains_ca(path)
    if not chains: return None
    for c in chains: c['axp'] = local_axis(c['ca'])
    c0, ax = bundle_frame(chains)
    e1 = np.cross(ax, [0., 0., 1.])
    if np.linalg.norm(e1) < .3: e1 = np.cross(ax, [1., 0., 0.])
    e1 /= np.linalg.norm(e1); e2 = np.cross(ax, e1)

    # per-chain cylindrical description of its local axis
    for c in chains:
        r, th, z = cyl(c['axp'], c0, ax, e1, e2)
        c['r'] = r; c['th'] = np.unwrap(th); c['z'] = z
        c['up'] = int(np.sign((c['ca'][-1] - c['ca'][0]) @ ax))
        c['R0'] = float(np.median(r))
        # supercoil: dtheta/dz along the chain, signed in the lab frame
        if len(z) > 6:
            A = np.c_[c['z'], np.ones(len(z))]
            sl = np.linalg.lstsq(A, c['th'], rcond=None)[0][0]      # rad per Angstrom
        else: sl = 0.
        c['dthdz'] = float(sl)
        c['zrange'] = (float(z.min()), float(z.max()))

    n = len(chains)
    R0 = float(np.median([c['R0'] for c in chains]))
    # cyclic order by azimuth at mid-height
    mid = np.median(np.concatenate([c['z'] for c in chains]))
    phi0 = []
    for c in chains:
        i = int(np.argmin(np.abs(c['z'] - mid)))
        phi0.append(float(np.arctan2(np.sin(c['th'][i]), np.cos(c['th'][i]))))
    order = list(np.argsort(phi0))
    gaps = np.degrees(np.diff(sorted(phi0) + [sorted(phi0)[0] + 2 * np.pi]))

    # neighbour axis spacing: min distance between local axes of adjacent chains
    dnn = []
    for k in range(n):
        a = chains[order[k]]; b = chains[order[(k + 1) % n]]
        D = np.linalg.norm(a['axp'][:, None] - b['axp'][None], axis=-1)
        dnn.append(float(D.min()))

    # supercoil pitch (use chains' own sense: positive dthdz for an up-chain = right-handed)
    sl = np.median([c['dthdz'] * c['up'] for c in chains])
    pitch = float(2 * np.pi / abs(sl)) if abs(sl) > 1e-6 else float('inf')
    hand = 'left' if sl < 0 else 'right'
    alpha = float(np.degrees(np.arctan(2 * np.pi * R0 / pitch))) if np.isfinite(pitch) else 90.
    rise = float(np.median([np.median(np.diff(c['z']) * c['up']) for c in chains]))
    # omega0 per residue (deg), signed: left-handed => negative
    w0 = float(np.degrees(sl * rise))
    w1 = ALPHA_TWIST - w0                      # local-frame twist per residue
    rep = 720.0 / w1 if w1 > 0 else float('nan')   # residues per 2 alpha-turns

    # lumen: free radius about the bundle axis, per z slice, using all heavy atoms
    X = []
    for mdl in st:
        for ch in mdl:
            for r in ch:
                for a in r:
                    if a.element.name != 'H': X.append(a.pos.tolist())
        break
    X = np.array(X)
    rr, tt, zz = cyl(X, c0, ax, e1, e2)
    lo, hi = np.percentile(zz, 15), np.percentile(zz, 85)
    zs = np.arange(lo, hi, 0.5); free = []
    for z in zs:
        dz = np.abs(zz - z); m = dz < 1.7
        if not m.any(): continue
        rh = np.sqrt(np.maximum(1.7 ** 2 - dz[m] ** 2, 0))
        free.append(float((rr[m] - rh).min()))
    lumen = float(np.median(free)) if free else float('nan')
    lumen_max = float(np.max(free)) if free else float('nan')

    return dict(n=n, N=n, R0=round(R0, 2), pitch=round(pitch, 1) if np.isfinite(pitch) else None,
                hand=hand, alpha=round(alpha, 1), rise=round(rise, 3), w0=round(w0, 2),
                w1=round(w1, 2), repeat=round(rep, 2), dnn=[round(d, 2) for d in dnn],
                dnn_med=round(float(np.median(dnn)), 2), lumen=round(lumen, 2),
                lumen_max=round(lumen_max, 2), gaps=[round(g, 1) for g in gaps],
                up=[chains[i]['up'] for i in order], L=[len(chains[i]['ca']) for i in order],
                seq=chains[order[0]]['seq'], R0s=[round(chains[i]['R0'], 2) for i in order])


NAMES = {
 '2ZTA': ('GCN4-p1', 2), '1GCM': ('GCN4-pII', 3), '1GCL': ('GCN4-pLI', 4),
 '1COS': ('Coil-Ser', 3), '4DZM': ('CC-Di', 2), '4DZL': ('CC-Tri', 3),
 '1FE6': ('tetrabrachion RHCC', 4), '1VDF': ('COMP pentamer', 5),
 '3R46': ('CC-Hex-D24', 6), '6Q5J': ('CC-Hex*-L24E', 6), '4H8M': ('CC-Hex-H24 A5/7C', 6),
 '4PN8': ('CC-Pent', 5), '4PN9': ('CC-Hex2', 6), '4PNA': ('CC-Hept', 7),
 '6G67': ('CC-Type2-II', 8),
}

if __name__ == '__main__':
    res = {}
    for f in sorted(glob.glob('a_*.cif.gz')):
        id = f[2:].split('.')[0]
        try:
            r = analyse(f)
        except Exception as e:
            print(id, 'ERR', type(e).__name__, e); continue
        if r is None: print(id, 'no chains'); continue
        nm, nexp = NAMES.get(id, ('?', 0))
        flag = '' if r['n'] == nexp else f"  <-- expected N={nexp}"
        print(f"{id} {nm:22s} N={r['n']} R0={r['R0']:5.2f} dnn={r['dnn_med']:5.2f} "
              f"P={r['pitch']} {r['hand']:5s} a={r['alpha']:4.1f} rep={r['repeat']:5.2f} "
              f"lumen={r['lumen']:5.2f}/{r['lumen_max']:5.2f} up={r['up']} L={r['L'][0]}{flag}")
        r['id'] = id; r['name'] = nm; res[id] = r
    json.dump(res, open('nhobs.json', 'w'), indent=1)
