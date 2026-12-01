import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { initI18n, t as tx, L as Lx } from './i18n.js';
import DICT from './dict/dna.js';
initI18n(DICT);
import { initFormulas } from './formulas.js'; initFormulas('dna');

const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (u) => u * u * (3 - 2 * u);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const [D, TP] = await Promise.all([fetch('dna_data.json').then((r) => r.json()), fetch('bdna_tpl.json').then((r) => r.json())]);
const SP = D.species, SPK = SP.map((s) => s.k), BAR = D.barcode;
const spIdx = Object.fromEntries(SPK.map((k, i) => [k, i]));

/* ------------------------------------------------------------------ state */
const mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const S = {
  tab: 'helix', cmp: 'chimp', mode: 'pair', rep: 'cartoon', win: 0, scroll: false, scrollSpeed: 6,
  gen: 'sars2', di: 'CG', map: 'vert', quality: mobile ? 'high' : 'ultra', manualQ: false, autoRotate: true, dirty: true,
};
const C = (h) => new THREE.Color(h);
const BASEC = { A: C('#2fbf71'), T: C('#e5484d'), G: C('#f5b83d'), C: C('#3b82f6') };
const COMP = { A: 'T', T: 'A', G: 'C', C: 'G' };
const DIFF = C('#ff4fd8');
const ELC = { N: C('#4a74e8'), O: C('#e3402e'), P: C('#f29a38'), C: C('#9aa4ab') };

/* ------------------------------------------------------------------ renderer */
const stage = $('stage'), canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0, 60, 400);
const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 4000);
camera.position.set(0, 30, 190);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.autoRotateSpeed = 0.5;
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
scene.environmentIntensity = 0.55;
const hemi = new THREE.HemisphereLight(0xdfeaf5, 0x3a2f2a, 0.6); scene.add(hemi);
const key = new THREE.DirectionalLight(0xfff4e6, 2.2); key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03; key.shadow.radius = 3;
const keyT = new THREE.Object3D(); scene.add(keyT); key.target = keyT; scene.add(key);
const rim = new THREE.DirectionalLight(0x9cc9ff, 0.8); scene.add(rim);
const QUAL = { fast: { pr: 1, ao: false, shadow: false, seg: 12, msaa: 0 }, high: { pr: 1.5, ao: true, shadow: false, seg: 18, msaa: 4 }, ultra: { pr: 2, ao: true, shadow: true, seg: 28, msaa: 4 } };
const mats = [];
const phys = (o = {}) => { const m = new THREE.MeshPhysicalMaterial({ roughness: 0.34, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.25, ...o }); mats.push(m); return m; };

/* ------------------------------------------------------------------ B-DNA builder from 1BNA templates */
const L = 40, BUF = L + 1;
const STEP_S = TP.step.R, STEP_T = TP.step.t;
const frames = []; // {R rows, o}
{
  let R = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], o = [0, 0, 0];
  for (let k = 0; k < BUF + 1; k++) {
    frames.push({ R: R.map((r) => r.slice()), o: o.slice() });
    const RT_t = [0, 1, 2].map((c) => R[0][c] * STEP_T[0] + R[1][c] * STEP_T[1] + R[2][c] * STEP_T[2]);
    o = o.map((v, c) => v + RT_t[c]);
    R = [0, 1, 2].map((i) => [0, 1, 2].map((j) => STEP_S[i][0] * R[0][j] + STEP_S[i][1] * R[1][j] + STEP_S[i][2] * R[2][j]));
  }
}
const toWorldRaw = (k, p) => {
  const { R, o } = frames[k];
  return [0, 1, 2].map((c) => o[c] + R[0][c] * p[0] + R[1][c] * p[1] + R[2][c] * p[2]);
};
// helix axis via PCA of bp origins, then rotate onto +X
const axisQ = new THREE.Quaternion(), axisC = new THREE.Vector3();
let RISE = 3.38, TWIST = 0;
{
  const pts = frames.slice(0, BUF).map((f) => new THREE.Vector3(...f.o));
  const c = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / pts.length);
  const Sm = STEP_S;
  const d = new THREE.Vector3(Sm[1][2] - Sm[2][1], Sm[2][0] - Sm[0][2], Sm[0][1] - Sm[1][0]).normalize();
  if (d.dot(pts[pts.length - 1].clone().sub(pts[0])) < 0) d.negate();
  axisC.copy(c); axisQ.setFromUnitVectors(d, new THREE.Vector3(1, 0, 0));
  RISE = Math.abs(pts[pts.length - 1].clone().sub(pts[0]).dot(d)) / (pts.length - 1);
  const w0 = new THREE.Vector3(...toWorldRaw(0, [0, 1, 0])).sub(new THREE.Vector3(...frames[0].o)).applyQuaternion(axisQ);
  const w1 = new THREE.Vector3(...toWorldRaw(1, [0, 1, 0])).sub(new THREE.Vector3(...frames[1].o)).applyQuaternion(axisQ);
  TWIST = Math.atan2(w0.y * w1.z - w0.z * w1.y, w0.y * w1.y + w0.z * w1.z);
}
const v3 = new THREE.Vector3();
const xOff = ((BUF - 1) / 2) * 3.38;
function worldPos(k, p, out) {
  out.set(...toWorldRaw(k, p)).sub(axisC).applyQuaternion(axisQ); out.x += 0; return out;
}
// precompute per (k, base) atom positions + bonds
const TPL = {};
for (const b of 'ACGT') {
  const at = TP.tpl[b];
  const bonds = [];
  for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) {
    if (at[i].s !== at[j].s) continue;
    const d = Math.hypot(at[i].p[0] - at[j].p[0], at[i].p[1] - at[j].p[1], at[i].p[2] - at[j].p[2]);
    if (d < 1.9) bonds.push(i, j);
  }
  TPL[b] = { at, bonds, idx: Object.fromEntries(at.map((a, i) => [`${a.s}:${a.n}`, i])) };
}
const POSK = {}; // POSK[b][k] = Float32Array(atoms*3)
for (const b of 'ACGT') {
  POSK[b] = [];
  for (let k = 0; k < BUF; k++) {
    const arr = new Float32Array(TPL[b].at.length * 3);
    TPL[b].at.forEach((a, i) => { worldPos(k, a.p, v3); arr[3 * i] = v3.x; arr[3 * i + 1] = v3.y; arr[3 * i + 2] = v3.z; });
    POSK[b].push(arr);
  }
}
const AXX = (() => { const xs = []; for (let k = 0; k < BUF; k++) { worldPos(k, [0, 0, 0], v3); xs.push(v3.x); } return xs; })();
const xMid = 0.5 * (AXX[0] + AXX[L - 1]);
const VDW = { C: 1.7, N: 1.55, O: 1.52, P: 1.8 };

const sphereGeo = () => new THREE.SphereGeometry(1, QUAL[S.quality].seg, Math.round(QUAL[S.quality].seg * 0.66));
const cylGeo = () => { const g = new THREE.CylinderGeometry(1, 1, 1, Math.max(8, QUAL[S.quality].seg >> 1), 1, true); g.translate(0, 0.5, 0); return g; };
const slabGeo = new THREE.BoxGeometry(1, 1, 1);
const ringGeo = new THREE.TorusGeometry(11.5, 0.22, 10, 72);
const atomMat = phys({ clearcoat: 0.7 }), bondMat = phys(), slabMat = phys({ roughness: 0.3, clearcoat: 0.8 }), tubeMat = phys({ color: 0xb9c2c8, roughness: 0.32 });
const ringMat = new THREE.MeshStandardMaterial({ color: DIFF, emissive: DIFF, emissiveIntensity: 0.9, roughness: 0.4, transparent: true, opacity: 0.85 });

function makeInst(geo, mat, n) {
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color()); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
  m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; return m;
}
const M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), SC = new THREE.Vector3(), P4 = new THREE.Vector3(), UPY = new THREE.Vector3(0, 1, 0);
function cylMatrix(a, b, r) {
  v3.subVectors(b, a); const l = v3.length() || 1e-6; Q4.setFromUnitVectors(UPY, v3.multiplyScalar(1 / l));
  SC.set(r, l, r); return M4.compose(a, Q4, SC);
}

class Helix {
  constructor(full) {
    this.full = full; // full-atom capable
    this.g = new THREE.Group(); this.inner = new THREE.Group(); this.g.add(this.inner);
    const maxA = BUF * 42, maxB = BUF * 92;
    this.atoms = full ? makeInst(sphereGeo(), atomMat, maxA) : null;
    this.bonds = full ? makeInst(cylGeo(), bondMat, maxB * 2) : null;
    this.slabs = makeInst(slabGeo, slabMat, BUF * 2);
    this.rings = makeInst(ringGeo, ringMat, BUF); this.rings.castShadow = false;
    this.tubes = [new THREE.Mesh(new THREE.BufferGeometry(), tubeMat), new THREE.Mesh(new THREE.BufferGeometry(), tubeMat)];
    for (const t of this.tubes) { t.castShadow = t.receiveShadow = true; this.inner.add(t); }
    for (const m of [this.atoms, this.bonds, this.slabs, this.rings]) if (m) this.inner.add(m);
    this.seq = ''; this.ref = null; this.anim = new Float32Array(BUF).fill(1);
  }
  set(seq, ref, w0) {
    const prev = this.seq ? this.view : null;
    this.seq = seq; this.ref = ref; this.w0 = w0;
    this.view = Array.from({ length: BUF }, (_, k) => seq[w0 + k] || '-');
    if (prev && this.w0Prev === w0) for (let k = 0; k < BUF; k++) if (prev[k] !== this.view[k]) this.anim[k] = 0;
    this.w0Prev = w0;
    this.build();
  }
  build() {
    const rep = S.rep, view = this.view, refv = this.ref ? Array.from({ length: BUF }, (_, k) => this.ref[this.w0 + k] || '-') : null;
    // backbone tubes through P atoms
    for (let s = 0; s < 2; s++) {
      const pts = [];
      for (let k = 0; k < BUF; k++) {
        const b = view[k] === '-' ? 'A' : view[k];
        const i = TPL[b].idx[`${s}:P`] ?? TPL[b].idx[`${s}:C4'`]; const p = POSK[b][k];
        pts.push(new THREE.Vector3(p[3 * i], p[3 * i + 1], p[3 * i + 2]));
      }
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      this.tubes[s].geometry.dispose();
      this.tubes[s].geometry = new THREE.TubeGeometry(curve, BUF * 8, rep === 'cartoon' ? 0.95 : 0.0001, QUAL[S.quality].seg >> 1 || 8, false);
      this.tubes[s].visible = rep === 'cartoon';
    }
    // base slabs
    let n = 0, r = 0;
    const sl = this.slabs;
    for (let k = 0; k < BUF; k++) {
      const b = view[k];
      const isDiff = refv && b !== refv[k] && b !== '-' && refv[k] !== '-';
      if (isDiff) {
        worldPos(k, [0, 0, 0], P4); M4.makeRotationY(Math.PI / 2).setPosition(P4.x, 0, 0);
        this.rings.setMatrixAt(r, M4); this.rings.setColorAt(r, DIFF); r++;
      }
      if (b === '-' || rep !== 'cartoon') continue;
      const T_ = TPL[b], p = POSK[b][k];
      const sc = ease(clamp(this.anim[k], 0, 1));
      for (let s = 0; s < 2; s++) {
        const c1 = T_.idx[`${s}:C1'`];
        const a = new THREE.Vector3(p[3 * c1], p[3 * c1 + 1], p[3 * c1 + 2]);
        // base centroid of this nucleotide
        const cen = new THREE.Vector3(); let cn = 0;
        T_.at.forEach((at, i) => { if (at.s === s && !/'|^P$|^OP/.test(at.n)) { cen.x += p[3 * i]; cen.y += p[3 * i + 1]; cen.z += p[3 * i + 2]; cn++; } });
        cen.multiplyScalar(1 / cn);
        const mid = new THREE.Vector3(...[0, 1, 2].map((c) => 0.5 * (p[3 * T_.idx[`0:C1'`] + c] + p[3 * T_.idx[`1:C1'`] + c])));
        const end = mid.clone().lerp(a, 0.04);
        const dir = end.clone().sub(a); const len = dir.length(); dir.normalize();
        const nrm = new THREE.Vector3(); worldPos(k + 1 < BUF ? k + 1 : k, [0, 0, 0], v3); worldPos(k, [0, 0, 0], nrm); nrm.subVectors(v3, nrm).normalize();
        if (k + 1 >= BUF) nrm.set(1, 0, 0);
        const side = new THREE.Vector3().crossVectors(nrm, dir).normalize();
        const up = new THREE.Vector3().crossVectors(dir, side).normalize();
        const basis = new THREE.Matrix4().makeBasis(dir, side, up);
        Q4.setFromRotationMatrix(basis);
        const purine = s === 0 ? 'AG'.includes(b) : 'AG'.includes(COMP[b]);
        SC.set(len * sc, (purine ? 2.5 : 1.9) * (0.4 + 0.6 * sc), 0.85);
        P4.copy(a).addScaledVector(dir, len * sc * 0.5);
        M4.compose(P4, Q4, SC); sl.setMatrixAt(n, M4);
        const col = BASEC[s === 0 ? b : COMP[b]].clone();
        if (refv && !isDiff) col.lerp(C('#8a949a'), 0.0);
        sl.setColorAt(n, col); n++;
      }
    }
    sl.count = n; sl.instanceMatrix.needsUpdate = true; if (sl.instanceColor) sl.instanceColor.needsUpdate = true;
    this.rings.count = r; this.rings.instanceMatrix.needsUpdate = true; if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
    if (!this.full) return;
    // atoms & bonds
    const am = this.atoms, bm = this.bonds;
    let na = 0, nb = 0;
    if (rep !== 'cartoon') {
      const ball = rep === 'ballstick';
      const tmp = new THREE.Color();
      for (let k = 0; k < BUF; k++) {
        const b = view[k]; if (b === '-') continue;
        const T_ = TPL[b], p = POSK[b][k];
        const isDiff = refv && b !== refv[k] && refv[k] !== '-';
        const sc = ease(clamp(this.anim[k], 0, 1));
        T_.at.forEach((a, i) => {
          const r_ = (ball ? 0.27 * VDW[a.e] : VDW[a.e]) * (/'|^P$|^OP/.test(a.n) ? 1 : sc);
          M4.makeScale(r_, r_, r_).setPosition(p[3 * i], p[3 * i + 1], p[3 * i + 2]); am.setMatrixAt(na, M4);
          const baseAtom = !/'|^P$|^OP/.test(a.n);
          if (a.e === 'C' && baseAtom) tmp.copy(BASEC[a.s === 0 ? b : COMP[b]]).lerp(C('#ffffff'), 0.1);
          else if (a.e === 'C') tmp.copy(ELC.C); else tmp.copy(ELC[a.e]);
          if (isDiff && baseAtom) tmp.lerp(DIFF, 0.25);
          am.setColorAt(na, tmp); na++;
        });
        if (ball) {
          const bl = T_.bonds;
          const addB = (pa, pb, ca, cb) => {
            const mid = new THREE.Vector3().addVectors(pa, pb).multiplyScalar(0.5);
            bm.setMatrixAt(nb, cylMatrix(pa, mid, 0.16)); bm.setColorAt(nb, ca); nb++;
            bm.setMatrixAt(nb, cylMatrix(pb, mid, 0.16)); bm.setColorAt(nb, cb); nb++;
          };
          const colOf = (i) => { const a = T_.at[i]; const base = !/'|^P$|^OP/.test(a.n); return a.e === 'C' ? (base ? BASEC[a.s === 0 ? b : COMP[b]] : ELC.C) : ELC[a.e]; };
          for (let q = 0; q < bl.length; q += 2) {
            const i = bl[q], j = bl[q + 1];
            addB(new THREE.Vector3(p[3 * i], p[3 * i + 1], p[3 * i + 2]), new THREE.Vector3(p[3 * j], p[3 * j + 1], p[3 * j + 2]), colOf(i), colOf(j));
          }
          // phosphodiester links to next bp
          if (k + 1 < BUF && view[k + 1] !== '-') {
            const b2 = view[k + 1], T2 = TPL[b2], p2 = POSK[b2][k + 1];
            const o3 = T_.idx["0:O3'"], pn = T2.idx['0:P'];
            addB(new THREE.Vector3(p[3 * o3], p[3 * o3 + 1], p[3 * o3 + 2]), new THREE.Vector3(p2[3 * pn], p2[3 * pn + 1], p2[3 * pn + 2]), ELC.O, ELC.P);
            const o3b = T2.idx["1:O3'"], pb = T_.idx['1:P'];
            addB(new THREE.Vector3(p2[3 * o3b], p2[3 * o3b + 1], p2[3 * o3b + 2]), new THREE.Vector3(p[3 * pb], p[3 * pb + 1], p[3 * pb + 2]), ELC.O, ELC.P);
          }
        }
      }
    }
    am.count = na; bm.count = nb;
    am.instanceMatrix.needsUpdate = bm.instanceMatrix.needsUpdate = true;
    if (am.instanceColor) am.instanceColor.needsUpdate = true; if (bm.instanceColor) bm.instanceColor.needsUpdate = true;
  }
  scroll(f) { this.inner.rotation.x = -f * TWIST; this.inner.position.x = -f * RISE - xMid; }
}

const helixRoot = new THREE.Group(); scene.add(helixRoot);
const pair = [new Helix(true), new Helix(true)];
pair[0].g.position.y = 13; pair[1].g.position.y = -13;
pair.forEach((h) => helixRoot.add(h.g));
// approximate divergence times from the human lineage (Mya, TimeTree-style median estimates)
const MYA = { human: 0, chimp: 6.4, orangutan: 15.2, mouse: 87, cow: 94, mammoth: 99, chicken: 319, alligator: 319, frog: 352, zebrafish: 429, shark: 465, fly: 694, worm: 694 };
const order = [...SPK].sort((a, b) => MYA[a] - MYA[b]);
const stack = order.map(() => new Helix(false));
const stackGap = 25;
stack.forEach((h, i) => { h.g.position.y = ((order.length - 1) / 2 - i) * stackGap; helixRoot.add(h.g); });

function refreshHelices() {
  const w0 = Math.floor(S.win);
  if (S.mode === 'pair') {
    pair[0].set(BAR.seqs.human, null, w0);
    pair[1].set(BAR.seqs[S.cmp], BAR.seqs.human, w0);
  } else {
    stack.forEach((h, i) => h.set(BAR.seqs[order[i]], order[i] === 'human' ? null : BAR.seqs.human, w0));
  }
  pair.forEach((h) => (h.g.visible = S.mode === 'pair'));
  stack.forEach((h) => (h.g.visible = S.mode === 'stack'));
}

/* ------------------------------------------------------------------ chaos-game tetrahedron */
const cgrRoot = new THREE.Group(); scene.add(cgrRoot);
const TV = { A: [1, 1, 1], C: [-1, -1, 1], G: [-1, 1, -1], T: [1, -1, -1] }.valueOf();
const TS = 34;
for (const k in TV) TV[k] = TV[k].map((v) => v * TS);
const NPT = 160000;
const cgrGeo = new THREE.BufferGeometry();
const cgrFrom = new Float32Array(NPT * 3), cgrTo = new Float32Array(NPT * 3), cgrPos = new Float32Array(NPT * 3);
const cgrColA = new Float32Array(NPT * 3), cgrColB = new Float32Array(NPT * 3), cgrCol = new Float32Array(NPT * 3);
const cgrAlA = new Float32Array(NPT), cgrAlB = new Float32Array(NPT), cgrAl = new Float32Array(NPT);
cgrGeo.setAttribute('position', new THREE.BufferAttribute(cgrPos, 3).setUsage(THREE.DynamicDrawUsage));
cgrGeo.setAttribute('color', new THREE.BufferAttribute(cgrCol, 3).setUsage(THREE.DynamicDrawUsage));
cgrGeo.setAttribute('alpha', new THREE.BufferAttribute(cgrAl, 1).setUsage(THREE.DynamicDrawUsage));
const cgrMat = new THREE.ShaderMaterial({
  uniforms: { uSize: { value: 1.6 }, uScale: { value: 600 }, uGain: { value: 1 } },
  vertexShader: `attribute float alpha; varying vec3 vC; varying float vA; uniform float uSize; uniform float uScale;
    void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = uSize * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `varying vec3 vC; varying float vA; uniform float uGain;
    void main(){ vec2 d = gl_PointCoord - 0.5; float r2 = dot(d,d); if (r2 > 0.25) discard; float a = exp(-r2*14.0) * vA * uGain; gl_FragColor = vec4(vC * a, a); }`,
  vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
});
const cgrPts = new THREE.Points(cgrGeo, cgrMat); cgrPts.frustumCulled = false; cgrRoot.add(cgrPts);
{ // tetra edges
  const V = Object.values(TV), seg = [];
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) seg.push(...V[i], ...V[j]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
  cgrRoot.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x8fa2ab, transparent: true, opacity: 0.45 })));
}
const subGeo = new THREE.BufferGeometry(); subGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(36), 3));
const subLines = new THREE.LineSegments(subGeo, new THREE.LineBasicMaterial({ color: DIFF, transparent: true, opacity: 0.95 }));
cgrRoot.add(subLines);
const cornerSph = {};
for (const b of 'ACGT') { const m = new THREE.Mesh(new THREE.SphereGeometry(1.3, 24, 16), new THREE.MeshStandardMaterial({ color: BASEC[b], emissive: BASEC[b], emissiveIntensity: 0.6 })); m.position.set(...TV[b]); cgrRoot.add(m); cornerSph[b] = m; }
const GEN = D.genomes, genIdx = Object.fromEntries(GEN.map((g, i) => [g.k, i]));
function cgrCompute(seq, posOut, colOut, alOut) {
  let x = 0, y = 0, z = 0, n = 0;
  const N = Math.min(seq.length, NPT + 12);
  let prev = 'A';
  for (let i = 0; i < N; i++) {
    const b = seq[i], v = TV[b]; if (!v) continue;
    x = 0.5 * (x + v[0]); y = 0.5 * (y + v[1]); z = 0.5 * (z + v[2]);
    if (i >= 12 && n < NPT) {
      posOut[3 * n] = x; posOut[3 * n + 1] = y; posOut[3 * n + 2] = z;
      const c = BASEC[b], c2 = BASEC[prev];
      colOut[3 * n] = c.r * 0.72 + c2.r * 0.28; colOut[3 * n + 1] = c.g * 0.72 + c2.g * 0.28; colOut[3 * n + 2] = c.b * 0.72 + c2.b * 0.28;
      n++;
    }
    prev = b;
  }
  for (let i = n; i < NPT; i++) { const j = i % n; posOut[3 * i] = posOut[3 * j]; posOut[3 * i + 1] = posOut[3 * j + 1]; posOut[3 * i + 2] = posOut[3 * j + 2]; colOut[3 * i] = colOut[3 * j]; colOut[3 * i + 1] = colOut[3 * j + 1]; colOut[3 * i + 2] = colOut[3 * j + 2]; }
  const a = clamp(Math.sqrt(30000 / n), 0.35, 1.6);
  for (let i = 0; i < NPT; i++) alOut[i] = i < n ? a : 0;
  return n;
}
let cgrT0 = -1, cgrN = 0;
function setGenome(k, instant) {
  cgrFrom.set(cgrPos); cgrColA.set(cgrCol); cgrAlA.set(cgrAl);
  cgrN = cgrCompute(GEN[genIdx[k]].seq, cgrTo, cgrColB, cgrAlB);
  cgrT0 = instant ? -2 : performance.now();
  if (instant) { cgrPos.set(cgrTo); cgrCol.set(cgrColB); cgrAl.set(cgrAlB); flagCgr(); }
  setSub();
}
function flagCgr() { for (const a of ['position', 'color', 'alpha']) cgrGeo.attributes[a].needsUpdate = true; }
function stepCgr(now) {
  if (cgrT0 < 0) return false;
  const u = ease(clamp((now - cgrT0) / 1400, 0, 1));
  for (let i = 0; i < NPT * 3; i++) { cgrPos[i] = lerp(cgrFrom[i], cgrTo[i], u); cgrCol[i] = lerp(cgrColA[i], cgrColB[i], u); }
  for (let i = 0; i < NPT; i++) cgrAl[i] = lerp(cgrAlA[i], cgrAlB[i], u);
  flagCgr();
  if (u >= 1) cgrT0 = -1;
  return true;
}
function setSub() {
  const X = S.di[0], Y = S.di[1];
  const V = Object.values(TV).map((v) => v.map((c, i) => TV[Y][i] / 2 + TV[X][i] / 4 + c / 4));
  const seg = []; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) seg.push(...V[i], ...V[j]);
  subGeo.attributes.position.array.set(seg); subGeo.attributes.position.needsUpdate = true;
}
function diRatio(seq, di) {
  let c1 = 0, c2 = 0, d = 0; const n = seq.length;
  for (let i = 0; i < n; i++) { const b = seq[i]; if (b === di[0]) c1++; if (b === di[1]) c2++; if (b === di[0] && seq[i + 1] === di[1]) d++; }
  return (d / (n - 1)) / ((c1 / n) * (c2 / n));
}

/* ------------------------------------------------------------------ k-mer species map */
const mapRoot = new THREE.Group(); scene.add(mapRoot);
const CLS_COL = ['#e5484d', '#f5b83d', '#8bc34a', '#22aec6', '#3b82f6', '#a66bff'].map(C);
const GEN_COL = ['#e5484d', '#f2973a', '#f5d33d', '#8bc34a', '#2fbf71', '#22aec6', '#3b82f6', '#a66bff'].map(C);
const dotMat = phys({ roughness: 0.28, clearcoat: 0.9 });
const dots = makeInst(new THREE.SphereGeometry(1, 24, 16), dotMat, 400); mapRoot.add(dots);
const namedMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.3 });
const namedDots = makeInst(new THREE.SphereGeometry(1, 28, 18), namedMat, 20); mapRoot.add(namedDots);
const axesG = new THREE.Group(); mapRoot.add(axesG);
let mapPts = [], mapScale = 1, mapNamed = [];
function setMap() {
  const M = S.map === 'vert' ? D.mapV : D.mapK;
  const P = M.pts; let mx = 0; for (const p of P) mx = Math.max(mx, Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2]));
  mapScale = 32 / mx;
  mapPts = P.map((p, i) => ({ p: new THREE.Vector3(p[0], p[1], p[2]).multiplyScalar(mapScale), y: M.y[i], name: S.map === 'vert' ? M.names[i] : `${tx(GEN[M.y[i]].zh)} · ${Lx('2 kb 片段', '2 kb fragment')}` }));
  dots.count = mapPts.length;
  mapPts.forEach((d, i) => { M4.makeScale(0.75, 0.75, 0.75).setPosition(d.p); dots.setMatrixAt(i, M4); dots.setColorAt(i, (S.map === 'vert' ? CLS_COL : GEN_COL)[d.y]); });
  dots.instanceMatrix.needsUpdate = true; dots.instanceColor.needsUpdate = true;
  mapNamed = S.map === 'vert' ? M.named.map((n) => ({ ...n, v: new THREE.Vector3(...n.p).multiplyScalar(mapScale) })) : [];
  namedDots.count = mapNamed.length;
  mapNamed.forEach((n, i) => { M4.makeScale(1.25, 1.25, 1.25).setPosition(n.v); namedDots.setMatrixAt(i, M4); namedDots.setColorAt(i, C('#ffffff')); });
  namedDots.instanceMatrix.needsUpdate = true; if (namedDots.instanceColor) namedDots.instanceColor.needsUpdate = true;
  axesG.clear();
  const seg = [-40, 0, 0, 40, 0, 0, 0, -40, 0, 0, 40, 0, 0, 0, -40, 0, 0, 40];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
  axesG.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x8fa2ab, transparent: true, opacity: 0.35 })));
  renderMapPanel();
}

/* ------------------------------------------------------------------ labels overlay */
const labelsEl = $('labels');
function placeLabels() {
  const items = [];
  if (S.tab === 'helix') {
    const left = new THREE.Vector3();
    if (S.mode === 'pair') {
      items.push([pair[0].g, Lx('人類', 'Human'), 'ref']); items.push([pair[1].g, tx(SP[spIdx[S.cmp]].zh), 'cmp']);
    } else stack.forEach((h, i) => items.push([h.g, SP[spIdx[order[i]]].zh, order[i] === 'human' ? 'ref' : '']));
    labelsEl.innerHTML = items.map(([g, t, c]) => {
      left.set(AXX[0] - xMid + 2, g.position.y + (S.mode === 'pair' ? 13 : 0), 0).applyMatrix4(helixRoot.matrixWorld).project(camera);
      const x = (left.x * 0.5 + 0.5) * stage.clientWidth, y = (-left.y * 0.5 + 0.5) * stage.clientHeight;
      const tr = S.mode === 'pair' ? 'translate(0,-100%)' : 'translate(-100%,-50%)';
      return `<span class="lbl ${c}" style="transform:translate(${Math.max(4, x).toFixed(0)}px,${y.toFixed(0)}px) ${tr}">${esc(t)}</span>`;
    }).join('');
  } else if (S.tab === 'cgr') {
    labelsEl.innerHTML = 'ACGT'.split('').map((b) => {
      v3.set(...TV[b]).multiplyScalar(1.12).applyMatrix4(cgrRoot.matrixWorld).project(camera);
      const x = (v3.x * 0.5 + 0.5) * stage.clientWidth, y = (-v3.y * 0.5 + 0.5) * stage.clientHeight;
      return `<span class="lbl base" style="--c:${BASEC[b].getStyle()};transform:translate(${x.toFixed(0)}px,${y.toFixed(0)}px) translate(-50%,-50%)">${b}</span>`;
    }).join('');
  } else {
    labelsEl.innerHTML = mapNamed.map((n) => {
      v3.copy(n.v).applyMatrix4(mapRoot.matrixWorld).project(camera);
      if (v3.z > 1) return '';
      const x = (v3.x * 0.5 + 0.5) * stage.clientWidth, y = (-v3.y * 0.5 + 0.5) * stage.clientHeight;
      return `<span class="lbl tag" style="transform:translate(${x.toFixed(0)}px,${y.toFixed(0)}px) translate(10px,-50%)">${esc(n.zh)}</span>`;
    }).join('');
  }
}

/* ------------------------------------------------------------------ post & quality */
let composer = null;
function setupPost() {
  const q = QUAL[S.quality], pr = Math.min(devicePixelRatio || 1, q.pr);
  renderer.setPixelRatio(pr);
  renderer.shadowMap.enabled = q.shadow; key.castShadow = q.shadow;
  mats.forEach((m) => (m.needsUpdate = true));
  if (composer) { composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); composer = null; }
  if (q.ao) {
    const w = stage.clientWidth, h = stage.clientHeight;
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: q.msaa }));
    composer.setPixelRatio(pr);
    composer.addPass(new RenderPass(scene, camera));
    const gt = new GTAOPass(scene, camera, w, h);
    gt.updateGtaoMaterial({ radius: 4, distanceExponent: 1.6, thickness: 2.4, scale: 1.2, samples: S.quality === 'ultra' ? 24 : 16 });
    gt.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    composer.addPass(gt); composer.addPass(new OutputPass());
  }
  resize();
}
function applyQuality(q, manual) {
  S.quality = q; if (manual) S.manualQ = true;
  // rebuild instanced geometries at new tessellation
  for (const h of pair) { h.atoms.geometry.dispose(); h.atoms.geometry = sphereGeo(); h.bonds.geometry.dispose(); h.bonds.geometry = cylGeo(); }
  setupPost(); refreshHelices(); syncUI();
}

/* ------------------------------------------------------------------ theme */
const probe = document.createElement('i'); probe.style.cssText = 'position:absolute;width:0;height:0;color:var(--scene);visibility:hidden'; document.body.appendChild(probe);
let dark = true;
function applyTheme() {
  const c = new THREE.Color(getComputedStyle(probe).color);
  scene.background = c; scene.fog.color.copy(c); dark = c.getHSL({}).l < 0.4;
  cgrMat.blending = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
  cgrMat.uniforms.uGain.value = dark ? 1 : 0.9; cgrMat.needsUpdate = true;
  hemi.intensity = dark ? 0.6 : 0.85; needsRender = true; renderPanels();
}
new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

/* ------------------------------------------------------------------ panels */
const dpr = () => Math.min(2, devicePixelRatio || 1);
function fit(cv) { const r = cv.getBoundingClientRect(), w = Math.max(1, Math.round(r.width * dpr())), h = Math.max(1, Math.round(r.height * dpr())); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } return [w, h]; }
const ink = (a) => (dark ? `rgba(226,234,237,${a})` : `rgba(19,33,42,${a})`);
const pct = (x, d = 1) => `${(x * 100).toFixed(d)}%`;

function drawAlign() {
  const cv = $('align'), [W, H] = fit(cv), g = cv.getContext('2d');
  g.clearRect(0, 0, W, H);
  const rows = order, n = rows.length, rh = H / n, cw = W / BAR.len, ref = BAR.seqs.human;
  rows.forEach((k, r) => {
    const s = BAR.seqs[k];
    for (let i = 0; i < BAR.len; i++) {
      const b = s[i];
      if (k === 'human') { g.fillStyle = BASEC[b] ? BASEC[b].getStyle() : ink(0.1); g.globalAlpha = 0.55; }
      else if (b === '-') { g.fillStyle = ink(0.25); g.globalAlpha = 1; }
      else if (b !== ref[i]) { g.fillStyle = BASEC[b].getStyle(); g.globalAlpha = 1; }
      else { g.fillStyle = ink(0.08); g.globalAlpha = 1; }
      g.fillRect(i * cw, r * rh + 1, Math.max(1, cw), rh - 2);
    }
    if (k === S.cmp && S.mode === 'pair') { g.globalAlpha = 1; g.strokeStyle = DIFF.getStyle(); g.lineWidth = 1.5 * dpr(); g.strokeRect(0.75, r * rh + 0.75, W - 1.5, rh - 1.5); }
  });
  g.globalAlpha = 1;
  const x0 = Math.floor(S.win) * cw;
  g.fillStyle = 'rgba(255,79,216,.14)'; g.fillRect(x0, 0, L * cw, H);
  g.strokeStyle = DIFF.getStyle(); g.lineWidth = 2 * dpr(); g.strokeRect(x0, 1, L * cw, H - 2);
  $('alignRows').innerHTML = rows.map((k) => `<span${k === S.cmp ? ' class="on"' : ''}>${esc(tx(SP[spIdx[k]].zh).replace(/（已滅絕）| \(extinct\)/, '†'))}</span>`).join('');
  $('winLbl').textContent = Lx(`COX1 第 ${BAR.start + Math.floor(S.win)}–${BAR.start + Math.floor(S.win) + L - 1} 位（條碼區 ${Math.floor(S.win) + 1}–${Math.floor(S.win) + L} / ${BAR.len}）`, `COX1 positions ${BAR.start + Math.floor(S.win)}–${BAR.start + Math.floor(S.win) + L - 1} (barcode region ${Math.floor(S.win) + 1}–${Math.floor(S.win) + L} / ${BAR.len})`);
}
function drawDiv() {
  const svg = $('tree'), W = svg.clientWidth || 270, H = svg.clientHeight || 230;
  const L0 = 34, R0 = 8, T0 = 10, B0 = 28, w = W - L0 - R0, h = H - T0 - B0;
  const X = (m) => L0 + (Math.log10(Math.max(m, 4)) - Math.log10(4)) / (Math.log10(900) - Math.log10(4)) * w;
  const Y = (v) => T0 + (1 - (v - 0.5) / 0.5) * h;
  let o = '';
  for (const v of [0.5, 0.6, 0.7, 0.8, 0.9, 1]) o += `<path class="grid" d="M${L0} ${Y(v)}H${W - R0}"/><text class="ax" x="${L0 - 5}" y="${Y(v) + 4}" text-anchor="end">${Math.round(v * 100)}</text>`;
  for (const m of [10, 100, 500]) o += `<text class="ax" x="${X(m)}" y="${H - 12}" text-anchor="middle">${m}</text>`;
  o += `<text class="ax" x="${L0 + w / 2}" y="${H}" text-anchor="middle">與人類分歧（百萬年前，對數軸）</text>`;
  const ks = SPK.filter((k) => k !== 'human');
  for (const [series, cls] of [['nt', 'nt'], ['aa', 'aa']]) {
    const pts = ks.map((k) => [X(MYA[k]), Y(series === 'nt' ? 1 - D.dist[0][spIdx[k]] : D.aaid[0][spIdx[k]]), k]);
    for (const [x, y, k] of pts) o += `<circle class="${cls}${k === S.cmp ? ' on' : ''}" cx="${x}" cy="${y}" r="${k === S.cmp ? 5.5 : 3.6}"><title>${Lx(`${esc(SP[spIdx[k]].zh)}：${series === 'nt' ? '核苷酸' : '胺基酸'}相同 ${pct(series === 'nt' ? 1 - D.dist[0][spIdx[k]] : D.aaid[0][spIdx[k]])}，約 ${MYA[k]} 百萬年前分歧`, `${esc(tx(SP[spIdx[k]].zh))}: ${series === 'nt' ? 'nucleotide' : 'amino-acid'} identity ${pct(series === 'nt' ? 1 - D.dist[0][spIdx[k]] : D.aaid[0][spIdx[k]])}, diverged ~${MYA[k]} million years ago`)}</title></circle>`;
  }
  const k = S.cmp, x = X(MYA[k]), y = Y(1 - D.dist[0][spIdx[k]]);
  o += `<text class="lab" x="${Math.min(x, W - 60)}" y="${y + 18}" text-anchor="middle">${esc(tx(SP[spIdx[k]].zh).replace(/（已滅絕）| \(extinct\)/, ''))}</text>`;
  svg.innerHTML = o;
}
function drawTree() {
  const svg = $('tree'), W = svg.clientWidth || 260, H = svg.clientHeight || 260;
  const leaves = []; let maxD = 0;
  (function walk(n, d) { n._d = d + n.b; maxD = Math.max(maxD, n._d); if (n.n) leaves.push(n); else n.c.forEach((c) => walk(c, n._d)); })(D.tree, 0);
  const lh = (H - 16) / leaves.length; leaves.forEach((l, i) => (l._y = 8 + (i + 0.5) * lh));
  (function y(n) { if (!n.n) { n.c.forEach(y); n._y = n.c.reduce((a, c) => a + c._y, 0) / n.c.length; } })(D.tree);
  const xs = (d) => 6 + (d / maxD) * (W - 112);
  let out = '';
  (function draw(n, pd) {
    const x1 = xs(pd), x2 = xs(n._d);
    out += `<path d="M${x1} ${n._y}H${x2}" />`;
    if (n.n) {
      const on = n.n === S.cmp, ref = n.n === 'human';
      out += `<text x="${x2 + 5}" y="${n._y + 4}" class="${on ? 'on' : ref ? 'ref' : ''}">${esc(SP[spIdx[n.n]].zh)}</text>`;
    } else {
      out += `<path d="M${x2} ${Math.min(...n.c.map((c) => c._y))}V${Math.max(...n.c.map((c) => c._y))}" />`;
      n.c.forEach((c) => draw(c, n._d));
    }
  })(D.tree, 0);
  svg.innerHTML = out;
}
function renderHelixPanel() {
  const i = spIdx[S.cmp], ntid = 1 - D.dist[0][i], aaid = D.aaid[0][i], cp = D.codonpos[S.cmp];
  const diffs = cp[0] + cp[1] + cp[2], naa = BAR.aa.human.length, aad = Math.round((1 - aaid) * naa);
  $('spChips').innerHTML = SPK.filter((k) => k !== 'human').map((k) => `<button type="button" data-v="${k}" aria-pressed="${k === S.cmp}"><span>${esc(SP[spIdx[k]].zh)}</span><small>${pct(1 - D.dist[0][spIdx[k]], 0)}</small></button>`).join('');
  $('cmpName').textContent = `${SP[i].zh}（${SP[i].lat}）`;
  $('ntId').textContent = pct(ntid); $('aaId').textContent = pct(aaid);
  $('nDiff').textContent = `${diffs} / ${BAR.len - BAR.seqs[S.cmp].split('').filter((c) => c === '-').length}`;
  $('cp').innerHTML = cp.map((c, j) => `<div><span>${Lx(`第 ${j + 1} 位`, `Position ${j + 1}`)}</span><b style="width:${diffs ? (c / diffs) * 100 : 0}%"></b><em>${c}</em></div>`).join('');
  $('finding').innerHTML = S.mode === 'pair'
    ? Lx(`人類 vs ${esc(SP[i].zh)}：658 bp 條碼中 <b>${diffs}</b> 處不同（相同 ${pct(ntid)}），轉譯成 ${naa} 個胺基酸卻只差 <b>${aad}</b> 個（${pct(aaid)}）。差異有 ${pct(cp[2] / Math.max(1, diffs), 0)} 落在密碼子第 3 位——大多是不改變胺基酸的「同義突變」。雙螺旋的形狀完全一樣，變的只是鹼基。`, `Human vs ${esc(tx(SP[i].zh))}: <b>${diffs}</b> of 658 barcode positions differ (${pct(ntid)} identical), yet translated into ${naa} amino acids they differ in only <b>${aad}</b> (${pct(aaid)} identical). ${pct(cp[2] / Math.max(1, diffs), 0)} of the differences fall on codon position 3 — mostly synonymous mutations that don't change the amino acid. The double helix has exactly the same shape; only the bases change.`)
    : Lx(`13 個物種疊在一起：越往下離人類越遠，粉紅環（與人類不同的鹼基對）越密。螺旋幾何沒有一個物種不同——差異全在序列上。`, `13 species stacked: the further down, the more distant from human, and the denser the pink rings (base pairs that differ from human). The helix geometry is identical in every species — all the differences are in the sequence.`);
  drawDiv(); drawAlign();
}
function renderCgrPanel() {
  const g = GEN[genIdx[S.gen]];
  $('genChips').innerHTML = GEN.map((x) => `<button type="button" data-v="${x.k}" aria-pressed="${x.k === S.gen}">${esc(x.zh)}</button>`).join('');
  $('gName').textContent = `${g.zh}（${g.lat}）`; $('gGrp').textContent = g.grp;
  $('gLen').textContent = `${g.full.toLocaleString()} bp${g.full > g.seq.length ? Lx(`（取前 ${g.seq.length.toLocaleString()}）`, ` (first ${g.seq.length.toLocaleString()})`) : ''}`;
  $('gGC').textContent = pct(g.gc); $('gSkew').textContent = g.gcskew.toFixed(2);
  const r = diRatio(g.seq, S.di);
  $('gDi').textContent = `${S.di} ${Lx('觀測/預期', 'observed/expected')} = ${r.toFixed(2)}`;
  $('diChips').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === S.di)));
  const word = r < 0.6 ? Lx('明顯偏少——對應的小四面體幾乎是空的', 'strongly depleted — the matching sub-tetrahedra are nearly empty') : r < 0.85 ? Lx('偏少，小四面體比較稀疏', 'depleted — the sub-tetrahedra are sparser') : r > 1.2 ? Lx('偏多，小四面體比較密', 'enriched — the sub-tetrahedra are denser') : Lx('接近隨機預期', 'close to random expectation');
  $('finding').innerHTML = Lx(`每一點代表「讀到這裡為止的序列」：最後一個鹼基決定落在哪個角，倒數第二個決定再往哪個小角落……所以每個 k-mer 都有自己的區域，基因組的偏好就畫成碎形。<b>${esc(g.zh)}</b> 的 <b>${S.di}</b> 是隨機預期的 ${r.toFixed(2)} 倍（${word}；粉紅框）。`, `Each point stands for “the sequence read up to here”: the last base picks the corner, the one before it picks the sub-corner, and so on… so every k-mer has its own region, and a genome's preferences are drawn as a fractal. <b>${esc(tx(g.zh))}</b> has <b>${S.di}</b> at ${r.toFixed(2)}× the random expectation (${word}; pink box).`);
  drawThumbs();
}
const thumbCache = {};
function drawThumbs() {
  const wrap = $('thumbs');
  if (!wrap.children.length) wrap.innerHTML = GEN.map((x) => `<button type="button" data-v="${x.k}"><canvas></canvas><span>${esc(x.zh)}</span></button>`).join('');
  [...wrap.children].forEach((btn) => {
    const k = btn.dataset.v, cv = btn.querySelector('canvas');
    btn.setAttribute('aria-pressed', String(k === S.gen));
    const N = 96;
    if (!thumbCache[k]) {
      const seq = GEN[genIdx[k]].seq, cnt = new Float32Array(N * N); let x = 0.5, y = 0.5;
      const corner = { A: [0, 0], C: [0, 1], G: [1, 1], T: [1, 0] };
      for (let i = 0; i < seq.length; i++) { const c = corner[seq[i]]; if (!c) continue; x = 0.5 * (x + c[0]); y = 0.5 * (y + c[1]); if (i > 8) cnt[(N - 1 - Math.min(N - 1, Math.floor(y * N))) * N + Math.min(N - 1, Math.floor(x * N))]++; }
      let mx = 0; for (const v of cnt) mx = Math.max(mx, v);
      thumbCache[k] = { cnt, mx };
    }
    cv.width = N; cv.height = N;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(N, N), { cnt, mx } = thumbCache[k];
    const base = dark ? [226, 234, 237] : [19, 33, 42];
    for (let i = 0; i < N * N; i++) { const v = Math.log1p(cnt[i]) / Math.log1p(mx); img.data[4 * i] = base[0]; img.data[4 * i + 1] = base[1]; img.data[4 * i + 2] = base[2]; img.data[4 * i + 3] = Math.round(255 * Math.pow(v, 0.9)); }
    ctx.putImageData(img, 0, 0);
  });
}
function renderMapPanel() {
  const vert = S.map === 'vert', M = vert ? D.mapV : D.mapK, labels = vert ? M.cls : GEN.map((g) => g.zh), cols = vert ? CLS_COL : GEN_COL;
  $('mapChips').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === S.map)));
  $('acc').textContent = pct(M.acc);
  $('accSub').textContent = vert ? Lx(`五折交叉驗證・羅吉斯迴歸（1-NN 為 ${pct(M.acc1nn)}）・全猜最大類別只有 ${pct(M.base)}`, `Five-fold cross-validation · logistic regression (1-NN: ${pct(M.acc1nn)}) · always guessing the biggest class gives only ${pct(M.base)}`) : Lx(`五折交叉驗證・5-NN・${M.y.length} 個 2 kb 片段`, `Five-fold cross-validation · 5-NN · ${M.y.length} fragments of 2 kb`);
  $('legend2').innerHTML = labels.map((l, i) => `<span><i style="--c:${cols[i].getStyle()}"></i>${esc(l)}</span>`).join('');
  $('pcv').textContent = `${Lx('主成分解釋變異：', 'Variance explained by PCs: ')}${M.var.map((v) => pct(v, 0)).join(' / ')}`;
  const cv = $('cm'), [W, H] = fit(cv), g = cv.getContext('2d'); g.clearRect(0, 0, W, H);
  const n = labels.length, m = 30 * dpr(), cs = (Math.min(W, H) - m) / n;
  const short = vert ? Lx(['哺乳', '鳥', '爬行', '兩生', '硬骨', '軟骨'], ['Mamm', 'Bird', 'Rept', 'Amph', 'Bony', 'Cart']) : Lx(['人粒', '蠅粒', '蟲粒', '酵母', '菸草', '大腸', 'λ', '新冠'], ['Hs mt', 'Fly mt', 'Wrm mt', 'Yeast', 'Tobac', 'E.coli', 'λ', 'CoV-2']);
  g.fillStyle = ink(0.7); g.font = `${10.5 * dpr()}px "IBM Plex Sans","Noto Sans TC", system-ui`; g.textBaseline = 'middle';
  short.forEach((t, i) => { g.textAlign = 'right'; g.fillText(t, m - 4 * dpr(), m + (i + 0.5) * cs); g.textAlign = 'center'; g.fillText(t, m + (i + 0.5) * cs, m * 0.5); });
  M.cm.forEach((row, i) => { const tot = row.reduce((a, b) => a + b, 0); row.forEach((v, j) => {
    const f = v / tot; g.fillStyle = i === j ? `rgba(34,174,198,${0.15 + 0.85 * f})` : v ? `rgba(255,79,216,${0.25 + 0.75 * f})` : ink(0.05);
    g.fillRect(m + j * cs, m + i * cs, cs - 1.5, cs - 1.5);
    if (v) { g.fillStyle = i === j && f > 0.5 ? '#fff' : ink(0.9); g.font = `${Math.min(12 * dpr(), cs * 0.42)}px "IBM Plex Sans", system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(v), m + (j + 0.5) * cs, m + (i + 0.5) * cs); }
  }); });
  if (vert) {
    $('finding').innerHTML = Lx(`只看每個粒線體基因組的 4-mer 頻率（256 維），不比對任何基因：${M.y.length} 個脊椎動物分成 6 綱，分類正確率 <b>${pct(M.acc)}</b>，全猜最大類別只有 ${pct(M.base, 0)}。白點是本頁條碼區用到的物種。`, `Using only the 4-mer frequencies of each mitochondrial genome (256 dimensions), with no gene alignment: ${M.y.length} vertebrates fall into 6 classes at <b>${pct(M.acc)}</b> accuracy, versus only ${pct(M.base, 0)} for always guessing the biggest class. White dots are the species used for the barcode region on this page.`);
  } else {
    const li = genIdx.lambda, row = M.cm[li], tot = row.reduce((a, b) => a + b, 0), wrong = tot - row[li], toE = row[genIdx.ecoli];
    $('finding').innerHTML = Lx(`把 8 個基因組切成 2 kb 片段，只用 3-mer 頻率判斷來源：正確率 <b>${pct(M.acc)}</b>。錯誤集中在 λ 噬菌體——${tot} 段錯了 ${wrong} 段，其中 ${toE} 段被判成它的宿主大腸桿菌：噬菌體的序列特徵常向宿主靠攏。`, `Cutting 8 genomes into 2 kb fragments and judging the source from 3-mer frequencies alone: <b>${pct(M.acc)}</b> accuracy. The errors concentrate in phage λ — ${wrong} of ${tot} fragments wrong, ${toE} of them classed as its host E. coli: a phage's sequence signature often drifts toward its host's.`);
  }
}
function renderPanels() {
  document.querySelectorAll('[data-tab]').forEach((el) => (el.hidden = el.dataset.tab !== S.tab));
  document.querySelectorAll('#tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.v === S.tab)));
  if (S.tab === 'helix') renderHelixPanel(); else if (S.tab === 'cgr') renderCgrPanel(); else renderMapPanel();
}
function syncUI() {
  const set = (id, val) => document.querySelectorAll(`#${id} button`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === val)));
  set('modeChips', S.mode); set('repChips', S.rep); set('qChips', S.quality);
  document.querySelectorAll('#repChips button').forEach((b) => (b.disabled = S.mode === 'stack' && b.dataset.v !== 'cartoon'));
  $('rot').setAttribute('aria-pressed', String(S.autoRotate));
  $('scrollBtn').setAttribute('aria-pressed', String(S.scroll)); $('scrollBtn').textContent = S.scroll ? '暫停捲動' : '沿條碼捲動';
  $('win').value = String(Math.floor(S.win));
}

/* ------------------------------------------------------------------ tab switching & camera */
const CAM = { helix: { pos: [-48, 40, 190], tgt: [-18, 9, 0] }, cgr: { pos: [84, 60, 142], tgt: [0, 0, 0] }, map: { pos: [60, 40, 105], tgt: [0, 0, 0] } };
let camAnim = null;
function goTab(t, instant) {
  S.tab = t;
  helixRoot.visible = t === 'helix'; cgrRoot.visible = t === 'cgr'; mapRoot.visible = t === 'map';
  const c = CAM[t], dist = t === 'helix' && S.mode === 'stack' ? 3.1 : 1;
  const asp = stage.clientWidth / Math.max(1, stage.clientHeight);
  const to = new THREE.Vector3(...c.pos).multiplyScalar(dist * (t === 'helix' && asp < 1.5 ? (1.5 / asp) * 1.05 : asp < 1 ? 1.25 / asp : 1));
  if (instant) { camera.position.copy(to); controls.target.set(...c.tgt); }
  else camAnim = { t0: performance.now(), from: camera.position.clone(), to, tf: controls.target.clone(), tt: new THREE.Vector3(...c.tgt) };
  try { history.replaceState(null, '', `#${t}`); } catch (e) { /* ignore */ }
  renderPanels(); S.dirty = true;
}
$('tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) goTab(b.dataset.v); });
$('spChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.cmp = b.dataset.v; if (S.mode !== 'pair') { S.mode = 'pair'; goTab('helix'); } refreshHelices(); renderHelixPanel(); syncUI(); });
$('modeChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.mode = b.dataset.v; if (S.mode === 'stack') S.rep = 'cartoon'; refreshHelices(); goTab('helix'); syncUI(); });
$('repChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || b.disabled) return; S.rep = b.dataset.v; refreshHelices(); syncUI(); needsRender = true; });
$('qChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) applyQuality(b.dataset.v, true); });
$('genChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.gen = b.dataset.v; setGenome(S.gen); renderCgrPanel(); });
$('thumbs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.gen = b.dataset.v; setGenome(S.gen); renderCgrPanel(); });
$('diChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.di = b.dataset.v; setSub(); renderCgrPanel(); needsRender = true; });
$('mapChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.map = b.dataset.v; setMap(); needsRender = true; });
$('rot').addEventListener('click', () => { S.autoRotate = !S.autoRotate; syncUI(); });
$('scrollBtn').addEventListener('click', () => { S.scroll = !S.scroll; syncUI(); });
$('win').max = String(BAR.len - L);
$('win').addEventListener('input', (e) => { S.scroll = false; S.win = +e.target.value; refreshHelices(); drawAlign(); syncUI(); needsRender = true; });
$('align').addEventListener('pointerdown', (e) => {
  const r = e.currentTarget.getBoundingClientRect(), i = Math.floor(((e.clientX - r.left) / r.width) * BAR.len), row = Math.floor(((e.clientY - r.top) / r.height) * order.length);
  S.scroll = false; S.win = clamp(i - L / 2, 0, BAR.len - L);
  const k = order[clamp(row, 0, order.length - 1)];
  if (k !== 'human' && S.mode === 'pair') S.cmp = k;
  refreshHelices(); renderHelixPanel(); syncUI(); needsRender = true;
});
$('resetCam').addEventListener('click', () => goTab(S.tab));
controls.addEventListener('start', () => { if (S.autoRotate) { S.autoRotate = false; syncUI(); } });
addEventListener('keydown', (e) => {
  if (e.target.closest('input,select,textarea')) return;
  if (e.key === '1') goTab('helix'); if (e.key === '2') goTab('cgr'); if (e.key === '3') goTab('map');
  if (e.code === 'Space' && S.tab === 'helix') { e.preventDefault(); S.scroll = !S.scroll; syncUI(); }
});

// hover tooltip on the species map
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
canvas.addEventListener('pointermove', (e) => {
  if (S.tab !== 'map') { $('tip').hidden = true; return; }
  const r = canvas.getBoundingClientRect(); mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(mouse, camera);
  const hit = ray.intersectObject(dots)[0];
  const tip = $('tip');
  if (hit) {
    const d = mapPts[hit.instanceId], lab = S.map === 'vert' ? D.mapV.cls[d.y] : GEN[d.y].grp;
    tip.textContent = `${d.name} · ${lab}`; tip.hidden = false;
    tip.style.transform = `translate(${e.clientX - r.left + 14}px, ${e.clientY - r.top - 10}px)`;
  } else tip.hidden = true;
});

/* ------------------------------------------------------------------ loop */
let needsRender = true, last = performance.now();
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  if (composer) composer.setSize(w, h);
  needsRender = true; if (S.tab === 'helix') drawAlign(); if (S.tab === 'map') renderMapPanel();
}
new ResizeObserver(resize).observe(stage);
const ft = []; let gov = 0;
function placeLights() {
  const d = camera.position.distanceTo(controls.target);
  v3.set(-0.55, 0.75, 0.45).normalize().applyQuaternion(camera.quaternion).multiplyScalar(d * 1.4).add(controls.target);
  key.position.copy(v3); keyT.position.copy(controls.target);
  v3.set(0.6, -0.2, -1).normalize().applyQuaternion(camera.quaternion).multiplyScalar(d).add(controls.target); rim.position.copy(v3);
  const R = S.tab === 'helix' ? (S.mode === 'stack' ? 170 : 85) : 60, sc = key.shadow.camera;
  sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.near = Math.max(1, d * 1.4 - 2 * R); sc.far = d * 1.4 + 2 * R; sc.updateProjectionMatrix();
  scene.fog.near = d - 0.3 * R; scene.fog.far = d + 2.2 * R;
}
function tick(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (camAnim) {
    const u = ease(clamp((now - camAnim.t0) / 900, 0, 1));
    camera.position.lerpVectors(camAnim.from, camAnim.to, u); controls.target.lerpVectors(camAnim.tf, camAnim.tt, u);
    if (u >= 1) camAnim = null; needsRender = true;
  }
  if (S.tab === 'helix') {
    if (S.scroll) {
      const prevW = Math.floor(S.win);
      S.win += dt * S.scrollSpeed; if (S.win > BAR.len - L) S.win = 0;
      if (Math.floor(S.win) !== prevW) { refreshHelices(); drawAlign(); $('win').value = String(Math.floor(S.win)); }
      needsRender = true;
    }
    const f = S.scroll ? S.win - Math.floor(S.win) : 0;
    (S.mode === 'pair' ? pair : stack).forEach((h) => h.scroll(f));
    let anim = false;
    for (const h of S.mode === 'pair' ? pair : stack) {
      let ch = false; for (let k = 0; k < BUF; k++) if (h.anim[k] < 1) { h.anim[k] = Math.min(1, h.anim[k] + dt * 2.2); ch = true; }
      if (ch) { h.build(); anim = true; }
    }
    if (anim) needsRender = true;
    ringMat.emissiveIntensity = 0.7 + 0.35 * Math.sin(now / 260); needsRender = true;
  }
  if (S.tab === 'cgr') { cgrRoot.rotation.y += S.autoRotate ? dt * 0.12 : 0; if (stepCgr(now) || S.autoRotate) needsRender = true; }
  if (S.tab === 'map') { mapRoot.rotation.y += S.autoRotate ? dt * 0.1 : 0; if (S.autoRotate) needsRender = true; }
  if (S.tab === 'helix' && S.autoRotate) { helixRoot.rotation.y = Math.sin(now / 5200) * 0.35; }
  if (controls.update()) needsRender = true;
  if (needsRender) { placeLights(); if (composer && S.tab !== 'cgr') composer.render(); else renderer.render(scene, camera); placeLabels(); needsRender = false; }
  if (!S.manualQ) {
    ft.push(dt); if (ft.length > 120) ft.shift(); gov += dt;
    if (gov > 4 && ft.length === 120) {
      const avg = ft.reduce((a, b) => a + b, 0) / ft.length;
      if (avg > 0.028 && S.quality !== 'fast') { applyQuality(S.quality === 'ultra' ? 'high' : 'fast', false); toast('為了維持流暢，畫質自動調降一級——可隨時切回'); ft.length = 0; gov = 0; }
    }
  }
  requestAnimationFrame(tick);
}
function toast(m) { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => (t.hidden = true), 4200); }

/* ------------------------------------------------------------------ boot */
setupPost(); applyTheme();
refreshHelices(); setGenome(S.gen, true); setMap();
const startTab = ['helix', 'cgr', 'map'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'helix';
goTab(startTab, true); syncUI();
$('loading').hidden = true;
requestAnimationFrame(tick);
addEventListener('hashchange', () => { const t = location.hash.slice(1); if (['helix', 'cgr', 'map'].includes(t) && t !== S.tab) goTab(t); });
window.__dna = { S, goTab, refreshHelices, setGenome, setMap, applyQuality };
