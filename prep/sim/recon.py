"""All-atom reconstruction from a Cα trace using native-derived rigid peptide planes + residue frames.
The same algorithm is implemented in the browser (index.html) — keep in sync."""
import numpy as np, json

def unit(v):
    return v / np.linalg.norm(v, axis=-1, keepdims=True)

def plane_frames(A):
    n = len(A)
    P = n - 1
    O = A[:-1].copy()
    x = unit(A[1:] - A[:-1])
    y = np.zeros_like(x)
    prev = None
    for i in range(P):
        yr = np.zeros(3)
        if i > 0:
            u = A[i - 1] - A[i]; u = u - u.dot(x[i]) * x[i]; yr += u / np.linalg.norm(u)
        if i + 2 < n:
            w = A[i + 2] - A[i + 1]; w = w - w.dot(x[i]) * x[i]; yr -= w / np.linalg.norm(w)
        if np.linalg.norm(yr) < 0.3 and prev is not None:
            yr = prev - prev.dot(x[i]) * x[i]
        yr = yr - yr.dot(x[i]) * x[i]
        y[i] = yr / np.linalg.norm(yr)
        prev = y[i]
    z = np.cross(x, y)
    return O, np.stack([x, y, z], axis=1)  # R[p] rows = axes

def res_frame(N, CA, C):
    e1 = unit(C - CA)
    v = N - CA; e2 = unit(v - (v * e1).sum(-1, keepdims=True) * e1)
    e3 = np.cross(e1, e2)
    return np.stack([e1, e2, e3], axis=1)

class Model:
    def __init__(self, native):
        atoms = native["atoms"]; n = native["N"]; self.n = n
        self.atoms = atoms
        X = np.array([a["xyz"] for a in atoms])
        ri = np.array([a["ri"] for a in atoms])
        names = [a["name"] for a in atoms]
        A = np.array([X[k] for k in range(len(atoms)) if names[k] == "CA"])
        self.A0 = A
        Op, Rp = plane_frames(A)
        def get(i, nm):
            for k in range(len(atoms)):
                if ri[k] == i and names[k] == nm: return k
            return None
        Nn = np.array([X[get(i, "N")] for i in range(n)])
        Cn = np.array([X[get(i, "C")] for i in range(n)])
        Rr = res_frame(Nn, A, Cn)
        # assignment: kind 0 = CA itself, 1 = plane p, 2 = residue frame r
        kind = np.zeros(len(atoms), int); ref = np.zeros(len(atoms), int); loc = np.zeros((len(atoms), 3))
        for k, a in enumerate(atoms):
            i, nm = a["ri"], a["name"]
            if nm == "CA":
                kind[k], ref[k] = 0, i; continue
            if nm in ("C", "O") and i < n - 1:
                kind[k], ref[k] = 1, i
            elif nm in ("N", "H") and i > 0:
                kind[k], ref[k] = 1, i - 1
            elif i == 0:
                kind[k], ref[k] = 1, 0
            elif i == n - 1:
                kind[k], ref[k] = 1, n - 2
            else:
                kind[k], ref[k] = 2, i
            if kind[k] == 1:
                loc[k] = Rp[ref[k]] @ (X[k] - Op[ref[k]])
            else:
                loc[k] = Rr[ref[k]] @ (X[k] - A[ref[k]])
        self.kind, self.ref, self.loc = kind, ref, loc
        self.iN = np.array([get(i, "N") for i in range(n)])
        self.iC = np.array([get(i, "C") for i in range(n)])
        self.iO = np.array([get(i, "O") for i in range(n)])
        self.iH = np.array([get(i, "H") if get(i, "H") is not None else -1 for i in range(n)])
        self.X0 = X

    def build(self, A):
        n = self.n
        Op, Rp = plane_frames(A)
        X = np.zeros((len(self.atoms), 3))
        m0 = self.kind == 0; X[m0] = A[self.ref[m0]]
        m1 = self.kind == 1
        X[m1] = Op[self.ref[m1]] + np.einsum('kij,ki->kj', Rp[self.ref[m1]], self.loc[m1])
        Nn = X[self.iN]; Cn = X[self.iC]
        Rr = res_frame(Nn, A, Cn)
        m2 = self.kind == 2
        X[m2] = A[self.ref[m2]] + np.einsum('kij,ki->kj', Rr[self.ref[m2]], self.loc[m2])
        return X

    def backbone(self, X):
        N = X[self.iN]; CA = X[self.iN] * 0; C = X[self.iC]; O = X[self.iO]
        H = np.zeros_like(N); has = np.zeros(self.n, bool)
        for i in range(1, self.n):
            if self.atoms[self.iN[i]]["resn"] == "PRO": continue
            d = C[i - 1] - O[i - 1]; H[i] = N[i] + d / np.linalg.norm(d); has[i] = True
        return N, C, O, H, has
