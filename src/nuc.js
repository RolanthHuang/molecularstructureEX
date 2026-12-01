import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ribbonGeometry, mergeGeos } from './ribbon.js';
import { initI18n, t as tx, L as Lx } from './i18n.js';
import DICT from './dict/nuc.js';
initI18n(DICT);
import { initFormulas } from './formulas.js'; initFormulas('nuc');

const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ease = (u) => u * u * (3 - 2 * u);
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const C = (h) => new THREE.Color(h);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const [D, TP] = await Promise.all([fetch('nuc_data.json').then((r) => r.json()), fetch('bdna_tpl.json').then((r) => r.json())]);
const NB = D.seq.length, SEQ = D.seq, COMP = { A: 'T', T: 'A', G: 'C', C: 'G' };

/* ------------------------------------------------------------------ state & renderer */
const mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const S = { rep: 'cartoon', col: 'base', hist: 'cartoon', u: 0, target: 0, mode: 'breathe', contacts: true, axes: true, quality: mobile ? 'high' : 'ultra', manualQ: false, autoRotate: true, dirty: true };
const stage = $('stage'), canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NeutralToneMapping;
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0, 100, 900);
const camera = new THREE.PerspectiveCamera(32, 1, 1, 5000);
const controls = new OrbitControls(camera, canvas); controls.enableDamping = true; controls.dampingFactor = 0.08; controls.autoRotateSpeed = 0.5;
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.55;
const hemi = new THREE.HemisphereLight(0xdfeaf5, 0x3a2f2a, 0.6); scene.add(hemi);
const key = new THREE.DirectionalLight(0xfff4e6, 2.2); const keyT = new THREE.Object3D(); scene.add(keyT, key); key.target = keyT;
const rim = new THREE.DirectionalLight(0x9cc9ff, 0.9); scene.add(rim);
const QUAL = { fast: { pr: 1, ao: false, sps: 8, prof: 12, seg: 10, msaa: 0 }, high: { pr: 1.5, ao: true, sps: 10, prof: 16, seg: 16, msaa: 4 }, ultra: { pr: 2, ao: true, sps: 14, prof: 22, seg: 24, msaa: 4 } };
const phys = (o = {}) => new THREE.MeshPhysicalMaterial({ roughness: 0.34, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.25, ...o });
const HC = { H3: C('#3b82f6'), H4: C('#2fbf71'), H2A: C('#f5b83d'), H2B: C('#e5484d') };
const BASEC = { A: C('#2fbf71'), T: C('#e5484d'), G: C('#f5b83d'), C: C('#3b82f6') };
const STRC = [C('#e9edf0'), C('#c9a6ff')];
const ELC = { C: C('#aab4ba'), N: C('#3d6be3'), O: C('#e3402e'), P: C('#f29a38') };
const CONT = C('#ff4fd8');

/* ------------------------------------------------------------------ DNA from frames */
const Sm = TP.step.R, Tv = TP.step.t;
const TPL = {};
for (const b of 'ACGT') {
  const at = TP.tpl[b], bonds = [];
  for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) {
    if (at[i].s !== at[j].s) continue;
    if (Math.hypot(at[i].p[0] - at[j].p[0], at[i].p[1] - at[j].p[1], at[i].p[2] - at[j].p[2]) < 1.9) bonds.push(i, j);
  }
  TPL[b] = { at, bonds, idx: Object.fromEntries(at.map((a, i) => [`${a.s}:${a.n}`, i])), base: at.map((a) => !/'|^P$|^OP/.test(a.n)) };
}
const FR0 = D.frames.map((f) => ({ R: [f.slice(0, 3), f.slice(3, 6), f.slice(6, 9)], o: f.slice(9, 12) }));
const mm = (A, B) => [0, 1, 2].map((i) => [0, 1, 2].map((j) => A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j]));
const ST = [0, 1, 2].map((i) => [0, 1, 2].map((j) => Sm[j][i]));
const RTv = (R, v) => [0, 1, 2].map((c) => R[0][c] * v[0] + R[1][c] * v[1] + R[2][c] * v[2]);
const fwd = (F) => ({ R: mm(Sm, F.R), o: F.o.map((v, c) => v + RTv(F.R, Tv)[c]) });
const back = (F) => { const R = mm(ST, F.R); const d = RTv(R, Tv); return { R, o: F.o.map((v, c) => v - d[c]) }; };
function framesFor(n) {
  const F = FR0.slice();
  for (let k = n - 1; k >= 0; k--) F[k] = back(F[k + 1]);
  for (let k = NB - n; k < NB; k++) F[k] = fwd(F[k - 1]);
  return F;
}
const NAT = TPL.A.at.length;
const posA = new Float32Array(NB * NAT * 3), posB = new Float32Array(NB * NAT * 3), POS = new Float32Array(NB * NAT * 3);
function fillPos(F, out) {
  for (let k = 0; k < NB; k++) {
    const { R, o } = F[k], at = TPL[SEQ[k]].at;
    for (let i = 0; i < at.length; i++) {
      const p = at[i].p, q = 3 * (k * NAT + i);
      out[q] = o[0] + R[0][0] * p[0] + R[1][0] * p[1] + R[2][0] * p[2];
      out[q + 1] = o[1] + R[0][1] * p[0] + R[1][1] * p[1] + R[2][1] * p[2];
      out[q + 2] = o[2] + R[0][2] * p[0] + R[1][2] * p[1] + R[2][2] * p[2];
    }
  }
}
function computeDNA(u) {
  const x = clamp(u, 0, 1) * 73, n0 = Math.floor(x), f = x - n0;
  fillPos(framesFor(n0), posA);
  if (f > 1e-4 && n0 < 73) { fillPos(framesFor(n0 + 1), posB); for (let i = 0; i < POS.length; i++) POS[i] = posA[i] + (posB[i] - posA[i]) * f; }
  else POS.set(posA);
}
const at3 = (k, i, v) => v.set(POS[3 * (k * NAT + i)], POS[3 * (k * NAT + i) + 1], POS[3 * (k * NAT + i) + 2]);

/* ------------------------------------------------------------------ scene objects */
const root = new THREE.Group(); scene.add(root);
const tubeMat = phys({ vertexColors: true, roughness: 0.3 });
const slabMat = phys({ roughness: 0.3, clearcoat: 0.8 });
const atomMat = phys({ clearcoat: 0.7 });
const ribMat = phys({ vertexColors: true });
const surfMat = phys({ vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide, roughness: 0.25, clearcoat: 0.9 });
const glowMat = new THREE.MeshStandardMaterial({ color: CONT, emissive: CONT, emissiveIntensity: 0.9, roughness: 0.4, transparent: true, opacity: 0.8 });
const tubes = [new THREE.Mesh(new THREE.BufferGeometry(), tubeMat), new THREE.Mesh(new THREE.BufferGeometry(), tubeMat)];
tubes.forEach((t) => root.add(t));
function inst(geo, mat, n) { const m = new THREE.InstancedMesh(geo, mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.setColorAt(0, C('#fff')); m.count = 0; root.add(m); return m; }
const slabs = inst(new THREE.BoxGeometry(1, 1, 1), slabMat, NB * 2);
let atoms = null, bonds = null;
function makeAtomMeshes() {
  if (atoms) { atoms.removeFromParent(); bonds.removeFromParent(); atoms.geometry.dispose(); bonds.geometry.dispose(); }
  const q = QUAL[S.quality];
  atoms = inst(new THREE.SphereGeometry(1, q.seg, Math.round(q.seg * 0.7)), atomMat, NB * NAT);
  const cg = new THREE.CylinderGeometry(1, 1, 1, Math.max(8, q.seg >> 1), 1, true); cg.translate(0, 0.5, 0);
  bonds = inst(cg, atomMat, NB * 100);
}
makeAtomMeshes();
const contacts = inst(new THREE.SphereGeometry(1, 20, 14), glowMat, NB);
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), SC = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), vd = new THREE.Vector3();
function cylM(a, b, r) { vd.subVectors(b, a); const l = vd.length() || 1e-6; Q.setFromUnitVectors(UP, vd.multiplyScalar(1 / l)); SC.set(r, l, r); return M.compose(a, Q, SC); }
const contactIdx = D.contact.map((c, k) => (c ? k : -1)).filter((k) => k >= 0);
function baseColor(k, s, out) {
  if (S.col === 'strand') return out.copy(STRC[s]);
  if (S.col === 'contact') return out.copy(D.contact[k] ? CONT : C('#8a959b'));
  const b = s === 0 ? SEQ[k] : COMP[SEQ[k]]; return out.copy(BASEC[b]);
}
const tmpC = new THREE.Color();
function updateDNA() {
  const cart = S.rep === 'cartoon';
  // backbone tubes through P (strand 0 forward, strand 1)
  for (let s = 0; s < 2; s++) {
    const pts = [], cols = [];
    for (let k = 0; k < NB; k++) {
      const T_ = TPL[SEQ[k]]; at3(k, T_.idx[`${s}:P`], va); pts.push(va.clone());
      cols.push(S.col === 'strand' ? STRC[s] : S.col === 'contact' && D.contact[k] ? CONT : C('#d9dee2'));
    }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const segs = NB * 6, g = new THREE.TubeGeometry(curve, segs, cart ? 1.0 : 0.001, 10, false);
    const n = g.attributes.position.count, ca = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const ring = Math.floor(i / 11), k = Math.min(NB - 1, Math.round((ring / segs) * (NB - 1))); const c = cols[k]; ca[3 * i] = c.r; ca[3 * i + 1] = c.g; ca[3 * i + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(ca, 3));
    tubes[s].geometry.dispose(); tubes[s].geometry = g; tubes[s].visible = cart;
  }
  let ns = 0;
  if (cart) {
    for (let k = 0; k < NB; k++) {
      const T_ = TPL[SEQ[k]];
      at3(k, T_.idx["0:C1'"], va); at3(k, T_.idx["1:C1'"], vb);
      const mid = vc.addVectors(va, vb).multiplyScalar(0.5).clone();
      const nk = k < NB - 1 ? k + 1 : k - 1;
      const T2 = TPL[SEQ[nk]]; at3(nk, T2.idx["0:C1'"], vd); const o2 = vd.clone(); at3(nk, T2.idx["1:C1'"], vd); o2.add(vd).multiplyScalar(0.5);
      const axis = o2.sub(mid).normalize(); if (nk < k) axis.negate();
      for (let s = 0; s < 2; s++) {
        const a = s === 0 ? va : vb, dir = mid.clone().sub(a); const len = dir.length(); dir.normalize();
        const side = new THREE.Vector3().crossVectors(axis, dir).normalize(), up = new THREE.Vector3().crossVectors(dir, side).normalize();
        Q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(dir, side, up));
        const pur = 'AG'.includes(s === 0 ? SEQ[k] : COMP[SEQ[k]]);
        SC.set(len * 0.96, pur ? 2.5 : 1.9, 0.8);
        M.compose(a.clone().addScaledVector(dir, len * 0.48), Q, SC); slabs.setMatrixAt(ns, M); slabs.setColorAt(ns, baseColor(k, s, tmpC)); ns++;
      }
    }
  }
  slabs.count = ns; slabs.instanceMatrix.needsUpdate = true; slabs.instanceColor.needsUpdate = true;
  // atoms
  let na = 0, nb = 0;
  if (!cart) {
    const ball = S.rep === 'ball';
    for (let k = 0; k < NB; k++) {
      const T_ = TPL[SEQ[k]];
      for (let i = 0; i < T_.at.length; i++) {
        const a = T_.at[i], r = ball ? 0.28 * (a.e === 'P' ? 1.8 : a.e === 'C' ? 1.7 : 1.55) : a.e === 'P' ? 1.8 : a.e === 'C' ? 1.7 : a.e === 'N' ? 1.55 : 1.52;
        at3(k, i, va); M.makeScale(r, r, r).setPosition(va); atoms.setMatrixAt(na, M);
        if (T_.base[i] && a.e === 'C') baseColor(k, a.s, tmpC).lerp(C('#fff'), 0.12); else if (S.col === 'strand' && a.e === 'C') tmpC.copy(STRC[a.s]); else tmpC.copy(ELC[a.e] || ELC.C);
        if (S.col === 'contact' && D.contact[k] && !T_.base[i]) tmpC.lerp(CONT, 0.6);
        atoms.setColorAt(na, tmpC); na++;
      }
      if (ball) {
        const bl = T_.bonds;
        for (let q = 0; q < bl.length; q += 2) { at3(k, bl[q], va); at3(k, bl[q + 1], vb); bonds.setMatrixAt(nb, cylM(va, vb, 0.15)); bonds.setColorAt(nb, ELC.C); nb++; }
        if (k < NB - 1) {
          const T2 = TPL[SEQ[k + 1]];
          at3(k, T_.idx["0:O3'"], va); at3(k + 1, T2.idx['0:P'], vb); bonds.setMatrixAt(nb, cylM(va, vb, 0.15)); bonds.setColorAt(nb, ELC.P); nb++;
          at3(k + 1, T2.idx["1:O3'"], va); at3(k, T_.idx['1:P'], vb); bonds.setMatrixAt(nb, cylM(va, vb, 0.15)); bonds.setColorAt(nb, ELC.P); nb++;
        }
      }
    }
  }
  atoms.count = na; bonds.count = nb;
  atoms.instanceMatrix.needsUpdate = true; bonds.instanceMatrix.needsUpdate = true;
  if (atoms.instanceColor) atoms.instanceColor.needsUpdate = true; if (bonds.instanceColor) bonds.instanceColor.needsUpdate = true;
  // contact glows: only while the base pair is still wrapped
  const bound = 73 - clamp(S.u, 0, 1) * 73;
  let nc = 0;
  if (S.contacts) for (const k of contactIdx) {
    if (Math.abs(k - 73) > bound) continue;
    const T_ = TPL[SEQ[k]]; at3(k, T_.idx['0:P'], va); at3(k, T_.idx['1:P'], vb);
    const p = va.distanceTo(new THREE.Vector3(0, 0, 0)) < vb.distanceTo(new THREE.Vector3(0, 0, 0)) ? va : vb;
    M.makeScale(1.6, 1.6, 1.6).setPosition(p); contacts.setMatrixAt(nc++, M);
  }
  contacts.count = nc; contacts.instanceMatrix.needsUpdate = true;
}

// histones
const histG = new THREE.Group(); root.add(histG);
let ribMesh = null, surfMesh = null;
function buildHistones() {
  if (ribMesh) { ribMesh.removeFromParent(); ribMesh.geometry.dispose(); }
  const q = QUAL[S.quality];
  ribMesh = new THREE.Mesh(mergeGeos(D.hist.map((h) => {
    const n = h.ss.length, col = new Float32Array(n * 3), c = HC[h.type], o = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[3 * i] = c.r; col[3 * i + 1] = c.g; col[3 * i + 2] = c.b; for (let j = 0; j < 3; j++) o[3 * i + j] = h.ca[3 * i + j] + h.w[3 * i + j]; }
    return ribbonGeometry({ ca: h.ca, c: h.ca, o, ss: h.ss, colors: col, sps: q.sps, M: q.prof });
  })), ribMat);
  histG.add(ribMesh);
  if (!surfMesh) {
    const s = D.surf, nv = s.nv, sp = new Int16Array(b64(s.pos).buffer), sn = new Int8Array(b64(s.nrm).buffer), raw = b64(s.idx), ty = b64(s.t);
    const idx = nv < 65536 ? new Uint16Array(raw.buffer) : new Uint32Array(raw.buffer);
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), types = ['H3', 'H4', 'H2A', 'H2B'];
    for (let i = 0; i < nv * 3; i++) { pos[i] = sp[i] / 20; nor[i] = sn[i] / 127; }
    for (let i = 0; i < nv; i++) { const c = HC[types[ty[i]]]; col[3 * i] = c.r; col[3 * i + 1] = c.g; col[3 * i + 2] = c.b; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    surfMesh = new THREE.Mesh(g, surfMat); surfMesh.renderOrder = 2; histG.add(surfMesh);
  }
  applyHist();
}
function applyHist() {
  ribMesh.visible = S.hist !== 'off'; surfMesh.visible = S.hist === 'surface' || S.hist === 'solid';
  surfMat.opacity = S.hist === 'solid' ? 1 : 0.42; surfMat.transparent = S.hist !== 'solid'; surfMat.depthWrite = S.hist === 'solid'; surfMat.needsUpdate = true;
  ribMesh.visible = S.hist === 'cartoon' || S.hist === 'surface';
}
// axes: dyad + superhelix axis
const axesG = new THREE.Group(); root.add(axesG);
{
  const mk = (dir, len, col) => { const g = new THREE.CylinderGeometry(0.45, 0.45, len, 12); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.7, transparent: true, opacity: 0.7 })); m.quaternion.setFromUnitVectors(UP, new THREE.Vector3(...dir).normalize()); return m; };
  axesG.add(mk(D.sh.axis, 150, 0x7df0ff), mk(D.sh.dyad, 150, 0xffffff));
}

/* ------------------------------------------------------------------ labels */
const labelsEl = $('labels');
const histCent = {};
for (const h of D.hist) { const n = h.ca.length / 3; const c = new THREE.Vector3(); for (let i = 0; i < n; i++) c.x += h.ca[3 * i] / n, c.y += h.ca[3 * i + 1] / n, c.z += h.ca[3 * i + 2] / n; (histCent[h.type] ||= []).push(c); }
function placeLabels() {
  const items = [];
  for (const [t, cs] of Object.entries(histCent)) for (const c of cs) items.push([c, t, HC[t].getStyle()]);
  if (S.axes) items.push([new THREE.Vector3(...D.sh.dyad).multiplyScalar(70), tx('雙重對稱軸（dyad）'), '#ffffff'], [new THREE.Vector3(...D.sh.axis).multiplyScalar(72), tx('超螺旋軸'), '#7df0ff']);
  labelsEl.innerHTML = items.map(([p, t, c]) => {
    va.copy(p).applyMatrix4(root.matrixWorld).project(camera); if (va.z > 1) return '';
    const x = (va.x * 0.5 + 0.5) * stage.clientWidth, y = (-va.y * 0.5 + 0.5) * stage.clientHeight;
    return `<span class="lbl tag" style="color:${c};transform:translate(${x.toFixed(0)}px,${y.toFixed(0)}px) translate(-50%,-50%)">${esc(t)}</span>`;
  }).join('');
}

/* ------------------------------------------------------------------ panel */
function renderPanel() {
  const unb = Math.round(clamp(S.u, 0, 1) * 73) * 2, bound = NB - unb;
  $('sBound').textContent = `${bound} / ${NB} bp`;
  $('sUnwrap').textContent = unb ? Lx(`${unb} bp（兩端各 ${unb / 2}）`, `${unb} bp (${unb / 2} at each end)`) : '0';
  $('uLbl').textContent = S.mode === 'breathe' ? Lx(`自發「呼吸」中：末端 ${unb / 2} bp 暫時剝離`, `Spontaneous “breathing”: ${unb / 2} bp at each end transiently peel off`) : unb ? Lx(`兩端各剝離 ${unb / 2} bp，仍纏著 ${bound} bp`, `${unb / 2} bp unwrapped at each end; ${bound} bp still wrapped`) : Lx('完整纏繞', 'Fully wrapped');
}
function syncUI() {
  const set = (id, val) => document.querySelectorAll(`#${id} button`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === val)));
  set('repChips', S.rep); set('colChips', S.col); set('histChips', S.hist); set('modeChips', S.mode); set('qChips', S.quality);
  $('ctBtn').setAttribute('aria-pressed', String(S.contacts)); $('axBtn').setAttribute('aria-pressed', String(S.axes)); $('rot').setAttribute('aria-pressed', String(S.autoRotate));
  $('uSlider').value = String(Math.round(S.u * 1000));
}
const chip = (id, fn) => $(id).addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { fn(b.dataset.v); syncUI(); S.dirty = true; } });
chip('repChips', (v) => (S.rep = v));
chip('colChips', (v) => (S.col = v));
chip('histChips', (v) => { S.hist = v; applyHist(); });
chip('modeChips', (v) => { S.mode = v; if (v === 'wrap') S.target = 0; if (v === 'unwrap') S.target = 1; if (v === 'half') S.target = 0.5; });
chip('qChips', (v) => { S.quality = v; S.manualQ = true; setupPost(); makeAtomMeshes(); buildHistones(); });
$('ctBtn').addEventListener('click', () => { S.contacts = !S.contacts; syncUI(); S.dirty = true; });
$('axBtn').addEventListener('click', () => { S.axes = !S.axes; axesG.visible = S.axes; syncUI(); S.dirty = true; });
$('rot').addEventListener('click', () => { S.autoRotate = !S.autoRotate; syncUI(); });
$('uSlider').addEventListener('input', (e) => { S.mode = 'manual'; S.u = S.target = +e.target.value / 1000; syncUI(); S.dirty = true; });
$('resetCam').addEventListener('click', () => frameCam(false));
let userDrag = false;
controls.addEventListener('start', () => { userDrag = true; if (S.autoRotate) { S.autoRotate = false; syncUI(); } });
controls.addEventListener('end', () => { userDrag = false; });
$('finding').textContent = Lx(`每個人類細胞裡約 2 公尺長的 DNA 要塞進直徑幾微米的細胞核，第一層包裝就是核小體：${NB} bp 的 DNA 以左手超螺旋纏在 8 條組蛋白（H3、H4、H2A、H2B 各兩條）組成的圓盤上約 1.65 圈。本頁由晶體座標擬合出的超螺旋半徑 ${D.sh.radius} Å、螺距約 26 Å。DNA 不是被永久鎖住——末端會自發地短暫剝離（「呼吸」），讓轉錄因子有機會讀到裡面的序列。`, `Each human cell packs about 2 metres of DNA into a nucleus a few micrometres across, and the first level of packaging is the nucleosome: ${NB} bp of DNA wound about 1.65 turns in a left-handed superhelix around a disc of 8 histones (two each of H3, H4, H2A and H2B). The superhelix radius fitted from the crystal coordinates on this page is ${D.sh.radius} Å, with a pitch of about 26 Å. The DNA is not locked in permanently — its ends spontaneously peel off for a moment (“breathing”), giving transcription factors a chance to read the sequence inside.`);
$('sRad').textContent = `${D.sh.radius} Å`;
$('sCont').textContent = `${contactIdx.length} bp`;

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
    gt.updateGtaoMaterial({ radius: 5, distanceExponent: 1.6, thickness: 3, scale: 1.2, samples: S.quality === 'ultra' ? 20 : 12 });
    gt.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    composer.addPass(gt); composer.addPass(new OutputPass());
  }
  resize();
}
const probe = document.createElement('i'); probe.style.cssText = 'position:absolute;width:0;height:0;color:var(--scene);visibility:hidden'; document.body.appendChild(probe);
function applyTheme() { const c = new THREE.Color(getComputedStyle(probe).color); scene.background = c; scene.fog.color.copy(c); hemi.intensity = c.getHSL({}).l < 0.4 ? 0.6 : 0.85; S.dirty = true; }
new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
let camAnim = null;
function frameCam(instant) {
  const asp = stage.clientWidth / Math.max(1, stage.clientHeight), R = 62;
  const half = Math.min(THREE.MathUtils.degToRad(16), Math.atan(Math.tan(THREE.MathUtils.degToRad(16)) * asp));
  const dist = (R / Math.sin(half)) * (root.userData.zoom || 1);
  const ax = new THREE.Vector3(...D.sh.axis), dy = new THREE.Vector3(...D.sh.dyad);
  const to = ax.clone().multiplyScalar(0.8).add(dy.clone().multiplyScalar(-0.35)).normalize().multiplyScalar(dist);
  if (instant) { camera.position.copy(to); controls.target.set(0, 0, 0); } else camAnim = { t0: performance.now(), from: camera.position.clone(), to };
}
function resize() { const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); if (composer) composer.setSize(w, h); S.dirty = true; }
new ResizeObserver(resize).observe(stage);
let last = performance.now(), needsRender = true, lastFrameU = -1;
const ft = []; let gov = 0;
const v3 = new THREE.Vector3();
function tick(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (S.mode === 'breathe') S.target = 0.12 * (0.5 - 0.5 * Math.cos(now / 1600));
  if (S.mode !== 'manual') S.u += (S.target - S.u) * Math.min(1, dt * (S.mode === 'breathe' ? 6 : 1.4));
  if (Math.abs(S.u - lastFrameU) > 1e-4 || S.dirty) { computeDNA(S.u); updateDNA(); renderPanel(); lastFrameU = S.u; S.dirty = false; needsRender = true; $('uSlider').value = String(Math.round(S.u * 1000)); }
  if (camAnim) { const u = ease(clamp((now - camAnim.t0) / 900, 0, 1)); camera.position.lerpVectors(camAnim.from, camAnim.to, u); if (u >= 1) camAnim = null; needsRender = true; }
  // zoom out smoothly as DNA unwraps
  const want = 1 + clamp(S.u, 0, 1) * 1.9, d0 = camera.position.length();
  if (!camAnim && !userDrag) { const base = d0 / (root.userData.zoom || 1); const nd = base * want; camera.position.multiplyScalar(nd / d0); root.userData.zoom = want; }
  controls.autoRotate = S.autoRotate;
  if (controls.update()) needsRender = true;
  if (needsRender) {
    const d = camera.position.distanceTo(controls.target);
    v3.set(-0.55, 0.75, 0.45).normalize().applyQuaternion(camera.quaternion).multiplyScalar(d * 1.3).add(controls.target); key.position.copy(v3); keyT.position.copy(controls.target);
    v3.set(0.6, -0.2, -1).normalize().applyQuaternion(camera.quaternion).multiplyScalar(d).add(controls.target); rim.position.copy(v3);
    scene.fog.near = d - 60; scene.fog.far = d + 260 * want;
    if (composer) composer.render(); else renderer.render(scene, camera);
    placeLabels(); needsRender = false;
  }
  if (!S.manualQ) {
    ft.push(dt); if (ft.length > 120) ft.shift(); gov += dt;
    if (gov > 4 && ft.length === 120) { const avg = ft.reduce((a, b) => a + b, 0) / 120; if (avg > 0.028 && S.quality !== 'fast') { S.quality = S.quality === 'ultra' ? 'high' : 'fast'; setupPost(); makeAtomMeshes(); buildHistones(); S.dirty = true; syncUI(); toast('為了維持流暢，畫質自動調降一級——可隨時切回'); ft.length = 0; gov = 0; } }
  }
  requestAnimationFrame(tick);
}
function toast(m) { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => (t.hidden = true), 4200); }

setupPost(); applyTheme(); buildHistones(); computeDNA(0); updateDNA(); renderPanel(); frameCam(true); syncUI();
$('loading').hidden = true;
requestAnimationFrame(tick);
window.__nuc = { S, frameCam };
