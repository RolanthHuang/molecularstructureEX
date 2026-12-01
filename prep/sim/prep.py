"""Parse 1UBQ, build Cα Gō-model parameters (Clementi/Onuchic style)."""
import numpy as np, json, sys

pdb = sys.argv[1]
atoms = []
for line in open(pdb):
    if not line.startswith("ATOM"):
        continue
    name = line[12:16].strip()
    resn = line[17:20].strip()
    resi = int(line[22:26])
    x, y, z = float(line[30:38]), float(line[38:46]), float(line[46:54])
    el = line[76:78].strip() or name[0]
    atoms.append(dict(name=name, resn=resn, resi=resi, xyz=(x, y, z), el=el))

resids = sorted(set(a["resi"] for a in atoms))
N = len(resids)
idx = {r: i for i, r in enumerate(resids)}
for a in atoms:
    a["ri"] = idx[a["resi"]]
ca = np.array([[a["xyz"] for a in atoms if a["ri"] == i and a["name"] == "CA"][0] for i in range(N)])
heavy = [a for a in atoms if a["el"] != "H"]
hx = np.array([a["xyz"] for a in heavy])
hr = np.array([a["ri"] for a in heavy])

# native contacts: any heavy-atom pair within 4.5 Å, |i-j| > 3
d = np.linalg.norm(hx[:, None] - hx[None], axis=-1)
contacts = set()
I, J = np.where(d < 4.5)
for a, b in zip(I, J):
    i, j = hr[a], hr[b]
    if j - i > 3:
        contacts.add((int(i), int(j)))
contacts = sorted(contacts)
print("N", N, "contacts", len(contacts), file=sys.stderr)

with open("params.txt", "w") as f:
    f.write(f"{N} {len(contacts)}\n")
    for p in ca:
        f.write(f"{p[0]:.4f} {p[1]:.4f} {p[2]:.4f}\n")
    for i, j in contacts:
        f.write(f"{i} {j} {np.linalg.norm(ca[i]-ca[j]):.4f}\n")

json.dump(dict(atoms=atoms, N=N, contacts=contacts), open("native.json", "w"))
