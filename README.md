# 分子 3D 展覽館 / Molecular Structure Exhibition

Bilingual (繁體中文 / English via `?lang=en`) interactive 3D gallery of molecular structures, built with Three.js. Every page is a self-contained static exhibit: open `index.html` (or serve the repo root with any static server / GitHub Pages).

## Exhibits (14 pages)
| Page | Topic |
|---|---|
| `index.html` | Ubiquitin folding (Cα Gō model, all-atom reconstruction) |
| `dna.html` | DNA across species (COX1 barcodes, chaos-game fingerprints) |
| `virus.html` | Icosahedral capsids (MS2, STMV) assembled from BIOMT operators |
| `drug.html` | Drugs in binding pockets (HIV protease, imatinib, nirmatrelvir, donepezil, methotrexate, β2AR) |
| `nucleosome.html` | Nucleosome (1KX5) unwrapping |
| `hemoglobin.html` | Hemoglobin T↔R allosteric transition |
| `ribosome.html` | Ribosome (7K00) |
| `fp.html` | GFP / DsRed |
| `ab.html` | Fab antibody |
| `gr.html` | GroEL–GroES chaperonin |
| `kcsa.html` | KcsA K⁺ channel (1BL8) |
| `top7.html` | Top7 designed fold: folding intermediate simulation |
| `bundle.html` | Designed helical bundles (Crick supercoil fits) |
| `topo.html` | Topology vs folding speed (relative contact order) |

## Layout
- `*.html`, `*.js`, `*.json` – built site (bundled JS + precomputed data).
- `src/` – page sources, `i18n.js`, `dict/` (per-page translations), `formulas.js`, `ribbon.js`.
- `prep/` – data-preparation and simulation scripts (Python, C Gō-model engine `go.c`), `PROGRESS.md` build log. Raw PDB downloads and trajectories are not included.

## Build
```
npm install
npx esbuild src/<page>.js --bundle --format=esm --minify --target=es2022 --outfile=<page>.js
```
(`src/main.js` → `app.js` for the ubiquitin page; `mk_top7.sh` regenerates `src/top7.js`.)

## Method notes
Folding runs use a Cα Gō model (Langevin BAOAB). Structures come from the PDB; ribbons, H-bonds, DSSP and contact analyses are computed in `prep/`. The topology exhibit reports honestly that the simple Gō model does not reproduce the experimental RCO–rate trend (experimental r ≈ −0.86 over 6 proteins).

## Literature / data
RCSB PDB entries: 1UBQ, 1BNA, 2MS2, 1A34, 1HSG, 1IEP, 7SI9, 1EVE, 4DFR, 2RH1, 1KX5, 4HHB, 1HHO, 7K00, 1EMA, 1G7K, 1MLC, 1VFB, 1AON, 1BL8, 1QYS (Top7), 2A3D, GCN4 bundles, 1GCL/1GCM, 2CI2, 1SRL, 4TQL, 5J0H.
