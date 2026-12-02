"""Extract dissociation temperatures from the melting runs.

Tm is defined on the assembly order parameter: the temperature at which half
the chains are still bound (nbound = N/2), obtained by linear interpolation of
nbound(T). The heat-capacity peak temperature is reported alongside as an
independent estimate, and the transition width is the temperature interval over
which nbound/N falls from 0.9 to 0.1.
"""
import sys; sys.path[:0] = ['/home/claude/phaseB', '/home/claude/phaseB/nh']
import numpy as np, json, re, glob

rows = []
for fn in ('melt_out.txt', 'melt_out2.txt'):
    for line in open(fn):
        if 'T=' not in line: continue
        m = re.match(r'run_N(\d+)_T([\d.]+)\s+(.*)', line.strip())
        if not m: continue
        n, T = int(m.group(1)), float(m.group(2))
        d = dict(x.split('=') for x in m.group(3).split() if '=' in x)
        vals = {k: float(v) for k, v in d.items()}; vals['nsamp'] = vals.pop('n', 0); vals.pop('T', None); rows.append(dict(n=n, T=T, **vals))

prep = json.load(open('nhmd_prep.json'))
prep = {int(k): v for k, v in prep.items()}
by = {}
for r in rows: by.setdefault(r['n'], []).append(r)

def interp_cross(T, y, level):
    """highest T where y crosses level going down"""
    for i in range(len(T) - 1):
        if y[i] >= level >= y[i + 1]:
            if y[i] == y[i + 1]: return T[i]
            f = (y[i] - level) / (y[i] - y[i + 1])
            return T[i] + f * (T[i + 1] - T[i])
    return None

out = {}
print(f"{'N':>2s} {'i/res':>5s} {'Tm(nb)':>6s} {'T(Cv)':>6s} {'width':>5s} {'Tm/ic':>6s} "
      f"{'Qint(lo)':>8s} {'nb(lo)':>6s} {'lumen':>5s} {'nT':>3s}")
for n in sorted(by):
    rs = sorted(by[n], key=lambda r: r['T'])
    T = np.array([r['T'] for r in rs])
    nb = np.array([r.get('nbound', 0) for r in rs]) / n
    qi = np.array([r.get('Qint', 0) for r in rs])
    cv = np.array([r.get('Cv', 0) for r in rs])
    tm = interp_cross(T, nb, 0.5)
    t90 = interp_cross(T, nb, 0.9); t10 = interp_cross(T, nb, 0.1)
    width = (t10 - t90) if (t10 and t90) else None
    tcv = float(T[int(np.argmax(cv))])
    ipr = prep.get(n, {}).get('inter_per_res', float('nan'))
    print(f"{n:2d} {ipr:5.2f} "
          f"{(f'{tm:6.3f}' if tm else '     -')} {tcv:6.2f} "
          f"{(f'{width:5.2f}' if width else '    -')} "
          f"{(f'{tm/ipr:6.3f}' if tm else '     -')} "
          f"{qi[0]:8.3f} {nb[0]*n:6.2f} "
          f"{prep.get(n,{}).get('lumen',float('nan')):5.2f} {len(T):3d}")
    out[n] = dict(T=T.tolist(), nbound=nb.tolist(), Qint=qi.tolist(),
                  Q=[r.get('Q', 0) for r in rs], Cv=cv.tolist(),
                  Rg=[r.get('Rg', 0) for r in rs],
                  Tm=tm, Tcv=tcv, width=width, inter_per_res=ipr,
                  lumen=prep.get(n, {}).get('lumen'), ncont=prep.get(n, {}).get('ncont'),
                  ninter=prep.get(n, {}).get('ninter'), nres=prep.get(n, {}).get('nres'),
                  R0=prep.get(n, {}).get('R0'), dnn=prep.get(n, {}).get('dnn'),
                  rpt=prep.get(n, {}).get('rpt'), pat=prep.get(n, {}).get('pat'))
json.dump(out, open('nhtm.json', 'w'), default=float)
print('\nnote: lowest T sampled per N differs; Qint(lo)/nb(lo) are at that lowest T')
