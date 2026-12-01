"""Turn a raw Gō folding trajectory into the viewer's data file."""
import json, base64, numpy as np
from scipy.ndimage import gaussian_filter1d
from recon import Model
from dssp import hbond_matrix, assign
from groups import masks as GMASK

RUN = "f84_42"
nat = json.load(open("native.json"))
m = Model(nat)
n = m.n
C = np.array(nat["contacts"])
A0 = m.A0.copy()
r0 = np.linalg.norm(A0[1:] - A0[:-1], axis=1)
sig = np.linalg.norm(A0[C[:, 0]] - A0[C[:, 1]], axis=1)

raw = np.fromfile(RUN + "_traj.bin", dtype=np.float32).reshape(-1, n, 3).astype(float)
log = np.loadtxt(RUN + "_log.txt")
anneal0 = int(np.argmax(log[:, 4] < log[0, 4] - 1e-6))
sel = list(range(0, anneal0)) + list(range(anneal0, len(raw), 2))
X = raw[sel]
steps = log[sel, 0]
temps = log[sel, 4]

def kabsch(P, Q):
    H = P.T @ Q
    U, S, Vt = np.linalg.svd(H)
    d = np.sign(np.linalg.det(Vt.T @ U.T))
    D = np.diag([1, 1, d])
    return U @ D @ Vt  # P @ R ≈ Q

X = X - X.mean(1, keepdims=True)
for k in range(1, len(X)):
    X[k] = X[k] @ kabsch(X[k], X[k - 1])
X = gaussian_filter1d(X, 1.4, axis=0, mode="nearest")

def fix_bonds(Y, it=40):
    for _ in range(it):
        for par in (0, 1):
            i = np.arange(par, n - 1, 2)
            d = Y[:, i + 1] - Y[:, i]
            L = np.linalg.norm(d, axis=-1, keepdims=True)
            corr = 0.5 * (L - r0[i][None, :, None]) / L * d
            Y[:, i] += corr
            Y[:, i + 1] -= corr
    return Y
X = fix_bonds(X)

# blend into the exact crystal structure
Nb = 40
A0c = A0 - A0.mean(0)
nat_al = A0c @ kabsch(A0c, X[-1])
u = np.linspace(0, 1, Nb + 1)[1:]
u = u * u * (3 - 2 * u)
blend = np.array([(1 - t) * X[-1] + t * nat_al for t in u])
blend[:-1] = fix_bonds(blend[:-1].copy(), 20)
X = np.concatenate([X, blend])
dt_steps = np.median(np.diff(steps))
steps = np.concatenate([steps, steps[-1] + dt_steps * np.arange(1, Nb + 1)])
temps = np.concatenate([temps, np.full(Nb, temps[-1])])
F = len(X)
print("frames", F)

# ---------- observables ----------
d = np.linalg.norm(X[:, C[:, 0]] - X[:, C[:, 1]], axis=2)
formed = d < 1.2 * sig
Q = formed.mean(1)
rg = np.sqrt(((X - X.mean(1, keepdims=True)) ** 2).sum(-1).mean(1))
rmsd = np.array([np.sqrt((((Xk - Xk.mean(0)) @ kabsch(Xk - Xk.mean(0), A0c) - A0c) ** 2).sum(-1).mean()) for Xk in X])
# per-residue local nativeness
cnt = np.zeros(n); qres = np.zeros((F, n))
for c, (i, j) in enumerate(C):
    cnt[i] += 1; cnt[j] += 1; qres[:, i] += formed[:, c]; qres[:, j] += formed[:, c]
has = cnt > 0
qres[:, has] /= cnt[has]
hidx = np.where(has)[0]
for i in np.where(~has)[0]:
    qres[:, i] = qres[:, hidx[np.argmin(np.abs(hidx - i))]]
qres_s = gaussian_filter1d(qres, 3, axis=0, mode="nearest")
resFold = []
for i in range(n):
    below = np.where(qres_s[:, i] < 0.45)[0]
    resFold.append(int(below[-1] + 1) if len(below) else 0)

# ---------- dynamic secondary structure (DSSP on reconstructed atoms) ----------
ss_codes = np.zeros((F, n), np.uint8)
hb_count = np.zeros(F, int)
code = {"C": 0, "H": 1, "E": 2, "G": 3}
for k in range(F):
    Xa = m.build(X[k])
    N_, C_, O_, H_, hasH = m.backbone(Xa)
    hb, _ = hbond_matrix(N_, None, C_, O_, H_)
    hb &= hasH[None, :]
    hb_count[k] = hb.sum()
    s = assign(hb, hasH)
    ss_codes[k] = [code[c] for c in s]
helix = ((ss_codes == 1) * 1.0 + (ss_codes == 3) * 0.75)
strand = (ss_codes == 2) * 1.0
helix = np.clip(gaussian_filter1d(helix, 2.0, axis=0, mode="nearest"), 0, 1)
strand = np.clip(gaussian_filter1d(strand, 2.0, axis=0, mode="nearest"), 0, 1)
nat_ss = "".join("CHEG"[c] for c in ss_codes[-1])
print(nat_ss)

# ---------- events ----------
gq = {k: gaussian_filter1d(formed[:, mk].mean(1), 3, mode="nearest") for k, mk in GMASK.items()}
desc = {
    "β1/β2 髮夾": "N 端兩股 β 鏈以反平行方式配對，形成第一個 β 髮夾",
    "α1 螺旋": "殘基 23–34 依 i→i+4 主鏈氫鍵捲成 α 螺旋",
    "β1/β5 平行": "N 端 β1 與 C 端 β5 平行配對——序列上最遠的兩段終於相遇，閉合整個 β 片層",
    "β3/β5": "β3 與 C 端 β5 反平行配對，片層向中央延伸",
    "β3/β4 髮夾": "殘基 40–50 的短髮夾成形",
    "α1–β 片層堆疊": "α 螺旋疏水面壓上 β 片層，疏水核心開始密封",
}
events = [{"f": 0, "t": "變性態：隨機線圈", "d": "高溫去摺疊後驟降溫度（T = 0.84，約 0.82 T_f），鏈條無規擺動、幾乎沒有天然接觸"}]
rg_s = gaussian_filter1d(rg, 3, mode="nearest")
rg_n = rg[-1]
col = int(np.argmax(rg_s < 1.4 * rg_n))
events.append({"f": col, "t": "鏈條坍縮", "d": f"迴轉半徑 Rg 從 {rg[0]:.0f} Å 縮到 {rg_s[col]:.0f} Å：天然接觸彼此拉攏，鏈條塌成熔融球般的緊湊團塊"})
for k, q in gq.items():
    below = np.where(q < 0.5)[0]
    f0 = int(below[-1] + 1) if len(below) else 0
    if f0 < F - Nb - 5:
        events.append({"f": f0, "t": k + " 穩定成形", "d": desc[k]})
fold_f = int(np.argmax(gaussian_filter1d(Q, 2) > 0.85))
events.append({"f": fold_f, "t": "越過過渡態 → 天然態盆地", "d": "Q 越過 0.85：最後的長程接觸鎖上，結構落入能量漏斗底部"})
ann_f = sel.index(anneal0) if anneal0 in sel else anneal0
events.append({"f": ann_f, "t": "降溫退火", "d": "溫度緩降，熱擾動減弱，側鏈與主鏈緊密堆疊"})
events.append({"f": F - Nb, "t": "天然態：晶體結構 1UBQ", "d": "最後與 X 光晶體結構（1.8 Å，Vijay-Kumar 1987）平滑對齊"})
events.sort(key=lambda e: e["f"])
for e in events: print(e["f"], e["t"])

# ---------- free-energy landscape F(Q, Rg) near Tf ----------
eq = np.vstack([np.loadtxt("L103a_eq.txt"), np.loadtxt("L103b_eq.txt")])
nq, nr = 36, 36
rgmin, rgmax = 10.5, 28.5
Hh, _, _ = np.histogram2d(eq[:, 0], eq[:, 1], bins=[nq, nr], range=[[0, 1], [rgmin, rgmax]])
P = Hh / Hh.sum()
with np.errstate(divide="ignore"):
    Fe = -1.03 * np.log(P)
Fe -= np.nanmin(Fe[np.isfinite(Fe)])
Fe[~np.isfinite(Fe)] = 99
Fcap = 8.0
land = np.clip(np.round(np.minimum(Fe, Fcap) / Fcap * 255), 0, 255).astype(np.uint8)

# ---------- atoms / bonds ----------
atoms = m.atoms
el = [a["el"] for a in atoms]
Xn = m.X0
bonds = []
cov = {"C": 0.76, "N": 0.71, "O": 0.66, "S": 1.05, "H": 0.31}
for a in range(len(atoms)):
    for b in range(a + 1, len(atoms)):
        if abs(atoms[a]["ri"] - atoms[b]["ri"]) > 1: continue
        dd = np.linalg.norm(Xn[a] - Xn[b])
        if dd < 1.15 * (cov[el[a]] + cov[el[b]]) and not (el[a] == "H" and el[b] == "H"):
            bonds += [a, b]
print("atoms", len(atoms), "bonds", len(bonds) // 2)

def b64(arr): return base64.b64encode(np.ascontiguousarray(arr).tobytes()).decode()
center = X.reshape(-1, 3)
q16 = np.round(X * 100).astype(np.int16)
out = {
    "n": n,
    "seq": [atoms[m.iN[i]]["resn"] for i in range(n)],
    "atoms": {
        "el": "".join(e[0] for e in el),
        "name": [a["name"] for a in atoms],
        "res": [int(a["ri"]) for a in atoms],
        "kind": m.kind.tolist(), "ref": m.ref.tolist(),
        "loc": [round(float(v), 3) for v in m.loc.reshape(-1)],
    },
    "iN": m.iN.tolist(), "iC": m.iC.tolist(), "iO": m.iO.tolist(),
    "bonds": bonds,
    "contacts": C.reshape(-1).tolist(), "sigma": [round(float(s), 3) for s in sig],
    "nativeSS": nat_ss,
    "frames": F, "xyz": b64(q16),
    "helix": b64(np.round(helix * 255).astype(np.uint8)),
    "strand": b64(np.round(strand * 255).astype(np.uint8)),
    "ss": b64(ss_codes),
    "Q": [round(float(v), 4) for v in Q], "rmsd": [round(float(v), 3) for v in rmsd],
    "rg": [round(float(v), 3) for v in rg], "hb": hb_count.tolist(),
    "time": [round(float(s) * 0.01, 1) for s in steps], "temp": [round(float(t), 3) for t in temps],
    "qres": b64(np.round(np.clip(qres_s, 0, 1) * 255).astype(np.uint8)),
    "resFold": resFold,
    "events": events,
    "land": {"nq": nq, "nr": nr, "rgmin": rgmin, "rgmax": rgmax, "fcap": Fcap, "T": 1.03, "F": b64(land.T.copy())},
}
json.dump(out, open("/home/claude/web/ubq_fold.json", "w"), ensure_ascii=False, separators=(",", ":"))
import os; print("size KB", os.path.getsize("/home/claude/web/ubq_fold.json") // 1024)
print("Q end", Q[-1], "rmsd start/end", rmsd[0], rmsd[-1], "rg", rg[0], rg[-1])
