"""Read the core register straight off each real bundle.

For every residue, compute its Crick angle: the azimuth of CA about its own
local helix axis, measured from the direction pointing at the bundle axis.
|Crick angle| ~ 0 means the residue points at the bundle core. Grouping
residues 7-periodically then shows which heptad positions form the core and
which residues occupy them - no assumption about the sequence register.
"""
import sys; sys.path[:0] = ['/home/claude/phaseB', '/home/claude/phaseB/nh']
import numpy as np, glob, json
from nhreal import full
from nhgeom import local_axis, bundle_frame, cyl, NAMES, W

AA1 = {'ALA':'A','ARG':'R','ASN':'N','ASP':'D','CYS':'C','GLN':'Q','GLU':'E','GLY':'G','HIS':'H',
       'ILE':'I','LEU':'L','LYS':'K','MET':'M','PHE':'F','PRO':'P','SER':'S','THR':'T','TRP':'W',
       'TYR':'Y','VAL':'V','MSE':'M'}
BIG = set('LIMFWY')      # large apolar
SMALL = set('AGSCTV')


def crick_angles(path):
    chains, X, cid = full(path)
    if len(chains) < 2: return None, None
    for c in chains: c['axp'] = local_axis(c['ca'])
    c0, ax = bundle_frame(chains)
    out = []
    for c in chains:
        axp = c['axp']; half = (W - 1) // 2; ang = []
        for t in range(len(c['ca'])):
            j = min(max(t - half, 0), len(axp) - 1)
            a_pt = axp[j]
            d = axp[min(j + 1, len(axp) - 1)] - axp[max(j - 1, 0)]
            d /= np.linalg.norm(d) + 1e-9
            # inward direction: from local axis toward the bundle axis, perp to d
            w = (c0 + ((a_pt - c0) @ ax) * ax) - a_pt
            w -= d * (w @ d); w /= np.linalg.norm(w) + 1e-9
            u = np.cross(d, w)
            v = c['ca'][t] - a_pt; v -= d * (v @ d)
            ang.append(float(np.degrees(np.arctan2(v @ u, v @ w))))
        out.append(dict(seq=c['seq'], ang=np.array(ang), rn=[r.name for r in c['res']]))
    return out, len(chains)


def register(chains):
    """Choose the 7-periodic offset so that group 0 ('a') has the smallest mean
    |Crick angle| among the two core groups; return per-position stats."""
    best = None
    for off in range(7):
        groups = [[] for _ in range(7)]
        comp = [[] for _ in range(7)]
        for c in chains:
            for t, (a, s) in enumerate(zip(c['ang'], c['seq'])):
                g = (t - off) % 7
                groups[g].append(abs(a)); comp[g].append(s)
        m = [float(np.mean(g)) if g else 999 for g in groups]
        # core = the two smallest; require them 3 apart (a and d)
        idx = int(np.argmin(m))
        if (idx + 3) % 7 == 0 or True:
            pass
        sc = m[0] + m[3]            # 'a' and 'd' slots under this offset
        if best is None or sc < best[0]: best = (sc, off, m, comp)
    sc, off, m, comp = best
    rows = []
    for g in range(7):
        cc = comp[g]
        from collections import Counter
        cnt = Counter(cc).most_common(4)
        rows.append(dict(pos='abcdefg'[g], mean_abs_crick=round(m[g], 1),
                         comp=''.join(f"{k}{v}" for k, v in cnt),
                         big=round(float(np.mean([x in BIG for x in cc])), 2),
                         small=round(float(np.mean([x in SMALL for x in cc])), 2)))
    return off, rows


if __name__ == '__main__':
    out = {}
    for f in sorted(glob.glob('a_*.cif.gz')):
        id = f[2:].split('.')[0]
        ch, n = crick_angles(f)
        if not ch: continue
        off, rows = register(ch)
        nm = NAMES.get(id, ('?', 0))[0]
        core = sorted(rows, key=lambda r: r['mean_abs_crick'])[:3]
        s = '  '.join(f"{r['pos']}:{r['mean_abs_crick']:5.1f} {r['comp']}" for r in rows)
        print(f"{id} {nm:20s} N={n}")
        print(f"   {s}")
        print(f"   core-facing (smallest |Crick|): "
              f"{', '.join(r['pos']+'='+r['comp'] for r in core)}")
        out[id] = dict(n=n, offset=off, rows=rows, name=nm)
    json.dump(out, open('nhreg.json', 'w'))
