"""For each real bundle: (1) fit an ideal symmetric Crick bundle, (2) read the
core register straight off the structure (which heptad positions point inward,
which residues occupy them, how buried they are)."""
import gemmi, numpy as np, json, glob, sys
sys.path[:0]=['/home/claude/phaseB','/home/claude/phaseB/nh']
import nhgen as G
from nhgeom import chains_ca, local_axis, bundle_frame, cyl, NAMES, W

VOL = {'ALA':88.6,'VAL':140.0,'LEU':166.7,'ILE':166.7,'ASN':114.1,'GLN':143.8,'GLU':138.4,
       'LYS':168.6,'ARG':173.4,'MET':162.9,'SER':89.0,'THR':116.1,'TYR':193.6,'PHE':189.9,
       'TRP':227.8,'ASP':111.1,'HIS':153.2,'GLY':60.1,'CYS':108.5,'PRO':112.7}
HYD = set('AVLIMFWCY')      # apolar one-letter
AA3 = {'ALA':'A','ARG':'R','ASN':'N','ASP':'D','CYS':'C','GLN':'Q','GLU':'E','GLY':'G','HIS':'H',
       'ILE':'I','LEU':'L','LYS':'K','MET':'M','PHE':'F','PRO':'P','SER':'S','THR':'T','TRP':'W',
       'TYR':'Y','VAL':'V','MSE':'M'}


def full(path):
    st = gemmi.read_structure(path)
    st.setup_entities(); st.remove_hydrogens(); st.remove_ligands_and_waters()
    chains = []
    for mdl in st:
        for ch in mdl:
            res = [r for r in ch if r.find_atom('CA', '*')]
            if len(res) < 2 * W: continue
            ca = np.array([r['CA'][0].pos.tolist() for r in res])
            cb = []
            sc = []        # side-chain centroid (CB onward); CA for Gly
            for r in res:
                b = r.find_atom('CB', '*')
                cb.append(b.pos.tolist() if b else r['CA'][0].pos.tolist())
                s = [a.pos.tolist() for a in r if a.name not in ('N', 'CA', 'C', 'O')]
                sc.append(np.mean(s, 0) if s else r['CA'][0].pos.tolist())
            chains.append(dict(name=ch.name, res=res, ca=ca, cb=np.array(cb), sc=np.array(sc),
                               seq=''.join(AA3.get(r.name, 'x') for r in res),
                               rn=[r.name for r in res]))
        break
    allat = np.array([a.pos.tolist() for mdl in st for ch in mdl for r in ch for a in r])
    chid = np.concatenate([[i] * sum(len(r) for r in c['res']) for i, c in enumerate(chains)]) \
        if chains else np.array([])
    # rebuild atom list restricted to the kept chains so indices line up
    X, cid = [], []
    for i, c in enumerate(chains):
        for r in c['res']:
            for a in r: X.append(a.pos.tolist()); cid.append(i)
    return chains, np.array(X), np.array(cid)


def analyse(path):
    chains, X, cid = full(path)
    if len(chains) < 2: return None
    for c in chains: c['axp'] = local_axis(c['ca'])
    c0, ax = bundle_frame(chains)
    e1 = np.cross(ax, [0., 0., 1.])
    if np.linalg.norm(e1) < .3: e1 = np.cross(ax, [1., 0., 0.])
    e1 /= np.linalg.norm(e1); e2 = np.cross(ax, e1)
    n = len(chains)
    mid = np.median(np.concatenate([cyl(c['axp'], c0, ax, e1, e2)[2] for c in chains]))
    phi0 = []
    for c in chains:
        r, th, z = cyl(c['axp'], c0, ax, e1, e2)
        i = int(np.argmin(np.abs(z - mid)))
        phi0.append(float(th[i]))
        c['up'] = int(np.sign((c['ca'][-1] - c['ca'][0]) @ ax))
    order = list(np.argsort(phi0))
    ch = [chains[i] for i in order]

    # ---- per-residue: inward angle + burial ----
    rows = []
    for k, c in enumerate(ch):
        axp = c['axp']; half = (W - 1) // 2
        for t in range(len(c['ca'])):
            j = min(max(t - half, 0), len(axp) - 1)
            a_pt = axp[j]
            # local axis direction
            d = axp[min(j + 1, len(axp) - 1)] - axp[max(j - 1, 0)]
            d = d / (np.linalg.norm(d) + 1e-9)
            v = c['cb'][t] - c['ca'][t]; v -= d * (v @ d)
            w = (c0 + ((a_pt - c0) @ ax) * ax) - a_pt      # toward bundle axis
            w -= d * (w @ d)
            nv, nw = np.linalg.norm(v), np.linalg.norm(w)
            inw = float(np.degrees(np.arccos(np.clip(v @ w / (nv * nw + 1e-9), -1, 1)))) \
                if nv > 1e-6 and nw > 1e-6 else 180.
            other = cid != order[k]
            bur = int((np.linalg.norm(X[other] - c['sc'][t], axis=1) < 6.0).sum())
            rows.append(dict(k=k, t=t, aa=c['seq'][t], inw=round(inw, 1), bur=bur))
    # ---- ideal Crick fit on a common window ----
    L = min(len(c['ca']) for c in ch)
    L = min(L, 30)
    Q = np.array([c['ca'][(len(c['ca']) - L) // 2:(len(c['ca']) - L) // 2 + L] for c in ch])
    orient = [c['up'] for c in ch]
    fitres = G.fit(Q, n, L, orient=orient)
    fitfree = G.fit(Q, n, L, R0g=fitres['R0'], rptg=fitres['rpt'], orient=orient, free_phase=True)

    # core register: residues with inward CB and high burial
    core = [r for r in rows if r['inw'] < 65]
    byk = {}
    for r in core: byk.setdefault(r['k'], []).append(r['t'])
    sp = []
    for k, ts in byk.items(): sp += list(np.diff(sorted(ts)))
    hyd_core = np.mean([r['aa'] in HYD for r in core]) if core else 0.
    return dict(n=n, fit=fitres, fitfree=fitfree, rows=rows, order=[c['name'] for c in ch],
                orient=orient, L=L,
                ncore=len(core), core_per_chain=round(len(core) / n, 1),
                spacing=dict(zip(*[list(x) for x in np.unique(sp, return_counts=True)])) if sp else {},
                core_aa=''.join(sorted(set(r['aa'] for r in core))),
                hyd_core=round(float(hyd_core), 2),
                bur_core=round(float(np.mean([r['bur'] for r in core])), 1) if core else 0,
                bur_all=round(float(np.mean([r['bur'] for r in rows])), 1))


if __name__ == '__main__':
    out = {}
    for f in sorted(glob.glob('a_*.cif.gz')):
        id = f[2:].split('.')[0]
        try: r = analyse(f)
        except Exception as e:
            print(id, 'ERR', type(e).__name__, e); continue
        if not r: continue
        nm = NAMES.get(id, ('?', 0))[0]
        fr = r['fit']; ff = r['fitfree']
        sp = ','.join(f"{int(k)}:{int(v)}" for k, v in sorted(r['spacing'].items()) if k <= 5)
        print(f"{id} {nm:20s} N={r['n']} fit R0={fr['R0']:5.2f} rpt={fr['rpt']:.3f} "
              f"a={fr['alpha']:6.2f} rmsd={fr['rmsd']:.2f}|{ff['rmsd']:.2f}  "
              f"core/chain={r['core_per_chain']:4.1f} aa={r['core_aa']:10s} "
              f"hyd={r['hyd_core']:.2f} bur={r['bur_core']:5.1f} sp[{sp}]")
        out[id] = r
    json.dump({k: {kk: vv for kk, vv in v.items() if kk != 'rows'} for k, v in out.items()},
              open('nhfit.json', 'w'), indent=1, default=float)
    json.dump({k: v['rows'] for k, v in out.items()}, open('nhrows.json', 'w'), default=float)
