import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ribbonGeometry, mergeGeos } from './ribbon.js';
import { initI18n, t as tx, L as Lx, rz } from './i18n.js';
import DICT from './dict/topo.js';
initI18n(DICT);
import { initFormulas } from './formulas.js'; initFormulas('topo');

const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ease = (u) => u * u * (3 - 2 * u);
const easeOut = (u) => 1 - (1 - u) ** 3;
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const C = (h) => new THREE.Color(h);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ------------------------------------------------------------------ state & renderer */
const mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const S = { k: 'kcsa', surf: 'glass', rib: true, pocket: true, inter: true, probe: true, cut: 0, t: 0, lift: 0.5, playing: false, quality: mobile ? 'high' : 'ultra', manualQ: false, autoRotate: false, hover: -1 };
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
const QUAL = { fast: { pr: 1, ao: false, sps: 8, prof: 12, seg: 12, msaa: 0 }, high: { pr: 1.5, ao: true, sps: 10, prof: 16, seg: 20, msaa: 4 }, ultra: { pr: 2, ao: true, sps: 14, prof: 22, seg: 32, msaa: 4 } };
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

const D = await (await fetch('topo_data.json')).json();
const PR = D.prot, ST = D.stats;
const root = new THREE.Group(); scene.add(root);
const UP = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Sv = new THREE.Vector3(), tmpV3 = new THREE.Vector3();
const conMat = new THREE.MeshStandardMaterial({ roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 0.15, clippingPlanes: [clip] });
const SEPC = ['#3fc1c9', '#7fb8e8', '#b58cf0', '#e06fc8', '#ff4f8b'].map(C);
const sepCol = (s, out) => ramp(SEPC, Math.min(1, Math.log(Math.max(1, s - 3)) / Math.log(60)), out);
S.k = 0; S.rib = true; S.con = true; S.thr = 0; S.cut = 2.5; S.sx = 'rco';
let ribG = null, conG = null, labels = [], P = PR[0];
function disposeObj(o) { if (!o) return; o.traverse((x) => { if (x.geometry) x.geometry.dispose(); }); o.removeFromParent(); }
function cylM(a, b, r) { const d = b.clone().sub(a); const l = d.length() || 1e-6; Q.setFromUnitVectors(UP, d.multiplyScalar(1 / l)); Sv.set(r, l, r); return M.compose(a, Q, Sv); }
const CAv = (i) => new THREE.Vector3(P.ca[3 * i], P.ca[3 * i + 1], P.ca[3 * i + 2]);
function load() {
  P = PR[S.k]; disposeObj(ribG); disposeObj(conG);
  const q = QUAL[S.quality], L = P.L, col = new Float32Array(L * 3);
  for (let i = 0; i < L; i++) { const c = SSC[P.ss[i]] || SSC.C; col[3 * i] = c.r; col[3 * i + 1] = c.g; col[3 * i + 2] = c.b; }
  ribG = new THREE.Mesh(ribbonGeometry({ ca: P.ca, c: P.c, o: P.o, ss: P.ss, colors: col, sps: q.sps, M: q.prof }), ribMat); root.add(ribG);
  const nc = P.con.length / 2, g = new THREE.CylinderGeometry(1, 1, 1, Math.max(6, q.seg >> 2), 1, true); g.translate(0, 0.5, 0);
  conG = new THREE.InstancedMesh(g, conMat, nc); conG.frustumCulled = false; const tc = new THREE.Color();
  for (let k = 0; k < nc; k++) { const i = P.con[2 * k], j = P.con[2 * k + 1]; conG.setMatrixAt(k, cylM(CAv(i), CAv(j), 0.11)); conG.setColorAt(k, sepCol(j - i, tc)); }
  root.add(conG);
  labels = [{ t: 'N', p: CAv(0) }, { t: 'C', p: CAv(L - 1) }];
  applyThr(); applyVis(); renderPanel(); frameCam(true); needsRender = true;
}
function applyThr() {
  if (!conG) return; const nc = P.con.length / 2; let shown = 0;
  for (let k = 0; k < nc; k++) {
    const i = P.con[2 * k], j = P.con[2 * k + 1], on = j - i >= S.thr;
    if (on) { conG.setMatrixAt(k, cylM(CAv(i), CAv(j), 0.11)); shown++; } else { M.makeScale(0, 0, 0); conG.setMatrixAt(k, M); }
  }
  conG.instanceMatrix.needsUpdate = true;
  const maxSep = Math.max(...P.con.filter((_, i) => i % 2).map((j, k) => j - P.con[2 * k]));
  $('dock').value = String(Math.round((S.thr / maxSep) * 1000));
  $('dockLbl').textContent = Lx(`序列距離 |i−j| ≥ ${S.thr}：${shown} / ${nc} 個接觸（${Math.round((100 * shown) / nc)}%）`, `Sequence separation |i−j| ≥ ${S.thr}: ${shown} / ${nc} contacts (${Math.round((100 * shown) / nc)}%)`);
  drawCM(); needsRender = true;
}
function applyVis() { ribG.visible = S.rib; conG.visible = S.con; }
const fx = (v, d = 1) => (v == null ? '—' : v.toFixed(d));
function renderPanel() {
  $('dChips').innerHTML = PR.map((p, i) => `<button type="button" data-i="${i}" aria-pressed="${i === S.k}"><span>${esc(Lx(p.zh, p.en))}</span><small>${p.id} · RCO ${p.rco}%</small></button>`).join('');
  $('dName').textContent = Lx(p0().zh, p0().en) + ` · PDB ${P.id}`;
  $('dTarget').textContent = Lx(`${P.kind} · ${P.L} 個殘基`, `${P.kindEn} · ${P.L} residues`);
  $('sN').textContent = `${P.L} / ${P.con.length / 2}`; $('sCO').textContent = `${P.rco}%`; $('sTf').textContent = P.tf.toFixed(2);
  $('sTau').textContent = P.tau ? `${Math.round(P.tau).toLocaleString('en-US')} τ（${P.folded}/${P.runs}）` : Lx(`尚無（${P.folded}/${P.runs} 次摺好）`, `n/a (${P.folded}/${P.runs} folded)`);
  $('sExp').textContent = P.lnk == null ? Lx('無單一速率', 'no single rate') : P.lnk.toFixed(1);
  $('srcNote').textContent = Lx(`實驗值來源：${P.src}。`, `Experimental source: ${P.srcEn}.`);
  const natural = PR.filter((p) => p.lnk != null && !p.id.startsWith('2A3D'));
  $('sc2Note').textContent = Lx(`6 個有兩態速率的蛋白：r = ${ST.expR}（只算 5 個天然蛋白：r = ${ST.expRnat}）。Plaxco 1998 的 12 個蛋白：|r| = 0.81。Top7 沒有單一速率，不在圖上。`, `6 proteins with two-state rates: r = ${ST.expR} (the 5 natural proteins only: r = ${ST.expRnat}). Plaxco 1998, 12 proteins: |r| = 0.81. Top7 has no single rate and is not plotted.`);
  $('sc1Note').textContent = ST.simR == null ? Lx('模擬還在累積中。', 'Simulations still accumulating.') : Lx(
    `每個蛋白 ${ST.nRuns} 次摺疊（同一個 Gō 模型、各自在 0.90 Tf），灰線＝中位數的自助法 68% 區間。結果：這個模型裡看不到接觸序的趨勢（r = ${ST.simR}），摺疊時間反而跟鏈長走（r = ${ST.simRL}，越長越慢）。可能原因：純 Cα Gō 模型沒有側鏈與非天然交互作用；0.90 Tf 不等於相同穩定度；每個蛋白只有 ${ST.nRuns} 次。實驗看到的趨勢，在這個簡化模型中沒有重現——這本身就是一個結果。`,
    `${ST.nRuns} folding runs per protein (same Gō model, each at 0.90 Tf); grey bars = bootstrap 68% interval of the median. Result: this model shows no contact-order trend (r = ${ST.simR}); folding time follows chain length instead (r = ${ST.simRL}, longer is slower). Possible reasons: a pure Cα Gō model has no side chains and no non-native interactions; 0.90 Tf is not equal stability; only ${ST.nRuns} runs per protein. The experimental trend is not reproduced by this simplified model — which is itself a result.`);
  document.querySelectorAll('#sc1X button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === S.sx)));
  $('finding').textContent = Lx(P.story, P.storyEn);
  drawSc('sc2', PR.filter((p) => p.lnk != null).map((p) => ({ p, x: p.rco, y: p.lnk })), 'ln k (s⁻¹)');
  drawSc('sc1', PR.filter((p) => p.tau).map((p) => ({ p, x: S.sx === 'L' ? p.L : p.rco, y: Math.log(1 / p.tau), lo: p.tauCI ? Math.log(1 / p.tauCI[1]) : null, hi: p.tauCI ? Math.log(1 / p.tauCI[0]) : null })), 'ln(1/τ)', S.sx === 'L' ? 'L' : 'RCO');
  natural.length;
}
const p0 = () => P;
function drawSc(id, pts, ylab, xk = 'RCO') {
  const cv = $(id), g = cv.getContext('2d'), W = cv.width, H = cv.height, mut = getComputedStyle(document.body).getPropertyValue('--muted').trim() || '#888';
  g.clearRect(0, 0, W, H); if (!pts.length) return;
  const xs = pts.map((q) => q.x), ys = pts.flatMap((q) => [q.y, q.lo ?? q.y, q.hi ?? q.y]);
  const pad = xk === 'L' ? 5 : 1.5, xa = Math.min(...xs) - pad, xb = Math.max(...xs) + pad, ya = Math.min(...ys) - 0.6, yb = Math.max(...ys) + 0.6;
  const x0 = 38, x1 = W - 10, y0 = H - 24, y1 = 8, X = (x) => x0 + ((x - xa) / (xb - xa)) * (x1 - x0), Y = (y) => y0 - ((y - ya) / (yb - ya)) * (y0 - y1);
  g.strokeStyle = mut; g.globalAlpha = 0.5; g.beginPath(); g.moveTo(x0, y1); g.lineTo(x0, y0); g.lineTo(x1, y0); g.stroke(); g.globalAlpha = 1;
  g.fillStyle = mut; g.font = '10.5px sans-serif'; g.textAlign = 'center';
  const stp = xk === 'L' ? 10 : 5; for (let x = Math.ceil(xa / stp) * stp; x <= xb; x += stp) g.fillText(xk === 'L' ? String(x) : `${x}%`, X(x), H - 10);
  g.textAlign = 'left'; g.fillText(xk === 'L' ? Lx('x：鏈長 L', 'x: length L') : 'x: RCO', x0 + 6, y1 + 6);
  g.textAlign = 'right'; for (let y = Math.ceil(ya); y <= yb; y += Math.max(1, Math.round((yb - ya) / 4))) g.fillText(String(y), x0 - 4, Y(y) + 3);
  g.save(); g.translate(10, (y0 + y1) / 2); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.fillText(ylab, 0, 0); g.restore();
  if (pts.length > 2) { // least-squares line
    const n = pts.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = pts.reduce((a, q) => a + q.y, 0) / n;
    const b = pts.reduce((a, q) => a + (q.x - mx) * (q.y - my), 0) / pts.reduce((a, q) => a + (q.x - mx) ** 2, 0);
    g.strokeStyle = mut; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(X(xa), Y(my + b * (xa - mx))); g.lineTo(X(xb), Y(my + b * (xb - mx))); g.stroke(); g.setLineDash([]);
  }
  g.font = '10px sans-serif'; g.textAlign = 'left'; const used = [];
  for (const q of pts) {
    if (q.lo != null) { g.strokeStyle = mut; g.globalAlpha = 0.6; g.beginPath(); g.moveTo(X(q.x), Y(q.lo)); g.lineTo(X(q.x), Y(q.hi)); g.stroke(); g.globalAlpha = 1; }
    const sel = q.p === P, des = q.p.kind.startsWith('設計');
    g.fillStyle = sel ? '#ff4f8b' : des ? '#e0a45a' : '#5aa0d6'; g.beginPath(); g.arc(X(q.x), Y(q.y), sel ? 5.5 : 4, 0, 7); g.fill();
    let ly = Y(q.y) - 5; while (used.some(([ux, uy]) => Math.abs(ux - X(q.x)) < 34 && Math.abs(uy - ly) < 10)) ly += 10; used.push([X(q.x), ly]);
    g.fillStyle = sel ? '#ff4f8b' : mut; g.fillText(q.p.id, X(q.x) + 6, ly);
  }
}
function drawCM() {
  const cv = $('cm'), g = cv.getContext('2d'), W = cv.width, L = P.L, s = W / L, tc = new THREE.Color();
  const mut = getComputedStyle(document.body).getPropertyValue('--muted').trim() || '#888';
  g.clearRect(0, 0, W, W); g.strokeStyle = mut; g.globalAlpha = 0.4; g.strokeRect(0.5, 0.5, W - 1, W - 1); g.beginPath(); g.moveTo(0, 0); g.lineTo(W, W); g.stroke(); g.globalAlpha = 1;
  for (let i = 0; i < L; i++) { const c = SSC[P.ss[i]] || SSC.C; g.fillStyle = c.getStyle(); g.fillRect(i * s, i * s, s, s); }
  for (let k = 0; k < P.con.length / 2; k++) {
    const i = P.con[2 * k], j = P.con[2 * k + 1]; sepCol(j - i, tc); g.globalAlpha = j - i >= S.thr ? 1 : 0.12;
    g.fillStyle = tc.getStyle(); g.fillRect(j * s, i * s, Math.max(1.5, s), Math.max(1.5, s)); g.fillRect(i * s, j * s, Math.max(1.5, s), Math.max(1.5, s));
  }
  g.globalAlpha = 1;
}
function syncUI() {
  document.querySelectorAll('#qChips button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === S.quality)));
  $('ribBtn').setAttribute('aria-pressed', String(S.rib)); $('conBtn').setAttribute('aria-pressed', String(S.con)); $('rot').setAttribute('aria-pressed', String(S.autoRotate));
  $('play').dataset.state = S.playing ? 'pause' : 'play';
}
function pose() {
  if (!S.playing) return;
  const maxSep = Math.max(...P.con.filter((_, i) => i % 2).map((j, k) => j - P.con[2 * k]));
  const thr = Math.round(4 + (maxSep - 4) * ease(S.t)); if (thr !== S.thr) { S.thr = thr; applyThr(); }
}
$('dChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.k = +b.dataset.i; S.thr = 0; S.playing = false; load(); syncUI(); });
$('sc1X').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.sx = b.dataset.v; renderPanel(); });
$('ribBtn').addEventListener('click', () => { S.rib = !S.rib; applyVis(); syncUI(); needsRender = true; });
$('conBtn').addEventListener('click', () => { S.con = !S.con; applyVis(); syncUI(); needsRender = true; });
$('rot').addEventListener('click', () => { S.autoRotate = !S.autoRotate; syncUI(); });
$('wholeBtn').addEventListener('click', () => frameCam(false));
$('qChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.quality = b.dataset.v; S.manualQ = true; setupPost(); load(); syncUI(); });
$('play').addEventListener('click', () => { if (!S.playing) S.t = 0; S.playing = !S.playing; syncUI(); });
$('redock').addEventListener('click', () => { S.playing = false; S.thr = 0; applyThr(); syncUI(); });
$('dock').addEventListener('input', (e) => { S.playing = false; const maxSep = Math.max(...P.con.filter((_, i) => i % 2).map((j, k) => j - P.con[2 * k])); S.thr = Math.round((+e.target.value / 1000) * maxSep); applyThr(); syncUI(); });
controls.addEventListener('start', () => { if (S.autoRotate) { S.autoRotate = false; syncUI(); } });
let camAnim = null;
function frameCam(instant) {
  let r = 0; for (let i = 0; i < P.L; i++) r = Math.max(r, CAv(i).length());
  const dist = r * 4.6 + 34, to = new THREE.Vector3(dist * 0.2, dist * 0.25, dist), tgt = new THREE.Vector3();
  if (instant) { camera.position.copy(to); controls.target.copy(tgt); } else camAnim = { t0: performance.now(), from: camera.position.clone(), to, tf: controls.target.clone(), tt: tgt };
  needsRender = true;
}
const labelsEl = $('labels');
function placeLabels() {
  labelsEl.innerHTML = labels.map((l) => {
    tmpV3.copy(l.p); root.localToWorld(tmpV3); tmpV3.project(camera); if (tmpV3.z > 1) return '';
    const x = (tmpV3.x * 0.5 + 0.5) * stage.clientWidth, y = (-tmpV3.y * 0.5 + 0.5) * stage.clientHeight;
    return `<span class="lbl tag" style="transform:translate(${x.toFixed(0)}px,${y.toFixed(0)}px) translate(8px,-50%)">${esc(l.t)}</span>`;
  }).join('');
}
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
window.__topo = { S, load, pose, frameCam };
