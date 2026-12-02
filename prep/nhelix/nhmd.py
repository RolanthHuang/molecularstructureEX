"""Prepare and run multi-chain Langevin Go-model simulations of the designed
N-stranded bundles, and report their melting behaviour.

Contact map: residues i,j are in contact when the closest approach of their
particle sets (4 backbone atoms + repacked side-chain sphere) is under 6.0 A,
with |i-j| >= 3 within a chain and any pair between chains. The Go well acts
between CA atoms at the native CA-CA distance.

A soft spherical wall sets the effective concentration, reported per system,
so that dissociation is reversible rather than a one-way escape.
"""
import sys; sys.path[:0] = ['/home/claude/phaseB', '/home/claude/phaseB/nh']
import numpy as np, json, os, subprocess, time
import nhgen as G
from nhdesign import seq_of, phi_center
from nhbuild import dnn_of, rpt_of, PAT_FOR_N
import nhpack3 as P3

HERE = '/home/claude/phaseB/nh'
CUT = 6.0
NA = 6.02214076e23


def prep(n, L=28, cut=CUT, conc_M=0.010):
    rpt = float(rpt_of(n)); dnn = float(dnn_of(n))
    R0 = dnn / (2 * np.sin(np.pi / n))
    pat = PAT_FOR_N.get(n, 'oct (6G67)')
    seq = seq_of(pat, L)
    phi = phi_center(rpt)
    r = P3.repack(n, R0, rpt, phi, seq, L)
    g = r['g']; sc = r['sc']
    CA = g['CA']                                        # (n,L,3)
    parts = np.concatenate([np.stack([g[a] for a in ('N', 'CA', 'C', 'O')], axis=2),
                            sc[:, :, None, :]], axis=2)   # (n,L,5,3)
    flatCA = CA.reshape(-1, 3)
    nres = n * L
    # contact map
    cont = []
    for i in range(nres):
        ki, ti = divmod(i, L)
        for j in range(i + 1, nres):
            kj, tj = divmod(j, L)
            if ki == kj and tj - ti < 3: continue
            d = np.linalg.norm(parts[ki, ti][:, None] - parts[kj, tj][None], axis=-1).min()
            if d < cut:
                cont.append((i, j, float(np.linalg.norm(flatCA[i] - flatCA[j]))))
    cen = flatCA.mean(0)
    rmax = float(np.linalg.norm(flatCA - cen, axis=1).max())
    # wall radius chosen so every N sits at the SAME effective concentration,
    # otherwise Tm(N) would also be tracking a changing concentration
    vol_A3 = n / (NA * conc_M) * 1e27
    Rw = max((vol_A3 * 3 / (4 * np.pi)) ** (1 / 3), rmax + 12.0)
    vol_L = 4 / 3 * np.pi * Rw ** 3 * 1e-27
    conc = n / (NA * vol_L)
    inter = sum(1 for i, j, _ in cont if i // L != j // L)
    path = f"{HERE}/in_N{n}.txt"
    with open(path, 'w') as f:
        f.write(f"{nres} {len(cont)} {n} {Rw:.3f}\n")
        f.write(' '.join(str(k * L) for k in range(n + 1)) + '\n')
        for x in flatCA: f.write(f"{x[0]:.4f} {x[1]:.4f} {x[2]:.4f}\n")
        for i, j, s in cont: f.write(f"{i} {j} {s:.4f}\n")
    return dict(n=n, L=L, pat=pat, R0=round(R0, 3), rpt=round(rpt, 4), dnn=round(dnn, 3),
                phi=round(phi, 1), nres=nres, ncont=len(cont), ninter=inter,
                cont_per_res=round(len(cont) / nres, 2),
                inter_per_res=round(inter / nres, 2),
                Rwall=round(Rw, 1), conc_mM=round(conc * 1e3, 2),
                ssrat=round(r['ssrat'], 3), bbmin=round(r['bbmin'], 2),
                lumen=round(P3.lumen_of(np.concatenate([g[a] for a in ('N','CA','C','O')], axis=1),
                                        sc, r['rr'], n), 2),
                input=path)


def run(n, T, nsteps=500000, seed=1, neq=100000):
    pre = f"{HERE}/N{n}_T{T:.2f}"
    cmd = [f"{HERE}/go_nh", f"{HERE}/in_N{n}.txt", 'melt', f"{T}", str(seed),
           str(nsteps), pre, str(neq)]
    t0 = time.time()
    out = subprocess.run(cmd, capture_output=True, text=True, timeout=3000)
    if out.returncode != 0:
        return dict(n=n, T=T, err=out.stderr[:200])
    f = out.stdout.split()
    d = {k: float(v) for k, v in (x.split('=') for x in f[1:] if '=' in x)}
    d.update(n=n, T=T, wall=round(time.time() - t0, 1))
    return d


if __name__ == '__main__':
    what = sys.argv[1] if len(sys.argv) > 1 else 'prep'
    Ns = [int(x) for x in sys.argv[2].split(',')] if len(sys.argv) > 2 else [2, 3, 4, 6, 8, 10, 12]
    if what == 'prep':
        info = {}
        print(f"{'N':>2s} {'nres':>4s} {'ncont':>5s} {'inter':>5s} {'c/res':>5s} {'i/res':>5s} "
              f"{'Rwall':>5s} {'conc(mM)':>8s} {'ssrat':>5s} {'bbmin':>5s} {'lumen':>5s}")
        for n in Ns:
            d = prep(n)
            info[n] = d
            print(f"{n:2d} {d['nres']:4d} {d['ncont']:5d} {d['ninter']:5d} "
                  f"{d['cont_per_res']:5.2f} {d['inter_per_res']:5.2f} {d['Rwall']:5.1f} "
                  f"{d['conc_mM']:8.2f} {d['ssrat']:5.3f} {d['bbmin']:5.2f} {d['lumen']:5.2f}")
        json.dump(info, open(f'{HERE}/nhmd_prep.json', 'w'), default=float)
    elif what == 'melt':
        Ts = [float(x) for x in sys.argv[3].split(',')] if len(sys.argv) > 3 else \
             [0.8, 1.0, 1.1, 1.2, 1.3, 1.4, 1.6]
        nsteps = int(sys.argv[4]) if len(sys.argv) > 4 else 500000
        res = []
        for n in Ns:
            for T in Ts:
                d = run(n, T, nsteps)
                res.append(d)
                print(f"N={n:2d} T={T:.2f} " + ' '.join(
                    f"{k}={d[k]:.4f}" for k in ('Q', 'Qint', 'Rg', 'E', 'Cv', 'nbound') if k in d)
                    + f"  [{d.get('wall','?')}s]", flush=True)
            json.dump(res, open(f'{HERE}/nhmelt.json', 'w'), default=float)
