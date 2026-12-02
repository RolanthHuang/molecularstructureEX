"""Assemble nhelix_data.json for the web exhibit."""
import sys; sys.path[:0] = ['/home/claude/phaseB', '/home/claude/phaseB/nh']
import numpy as np, json, glob, gemmi
import nhgen as G
from nhgeom import analyse as geom_analyse, NAMES, local_axis, W
from nhreal import full
from nhbuild import dnn_of, rpt_of, PAT_FOR_N, L_ as LAWS
from nhdesign import PATTERNS, seq_of, phi_center
import nhpack3 as P3

HERE = '/home/claude/phaseB/nh'
AA1 = {'ALA':'A','ARG':'R','ASN':'N','ASP':'D','CYS':'C','GLN':'Q','GLU':'E','GLY':'G','HIS':'H',
       'ILE':'I','LEU':'L','LYS':'K','MET':'M','PHE':'F','PRO':'P','SER':'S','THR':'T','TRP':'W',
       'TYR':'Y','VAL':'V','MSE':'M'}
# one representative real structure per N, for the 3D overlay
REP = {2: '2ZTA', 3: '4DZL', 4: '1GCL', 5: '4PN8', 6: '3R46', 7: '4PNA', 8: '6G67'}
CITE = {
 '2ZTA': 'O’Shea et al., Science 254:539 (1991)',
 '4DZM': 'Fletcher et al., ACS Synth. Biol. 1:240 (2012)',
 '1GCM': 'Harbury et al., Science 262:1401 (1993)',
 '4DZL': 'Fletcher et al., ACS Synth. Biol. 1:240 (2012)',
 '1COS': 'Lovejoy et al., Science 259:1288 (1993)',
 '1GCL': 'Harbury et al., Nature 371:80 (1994)',
 '1FE6': 'Stetefeld et al., Nat. Struct. Biol. 7:772 (2000)',
 '1VDF': 'Malashkevich et al., Science 274:761 (1996)',
 '4PN8': 'Thomson et al., Science 346:485 (2014)',
 '3R46': 'Zaccai et al., Nat. Chem. Biol. 7:935 (2011)',
 '4PN9': 'Thomson et al., Science 346:485 (2014)',
 '4H8M': 'Burton et al. / CC-Hex variant (PDB 4H8M)',
 '6Q5J': 'CC-Hex* variant (PDB 6Q5J)',
 '4PNA': 'Thomson et al., Science 346:485 (2014)',
 '6G67': 'Rhys et al., Nat. Commun. 9:4132 (2018)',
}


def aligned_ca(path):
    """Real CA coordinates with the bundle axis on z, centred, chains separated."""
    chains, _, _ = full(path)
    for c in chains: c['axp'] = local_axis(c['ca'])
    axs = []
    for c in chains:
        q = c['axp'] - c['axp'].mean(0)
        a = np.linalg.svd(q)[2][0]
        if (c['ca'][-1] - c['ca'][0]) @ a < 0: a = -a
        axs.append(a)
    ax = np.mean(axs, 0)
    if np.linalg.norm(ax) < 0.2:
        P = np.concatenate([c['axp'] for c in chains])
        ax = np.linalg.svd(P - P.mean(0))[2][0]
    ax /= np.linalg.norm(ax)
    c0 = np.concatenate([c['axp'] for c in chains]).mean(0)
    e1 = np.cross(ax, [0., 0., 1.])
    if np.linalg.norm(e1) < .3: e1 = np.cross(ax, [1., 0., 0.])
    e1 /= np.linalg.norm(e1); e2 = np.cross(ax, e1)
    R = np.stack([e1, e2, ax])
    out = []
    for c in chains:
        q = (c['ca'] - c0) @ R.T
        out.append(dict(ca=np.round(q, 2).reshape(-1).tolist(), seq=c['seq'],
                        up=int(np.sign((c['ca'][-1] - c['ca'][0]) @ ax))))
    return out


def clean(o):
    import math
    if isinstance(o, float):
        return None if (math.isnan(o) or math.isinf(o)) else o
    if isinstance(o, dict): return {k: clean(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)): return [clean(v) for v in o]
    return o


def main():
    base = json.load(open('/home/claude/web/bundle_data.json'))
    reg = json.load(open(f'{HERE}/nhreg.json'))
    tm = json.load(open(f'{HERE}/nhtm.json'))
    tj = json.load(open(f'{HERE}/nhtraj.json'))
    cal2 = json.load(open(f'{HERE}/nhcal2.json'))
    cal1 = json.load(open(f'{HERE}/nhcal.json'))
    repack = json.load(open(f'{HERE}/nhrepack.json'))
    prep = json.load(open(f'{HERE}/nhmd_prep.json'))

    obs = []
    for f in sorted(glob.glob(f'{HERE}/a_*.cif.gz')):
        id = f.split('a_')[1].split('.')[0]
        g = geom_analyse(f)
        if not g: continue
        r = reg.get(id, {})
        row = dict(id=id, name=NAMES.get(id, ('?', 0))[0], cite=CITE.get(id, ''),
                   N=g['n'], R0=g['R0'], dnn=g['dnn_med'], pitch=g['pitch'],
                   hand=g['hand'], alpha=g['alpha'], rpt=round(g['repeat'] / 2, 3),
                   lumen=g['lumen'], lumen_max=g['lumen_max'], up=g['up'],
                   L=g['L'][0], seq=g['seq'],
                   reg=[dict(pos=x['pos'], crick=x['mean_abs_crick'], comp=x['comp'])
                        for x in r.get('rows', [])])
        if id in REP.values(): row['chains'] = aligned_ca(f)
        obs.append(row)
    obs.sort(key=lambda r: (r['N'], r['id']))

    builds = []
    for b in repack:
        n = b['n']
        p = G.params(b['R0'], b['rpt'])
        pat = b['pat']
        builds.append(dict(n=n, pat=pat, seq7=[PATTERNS[pat][k] for k in 'abcdefg'],
                           R0=b['R0'], rpt=b['rpt'], dnn=b['dnn'], phi=b['phi'],
                           alpha=round(p['alpha'], 2), pitch=round(p['pitch'], 1),
                           hand=p['hand'], lumen=b['lumen'], bbmin=b['bbmin'],
                           ssrat0=b['ssrat0'], ssrat=b['ssrat'], tilt=b['tilt'],
                           moved=b['moved'], E=b['E'], source=b['source']))

    md = {}
    for k, v in tm.items():
        md[k] = dict(T=v['T'], nbound=[round(x, 4) for x in v['nbound']],
                     Qint=[round(x, 4) for x in v['Qint']],
                     Q=[round(x, 4) for x in v['Q']], Cv=[round(x, 1) for x in v['Cv']],
                     Tm=v['Tm'], Tcv=v['Tcv'], width=v['width'],
                     inter_per_res=v['inter_per_res'], ncont=v['ncont'],
                     ninter=v['ninter'], nres=v['nres'])

    out = dict(
        off=base['off'], rise=base['rise'], cent=cal2['CENT'], rad=cal2['RAD'],
        obs=obs, builds=builds, md=md, traj=tj,
        laws=dict(dinf=round(LAWS['dinf'], 3), dc=round(LAWS['dc'], 2),
                  dnn_rms=round(LAWS['dnn_rms'], 3),
                  rpt0=round(LAWS['rpt0'], 4), rpt1=round(LAWS['rpt1'], 4),
                  rpt_rms=round(LAWS['rpt_rms'], 4)),
        cal=dict(LSS=0.842, LBS=1.07, BBF=3.1, D0=5.4, SIG=1.1,
                 bb_floor_min=cal1['bb_floor_min'], cb_floor=cal1['cb_floor'],
                 lam_p05=cal2['lam_ss_p05'], nstruct=len(obs)),
        patterns={k: [v[x] for x in 'abcdefg'] for k, v in PATTERNS.items()},
        prep={k: dict(conc_mM=v['conc_mM'], Rwall=v['Rwall'], L=v['L'],
                      cont_per_res=v['cont_per_res'], inter_per_res=v['inter_per_res'])
              for k, v in prep.items()},
        alpha_twist=99.1,
    )
    path = '/home/claude/web/nhelix_data.json'
    json.dump(clean(out), open(path, 'w'), separators=(',', ':'), ensure_ascii=False, allow_nan=False)
    import os
    print('wrote', path, os.path.getsize(path) // 1024, 'KB')
    print('obs structures:', len(obs), ' builds:', len(builds), ' md series:', len(md))
    print('N with real overlay:', sorted(int(r['N']) for r in obs if 'chains' in r))


if __name__ == '__main__':
    main()
