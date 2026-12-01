"""Prepare data for the DNA-across-species exhibit."""
import glob, json, re, random, numpy as np
from Bio import SeqIO, Align
from Bio.Seq import Seq
from Bio.Phylo.TreeConstruction import DistanceMatrix, DistanceTreeConstructor

random.seed(3); np.random.seed(3)
V = 'vert/'
def fa(path):
    r = next(SeqIO.parse(path, 'fasta')); return str(r.seq).upper(), r.description
def find_vert(acc):
    p = glob.glob(f'{V}*__{acc}.fasta'); return p[0]

SPECIES = [  # key, zh, latin, source, mito code table
    ('human', '人類', 'Homo sapiens', ('gb', 'named/human.gbk'), 2),
    ('chimp', '黑猩猩', 'Pan troglodytes', ('fa', 'named/chimp.fa'), 2),
    ('orangutan', '婆羅洲紅毛猩猩', 'Pongo pygmaeus', ('fa', find_vert('NC_001646')), 2),
    ('mammoth', '長毛象（已滅絕）', 'Mammuthus primigenius', ('fa', find_vert('NC_007596')), 2),
    ('mouse', '小鼠', 'Mus musculus', ('fa', 'named/mouse.fa'), 2),
    ('cow', '牛', 'Bos taurus', ('fa', 'named/cow.fa'), 2),
    ('chicken', '雞', 'Gallus gallus', ('fa', 'named/chicken.fa'), 2),
    ('alligator', '密西西比短吻鱷', 'Alligator mississippiensis', ('fa', find_vert('NC_001922')), 2),
    ('frog', '朝鮮林蛙', 'Rana chosenica', ('fa', find_vert('NC_016059')), 2),
    ('zebrafish', '斑馬魚', 'Danio rerio', ('gb', 'named/NC_002333.2.gb'), 2),
    ('shark', '虎鯊', 'Galeocerdo cuvier', ('fa', find_vert('NC_022193')), 2),
    ('fly', '果蠅', 'Drosophila melanogaster', ('gb', 'named/NC_024511.2.gb'), 5),
    ('worm', '秀麗隱桿線蟲', 'Caenorhabditis elegans', ('gb', 'named/NC_001328.1.gb'), 5),
]

genomes, cox1 = {}, {}
for key, zh, lat, (kind, path), tab in SPECIES:
    if kind == 'gb':
        rec = SeqIO.read(path, 'genbank'); seq = str(rec.seq).upper()
        for f in rec.features:
            if f.type in ('CDS', 'gene') and f.qualifiers.get('gene', [''])[0].upper() in ('COX1', 'COI', 'CO1'):
                cox1[key] = str(f.extract(rec.seq)).upper(); break
    else:
        seq, _ = fa(path)
    genomes[key] = seq

al = Align.PairwiseAligner(); al.mode = 'local'
al.match_score, al.mismatch_score, al.open_gap_score, al.extend_gap_score = 2, -1, -6, -1
H = cox1['human']
for key in genomes:
    if key in cox1: continue
    g = genomes[key]
    a = al.align(g, H)[0]
    s, e = a.aligned[0][0][0], a.aligned[0][-1][1]
    # extend to full human COX1 length, keep frame from the human start
    hs = a.aligned[1][0][0]
    s0 = s - hs
    cox1[key] = g[max(0, s0): max(0, s0) + len(H) + 6]
    print(key, 'cox1 local hit', s, e, 'score', a.score)

# Folmer primer sites on human COX1
def best_site(primer, seq):
    best = (-1, 0)
    for i in range(len(seq) - len(primer)):
        sc = sum(p == q for p, q in zip(primer, seq[i:i + len(primer)]))
        if sc > best[1]: best = (i, sc)
    return best
LCO = 'GGTCAACAAATCATAAAGATATTGG'
HCO_rc = str(Seq('TAAACTTCAGGGTGACCAAAAAATCA').reverse_complement())
l, ls = best_site(LCO, H); h, hs_ = best_site(HCO_rc, H)
b0, b1 = l + len(LCO), h
print('Folmer LCO at', l, ls, '/25  HCO at', h, hs_, '/26  barcode len', b1 - b0)
BAR = H[b0:b1]

# global alignment of each COX1 onto the human barcode coordinates
gal = Align.PairwiseAligner(); gal.mode = 'global'
gal.match_score, gal.mismatch_score, gal.open_gap_score, gal.extend_gap_score = 2, -1, -8, -2
gal.end_gap_score = 0
aligned = {}
for key in genomes:
    a = gal.align(H, cox1[key])[0]
    col = ['-'] * len(H)
    for (hs0, he0), (qs0, qe0) in zip(*a.aligned):
        for k in range(he0 - hs0): col[hs0 + k] = cox1[key][qs0 + k]
    aligned[key] = ''.join(col[b0:b1])
keys = [s[0] for s in SPECIES]
L = len(BAR)
def pdist(x, y):
    m = [(p, q) for p, q in zip(x, y) if p != '-' and q != '-']
    return sum(p != q for p, q in m) / len(m)
D = np.array([[pdist(aligned[a], aligned[b]) for b in keys] for a in keys])
# amino-acid identity on complete codons in frame (barcode starts at codon boundary? compute offset)
off = (b0) % 3
def aa(seq, tab):
    s = seq[(3 - off) % 3:]; s = s[:len(s) // 3 * 3]
    return str(Seq(s.replace('-', 'N')).translate(table=tab))
tabs = {s[0]: s[4] for s in SPECIES}
AAseq = {k: aa(aligned[k], tabs[k]) for k in keys}
def aaid(x, y):
    m = [(p, q) for p, q in zip(x, y) if p not in 'X*' and q not in 'X*']
    return sum(p == q for p, q in m) / len(m)
codonpos = {}
for k in keys:
    c = [0, 0, 0]
    for i, (p, q) in enumerate(zip(aligned['human'], aligned[k])):
        if p != '-' and q != '-' and p != q: c[(b0 + i) % 3] += 1
    codonpos[k] = c
for k in keys:
    print(f"{k:10s} nt-id {1-D[0, keys.index(k)]:.3f}  aa-id {aaid(AAseq['human'], AAseq[k]):.3f}  codon pos diffs {codonpos[k]}  gaps {aligned[k].count('-')}")

dm = DistanceMatrix(keys, [[float(D[i, j]) for j in range(i + 1)] for i in range(len(keys))])
tree = DistanceTreeConstructor().nj(dm)
tree.root_with_outgroup('worm')
def tj(cl):
    d = {'b': round(float(cl.branch_length or 0), 4)}
    if cl.is_terminal(): d['n'] = cl.name
    else: d['c'] = [tj(c) for c in cl.clades]
    return d
TREE = tj(tree.root)

# ---------------- genomes for fingerprints / cross-kingdom map ----------------
def clean(s): return re.sub('[^ACGT]', '', s.upper())
tob = str(SeqIO.read('named/tobacco.gbk', 'genbank').seq)
GEN = [
    ('human_mt', '人類粒線體', 'Homo sapiens mtDNA', clean(genomes['human']), '動物・胞器'),
    ('fly_mt', '果蠅粒線體', 'Drosophila mtDNA', clean(genomes['fly']), '動物・胞器'),
    ('worm_mt', '線蟲粒線體', 'C. elegans mtDNA', clean(genomes['worm']), '動物・胞器'),
    ('yeast', '酵母第 I 號染色體', 'S. cerevisiae chr I', clean(fa('named/yeast_chrI.fa')[0]), '真菌・核'),
    ('tobacco', '菸草葉綠體', 'Nicotiana tabacum plastome', clean(tob), '植物・胞器'),
    ('ecoli', '大腸桿菌（前 50 kb）', 'E. coli K-12 1–50,000', clean(fa('named/ecoli50k.fa')[0]), '細菌'),
    ('lambda', 'λ 噬菌體', 'Enterobacteria phage λ', clean(fa('named/lambda.fa')[0]), '病毒（DNA）'),
    ('sars2', 'SARS-CoV-2', 'SARS-CoV-2 Wuhan-Hu-1 (cDNA)', clean(fa('named/sars2.fa')[0]), '病毒（RNA）'),
]
def stats(s):
    n = len(s); c = {b: s.count(b) for b in 'ACGT'}
    cg = s.count('CG') / (n - 1)
    return dict(len=n, gc=(c['G'] + c['C']) / n, cpg=cg / ((c['C'] / n) * (c['G'] / n)),
                gcskew=(c['G'] - c['C']) / (c['G'] + c['C']), atskew=(c['A'] - c['T']) / (c['A'] + c['T']))

from itertools import product
def kmers(k): return [''.join(p) for p in product('ACGT', repeat=k)]
def kvec(s, k):
    idx = {w: i for i, w in enumerate(kmers(k))}
    v = np.ones(4 ** k)
    for i in range(len(s) - k + 1):
        j = idx.get(s[i:i + k]);
        if j is not None: v[j] += 1
    v /= v.sum()
    lv = np.log(v); return lv - lv.mean()  # CLR

from sklearn.decomposition import PCA
from sklearn.neighbors import KNeighborsClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_predict, StratifiedKFold, LeaveOneOut
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline
from sklearn.metrics import confusion_matrix

# cross-kingdom: 2 kb windows, k=3
W = 2000
Xw, yw, lab = [], [], []
for gi, (key, zh, lat, s, grp) in enumerate(GEN):
    wins = [s[i:i + W] for i in range(0, len(s) - W + 1, W)]
    random.shuffle(wins); wins = wins[:40]
    for w in wins: Xw.append(kvec(w, 3)); yw.append(gi)
Xw, yw = np.array(Xw), np.array(yw)
pipe = make_pipeline(StandardScaler(), KNeighborsClassifier(5))
pred = cross_val_predict(pipe, Xw, yw, cv=StratifiedKFold(5, shuffle=True, random_state=0))
acc_w = (pred == yw).mean(); cm_w = confusion_matrix(yw, pred)
pca = PCA(3).fit(StandardScaler().fit_transform(Xw)); Pw = pca.transform(StandardScaler().fit_transform(Xw))
print('cross-kingdom windows', len(yw), 'acc', acc_w, 'pca var', pca.explained_variance_ratio_)

# vertebrate classes: whole mtDNA, k=4
CLS = [('mammals', '哺乳類'), ('birds', '鳥類'), ('reptiles', '爬行類'), ('amphibians', '兩生類'), ('bony_fish', '硬骨魚'), ('cartilage_fish', '軟骨魚')]
Xv, yv, names = [], [], []
for ci, (c, zh) in enumerate(CLS):
    for p in sorted(glob.glob(f'{V}{c}__*.fasta')):
        s, desc = fa(p); s = clean(s)
        if len(s) < 14000: continue
        Xv.append(kvec(s, 4)); yv.append(ci)
        nm = re.sub(r'^\S+\s+', '', desc); nm = re.sub(r'\s+(mitochondri|voucher|isolate|complete|mitochondrial).*', '', nm)
        names.append(nm)
Xv, yv = np.array(Xv), np.array(yv)
clf = make_pipeline(StandardScaler(), LogisticRegression(C=0.05, max_iter=4000))
pv = cross_val_predict(clf, Xv, yv, cv=StratifiedKFold(5, shuffle=True, random_state=0))
acc_v = (pv == yv).mean(); cm_v = confusion_matrix(yv, pv)
knn = cross_val_predict(make_pipeline(StandardScaler(), KNeighborsClassifier(1)), Xv, yv, cv=StratifiedKFold(5, shuffle=True, random_state=0))
print('vertebrates', len(yv), 'logreg acc', acc_v, 'knn1 acc', (knn == yv).mean())
Sv = StandardScaler().fit(Xv); pcv = PCA(3).fit(Sv.transform(Xv)); Pv = pcv.transform(Sv.transform(Xv))
print('vert pca var', pcv.explained_variance_ratio_)
# place the named vertebrates (not part of CV set) into the same PCA space
named_v = []
for key in ['human', 'chimp', 'mouse', 'cow', 'chicken', 'alligator', 'frog', 'zebrafish', 'shark']:
    zh = [s[1] for s in SPECIES if s[0] == key][0]
    v = kvec(clean(genomes[key]), 4)
    named_v.append(dict(k=key, zh=zh, p=[round(float(x), 3) for x in pcv.transform(Sv.transform(v[None]))[0]]))
# random-label baseline (chance level)
base = max(np.bincount(yv)) / len(yv)

def r(a, d=3): return [round(float(x), d) for x in a]
out = dict(
    species=[dict(k=k, zh=zh, lat=lat) for k, zh, lat, _, _ in SPECIES],
    barcode=dict(len=L, start=b0 + 1, end=b1, cox1len=len(H), seqs=aligned, aa=AAseq, frame=(3 - off) % 3),
    dist=[r(row, 4) for row in D], aaid=[[round(aaid(AAseq[a], AAseq[b]), 4) for b in keys] for a in keys],
    codonpos=codonpos, tree=TREE,
    genomes=[dict(k=k, zh=zh, lat=lat, grp=g, seq=s if len(s) <= 160000 else s[:160000], full=len(s), **{kk: round(v, 4) for kk, v in stats(s).items()}) for k, zh, lat, s, g in GEN],
    mapK=dict(acc=round(float(acc_w), 4), cm=cm_w.tolist(), pts=[r(p, 3) for p in Pw], y=yw.tolist(), k=3, win=W,
              var=r(pca.explained_variance_ratio_, 4)),
    mapV=dict(acc=round(float(acc_v), 4), acc1nn=round(float((knn == yv).mean()), 4), base=round(float(base), 4), cm=cm_v.tolist(),
              pts=[r(p, 3) for p in Pv], y=yv.tolist(), names=names, cls=[zh for _, zh in CLS], k=4,
              var=r(pcv.explained_variance_ratio_, 4), named=named_v),
)
json.dump(out, open('/home/claude/web/dna_data.json', 'w'), ensure_ascii=False, separators=(',', ':'))
import os; print('KB', os.path.getsize('/home/claude/web/dna_data.json') // 1024)
