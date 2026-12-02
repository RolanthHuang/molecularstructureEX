"""Packing scan over (N, residues-per-turn, R0, register phase) for parallel
helical bundles.

Energy model (deliberately simple and transparent, calibrated against real
bundles): soft-sphere repulsion between backbone atoms and side-chain centroids
of different helices, plus a pairwise apolar-burial reward, per residue.
Nothing about any target structure enters, so the optimum is a prediction.

For a symmetric parallel bundle the total inter-chain energy is
(N/2) * sum_{j!=0} E(chain0, chain j), which cuts the pair loop from
N(N-1)/2 to N-1 pairs.
"""
import sys; sys.path[:0] = ['/home/claude/phaseB', '/home/claude/phaseB/nh']
import numpy as np, json
import nhgen as G

VOL = {'ALA':88.6,'VAL':140.0,'LEU':166.7,'ILE':166.7,'ASN':114.1,'GLN':143.8,'GLU':138.4,
       'LYS':168.6,'ARG':173.4,'MET':162.9,'SER':89.0,'THR':116.1,'TYR':193.6,'PHE':189.9,
       'TRP':227.8,'ASP':111.1,'HIS':153.2,'GLY':60.1,'CYS':108.5,'PRO':112.7}
CENT = {'ALA':1.53,'VAL':1.95,'LEU':2.60,'ILE':2.31,'ASN':2.47,'GLN':3.00,'GLU':2.94,
        'LYS':3.49,'ARG':4.13,'MET':3.11,'SER':1.89,'THR':1.94,'TYR':4.08,'PHE':3.40,
        'TRP':3.84,'ASP':2.45,'HIS':3.15,'GLY':0.0,'CYS':2.07,'PRO':1.88}
APOLAR = {'ALA','VAL','LEU','ILE','MET','PHE','TRP','CYS','TYR'}
RBB = 1.7
KREP = 4.0
EPS = 1.0
HEPT = 'abcdefg'

PATTERNS = {
    'type1-ad':   dict(a='LEU', d='ILE', e='ALA', g='GLU', b='LYS', c='ALA', f='GLN'),
    'type2-ade':  dict(a='LEU', d='ILE', e='ILE', g='GLU', b='LYS', c='ALA', f='GLN'),
    'type2-adg':  dict(a='LEU', d='ILE', e='ALA', g='LEU', b='LYS', c='ALA', f='GLN'),
    'type3-adeg': dict(a='LEU', d='ILE', e='ILE', g='LEU', b='LYS', c='ALA', f='GLN'),
    'allIle-ad':  dict(a='ILE', d='ILE', e='ALA', g='GLU', b='LYS', c='ALA', f='GLN'),
    'small-ad':   dict(a='ALA', d='ALA', e='ALA', g='GLU', b='LYS', c='ALA', f='GLN'),
}
RAD = {k: (3 * max(v - 60.1, 10) / 4 / np.pi) ** (1 / 3) for k, v in VOL.items()}


def seq_of(pat, L, start=0):
    p = PATTERNS[pat]
    return [p[HEPT[(start + i) % 7]] for i in range(L)]


def build(n, R0, rpt, phi, seq, L):
    g = G.gen(n, R0, rpt, phi, L)
    bb = np.concatenate([g[a] for a in ('N', 'CA', 'C', 'O')], axis=1)
    u = g['CB'] - g['CA']
    u /= np.linalg.norm(u, axis=-1, keepdims=True)
    cd = np.array([CENT.get(s, 1.9) for s in seq])[None, :, None]
    sc = g['CA'] + u * cd
    rr = np.array([RAD.get(s, 2.0) for s in seq])
    return g, bb, sc, rr


def score(n, bb, sc, rr, seq):
    """Inter-chain energy per residue, using N-fold symmetry (chain 0 vs rest)."""
    L = sc.shape[1]
    ap = np.array([s in APOLAR for s in seq])
    apap = np.outer(ap, ap)
    S = rr[:, None] + rr[None, :]
    Erep = 0.0; natt = 0; nsh = 0
    bbmin = 1e9; ovmax = 0.0
    bur = np.zeros(L)
    for j in range(1, n):
        D = np.linalg.norm(bb[0][:, None] - bb[j][None], axis=-1)
        bbmin = min(bbmin, float(D.min()))
        Erep += KREP * float((np.maximum(2 * RBB + 0.4 - D, 0) ** 2).sum())
        Ds = np.linalg.norm(sc[0][:, None] - sc[j][None], axis=-1)
        ovs = np.maximum(S - Ds, 0)
        ovmax = max(ovmax, float(ovs.max()))
        Erep += KREP * float((ovs ** 2).sum())
        Dbs = np.linalg.norm(bb[0][:, None] - sc[j][None], axis=-1)
        Erep += KREP * float((np.maximum(RBB + rr[None, :] - Dbs, 0) ** 2).sum())
        Dsb = np.linalg.norm(sc[0][:, None] - bb[j][None], axis=-1)
        Erep += KREP * float((np.maximum(rr[:, None] + RBB - Dsb, 0) ** 2).sum())
        shell = Ds < S + 1.6
        nsh += int(shell.sum())
        natt += int((apap & shell).sum())
        bur += shell.sum(1)
    half = n / 2.0
    nres = n * sc.shape[1]
    Erep *= half; Eatt = -EPS * natt * half
    # lumen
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
    lumen = float(np.median(free)) if free else float('nan')
    return dict(E=(Erep + Eatt) / nres, Erep=Erep / nres, Eatt=Eatt / nres,
                bbmin=bbmin, ovmax=ovmax, lumen=lumen,
                ncont=nsh * half / nres, bur=float(bur.mean()),
                clash=bool(bbmin < 3.1 or ovmax > 0.9))


def R0_window(n, dnn=(7.4, 12.0)):
    s = 2 * np.sin(np.pi / n)
    return dnn[0] / s, dnn[1] / s


def scan(n, rpt, pat, L=21, dR=0.25, dphi=12.0):
    seq = seq_of(pat, L)
    r0, r1 = R0_window(n)
    rows = []
    for R0 in np.arange(max(3.0, r0 - 1), r1 + 1 + 1e-9, dR):
        p = G.params(R0, rpt)
        if p['strain'] >= 0.98: continue
        best = None
        for phi in np.arange(0, 360, dphi):
            g, bb, sc, rr = build(n, R0, rpt, float(phi), seq, L)
            s = score(n, bb, sc, rr, seq)
            if not s['clash'] and (best is None or s['E'] < best['E']):
                best = dict(s, phi=float(phi))
        if best is None: continue
        best.update(R0=float(R0), alpha=p['alpha'], pitch=p['pitch'],
                    hand=p['hand'], strain=p['strain'], rpt=rpt, n=n, pat=pat)
        rows.append(best)
    best = min(rows, key=lambda r: r['E']) if rows else None
    return rows, best


def rnd(d, k=3):
    return {kk: (round(vv, k) if isinstance(vv, float) else vv) for kk, vv in d.items()}


if __name__ == '__main__':
    import time
    RPT = [3.46, 3.50, 3.54, 3.58, 3.62, 3.667]
    pats = sys.argv[1].split(',') if len(sys.argv) > 1 else ['type1-ad', 'type2-ade', 'type2-adg', 'type3-adeg']
    Ns = range(2, 15)
    out = {}
    t0 = time.time()
    print(f"{'pat':12s} {'N':>2s} {'rpt':>5s} {'R0*':>5s} {'phi':>4s} {'a':>6s} {'E/res':>7s} "
          f"{'Eatt':>7s} {'lumen':>5s} {'cont':>5s} {'dnn':>5s}")
    for pat in pats:
        for n in Ns:
            ba = None
            for rpt in RPT:
                rows, b = scan(n, rpt, pat)
                if b is None: continue
                out[f"{pat}|{n}|{rpt}"] = dict(best=rnd(b), rows=[rnd(r) for r in rows])
                if ba is None or b['E'] < ba['E']: ba = b
            if ba:
                dnn = 2 * ba['R0'] * np.sin(np.pi / n)
                print(f"{pat:12s} {n:2d} {ba['rpt']:5.3f} {ba['R0']:5.2f} {ba['phi']:4.0f} "
                      f"{ba['alpha']:6.2f} {ba['E']:7.3f} {ba['Eatt']:7.3f} {ba['lumen']:5.2f} "
                      f"{ba['ncont']:5.2f} {dnn:5.2f}   [{time.time()-t0:.0f}s]")
    json.dump(out, open(f'nhscan_{"_".join(pats)}.json', 'w'), default=float)
    print('combos:', len(out), f'{time.time()-t0:.0f}s')
