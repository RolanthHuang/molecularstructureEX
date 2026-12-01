import sys, json, numpy as np
src = open('/home/claude/drug_in/drug_prep.py').read().split('CFG = [')[0]
exec(src)
c = dict(key='carazolol', file='/home/claude/phaseA/h_2rh1.pdb', chains='A', lig='CAU', ligch='A')
d = build(c)
json.dump(d, open('/home/claude/phaseA/beta_data.json','w'), ensure_ascii=False, separators=(',', ':'))
print('keys', list(d.keys())); print('inter', {t: sum(1 for x in d['inter'] if x['t']==t) for t in ('hb','hbw','hyd','pi','cov')}, 'buried', d['buried'], 'pocket', len(d['pocket']['list']))
print([ (x['lab'],x['d'],x['li']) for x in d['inter'] if x['t']=='hb'])
print([x['lab'] for x in d['inter'] if x['t']=='pi'], d['pocket']['list'][:30] if isinstance(d['pocket']['list'][0],str) else [r['lab'] for r in d['pocket']['list']])
