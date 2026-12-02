# 分子 3D 展覽館 — progress log (resume from here)

Artifact: slug 0b7093f5-2c59-4971-90a6-21216a88275d  (https://claude.ai/artifact/2Qw65G7P9h33L3ySLbMuji)
Files live in /home/claude/web (index.html = protein folding exhibit, app.js, ubq_fold.json).
Each new exhibit = its own page in the SAME artifact (e.g. dna.html + dna.js + data json), with a shared nav row linking all exhibits.
Publish with publish_files mode "patch" (call list_files first; base_version = last version).

User's standing request (2026-11-30 22:52): after each exhibit, keep finding the next protein / genetic material / virus / drug structure, more complex is better, one after another.
If the session breaks (connection or 5-hour token window), a scheduled message resumes work ~5 h later; on each resume re-arm the next 5-hour check-in with send_later. Stop re-arming when the plan below is finished or the user says stop.

## Plan (in order)
1. [done] 泛素摺疊 — Gō-model folding of ubiquitin 1UBQ, all-atom reconstruction (index.html)
2. [done] DNA 物種差異 — COX1 barcode on all-atom B-DNA across species, 3D chaos-game fingerprints, k-mer species map with classification accuracy (dna.html)
3. [done] 病毒衣殼 — full icosahedral capsid assembled from BIOMT operators, assembly animation (virus.html)
4. [done] 藥物與標靶 — drug in its binding pocket (HIV-1 protease or SARS-CoV-2 Mpro + inhibitor), surface/pocket/H-bonds, docking-in animation (drug.html)
5. [done] 核小體 — 147 bp DNA wrapped on histone octamer (1KX5), unwrapping animation (nucleosome.html)
6. [done] 血紅素 T↔R 別構轉換 — 4HHB ↔ 1HHO morph with O2 binding (hemoglobin.html)
7. [skipped — do not retry] CRISPR-Cas9 R-loop — Cas9 + sgRNA + target DNA (cas9.html)
8. [done] 核糖體 (7K00) — if a structure file is reachable (ribosome.html)

## Data sources that work
- raw.githubusercontent.com is reachable; RCSB/NCBI are blocked. Find files with `gh api -X GET search/code -f q='filename:XXXX.pdb'`.
- DNA inputs in /home/claude/dna_in (vert/ = 247 vertebrate mtDNAs by class; named/ = human, chimp, mouse, cow, chicken, zebrafish, fly, lambda, SARS-CoV-2, tobacco plastome, yeast chrI, E. coli 50 kb).

## Log
- 2026-11-30 22:40 protein exhibit published (v 1796049601-b1a3)
- 2026-11-30 23:10 DNA exhibit published as dna.html in the same artifact (v 1796051420-18cb); artifact renamed 分子 3D 展覽館; nav row added to index.html + dna.html (add new exhibits to BOTH navs)
- DNA sources: /home/claude/dna_in/dna_prep.py (data), bdna.py (1BNA templates); viewer src /home/claude/web/src/dna.js; build: npx esbuild src/X.js --bundle --format=esm --minify --target=es2022 --outfile=X.js
- 2026-11-30 23:26 virus exhibit published as virus.html (MS2 2MS2 T=3 + STMV 1A34 with RNA; 60 instanced AUs, assembly animation, cutaway, atoms zoom) — v 1796052369-47f6. Nav now has 3 links in index/dna/virus (add each new exhibit to ALL navs). Shared ribbon builder: src/ribbon.js. Prep: /home/claude/virus_in/virus_prep.py
- 2026-11-30 23:36 drug exhibit published as drug.html (5 complexes: 1HSG indinavir, 1IEP imatinib, 7SI9 nirmatrelvir covalent, 1EVE donepezil, 4DFR methotrexate; computed H-bond/hydrophobic/pi/covalent, buried SASA, docking anim, view-facing cut plane) — v 1796052926-d2e3. Navs now 4 links. Prep: /home/claude/drug_in/drug_prep.py. Full holo PDBs: raw.githubusercontent.com/rdk/p2rank-datasets/master/holo4k/<id>.pdb
- Data found for next: 1KX5 nucleosome (Rockman6/CellSim assets/proteins/nucleosome_1kx5.pdb), 4HHB hemoglobin (muhabdullahd/protein-structure-gnn data/raw/4HHB.pdb); still need R-state (1HHO/2DN1) for the T↔R morph; Cas9 4OO8 not found yet.
- 2026-12-01 04:01 nucleosome exhibit published as nucleosome.html (1KX5 Cα+P trace -> full-atom DNA via 1BNA templates fitted on P atoms, breathing/unwrapping, histone ribbons+surface) — v 1796068873-2117. Navs now 5 links. Prep: /home/claude/nuc_in/nuc_prep.py
- 2026-12-01 04:08 hemoglobin exhibit published as hemoglobin.html (T 4HHB protein from minouemmad master + hemes from muhabdullahd, R 1HHO + BIOMT; α1β1-aligned morph, Fe out-of-plane, His146–Asp94, BPG pocket, 13.0° quaternary rotation, Hill curve) — v 1796069265-31ed. Navs now 6 links. Prep: /home/claude/hb_in/hb_prep.py
- 2026-12-01 04:15 CRISPR-Cas9 exhibit dropped (stopped; not to be resumed or retried). Next item: ribosome (item 8) if a structure file is reachable; after that the plan is complete — stop re-arming the 5-hour check-in.
- 2026-12-01 04:20 ribosome: only a single-protein fragment of 1JJ2 is reachable (ThibaultLatrille/SimuEvol, chain B only); RCSB blocked. PLAN COMPLETE — the 09:02 check-in should just report and NOT re-arm.
- 2026-12-01 08:19 files.rcsb.org reachable now; resumed item 8 (ribosome). PLAN NOT complete until ribosome.html is published.
- 2026-12-01 08:26 ribosome exhibit published as ribosome.html (E. coli 70S 7K00, 1.98 Å; cartoon + subunit surfaces, subunit split, schematic translocation from real A/P tRNA poses) — v 1796084750-1bb3. Navs now 7 links. PLAN COMPLETE — the 09:02 check-in should only report and NOT re-arm.
- 2026-12-01 08:26 check-in (trigger run by hand): all 8 items resolved (7 done, Cas9 skipped); nothing to resume, not re-armed.
- 2026-12-01 09:03 (Taipei) scheduled check-in: plan complete, nothing to resume, not re-armed.
- 2026-12-01 09:50 (Taipei) bilingual zh/EN added to all 7 exhibits (src/i18n.js + src/dict/*.js; ?lang=en, localStorage, browser-language detect, nav toggle) — v 1796089755-9d10. Chinese backup at /home/claude/web_backup_zh. Plan remains complete.
- 2026-12-01 10:20 Phase A started (user chose A; Sonnet 5.5): GFP 1EMA, Fab 1VFB/1MLC, GroEL-GroES 1AON, KcsA 1BL8, GPCR 2RH1. Data in /home/claude/phaseA. Each exhibit must be bilingual (src/dict/*.js + i18n).
- 2026-12-01: 螢光蛋白 (GFP 1EMA + DsRed 1G7K) bilingual exhibit published (v 1796093385-2f0b). Next: A2 Fab antibody–antigen.
- 2026-12-01: 抗體與抗原 (1VFB) published v 1796094155-1755; also zh residue names (rz) in fp/drug. Next: A3 GroEL–GroES (1AON). User asked about formulas per exhibit -> offered formula panel (unanswered).
- 2026-12-01: GroEL–GroES (1AON) published + formula overlay (src/formulas.js; ƒ/single-formula mode for crowded pages) on all pages, v 1796095522-ba37. Next: A4 KcsA (1BL8), A5 GPCR (2RH1).
- 2026-12-01: KcsA 鉀通道 (1BL8, kcsa.html) + β2AR carazolol (2RH1, drug tab 6) published; formulas for kcsa. Phase A complete.
- 2026-12-01 11:55 (Taipei) Phase B started (Opus 5.5 high, user confirmed). Old 5-h trigger deleted. Plan: B1 Top7 1QYS Gō folding page (top7.html); B2 Crick helical-bundle builder w/ 2A3D + 4TQL refs (bundle.html); B3 topology vs folding speed (Gō sims 1ENH/2CI2/1SRL/1PGB/1UBQ/1QYS/2A3D vs RCO). Data in /home/claude/phaseB. Benign/physical only.
- 2026-12-01 12:55 (Taipei) Phase B built locally (not yet published): top7.html (Gō 1QYS; src/top7.js generated by web/mk_top7.sh from main.js + top7_extra.part.js; data top7_fold.json, top7_extra.json; prep /home/claude/phaseB/top7/process_top7.py on t7/fold_103), bundle.html (Crick builder; bundle_data.json from phaseB/bundle_final.py; fits ccfit.json + fit2a3d.json), topo.html (topo_data.json from phaseB/topo_prep.py; fpt runs in phaseB/fpt/fpt.log). Nav now 14 links in all pages. formulas.js: fit() now stays above the bottom-left .minis card (fixes overlap on index/top7).
- 2026-12-01 12:52 (Taipei) Published Phase B pages top7.html, bundle.html, topo.html (topo with partial fpt data) — v 1796100691-c465. Remaining: finish fpt runs (stop after 6 per protein = 42 lines in fpt/fpt.log), rerun topo_prep.py + t7extra.py (eqC done), rebuild topo.js/top7.js, republish, report.
- 2026-12-01 13:08 (Taipei) Phase B COMPLETE — v 1796101680-e623. topo: 70/70 fpt runs folded; exp r(ln k, RCO) = −0.86 (6 proteins; −0.66 natural only); Gō r = +0.22 vs RCO, −0.61 vs length (trend NOT reproduced — shown as such, x-axis toggle RCO/L). Top7: 3 basins (T=1.00: U 28 / I 64 / N 8 %; T=0.97: I 28 / N 71 %), C-half first in 15/16 runs. Bundle fits: GCN4 R0 4.90/6.65/7.61 Å (RMSD 0.57/0.53/0.71), α3D 6.79 Å (1.12). No scheduled task armed.
- 2026-12-02 N 股螺旋展品 (nhelix.html) 發布 — v 1796178441-534e。內容：15 個真實 N 股束 (N=2–8, PDB 生物組裝體) 量測幾何與核心 register；廣義 Crick 參數化 (每圈殘基數 → ω₀ → 螺距角)；以實測校正的單球側鏈堆疊模型 + rotamer 重堆疊；d_nn(N) = 7.80 + 29.2/N² 外推到 N=14；多鏈 Cα Gō + Langevin (go_nh.c) 112 次模擬求解離溫度。關鍵結果：d_nn 隨 N 下降 (10.9→8.1 Å)、孔洞張開 (0.5→5.0 Å)、e/g 位置由帶電→Ala；Tm 在 N≈7 後飽和 (r(Tm, 鏈間接觸/殘基) = 0.973)；N=12 在接近 Tm 時仍保持設計幾何。來源程式：/home/claude/phaseB/nh/
