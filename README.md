# 分子 3D 展覽館 / Molecular Structure Exhibition

**▶ 直接開啟 / Open the gallery: https://rolanthhuang.github.io/molecularstructureEX/** ([English](https://rolanthhuang.github.io/molecularstructureEX/?lang=en))

Bilingual (繁體中文 / English via `?lang=en`) interactive 3D gallery of molecular structures, built with Three.js. Every page is a self-contained static exhibit: open `index.html` (or serve the repo root with any static server / GitHub Pages).

[![Molecular Structure Exhibition — MS2 virus capsid, fully assembled (180 protein chains)](molecular-preview.jpg)](https://rolanthhuang.github.io/molecularstructureEX/virus.html?lang=en)

*MS2 virus capsid · PDB 2MS2 · 180 coat protein chains assembled through icosahedral symmetry.*

## Exhibits (15 pages)
| Page | Topic |
|---|---|
| [`index.html`](https://rolanthhuang.github.io/molecularstructureEX/index.html) ([EN](https://rolanthhuang.github.io/molecularstructureEX/index.html?lang=en)) | Ubiquitin folding (Cα Gō model, all-atom reconstruction) |
| [`dna.html`](https://rolanthhuang.github.io/molecularstructureEX/dna.html) ([EN](https://rolanthhuang.github.io/molecularstructureEX/dna.html?lang=en)) | DNA across species (COX1 barcodes, chaos-game fingerprints) |
| [`virus.html`](https://rolanthhuang.github.io/molecularstructureEX/virus.html) ([EN](https://rolanthhuang.github.io/molecularstructureEX/virus.html?lang=en)) | Icosahedral capsids (MS2, STMV) assembled from BIOMT operators |
| [`drug.html`](https://rolanthhuang.github.io/molecularstructureEX/drug.html) ([EN](https://rolanthhuang.github.io/molecularstructureEX/drug.html?lang=en)) | Drugs in binding pockets (HIV protease, imatinib, nirmatrelvir, donepezil, methotrexate, β2AR) |
| [`nucleosome.html`](https://rolanthhuang.github.io/molecularstructureEX/nucleosome.html) ([EN](https://rolanthhuang.github.io/molecularstructureEX/nucleosome.html?lang=en)) | Nucleosome (1KX5) unwrapping |
| [`hemoglobin.html`](https://rolanthhuang.github.io/molecularstructureEX/hemoglobin.html) ([EN](https://rolanthhuang.github.io/molecularstructureEX/hemoglobin.html?lang=en)) | Hemoglobin T↔R allosteric transition |
| [`ribosome.html`](https://rolanthhuang.github.io/molecularstructureEX/ribosome.html) ([EN](https://rolanthhuang.github.io/molecularstructureEX/ribosome.html?lang=en)) | Ribosome (7K00) |
| [`fp.html`](https://rolanthhuang.github.io/molecularstructureEX/fp.html) ([EN](https://rolanthhuang.github.io/molecularstructureEX/fp.html?lang=en)) | GFP / DsRed |
| [`ab.html`](https://rolanthhuang.github.io/molecularstructureEX/ab.html) ([EN](https://rolanthhuang.github.io/molecularstructureEX/ab.html?lang=en)) | Fab antibody |
| [`gr.html`](https://rolanthhuang.github.io/molecularstructureEX/gr.html) ([EN](https://rolanthhuang.github.io/molecularstructureEX/gr.html?lang=en)) | GroEL–GroES chaperonin |
| [`kcsa.html`](https://rolanthhuang.github.io/molecularstructureEX/kcsa.html) ([EN](https://rolanthhuang.github.io/molecularstructureEX/kcsa.html?lang=en)) | KcsA K⁺ channel (1BL8) |
| [`top7.html`](https://rolanthhuang.github.io/molecularstructureEX/top7.html) ([EN](https://rolanthhuang.github.io/molecularstructureEX/top7.html?lang=en)) | Top7 designed fold: folding intermediate simulation |
| [`bundle.html`](https://rolanthhuang.github.io/molecularstructureEX/bundle.html) ([EN](https://rolanthhuang.github.io/molecularstructureEX/bundle.html?lang=en)) | Designed helical bundles (Crick supercoil fits) |
| [`topo.html`](https://rolanthhuang.github.io/molecularstructureEX/topo.html) ([EN](https://rolanthhuang.github.io/molecularstructureEX/topo.html?lang=en)) | Topology vs folding speed (relative contact order) |
| [`nhelix.html`](https://rolanthhuang.github.io/molecularstructureEX/nhelix.html) ([EN](https://rolanthhuang.github.io/molecularstructureEX/nhelix.html?lang=en)) | N-stranded helical bundles (N > 2): measured laws, design extrapolation, multi-chain Gō dynamics |

## Layout
- `*.html`, `*.js`, `*.json` – built site (bundled JS + precomputed data).
- `src/` – page sources, `i18n.js`, `dict/` (per-page translations), `formulas.js`, `ribbon.js`.
- `prep/` – data-preparation and simulation scripts (Python, C Gō-model engines `go.c` and `prep/nhelix/go_nh.c`), `PROGRESS.md` build log. Raw PDB downloads and trajectories are not included.

## Build
```
npm install
npx esbuild src/<page>.js --bundle --format=esm --minify --target=es2022 --outfile=<page>.js
```
(`src/main.js` → `app.js` for the ubiquitin page; `mk_top7.sh` regenerates `src/top7.js`.)

## Method notes
Folding runs use a Cα Gō model (Langevin BAOAB). Structures come from the PDB; ribbons, H-bonds, DSSP and contact analyses are computed in `prep/`. The topology exhibit reports honestly that the simple Gō model does not reproduce the experimental RCO–rate trend (experimental r ≈ −0.86 over 6 proteins).

## Literature / data
RCSB PDB entries: 2ZTA, 4DZM, 1GCM, 4DZL, 1COS, 1GCL, 1FE6, 1VDF, 4PN8, 3R46, 4PN9, 4H8M, 6Q5J, 4PNA, 6G67 (N-stranded bundles); 1UBQ, 1BNA, 2MS2, 1A34, 1HSG, 1IEP, 7SI9, 1EVE, 4DFR, 2RH1, 1KX5, 4HHB, 1HHO, 7K00, 1EMA, 1G7K, 1MLC, 1VFB, 1AON, 1BL8, 1QYS (Top7), 2A3D, GCN4 bundles, 1GCL/1GCM, 2CI2, 1SRL, 4TQL, 5J0H.
