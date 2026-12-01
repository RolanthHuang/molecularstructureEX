import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ribbonGeometry, mergeGeos } from './ribbon.js';
import { initI18n, t as tx, L as Lx } from './i18n.js';
import DICT from './dict/virus.js';
initI18n(DICT);
import { initFormulas } from './formulas.js'; initFormulas('virus');

const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (u) => u * u * (3 - 2 * u);
const easeOut = (u) => 1 - (1 - u) ** 3;
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const C = (h) => new THREE.Color(h);

const DATA = await (await fetch('virus_data.json')).json();
const INFO = {
  ms2: {
    zh: 'MS2 噬菌體', lat: 'Emesvirus zinderi（大腸桿菌噬菌體 MS2）', pdb: '2MS2', T: 3, host: '大腸桿菌（經 F 菌毛感染）', genome: '單股正義 RNA，3,569 nt', aa: 129,
    storyEn: (n, d) => `${n} identical coat proteins, with no template, snap themselves together into an icosahedron about ${d} nm across. An icosahedron has only 60 equivalent positions; T = 3 lets the same protein take three slightly different conformations — A, B and C — 60 copies each (Caspar–Klug quasi-equivalence): B surrounds the 12 five-fold axes to form pentamers, while A and C alternate around the three-fold axes as hexamer-like rings.`,
    chainName: { A: 'A 構形', B: 'B 構形', C: 'C 構形' },
    story: (n, d) => `${n} 個完全相同的外殼蛋白，沒有任何模板，自己扣成直徑約 ${d} nm 的二十面體。二十面體只有 60 個等價位置；T = 3 讓同一種蛋白以 A、B、C 三種略有不同的構形各占 60 個（Caspar–Klug 準等價）：B 圍在 12 個五次軸上成五聚體，A 與 C 交替圍在三次軸上成類六聚體。`,
  },
  stmv: {
    zh: '衛星菸草嵌紋病毒 STMV', lat: 'Satellite tobacco mosaic virus', pdb: '1A34', T: 1, host: '菸草（需輔助病毒 TMV 才能複製）', genome: '單股 RNA，1,059 nt', aa: 159,
    storyEn: (n, d) => `One of the smallest known virus particles: 60 coat proteins form a T = 1 shell about ${d} nm across. Cut the section open and you can see double-stranded RNA segments lined up along the two-fold symmetry axes on the inside — the genome itself helps build the cage. It cannot replicate on its own and relies on tobacco mosaic virus for help.`,
    chainName: { A: '外殼蛋白', B: 'RNA 股 1', C: 'RNA 股 2' },
    story: (n, d) => `已知最小的病毒顆粒之一：60 個外殼蛋白圍成直徑約 ${d} nm 的 T = 1 外殼。打開剖面可以看到內側的雙股 RNA 片段沿著二次對稱軸排列——基因組本身也參與搭建這個籠子。它自己不會複製，要靠菸草嵌紋病毒幫忙。`,
  },
};

/* ------------------------------------------------------------------ state & renderer */
const mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const S = { v: 'ms2', rep: 'surface', scheme: 'chain', cage: true, rna: true, cut: 1.08, t: 0, playing: true, speed: 1, quality: mobile ? 'high' : 'ultra', manualQ: false, autoRotate: true, focus: 0 };
const stage = $('stage'), canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NeutralToneMapping; renderer.localClippingEnabled = true;
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0, 100, 2000);
const camera = new THREE.PerspectiveCamera(30, 1, 2, 8000);
const controls = new OrbitControls(camera, canvas); controls.enableDamping = true; controls.dampingFactor = 0.08; controls.autoRotateSpeed = 0.45;
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.55;
const hemi = new THREE.HemisphereLight(0xdfeaf5, 0x3a2f2a, 0.6); scene.add(hemi);
const key = new THREE.DirectionalLight(0xfff4e6, 2.3); const keyT = new THREE.Object3D(); scene.add(keyT, key); key.target = keyT;
const rim = new THREE.DirectionalLight(0x9cc9ff, 0.9); scene.add(rim);
const clip = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e5);
const mats = [];
const phys = (o = {}) => { const m = new THREE.MeshPhysicalMaterial({ roughness: 0.36, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.28, clippingPlanes: [clip], ...o }); mats.push(m); return m; };
const surfMat = phys({ vertexColors: true, side: THREE.DoubleSide, sheen: 0.3, sheenRoughness: 0.5 });
const ribMat = phys({ vertexColors: true });
const rnaMat = phys({ vertexColors: true, roughness: 0.3, clearcoat: 0.8 });
const atomMat = phys({ clearcoat: 0.7 });
const cageMat = new THREE.MeshStandardMaterial({ color: 0x7df0ff, emissive: 0x7df0ff, emissiveIntensity: 0.9, roughness: 0.3, transparent: true, opacity: 0.4 });

/* ------------------------------------------------------------------ palettes */
const CHC = { ms2: { A: C('#3b82f6'), B: C('#2fbf71'), C: C('#e5484d') }, stmv: { A: C('#22aec6'), B: C('#f5b83d'), C: C('#f2973a') } };
const RAD = ['#2b3a8c', '#2f6fd8', '#22aec6', '#3bbf8f', '#c9d34a', '#f5b83d', '#f2733a'].map(C);
const SPEC = ['#3a4fc7', '#2f86d8', '#22aec6', '#2fbf8e', '#86c84f', '#e2c23c', '#f2973a', '#e65f3a', '#c93545'].map(C);
const ELC = { C: C('#b7bfc4'), N: C('#3d6be3'), O: C('#e3402e'), S: C('#f3c53a'), P: C('#f29a38') };
const ramp = (P, t, out) => { t = clamp(t, 0, 1) * (P.length - 1); const i = Math.min(P.length - 2, Math.floor(t)); return out.copy(P[i]).lerp(P[i + 1], t - i); };
const tmp = new THREE.Color();

/* ------------------------------------------------------------------ build one virus */
const cache = {};
function build(key) {
  if (cache[key]) return cache[key];
  const d = DATA.find((x) => x.key === key);
  const ops = d.ops.map((o) => new THREE.Matrix4().set(o[0], o[1], o[2], o[3], o[4], o[5], o[6], o[7], o[8], o[9], o[10], o[11], 0, 0, 0, 1));
  // surface
  const sp = new Int16Array(b64(d.surf.pos).buffer), sn = new Int8Array(b64(d.surf.nrm).buffer), sch = b64(d.surf.ch);
  const idxRaw = b64(d.surf.idx), idx = d.surf.nv < 65536 ? new Uint16Array(idxRaw.buffer) : new Uint32Array(idxRaw.buffer);
  const nv = d.surf.nv, pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), rad = new Float32Array(nv);
  for (let i = 0; i < nv * 3; i++) { pos[i] = sp[i] / 20; nor[i] = sn[i] / 127; }
  for (let i = 0; i < nv; i++) rad[i] = Math.hypot(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]);
  const surfGeo = new THREE.BufferGeometry();
  surfGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); surfGeo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  surfGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nv * 3), 3)); surfGeo.setIndex(new THREE.BufferAttribute(idx, 1));
  // atoms
  const ax = new Int16Array(b64(d.atoms.xyz).buffer), ach = b64(d.atoms.ch), na = d.natoms;
  const apos = new Float32Array(na * 3); for (let i = 0; i < na * 3; i++) apos[i] = ax[i] / 20;
  // AU centroid
  const cen = new THREE.Vector3(); for (let i = 0; i < na; i++) cen.x += apos[3 * i] / na, cen.y += apos[3 * i + 1] / na, cen.z += apos[3 * i + 2] / na;
  const cents = ops.map((m) => cen.clone().applyMatrix4(m));
  // assembly order: growth front spreading from one 5-fold vertex
  const start = new THREE.Vector3(...d.axes5[0]);
  const hash = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const order = cents.map((c, k) => ({ k, a: Math.acos(clamp(c.clone().normalize().dot(start), -1, 1)) + hash(k) * 0.25 }))
    .sort((p, q) => p.a - q.a).map((o, r) => ({ ...o, r }));
  const rank = new Int32Array(ops.length); order.forEach((o) => (rank[o.k] = o.r));
  const jit = ops.map((_, k) => new THREE.Vector3(hash(k + 1) - 0.5, hash(k + 2) - 0.5, hash(k + 3) - 0.5).normalize());
  const rax = ops.map((_, k) => new THREE.Vector3(hash(k + 4) - 0.5, hash(k + 5) - 0.5, hash(k + 6) - 0.5).normalize());
  const v = { d, key, ops, surfGeo, rad, sch, apos, ach, na, cen, cents, rank, jit, rax, prot: d.ch.filter((c) => c.type === 'protein'), rna: d.ch.filter((c) => c.type === 'rna') };
  cache[key] = v;
  return v;
}
function chainColor(v, ci, r) {
  const id = v.d.chains[ci];
  if (S.scheme === 'radial') return ramp(RAD, (r - v.d.rmin) / (v.d.rmax - v.d.rmin), tmp);
  if (S.scheme === 'order') return tmp.set(0xf2f4f5);
  return tmp.copy(CHC[v.key][id]);
}
function colorSurface(v) {
  const col = v.surfGeo.attributes.color.array;
  for (let i = 0; i < v.rad.length; i++) { const c = chainColor(v, v.sch[i], v.rad[i]); col[3 * i] = c.r; col[3 * i + 1] = c.g; col[3 * i + 2] = c.b; }
  v.surfGeo.attributes.color.needsUpdate = true;
}
function ribbonGeo(v) {
  const q = QUAL[S.quality];
  const geos = v.prot.map((ch) => {
    const ci = v.d.chains.indexOf(ch.id), n = ch.n, colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const r = Math.hypot(ch.ca[3 * i], ch.ca[3 * i + 1], ch.ca[3 * i + 2]); const c = chainColor(v, ci, r); colors[3 * i] = c.r; colors[3 * i + 1] = c.g; colors[3 * i + 2] = c.b; }
    return ribbonGeometry({ ca: ch.ca, c: ch.c, o: ch.o, ss: ch.ss, colors, sps: q.sps, M: q.prof });
  });
  return mergeGeos(geos);
}
function rnaGeo(v) {
  if (!v.rna.length) return null;
  const parts = [];
  const withColor = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[3 * i] = c.r; a[3 * i + 1] = c.g; a[3 * i + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const BASE = { A: C('#2fbf71'), U: C('#e5484d'), G: C('#f5b83d'), C: C('#3b82f6') };
  for (const ch of v.rna) {
    const ci = v.d.chains.indexOf(ch.id);
    const pts = []; for (let i = 0; i < ch.n; i++) pts.push(new THREE.Vector3(ch.p[3 * i], ch.p[3 * i + 1], ch.p[3 * i + 2]));
    const r0 = pts[0].length();
    parts.push(withColor(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), ch.n * 8, 0.9, 12, false), S.scheme === 'chain' ? CHC[v.key][ch.id].clone() : chainColor(v, ci, r0).clone()));
    for (let i = 0; i < ch.n; i++) {
      const a = new THREE.Vector3(ch.c1[3 * i], ch.c1[3 * i + 1], ch.c1[3 * i + 2]), b = new THREE.Vector3(ch.bc[3 * i], ch.bc[3 * i + 1], ch.bc[3 * i + 2]);
      const dir = b.clone().sub(a), len = dir.length() * 1.7; dir.normalize();
      const nrm = new THREE.Vector3(ch.bn[3 * i], ch.bn[3 * i + 1], ch.bn[3 * i + 2]);
      const side = new THREE.Vector3().crossVectors(nrm, dir).normalize(), up = new THREE.Vector3().crossVectors(dir, side).normalize();
      const g = new THREE.BoxGeometry(len, 2.2, 0.7);
      g.applyMatrix4(new THREE.Matrix4().makeBasis(dir, side, up).setPosition(a.clone().addScaledVector(dir, len / 2)));
      parts.push(withColor(g, BASE[ch.res[i]] || BASE.A));
    }
  }
  return mergeGeometries(parts.map((g) => { g.deleteAttribute('uv'); return g.toNonIndexed(); }));
}

/* ------------------------------------------------------------------ scene objects */
const QUAL = { fast: { pr: 1, ao: false, sps: 6, prof: 10, seg: 10, msaa: 0 }, high: { pr: 1.5, ao: true, sps: 8, prof: 14, seg: 14, msaa: 4 }, ultra: { pr: 2, ao: true, sps: 10, prof: 18, seg: 20, msaa: 4 } };
let V = null, surfI = null, ribI = null, rnaI = null, atomI = null;
const cageG = new THREE.Group(); scene.add(cageG);
function inst(geo, mat, n) { const m = new THREE.InstancedMesh(geo, mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.setColorAt(0, C('#ffffff')); scene.add(m); return m; }
function disposeInst(m) { if (!m) return; scene.remove(m); m.dispose(); }
function loadVirus(key, keepT) {
  V = build(key);
  colorSurface(V);
  disposeInst(surfI); disposeInst(ribI); disposeInst(rnaI); disposeInst(atomI);
  const n = V.ops.length;
  surfI = inst(V.surfGeo, surfMat, n);
  ribI = inst(ribbonGeo(V), ribMat, n);
  const rg = rnaGeo(V); rnaI = rg ? inst(rg, rnaMat, n) : null;
  const q = QUAL[S.quality];
  atomI = new THREE.InstancedMesh(new THREE.SphereGeometry(1, q.seg, Math.round(q.seg * 0.7)), atomMat, V.na);
  atomI.frustumCulled = false; scene.add(atomI);
  V.ops.forEach((_, k) => instColor(k));
  buildCage();
  if (!keepT) S.t = 0;
  applyVis(); poseAll(); colorAtoms(); renderPanel();
  const R = V.d.rmax;
  scene.fog.near = 0; frameCam(true); updateProgress();
}
function instColor(k) {
  const c = S.scheme === 'order' ? ramp(SPEC, V.rank[k] / (V.ops.length - 1), tmp) : tmp.set(0xffffff);
  for (const m of [surfI, ribI, rnaI]) if (m) m.setColorAt(k, c);
}
function colorAtoms() {
  const focusOp = V.ops[S.focus];
  for (let i = 0; i < V.na; i++) {
    const e = V.d.atoms.el[i], ci = V.ach[i];
    if (e === 'C') { const r = Math.hypot(V.apos[3 * i], V.apos[3 * i + 1], V.apos[3 * i + 2]); tmp.copy(chainColor(V, ci, r)).lerp(C('#ffffff'), 0.15); }
    else tmp.copy(ELC[e] || ELC.C);
    atomI.setColorAt(i, tmp);
  }
  atomI.instanceColor.needsUpdate = true;
}
function applyVis() {
  const atomMode = S.rep === 'atoms';
  surfI.visible = S.rep === 'surface' || atomMode; ribI.visible = S.rep === 'cartoon';
  if (rnaI) rnaI.visible = S.rna; atomI.visible = atomMode;
  cageG.visible = S.cage;
  $('rnaBtn').hidden = !rnaI;
}
function buildCage() {
  cageG.clear();
  const Rc = V.d.rmax + 8, ax = V.d.axes5.map((a) => new THREE.Vector3(...a));
  const verts = [...ax, ...ax.map((a) => a.clone().negate())].map((a) => a.multiplyScalar(Rc));
  const cyl = new THREE.CylinderGeometry(0.45, 0.45, 1, 10, 1, true); cyl.translate(0, 0.5, 0);
  const edges = [];
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) if (verts[i].distanceTo(verts[j]) < Rc * 1.1) edges.push([i, j]);
  const em = new THREE.InstancedMesh(cyl, cageMat, edges.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  edges.forEach(([i, j], k) => { const dv = verts[j].clone().sub(verts[i]); const l = dv.length(); q.setFromUnitVectors(up, dv.normalize()); s.set(1, l, 1); m.compose(verts[i], q, s); em.setMatrixAt(k, m); });
  const vm = new THREE.InstancedMesh(new THREE.SphereGeometry(2.4, 20, 14), cageMat, 12);
  verts.forEach((p, k) => { m.makeTranslation(p.x, p.y, p.z); vm.setMatrixAt(k, m); });
  cageG.add(em, vm);
  $('cageNote').textContent = Lx(`${edges.length} 條稜、12 個頂點（五次對稱軸）、20 個面（三次對稱軸）`, `${edges.length} edges, 12 vertices (five-fold axes), 20 faces (three-fold axes)`);
}

/* ------------------------------------------------------------------ assembly pose */
const M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4(), Qa = new THREE.Quaternion(), Va = new THREE.Vector3(), Sa = new THREE.Vector3();
let placed = 0;
function unitMatrix(k, out) {
  const n = V.ops.length, s0 = (V.rank[k] / n) * 0.78, u = clamp((S.t - s0) / 0.22, 0, 1), e = easeOut(u);
  if (u <= 0) return out.makeScale(0, 0, 0);
  const c = V.cents[k], D = V.d.rmax * 1.7;
  Va.copy(c).normalize().multiplyScalar((1 - e) * D).addScaledVector(V.jit[k], (1 - e) * D * 0.35);
  Qa.setFromAxisAngle(V.rax[k], (1 - e) * 2.4);
  const sc = 0.35 + 0.65 * e;
  // out = T(c + disp) * R * S * T(-c) * op
  M1.makeTranslation(-c.x, -c.y, -c.z).premultiply(M2.makeScale(sc, sc, sc)).premultiply(M2.makeRotationFromQuaternion(Qa));
  M1.premultiply(M2.makeTranslation(c.x + Va.x, c.y + Va.y, c.z + Va.z));
  return out.multiplyMatrices(M1, V.ops[k]);
}
const Mk = new THREE.Matrix4(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
function poseAll() {
  const n = V.ops.length; placed = 0;
  for (let k = 0; k < n; k++) {
    unitMatrix(k, Mk);
    const s0 = (V.rank[k] / n) * 0.78; if (S.t >= s0 + 0.22) placed++;
    const hideFocus = S.rep === 'atoms' && k === S.focus;
    surfI.setMatrixAt(k, hideFocus ? ZERO : Mk); ribI.setMatrixAt(k, Mk); if (rnaI) rnaI.setMatrixAt(k, Mk);
    if (k === S.focus && S.rep === 'atoms') poseAtoms(Mk);
  }
  for (const m of [surfI, ribI, rnaI]) if (m) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
}
function poseAtoms(M) {
  const a = V.apos, mm = new THREE.Matrix4();
  const VD = { C: 1.7, N: 1.55, O: 1.52, S: 1.8, P: 1.8 };
  for (let i = 0; i < V.na; i++) {
    const r = VD[V.d.atoms.el[i]] || 1.7;
    mm.makeScale(r, r, r).setPosition(a[3 * i], a[3 * i + 1], a[3 * i + 2]).premultiply(M);
    atomI.setMatrixAt(i, mm);
  }
  atomI.instanceMatrix.needsUpdate = true;
}

/* ------------------------------------------------------------------ post, quality, theme */
let composer = null, gtao = null;
function setupPost() {
  const q = QUAL[S.quality], pr = Math.min(devicePixelRatio || 1, q.pr);
  renderer.setPixelRatio(pr);
  if (composer) { composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); composer = null; }
  if (q.ao) {
    const w = stage.clientWidth, h = stage.clientHeight;
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: q.msaa }));
    composer.setPixelRatio(pr); composer.addPass(new RenderPass(scene, camera));
    gtao = new GTAOPass(scene, camera, w, h);
    gtao.normalMaterial.clippingPlanes = [clip];
    gtao.updateGtaoMaterial({ radius: 6, distanceExponent: 1.5, thickness: 4, scale: 1.25, samples: S.quality === 'ultra' ? 20 : 12 });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    composer.addPass(gtao); composer.addPass(new OutputPass());
  }
  resize();
}
function applyQuality(q, manual) { S.quality = q; if (manual) S.manualQ = true; setupPost(); loadVirus(S.v, true); syncUI(); }
const probe = document.createElement('i'); probe.style.cssText = 'position:absolute;width:0;height:0;color:var(--scene);visibility:hidden'; document.body.appendChild(probe);
let dark = true;
function applyTheme() { const c = new THREE.Color(getComputedStyle(probe).color); scene.background = c; scene.fog.color.copy(c); dark = c.getHSL({}).l < 0.4; hemi.intensity = dark ? 0.6 : 0.85; needsRender = true; }
new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

/* ------------------------------------------------------------------ panels & controls */
const fmt = (x) => x.toLocaleString();
function renderPanel() {
  const I = INFO[S.v], d = V.d, n = V.ops.length * V.prot.length, diam = ((2 * d.rmax) / 10).toFixed(1);
  $('vName').textContent = I.zh; $('vLat').textContent = `${tx(I.lat)} · PDB ${I.pdb}`;
  $('finding').textContent = Lx(I.story(n, diam), I.storyEn(n, diam));
  $('sT').textContent = `T = ${I.T}`; $('sN').textContent = Lx(`${n} 個（${V.ops.length} × ${V.prot.length}）`, `${n} (${V.ops.length} × ${V.prot.length})`);
  $('sAA').textContent = Lx(`${I.aa} 個胺基酸`, `${I.aa} amino acids`); $('sAtoms').textContent = Lx(`${fmt(d.natoms * V.ops.length)} 個重原子`, `${fmt(d.natoms * V.ops.length)} heavy atoms`);
  $('sD').textContent = Lx(`${diam} nm（${(d.rmin / 10).toFixed(1)}–${(d.rmax / 10).toFixed(1)} nm 半徑）`, `${diam} nm (${(d.rmin / 10).toFixed(1)}–${(d.rmax / 10).toFixed(1)} nm radius)`);
  $('sG').textContent = I.genome; $('sH').textContent = I.host;
  const leg = S.scheme === 'chain' ? d.chains.map((c) => `<span><i style="--c:${CHC[S.v][c].getStyle()}"></i>${I.chainName[c]}</span>`).join('')
    : S.scheme === 'radial' ? `<span><i style="--c:${RAD[0].getStyle()}"></i>${Lx('內側', 'inner')} ${(d.rmin / 10).toFixed(1)} nm</span><span><i style="--c:${RAD[6].getStyle()}"></i>${Lx('外側', 'outer')} ${(d.rmax / 10).toFixed(1)} nm</span>`
    : `<span><i style="--c:${SPEC[0].getStyle()}"></i>最先就位</span><span><i style="--c:${SPEC[8].getStyle()}"></i>最後就位</span>`;
  $('legend').innerHTML = leg;
  document.querySelectorAll('#vChips button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === S.v)));
}
function syncUI() {
  const set = (id, val) => document.querySelectorAll(`#${id} button`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === val)));
  set('repChips', S.rep); set('colChips', S.scheme); set('qChips', S.quality);
  $('cageBtn').setAttribute('aria-pressed', String(S.cage)); $('rnaBtn').setAttribute('aria-pressed', String(S.rna)); $('rot').setAttribute('aria-pressed', String(S.autoRotate));
  $('play').dataset.state = S.playing ? 'pause' : 'play'; $('play').setAttribute('aria-label', S.playing ? '暫停組裝' : '播放組裝');
}
function updateProgress() {
  const n = V.ops.length, pc = V.prot.length;
  $('prog').value = String(Math.round(S.t * 1000));
  $('progLbl').textContent = Lx(`已就位 ${placed} / ${n} 個不對稱單元 · ${placed * pc} / ${n * pc} 條蛋白鏈`, `${placed} / ${n} asymmetric units placed · ${placed * pc} / ${n * pc} protein chains`);
}
$('vChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.v = b.dataset.v; S.playing = true; loadVirus(S.v); syncUI(); });
$('repChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const was = S.rep; S.rep = b.dataset.v; if (S.rep === 'atoms') { pickFocus(); zoomFocus(); } else if (was === 'atoms') frameCam(false); applyVis(); poseAll(); syncUI(); needsRender = true; });
function zoomFocus() {
  const c = V.cents[S.focus].clone(), dir = c.clone().normalize();
  const side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
  const to = c.clone().addScaledVector(dir, V.d.rmax * 1.5).addScaledVector(side, V.d.rmax * 0.35);
  camAnim = { t0: performance.now(), from: camera.position.clone(), to, tf: controls.target.clone(), tt: c };
  S.autoRotate = false;
}
$('colChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.scheme = b.dataset.v; colorSurface(V); ribI.geometry.dispose(); ribI.geometry = ribbonGeo(V); if (rnaI) { rnaI.geometry.dispose(); rnaI.geometry = rnaGeo(V); } V.ops.forEach((_, k) => instColor(k)); colorAtoms(); poseAll(); renderPanel(); syncUI(); needsRender = true; });
$('qChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) applyQuality(b.dataset.v, true); });
$('cageBtn').addEventListener('click', () => { S.cage = !S.cage; applyVis(); syncUI(); needsRender = true; });
$('rnaBtn').addEventListener('click', () => { S.rna = !S.rna; applyVis(); syncUI(); needsRender = true; });
$('rot').addEventListener('click', () => { S.autoRotate = !S.autoRotate; syncUI(); });
$('resetCam').addEventListener('click', () => frameCam(false));
$('cut').addEventListener('input', (e) => { S.cut = +e.target.value; needsRender = true; });
$('play').addEventListener('click', () => { if (S.t >= 1) S.t = 0; S.playing = !S.playing; syncUI(); });
$('restart').addEventListener('click', () => { S.t = 0; S.playing = true; syncUI(); });
$('prog').addEventListener('input', (e) => { S.t = +e.target.value / 1000; S.playing = false; poseAll(); updateProgress(); syncUI(); needsRender = true; });
controls.addEventListener('start', () => { if (S.autoRotate) { S.autoRotate = false; syncUI(); } });
function pickFocus() {
  const dirCam = camera.position.clone().sub(controls.target).normalize();
  let best = 0, bd = -2; V.cents.forEach((c, k) => { const dd = c.clone().normalize().dot(dirCam); if (dd > bd) { bd = dd; best = k; } });
  S.focus = best; colorAtoms();
}
let camAnim = null;
function frameCam(instant) {
  const R = V.d.rmax, asp = stage.clientWidth / Math.max(1, stage.clientHeight);
  const f = THREE.MathUtils.degToRad(camera.fov), hf = 2 * Math.atan(Math.tan(f / 2) * asp);
  const dist = (R * 1.25) / Math.sin(Math.min(f, hf) / 2);
  const to = new THREE.Vector3(0.55, 0.32, 1).normalize().multiplyScalar(dist);
  if (instant) { camera.position.copy(to); controls.target.set(0, 0, 0); }
  else camAnim = { t0: performance.now(), from: camera.position.clone(), to, tf: controls.target.clone() };
  needsRender = true;
}

/* ------------------------------------------------------------------ loop */
let needsRender = true, last = performance.now();
function resize() { const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); if (composer) composer.setSize(w, h); needsRender = true; }
new ResizeObserver(resize).observe(stage);
const dirCam = new THREE.Vector3(), v3 = new THREE.Vector3();
const ft = []; let gov = 0;
function tick(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (camAnim) { const u = ease(clamp((now - camAnim.t0) / 900, 0, 1)); camera.position.lerpVectors(camAnim.from, camAnim.to, u); controls.target.lerpVectors(camAnim.tf, camAnim.tt || new THREE.Vector3(), u); if (u >= 1) camAnim = null; needsRender = true; }
  if (S.playing && V) {
    S.t = Math.min(1, S.t + (dt / 16) * S.speed);
    poseAll(); updateProgress(); needsRender = true;
    if (S.t >= 1) { S.playing = false; syncUI(); }
  }
  controls.autoRotate = S.autoRotate;
  if (controls.update()) needsRender = true;
  if (needsRender) {
    dirCam.copy(camera.position).sub(controls.target).normalize();
    clip.normal.copy(dirCam).negate(); clip.constant = S.cut * V.d.rmax;
    const d = camera.position.distanceTo(controls.target), R = V.d.rmax;
    v3.set(-0.55, 0.75, 0.45).normalize().applyQuaternion(camera.quaternion).multiplyScalar(d * 1.3).add(controls.target); key.position.copy(v3); keyT.position.copy(controls.target);
    v3.set(0.6, -0.2, -1).normalize().applyQuaternion(camera.quaternion).multiplyScalar(d).add(controls.target); rim.position.copy(v3);
    scene.fog.near = d - 0.2 * R; scene.fog.far = d + 3.2 * R;
    if (composer) composer.render(); else renderer.render(scene, camera);
    needsRender = false;
  }
  if (!S.manualQ) {
    ft.push(dt); if (ft.length > 120) ft.shift(); gov += dt;
    if (gov > 4 && ft.length === 120) { const avg = ft.reduce((a, b) => a + b, 0) / 120; if (avg > 0.028 && S.quality !== 'fast') { applyQuality(S.quality === 'ultra' ? 'high' : 'fast', false); toast('為了維持流暢，畫質自動調降一級——可隨時切回'); ft.length = 0; gov = 0; } }
  }
  requestAnimationFrame(tick);
}
function toast(m) { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => (t.hidden = true), 4200); }

setupPost(); applyTheme(); loadVirus(S.v); syncUI(); updateProgress();
$('loading').hidden = true;
requestAnimationFrame(tick);
window.__virus = { S, loadVirus, poseAll, applyQuality, frameCam };
