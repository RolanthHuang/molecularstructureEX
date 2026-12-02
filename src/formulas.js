import { L } from './i18n.js';
// Main formulas behind each exhibit's numbers, drawn into the empty lower-left of the stage.
const DSSP = ['二級結構 (DSSP)', 'Secondary structure (DSSP)', 'E = 0.084·332·(1/r_ON + 1/r_CH − 1/r_OH − 1/r_CN) kcal/mol;  E < −0.5 → H-bond'];
const SASA = ['被埋面積 (Shrake–Rupley)', 'Buried area (Shrake–Rupley)', 'SASA = Σ_atoms f_free·4π(R+1.4)²;  BSA = SASA_alone − SASA_complex'];
const GAUSS = ['分子表面', 'Molecular surface', 'F(x) = Σ_i exp[−K(|x − x_i|²/R_i² − 1)];  surface: F = 1'];
const HB = ['交互作用判定', 'Interaction criteria', 'H-bond: N/O···N/O ≤ 3.4 Å;  hydrophobic: C···C ≤ 4.0 Å'];
const F = {
  ubq: [
    ['Gō 勢能', 'Gō potential', 'V = Σ K_r(r−r₀)² + Σ K_θ(θ−θ₀)² + Σ K_φ[1−cos(φ−φ₀)] + Σ_native ε[5(σ/r)¹² − 6(σ/r)¹⁰] + Σ_non-native ε(σ/r)¹²'],
    ['Langevin 動力學', 'Langevin dynamics', 'm·r̈ = −∇V − γ·ṙ + √(2γk_BT)·ξ(t)'],
    ['摺疊座標', 'Folding coordinates', 'Q = native contacts formed / 159;   Rg = √(Σ|r_i − r_cm|² / N)'],
    ['自由能地景', 'Free-energy landscape', 'F(Q, Rg) = −k_BT · ln P(Q, Rg)'],
    DSSP,
  ],
  dna: [
    ['混沌遊戲指紋', 'Chaos-game fingerprint', 'P_{n+1} = (P_n + V_b) / 2,   V_b ∈ {A, C, G, T} tetrahedron vertices'],
    ['k-mer 地圖', 'k-mer map', 'clr(f_i) = ln f_i − (1/K)·Σ_j ln f_j  →  PCA;  accuracy = 5-fold CV'],
    ['雙螺旋堆疊', 'Helix stacking', 'bp_n:  z = 3.38 Å · n,   θ = 35.4° · n'],
  ],
  virus: [
    ['衣殼對稱', 'Capsid symmetry', 'x′ = R_k·x + t_k  (k = 1…60 BIOMT);   subunits = 60·T,  T = h² + hk + k²'],
    GAUSS,
    DSSP,
  ],
  drug: [HB, ['π 堆疊／共價', 'π stacking / covalent', 'π: ring-centre ≤ 5.5 Å (parallel) or ≤ 6 Å (perpendicular);  covalent ≤ 2.05 Å'], SASA, GAUSS],
  fp: [['桶幾何', 'Barrel geometry', 'axis = first singular vector of strand Cα;  R = median_i |(c_i − c̄)_⊥ axis|'], HB, SASA, DSSP],
  ab: [HB, ['經水氫鍵', 'Water-bridged H-bond', 'one water with N/O ≤ 3.4 Å to both antibody and antigen'], SASA, ['介面法線', 'Interface normal', 'n̂ = (c_epitope − c_paratope) / |c_epitope − c_paratope|']],
  gr: [['七重軸與外徑', '7-fold axis and diameter', 'axis = (c_trans − c_cis)/|…|;   D = 2·P₉₉( |(Cα − c)_⊥ axis| )'], SASA, ['疏水側鏈判定', 'Lining side chains', 'inward: |sc_⊥| < |Cα_⊥| − 1.5 Å,   SASA_sc ≥ 15 Å²,   in ≥ 5 chains'], DSSP],
  kcsa: [
    ['孔道半徑（HOLE 式）', 'Pore radius (HOLE-style)', 'R(z) = max_{x ∈ disk(3 Å) at z}  min_i ( |x − r_i| − R_vdW,i )'],
    ['K⁺ 配位', 'K⁺ coordination', 'CN = #{ O : |r_O − r_K| ≤ 3.4 Å }'],
    ['四重軸', '4-fold axis', 'axis = plane normal of the four Cα centroids;   |K⁺_⊥ axis| ≈ 0'],
    GAUSS,
  ],
  bundle: [
    ['Crick 超螺旋', 'Crick supercoil', 'x = R₀cosθ + r₁[cosψ·û + sinψ·v̂],  θ = θ_k − s·ω₀,  ψ = 102.857°·t + φ₁ + Δφ_atom'],
    ['螺距角', 'Pitch angle', 'tan α = 2πR₀ / P;   rise along axis = 1.54 Å · cos α'],
    ['擬合', 'Fit', 'min_{R₀, P, φ} RMSD_Cα( Kabsch(generated, real) )'],
  ],
  top7: [
    ['Gō 勢能', 'Gō potential', 'V = Σ K_r(r−r₀)² + Σ K_θ(θ−θ₀)² + Σ K_φ[1−cos(φ−φ₀)] + Σ_native ε[5(σ/r)¹² − 6(σ/r)¹⁰] + Σ_non-native ε(σ/r)¹²'],
    ['摺疊座標', 'Folding coordinates', 'Q = native contacts formed / 194;   Q_part = formed contacts within a segment / its total'],
    ['自由能', 'Free energy', 'F(Q) = −k_BT · ln P(Q)  at T ≈ T_f'],
    DSSP,
  ],
  topo: [
    ['相對接觸序', 'Relative contact order', 'RCO = (1 / (L·N_c)) · Σ_contacts |i − j|   (heavy atoms ≤ 6 Å)'],
    ['首次通過時間', 'First-passage time', 'τ_f = ⟨ first t with Q̄(t) ≥ 0.75 ⟩  at T = 0.90·T_f'],
    ['相關係數', 'Correlation', 'r = cov(ln k, RCO) / (σ_ln k · σ_RCO),   k = 1/τ_f'],
  ],
  nuc: [
    ['剛體擬合 (Kabsch)', 'Rigid fit (Kabsch)', 'RMSD = √( Σ|R·x_i + t − y_i|² / N ),   R = V·diag(1,1,det(V·Uᵀ))·Uᵀ'],
    ['接觸', 'Contact', 'bp touches histone if  min_j |P − Cα_j| < 7 Å'],
    GAUSS,
  ],
  hb: [
    ['氧結合曲線', 'Oxygen-binding curve', 'Y = pO₂ⁿ / (P₅₀ⁿ + pO₂ⁿ)   (Hill; Hb: P₅₀ ≈ 26 mmHg, n ≈ 2.8)'],
    ['鐵偏離量', 'Iron displacement', 'd = (r_Fe − c_ring) · n̂   (n̂ = plane normal of pyrrole N atoms)'],
    ['中間態', 'Interpolated state', 'x(λ) = (1 − λ)·x_T + λ·x_R'],
    ['疊合誤差', 'Superposition error', 'RMSD = √( Σ d_i² / N )   (Cα, α₁β₁)'],
  ],
  nhelix: [
    ['廣義 Crick 參數化', 'Generalized Crick parameterization', 'ω₁ = 360°/rpt,  ω₀ = 99.1° − ω₁,  sin α = |ω₀|·R₀ / d,  P = 2πR₀ / tan α   (d = 1.54 Å)'],
    ['堆疊與孔洞', 'Packing and lumen', 'd_nn = 2R₀·sin(π/N);   lumen = max_z min_i ( |x_i,⊥| − √(R_i² − Δz²) )'],
    ['經驗律（量自 15 個真實束）', 'Empirical law (15 real bundles)', 'd_nn(N) = 7.80 + 29.2/N² Å  (rms 0.23 Å, N ≥ 3);   core floor: backbone ≥ 3.1 Å, side chain ≥ 0.842(r_i+r_j)'],
    ['Crick 角（核心判定）', 'Crick angle (core test)', 'ω_res = atan2( (Cα − axis)·û, (Cα − axis)·ŵ ),  ŵ = toward bundle axis;  |ω| → 0 = points at the core'],
    ['多鏈 Gō 勢能', 'Multi-chain Gō potential', 'V = Σ_chains [bond + angle + dihedral] + Σ_native ε[5(σ/r)¹² − 6(σ/r)¹⁰] + Σ_non-native ε(σ/r)¹² + Σ_i k_w·max(0, |r_i| − R_wall)²'],
    ['解離溫度', 'Dissociation temperature', 'Tm:  ⟨n_bound⟩(Tm) = N/2,  a chain counted bound at ≥ 3 inter-chain native contacts'],
  ],
  ribo: [GAUSS, ['質量估算', 'Mass estimate', 'M ≈ N_residues × mean residue mass'], DSSP],
};
const CSS = `#fml{position:absolute;left:16px;bottom:12px;width:min(430px,34vw);font:11.5px/1.45 ui-monospace,"SF Mono",Menlo,Consolas,monospace;color:var(--muted);pointer-events:none;z-index:2;text-shadow:0 0 8px var(--scene),0 0 3px var(--scene)}
#fml b{display:block;font:600 11px/1.3 "IBM Plex Sans","Noto Sans TC",sans-serif;letter-spacing:.04em;color:var(--ink);opacity:.8;margin:6px 0 1px}
#fml div{opacity:.85;overflow-wrap:anywhere}
#fmlBtn{position:absolute;left:16px;bottom:12px;width:30px;height:30px;border-radius:50%;border:1px solid var(--line);background:var(--glass);color:var(--muted);cursor:pointer;font:600 14px/1 "IBM Plex Sans",serif;z-index:3;display:none}
@media (max-width:760px){#fml,#fmlBtn{display:none!important}}`;
const BTN = new Set(['ubq', 'ribo', 'fp', 'drug', 'ab', 'top7']);   // subject fills the stage: formulas live behind the ƒ button
const esc = (f) => f.replace(/&/g, '&amp;').replace(/</g, '&lt;');
export function initFormulas(key) {
  const items = F[key]; if (!items) return;
  const stage = document.getElementById('stage'), head = document.querySelector('.head');
  const st = document.createElement('style');
  st.textContent = CSS + `#fmlMore{pointer-events:auto;cursor:pointer;margin-top:6px;font:500 11.5px "IBM Plex Sans","Noto Sans TC",sans-serif;color:var(--q);background:none;border:0;padding:2px 0;text-shadow:none}
#fmlPop{position:absolute;left:16px;bottom:52px;width:min(560px,calc(100% - 32px));max-height:70%;overflow:auto;background:var(--glass);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid var(--line);border-radius:14px;padding:12px 16px;z-index:6;font:12px/1.5 ui-monospace,"SF Mono",Menlo,Consolas,monospace;color:var(--muted);cursor:pointer}
#fmlPop b{display:block;font:600 12px/1.3 "IBM Plex Sans","Noto Sans TC",sans-serif;color:var(--ink);margin:8px 0 1px}#fmlPop b:first-child{margin-top:0}`;
  document.head.appendChild(st);
  const box = document.createElement('div'); box.id = 'fml'; box.setAttribute('aria-label', L('主要計算公式', 'Main formulas'));
  const btn = document.createElement('button'); btn.id = 'fmlBtn'; btn.type = 'button'; btn.textContent = 'ƒ'; btn.title = L('主要計算公式', 'Main formulas');
  const pop = document.createElement('div'); pop.id = 'fmlPop'; pop.hidden = true;
  pop.innerHTML = items.map(([zh, en, f]) => `<b>${L(zh, en)}</b><div>${esc(f)}</div>`).join('') + `<div style="margin-top:8px;opacity:.6;font-family:inherit">${L('點一下關閉', 'Click to close')}</div>`;
  pop.onclick = () => { pop.hidden = true; };
  const toggle = () => { pop.hidden = !pop.hidden; };
  btn.onclick = toggle;
  stage.append(box, btn, pop);
  const more = () => `<button type="button" id="fmlMore">${L('＋ 全部公式', '+ all formulas')}</button>`;
  function fit() {
    if (innerWidth <= 760) return;
    const sr = stage.getBoundingClientRect(), hr = head ? head.getBoundingClientRect() : { bottom: sr.top };
    const ob = document.querySelector('.minis'), obr = ob && ob.offsetParent ? ob.getBoundingClientRect() : null;
    const low = obr && obr.left < sr.left + sr.width / 2 && obr.top > hr.bottom ? obr.top - 10 : sr.bottom - 12;   // stay above a bottom-left card (folding pages)
    const lift = Math.max(12, sr.bottom - low); box.style.bottom = btn.style.bottom = `${lift}px`; pop.style.bottom = `${lift + 40}px`;
    const free = low - Math.max(hr.bottom, sr.top) - 18;
    const render = (k) => { box.innerHTML = items.slice(0, k).map(([zh, en, f]) => `<b>${L(zh, en)}</b><div>${esc(f)}</div>`).join('') + (k < items.length ? more() : ''); const m = box.querySelector('#fmlMore'); if (m) m.onclick = toggle; };
    box.style.display = 'block'; btn.style.display = 'none';
    let n = items.length; render(n);
    while (n > 0 && box.offsetHeight > free) render(--n);
    if (BTN.has(key) && n > 1) { n = 1; render(1); }
    if (n === 0) { box.style.display = 'none'; btn.style.display = 'block'; }
  }
  new ResizeObserver(fit).observe(stage); if (head) new ResizeObserver(fit).observe(head);
  fit();
}
