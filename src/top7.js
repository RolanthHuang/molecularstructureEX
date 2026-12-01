import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { edgeTable, triTable } from 'three/addons/objects/MarchingCubes.js';
import { initI18n, t as tx, L as Lx } from './i18n.js';
import DICT from './dict/top7.js';
initI18n(DICT);
import { initFormulas } from './formulas.js'; initFormulas('top7');

const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (u) => u * u * (3 - 2 * u);
const lerp = (a, b, t) => a + (b - a) * t;
const hyp = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c);

/* ------------------------------------------------------------------ data */
const D = await (await fetch('top7_fold.json')).json();
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const n = D.n, F = D.frames;
const XYZ = new Int16Array(b64(D.xyz).buffer);
const HEL = b64(D.helix), STR = b64(D.strand), SSC = b64(D.ss), QRES = b64(D.qres);
const LAND = b64(D.land.F);
const AA = { ALA: 'A', ARG: 'R', ASN: 'N', ASP: 'D', CYS: 'C', GLN: 'Q', GLU: 'E', GLY: 'G', HIS: 'H', ILE: 'I', LEU: 'L', LYS: 'K', MET: 'M', PHE: 'F', PRO: 'P', SER: 'S', THR: 'T', TRP: 'W', TYR: 'Y', VAL: 'V' };
const AA_EN = { ALA: 'Alanine', ARG: 'Arginine', ASN: 'Asparagine', ASP: 'Aspartate', CYS: 'Cysteine', GLN: 'Glutamine', GLU: 'Glutamate', GLY: 'Glycine', HIS: 'Histidine', ILE: 'Isoleucine', LEU: 'Leucine', LYS: 'Lysine', MET: 'Methionine', PHE: 'Phenylalanine', PRO: 'Proline', SER: 'Serine', THR: 'Threonine', TRP: 'Tryptophan', TYR: 'Tyrosine', VAL: 'Valine' };
const AA_ZH = { ALA: '丙胺酸', ARG: '精胺酸', ASN: '天門冬醯胺', ASP: '天門冬胺酸', CYS: '半胱胺酸', GLN: '麩醯胺酸', GLU: '麩胺酸', GLY: '甘胺酸', HIS: '組胺酸', ILE: '異白胺酸', LEU: '白胺酸', LYS: '離胺酸', MET: '甲硫胺酸', PHE: '苯丙胺酸', PRO: '脯胺酸', SER: '絲胺酸', THR: '蘇胺酸', TRP: '色胺酸', TYR: '酪胺酸', VAL: '纈胺酸' };
const KD = { I: 4.5, V: 4.2, L: 3.8, F: 2.8, C: 2.5, M: 1.9, A: 1.8, G: -0.4, T: -0.7, S: -0.8, W: -0.9, Y: -1.3, P: -1.6, H: -3.2, E: -3.5, Q: -3.5, D: -3.5, N: -3.5, K: -3.9, R: -4.5 };
const seq1 = D.seq.map((r) => AA[r]);
const isPro = D.seq.map((r) => r === 'PRO');

const NA = D.atoms.name.length;
const EL = D.atoms.el, ANAME = D.atoms.name, ARES = Int16Array.from(D.atoms.res);
const KIND = Int8Array.from(D.atoms.kind), REF = Int16Array.from(D.atoms.ref), LOC = Float32Array.from(D.atoms.loc);
const iN = D.iN, iC = D.iC, iO = D.iO;
const iHn = new Int32Array(n).fill(-1);
for (let a = 0; a < NA; a++) if (ANAME[a] === 'H') iHn[ARES[a]] = a;
const BOND = D.bonds;
const NB = BOND.length / 2;
const CON = D.contacts, SIG = D.sigma, NCON = SIG.length;
const BACKBONE = new Set(['N', 'C', 'O', 'OXT', 'H', 'H1', 'H2', 'H3', 'HA', 'HA2', 'HA3']);
const isSide = new Uint8Array(NA), isH = new Uint8Array(NA);
for (let a = 0; a < NA; a++) {
  isH[a] = EL[a] === 'H' ? 1 : 0;
  isSide[a] = !BACKBONE.has(ANAME[a]) ? 1 : 0; // CA counts as side-chain anchor
}
const VDW = { H: 1.1, C: 1.7, N: 1.55, O: 1.52, S: 1.8 };
const events = D.events;
const nativeSS = D.nativeSS;
const foldEnd = events.find((e) => e.t.startsWith('天然態')).f;

/* ------------------------------------------------------------------ state */
const S = {
  ph: 0, playing: false, speed: 1, fps: 18, loop: false,
  rep: 'cartoon', scheme: 'rainbow', showH: false, showHB: true, showCon: false,
  autoRotate: true, autoFrame: true, zoomMul: 1, quality: 'ultra', manualQ: false,
  hover: -1, surfOpacity: 0.62, dirty: true,
};
const mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
if (mobile) S.quality = 'high';

/* ------------------------------------------------------------------ geometry from a Cα trace */
const A = new Float32Array(n * 3); // current Cα
const PX = new Float32Array((n - 1) * 9); // plane frame rows x,y,z
const RX = new Float32Array(n * 9); // residue frames
const POS = new Float32Array(NA * 3); // all atoms

function caAt(ph, out) {
  const k = Math.floor(clamp(ph, 0, F - 1)), t = ph - k;
  const k0 = Math.max(0, k - 1), k1 = k, k2 = Math.min(F - 1, k + 1), k3 = Math.min(F - 1, k + 2);
  const o0 = k0 * n * 3, o1 = k1 * n * 3, o2 = k2 * n * 3, o3 = k3 * n * 3;
  const t2 = t * t, t3 = t2 * t;
  for (let i = 0; i < n * 3; i++) {
    const p0 = XYZ[o0 + i], p1 = XYZ[o1 + i], p2 = XYZ[o2 + i], p3 = XYZ[o3 + i];
    out[i] = 0.005 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  }
}

function planeFrames() {
  let py0 = 0, py1 = 0, py2 = 0, has = false;
  for (let i = 0; i < n - 1; i++) {
    let x0 = A[3 * i + 3] - A[3 * i], x1 = A[3 * i + 4] - A[3 * i + 1], x2 = A[3 * i + 5] - A[3 * i + 2];
    let l = hyp(x0, x1, x2); x0 /= l; x1 /= l; x2 /= l;
    let y0 = 0, y1 = 0, y2 = 0;
    if (i > 0) {
      let u0 = A[3 * i - 3] - A[3 * i], u1 = A[3 * i - 2] - A[3 * i + 1], u2 = A[3 * i - 1] - A[3 * i + 2];
      const d = u0 * x0 + u1 * x1 + u2 * x2; u0 -= d * x0; u1 -= d * x1; u2 -= d * x2;
      l = hyp(u0, u1, u2); y0 += u0 / l; y1 += u1 / l; y2 += u2 / l;
    }
    if (i + 2 < n) {
      let w0 = A[3 * i + 6] - A[3 * i + 3], w1 = A[3 * i + 7] - A[3 * i + 4], w2 = A[3 * i + 8] - A[3 * i + 5];
      const d = w0 * x0 + w1 * x1 + w2 * x2; w0 -= d * x0; w1 -= d * x1; w2 -= d * x2;
      l = hyp(w0, w1, w2); y0 -= w0 / l; y1 -= w1 / l; y2 -= w2 / l;
    }
    if (hyp(y0, y1, y2) < 0.3 && has) { y0 = py0; y1 = py1; y2 = py2; }
    let d = y0 * x0 + y1 * x1 + y2 * x2; y0 -= d * x0; y1 -= d * x1; y2 -= d * x2;
    l = hyp(y0, y1, y2); y0 /= l; y1 /= l; y2 /= l;
    py0 = y0; py1 = y1; py2 = y2; has = true;
    const o = 9 * i;
    PX[o] = x0; PX[o + 1] = x1; PX[o + 2] = x2;
    PX[o + 3] = y0; PX[o + 4] = y1; PX[o + 5] = y2;
    PX[o + 6] = x1 * y2 - x2 * y1; PX[o + 7] = x2 * y0 - x0 * y2; PX[o + 8] = x0 * y1 - x1 * y0;
  }
}

function buildAtoms() {
  planeFrames();
  for (let a = 0; a < NA; a++) {
    const k = KIND[a], r = REF[a];
    if (k === 0) { POS[3 * a] = A[3 * r]; POS[3 * a + 1] = A[3 * r + 1]; POS[3 * a + 2] = A[3 * r + 2]; }
    else if (k === 1) {
      const o = 9 * r, l0 = LOC[3 * a], l1 = LOC[3 * a + 1], l2 = LOC[3 * a + 2];
      POS[3 * a] = A[3 * r] + l0 * PX[o] + l1 * PX[o + 3] + l2 * PX[o + 6];
      POS[3 * a + 1] = A[3 * r + 1] + l0 * PX[o + 1] + l1 * PX[o + 4] + l2 * PX[o + 7];
      POS[3 * a + 2] = A[3 * r + 2] + l0 * PX[o + 2] + l1 * PX[o + 5] + l2 * PX[o + 8];
    }
  }
  for (let i = 0; i < n; i++) {
    const c = 3 * i, N_ = 3 * iN[i], C_ = 3 * iC[i];
    let e0 = POS[C_] - A[c], e1 = POS[C_ + 1] - A[c + 1], e2 = POS[C_ + 2] - A[c + 2];
    let l = hyp(e0, e1, e2); e0 /= l; e1 /= l; e2 /= l;
    let v0 = POS[N_] - A[c], v1 = POS[N_ + 1] - A[c + 1], v2 = POS[N_ + 2] - A[c + 2];
    const d = v0 * e0 + v1 * e1 + v2 * e2; v0 -= d * e0; v1 -= d * e1; v2 -= d * e2;
    l = hyp(v0, v1, v2); v0 /= l; v1 /= l; v2 /= l;
    const o = 9 * i;
    RX[o] = e0; RX[o + 1] = e1; RX[o + 2] = e2; RX[o + 3] = v0; RX[o + 4] = v1; RX[o + 5] = v2;
    RX[o + 6] = e1 * v2 - e2 * v1; RX[o + 7] = e2 * v0 - e0 * v2; RX[o + 8] = e0 * v1 - e1 * v0;
  }
  for (let a = 0; a < NA; a++) {
    if (KIND[a] !== 2) continue;
    const r = REF[a], o = 9 * r, l0 = LOC[3 * a], l1 = LOC[3 * a + 1], l2 = LOC[3 * a + 2];
    POS[3 * a] = A[3 * r] + l0 * RX[o] + l1 * RX[o + 3] + l2 * RX[o + 6];
    POS[3 * a + 1] = A[3 * r + 1] + l0 * RX[o + 1] + l1 * RX[o + 4] + l2 * RX[o + 7];
    POS[3 * a + 2] = A[3 * r + 2] + l0 * RX[o + 2] + l1 * RX[o + 5] + l2 * RX[o + 8];
  }
}

/* backbone hydrogen bonds — Kabsch & Sander electrostatic energy, same as DSSP */
const HB = []; // [acceptor residue i (C=O), donor residue j (N-H), energy]
function hbonds() {
  HB.length = 0;
  for (let j = 1; j < n; j++) {
    if (isPro[j]) continue;
    const N_ = 3 * iN[j], Cp = 3 * iC[j - 1], Op = 3 * iO[j - 1];
    let d0 = POS[Cp] - POS[Op], d1 = POS[Cp + 1] - POS[Op + 1], d2 = POS[Cp + 2] - POS[Op + 2];
    const l = hyp(d0, d1, d2);
    const h0 = POS[N_] + d0 / l, h1 = POS[N_ + 1] + d1 / l, h2 = POS[N_ + 2] + d2 / l;
    for (let i = 0; i < n; i++) {
      if (Math.abs(i - j) < 2) continue;
      const O_ = 3 * iO[i], C_ = 3 * iC[i];
      const rON = hyp(POS[O_] - POS[N_], POS[O_ + 1] - POS[N_ + 1], POS[O_ + 2] - POS[N_ + 2]);
      if (rON > 5.2) continue;
      const rCH = hyp(POS[C_] - h0, POS[C_ + 1] - h1, POS[C_ + 2] - h2);
      const rOH = hyp(POS[O_] - h0, POS[O_ + 1] - h1, POS[O_ + 2] - h2);
      const rCN = hyp(POS[C_] - POS[N_], POS[C_ + 1] - POS[N_ + 1], POS[C_ + 2] - POS[N_ + 2]);
      const E = 27.888 * (1 / rON + 1 / rCH - 1 / rOH - 1 / rCN);
      if (E < -0.5) HB.push(i, j, E);
    }
  }
}

/* ------------------------------------------------------------------ renderer & scene */
const stage = $('stage');
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 2000);
camera.position.set(28, 18, 62);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.autoRotate = S.autoRotate; controls.autoRotateSpeed = 0.55;
controls.minDistance = 8; controls.maxDistance = 600;
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
scene.environmentIntensity = 0.55;
scene.fog = new THREE.Fog(0x000000, 50, 200);
const hemi = new THREE.HemisphereLight(0xdfeaf5, 0x3a2f2a, 0.55);
scene.add(hemi);
const key = new THREE.DirectionalLight(0xfff4e6, 2.3);
key.shadow.mapSize.set(2048, 2048);
key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03; key.shadow.radius = 3;
const keyTarget = new THREE.Object3D(); scene.add(keyTarget); key.target = keyTarget;
scene.add(key);
const rim = new THREE.DirectionalLight(0x9cc9ff, 0.9);
scene.add(rim);

/* ------------------------------------------------------------------ colours */
const C = (h) => new THREE.Color(h);
const SPEC = ['#3a4fc7', '#2f86d8', '#22aec6', '#2fbf8e', '#86c84f', '#e2c23c', '#f2973a', '#e65f3a', '#c93545'].map(C);
const NATIVE_P = ['#ffe08a', '#ffb347', '#f2704e', '#d6336c', '#8f3fc4', '#4b3aa8'].map(C);
const HYD = ['#1c8aa6', '#7fc7cf', '#e8e4dc', '#f0b072', '#d9662a'].map(C);
function ramp(P, t, out) {
  t = clamp(t, 0, 1) * (P.length - 1); const i = Math.min(P.length - 2, Math.floor(t));
  return out.copy(P[i]).lerp(P[i + 1], t - i);
}
const COL_HELIX = C('#e0457b'), COL_310 = C('#b25ad8'), COL_STRAND = C('#f2b330'), COL_COIL = C('#a9b4ba'), COL_GREY = C('#6c767c');
const ELC = { N: C('#3d6be3'), O: C('#e3402e'), S: C('#f3c53a'), H: C('#eef1f3') };
const resCol = new Float32Array(n * 3);
const hW = new Float32Array(n), sW = new Float32Array(n), qW = new Float32Array(n);
const tmpC = new THREE.Color(), tmpC2 = new THREE.Color();
const maxFold = Math.max(...D.resFold.filter((f) => f < foldEnd));

function residueColours() {
  for (let i = 0; i < n; i++) {
    switch (S.scheme) {
      case 'rainbow': ramp(SPEC, i / (n - 1), tmpC); break;
      case 'ss': {
        const code = SSC[Math.round(S.ph) * n + i];
        tmpC.copy(COL_COIL).lerp(code === 3 ? COL_310 : COL_HELIX, hW[i]).lerp(COL_STRAND, sW[i]);
        break;
      }
      case 'native': {
        ramp(NATIVE_P, D.resFold[i] / maxFold, tmpC2);
        tmpC.copy(COL_GREY).lerp(tmpC2, smooth(clamp((qW[i] - 0.15) / 0.7, 0, 1)));
        break;
      }
      case 'hydro': ramp(HYD, (KD[seq1[i]] + 4.5) / 9, tmpC); break;
    }
    if (i === S.hover) tmpC.lerp(C('#ffffff'), 0.55);
    resCol[3 * i] = tmpC.r; resCol[3 * i + 1] = tmpC.g; resCol[3 * i + 2] = tmpC.b;
  }
}

/* ------------------------------------------------------------------ cartoon ribbon */
const QUAL = {
  fast: { pr: 1, ao: false, shadow: false, sps: 8, prof: 14, sph: [16, 12], surf: 1.25, msaa: 0 },
  high: { pr: 1.5, ao: true, shadow: false, sps: 12, prof: 20, sph: [24, 16], surf: 0.95, msaa: 4 },
  ultra: { pr: 2, ao: true, shadow: true, sps: 16, prof: 28, sph: [36, 24], surf: 0.72, msaa: 4 },
};
const ribbonMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.38, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.32, sheen: 0.25, sheenRoughness: 0.6 });
const ribbon = new THREE.Mesh(new THREE.BufferGeometry(), ribbonMat);
ribbon.castShadow = ribbon.receiveShadow = true;
ribbon.frustumCulled = false;
scene.add(ribbon);
let RB = null;
function setupRibbon() {
  const q = QUAL[S.quality];
  const sps = q.sps, M = q.prof, rings = (n - 1) * sps + 1, V = rings * (M + 1);
  const idx = new Uint32Array((rings - 1) * M * 6);
  let t = 0;
  for (let r = 0; r < rings - 1; r++) for (let k = 0; k < M; k++) {
    const a = r * (M + 1) + k, b = a + M + 1;
    idx[t++] = a; idx[t++] = a + 1; idx[t++] = b; idx[t++] = a + 1; idx[t++] = b + 1; idx[t++] = b;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(V * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(V * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(V * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  ribbon.geometry.dispose(); ribbon.geometry = g;
  const cs = new Float32Array(M + 1), sn = new Float32Array(M + 1);
  for (let k = 0; k <= M; k++) { const th = (2 * Math.PI * k) / M + Math.PI / M; cs[k] = Math.cos(th); sn[k] = Math.sin(th); }
  const lc = cs.map((v) => Math.log(Math.max(1e-7, Math.abs(v)))), ls = sn.map((v) => Math.log(Math.max(1e-7, Math.abs(v))));
  RB = { sps, M, rings, cs, sn, lc, ls, sgc: cs.map(Math.sign), sgs: sn.map(Math.sign), P: new Float32Array(n * 3), W: new Float32Array(n * 3) };
}
const RC = 0.34, HWD = 2.1, HTH = 0.44, SWD = 2.3, STH = 0.52, ARW = 3.7;
function updateRibbon() {
  const { sps, M, rings, cs, sn, lc, ls, sgc, sgs, P, W } = RB;
  const g = ribbon.geometry;
  const pos = g.attributes.position.array, nor = g.attributes.normal.array, col = g.attributes.color.array;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) {
      const a = A[3 * i + c];
      const avg = i > 0 && i < n - 1 ? 0.25 * (A[3 * i - 3 + c] + 2 * a + A[3 * i + 3 + c]) : a;
      P[3 * i + c] = a + sW[i] * 0.9 * (avg - a);
    }
    const o = 3 * iO[i], cc = 3 * iC[i];
    let w0 = POS[o] - POS[cc], w1 = POS[o + 1] - POS[cc + 1], w2 = POS[o + 2] - POS[cc + 2];
    if (i > 0 && w0 * W[3 * i - 3] + w1 * W[3 * i - 2] + w2 * W[3 * i - 1] < 0) { w0 = -w0; w1 = -w1; w2 = -w2; }
    W[3 * i] = w0; W[3 * i + 1] = w1; W[3 * i + 2] = w2;
  }
  const cp = (i, c) => {
    if (i < 0) return 2 * P[c] - P[3 + c];
    if (i > n - 1) return 2 * P[3 * (n - 1) + c] - P[3 * (n - 2) + c];
    return P[3 * i + c];
  };
  let v = 0;
  const p = [0, 0, 0], T = [0, 0, 0];
  for (let r = 0; r < rings; r++) {
    const i = Math.min(n - 2, Math.floor(r / sps));
    const u = (r - i * sps) / sps, u2 = u * u, u3 = u2 * u;
    for (let c = 0; c < 3; c++) {
      const p0 = cp(i - 1, c), p1 = cp(i, c), p2 = cp(i + 1, c), p3 = cp(i + 2, c);
      p[c] = 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
      T[c] = 0.5 * ((-p0 + p2) + 2 * (2 * p0 - 5 * p1 + 4 * p2 - p3) * u + 3 * (-p0 + 3 * p1 - 3 * p2 + p3) * u2);
    }
    let tl = hyp(T[0], T[1], T[2]); const t0 = T[0] / tl, t1 = T[1] / tl, t2 = T[2] / tl;
    let w0 = lerp(W[3 * i], W[3 * i + 3], u), w1 = lerp(W[3 * i + 1], W[3 * i + 4], u), w2 = lerp(W[3 * i + 2], W[3 * i + 5], u);
    let d = w0 * t0 + w1 * t1 + w2 * t2; w0 -= d * t0; w1 -= d * t1; w2 -= d * t2;
    tl = hyp(w0, w1, w2) || 1; w0 /= tl; w1 /= tl; w2 /= tl;
    const b0 = t1 * w2 - t2 * w1, b1 = t2 * w0 - t0 * w2, b2 = t0 * w1 - t1 * w0;
    const su = smooth(u);
    const h = lerp(hW[i], hW[i + 1], su), s = lerp(sW[i], sW[i + 1], su);
    let wd = 2 * RC + (HWD - 2 * RC) * h + (SWD - 2 * RC) * s;
    let th = 2 * RC + (HTH - 2 * RC) * h + (STH - 2 * RC) * s;
    const arrow = clamp(sW[i] - sW[i + 1], 0, 1);
    if (arrow > 0.02) {
      const aw = u < 0.1 ? lerp(SWD, ARW, u / 0.1) : lerp(ARW, 2 * RC, (u - 0.1) / 0.9);
      wd = lerp(wd, aw, arrow); th = lerp(th, STH, arrow);
    }
    const pe = 1 - 0.68 * clamp(Math.max(h, s, arrow), 0, 1);
    const cap = Math.sqrt(clamp(Math.min(r, rings - 1 - r) / 3, 0, 1));
    const ha = 0.5 * wd * cap, hb = 0.5 * th * cap;
    const cu = smooth(clamp((u - 0.3) / 0.4, 0, 1));
    const cr = lerp(resCol[3 * i], resCol[3 * i + 3], cu), cg = lerp(resCol[3 * i + 1], resCol[3 * i + 4], cu), cb = lerp(resCol[3 * i + 2], resCol[3 * i + 5], cu);
    for (let k = 0; k <= M; k++) {
      const c = cs[k], sN = sn[k];
      const xp = Math.exp(pe * lc[k]), yp = Math.exp(pe * ls[k]);
      const x = ha * sgc[k] * xp, y = hb * sgs[k] * yp;
      let nx = (c * c) / xp * sgc[k] / (ha + 1e-4), ny = (sN * sN) / yp * sgs[k] / (hb + 1e-4);
      const nl = hyp(nx, ny) || 1; nx /= nl; ny /= nl;
      pos[v] = p[0] + w0 * x + b0 * y; pos[v + 1] = p[1] + w1 * x + b1 * y; pos[v + 2] = p[2] + w2 * x + b2 * y;
      nor[v] = w0 * nx + b0 * ny; nor[v + 1] = w1 * nx + b1 * ny; nor[v + 2] = w2 * nx + b2 * ny;
      col[v] = cr; col[v + 1] = cg; col[v + 2] = cb;
      v += 3;
    }
  }
  g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.color.needsUpdate = true;
}

/* ------------------------------------------------------------------ atoms & bonds */
const atomMat = new THREE.MeshPhysicalMaterial({ roughness: 0.3, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.2 });
const bondMat = new THREE.MeshPhysicalMaterial({ roughness: 0.35, metalness: 0, clearcoat: 0.4, clearcoatRoughness: 0.3 });
let heavyMesh, hMesh, bondMesh;
const heavyIdx = [], hIdx = [];
for (let a = 0; a < NA; a++) (isH[a] ? hIdx : heavyIdx).push(a);
function makeInst(geo, mat, count) {
  const m = new THREE.InstancedMesh(geo, mat, count);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.setColorAt(0, new THREE.Color());
  m.instanceColor.setUsage(THREE.DynamicDrawUsage);
  m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0;
  scene.add(m); return m;
}
function setupAtomMeshes() {
  const q = QUAL[S.quality];
  for (const m of [heavyMesh, hMesh, bondMesh]) if (m) { scene.remove(m); m.geometry.dispose(); m.dispose(); }
  heavyMesh = makeInst(new THREE.SphereGeometry(1, q.sph[0], q.sph[1]), atomMat, heavyIdx.length);
  hMesh = makeInst(new THREE.SphereGeometry(1, Math.max(12, q.sph[0] >> 1), Math.max(8, q.sph[1] >> 1)), atomMat, hIdx.length);
  const cg = new THREE.CylinderGeometry(1, 1, 1, Math.max(10, q.sph[0] >> 1), 1, true); cg.translate(0, 0.5, 0);
  bondMesh = makeInst(cg, bondMat, NB * 2);
}
let visHeavy = [], visH = [], visBond = [];
const atomR = new Float32Array(NA);
function rebuildVisibility() {
  const rep = S.rep;
  const want = new Uint8Array(NA);
  if (rep === 'sidechain') for (let a = 0; a < NA; a++) want[a] = isSide[a] && (!isH[a] || S.showH) && D.seq[ARES[a]] !== 'GLY' ? 1 : 0;
  else if (rep === 'ballstick' || rep === 'spacefill') for (let a = 0; a < NA; a++) want[a] = !isH[a] || S.showH ? 1 : 0;
  visHeavy = heavyIdx.filter((a) => want[a]); visH = hIdx.filter((a) => want[a]);
  visBond = [];
  if (rep !== 'spacefill') for (let b = 0; b < NB; b++) if (want[BOND[2 * b]] && want[BOND[2 * b + 1]]) visBond.push(b);
  for (let a = 0; a < NA; a++) {
    const e = EL[a];
    atomR[a] = rep === 'spacefill' ? VDW[e] : rep === 'ballstick' ? 0.26 * VDW[e] : isH[a] ? 0.13 : 0.23;
  }
  heavyMesh.count = visHeavy.length; hMesh.count = visH.length; bondMesh.count = visBond.length * 2;
  ribbon.visible = rep === 'cartoon' || rep === 'sidechain' || rep === 'surface';
  surfMesh.visible = rep === 'surface';
  $('surfRow').hidden = rep !== 'surface';
}
const atomCol = new Float32Array(NA * 3);
function atomColours() {
  for (let a = 0; a < NA; a++) {
    const e = EL[a];
    if (e === 'C') { tmpC.setRGB(resCol[3 * ARES[a]], resCol[3 * ARES[a] + 1], resCol[3 * ARES[a] + 2]).lerp(ELC.H, 0.12); }
    else tmpC.copy(ELC[e]);
    atomCol[3 * a] = tmpC.r; atomCol[3 * a + 1] = tmpC.g; atomCol[3 * a + 2] = tmpC.b;
  }
  const put = (mesh, list) => { const c = mesh.instanceColor.array; list.forEach((a, k) => { c[3 * k] = atomCol[3 * a]; c[3 * k + 1] = atomCol[3 * a + 1]; c[3 * k + 2] = atomCol[3 * a + 2]; }); mesh.instanceColor.needsUpdate = true; };
  put(heavyMesh, visHeavy); put(hMesh, visH);
  const c = bondMesh.instanceColor.array;
  visBond.forEach((b, k) => {
    const a1 = BOND[2 * b], a2 = BOND[2 * b + 1];
    for (let j = 0; j < 3; j++) { c[6 * k + j] = atomCol[3 * a1 + j]; c[6 * k + 3 + j] = atomCol[3 * a2 + j]; }
  });
  bondMesh.instanceColor.needsUpdate = true;
}
function writeSphere(arr, k, a) {
  const r = atomR[a], o = 16 * k;
  arr[o] = r; arr[o + 1] = 0; arr[o + 2] = 0; arr[o + 3] = 0;
  arr[o + 4] = 0; arr[o + 5] = r; arr[o + 6] = 0; arr[o + 7] = 0;
  arr[o + 8] = 0; arr[o + 9] = 0; arr[o + 10] = r; arr[o + 11] = 0;
  arr[o + 12] = POS[3 * a]; arr[o + 13] = POS[3 * a + 1]; arr[o + 14] = POS[3 * a + 2]; arr[o + 15] = 1;
}
function writeCyl(arr, k, px, py, pz, qx, qy, qz, r) {
  let dx = qx - px, dy = qy - py, dz = qz - pz; const L = hyp(dx, dy, dz) || 1e-6;
  dx /= L; dy /= L; dz /= L;
  let ax = 1, ay = 0, az = 0; if (Math.abs(dx) > 0.9) { ax = 0; ay = 1; }
  let xx = dy * az - dz * ay, xy = dz * ax - dx * az, xz = dx * ay - dy * ax;
  const xl = hyp(xx, xy, xz); xx /= xl; xy /= xl; xz /= xl;
  const zx = xy * dz - xz * dy, zy = xz * dx - xx * dz, zz = xx * dy - xy * dx;
  const o = 16 * k;
  arr[o] = xx * r; arr[o + 1] = xy * r; arr[o + 2] = xz * r; arr[o + 3] = 0;
  arr[o + 4] = dx * L; arr[o + 5] = dy * L; arr[o + 6] = dz * L; arr[o + 7] = 0;
  arr[o + 8] = zx * r; arr[o + 9] = zy * r; arr[o + 10] = zz * r; arr[o + 11] = 0;
  arr[o + 12] = px; arr[o + 13] = py; arr[o + 14] = pz; arr[o + 15] = 1;
}
function updateAtoms() {
  if (!visHeavy.length && !visH.length) return;
  let arr = heavyMesh.instanceMatrix.array; visHeavy.forEach((a, k) => writeSphere(arr, k, a)); heavyMesh.instanceMatrix.needsUpdate = true;
  arr = hMesh.instanceMatrix.array; visH.forEach((a, k) => writeSphere(arr, k, a)); hMesh.instanceMatrix.needsUpdate = true;
  arr = bondMesh.instanceMatrix.array;
  const lic = S.rep === 'sidechain';
  visBond.forEach((b, k) => {
    const a1 = BOND[2 * b], a2 = BOND[2 * b + 1];
    const r = (isH[a1] || isH[a2]) ? (lic ? 0.13 : 0.085) : (lic ? 0.23 : 0.15);
    const x1 = POS[3 * a1], y1 = POS[3 * a1 + 1], z1 = POS[3 * a1 + 2], x2 = POS[3 * a2], y2 = POS[3 * a2 + 1], z2 = POS[3 * a2 + 2];
    const mx = 0.5 * (x1 + x2), my = 0.5 * (y1 + y2), mz = 0.5 * (z1 + z2);
    writeCyl(arr, 2 * k, x1, y1, z1, mx, my, mz, r);
    writeCyl(arr, 2 * k + 1, x2, y2, z2, mx, my, mz, r);
  });
  bondMesh.instanceMatrix.needsUpdate = true;
}

/* ------------------------------------------------------------------ H-bond beads, native-contact threads, hover halo */
const BEADS = 7;
const beadMat = new THREE.MeshStandardMaterial({ roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 0.0 });
const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), beadMat, 160 * BEADS);
beads.instanceMatrix.setUsage(THREE.DynamicDrawUsage); beads.setColorAt(0, new THREE.Color()); beads.frustumCulled = false; beads.count = 0;
scene.add(beads);
const HB_HELIX = C('#ff7aa8'), HB_SHEET = C('#ffd25e'), HB_OTHER = C('#7fe3d4');
function updateBeads() {
  if (!S.showHB) { beads.count = 0; return; }
  const m = beads.instanceMatrix.array, c = beads.instanceColor.array;
  let k = 0;
  for (let h = 0; h < HB.length; h += 3) {
    const i = HB[h], j = HB[h + 1], E = HB[h + 2];
    const ha = iHn[j]; if (ha < 0) continue;
    const o = 3 * iO[i], hh = 3 * ha;
    const sep = Math.abs(j - i), col = sep <= 4 ? HB_HELIX : sep >= 3 && sep <= 5 ? HB_HELIX : HB_SHEET;
    const strength = clamp((-E - 0.5) / 2.5, 0.35, 1);
    for (let b = 1; b <= BEADS; b++) {
      if (k >= 160 * BEADS) break;
      const t = b / (BEADS + 1);
      const x = lerp(POS[hh], POS[o], t), y = lerp(POS[hh + 1], POS[o + 1], t), z = lerp(POS[hh + 2], POS[o + 2], t);
      const r = 0.085 * (0.7 + 0.3 * strength), q = 16 * k;
      m[q] = r; m[q + 1] = 0; m[q + 2] = 0; m[q + 3] = 0; m[q + 4] = 0; m[q + 5] = r; m[q + 6] = 0; m[q + 7] = 0;
      m[q + 8] = 0; m[q + 9] = 0; m[q + 10] = r; m[q + 11] = 0; m[q + 12] = x; m[q + 13] = y; m[q + 14] = z; m[q + 15] = 1;
      c[3 * k] = col.r * strength * 1.6; c[3 * k + 1] = col.g * strength * 1.6; c[3 * k + 2] = col.b * strength * 1.6;
      k++;
    }
  }
  beads.count = k; beads.instanceMatrix.needsUpdate = true; beads.instanceColor.needsUpdate = true;
}
const conGeo = new THREE.BufferGeometry();
conGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NCON * 6), 3).setUsage(THREE.DynamicDrawUsage));
conGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NCON * 6), 3).setUsage(THREE.DynamicDrawUsage));
const conLines = new THREE.LineSegments(conGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
conLines.frustumCulled = false; scene.add(conLines);
const conFormed = new Float32Array(NCON);
const CON_COL = C('#6ff0ff');
function updateContacts() {
  const p = conGeo.attributes.position.array, c = conGeo.attributes.color.array;
  for (let k = 0; k < NCON; k++) {
    const i = CON[2 * k], j = CON[2 * k + 1];
    const d = hyp(A[3 * i] - A[3 * j], A[3 * i + 1] - A[3 * j + 1], A[3 * i + 2] - A[3 * j + 2]);
    const f = clamp((1.25 * SIG[k] - d) / (0.15 * SIG[k]), 0, 1);
    conFormed[k] = f;
    for (let q = 0; q < 3; q++) { p[6 * k + q] = A[3 * i + q]; p[6 * k + 3 + q] = A[3 * j + q]; }
    const g = S.showCon ? f * 0.55 : 0;
    for (let q = 0; q < 2; q++) { c[6 * k + 3 * q] = CON_COL.r * g; c[6 * k + 3 * q + 1] = CON_COL.g * g; c[6 * k + 3 * q + 2] = CON_COL.b * g; }
  }
  conGeo.attributes.position.needsUpdate = conGeo.attributes.color.needsUpdate = true;
  conLines.visible = S.showCon;
}
const halo = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false }));
halo.visible = false; scene.add(halo);

/* ------------------------------------------------------------------ Gaussian molecular surface (marching cubes, in a worker) */
const surfMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.28, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.18, transparent: true, opacity: S.surfOpacity, side: THREE.DoubleSide, depthWrite: false });
const surfGeo = new THREE.BufferGeometry();
const surfMesh = new THREE.Mesh(surfGeo, surfMat);
surfMesh.frustumCulled = false; surfMesh.renderOrder = 2; surfMesh.visible = false; scene.add(surfMesh);
function surfWorkerMain() {
  let edgeTable, triTable, field, cr, cg, cb;
  const CO = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
  const ED = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
  self.onmessage = (ev) => {
    const m = ev.data;
    if (m.type === 'init') { edgeTable = m.edge; triTable = m.tri; return; }
    const { pos, rad, col, h, id } = m, NAt = rad.length, K = 1.55, pad = 4.5;
    let mnx = 1e9, mny = 1e9, mnz = 1e9, mxx = -1e9, mxy = -1e9, mxz = -1e9;
    for (let a = 0; a < NAt; a++) {
      const x = pos[3 * a], y = pos[3 * a + 1], z = pos[3 * a + 2];
      if (x < mnx) mnx = x; if (y < mny) mny = y; if (z < mnz) mnz = z; if (x > mxx) mxx = x; if (y > mxy) mxy = y; if (z > mxz) mxz = z;
    }
    const ox = mnx - pad, oy = mny - pad, oz = mnz - pad;
    const nx = Math.ceil((mxx - mnx + 2 * pad) / h) + 1, ny = Math.ceil((mxy - mny + 2 * pad) / h) + 1, nz = Math.ceil((mxz - mnz + 2 * pad) / h) + 1;
    const NN = nx * ny * nz, sxy = nx * ny;
    if (!field || field.length < NN) { field = new Float32Array(NN); cr = new Float32Array(NN); cg = new Float32Array(NN); cb = new Float32Array(NN); }
    const f = field;
    f.fill(0, 0, NN); cr.fill(0, 0, NN); cg.fill(0, 0, NN); cb.fill(0, 0, NN);
    for (let a = 0; a < NAt; a++) {
      const R = rad[a], R2i = 1 / (R * R), cut = R * 1.9, cut2 = cut * cut;
      const x = pos[3 * a], y = pos[3 * a + 1], z = pos[3 * a + 2];
      const rr = col[3 * a], gg = col[3 * a + 1], bb = col[3 * a + 2];
      const x0 = Math.max(0, Math.floor((x - cut - ox) / h)), x1 = Math.min(nx - 1, Math.ceil((x + cut - ox) / h));
      const y0 = Math.max(0, Math.floor((y - cut - oy) / h)), y1 = Math.min(ny - 1, Math.ceil((y + cut - oy) / h));
      const z0 = Math.max(0, Math.floor((z - cut - oz) / h)), z1 = Math.min(nz - 1, Math.ceil((z + cut - oz) / h));
      for (let iz = z0; iz <= z1; iz++) {
        const dz = oz + iz * h - z, dz2 = dz * dz;
        for (let iy = y0; iy <= y1; iy++) {
          const dy = oy + iy * h - y, dyz = dy * dy + dz2;
          if (dyz > cut2) continue;
          let idx = iz * sxy + iy * nx + x0;
          for (let ix = x0; ix <= x1; ix++, idx++) {
            const dx = ox + ix * h - x, r2 = dx * dx + dyz;
            if (r2 > cut2) continue;
            const v = Math.exp(-K * (r2 * R2i - 1));
            f[idx] += v; cr[idx] += v * rr; cg[idx] += v * gg; cb[idx] += v * bb;
          }
        }
      }
    }
    let cap = 200000, cnt = 0;
    let P = new Float32Array(cap * 3), Nn = new Float32Array(cap * 3), Cc = new Float32Array(cap * 3);
    const vx = new Float32Array(12 * 9), val = new Float32Array(8), g8 = new Float32Array(24);
    const cOff = CO.map(([a, b, c]) => a + b * nx + c * sxy);
    const iso = 1.0;
    for (let iz = 0; iz < nz - 1; iz++) for (let iy = 0; iy < ny - 1; iy++) {
      let base = iz * sxy + iy * nx;
      for (let ix = 0; ix < nx - 1; ix++, base++) {
        let ci = 0;
        for (let q = 0; q < 8; q++) { const v = f[base + cOff[q]]; val[q] = v; if (v < iso) ci |= 1 << q; }
        if (ci === 0 || ci === 255) continue;
        const e = edgeTable[ci];
        for (let q = 0; q < 8; q++) {
          const id = base + cOff[q], jx = ix + CO[q][0], jy = iy + CO[q][1], jz = iz + CO[q][2];
          g8[3 * q] = f[jx < nx - 1 ? id + 1 : id] - f[jx > 0 ? id - 1 : id];
          g8[3 * q + 1] = f[jy < ny - 1 ? id + nx : id] - f[jy > 0 ? id - nx : id];
          g8[3 * q + 2] = f[jz < nz - 1 ? id + sxy : id] - f[jz > 0 ? id - sxy : id];
        }
        for (let ed = 0; ed < 12; ed++) {
          if (!(e & (1 << ed))) continue;
          const qa = ED[ed][0], qb = ED[ed][1], va = val[qa], vb = val[qb];
          const t = (iso - va) / (vb - va || 1e-9), s = 1 - t;
          const o = ed * 9, ia = base + cOff[qa], ib = base + cOff[qb];
          vx[o] = ox + (ix + CO[qa][0] * s + CO[qb][0] * t) * h;
          vx[o + 1] = oy + (iy + CO[qa][1] * s + CO[qb][1] * t) * h;
          vx[o + 2] = oz + (iz + CO[qa][2] * s + CO[qb][2] * t) * h;
          const gx = -(g8[3 * qa] * s + g8[3 * qb] * t), gy = -(g8[3 * qa + 1] * s + g8[3 * qb + 1] * t), gz = -(g8[3 * qa + 2] * s + g8[3 * qb + 2] * t);
          const gl = Math.hypot(gx, gy, gz) || 1; vx[o + 3] = gx / gl; vx[o + 4] = gy / gl; vx[o + 5] = gz / gl;
          const fa = va || 1e-9, fb = vb || 1e-9;
          vx[o + 6] = (cr[ia] / fa) * s + (cr[ib] / fb) * t; vx[o + 7] = (cg[ia] / fa) * s + (cg[ib] / fb) * t; vx[o + 8] = (cb[ia] / fa) * s + (cb[ib] / fb) * t;
        }
        for (let q = ci * 16; triTable[q] !== -1; q++) {
          if (cnt >= cap) {
            cap *= 2;
            const g = (old) => { const a = new Float32Array(cap * 3); a.set(old); return a; };
            P = g(P); Nn = g(Nn); Cc = g(Cc);
          }
          const o = triTable[q] * 9, w = 3 * cnt;
          P[w] = vx[o]; P[w + 1] = vx[o + 1]; P[w + 2] = vx[o + 2];
          Nn[w] = vx[o + 3]; Nn[w + 1] = vx[o + 4]; Nn[w + 2] = vx[o + 5];
          Cc[w] = vx[o + 6]; Cc[w + 1] = vx[o + 7]; Cc[w + 2] = vx[o + 8];
          cnt++;
        }
      }
    }
    self.postMessage({ id, cnt, P, N: Nn, C: Cc }, [P.buffer, Nn.buffer, Cc.buffer]);
  };
}
const surfWorker = new Worker(URL.createObjectURL(new Blob([`(${surfWorkerMain.toString()})()`], { type: 'text/javascript' })));
surfWorker.postMessage({ type: 'init', edge: edgeTable, tri: triTable });
const SV = { busy: false, pending: false, last: 0, cap: 0, P: null, N: null, C: null };
const sPos = new Float32Array(heavyIdx.length * 3), sRad = new Float32Array(heavyIdx.length), sCol = new Float32Array(heavyIdx.length * 3);
heavyIdx.forEach((a, k) => { sRad[k] = VDW[EL[a]] + 0.15; });
function requestSurface(now) {
  if (SV.busy) { SV.pending = true; return; }
  heavyIdx.forEach((a, k) => {
    const r = 3 * ARES[a];
    sPos[3 * k] = POS[3 * a]; sPos[3 * k + 1] = POS[3 * a + 1]; sPos[3 * k + 2] = POS[3 * a + 2];
    sCol[3 * k] = resCol[r]; sCol[3 * k + 1] = resCol[r + 1]; sCol[3 * k + 2] = resCol[r + 2];
  });
  SV.busy = true; SV.pending = false; SV.last = now;
  surfWorker.postMessage({ type: 'job', pos: sPos, rad: sRad, col: sCol, h: QUAL[S.quality].surf, id: now });
}
surfWorker.onmessage = (ev) => {
  const { cnt, P, N, C: Cc } = ev.data;
  SV.busy = false;
  if (cnt > SV.cap) {
    SV.cap = Math.ceil(cnt * 1.5);
    SV.P = new Float32Array(SV.cap * 3); SV.N = new Float32Array(SV.cap * 3); SV.C = new Float32Array(SV.cap * 3);
    surfGeo.setAttribute('position', new THREE.BufferAttribute(SV.P, 3).setUsage(THREE.DynamicDrawUsage));
    surfGeo.setAttribute('normal', new THREE.BufferAttribute(SV.N, 3).setUsage(THREE.DynamicDrawUsage));
    surfGeo.setAttribute('color', new THREE.BufferAttribute(SV.C, 3).setUsage(THREE.DynamicDrawUsage));
  }
  SV.P.set(P.subarray(0, cnt * 3)); SV.N.set(N.subarray(0, cnt * 3)); SV.C.set(Cc.subarray(0, cnt * 3));
  for (const k of ['position', 'normal', 'color']) { const at = surfGeo.getAttribute(k); at.clearUpdateRanges(); at.addUpdateRange(0, cnt * 3); at.needsUpdate = true; }
  surfGeo.setDrawRange(0, cnt);
  needsRender = true;
  if (SV.pending && surfMesh.visible) requestSurface(performance.now());
};

/* ------------------------------------------------------------------ post-processing & quality */
let composer = null, gtao = null;
function setupPost() {
  const q = QUAL[S.quality];
  const pr = Math.min(devicePixelRatio || 1, q.pr);
  renderer.setPixelRatio(pr);
  renderer.shadowMap.enabled = q.shadow;
  key.castShadow = q.shadow;
  for (const m of [ribbonMat, atomMat, bondMat, surfMat]) m.needsUpdate = true;
  if (composer) { composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); composer = null; gtao?.dispose?.(); gtao = null; }
  if (q.ao) {
    const w = stage.clientWidth, h = stage.clientHeight;
    const rt = new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: q.msaa });
    composer = new EffectComposer(renderer, rt);
    composer.setPixelRatio(pr);
    composer.addPass(new RenderPass(scene, camera));
    gtao = new GTAOPass(scene, camera, w, h);
    gtao.output = GTAOPass.OUTPUT.Default;
    gtao.blendIntensity = 1.0;
    gtao.updateGtaoMaterial({ radius: 3.2, distanceExponent: 1.6, thickness: 2.2, scale: 1.25, samples: S.quality === 'ultra' ? 24 : 16, distanceFallOff: 1, screenSpaceRadius: false });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, radiusExponent: 1, rings: 2, samples: 16 });
    composer.addPass(gtao);
    composer.addPass(new OutputPass());
  }
  resize();
}
function applyQuality(qn, manual) {
  S.quality = qn; if (manual) S.manualQ = true;
  setupRibbon(); setupAtomMeshes(); setupPost(); rebuildVisibility(); residueColours(); atomColours();
  S.dirty = true; syncChips();
}

/* ------------------------------------------------------------------ theme */
const probe = document.createElement('i'); probe.style.cssText = 'position:absolute;width:0;height:0;color:var(--scene);visibility:hidden'; document.body.appendChild(probe);
let darkScene = true;
function applyTheme() {
  const c = new THREE.Color(getComputedStyle(probe).color);
  scene.background = c; scene.fog.color.copy(c);
  darkScene = c.getHSL({}).l < 0.4;
  renderer.toneMappingExposure = darkScene ? 1.05 : 0.98;
  hemi.intensity = darkScene ? 0.55 : 0.8;
  needsRender = true; drawLandBase(); S.dirty = true;
}
new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

/* ------------------------------------------------------------------ per-frame update */
const cur = { Q: 0, rmsd: 0, rg: 0, hb: 0, time: 0, temp: 0 };
function interp(arr, ph) { const k = Math.floor(ph), t = ph - k; return lerp(arr[k], arr[Math.min(F - 1, k + 1)], t); }
let rgSmooth = 20;
function updateFrame(now) {
  const ph = S.ph;
  caAt(ph, A);
  const k = Math.floor(ph), t = ph - k, k2 = Math.min(F - 1, k + 1);
  for (let i = 0; i < n; i++) {
    hW[i] = lerp(HEL[k * n + i], HEL[k2 * n + i], t) / 255;
    sW[i] = lerp(STR[k * n + i], STR[k2 * n + i], t) / 255;
    qW[i] = lerp(QRES[k * n + i], QRES[k2 * n + i], t) / 255;
  }
  buildAtoms();
  hbonds();
  residueColours();
  if (ribbon.visible) updateRibbon();
  if (S.scheme === 'ss' || S.scheme === 'native' || S.hover >= 0 || S.colDirty) { atomColours(); S.colDirty = false; }
  updateAtoms();
  updateBeads();
  updateContacts();
  if (surfMesh.visible) requestSurface(now);
  if (S.hover >= 0) {
    halo.visible = true; halo.position.set(A[3 * S.hover], A[3 * S.hover + 1], A[3 * S.hover + 2]); halo.scale.setScalar(S.rep === 'spacefill' ? 5 : 3.2);
  } else halo.visible = false;
  for (const key_ of ['Q', 'rmsd', 'rg', 'hb', 'time', 'temp']) cur[key_] = interp(D[key_], ph);
  cur.hbLive = HB.length / 3;
}

/* ------------------------------------------------------------------ camera framing & lights */
function frameDistance() {
  const vf = THREE.MathUtils.degToRad(camera.fov), hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect);
  const f = Math.min(vf, hf);
  return (1.45 * rgSmooth + 5) / Math.sin(f / 2);
}
controls.addEventListener('start', () => { userDrag = true; if (S.autoRotate) { S.autoRotate = false; controls.autoRotate = false; syncChips(); } });
controls.addEventListener('end', () => { userDrag = false; S.zoomMul = camera.position.distanceTo(controls.target) / frameDistance(); });
let userDrag = false;
const v3 = new THREE.Vector3();
function placeLights() {
  const d = camera.position.distanceTo(controls.target);
  v3.set(-0.55, 0.75, 0.45).normalize().applyQuaternion(camera.quaternion).multiplyScalar(d * 1.5).add(controls.target);
  key.position.copy(v3); keyTarget.position.copy(controls.target);
  v3.set(0.6, -0.2, -1).normalize().applyQuaternion(camera.quaternion).multiplyScalar(d).add(controls.target);
  rim.position.copy(v3);
  const R = 1.9 * rgSmooth + 6, sc = key.shadow.camera;
  sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.near = Math.max(1, d * 1.5 - 3 * R); sc.far = d * 1.5 + 3 * R; sc.updateProjectionMatrix();
  scene.fog.near = d - 0.4 * R; scene.fog.far = d + 2.4 * R;
}

/* ------------------------------------------------------------------ 2D panels */
const dpr = () => Math.min(2, devicePixelRatio || 1);
function fitCanvas(cv) {
  const r = cv.getBoundingClientRect(), w = Math.max(1, Math.round(r.width * dpr())), h = Math.max(1, Math.round(r.height * dpr()));
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  return [w, h];
}
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
function rgba(col, a) { const [r, g, b] = col.getStyle().match(/\d+/g); return `rgba(${r},${g},${b},${a})`; }
function inkColor(alpha) { const c = getComputedStyle($('tl')).color; return c.replace('rgb(', 'rgba(').replace(')', `,${alpha})`); }

// timeline
const tl = $('tl');
const maxR = Math.max(...D.rmsd);
let tlHover = -1;
function drawTimeline() {
  const [W, H] = fitCanvas(tl), g = tl.getContext('2d'), p = dpr();
  g.clearRect(0, 0, W, H);
  const top = 6 * p, bot = H - 16 * p, x = (f) => (f / (F - 1)) * W;
  // annealing zone
  const ann = events.find((e) => e.t === '降溫退火');
  if (ann) { g.fillStyle = inkColor(0.06); g.fillRect(x(ann.f), top, W - x(ann.f), bot - top); }
  g.beginPath(); g.moveTo(0, bot);
  for (let f = 0; f < F; f++) g.lineTo(x(f), bot - D.Q[f] * (bot - top));
  g.lineTo(W, bot); g.closePath();
  const grd = g.createLinearGradient(0, top, 0, bot); grd.addColorStop(0, 'rgba(34,174,198,.5)'); grd.addColorStop(1, 'rgba(34,174,198,.04)');
  g.fillStyle = grd; g.fill();
  g.beginPath(); for (let f = 0; f < F; f++) g[f ? 'lineTo' : 'moveTo'](x(f), bot - D.Q[f] * (bot - top));
  g.strokeStyle = '#22aec6'; g.lineWidth = 1.6 * p; g.stroke();
  g.beginPath(); for (let f = 0; f < F; f++) g[f ? 'lineTo' : 'moveTo'](x(f), bot - (D.rmsd[f] / maxR) * (bot - top));
  g.strokeStyle = '#e65f3a'; g.lineWidth = 1.3 * p; g.setLineDash([4 * p, 3 * p]); g.stroke(); g.setLineDash([]);
  events.forEach((e, i) => {
    const ex = x(e.f), on = S.ph >= e.f - 0.5;
    g.fillStyle = i === tlHover ? '#ffffff' : on ? inkColor(0.9) : inkColor(0.35);
    g.save(); g.translate(ex, bot + 8 * p); g.rotate(Math.PI / 4); g.fillRect(-3.2 * p, -3.2 * p, 6.4 * p, 6.4 * p); g.restore();
  });
  const px = x(S.ph);
  g.fillStyle = inkColor(0.9); g.fillRect(px - p, 0, 2 * p, H);
  g.beginPath(); g.arc(px, top, 4.5 * p, 0, 7); g.fill();
}
function tlFrameAt(ev) { const r = tl.getBoundingClientRect(); return clamp((ev.clientX - r.left) / r.width, 0, 1) * (F - 1); }
let scrubbing = false;
tl.addEventListener('pointerdown', (ev) => { scrubbing = true; tl.setPointerCapture(ev.pointerId); setPlaying(false); seek(tlFrameAt(ev)); });
tl.addEventListener('pointermove', (ev) => {
  if (scrubbing) { seek(tlFrameAt(ev)); return; }
  const r = tl.getBoundingClientRect(), fx = tlFrameAt(ev), yy = ev.clientY - r.top;
  let best = -1, bd = 1e9;
  events.forEach((e, i) => { const d = Math.abs(e.f - fx) / (F - 1) * r.width; if (d < bd) { bd = d; best = i; } });
  tlHover = bd < 10 && yy > r.height - 22 ? best : -1;
  const tip = $('tlTip');
  if (tlHover >= 0) { tip.textContent = events[tlHover].t; tip.style.left = `${(events[tlHover].f / (F - 1)) * 100}%`; tip.hidden = false; } else tip.hidden = true;
  drawTimeline();
});
tl.addEventListener('pointerup', () => { scrubbing = false; if (tlHover >= 0) seek(events[tlHover].f); });
tl.addEventListener('pointerleave', () => { tlHover = -1; $('tlTip').hidden = true; drawTimeline(); });

// sequence strip
const sq = $('seq');
function drawSeq() {
  const [W, H] = fitCanvas(sq), g = sq.getContext('2d'), p = dpr();
  g.clearRect(0, 0, W, H);
  const cw = W / n, fk = Math.round(S.ph);
  g.font = `${Math.min(13 * p, cw * 0.78)}px "IBM Plex Sans", "Noto Sans TC", system-ui, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < n; i++) {
    const x0 = i * cw, code = SSC[fk * n + i];
    const hc = code === 3 ? COL_310 : COL_HELIX;
    const w = Math.max(hW[i], sW[i]);
    if (w > 0.05) {
      const c = hW[i] >= sW[i] ? hc : COL_STRAND;
      g.fillStyle = rgba(c, 0.18 + 0.55 * w);
      g.fillRect(x0 + 0.5 * p, 2 * p, cw - p, H - 10 * p);
    }
    g.fillStyle = i === S.hover ? '#fff' : inkColor(0.88);
    g.fillText(seq1[i], x0 + cw / 2, (H - 8 * p) / 2 + 2 * p);
    g.fillStyle = rgba(tmpC2.setRGB(resCol[3 * i], resCol[3 * i + 1], resCol[3 * i + 2]), 1);
    g.fillRect(x0 + 0.5 * p, H - 5 * p, (cw - p) * clamp(qW[i], 0.04, 1), 3 * p);
  }
}
sq.addEventListener('pointermove', (ev) => {
  const r = sq.getBoundingClientRect(), i = clamp(Math.floor(((ev.clientX - r.left) / r.width) * n), 0, n - 1);
  if (i !== S.hover) { S.hover = i; S.dirty = true; S.colDirty = true; }
  const ss = { C: Lx('無規捲曲', 'random coil'), H: Lx('α 螺旋', 'α helix'), E: Lx('β 股', 'β strand'), G: Lx('3₁₀ 螺旋', '3₁₀ helix') }[nativeSS[i]];
  const tip = $('seqTip');
  tip.textContent = Lx(`${seq1[i]}${i + 1} ${AA_ZH[D.seq[i]]} · 天然態：${ss} · 局部天然度 ${Math.round(qW[i] * 100)}%`, `${seq1[i]}${i + 1} ${AA_EN[D.seq[i]]} · native: ${ss} · local nativeness ${Math.round(qW[i] * 100)}%`);
  tip.hidden = false; tip.style.left = `${((i + 0.5) / n) * 100}%`;
});
sq.addEventListener('pointerleave', () => { S.hover = -1; S.dirty = true; S.colDirty = true; $('seqTip').hidden = true; });

// contact map
const cm = $('cmap');
const cmOff = document.createElement('canvas'); cmOff.width = cmOff.height = n;
const cmImg = cmOff.getContext('2d').createImageData(n, n);
function drawCmap() {
  const [W, H] = fitCanvas(cm), g = cm.getContext('2d');
  g.clearRect(0, 0, W, H);
  const m = Math.round(W * 0.06), s = (W - m) / n, px = cmImg.data;
  const bgA = darkScene ? [190, 225, 240, 12] : [19, 40, 52, 12];
  const dc = darkScene ? [130, 172, 200] : [30, 62, 92];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const o = 4 * (i * n + j);
    px[o] = bgA[0]; px[o + 1] = bgA[1]; px[o + 2] = bgA[2]; px[o + 3] = bgA[3];
    if (j < i) {
      const d = hyp(A[3 * i] - A[3 * j], A[3 * i + 1] - A[3 * j + 1], A[3 * i + 2] - A[3 * j + 2]);
      const v = clamp(1 - (d - 4) / 14, 0, 1);
      if (v > 0) { px[o] = dc[0]; px[o + 1] = dc[1]; px[o + 2] = dc[2]; px[o + 3] = Math.round(v * (darkScene ? 215 : 180)); }
    }
  }
  for (let k = 0; k < NCON; k++) {
    const i = CON[2 * k], j = CON[2 * k + 1], f = conFormed[k], o = 4 * (i * n + j);
    if (f > 0.5) { px[o] = 40; px[o + 1] = 205; px[o + 2] = 225; px[o + 3] = Math.round(255 * (0.45 + 0.55 * f)); }
    else { const c = darkScene ? 200 : 40; px[o] = c; px[o + 1] = c; px[o + 2] = c; px[o + 3] = 70; }
  }
  cmOff.getContext('2d').putImageData(cmImg, 0, 0);
  g.imageSmoothingEnabled = false;
  g.drawImage(cmOff, m, m, W - m, H - m);
  for (let i = 0; i < n; i++) {
    const c = nativeSS[i];
    if (c === 'C') continue;
    g.fillStyle = c === 'E' ? '#f2b330' : c === 'G' ? '#b25ad8' : '#e0457b';
    g.fillRect(m + i * s, 0, s + 0.5, m * 0.6); g.fillRect(0, m + i * s, m * 0.6, s + 0.5);
  }
}
// contact map: upper-right = the 159 native contacts (bright once formed), lower-left = live Cα distance map

// free-energy landscape
const ld = $('land');
const landBase = document.createElement('canvas');
const LAND_P = ['#fff3c4', '#ffc861', '#f2704e', '#b8336a', '#5a2a8a', '#1d1d3f'].map(C);
function drawLandBase() {
  const { nq, nr } = D.land;
  landBase.width = nq; landBase.height = nr;
  const g = landBase.getContext('2d'), img = g.createImageData(nq, nr);
  for (let r = 0; r < nr; r++) for (let q = 0; q < nq; q++) {
    const v = LAND[r * nq + q] / 255, o = 4 * ((nr - 1 - r) * nq + q);
    if (v >= 0.999) { img.data[o + 3] = 0; continue; }
    ramp(LAND_P, v, tmpC); const st = tmpC.getStyle().match(/\d+/g);
    img.data[o] = +st[0]; img.data[o + 1] = +st[1]; img.data[o + 2] = +st[2]; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}
function drawLand() {
  const [W, H] = fitCanvas(ld), g = ld.getContext('2d'), p = dpr();
  g.clearRect(0, 0, W, H);
  const L = 26 * p, B = 22 * p, w = W - L - 4 * p, h = H - B - 4 * p;
  g.imageSmoothingEnabled = true; g.drawImage(landBase, L, 4 * p, w, h);
  const { rgmin, rgmax } = D.land;
  const X = (q) => L + q * w, Y = (r) => 4 * p + (1 - (r - rgmin) / (rgmax - rgmin)) * h;
  g.beginPath();
  const kmax = Math.floor(S.ph);
  for (let k = 0; k <= kmax; k++) g[k ? 'lineTo' : 'moveTo'](X(D.Q[k]), Y(D.rg[k]));
  g.lineTo(X(cur.Q), Y(cur.rg));
  g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1.1 * p; g.stroke();
  g.beginPath(); g.arc(X(cur.Q), Y(cur.rg), 4.5 * p, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 2 * p; g.strokeStyle = '#22aec6'; g.stroke();
  g.fillStyle = inkColor(0.75); g.font = `${10.5 * p}px "IBM Plex Sans", "Noto Sans TC", system-ui, sans-serif`;
  g.textAlign = 'center'; g.fillText(tx('Q 天然接觸比例 →'), L + w / 2, H - 6 * p);
  g.fillText('0', L + 4 * p, H - 6 * p); g.fillText('1', L + w - 4 * p, H - 6 * p);
  g.save(); g.translate(10 * p, 4 * p + h / 2); g.rotate(-Math.PI / 2); g.fillText('Rg (Å) →', 0, 0); g.restore();
  g.textAlign = 'right'; g.fillText(String(Math.round(rgmax)), L - 3 * p, 12 * p); g.fillText(String(Math.round(rgmin)), L - 3 * p, 4 * p + h);
}

/* ------------------------------------------------------------------ HUD */
let evIdx = -1;
function updateHUD() {
  $('vQ').textContent = `${Math.round(cur.Q * 100)}%`;
  $('vR').textContent = `${cur.rmsd.toFixed(1)} Å`;
  $('vG').textContent = `${cur.rg.toFixed(1)} Å`;
  $('vH').textContent = String(cur.hbLive);
  $('vT').textContent = cur.temp.toFixed(2);
  $('vt').textContent = `${Math.round(cur.time).toLocaleString()} τ`;
  let hel = 0, str = 0; for (let i = 0; i < n; i++) { hel += hW[i]; str += sW[i]; }
  $('vS').textContent = `${Math.round((hel / n) * 100)}% / ${Math.round((str / n) * 100)}%`;
  let e = 0; for (let i = 0; i < events.length; i++) if (S.ph >= events[i].f - 0.5) e = i;
  if (e !== evIdx) {
    evIdx = e;
    const box = $('evt'); box.classList.remove('in'); void box.offsetWidth; box.classList.add('in');
    $('evtN').textContent = `${e + 1} / ${events.length}`;
    $('evtT').textContent = events[e].t; $('evtD').textContent = events[e].d;
    document.querySelectorAll('#evList li').forEach((li, i) => li.classList.toggle('on', i === e));
  }
  $('frameNo').textContent = `${Math.round(S.ph)} / ${F - 1}`;
}

/* ------------------------------------------------------------------ controls */
function seek(f) { S.ph = clamp(f, 0, F - 1); S.dirty = true; }
function setPlaying(p) {
  if (p && S.ph >= F - 1.001) S.ph = 0;
  S.playing = p; $('play').setAttribute('aria-label', p ? '暫停' : '播放'); $('play').dataset.state = p ? 'pause' : 'play';
}
$('play').addEventListener('click', () => setPlaying(!S.playing));
$('speed').addEventListener('change', (e) => { S.speed = +e.target.value; });
$('prevE').addEventListener('click', () => jumpEvent(-1));
$('nextE').addEventListener('click', () => jumpEvent(1));
function jumpEvent(dir) {
  const f = S.ph;
  const list = events.map((e) => e.f);
  let target = dir > 0 ? list.find((x) => x > f + 0.5) : [...list].reverse().find((x) => x < f - 0.5);
  if (target === undefined) target = dir > 0 ? F - 1 : 0;
  setPlaying(false); seek(target);
}
$('evList').innerHTML = events.map((e, i) => `<li><button data-f="${e.f}"><span class="n">${i + 1}</span><span>${e.t.replace(/[<>&]/g, '')}</span></button></li>`).join('');
$('evList').addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b) { setPlaying(false); seek(+b.dataset.f); } });

function chipGroup(id, keyName, onChange) {
  const el = $(id);
  el.addEventListener('click', (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    onChange(b.dataset.v); syncChips();
  });
}
chipGroup('repChips', 'rep', (v) => { S.rep = v; rebuildVisibility(); S.colDirty = true; S.dirty = true; });
chipGroup('colChips', 'scheme', (v) => { S.scheme = v; S.colDirty = true; S.dirty = true; });
chipGroup('qChips', 'quality', (v) => applyQuality(v, true));
chipGroup('togChips', null, (v) => {
  if (v === 'h') { S.showH = !S.showH; rebuildVisibility(); S.colDirty = true; }
  if (v === 'hb') S.showHB = !S.showHB;
  if (v === 'con') S.showCon = !S.showCon;
  if (v === 'rot') { S.autoRotate = !S.autoRotate; controls.autoRotate = S.autoRotate; }
  if (v === 'frame') { S.autoFrame = !S.autoFrame; if (S.autoFrame) S.zoomMul = 1; }
  if (v === 'loop') S.loop = !S.loop;
  S.dirty = true;
});
function syncChips() {
  const set = (id, val) => document.querySelectorAll(`#${id} button`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === val)));
  set('repChips', S.rep); set('colChips', S.scheme); set('qChips', S.quality);
  const tog = { h: S.showH, hb: S.showHB, con: S.showCon, rot: S.autoRotate, frame: S.autoFrame, loop: S.loop };
  document.querySelectorAll('#togChips button').forEach((b) => b.setAttribute('aria-pressed', String(!!tog[b.dataset.v])));
  const leg = { rainbow: '藍＝N 端 → 紅＝C 端', ss: '<i style="--c:#e0457b"></i>α 螺旋 <i style="--c:#b25ad8"></i>3₁₀ <i style="--c:#f2b330"></i>β 股 <i style="--c:#a9b4ba"></i>捲曲（每幀即時 DSSP）', native: '灰＝尚未就位；亮色＝已鎖進天然接觸（黃早→紫晚）', hydro: '<i style="--c:#d9662a"></i>疏水 ↔ <i style="--c:#1c8aa6"></i>親水（Kyte–Doolittle）' };
  $('legend').innerHTML = leg[S.scheme];
}
$('surfOp').addEventListener('input', (e) => { S.surfOpacity = +e.target.value; surfMat.opacity = S.surfOpacity; surfMat.depthWrite = S.surfOpacity > 0.97; surfMat.transparent = S.surfOpacity <= 0.97; surfMat.needsUpdate = true; needsRender = true; });
$('resetCam').addEventListener('click', () => { camera.position.set(28, 18, 62); controls.target.set(0, 0, 0); S.zoomMul = 1; S.autoFrame = true; syncChips(); });

addEventListener('keydown', (e) => {
  if (e.target.closest('input,select,textarea')) return;
  if (e.code === 'Space') { e.preventDefault(); setPlaying(!S.playing); }
  else if (e.key === 'ArrowRight') { setPlaying(false); seek(S.ph + (e.shiftKey ? 10 : 1)); }
  else if (e.key === 'ArrowLeft') { setPlaying(false); seek(S.ph - (e.shiftKey ? 10 : 1)); }
  else if (e.key === ']') jumpEvent(1);
  else if (e.key === '[') jumpEvent(-1);
});

/* ------------------------------------------------------------------ resize & loop */
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  if (composer) composer.setSize(w, h);
  needsRender = true; drawTimeline(); drawSeq(); drawCmap(); drawLand();
}
const ro = new ResizeObserver(() => resize()); ro.observe(stage);

let needsRender = true, last = performance.now(), panelClock = 0;
const ft = []; let govClock = 0;
function render() { if (composer) composer.render(); else renderer.render(scene, camera); }
function tick(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (S.playing) {
    S.ph += dt * S.fps * S.speed;
    if (S.ph >= F - 1) { if (S.loop) S.ph = 0; else { S.ph = F - 1; setPlaying(false); if (!userDrag) { S.autoRotate = true; controls.autoRotate = true; syncChips(); } } }
    S.dirty = true;
  }
  let rgTarget = 0;
  if (S.dirty) { updateFrame(now); S.dirty = false; needsRender = true; }
  { let cx = 0, cy = 0, cz = 0; for (let i = 0; i < n; i++) { cx += A[3 * i]; cy += A[3 * i + 1]; cz += A[3 * i + 2]; } cx /= n; cy /= n; cz /= n;
    let r2 = 0; for (let i = 0; i < n; i++) r2 = Math.max(r2, (A[3 * i] - cx) ** 2 + (A[3 * i + 1] - cy) ** 2 + (A[3 * i + 2] - cz) ** 2);
    rgTarget = Math.max(0.5 * Math.sqrt(r2) + 0.75 * cur.rg, 11); }
  const prevRg = rgSmooth; rgSmooth += (rgTarget - rgSmooth) * Math.min(1, dt * 1.6);
  if (S.autoFrame && !userDrag) {
    const want = frameDistance() * S.zoomMul;
    const off = camera.position.clone().sub(controls.target), d = off.length();
    const nd = d + (want - d) * Math.min(1, dt * 1.8);
    if (Math.abs(nd - d) > 0.01) { camera.position.copy(controls.target).add(off.multiplyScalar(nd / d)); needsRender = true; }
  }
  if (Math.abs(prevRg - rgSmooth) > 1e-3) needsRender = true;
  if (controls.update()) needsRender = true;
  if (needsRender) { placeLights(); render(); needsRender = false; }
  if (now - panelClock > 60) { panelClock = now; updateHUD(); drawTimeline(); drawSeq(); drawCmap(); drawLand(); }
  // adaptive quality governor
  if (!S.manualQ && (S.playing || S.autoRotate)) {
    ft.push(dt); if (ft.length > 120) ft.shift();
    govClock += dt;
    if (govClock > 4 && ft.length === 120) {
      const avg = ft.reduce((a, b) => a + b, 0) / ft.length;
      if (avg > 0.028 && S.quality !== 'fast') {
        const to = S.quality === 'ultra' ? 'high' : 'fast';
        applyQuality(to, false); toast(Lx(`為了維持流暢，畫質自動調為「${to === 'high' ? '精細' : '流暢'}」——可隨時切回`, `Quality set to “${to === 'high' ? 'Detailed' : 'Smooth'}” to keep things smooth — switch back any time`));
        ft.length = 0; govClock = 0;
      }
    }
  }
  $('fps').textContent = ft.length > 10 ? `${Math.round(1 / (ft.slice(-30).reduce((a, b) => a + b, 0) / Math.min(30, ft.length)))} fps` : '';
  requestAnimationFrame(tick);
}
function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => (t.hidden = true), 4200); }

/* ------------------------------------------------------------------ boot */
applyQuality(S.quality, false);
applyTheme();
syncChips();
updateFrame(performance.now());
rgSmooth = 20;
{ const off = camera.position.clone().sub(controls.target); camera.position.copy(controls.target).add(off.setLength(frameDistance())); }
$('loading').hidden = true;
requestAnimationFrame(tick);
setTimeout(() => { if (S.ph === 0 && !scrubbing) setPlaying(true); }, 900);
window.__top7 = window.__fold = { S, seek, setPlaying, applyQuality, F, bench: (rep) => {
  const out = {}; let t = performance.now();
  for (let k = 0; k < 40; k++) { S.ph = k * 17.3; caAt(S.ph, A); buildAtoms(); } out.build = (performance.now() - t) / 40;
  t = performance.now(); for (let k = 0; k < 40; k++) hbonds(); out.hb = (performance.now() - t) / 40;
  t = performance.now(); for (let k = 0; k < 40; k++) updateRibbon(); out.ribbon = (performance.now() - t) / 40;
  t = performance.now(); for (let k = 0; k < 10; k++) { drawCmap(); drawLand(); drawSeq(); drawTimeline(); } out.panels = (performance.now() - t) / 10;
  return out; } };

/* ------------------------------------------------------------------ Top7 extras: F(Q) vs ubiquitin, formation order */
const X7 = await (await fetch('top7_extra.json')).json();
function cssv(n, d) { return getComputedStyle(document.body).getPropertyValue(n).trim() || d; }
function drawFQ() {
  const cv = $('fq'); if (!cv) return; const g = cv.getContext('2d'), W = cv.width, H = cv.height, mut = cssv('--muted', '#888');
  g.clearRect(0, 0, W, H);
  const x0 = 26, x1 = W - 8, y0 = H - 22, y1 = 10, Fmax = 5.5, X = (q) => x0 + q * (x1 - x0), Y = (f) => y0 - (Math.min(f, Fmax) / Fmax) * (y0 - y1);
  g.strokeStyle = mut; g.globalAlpha = 0.5; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, y1); g.lineTo(x0, y0); g.lineTo(x1, y0); g.stroke(); g.globalAlpha = 1;
  g.fillStyle = mut; g.font = '10.5px sans-serif'; g.textAlign = 'center';
  for (const q of [0, 0.5, 1]) g.fillText(String(q), X(q), H - 8);
  g.fillText('Q →', X(0.78), H - 8); g.textAlign = 'right'; g.fillText('F', x0 - 5, y1 + 8); g.fillText('0', x0 - 4, y0);
  for (const [lab, q] of X7.basins) { g.fillStyle = mut; g.textAlign = 'center'; g.fillText(lab, X(q), y0 - 4); }
  const curve = (c, col, w, dash) => { g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash || []); g.beginPath(); let on = false; c.q.forEach((q, i) => { const f = c.F[i]; if (f == null) { on = false; return; } const x = X(q), y = Y(f); on ? g.lineTo(x, y) : g.moveTo(x, y); on = true; }); g.stroke(); g.setLineDash([]); };
  const SER = [['ubq', '#9fb1bc', 1.6, [4, 3]], ['top7', '#e0457b', 2.3], ['top7b', '#f0a030', 2.3]];
  let ly = y1 + 2; g.textAlign = 'left'; g.font = '10.5px sans-serif';
  for (const [k, col, w, dash] of SER) { const c = X7.fq[k]; if (!c) continue; curve(c, col, w, dash); g.fillStyle = col; g.fillText(Lx(c.zh, c.en), X(0.55), ly + 8); ly += 13; }
}
function drawOrd() {
  const cv = $('ord'); if (!cv) return; const g = cv.getContext('2d'), W = cv.width, H = cv.height, mut = cssv('--muted', '#888');
  g.clearRect(0, 0, W, H);
  const rows = X7.order, lab = 118, x0 = lab + 4, x1 = W - 10, rh = (H - 22) / rows.length, X = (u) => x0 + u * (x1 - x0);
  g.font = '11px sans-serif'; g.textBaseline = 'middle';
  rows.forEach((r, i) => {
    const y = 6 + i * rh + rh / 2;
    g.fillStyle = r.half === 'C' ? '#e0457b' : r.half === 'N' ? '#5aa0d6' : mut; g.textAlign = 'right'; g.fillText(Lx(r.zh, r.en), lab, y);
    g.strokeStyle = mut; g.globalAlpha = 0.25; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); g.globalAlpha = 1;
    g.fillStyle = r.half === 'C' ? 'rgba(224,69,123,.55)' : r.half === 'N' ? 'rgba(90,160,214,.6)' : 'rgba(150,150,150,.6)';
    for (const u of r.u) { g.beginPath(); g.arc(X(u), y, 3, 0, 7); g.fill(); }
    g.fillStyle = '#111'; g.fillRect(X(r.med) - 1, y - rh * 0.32, 2.5, rh * 0.64);
  });
  g.fillStyle = mut; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillText(Lx('開始', 'start'), X(0), H - 3); g.fillText(Lx('摺好', 'folded'), X(1), H - 3); g.fillText(Lx('成形時刻 ÷ 摺好時刻', 'formation time ÷ folding time'), X(0.5), H - 3);
}
$('fqNote').textContent = Lx(
  `同一個模型、同一套參數。泛素在摺疊溫度只有「未摺疊 U」和「摺好 N」兩個谷，是典型的兩態摺疊。Top7 卻有三個谷：T = 1.00 時 ${X7.ufrac}% 的時間在 U、${X7.ifrac}% 停在中間態 I（Q ≈ 0.4–0.65），只有 ${X7.nfrac}% 在 N；降到 T = 0.97，換成 I（${X7.cI}%）與 N（${X7.cN}%）並存。沒有一個溫度能讓它像泛素那樣只剩兩態。`,
  `Same model, same parameters. At its folding temperature ubiquitin has only two basins, unfolded U and folded N — classic two-state folding. Top7 has three: at T = 1.00 it spends ${X7.ufrac}% of the time in U, ${X7.ifrac}% in the intermediate I (Q ≈ 0.4–0.65) and only ${X7.nfrac}% in N; at T = 0.97 it is I (${X7.cI}%) and N (${X7.cN}%) that coexist. No temperature reduces it to two states as for ubiquitin.`);
$('ordNote').textContent = Lx(
  `${X7.nRuns} 次獨立摺疊（T = 0.90，其中 ${X7.nFolded} 次在 800 萬步內摺好）。每個點是一次摺疊，黑線是中位數。紅＝C 端半（β3–α2–β4–β5），藍＝N 端半（β1–β2–α1）。`,
  `${X7.nRuns} independent folding runs (T = 0.90; ${X7.nFolded} folded within 8 million steps). Each dot is one run, the black tick is the median. Red = C-terminal half (β3–α2–β4–β5), blue = N-terminal half (β1–β2–α1).`);
drawFQ(); drawOrd();
new MutationObserver(() => { drawFQ(); drawOrd(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
