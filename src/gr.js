import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ribbonGeometry, mergeGeos } from './ribbon.js';
import { initI18n, t as tx, L as Lx, rz } from './i18n.js';
import DICT from './dict/gr.js';
initI18n(DICT);
import { initFormulas } from './formulas.js'; initFormulas('gr');

const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ease = (u) => u * u * (3 - 2 * u);
const easeOut = (u) => 1 - (1 - u) ** 3;
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const C = (h) => new THREE.Color(h);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ------------------------------------------------------------------ state & renderer */
const mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const S = { k: 'gr', surf: 'off', rib: true, pocket: true, inter: true, cut: 0, t: 0, lift: 0, playing: false, quality: mobile ? 'fast' : 'high', manualQ: false, autoRotate: false, hover: -1 };
const stage = $('stage'), canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NeutralToneMapping; renderer.localClippingEnabled = true;
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0, 50, 400);
const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 3000);
const controls = new OrbitControls(camera, canvas); controls.enableDamping = true; controls.dampingFactor = 0.08; controls.autoRotateSpeed = 0.6;
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.6;
const hemi = new THREE.HemisphereLight(0xdfeaf5, 0x3a2f2a, 0.6); scene.add(hemi);
const key = new THREE.DirectionalLight(0xfff4e6, 2.2); const keyT = new THREE.Object3D(); scene.add(keyT, key); key.target = keyT;
const rim = new THREE.DirectionalLight(0x9cc9ff, 0.9); scene.add(rim);
const clip = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e5);
const QUAL = { fast: { pr: 1, ao: false, sps: 5, prof: 8, seg: 12, msaa: 0 }, high: { pr: 1.5, ao: true, sps: 7, prof: 12, seg: 20, msaa: 4 }, ultra: { pr: 2, ao: true, sps: 10, prof: 16, seg: 32, msaa: 4 } };
const phys = (o = {}) => new THREE.MeshPhysicalMaterial({ roughness: 0.34, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.25, ...o });
const ribMat = phys({ vertexColors: true, clippingPlanes: [clip] });
const surfMat = phys({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.38, depthWrite: false, clippingPlanes: [clip], roughness: 0.25, clearcoat: 0.9 });
const ligMat = phys({ clearcoat: 0.9, clearcoatRoughness: 0.12, roughness: 0.22, emissive: 0x2a1a00, emissiveIntensity: 0.25 });
const stickMat = phys({ clearcoat: 0.7 });
const beadMat = new THREE.MeshStandardMaterial({ roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 0.0 });
const covMat = new THREE.MeshStandardMaterial({ color: 0xff4fd8, emissive: 0xff4fd8, emissiveIntensity: 0.8, roughness: 0.3 });
const discMat = new THREE.MeshStandardMaterial({ color: 0xffb347, emissive: 0xffb347, emissiveIntensity: 0.5, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
const waterMat = phys({ color: 0xe8f4ff, transmission: 0.6, thickness: 1, roughness: 0.1, transparent: true, opacity: 0.85 });
const LIGC = C('#f5b83d');
const SSC = { H: C('#e7849f'), G: C('#c79ae0'), E: C('#f0c36a'), C: C('#9fb1bc') };
const HYD = ['#1c8aa6', '#7fc7cf', '#e8e4dc', '#f0b072', '#d9662a'].map(C);
const ramp = (P, t, out) => { t = clamp(t, 0, 1) * (P.length - 1); const i = Math.min(P.length - 2, Math.floor(t)); return out.copy(P[i]).lerp(P[i + 1], t - i); };

const D = await (await fetch('gr_data.json')).json();
const CIS = 'ABCDEFG'.split(''), TRN = 'HIJKLMN'.split('');
const DOMC = [C('#4f8fd6'), C('#b8b3c9'), C('#f2a24e'), C('#52d6a2')];
const ELC = { C: C('#c3cbd0'), N: C('#3d6be3'), O: C('#e3402e'), S: C('#f3c53a'), P: C('#f29a38'), MG: C('#4fe0c0') };
const AX = new THREE.Vector3(...D.geom.axis).normalize(), CC = new THREE.Vector3(...D.geom.cisC);
const CEN = CC.clone().addScaledVector(AX, 11.8);
const root = new THREE.Group(); scene.add(root);
root.quaternion.setFromUnitVectors(AX.clone().negate(), new THREE.Vector3(0, 1, 0));   // GroES on top
root.position.copy(CEN).applyQuaternion(root.quaternion).negate();
const esG = new THREE.Group(); root.add(esG);   // the GroES lid travels along the axis
const UP = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Sv = new THREE.Vector3();
let ribCis = null, ribTrn = null, ribEs = null, sideC = null, sideT = null, adpG = null, labels = [];
const midP = new THREE.Vector3(0, 0, 0);
function disposeObj(o) { o.traverse((x) => { if (x.geometry) x.geometry.dispose(); }); o.removeFromParent(); }
function sphereInst(mat, n) { const m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, QUAL[S.quality].seg, Math.round(QUAL[S.quality].seg * 0.7)), mat, n); m.frustumCulled = false; return m; }
function cylInst(mat, n) { const g = new THREE.CylinderGeometry(1, 1, 1, Math.max(10, QUAL[S.quality].seg >> 1), 1, true); g.translate(0, 0.5, 0); const m = new THREE.InstancedMesh(g, mat, n); m.frustumCulled = false; return m; }
function cylM(a, b, r) { const d = b.clone().sub(a); const l = d.length() || 1e-6; Q.setFromUnitVectors(UP, d.multiplyScalar(1 / l)); Sv.set(r, l, r); return M.compose(a, Q, Sv); }
const P3 = (x, i) => new THREE.Vector3(x[3 * i], x[3 * i + 1], x[3 * i + 2]);
function sticks(P, carbon, rs = 0.2) {
  const g = new THREE.Group(), na = P.el.length, pb = P.bonds;
  const ps = sphereInst(stickMat, na), pc = cylInst(stickMat, pb.length);
  const cc = (el) => (el === 'C' ? carbon : ELC[el] || ELC.C);
  for (let i = 0; i < na; i++) { M.makeScale(rs, rs, rs).setPosition(P.x[3 * i], P.x[3 * i + 1], P.x[3 * i + 2]); ps.setMatrixAt(i, M); ps.setColorAt(i, cc(P.el[i])); }
  for (let b = 0; b < pb.length; b += 2) {
    const a1 = pb[b], a2 = pb[b + 1], pa = P3(P.x, a1), pq = P3(P.x, a2), mid = pa.clone().add(pq).multiplyScalar(0.5);
    pc.setMatrixAt(b, cylM(pa, mid, rs)); pc.setColorAt(b, cc(P.el[a1]));
    pc.setMatrixAt(b + 1, cylM(pq, mid, rs)); pc.setColorAt(b + 1, cc(P.el[a2]));
  }
  pc.count = pb.length; g.add(ps, pc); return g;
}
function ribGroup(rings) {
  const q = QUAL[S.quality], geos = [];
  for (const r of D.rib) {
    if (!rings.includes(r.ring)) continue;
    const n = r.ri.length, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const c = DOMC[r.dom[i]]; col[3 * i] = c.r; col[3 * i + 1] = c.g; col[3 * i + 2] = c.b; }
    geos.push(ribbonGeometry({ ca: r.ca, c: r.c, o: r.o, ss: r.ss, colors: col, sps: q.sps, M: q.prof }));
  }
  return new THREE.Mesh(mergeGeos(geos), ribMat);
}
function load() {
  for (const o of [ribCis, ribTrn, ribEs, sideC, sideT, adpG]) if (o) disposeObj(o);
  ribCis = ribGroup([0]); root.add(ribCis); ribTrn = ribGroup([1]); root.add(ribTrn); ribEs = ribGroup([2]); esG.add(ribEs);
  sideC = sticks(D.sideCis, C('#ff5fd0')); root.add(sideC); sideT = sticks(D.sideTrans, C('#ff5fd0')); root.add(sideT);
  const A = { el: [], x: [], bonds: [] };
  for (const a of D.adp) { const o = A.el.length; A.el.push(...a.el); A.x.push(...a.x); for (const b of a.bonds) A.bonds.push(b + o); }
  adpG = sticks(A, C('#ffd24a'), 0.28);
  const mg = sphereInst(stickMat, D.mg.length); D.mg.forEach((p, i) => { M.makeScale(0.9, 0.9, 0.9).setPosition(...p); mg.setMatrixAt(i, M); mg.setColorAt(i, ELC.MG); }); adpG.add(mg); root.add(adpG);
  labels = [
    { t: Lx('GroES 蓋子（7 條鏈）', 'GroES lid (7 chains)'), p: new THREE.Vector3(...D.geom.esC), es: true },
    { t: Lx('上環 · 有蓋 · 帶 7 個 ADP', 'cis ring · capped · 7 ADP'), p: new THREE.Vector3(...D.geom.cisC).addScaledVector(AX, -42) },
    { t: Lx('下環 · 開口 · 無蓋', 'trans ring · open · no lid'), p: new THREE.Vector3(...D.geom.transC).addScaledVector(AX, 46) },
  ];
  renderPanel(); applyVis(); frameCam(true, true);
}
function pose() {
  const lift = S.playing ? Math.sin(Math.PI * S.t) : S.lift;
  if (S.playing) S.lift = lift;
  esG.position.copy(AX).multiplyScalar(-lift * 60);
  $('dock').value = String(Math.round(lift * 1000));
  $('dockLbl').textContent = lift < 0.01 ? Lx('蓋上', 'Capped') : Lx(`蓋子抬起 ${(lift * 60).toFixed(0)} Å`, `Lid raised ${(lift * 60).toFixed(0)} Å`);
  needsRender = true;
}
function applyVis() {
  ribCis.visible = ribTrn.visible = ribEs.visible = S.rib; sideC.visible = sideT.visible = S.pocket; adpG.visible = S.inter;
}
function renderPanel() {
  const st = D.stats, g = D.geom;
  $('dChips').innerHTML = `<button type="button" aria-pressed="true"><span>${esc(tx('GroEL–GroES 複合體'))}</span><small>1AON · 3.00 Å</small></button>`;
  $('dName').textContent = Lx('大腸桿菌 GroEL–GroES–(ADP)₇ 不對稱複合體', 'E. coli GroEL–GroES–(ADP)₇ asymmetric complex');
  $('dTarget').textContent = Lx(`GroEL 14 條鏈 × 524 殘基、GroES 7 條鏈 × 97 殘基 · PDB 1AON`, `GroEL 14 chains × 524 residues, GroES 7 chains × 97 residues · PDB 1AON`);
  const topEL = D.contactEL.slice(0, 4).map((r) => r.r).join(Lx('、', ', '));
  $('finding').textContent = rz(Lx(
    `GroEL 是兩個七聚體環疊成的桶，外徑約 ${g.outerD} Å，兩環中心相距 ${g.ringSep} Å。這個結構是「不對稱」的：只有上環戴著 GroES 蓋子、帶 ${st.nAdp} 個 ADP，下環是開口的。蓋子用它的動盪環（第 22–31 殘基）貼住 GroEL 頂端域，兩側各被埋掉約 ${st.bsaEs}、${st.bsaCis} Å²；被貼住的 GroEL 殘基以 ${topEL} 最多。下環朝腔內暴露的疏水殘基（Leu234、Val264、Met267 …）就是文獻裡抓住未摺好蛋白質的那一塊；上環同一區被蓋子佔住，受質被關進一間封閉的房間裡自己摺疊。`,
    `GroEL is a barrel of two stacked heptameric rings, about ${g.outerD} Å across, with ring centres ${g.ringSep} Å apart. This structure is asymmetric: only the upper ring wears the GroES lid and carries ${st.nAdp} ADP; the lower ring is open. The lid presses its mobile loop (residues 22–31) onto the GroEL apical domains, burying about ${st.bsaEs} and ${st.bsaCis} Å² on the two sides; the GroEL residues touched most are ${topEL}. The lower ring exposes hydrophobic residues facing the cavity (Leu234, Val264, Met267 …) — the patch that, in the literature, grabs unfolded protein; in the upper ring the same region is taken up by the lid, shutting the substrate in a closed chamber to fold on its own.`));
  $('sCh').textContent = '14 / 7'; $('sAt').textContent = st.natoms.toLocaleString('en-US'); $('sDim').textContent = `${g.outerD} / ${g.ringSep} Å`;
  $('sOff').textContent = `${Math.abs(g.esOff)} Å`; $('sRes').textContent = Lx(`${st.nEsRes} 個（蓋子）／${st.nGlRes} 個（GroEL）`, `${st.nEsRes} (lid) / ${st.nGlRes} (GroEL)`);
  $('sBE').textContent = `${st.bsaEs} Å²`; $('sBC').textContent = `${st.bsaCis} Å²`;
  $('iTable').innerHTML = `<thead><tr><th>GroES 殘基</th><th>接觸數</th><th>GroEL 頂端域</th></tr></thead><tbody>${D.esTop.map((r) => `<tr><td>${esc(rz(r.es))}</td><td class="num">${r.n}</td><td>${esc(rz(r.partners.join(Lx('、', ', '))))}</td></tr>`).join('')}</tbody>`;
  const m = new Map(); for (const r of D.linTrans) m.set(r.r, { r: r.r, t: r }); for (const r of D.linCis) { const e = m.get(r.r) || { r: r.r }; e.c = r; m.set(r.r, e); }
  const num = (s) => +s.replace(/\D/g, '');
  $('lnTable').innerHTML = `<thead><tr><th>殘基</th><th>下環（開口）</th><th>上環（有蓋）</th></tr></thead><tbody>${[...m.values()].sort((a, b) => num(a.r) - num(b.r)).map((e) => `<tr><td>${esc(rz(e.r))}</td><td class="num">${e.t ? `${e.t.n}×${e.t.sasa} Å²` : '—'}</td><td class="num">${e.c ? `${e.c.n}×${e.c.sasa} Å²` : '—'}</td></tr>`).join('')}</tbody>`;
  $('cpNote').textContent = Lx('格子＝「幾條鏈符合條件 × 平均暴露面積」；— 表示不符合判定條件（朝腔內、暴露 ≥ 15 Å²、至少 5 條鏈），不代表一定被蓋子占住。', 'Cell = "chains meeting the criteria × mean exposed area"; — means the criteria are not met (facing the cavity, ≥ 15 Å² exposed, in ≥ 5 chains), not necessarily that the lid occupies it.');
}
function syncUI() {
  const set = (id, val) => document.querySelectorAll(`#${id} button`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === val)));
  set('qChips', S.quality);
  $('ribBtn').setAttribute('aria-pressed', String(S.rib)); $('pkBtn').setAttribute('aria-pressed', String(S.pocket)); $('intBtn').setAttribute('aria-pressed', String(S.inter)); $('rot').setAttribute('aria-pressed', String(S.autoRotate));
  $('play').dataset.state = S.playing ? 'pause' : 'play';
}
$('surfChips').closest('div').hidden = true;
$('ribBtn').addEventListener('click', () => { S.rib = !S.rib; applyVis(); syncUI(); needsRender = true; });
$('pkBtn').addEventListener('click', () => { S.pocket = !S.pocket; applyVis(); syncUI(); needsRender = true; });
$('intBtn').addEventListener('click', () => { S.inter = !S.inter; applyVis(); syncUI(); needsRender = true; });
$('rot').addEventListener('click', () => { S.autoRotate = !S.autoRotate; syncUI(); });
$('cut').addEventListener('input', (e) => { S.cut = +e.target.value; needsRender = true; });
$('qChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.quality = b.dataset.v; S.manualQ = true; setupPost(); load(); pose(); syncUI(); });
$('play').addEventListener('click', () => { if (!S.playing) { S.t = 0; } S.playing = !S.playing; syncUI(); });
$('redock').addEventListener('click', () => { S.t = 0; S.playing = true; S.autoRotate = false; syncUI(); });
$('dock').addEventListener('input', (e) => { S.lift = +e.target.value / 1000; S.playing = false; pose(); syncUI(); });
$('wholeBtn').addEventListener('click', () => frameCam(false, true));
$('pocketBtn').addEventListener('click', () => frameCam(false, false));
controls.addEventListener('start', () => { if (S.autoRotate) { S.autoRotate = false; syncUI(); } });
let camAnim = null;
function frameCam(instant, whole) {
  const tgt = whole ? new THREE.Vector3() : root.localToWorld(CC.clone().addScaledVector(AX, 5));
  const dist = whole ? 400 : 190;
  const to = tgt.clone().add(new THREE.Vector3(dist, dist * 0.12, dist * 0.18));
  if (instant) { camera.position.copy(to); controls.target.copy(tgt); }
  else camAnim = { t0: performance.now(), from: camera.position.clone(), to, tf: controls.target.clone(), tt: tgt };
  needsRender = true;
}
const sepD = 0;
/* ------------------------------------------------------------------ labels */
const labelsEl = $('labels');
function placeLabels() {
  labelsEl.innerHTML = labels.map((l) => {
    tmpV3.copy(l.p); if (l.es) tmpV3.add(esG.position); root.localToWorld(tmpV3); tmpV3.project(camera); if (tmpV3.z > 1) return '';
    const x = (tmpV3.x * 0.5 + 0.5) * stage.clientWidth, y = (-tmpV3.y * 0.5 + 0.5) * stage.clientHeight;
    return `<span class="lbl tag" style="transform:translate(${x.toFixed(0)}px,${y.toFixed(0)}px) translate(8px,-50%)">${esc(l.t)}</span>`;
  }).join('');
}
const tmpV3 = new THREE.Vector3();
const stickMatDummy = 0;
/* ------------------------------------------------------------------ post & theme */
let composer = null;
function setupPost() {
  const q = QUAL[S.quality], pr = Math.min(devicePixelRatio || 1, q.pr);
  renderer.setPixelRatio(pr);
  if (composer) { composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); composer = null; }
  if (q.ao) {
    const w = stage.clientWidth, h = stage.clientHeight;
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: q.msaa }));
    composer.setPixelRatio(pr); composer.addPass(new RenderPass(scene, camera));
    const gt = new GTAOPass(scene, camera, w, h); gt.normalMaterial.clippingPlanes = [clip];
    gt.updateGtaoMaterial({ radius: 3.5, distanceExponent: 1.6, thickness: 2.4, scale: 1.2, samples: S.quality === 'ultra' ? 20 : 12 });
    gt.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    composer.addPass(gt); composer.addPass(new OutputPass());
  }
  resize();
}
const probe = document.createElement('i'); probe.style.cssText = 'position:absolute;width:0;height:0;color:var(--scene);visibility:hidden'; document.body.appendChild(probe);
function applyTheme() { const c = new THREE.Color(getComputedStyle(probe).color); scene.background = c; scene.fog.color.copy(c); hemi.intensity = c.getHSL({}).l < 0.4 ? 0.6 : 0.85; needsRender = true; }
new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

/* ------------------------------------------------------------------ loop */
let needsRender = true, last = performance.now();
function resize() { const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); if (composer) composer.setSize(w, h); needsRender = true; }
new ResizeObserver(resize).observe(stage);
const dirCam = new THREE.Vector3(), v3 = new THREE.Vector3();
const ft = []; let gov = 0;
function tick(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (camAnim) { const u = ease(clamp((now - camAnim.t0) / 900, 0, 1)); camera.position.lerpVectors(camAnim.from, camAnim.to, u); controls.target.lerpVectors(camAnim.tf, camAnim.tt, u); if (u >= 1) camAnim = null; needsRender = true; }
  if (S.playing && D) { S.t = Math.min(1, S.t + dt / 6); pose(); needsRender = true; if (S.t >= 1) { S.playing = false; syncUI(); } }
  controls.autoRotate = S.autoRotate;
  if (controls.update()) needsRender = true;
  if (needsRender) {
    dirCam.copy(camera.position).sub(controls.target).normalize();
    clip.normal.copy(dirCam).negate(); clip.constant = S.cut * 30;
    const d = camera.position.distanceTo(controls.target);
    v3.set(-0.55, 0.75, 0.45).normalize().applyQuaternion(camera.quaternion).multiplyScalar(d * 1.3).add(controls.target); key.position.copy(v3); keyT.position.copy(controls.target);
    v3.set(0.6, -0.2, -1).normalize().applyQuaternion(camera.quaternion).multiplyScalar(d).add(controls.target); rim.position.copy(v3);
    scene.fog.near = d - 10; scene.fog.far = d + 120;
    if (composer) composer.render(); else renderer.render(scene, camera);
    placeLabels(); needsRender = false;
  }
  if (!S.manualQ) {
    ft.push(dt); if (ft.length > 120) ft.shift(); gov += dt;
    if (gov > 4 && ft.length === 120) { const avg = ft.reduce((a, b) => a + b, 0) / 120; if (avg > 0.028 && S.quality !== 'fast') { S.quality = S.quality === 'ultra' ? 'high' : 'fast'; setupPost(); const t = S.t; load(); S.t = t; pose(); syncUI(); toast('為了維持流暢，畫質自動調降一級——可隨時切回'); ft.length = 0; gov = 0; } }
  }
  requestAnimationFrame(tick);
}
function toast(m) { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => (t.hidden = true), 4200); }

setupPost(); applyTheme();
load(); pose(); syncUI();
$('loading').hidden = true;
requestAnimationFrame(tick);
window.__gr = { S, load, pose, frameCam };
