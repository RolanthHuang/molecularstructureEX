"""Minimal DSSP (Kabsch–Sander H-bond energy, 4-helix, 3-10, bridges) on backbone N, CA, C, O, H."""
import numpy as np

def hbond_matrix(N, CA, C, O, H):
    # E[i,j]: CO of residue i  ->  NH of residue j
    n = len(N)
    rON = np.linalg.norm(O[:, None] - N[None], axis=-1)
    rCH = np.linalg.norm(C[:, None] - H[None], axis=-1)
    rOH = np.linalg.norm(O[:, None] - H[None], axis=-1)
    rCN = np.linalg.norm(C[:, None] - N[None], axis=-1)
    E = 0.084 * 332 * (1 / rON + 1 / rCH - 1 / rOH - 1 / rCN)
    hb = E < -0.5
    for i in range(n):
        for j in range(n):
            if abs(i - j) < 2: hb[i, j] = False
    return hb, E

def assign(hb, has_h):
    n = hb.shape[0]
    hb = hb & has_h[None, :]
    ss = np.array(['C'] * n)
    def turn(k, i): return i + k < n and hb[i, i + k]
    for i in range(1, n - 4):
        if turn(4, i - 1) and turn(4, i):
            for k in range(4): ss[i + k] = 'H'
    def B(i, j): return 0 <= i < n and 0 <= j < n and hb[i, j]
    for i in range(1, n - 1):
        for j in range(1, n - 1):
            if abs(i - j) < 3: continue
            par = (B(i - 1, j) and B(j, i + 1)) or (B(j - 1, i) and B(i, j + 1))
            anti = (B(i, j) and B(j, i)) or (B(i - 1, j + 1) and B(j - 1, i + 1))
            if (par or anti) and ss[i] != 'H':
                ss[i] = 'E'
    for i in range(1, n - 3):
        if ss[i] == 'C' and turn(3, i - 1) and turn(3, i):
            for k in range(3):
                if ss[i + k] == 'C': ss[i + k] = 'G'
    for i in range(1, n - 1):  # fill single gaps in strands
        if ss[i] == 'C' and ss[i - 1] == 'E' and ss[i + 1] == 'E': ss[i] = 'E'
    return ''.join(ss)
