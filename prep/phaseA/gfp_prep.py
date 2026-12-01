import sys, json, gemmi, numpy as np, io
src = open('/home/claude/drug_in/drug_prep.py').read().split('CFG = [')[0]
exec(src)   # defines parse, ribbons, build, ...
orig_parse, orig_ribbons = parse, ribbons
CHRO = {}
def parse(path):
    st = gemmi.read_structure(path); st.remove_hydrogens(); st.setup_entities()
    lines = []
    s2 = gemmi.read_structure(path); s2.remove_hydrogens()
    pdb = s2.make_pdb_string()
    out = []
    for l in pdb.splitlines():
        if l.startswith('HETATM') and l[17:20] == 'MSE':
            l = 'ATOM  ' + l[6:17] + 'MET' + l[20:]
            if l[12:16].strip() == 'SE': l = l[:12] + ' SD ' + l[16:76] + ' S' + l[78:]
        out.append(l)
    open('/tmp/_p.pdb', 'w').write('\n'.join(out))
    return orig_parse('/tmp/_p.pdb')
def ribbons(prot):
    ex = []
    for ch, nm in CHRO.items():
        pass
    return orig_ribbons(prot + CHRO.get('pseudo', []))
import types
# pseudo residue: chromophore backbone stand-in so the ribbon runs through the barrel
def make_pseudo(path, ch, lig, names):
    atoms, _ = orig_parse('/tmp/_p.pdb')
    L = [a for a in atoms if a['het'] and a['res'] == lig and a['ch'] == ch]
    by = {a['name']: a for a in L}
    ps = []
    for nm, src_ in zip(('N', 'CA', 'C', 'O'), names):
        a = dict(by[src_]); a.update(name=nm, het=False, res='GLY'); ps.append(a)
    CHRO['pseudo'] = ps
CFGS = [dict(key='gfp', file='/home/claude/phaseA/1EMA.cif.gz', chains='A', lig='CRO', ligch='A', pdb='1EMA', pseudo=('N1', 'CA2', 'C3', 'O3')),
        dict(key='dsred', file='/home/claude/phaseA/1G7K.cif.gz', chains='A', lig='CRQ', ligch='A', pdb='1G7K', pseudo=('N1', 'CA2', 'C3', 'O3'))]
out = []
for c in CFGS:
    parse(c['file']); make_pseudo(c['file'], c['ligch'], c['lig'], c['pseudo'])
    d = build(c)
    import re
    partners = {int(re.search(r'(\d+)', x['lab']).group(1)) for x in d['inter'] if x['t'] == 'cov'}
    d['inter'] = [x for x in d['inter'] if x['t'] == 'cov' or int(re.search(r'(\d+)', x['lab']).group(1)) not in partners or x['lab'].startswith('水分子')]
    print(c['key'], 'covalent-neighbour residues dropped from contacts:', sorted(partners))
    # barrel geometry from strand CAs
    allca, allss = [], []
    cen = None
    P = []
    for r in d['rib']:
        ca = np.array(r['ca']).reshape(-1, 3); ss = r['ss']
        for i, s_ in enumerate(ss):
            if s_ == 'E': P.append(ca[i])
    P = np.array(P); c0 = P.mean(0); u, s_, vt = np.linalg.svd(P - c0); ax = vt[0]
    # strand count = number of E runs of length>=4 in ribbon order
    runs = 0
    for r in d['rib']:
        cur = 0
        for s_ in list(r['ss']) + ['C']:
            if s_ == 'E': cur += 1
            else:
                if cur >= 4: runs += 1
                cur = 0
    rel = P - c0; along = rel @ ax; perp = np.linalg.norm(rel - along[:, None] * ax, axis=1)
    lig = np.array(d['lig']['x']).reshape(-1, 3).mean(0)
    lrel = lig - c0; lal = float(lrel @ ax); lperp = float(np.linalg.norm(lrel - lal * ax))
    d['geom'] = dict(axis=[round(float(t), 4) for t in ax], center=[round(float(t), 3) for t in c0], radius=round(float(np.median(perp)), 2), height=round(float(along.max() - along.min()), 1),
                     strands=runs, ligAlong=round(lal, 2), ligPerp=round(lperp, 2))
    print(c['key'], d['geom'])
    out.append(d)
json.dump(out, open('/home/claude/phaseA/fp_data.json', 'w'), ensure_ascii=False, separators=(',', ':'))
import os; print('KB', os.path.getsize('/home/claude/phaseA/fp_data.json') // 1024)
