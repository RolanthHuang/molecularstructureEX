import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ribbonGeometry, mergeGeos } from './ribbon.js';
import { initI18n, t as tx, L as Lx } from './i18n.js';
import DICT from './dict/hb.js';
initI18n(DICT);
import { initFormulas } from './formulas.js'; initFormulas('hb');

const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ease = (u) => u * u * (3 - 2 * u);
const lerp = (a, b, t) => a + (b - a) * t;
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const C = (h) => new THREE.Color(h);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const D = await (await fetch('hb_data.json')).json();
const N = D.n;
const XT = new Int16Array(b64(D.xT).buffer), XR = new Int16Array(b64(D.xR).buffer);
const X = new Float32Array(N * 3);
const EL = D.el, CH = D.ch, HET = new Set(D.het);
const isHeme = new Uint8Array(N); for (const i of D.het) isHeme[i] = 1;

/* ------------------------------------------------------------------ state & renderer */
const mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const S = { m: 0, mode: 'cycle', rep: 'cartoon', col: 'dimer', quality: mobile ? 'high' : 'ultra', manualQ: false, autoRotate: true, p: 40, dirty: true };
const stage = $('stage'), canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NeutralToneMapping;
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0, 80, 600);
const camera = new THREE.PerspectiveCamera(32, 1, 1, 4000);
const controls = new OrbitControls(camera, canvas); controls.enableDamping = true; controls.dampingFactor = 0.08; controls.autoRotateSpeed = 0.45;
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.55;
const hemi = new THREE.HemisphereLight(0xdfeaf5, 0x3a2f2a, 0.6); scene.add(hemi);
const key = new THREE.DirectionalLight(0xfff4e6, 2.2); const keyT = new THREE.Object3D(); scene.add(keyT, key); key.target = keyT;
const rim = new THREE.DirectionalLight(0x9cc9ff, 0.9); scene.add(rim);
const QUAL = { fast: { pr: 1, ao: false, sps: 6, prof: 10, seg: 10, msaa: 0 }, high: { pr: 1.5, ao: true, sps: 9, prof: 14, seg: 16, msaa: 4 }, ultra: { pr: 2, ao: true, sps: 12, prof: 18, seg: 24, msaa: 4 } };
const phys = (o = {}) => new THREE.MeshPhysicalMaterial({ roughness: 0.34, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.25, ...o });
const CHC = { A: C('#3b82f6'), B: C('#22aec6'), C: C('#e5484d'), D: C('#f2973a') };
const CHN = { A: 'α1', B: 'β1', C: 'α2', D: 'β2' };
const ELC = { C: C('#aab4ba'), N: C('#3d6be3'), O: C('#e3402e'), S: C('#f3c53a'), F: C('#ff7a3d') };
const HEMEC = C('#c2185b');
const HEAT = ['#2b3a8c', '#2f6fd8', '#22aec6', '#8bc34a', '#f5b83d', '#e5484d'].map(C);
const ramp = (P, t, out) => { t = clamp(t, 0, 1) * (P.length - 1); const i = Math.min(P.length - 2, Math.floor(t)); return out.copy(P[i]).lerp(P[i + 1], t - i); };

/* ------------------------------------------------------------------ ribbons: T and R share topology -> lerp vertices */
const ribMat = phys({ vertexColors: true });
let rib = null, ribT = null, ribR = null;
function ribColors(r) {
  const n = r.ri.length, col = new Float32Array(n * 3), t = new THREE.Color();
  for (let i = 0; i < n; i++) {
    if (S.col === 'motion') ramp(HEAT, r.disp[i] / D.maxDisp, t);
    else if (S.col === 'chain') t.copy(CHC[r.ch]);
    else t.copy(r.ch === 'A' || r.ch === 'B' ? C('#6aa7f8') : C('#f08a5d')).lerp(CHC[r.ch], 0.35);
    col[3 * i] = t.r; col[3 * i + 1] = t.g; col[3 * i + 2] = t.b;
  }
  return col;
}
function ribFor(Xs) {
  const q = QUAL[S.quality];
  return mergeGeos(D.rib.map((r) => {
    const pick = (ids) => { const a = new Float32Array(ids.length * 3); ids.forEach((id, i) => { a[3 * i] = Xs[3 * id] / 20; a[3 * i + 1] = Xs[3 * id + 1] / 20; a[3 * i + 2] = Xs[3 * id + 2] / 20; }); return a; };
    return ribbonGeometry({ ca: pick(r.idxCA), c: pick(r.idxC), o: pick(r.idxO), ss: r.ss, colors: ribColors(r), sps: q.sps, M: q.prof });
  }));
}
function buildRibbons() {
  ribT = ribFor(XT); ribR = ribFor(XR);
  if (rib) { scene.remove(rib); rib.geometry.dispose(); }
  rib = new THREE.Mesh(ribT.clone(), ribMat); scene.add(rib);
  rib.geometry.attributes.position.setUsage(THREE.DynamicDrawUsage); rib.geometry.attributes.normal.setUsage(THREE.DynamicDrawUsage);
}
function morphRibbon(m) {
  const p = rib.geometry.attributes.position.array, n = rib.geometry.attributes.normal.array;
  const pT = ribT.attributes.position.array, pR = ribR.attributes.position.array, nT = ribT.attributes.normal.array, nR = ribR.attributes.normal.array;
  for (let i = 0; i < p.length; i++) { p[i] = pT[i] + (pR[i] - pT[i]) * m; n[i] = nT[i] + (nR[i] - nT[i]) * m; }
  rib.geometry.attributes.position.needsUpdate = true; rib.geometry.attributes.normal.needsUpdate = true;
}

/* ------------------------------------------------------------------ atoms (hemes always; all atoms in atom modes) */
const atomMat = phys({ clearcoat: 0.7 });
const feMat = phys({ color: 0xff7a3d, emissive: 0x6a1800, emissiveIntensity: 0.5, metalness: 0.3, roughness: 0.25 });
const o2Mat = phys({ color: 0xff3b30, emissive: 0x7a0000, emissiveIntensity: 0.45, clearcoat: 1, roughness: 0.18 });
let atoms = null, bonds = null;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), SC = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), va = new THREE.Vector3(), vb = new THREE.Vector3(), vd = new THREE.Vector3();
function cylM(a, b, r) { vd.subVectors(b, a); const l = vd.length() || 1e-6; Q.setFromUnitVectors(UP, vd.multiplyScalar(1 / l)); SC.set(r, l, r); return M.compose(a, Q, SC); }
let visA = [], visB = [];
const prox = { A: 87, C: 87, B: 92, D: 92 };
function makeAtoms() {
  if (atoms) { scene.remove(atoms, bonds); atoms.geometry.dispose(); bonds.geometry.dispose(); }
  const q = QUAL[S.quality];
  atoms = new THREE.InstancedMesh(new THREE.SphereGeometry(1, q.seg, Math.round(q.seg * 0.7)), atomMat, N); atoms.frustumCulled = false; atoms.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const cg = new THREE.CylinderGeometry(1, 1, 1, Math.max(8, q.seg >> 1), 1, true); cg.translate(0, 0.5, 0);
  bonds = new THREE.InstancedMesh(cg, atomMat, D.bonds.length); bonds.frustumCulled = false; bonds.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(atoms, bonds);
  const want = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (S.rep !== 'cartoon') want[i] = 1;
    else if (isHeme[i] || (D.ri[i] === prox[CH[i]] && !isHeme[i] && !['N', 'C', 'O'].includes(D.name[i]))) want[i] = 1;
  }
  visA = []; for (let i = 0; i < N; i++) if (want[i]) visA.push(i);
  visB = []; if (S.rep !== 'space') for (let b = 0; b < D.bonds.length; b += 2) if (want[D.bonds[b]] && want[D.bonds[b + 1]]) visB.push(b);
  const t = new THREE.Color();
  visA.forEach((i, k) => {
    const e = EL[i];
    if (isHeme[i] && e === 'C') t.copy(HEMEC); else if (e === 'C') t.copy(S.col === 'chain' || S.col === 'dimer' ? CHC[CH[i]] : ELC.C).lerp(C('#fff'), 0.25); else t.copy(ELC[e] || ELC.C);
    atoms.setColorAt(k, t);
  });
  visB.forEach((b, k) => { const i = D.bonds[b]; const e = EL[i]; bonds.setColorAt(k, isHeme[i] && e === 'C' ? HEMEC : e === 'C' ? C('#c9d0d4') : ELC[e] || ELC.C); });
  atoms.count = visA.length; bonds.count = visB.length;
  rib && (rib.visible = S.rep === 'cartoon');
}
function updateAtoms() {
  const sp = S.rep === 'space';
  visA.forEach((i, k) => {
    const e = EL[i]; let r = sp ? (e === 'C' ? 1.7 : e === 'N' ? 1.55 : e === 'O' ? 1.52 : e === 'F' ? 1.4 : 1.8) : e === 'F' ? 0.75 : 0.28 * (e === 'C' ? 1.7 : 1.55);
    if (S.rep === 'cartoon' && !isHeme[i]) r = 0.3;
    va.set(X[3 * i], X[3 * i + 1], X[3 * i + 2]); M.makeScale(r, r, r).setPosition(va); atoms.setMatrixAt(k, M);
  });
  visB.forEach((b, k) => { const i = D.bonds[b], j = D.bonds[b + 1]; va.set(X[3 * i], X[3 * i + 1], X[3 * i + 2]); vb.set(X[3 * j], X[3 * j + 1], X[3 * j + 2]); bonds.setMatrixAt(k, cylM(va, vb, S.rep === 'cartoon' ? 0.2 : 0.15)); });
  atoms.instanceMatrix.needsUpdate = true; bonds.instanceMatrix.needsUpdate = true;
  if (atoms.instanceColor) atoms.instanceColor.needsUpdate = true; if (bonds.instanceColor) bonds.instanceColor.needsUpdate = true;
}
// Fe atoms highlighted + O2 molecules (positioned relative to each Fe)
const feIdx = {}; for (let i = 0; i < N; i++) if (EL[i] === 'F') feIdx[CH[i]] = i;
const fe = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 32, 22), feMat, 4); fe.frustumCulled = false; scene.add(fe);
const O2 = D.oxy.x, O2ch = D.oxy.ch, nO = O2ch.length;
const o2 = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 28, 20), o2Mat, nO); o2.frustumCulled = false; scene.add(o2);
const feR = {}; { const r = (i) => new THREE.Vector3(XR[3 * i] / 20, XR[3 * i + 1] / 20, XR[3 * i + 2] / 20); for (const c in feIdx) feR[c] = r(feIdx[c]); }
// order in which the four hemes take up O2 (illustrative sequential binding)
const bindOrder = { A: 0, B: 1, C: 2, D: 3 };
function updateFeO2(sat) {
  Object.keys(feIdx).forEach((c, k) => { const i = feIdx[c]; va.set(X[3 * i], X[3 * i + 1], X[3 * i + 2]); M.makeScale(0.9, 0.9, 0.9).setPosition(va); fe.setMatrixAt(k, M); });
  fe.instanceMatrix.needsUpdate = true;
  for (let j = 0; j < nO; j++) {
    const c = O2ch[j], i = feIdx[c];
    const occ = ease(clamp(sat * 4 - bindOrder[c], 0, 1));
    va.set(O2[3 * j], O2[3 * j + 1], O2[3 * j + 2]).sub(feR[c]);
    const fly = 1 + (1 - occ) * 9;
    vb.set(X[3 * i], X[3 * i + 1], X[3 * i + 2]).addScaledVector(va, fly);
    const r = 1.05 * occ; M.makeScale(r, r, r).setPosition(vb); o2.setMatrixAt(j, M);
  }
  o2.instanceMatrix.needsUpdate = true;
}
// salt bridges + BPG pocket width as bead lines
const beadMat = new THREE.MeshStandardMaterial({ roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 0.05 });
const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), beadMat, 64); beads.frustumCulled = false; beads.setColorAt(0, C('#fff')); scene.add(beads);
const findAtom = (ch, ri, nm) => { for (let i = 0; i < N; i++) if (CH[i] === ch && D.ri[i] === ri && D.name[i] === nm && !isHeme[i]) return i; return -1; };
const SB = D.salt.map((s) => ({ a: findAtom(s.ch, 146, s.a), b: findAtom(s.ch, 94, s.b), ch: s.ch }));
const BPG = { a: findAtom('B', 143, 'CA'), b: findAtom('D', 143, 'CA') };
function updateBeads() {
  let k = 0; const m = beads.instanceMatrix.array;
  const line = (i, j, col, n, r) => {
    va.set(X[3 * i], X[3 * i + 1], X[3 * i + 2]); vb.set(X[3 * j], X[3 * j + 1], X[3 * j + 2]);
    for (let s = 1; s <= n; s++) { const u = s / (n + 1); M.makeScale(r, r, r).setPosition(va.x + (vb.x - va.x) * u, va.y + (vb.y - va.y) * u, va.z + (vb.z - va.z) * u); beads.setMatrixAt(k, M); beads.setColorAt(k, col); k++; }
    return va.distanceTo(vb);
  };
  const dS = SB.map((s) => { const d = Math.hypot(X[3 * s.a] - X[3 * s.b], X[3 * s.a + 1] - X[3 * s.b + 1], X[3 * s.a + 2] - X[3 * s.b + 2]); line(s.a, s.b, d < 4 ? C('#7dffb0').multiplyScalar(1.6) : C('#ff6b6b').multiplyScalar(0.9), 8, d < 4 ? 0.16 : 0.09); return d; });
  const dB = line(BPG.a, BPG.b, C('#ffd25e').multiplyScalar(1.3), 22, 0.14);
  beads.count = k; beads.instanceMatrix.needsUpdate = true; beads.instanceColor.needsUpdate = true;
  return { dS, dB };
}
// quaternary rotation axis
const axisMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 76, 10), new THREE.MeshStandardMaterial({ color: 0x7df0ff, emissive: 0x7df0ff, emissiveIntensity: 0.7, transparent: true, opacity: 0.6 }));
axisMesh.quaternion.setFromUnitVectors(UP, new THREE.Vector3(...D.quat.axis).normalize()); scene.add(axisMesh);

/* ------------------------------------------------------------------ morph */
const hill = (p, p50, n) => p ** n / (p50 ** n + p ** n);
function setMorph(m, sat) {
  for (let i = 0; i < N * 3; i++) X[i] = (XT[i] + (XR[i] - XT[i]) * m) / 20;
  morphRibbon(m); updateAtoms(); updateFeO2(sat);
  const { dS, dB } = updateBeads();
  const feO = (st, ab) => { const H = D.heme[st]; const v = ab === 'a' ? [H.A, H.C] : [H.B, H.D]; return v.reduce((s, x) => s + Math.abs(x.fe_oop), 0) / v.length; };
  $('sState').textContent = `${Math.round((1 - m) * 100)}% T ／ ${Math.round(m * 100)}% R`;
  $('sO2').textContent = `${(sat * 4).toFixed(1)} / 4`;
  $('sFe').textContent = `α ${lerp(feO('T', 'a'), feO('R', 'a'), m).toFixed(2)} Å · β ${lerp(feO('T', 'b'), feO('R', 'b'), m).toFixed(2)} Å`;
  $('sSalt').textContent = `${dS.map((d) => d.toFixed(1)).join(' / ')} Å`;
  $('sBpg').textContent = `${dB.toFixed(1)} Å`;
  $('sRot').textContent = Lx(`${(D.quat.angle * m).toFixed(1)}°（全程 ${D.quat.angle}°）`, `${(D.quat.angle * m).toFixed(1)}° (full ${D.quat.angle}°)`);
  drawCurve(sat);
  placeLabelsNeeded = true;
}

/* ------------------------------------------------------------------ O2 curve */
function drawCurve(sat) {
  const cv = $('curve'), r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  const W = Math.round(r.width * dpr), H = Math.round(r.height * dpr); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const g = cv.getContext('2d'); g.clearRect(0, 0, W, H);
  const L = 34 * dpr, B = 26 * dpr, w = W - L - 8 * dpr, h = H - B - 8 * dpr, X_ = (p) => L + (p / 120) * w, Y_ = (y) => 8 * dpr + (1 - y) * h;
  const dark = matchMedia('(prefers-color-scheme: dark)').matches && document.documentElement.dataset.theme !== 'light' || document.documentElement.dataset.theme === 'dark';
  const ink = (a) => (dark ? `rgba(226,234,237,${a})` : `rgba(19,33,42,${a})`);
  g.fillStyle = ink(0.06); g.fillRect(X_(20), 8 * dpr, X_(45) - X_(20), h); g.fillStyle = ink(0.06); g.fillRect(X_(90), 8 * dpr, X_(105) - X_(90), h);
  g.fillStyle = ink(0.6); g.font = `${10.5 * dpr}px "IBM Plex Sans","Noto Sans TC",system-ui`; g.textAlign = 'center';
  g.fillText(tx('組織'), X_(32), 20 * dpr); g.fillText(tx('肺'), X_(97), 20 * dpr);
  for (const [p50, n, col, dash] of [[2.8, 1, '#a66bff', [4, 3]], [26, 2.8, '#ff3b30', []]]) {
    g.beginPath(); for (let p = 0; p <= 120; p += 0.5) g[p ? 'lineTo' : 'moveTo'](X_(p), Y_(hill(p, p50, n))); g.strokeStyle = col; g.lineWidth = 2 * dpr; g.setLineDash(dash.map((v) => v * dpr)); g.stroke(); g.setLineDash([]);
  }
  g.strokeStyle = ink(0.3); g.lineWidth = dpr; g.beginPath(); g.moveTo(L, 8 * dpr); g.lineTo(L, 8 * dpr + h); g.lineTo(L + w, 8 * dpr + h); g.stroke();
  g.fillStyle = ink(0.7); g.textAlign = 'right'; g.fillText('100%', L - 4 * dpr, 14 * dpr); g.fillText('0', L - 4 * dpr, 8 * dpr + h);
  g.textAlign = 'center'; g.fillText(tx('氧分壓 pO₂（mmHg）'), L + w / 2, H - 6 * dpr); for (const p of [0, 40, 80, 120]) g.fillText(String(p), X_(p), 8 * dpr + h + 12 * dpr);
  g.beginPath(); g.arc(X_(S.p), Y_(sat), 5 * dpr, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 2 * dpr; g.strokeStyle = '#ff3b30'; g.stroke();
}

/* ------------------------------------------------------------------ labels */
const labelsEl = $('labels'); let placeLabelsNeeded = true;
const chainCent = {}; for (let i = 0; i < N; i++) if (D.name[i] === 'CA') (chainCent[CH[i]] ||= []).push(i);
function placeLabels() {
  const items = Object.entries(chainCent).map(([c, ids]) => { const v = new THREE.Vector3(); ids.forEach((i) => v.add(va.set(X[3 * i], X[3 * i + 1], X[3 * i + 2]))); v.multiplyScalar(1 / ids.length).multiplyScalar(1.35); return [v, CHN[c], CHC[c].getStyle()]; });
  const bm = new THREE.Vector3(X[3 * BPG.a], X[3 * BPG.a + 1], X[3 * BPG.a + 2]).add(new THREE.Vector3(X[3 * BPG.b], X[3 * BPG.b + 1], X[3 * BPG.b + 2])).multiplyScalar(0.5);
  items.push([bm, tx('2,3-BPG 口袋寬度'), '#ffd25e']);
  labelsEl.innerHTML = items.map(([p, t, c]) => { va.copy(p).project(camera); if (va.z > 1) return ''; const x = (va.x * 0.5 + 0.5) * stage.clientWidth, y = (-va.y * 0.5 + 0.5) * stage.clientHeight; return `<span class="lbl tag" style="color:${c};transform:translate(${x.toFixed(0)}px,${y.toFixed(0)}px) translate(-50%,-50%)">${esc(t)}</span>`; }).join('');
}

/* ------------------------------------------------------------------ controls */
function syncUI() {
  const set = (id, val) => document.querySelectorAll(`#${id} button`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === val)));
  set('modeChips', S.mode); set('repChips', S.rep); set('colChips', S.col); set('qChips', S.quality);
  $('rot').setAttribute('aria-pressed', String(S.autoRotate));
}
const chip = (id, fn) => $(id).addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { fn(b.dataset.v); syncUI(); S.dirty = true; } });
chip('modeChips', (v) => { S.mode = v; if (v === 'T') S.p = 5; if (v === 'R') S.p = 110; });
chip('repChips', (v) => { S.rep = v; makeAtoms(); });
chip('colChips', (v) => { S.col = v; buildRibbons(); makeAtoms(); rib.visible = S.rep === 'cartoon'; });
chip('qChips', (v) => { S.quality = v; S.manualQ = true; setupPost(); buildRibbons(); makeAtoms(); rib.visible = S.rep === 'cartoon'; });
$('rot').addEventListener('click', () => { S.autoRotate = !S.autoRotate; syncUI(); });
$('pSlider').addEventListener('input', (e) => { S.mode = 'manual'; S.p = +e.target.value; syncUI(); S.dirty = true; });
$('hemeBtn').addEventListener('click', () => {
  const i = feIdx.B, f = new THREE.Vector3(X[3 * i], X[3 * i + 1], X[3 * i + 2]);
  camAnim = { t0: performance.now(), from: camera.position.clone(), to: f.clone().add(f.clone().normalize().multiplyScalar(26)).add(new THREE.Vector3(0, 6, 0)), tf: controls.target.clone(), tt: f };
  S.autoRotate = false; syncUI();
});
$('resetCam').addEventListener('click', () => frameCam(false));
controls.addEventListener('start', () => { if (S.autoRotate) { S.autoRotate = false; syncUI(); } });
let camAnim = null;
function frameCam(instant) {
  const asp = stage.clientWidth / Math.max(1, stage.clientHeight), half = Math.min(THREE.MathUtils.degToRad(16), Math.atan(Math.tan(THREE.MathUtils.degToRad(16)) * asp));
  const to = new THREE.Vector3(...D.quat.axis).normalize().multiplyScalar(0.4).add(new THREE.Vector3(0.3, 0.35, 1)).normalize().multiplyScalar(44 / Math.sin(half));
  if (instant) { camera.position.copy(to); controls.target.set(0, 0, 0); } else camAnim = { t0: performance.now(), from: camera.position.clone(), to, tf: controls.target.clone(), tt: new THREE.Vector3() };
}
const sbD = (A) => { const s = SB[0]; return Math.hypot(A[3 * s.a] - A[3 * s.b], A[3 * s.a + 1] - A[3 * s.b + 1], A[3 * s.a + 2] - A[3 * s.b + 2]) / 20; };
$('finding').textContent = Lx(`四個血基質各能抓一個 O₂。結合時鐵被拉進血基質平面（T 態偏離 ${(((D.heme.T.A.fe_oop + D.heme.T.C.fe_oop) / 2)).toFixed(2)} Å → R 態約 0.1 Å），拖動近端組胺酸與整條 F 螺旋；這點位移一路傳到亞基界面：α2β2 相對 α1β1 整體轉了 ${D.quat.angle}°，β His146–Asp94 鹽橋從 ${sbD(XT).toFixed(1)} Å 被拉開到 ${sbD(XR).toFixed(1)} Å，兩條 β 鏈間的 2,3-BPG 口袋從 ${D.bpg.dT} Å 縮到 ${D.bpg.dR} Å。結果是抓了一個 O₂ 後，其他血基質更容易抓——這就是協同性，讓曲線呈 S 形。`, `Each of the four hemes can grab one O₂. On binding, the iron is pulled into the heme plane (T state ${(((D.heme.T.A.fe_oop + D.heme.T.C.fe_oop) / 2)).toFixed(2)} Å out of plane → about 0.1 Å in the R state), tugging the proximal histidine and the whole F helix; this small shift travels all the way to the subunit interface: α2β2 rotates ${D.quat.angle}° relative to α1β1, the β His146–Asp94 salt bridge is pulled apart from ${sbD(XT).toFixed(1)} Å to ${sbD(XR).toFixed(1)} Å, and the 2,3-BPG pocket between the two β chains narrows from ${D.bpg.dT} Å to ${D.bpg.dR} Å. The result: once one O₂ is bound, the other hemes bind more easily — that is cooperativity, and it gives the curve its S shape.`);

/* ------------------------------------------------------------------ post, theme, loop */
let composer = null;
function setupPost() {
  const q = QUAL[S.quality], pr = Math.min(devicePixelRatio || 1, q.pr);
  renderer.setPixelRatio(pr);
  if (composer) { composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); composer = null; }
  if (q.ao) {
    const w = stage.clientWidth, h = stage.clientHeight;
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: q.msaa }));
    composer.setPixelRatio(pr); composer.addPass(new RenderPass(scene, camera));
    const gt = new GTAOPass(scene, camera, w, h);
    gt.updateGtaoMaterial({ radius: 4, distanceExponent: 1.6, thickness: 2.4, scale: 1.2, samples: S.quality === 'ultra' ? 20 : 12 });
    gt.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    composer.addPass(gt); composer.addPass(new OutputPass());
  }
  resize();
}
const probe = document.createElement('i'); probe.style.cssText = 'position:absolute;width:0;height:0;color:var(--scene);visibility:hidden'; document.body.appendChild(probe);
function applyTheme() { const c = new THREE.Color(getComputedStyle(probe).color); scene.background = c; scene.fog.color.copy(c); hemi.intensity = c.getHSL({}).l < 0.4 ? 0.6 : 0.85; S.dirty = true; }
new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
function resize() { const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); if (composer) composer.setSize(w, h); S.dirty = true; }
new ResizeObserver(resize).observe(stage);
let last = performance.now(), mCur = 0, satCur = 0, lastM = -1;
const ft = []; let gov = 0; const v3 = new THREE.Vector3();
function tick(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (S.mode === 'cycle') S.p = 54 - 46 * Math.cos(now / 2600);
  const sat = hill(S.p, 26, 2.8);
  // quaternary state follows saturation with a sigmoidal switch (illustrative)
  const mTarget = clamp((sat - 0.25) / 0.5, 0, 1);
  mCur += (ease(mTarget) - mCur) * Math.min(1, dt * 3); satCur += (sat - satCur) * Math.min(1, dt * 4);
  if (Math.abs(mCur - lastM) > 1e-4 || S.dirty) { setMorph(mCur, satCur); lastM = mCur; S.dirty = false; $('pSlider').value = String(Math.round(S.p)); $('pLbl').textContent = Lx(`pO₂ ${Math.round(S.p)} mmHg · 飽和度 ${Math.round(satCur * 100)}%`, `pO₂ ${Math.round(S.p)} mmHg · saturation ${Math.round(satCur * 100)}%`); }
  if (camAnim) { const u = ease(clamp((now - camAnim.t0) / 900, 0, 1)); camera.position.lerpVectors(camAnim.from, camAnim.to, u); controls.target.lerpVectors(camAnim.tf, camAnim.tt, u); if (u >= 1) camAnim = null; }
  controls.autoRotate = S.autoRotate; controls.update();
  const d = camera.position.distanceTo(controls.target);
  v3.set(-0.55, 0.75, 0.45).normalize().applyQuaternion(camera.quaternion).multiplyScalar(d * 1.3).add(controls.target); key.position.copy(v3); keyT.position.copy(controls.target);
  v3.set(0.6, -0.2, -1).normalize().applyQuaternion(camera.quaternion).multiplyScalar(d).add(controls.target); rim.position.copy(v3);
  scene.fog.near = d - 30; scene.fog.far = d + 140;
  if (composer) composer.render(); else renderer.render(scene, camera);
  placeLabels();
  if (!S.manualQ) {
    ft.push(dt); if (ft.length > 120) ft.shift(); gov += dt;
    if (gov > 4 && ft.length === 120) { const avg = ft.reduce((a, b) => a + b, 0) / 120; if (avg > 0.028 && S.quality !== 'fast') { S.quality = S.quality === 'ultra' ? 'high' : 'fast'; setupPost(); buildRibbons(); makeAtoms(); rib.visible = S.rep === 'cartoon'; S.dirty = true; syncUI(); toast('為了維持流暢，畫質自動調降一級——可隨時切回'); ft.length = 0; gov = 0; } }
  }
  requestAnimationFrame(tick);
}
function toast(m) { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => (t.hidden = true), 4200); }

setupPost(); applyTheme(); buildRibbons(); makeAtoms(); setMorph(0, 0); frameCam(true); syncUI();
$('loading').hidden = true;
requestAnimationFrame(tick);
window.__hb = { S, setMorph };
