import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ribbonGeometry, mergeGeos } from './ribbon.js';
import { initI18n, t as tx, L as Lx, rz } from './i18n.js';
import DICT from './dict/nhelix.js';
initI18n(DICT);
import { initFormulas } from './formulas.js'; initFormulas('nhelix');

const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const C = (h) => new THREE.Color(h);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fx = (v, d = 2) => (v == null || Number.isNaN(v) ? '—' : (+v).toFixed(d));

/* ------------------------------------------------------------------ renderer */
const mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const S = { n: 7, dR0: 0, rpt: null, rib: true, core: true, lum: true, real: false, quality: mobile ? 'high' : 'ultra', autoRotate: false };
const stage = $('stage'), canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NeutralToneMapping;
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0, 60, 460);
const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 3000);
const controls = new OrbitControls(camera, canvas); controls.enableDamping = true; controls.dampingFactor = 0.08; controls.autoRotateSpeed = 0.55;
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.6;
scene.add(new THREE.HemisphereLight(0xdfeaf5, 0x3a2f2a, 0.6));
const key = new THREE.DirectionalLight(0xfff4e6, 2.2); const keyT = new THREE.Object3D(); scene.add(keyT, key); key.target = keyT;
scene.add(new THREE.DirectionalLight(0x9cc9ff, 0.9).translateX(-60));
const QUAL = { fast: { pr: 1, ao: false, sps: 8, prof: 12, seg: 10, msaa: 0 }, high: { pr: 1.5, ao: true, sps: 10, prof: 16, seg: 16, msaa: 4 }, ultra: { pr: 2, ao: true, sps: 13, prof: 20, seg: 22, msaa: 4 } };
const phys = (o = {}) => new THREE.MeshPhysicalMaterial({ roughness: 0.34, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.25, ...o });
const ribMat = phys({ vertexColors: true });
const coreMat = phys({ clearcoat: 0.85, roughness: 0.26 });   // InstancedMesh colours come from instanceColor, not vertexColors
const lumMat = phys({ color: 0x3fc1c9, transparent: true, opacity: 0.17, side: THREE.DoubleSide, depthWrite: false, roughness: 0.1, clearcoat: 1 });
const realMat = new THREE.MeshStandardMaterial({ color: 0x9fb1bc, roughness: 0.5, transparent: true, opacity: 0.6 });
const HC = ['#e7849f', '#5aa0d6', '#6fcf94', '#e0a45a', '#c28be0', '#5fd1d1', '#f0906b', '#8f9ee6',
  '#c9d14f', '#e86fb0', '#4fb8a0', '#b0863f', '#7fc7cf', '#d98cc0'].map(C);
const COLA = C('#ffd24a'), COLD = C('#ff7a45'), COLF = C('#7fb8e8');

const D = await (await fetch('nhelix_data.json')).json();
const BUILD = {}; for (const b of D.builds) BUILD[b.n] = b;
const OBSN = {}; for (const o of D.obs) (OBSN[o.N] = OBSN[o.N] || []).push(o);
const REPOF = {}; for (const o of D.obs) if (o.chains) REPOF[o.N] = o;
const NLIST = Object.keys(BUILD).map(Number).filter((n) => n >= 2 && n <= 14).sort((a, b) => a - b);
const D2R = Math.PI / 180, AT = D.alpha_twist, RISE = D.rise;
const root = new THREE.Group(); root.rotation.x = -Math.PI / 2; scene.add(root);
const UP = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), Qt = new THREE.Quaternion(), Sv = new THREE.Vector3();

/* ------------------------------------------------------------------ Crick generator (same equations as the Python pipeline) */
function params(R0, rpt) {
  const w1 = 360 / rpt, w0 = AT - w1;
  const s = clamp((w0 * D2R * R0) / RISE, -1, 1);
  const al = Math.asin(s);
  const pitch = Math.abs(al) > 1e-9 ? (2 * Math.PI * R0) / Math.tan(al) : Infinity;
  return { w0, w1, alpha: al / D2R, pitch: Math.abs(pitch), hand: w0 > 0 ? 'right' : 'left', strain: Math.abs(s) };
}
const phiCenter = (rpt) => { const w1 = 360 / rpt; const m = (((3 * w1 + 180) % 360) + 360) % 360 - 180; return 180 - m / 2; };
const ATOMS = ['N', 'CA', 'C', 'O', 'CB'];
function gen(n, R0, rpt, phi, L) {
  const p = params(R0, rpt), al = p.alpha * D2R;
  const kap = (RISE * Math.sin(al)) / R0, hz = RISE * Math.cos(al);
  const out = {}; for (const a of ATOMS) out[a] = new Float32Array(n * L * 3);
  for (let k = 0; k < n; k++) {
    const th0 = (2 * Math.PI * k) / n;
    for (let t = 0; t < L; t++) {
      const s = t - (L - 1) / 2, th = th0 - s * kap;
      const ct = Math.cos(th), st = Math.sin(th);
      const cx = R0 * ct, cy = R0 * st, cz = s * hz;
      let tx = R0 * st * kap, ty = -R0 * ct * kap, tz = hz;
      const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      let ux = ct, uy = st, uz = 0;
      const dp = ux * tx + uy * ty + uz * tz; ux -= tx * dp; uy -= ty * dp; uz -= tz * dp;
      const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
      const vx = ty * uz - tz * uy, vy = tz * ux - tx * uz, vz = tx * uy - ty * ux;
      for (const a of ATOMS) {
        const o = D.off[a], r = o[0], dpa = o[1], zz = o[2];
        const ps = (p.w1 * t + phi + dpa) * D2R;
        const co = Math.cos(ps) * r, si = Math.sin(ps) * r;
        const i = (k * L + t) * 3;
        out[a][i] = cx + co * ux + si * vx + zz * tx;
        out[a][i + 1] = cy + co * uy + si * vy + zz * ty;
        out[a][i + 2] = cz + co * uz + si * vz + zz * tz;
      }
    }
  }
  return out;
}

/* ------------------------------------------------------------------ scene build */
let ribG = null, coreG = null, lumG = null, realG = null, labels = [];
let cur = null;
const LEN = 28;
function dispose(o) { if (!o) return; o.traverse((x) => { if (x.geometry) x.geometry.dispose(); }); o.removeFromParent(); }
function cylM(a, b, r) { const d = b.clone().sub(a); const l = d.length() || 1e-6; Qt.setFromUnitVectors(UP, d.multiplyScalar(1 / l)); Sv.set(r, l, r); return M.compose(a, Qt, Sv); }
const V3 = (arr, i) => new THREE.Vector3(arr[3 * i], arr[3 * i + 1], arr[3 * i + 2]);

function build() {
  const n = S.n, b = BUILD[n];
  const rpt = S.rpt == null ? b.rpt : S.rpt;
  const R0 = Math.max(2.5, b.R0 + S.dR0);
  const phi = phiCenter(rpt);
  const g = gen(n, R0, rpt, phi, LEN);
  const p = params(R0, rpt);
  cur = { n, b, rpt, R0, phi, g, p };
  const q = QUAL[S.quality];
  dispose(ribG); dispose(coreG); dispose(lumG); dispose(realG);

  // ribbon, one helix per chain
  const geos = [];
  for (let k = 0; k < n; k++) {
    const ca = new Float32Array(LEN * 3), cc = new Float32Array(LEN * 3), oo = new Float32Array(LEN * 3), col = new Float32Array(LEN * 3);
    const c0 = HC[k % HC.length];
    for (let t = 0; t < LEN; t++) {
      for (let j = 0; j < 3; j++) {
        ca[3 * t + j] = g.CA[(k * LEN + t) * 3 + j];
        cc[3 * t + j] = g.C[(k * LEN + t) * 3 + j];
        oo[3 * t + j] = g.O[(k * LEN + t) * 3 + j];
      }
      col[3 * t] = c0.r; col[3 * t + 1] = c0.g; col[3 * t + 2] = c0.b;
    }
    geos.push(ribbonGeometry({ ca, c: cc, o: oo, ss: 'H'.repeat(LEN), colors: col, sps: q.sps, M: q.prof }));
  }
  ribG = new THREE.Mesh(mergeGeos(geos), ribMat); root.add(ribG);

  // core side chains: spheres at the side-chain centroid of a, d (core) and e, g (flank)
  const pos = [0, 3, 4, 6], isCore = { 0: 1, 3: 1, 4: 0, 6: 0 };
  const items = [];
  for (let k = 0; k < n; k++) {
    for (let t = 0; t < LEN; t++) {
      const h = t % 7; if (!pos.includes(h)) continue;
      const rn = b.seq7[h];
      const i = (k * LEN + t) * 3;
      const ca = new THREE.Vector3(g.CA[i], g.CA[i + 1], g.CA[i + 2]);
      const cb = new THREE.Vector3(g.CB[i], g.CB[i + 1], g.CB[i + 2]);
      const u = cb.clone().sub(ca).normalize();
      const cd = D.cent[rn] != null ? D.cent[rn] : 1.9;
      items.push({ p: ca.add(u.multiplyScalar(cd)), r: (D.rad[rn] != null ? D.rad[rn] : 2) * (isCore[h] ? 0.62 : 0.46), core: isCore[h], h, rn });
    }
  }
  const sg = new THREE.SphereGeometry(1, q.seg, Math.max(6, q.seg >> 1));
  coreG = new THREE.InstancedMesh(sg, coreMat, items.length);
  coreG.frustumCulled = false;
  items.forEach((it, i) => {
    M.makeScale(it.r, it.r, it.r).setPosition(it.p.x, it.p.y, it.p.z);
    coreG.setMatrixAt(i, M);
    coreG.setColorAt(i, it.core ? (it.h === 0 ? COLA : COLD) : COLF);
  });
  if (coreG.instanceColor) coreG.instanceColor.needsUpdate = true;
  coreG.instanceMatrix.needsUpdate = true;
  root.add(coreG);

  // lumen cylinder at the measured/predicted free radius
  const hz = RISE * Math.cos(p.alpha * D2R), len = hz * (LEN - 1) * 0.92;
  const lr = Math.max(0.12, b.lumen);
  lumG = new THREE.Mesh(new THREE.CylinderGeometry(lr, lr, len, Math.max(20, q.seg * 2), 1, true), lumMat);
  lumG.rotation.x = Math.PI / 2; root.add(lumG);

  // real structure overlay (one representative per N, N <= 8)
  const rep = REPOF[n];
  if (rep) {
    let cnt = 0; for (const c of rep.chains) cnt += c.ca.length / 3 - 1;
    const cg = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true); cg.translate(0, 0.5, 0);
    realG = new THREE.InstancedMesh(cg, realMat, cnt); realG.frustumCulled = false;
    let i = 0;
    for (const c of rep.chains) {
      const L2 = c.ca.length / 3;
      for (let t = 0; t < L2 - 1; t++) { realG.setMatrixAt(i++, cylM(V3(c.ca, t), V3(c.ca, t + 1), 0.26)); }
    }
    realG.instanceMatrix.needsUpdate = true;
    root.add(realG);
  }
  labels = [];
  applyVis(); frameCam(); renderPanel(); drawAll(); needsRender = true;
}
function applyVis() {
  if (ribG) ribG.visible = S.rib;
  if (coreG) coreG.visible = S.core;
  if (lumG) lumG.visible = S.lum;
  if (realG) realG.visible = S.real;
  needsRender = true;
}

/* ------------------------------------------------------------------ camera */
function frameCam() {
  const box = new THREE.Box3().setFromObject(ribG || root);
  const c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  const r = Math.max(sz.x, sz.y, sz.z) * 0.62;
  const dist = (r / Math.tan((camera.fov * D2R) / 2)) * 1.5;
  controls.target.copy(c);
  camera.position.set(c.x + dist * 0.40, c.y + dist * 0.70, c.z + dist * 0.59);   // tilted toward the bundle axis so the N-fold ring reads
  camera.near = Math.max(0.5, dist / 80); camera.far = dist * 12; camera.updateProjectionMatrix();
  keyT.position.copy(c); key.position.set(c.x + dist, c.y + dist * 0.8, c.z + dist * 0.6);
  controls.update(); needsRender = true;
}

/* ------------------------------------------------------------------ panel */
function renderPanel() {
  const { n, b, rpt, R0, p } = cur;
  const md = D.md[String(n)];
  const obs = OBSN[n] || [];
  const measured = b.source === 'measured';
  $('vName').textContent = Lx(`${n} 股平行螺旋束`, `${n}-stranded parallel bundle`);
  $('vLat').innerHTML = esc(Lx(
    `核心序列模式 ${b.pat}`,
    `core pattern ${b.pat}`)) + `<span id="srcTag">${esc(measured ? Lx('有實測結構', 'measured') : Lx('外推預測', 'extrapolated'))}</span>`;
  $('nChips').innerHTML = NLIST.map((x) => `<button type="button" data-n="${x}" class="${BUILD[x].source === 'measured' ? '' : 'pred'}" aria-pressed="${x === n}">${x}</button>`).join('');
  $('nChips').querySelectorAll('button').forEach((bt) => { bt.onclick = () => { S.n = +bt.dataset.n; S.dR0 = 0; S.rpt = null; $('pR0').value = '0'; build(); }; });
  $('oR0').textContent = `${fx(R0)}${S.dR0 ? ` (${S.dR0 > 0 ? '+' : ''}${fx(S.dR0, 1)})` : ''}`;
  $('oRpt').textContent = fx(rpt, 3);
  $('pRpt').value = String(Math.round(rpt * 1000));
  const obsR0 = obs.length ? obs.reduce((a, o) => a + o.R0, 0) / obs.length : null;
  const obsDnn = obs.length ? obs.reduce((a, o) => a + o.dnn, 0) / obs.length : null;
  const dnn = 2 * R0 * Math.sin(Math.PI / n);
  const rows = [
    [Lx('超螺旋半徑 R₀', 'Supercoil radius R₀'), `${fx(R0)} Å`, obsR0 ? Lx(`實測 ${fx(obsR0)}`, `measured ${fx(obsR0)}`) : ''],
    [Lx('相鄰軸距', 'Neighbour axis spacing'), `${fx(dnn)} Å`, obsDnn ? Lx(`實測 ${fx(obsDnn)}`, `measured ${fx(obsDnn)}`) : ''],
    [Lx('每圈殘基數', 'Residues per turn'), fx(rpt, 3), ''],
    [Lx('螺距角 α', 'Pitch angle α'), `${fx(p.alpha, 1)}°`, p.hand === 'right' ? Lx('右旋', 'right-handed') : Lx('左旋', 'left-handed')],
    [Lx('超螺旋螺距 P', 'Supercoil pitch P'), Number.isFinite(p.pitch) ? `${fx(p.pitch, 0)} Å` : '∞', ''],
    [Lx('軸心孔洞半徑', 'Axial lumen radius'), `${fx(b.lumen)} Å`, ''],
    [Lx('鏈間主鏈最近距離', 'Closest backbone approach'), `${fx(b.bbmin)} Å`, Lx(`實測下限 ${fx(D.cal.BBF, 1)}`, `measured floor ${fx(D.cal.BBF, 1)}`)],
    [Lx('側鏈接近比（重堆疊後）', 'Side-chain ratio (repacked)'), fx(b.ssrat, 3), Lx(`實測 ${fx(D.cal.LSS, 3)}`, `measured ${fx(D.cal.LSS, 3)}`)],
    [Lx('鏈間接觸／殘基', 'Inter-chain contacts / residue'), md ? fx(md.inter_per_res, 2) : '—', ''],
    [Lx('解離溫度 Tm', 'Dissociation temperature Tm'), md && md.Tm ? fx(md.Tm, 3) : '—', Lx('約化單位', 'reduced units')],
  ];
  $('kv').innerHTML = rows.map(([k, v, s]) => `<dt>${esc(k)}</dt><dd><span class="big">${esc(v)}</span>${s ? ` <small style="opacity:.65">${esc(s)}</small>` : ''}</dd>`).join('');

  const strain = p.strain;
  const vok = b.bbmin >= D.cal.BBF && b.ssrat >= 0.70;
  const tweaked = Math.abs(S.dR0) > 0.05 || (S.rpt != null && Math.abs(S.rpt - b.rpt) > 0.002);
  const warn = strain > 0.75
    ? Lx(` 目前滑桿設定下 sin α = ${fx(strain, 2)}，超螺旋纏得比任何真實螺旋束都緊。`,
         ` At the current slider setting sin α = ${fx(strain, 2)}, a supercoil wound tighter than any real bundle.`)
    : (tweaked ? Lx(' 滑桿已離開設計值，上方標示「實測／設計」的數字仍指設計幾何。', ' The sliders have moved off the design; the figures marked measured/design above still refer to the designed geometry.') : '');
  $('verdict').innerHTML = esc(measured
    ? Lx(`這個 N 有真實結構：${obs.map((o) => o.id).join('、')}。模型的幾何是量自這些結構的經驗律，不是擬合出來的。`,
         `Real structures exist at this N: ${obs.map((o) => o.id).join(', ')}. The model geometry comes from an empirical law measured on those structures, not from a fit.`) + warn
    : Lx(`沒有實測結構。幾何用 d_nn(N) = ${fx(D.laws.dinf, 2)} + ${fx(D.laws.dc, 1)}/N² 外推（對 N≥3 的實測殘差 ${fx(D.laws.dnn_rms, 2)} Å）。立體判定：${vok ? '通過' : '不通過'}；主鏈最近 ${fx(b.bbmin)} Å（實測下限 ${fx(D.cal.BBF, 1)} Å）。`,
         `No measured structure. Geometry is extrapolated from d_nn(N) = ${fx(D.laws.dinf, 2)} + ${fx(D.laws.dc, 1)}/N² (residual ${fx(D.laws.dnn_rms, 2)} Å over the measured N≥3). Steric verdict: ${vok ? 'pass' : 'fail'}; closest backbone ${fx(b.bbmin)} Å against a measured floor of ${fx(D.cal.BBF, 1)} Å.`) + warn);

  // register table from the real structure, if there is one
  const rep = obs.find((o) => o.reg && o.reg.length);
  if (rep) {
    const core = rep.reg.slice().sort((a, x) => a.crick - x.crick).slice(0, 2).map((r) => r.pos);
    $('regWrap').innerHTML = `<table class="reg"><caption style="caption-side:top;text-align:left;font-size:11.5px;color:var(--muted);padding:6px 0 2px">${esc(Lx(`${rep.id} 的七肽位置：|Crick 角| 越小＝越朝向軸心`, `Heptad positions in ${rep.id}: smaller |Crick angle| means pointing at the axis`))}</caption>`
      + `<tr><th>${esc(Lx('位置', 'pos'))}</th><th class="num">|Crick|</th><th>${esc(Lx('殘基', 'residues'))}</th></tr>`
      + rep.reg.map((r) => `<tr class="${core.includes(r.pos) ? 'core' : ''}"><td>${r.pos}</td><td class="num">${fx(r.crick, 1)}°</td><td>${esc(r.comp)}</td></tr>`).join('')
      + '</table>';
  } else {
    const b7 = b.seq7.map((x, i) => `${'abcdefg'[i]}=${x[0] + x.slice(1).toLowerCase()}`).join(' · ');
    $('regWrap').innerHTML = `<p class="howto">${esc(Lx(`設計用的七肽模式（沿用 N=8 的 ${b.pat}）：`, `Heptad pattern used for the design (the ${b.pat} pattern, carried over from N = 8): `))}${esc(rz(b7))}</p>`;
  }
  $('srcNote').textContent = Lx(
    `實測幾何量自 ${D.cal.nstruct} 個 PDB 生物組裝體；立體模型的常數（主鏈下限 ${fx(D.cal.BBF, 1)} Å、側鏈接近比 ${fx(D.cal.LSS, 3)}、疏水第一殼 ${fx(D.cal.D0, 1)} ± ${fx(D.cal.SIG, 1)} Å）全部量自同一批結構。分子動力學為多鏈 Cα Gō 模型＋Langevin，有效濃度 10 mM，共 112 次模擬。`,
    `Geometry is measured on ${D.cal.nstruct} PDB biological assemblies; every constant in the steric model (backbone floor ${fx(D.cal.BBF, 1)} Å, side-chain approach ratio ${fx(D.cal.LSS, 3)}, apolar first shell ${fx(D.cal.D0, 1)} ± ${fx(D.cal.SIG, 1)} Å) is measured on the same set. The dynamics are a multi-chain Cα Gō model with Langevin thermostat at an effective concentration of 10 mM, 112 runs in all.`);
  $('subTitle').textContent = Lx(
    `15 個真實螺旋束（N = 2–8）量出幾何律，外推到 N = 14，再用分子動力學測試它們站不站得住`,
    `Geometric laws measured on 15 real bundles (N = 2–8), extrapolated to N = 14, then tested by molecular dynamics`);
  $('finding').textContent = Lx(
    `相鄰螺旋的軸距不是定值：從 N=3 的 10.9 Å 一路縮到 N=8 的 8.1 Å，同時軸心孔洞從 0.5 Å 張開到 5.0 Å——這就是從「knobs-into-holes 核心」轉成「α 螺旋桶」的分水嶺，而序列也跟著改：e、g 兩個側翼位置由帶電（N≤4）變成丙胺酸（N≥6）。模擬裡 N 一路到 14 都是穩定的協同組裝，但解離溫度在 N≈7 之後就不再上升。`,
    `Neighbouring helices do not keep a fixed spacing: it shrinks from 10.9 Å at N = 3 to 8.1 Å at N = 8 while the axial lumen opens from 0.5 Å to 5.0 Å — the crossover from a knobs-into-holes core to an α-helical barrel. The sequence follows: the flanking e and g positions go from charged (N ≤ 4) to alanine (N ≥ 6). In the simulations every N up to 14 forms a stable, cooperative assembly, but the dissociation temperature stops rising beyond N ≈ 7.`);
}

/* ------------------------------------------------------------------ charts */
const cssv = (k, f) => (getComputedStyle(document.body).getPropertyValue(k).trim() || f);
function axes(g, W, H, xa, xb, ya, yb, xlab, ylab, xt, yt) {
  const mut = cssv('--muted', '#888');
  const x0 = 40, x1 = W - 12, y0 = H - 26, y1 = 12;
  const X = (x) => x0 + ((x - xa) / (xb - xa)) * (x1 - x0);
  const Y = (y) => y0 - ((y - ya) / (yb - ya)) * (y0 - y1);
  g.strokeStyle = mut; g.globalAlpha = 0.5; g.lineWidth = 1;
  g.beginPath(); g.moveTo(x0, y1); g.lineTo(x0, y0); g.lineTo(x1, y0); g.stroke(); g.globalAlpha = 1;
  g.fillStyle = mut; g.font = '10px sans-serif'; g.textAlign = 'center';
  for (const v of xt) g.fillText(String(v), X(v), H - 11);
  g.textAlign = 'right';
  for (const v of yt) g.fillText(String(v), x0 - 4, Y(v) + 3);
  g.textAlign = 'left'; g.fillText(xlab, x0 + 4, y1 + 2);
  if (ylab) { g.save(); g.translate(11, (y0 + y1) / 2); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.fillText(ylab, 0, 0); g.restore(); }
  return { X, Y, x0, x1, y0, y1 };
}
function line(g, A, pts, col, w = 1.8, dash = null) {
  if (!pts.length) return;
  g.strokeStyle = col; g.lineWidth = w; if (dash) g.setLineDash(dash);
  g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(A.X(p[0]), A.Y(p[1])) : g.moveTo(A.X(p[0]), A.Y(p[1]))));
  g.stroke(); g.setLineDash([]);
}
function dots(g, A, pts, col, r = 3.1, ring = false) {
  pts.forEach((p) => {
    g.beginPath(); g.arc(A.X(p[0]), A.Y(p[1]), r, 0, 7);
    if (ring) { g.strokeStyle = col; g.lineWidth = 1.6; g.stroke(); } else { g.fillStyle = col; g.fill(); }
  });
}
function drawGeom() {
  const cv = $('cGeom'), g = cv.getContext('2d'), W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H);
  const A = axes(g, W, H, 1.4, 14.6, 0, 19, 'N', 'Å', [2, 4, 6, 8, 10, 12, 14], [0, 5, 10, 15]);
  const mline = (key, col, dash) => {
    line(g, A, NLIST.filter((n) => BUILD[n].source === 'measured').map((n) => [n, BUILD[n][key]]), col, 1.9);
    line(g, A, NLIST.filter((n) => n >= 8).map((n) => [n, BUILD[n][key]]), col, 1.6, dash || [4, 3]);
  };
  mline('R0', '#e7849f'); mline('lumen', '#3fc1c9'); mline('dnn', '#e0a45a');
  dots(g, A, D.obs.map((o) => [o.N, o.R0]), '#e7849f', 3, true);
  dots(g, A, D.obs.map((o) => [o.N, o.lumen]), '#3fc1c9', 3, true);
  dots(g, A, D.obs.map((o) => [o.N, o.dnn]), '#e0a45a', 3, true);
  const n = cur.n;
  g.strokeStyle = cssv('--ink', '#333'); g.globalAlpha = 0.28; g.lineWidth = 1;
  g.beginPath(); g.moveTo(A.X(n), A.y1); g.lineTo(A.X(n), A.y0); g.stroke(); g.globalAlpha = 1;
  g.font = '10px sans-serif'; g.textAlign = 'right';
  [['R₀', '#e7849f'], [Lx('軸距', 'spacing'), '#e0a45a'], [Lx('孔洞', 'lumen'), '#3fc1c9']].forEach(([s, c], i) => {
    g.fillStyle = c; g.fillText(s, A.x1 - 2, A.y1 + 12 + i * 13);
  });
  $('pGeom').textContent = Lx(
    `圈＝${D.cal.nstruct} 個真實結構，線＝模型（虛線為 N>8 的外推）。軸距隨 N 下降、孔洞線性張開，每多一股約 +1.2 Å。`,
    `Circles: the ${D.cal.nstruct} real structures. Lines: the model (dashed beyond N = 8 is extrapolation). Spacing falls with N while the lumen opens linearly, about +1.2 Å per added helix.`);
}
function drawMelt() {
  const cv = $('cMelt'), g = cv.getContext('2d'), W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H);
  const A = axes(g, W, H, 0.75, 2.65, -0.04, 1.08, 'T', Lx('結合比例', 'bound'), [0.8, 1.2, 1.6, 2.0, 2.4], [0, 0.5, 1]);
  const ks = Object.keys(D.md).map(Number).sort((a, b) => a - b);
  for (const k of ks) {
    const m = D.md[String(k)];
    const pts = m.T.map((t, i) => [t, m.nbound[i]]);
    const sel = k === cur.n;
    g.globalAlpha = sel ? 1 : 0.22;
    line(g, A, pts, sel ? '#e7849f' : cssv('--muted', '#888'), sel ? 2.4 : 1.1);
    g.globalAlpha = 1;
    if (sel) dots(g, A, pts, '#e7849f', 2.6);
  }
  const m = D.md[String(cur.n)];
  if (m && m.Tm) {
    g.strokeStyle = '#3fc1c9'; g.setLineDash([3, 3]); g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(A.X(m.Tm), A.y0); g.lineTo(A.X(m.Tm), A.Y(0.5)); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#3fc1c9'; g.font = '10px sans-serif'; g.textAlign = 'center';
    g.fillText(`Tm ${fx(m.Tm, 2)}`, A.X(m.Tm), A.Y(0.5) - 5);
  }
  $('pMelt').textContent = m
    ? Lx(`N = ${cur.n}：仍與束結合的鏈數比例對溫度。從全部結合到幾乎全部游離只需 ΔT ≈ 0.15，是很陡的協同轉變。`,
         `N = ${cur.n}: fraction of chains still bound, against temperature. All-bound to nearly all-free within ΔT ≈ 0.15 — a sharp cooperative transition.`)
    : Lx('這個 N 沒有跑模擬。', 'No simulation for this N.');
}
function drawTm() {
  const cv = $('cTm'), g = cv.getContext('2d'), W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H);
  const ks = Object.keys(D.md).map(Number).filter((k) => D.md[String(k)].Tm).sort((a, b) => a - b);
  const A = axes(g, W, H, 1.4, 14.6, 1.0, 1.72, 'N', 'Tm', [2, 4, 6, 8, 10, 12, 14], [1.0, 1.2, 1.4, 1.6]);
  line(g, A, ks.map((k) => [k, D.md[String(k)].Tm]), '#e7849f', 2);
  dots(g, A, ks.map((k) => [k, D.md[String(k)].Tm]), '#e7849f', 3.2);
  const sel = D.md[String(cur.n)];
  if (sel && sel.Tm) { dots(g, A, [[cur.n, sel.Tm]], '#3fc1c9', 5, true); }
  // saturation guide
  const plateau = ks.filter((k) => k >= 7);
  if (plateau.length) {
    const mv = plateau.reduce((a, k) => a + D.md[String(k)].Tm, 0) / plateau.length;
    g.strokeStyle = '#3fc1c9'; g.globalAlpha = 0.55; g.setLineDash([5, 4]); g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(A.X(6.6), A.Y(mv)); g.lineTo(A.X(14.4), A.Y(mv)); g.stroke();
    g.setLineDash([]); g.globalAlpha = 1;
    g.fillStyle = '#3fc1c9'; g.font = '10px sans-serif'; g.textAlign = 'right';
    g.fillText(`${fx(mv, 2)}`, A.X(14.4), A.Y(mv) - 5);
  }
  // Tm is set by the contact density, not by N: quantify it rather than assert it
  const xs = ks.map((k) => D.md[String(k)].inter_per_res), ys = ks.map((k) => D.md[String(k)].Tm);
  const corr = (a, bb) => {
    const ma = a.reduce((s, v) => s + v, 0) / a.length, mb = bb.reduce((s, v) => s + v, 0) / bb.length;
    let n = 0, da = 0, db = 0;
    for (let i = 0; i < a.length; i++) { n += (a[i] - ma) * (bb[i] - mb); da += (a[i] - ma) ** 2; db += (bb[i] - mb) ** 2; }
    return n / Math.sqrt(da * db);
  };
  const rC = corr(xs, ys);
  const hi = ks.filter((k) => k >= 7), hy = hi.map((k) => D.md[String(k)].Tm);
  const spread = Math.max(...hy) - Math.min(...hy);
  $('pTm').textContent = Lx(
    `Tm 從 N=2 的 1.10 升到 N=6 的 1.60，之後 N=7–14 全部落在 ${fx(Math.min(...hy), 2)}–${fx(Math.max(...hy), 2)}（全距 ${fx(spread, 3)}）。真正決定 Tm 的是每個殘基的鏈間接觸數，不是 N：兩者相關係數 r = ${fx(rC, 3)}。桶裡每條鏈始終只有兩個鄰居，接觸密度飽和，Tm 就跟著飽和。`,
    `Tm rises from 1.10 at N = 2 to 1.60 at N = 6, then every N from 7 to 14 lands between ${fx(Math.min(...hy), 2)} and ${fx(Math.max(...hy), 2)} (spread ${fx(spread, 3)}). What sets Tm is the number of inter-chain contacts per residue, not N: the two correlate at r = ${fx(rC, 3)}. Inside a barrel each chain still has only two neighbours, so the contact density saturates and Tm saturates with it.`);
}
function drawAll() { try { drawGeom(); drawMelt(); drawTm(); } catch (e) { /* canvas may be hidden */ } }

/* ------------------------------------------------------------------ loop */
let needsRender = true, composer = null;
function setupComposer() {
  const q = QUAL[S.quality], pr = Math.min(devicePixelRatio || 1, q.pr);
  renderer.setPixelRatio(pr);
  if (composer) { composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); composer = null; }
  if (q.ao) {
    const w = stage.clientWidth || 800, h = stage.clientHeight || 600;
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: q.msaa }));
    composer.setPixelRatio(pr);
    composer.addPass(new RenderPass(scene, camera));
    const gt = new GTAOPass(scene, camera, w, h);
    gt.updateGtaoMaterial({ radius: 3.5, distanceExponent: 1.6, thickness: 2.4, scale: 1.2, samples: S.quality === 'ultra' ? 20 : 12 });
    gt.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    composer.addPass(gt); composer.addPass(new OutputPass());
  }
  resize();
}
const probe = document.createElement('i');
probe.style.cssText = 'position:absolute;width:0;height:0;color:var(--scene);visibility:hidden';
document.body.appendChild(probe);
function applyTheme() {
  const c = new THREE.Color(getComputedStyle(probe).color);
  scene.background = c; scene.fog.color.copy(c);
  needsRender = true; drawAll();
}
new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
function resize() {
  const w = stage.clientWidth || 800, h = stage.clientHeight || 600;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  if (composer) composer.setSize(w, h);
  needsRender = true;
}
new ResizeObserver(resize).observe(stage);
controls.addEventListener('change', () => { needsRender = true; });
function tick() {
  requestAnimationFrame(tick);
  controls.autoRotate = S.autoRotate;
  if (controls.update() || needsRender) {
    needsRender = false;
    if (composer) composer.render(); else renderer.render(scene, camera);
  }
}

/* ------------------------------------------------------------------ UI */
$('pR0').oninput = (e) => { S.dR0 = +e.target.value / 100; build(); };
$('pRpt').oninput = (e) => { S.rpt = +e.target.value / 1000; build(); };
const tog = (id, k) => { $(id).onclick = () => { S[k] = !S[k]; $(id).setAttribute('aria-pressed', String(S[k])); applyVis(); }; };
tog('tRib', 'rib'); tog('tCore', 'core'); tog('tLum', 'lum'); tog('tReal', 'real');
$('rst').onclick = () => frameCam();
addEventListener('keydown', (e) => {
  if (e.target !== canvas && e.target !== document.body) return;
  if (e.key === 'ArrowRight') { const i = NLIST.indexOf(S.n); if (i < NLIST.length - 1) { S.n = NLIST[i + 1]; S.dR0 = 0; S.rpt = null; $('pR0').value = '0'; build(); } }
  if (e.key === 'ArrowLeft') { const i = NLIST.indexOf(S.n); if (i > 0) { S.n = NLIST[i - 1]; S.dR0 = 0; S.rpt = null; $('pR0').value = '0'; build(); } }
  if (e.key === 'r' || e.key === 'R') { S.autoRotate = !S.autoRotate; }
});
function placeDock() {
  const d = $('dock2'); if (!d) return;
  const want = innerWidth <= 760 ? $('hud') : stage;
  if (d.parentElement !== want) want.appendChild(d);
}
addEventListener('resize', () => { placeDock(); drawAll(); });
placeDock();

window.__nhelix = { S, scene, camera, renderer, controls, get cur() { return cur; }, get ribG() { return ribG; }, build };
setupComposer();
applyTheme();
build();
$('loading').hidden = true;
tick();
