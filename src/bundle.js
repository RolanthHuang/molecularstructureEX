import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ribbonGeometry, mergeGeos } from './ribbon.js';
import { initI18n, t as tx, L as Lx, rz } from './i18n.js';
import DICT from './dict/bundle.js';
initI18n(DICT);
import { initFormulas } from './formulas.js'; initFormulas('bundle');

const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ease = (u) => u * u * (3 - 2 * u);
const easeOut = (u) => 1 - (1 - u) ** 3;
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const C = (h) => new THREE.Color(h);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ------------------------------------------------------------------ state & renderer */
const mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const S = { k: 'bundle', rib: true, real: true, core: true, ax: true, cut: 2.5, t: 0, lift: 0.5, playing: false, quality: mobile ? 'high' : 'ultra', manualQ: false, autoRotate: false, hover: -1 };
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

const D = await (await fetch('bundle_data.json')).json();
const D2R = Math.PI / 180, W1 = 102.857;
const HC = ['#e7849f', '#5aa0d6', '#6fcf94', '#e0a45a', '#c28be0', '#5fd1d1'].map(C);
const COLA = C('#ffd24a'), COLD = C('#ff7a45');
const ELC = { C: C('#c3cbd0'), N: C('#3d6be3'), O: C('#e3402e'), S: C('#f3c53a') };
const root = new THREE.Group(); root.rotation.x = -Math.PI / 2; scene.add(root);
const UP = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Sv = new THREE.Vector3(), tmpV3 = new THREE.Vector3();
const realMat = phys({ clearcoat: 0.5, transparent: true, opacity: 0.85, clippingPlanes: [clip] });
const coreMat = phys({ clearcoat: 0.8, roughness: 0.25, clippingPlanes: [clip] });
const cenMat = phys({ transparent: true, opacity: 0.28, depthWrite: false, roughness: 0.3, clippingPlanes: [clip] });
const axMat = new THREE.MeshStandardMaterial({ color: 0x9fb1bc, emissive: 0x9fb1bc, emissiveIntensity: 0.4, transparent: true, opacity: 0.6 });
const CORE_RN = { ILE: 'Ile', LEU: 'Leu', VAL: 'Val', ALA: 'Ala', ASN: 'Asn' };
// custom scaffold: heptad g a b c d e f  (t = 0 is "g", as in GCN4 residue 1)
const SCAF = { b: 'GLU', c: 'ALA', e: 'GLU', f: 'LYS', g: 'LYS' };
const HEP = (t) => 'abcdefg'[(((t - 1) % 7) + 7) % 7];
const NNDIST = 10.8, PDEF = { 2: 145, 3: 172, 4: 200, 5: 220, 6: 240 };
const R0DEF = (n) => (n === 2 ? 4.9 : +(NNDIST / (2 * Math.sin(Math.PI / n))).toFixed(2));

const P = { mode: 0, n: 2, R0: 4.9, P: 145, phi: 98, phi2: 98, Lh: 4, ori: 'par', a: 'ILE', d: 'LEU' };
let ribG = null, coreG = null, cenG = null, realG = null, axG = null, labels = [], G = null, CK = null;
const REF = () => (P.mode < D.refs.length ? D.refs[P.mode] : null);

/* ---------------- generator (identical to the Python fit) ---------------- */
function gen(n, R0, Pp, phis, L, orient, dz) {
  const d = D.rise, al = Math.atan2(2 * Math.PI * R0, Pp), kap = (d * Math.sin(al)) / R0, hz = d * Math.cos(al);
  const out = {}; for (const a of ['N', 'CA', 'C', 'O', 'CB']) out[a] = new Float32Array(n * L * 3);
  for (let k = 0; k < n; k++) {
    const th0 = (2 * Math.PI * k) / n, sg = orient[k];
    for (let t = 0; t < L; t++) {
      const s = sg * (t - (L - 1) / 2) + dz[k] / hz, th = th0 - s * kap, ct = Math.cos(th), st = Math.sin(th);
      const cx = R0 * ct, cy = R0 * st, cz = s * hz;
      let Tx = R0 * st * kap * sg, Ty = -R0 * ct * kap * sg, Tz = hz * sg; const tl = Math.hypot(Tx, Ty, Tz); Tx /= tl; Ty /= tl; Tz /= tl;
      let ux = ct, uy = st, uz = 0; const ud = ux * Tx + uy * Ty; ux -= Tx * ud; uy -= Ty * ud; uz -= Tz * ud; const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
      const vx = Ty * uz - Tz * uy, vy = Tz * ux - Tx * uz, vz = Tx * uy - Ty * ux;
      const o = 3 * (k * L + t);
      for (const a in out) {
        const [r, dp, zz] = D.off[a], ps = (W1 * t + phis[k] + dp) * D2R, c = r * Math.cos(ps), sn = r * Math.sin(ps);
        out[a][o] = cx + c * ux + sn * vx + zz * Tx; out[a][o + 1] = cy + c * uy + sn * vy + zz * Ty; out[a][o + 2] = cz + c * uz + sn * vz + zz * Tz;
      }
    }
  }
  return out;
}
/* ---------------- Kabsch RMSD via Horn's quaternion (Jacobi eigen, 4×4) ---------------- */
function rmsdFit(A, B, n) {
  let ca = [0, 0, 0], cb = [0, 0, 0];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { ca[k] += A[3 * i + k] / n; cb[k] += B[3 * i + k] / n; }
  const Sm = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; let ga = 0, gb = 0;
  for (let i = 0; i < n; i++) {
    const a = [A[3 * i] - ca[0], A[3 * i + 1] - ca[1], A[3 * i + 2] - ca[2]], b = [B[3 * i] - cb[0], B[3 * i + 1] - cb[1], B[3 * i + 2] - cb[2]];
    ga += a[0] * a[0] + a[1] * a[1] + a[2] * a[2]; gb += b[0] * b[0] + b[1] * b[1] + b[2] * b[2];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) Sm[r][c] += a[r] * b[c];
  }
  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = Sm;
  const N = [[xx + yy + zz, yz - zy, zx - xz, xy - yx], [yz - zy, xx - yy - zz, xy + yx, zx + xz], [zx - xz, xy + yx, -xx + yy - zz, yz + zy], [xy - yx, zx + xz, yz + zy, -xx - yy + zz]];
  for (let sweep = 0; sweep < 40; sweep++) {
    let off = 0; for (let p = 0; p < 4; p++) for (let q = p + 1; q < 4; q++) off += N[p][q] ** 2; if (off < 1e-12) break;
    for (let p = 0; p < 4; p++) for (let q = p + 1; q < 4; q++) {
      if (Math.abs(N[p][q]) < 1e-14) continue;
      const th = (N[q][q] - N[p][p]) / (2 * N[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < 4; k++) { const a = N[k][p], b = N[k][q]; N[k][p] = c * a - s * b; N[k][q] = s * a + c * b; }
      for (let k = 0; k < 4; k++) { const a = N[p][k], b = N[q][k]; N[p][k] = c * a - s * b; N[q][k] = s * a + c * b; }
    }
  }
  const lam = Math.max(N[0][0], N[1][1], N[2][2], N[3][3]);
  return Math.sqrt(Math.max(0, (ga + gb - 2 * lam) / n));
}
/* ---------------- current design ---------------- */
function design() {
  const R = REF();
  if (R) {
    const phis = R.phis.map((p, k) => p + (P.phi - R.phi)), L = R.L;
    return { n: R.n, L, R0: P.R0, P: P.P, phis, orient: R.orient, dz: R.dz, rn: R.hel.map((h) => h.rn), hep: R.hel.map((h) => h.hep) };
  }
  const n = P.n, L = P.Lh * 7 + 2, orient = [...Array(n)].map((_, k) => (P.ori === 'anti' && k % 2 ? -1 : 1));
  const phis = orient.map((o) => (o > 0 ? P.phi : P.phi2));
  const hep = [...Array(n)].map(() => [...Array(L)].map((_, t) => HEP(t)).join(''));
  const rn = hep.map((h) => [...h].map((c) => (c === 'a' ? P.a : c === 'd' ? P.d : SCAF[c])));
  return { n, L, R0: P.R0, P: P.P, phis, orient, dz: Array(n).fill(0), rn, hep };
}
/* ---------------- geometric checks (thresholds from the four real structures) ---------------- */
function checks(g, ds) {
  const { n, L } = ds, BB = ['N', 'CA', 'C', 'O'];
  const at = (a, k, t) => [g[a][3 * (k * L + t)], g[a][3 * (k * L + t) + 1], g[a][3 * (k * L + t) + 2]];
  const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  let bb = 1e9, cb = 1e9; const coreD = [], inw = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let t = 0; t < L; t++) for (let u = 0; u < L; u++) {
    const dcb = dist(at('CB', i, t), at('CB', j, u)); if (dcb < cb) cb = dcb;
    if (dcb > 12) continue;
    for (const a of BB) for (const b of BB) { const dd = dist(at(a, i, t), at(b, j, u)); if (dd < bb) bb = dd; }
  }
  for (let i = 0; i < n; i++) for (let t = 0; t < L; t++) {
    const h = ds.hep[i][t]; if (h !== 'a' && h !== 'd') continue;
    let m = 1e9; const p = at('CB', i, t);
    for (let j = 0; j < n; j++) if (j !== i) for (let u = 0; u < L; u++) m = Math.min(m, dist(p, at('CB', j, u)));
    coreD.push(m);
    const ca = at('CA', i, t), vx = p[0] - ca[0], vy = p[1] - ca[1], wx = -ca[0], wy = -ca[1];
    inw.push(Math.acos(clamp((vx * wx + vy * wy) / (Math.hypot(vx, vy) * Math.hypot(wx, wy) || 1), -1, 1)) / D2R);
  }
  // axial cavity: backbone atoms (1.7 Å) + side-chain centroid spheres
  const pts = [], rad = [];
  for (let k = 0; k < n; k++) for (let t = 0; t < L; t++) {
    for (const a of BB) { pts.push(at(a, k, t)); rad.push(1.7); }
    const ca = at('CA', k, t), c = at('CB', k, t), rn = ds.rn[k][t], v = [c[0] - ca[0], c[1] - ca[1], c[2] - ca[2]], l = Math.hypot(...v), dd = D.cent[rn] || 1.52;
    pts.push([ca[0] + (v[0] / l) * dd, ca[1] + (v[1] / l) * dd, ca[2] + (v[2] / l) * dd]); rad.push(D.rad[rn] || 2);
  }
  let zmin = 1e9, zmax = -1e9; for (const p of pts) { zmin = Math.min(zmin, p[2]); zmax = Math.max(zmax, p[2]); }
  let cav = 0, cavZ = 0;
  for (let z = zmin + 6; z < zmax - 6; z += 0.5) {
    let f = 1e9; for (let i = 0; i < pts.length; i++) { const dz = Math.abs(pts[i][2] - z); if (dz >= rad[i]) continue; f = Math.min(f, Math.hypot(pts[i][0], pts[i][1]) - Math.sqrt(rad[i] * rad[i] - dz * dz)); }
    if (f < 1e8 && f > cav) { cav = f; cavZ = z; }
  }
  const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN);
  return { bb, cb, core: mean(coreD), inw: mean(inw), cav, cavZ, zmin, zmax };
}
const LIM = {
  bb: { g: (v) => v >= 4, y: (v) => v >= 3, ref: '5.8–7.5' }, cb: { g: (v) => v >= 3.5, y: (v) => v >= 3, ref: '3.8–5.8' },
  core: { g: (v) => v >= 4.3 && v <= 6.8, y: (v) => v >= 3.8 && v <= 8, ref: '4.9–6.3' }, inw: { g: (v) => v <= 60, y: (v) => v <= 90, ref: '34–50°' },
  cav: { g: (v) => v <= 3.6, y: (v) => v <= 4.5, ref: '1.4–3.5' },
};
const grade = (k, v) => (LIM[k].g(v) ? 'g' : LIM[k].y(v) ? 'y' : 'r');
const GC = { g: '#3fbf7f', y: '#f0b030', r: '#e5484d' };

/* ---------------- 3D build ---------------- */
function cylM(a, b, r) { const d = b.clone().sub(a); const l = d.length() || 1e-6; Q.setFromUnitVectors(UP, d.multiplyScalar(1 / l)); Sv.set(r, l, r); return M.compose(a, Q, Sv); }
function disposeObj(o) { if (!o) return; o.traverse((x) => { if (x.geometry) x.geometry.dispose(); }); o.removeFromParent(); }
function buildReal() {
  disposeObj(realG); realG = null; const R = REF(); if (!R) return;
  const q = QUAL[S.quality], x = R.x, na = R.el.length, pb = R.bonds, rs = 0.16;
  const g = new THREE.Group();
  const ps = new THREE.InstancedMesh(new THREE.SphereGeometry(1, q.seg >> 1, q.seg >> 2), realMat, na), pc = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).translate(0, 0.5, 0), realMat, pb.length);
  ps.frustumCulled = pc.frustumCulled = false;
  const P3 = (i) => new THREE.Vector3(x[3 * i], x[3 * i + 1], x[3 * i + 2]), cc = (e) => (e === 'C' ? C('#aab4ba') : ELC[e] || ELC.C);
  for (let i = 0; i < na; i++) { M.makeScale(rs, rs, rs).setPosition(x[3 * i], x[3 * i + 1], x[3 * i + 2]); ps.setMatrixAt(i, M); ps.setColorAt(i, cc(R.el[i])); }
  for (let b = 0; b < pb.length; b += 2) { const a1 = pb[b], a2 = pb[b + 1], pa = P3(a1), pq = P3(a2), mid = pa.clone().add(pq).multiplyScalar(0.5); pc.setMatrixAt(b, cylM(pa, mid, rs)); pc.setColorAt(b, cc(R.el[a1])); pc.setMatrixAt(b + 1, cylM(pq, mid, rs)); pc.setColorAt(b + 1, cc(R.el[a2])); }
  g.add(ps, pc); realG = g; root.add(realG);
}
function rebuild() {
  const ds = design(); G = gen(ds.n, ds.R0, ds.P, ds.phis, ds.L, ds.orient, ds.dz); CK = checks(G, ds); CK.ds = ds;
  const R = REF(); CK.rmsd = R ? rmsdFit(G.CA, R.ca, ds.n * ds.L) : null;
  disposeObj(ribG); disposeObj(coreG); disposeObj(cenG); disposeObj(axG);
  const q = QUAL[S.quality], { n, L } = ds;
  const sub = (A, k) => A.slice(3 * k * L, 3 * (k + 1) * L);
  ribG = new THREE.Mesh(mergeGeos([...Array(n)].map((_, k) => {
    const col = new Float32Array(L * 3); for (let t = 0; t < L; t++) { const c = HC[k % HC.length]; col[3 * t] = c.r; col[3 * t + 1] = c.g; col[3 * t + 2] = c.b; }
    return ribbonGeometry({ ca: sub(G.CA, k), c: sub(G.C, k), o: sub(G.O, k), ss: 'H'.repeat(L), colors: col, sps: q.sps, M: q.prof });
  })), ribMat); root.add(ribG);
  const core = []; for (let k = 0; k < n; k++) for (let t = 0; t < L; t++) { const h = ds.hep[k][t]; if (h === 'a' || h === 'd') core.push([k, t, h]); }
  coreG = new THREE.InstancedMesh(new THREE.SphereGeometry(1, q.seg, Math.round(q.seg * 0.7)), coreMat, core.length); coreG.frustumCulled = false;
  cenG = new THREE.InstancedMesh(new THREE.SphereGeometry(1, q.seg, Math.round(q.seg * 0.7)), cenMat, core.length); cenG.frustumCulled = false;
  core.forEach(([k, t, h], i) => {
    const o = 3 * (k * L + t), ca = new THREE.Vector3(G.CA[o], G.CA[o + 1], G.CA[o + 2]), cbv = new THREE.Vector3(G.CB[o], G.CB[o + 1], G.CB[o + 2]);
    M.makeScale(0.8, 0.8, 0.8).setPosition(cbv); coreG.setMatrixAt(i, M); coreG.setColorAt(i, h === 'a' ? COLA : COLD);
    const rn = ds.rn[k][t], cen = cbv.clone().sub(ca).normalize().multiplyScalar(D.cent[rn] || 1.52).add(ca), r = D.rad[rn] || 2;
    M.makeScale(r, r, r).setPosition(cen); cenG.setMatrixAt(i, M); cenG.setColorAt(i, h === 'a' ? COLA : COLD);
  });
  root.add(coreG, cenG);
  const len = CK.zmax - CK.zmin + 10;
  axG = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, len, 8).rotateX(Math.PI / 2), axMat); axG.position.set(0, 0, (CK.zmax + CK.zmin) / 2); root.add(axG);
  labels = [...Array(n)].map((_, k) => { const o = 3 * (k * L + (ds.orient[k] > 0 ? L - 1 : 0)); return { t: `H${k + 1}${ds.orient[k] > 0 ? '↑' : '↓'}`, p: new THREE.Vector3(G.CA[o], G.CA[o + 1], G.CA[o + 2]).multiplyScalar(1.25) }; });
  applyVis(); renderPanel(); drawWheel(); needsRender = true;
}
let pend = false;
function schedule() { if (pend) return; pend = true; requestAnimationFrame(() => { pend = false; rebuild(); }); }
let first = true;
function load() { buildReal(); rebuild(); if (first) { first = false; frameCam(true, true); } }
function applyVis() { if (ribG) ribG.visible = S.rib; if (realG) realG.visible = S.real; if (coreG) coreG.visible = cenG.visible = S.core; if (axG) axG.visible = S.ax; }

/* ---------------- panel ---------------- */
const f1 = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '—');
function renderPanel() {
  const R = REF(), ds = CK.ds;
  $('dChips').innerHTML = [...D.refs.map((r, i) => `<button type="button" data-i="${i}" aria-pressed="${P.mode === i}"><span>${esc(tx(r.name))}</span><small>${r.id} · n = ${r.n}</small></button>`), `<button type="button" data-i="${D.refs.length}" aria-pressed="${!R}"><span>${esc(tx('自訂設計'))}</span><small>${esc(Lx('假設性', 'hypothetical'))}</small></button>`].join('');
  if (R) {
    $('dName').textContent = Lx(R.title, R.titleEn); $('dTarget').textContent = Lx(R.sub, R.subEn);
  } else {
    $('dName').textContent = Lx(`自訂：${ds.n} 條螺旋 · 核心 a = ${CORE_RN[P.a]}、d = ${CORE_RN[P.d]}`, `Custom: ${ds.n} helices · core a = ${CORE_RN[P.a]}, d = ${CORE_RN[P.d]}`);
    $('dTarget').textContent = Lx(`${P.ori === 'anti' ? '上下交錯（反平行）' : '全部平行'} · 每條 ${ds.L} 個殘基 · 七肽骨架 g–a–b–c–d–e–f = Lys–a–Glu–Ala–d–Glu–Lys`, `${P.ori === 'anti' ? 'alternating up/down (antiparallel)' : 'all parallel'} · ${ds.L} residues per helix · heptad g–a–b–c–d–e–f = Lys–a–Glu–Ala–d–Glu–Lys`);
  }
  const rows = [
    ['bb', Lx('主鏈最近距離', 'Closest backbone atoms'), CK.bb, 'Å'], ['cb', Lx('Cβ 最近距離', 'Closest Cβ pair'), CK.cb, 'Å'],
    ['core', Lx('核心 Cβ 鄰距（a/d）', 'Core Cβ neighbour distance (a/d)'), CK.core, 'Å'], ['inw', Lx('核心朝向偏角', 'Core facing angle'), CK.inw, '°'], ['cav', Lx('軸心最大空洞半徑', 'Largest axial cavity radius'), CK.cav, 'Å'],
  ];
  const gr = rows.map(([k, , v]) => grade(k, v));
  $('chk').innerHTML = rows.map(([k, lab, v, u], i) => `<i style="--c:${GC[gr[i]]}"></i><span>${esc(lab)}</span><b>${f1(v)} ${u}</b><span class="ref">${esc(Lx('真實結構', 'real structures'))} ${LIM[k].ref}${u === '°' ? '' : ' Å'}</span>`).join('')
    + (CK.rmsd != null ? `<i style="--c:#5aa0d6"></i><span>${esc(Lx('與真實結構 Cα RMSD', 'Cα RMSD to the real structure'))}</span><b>${f1(CK.rmsd, 2)} Å</b><span class="ref">${esc(Lx(`擬合最佳值 ${R.rmsd} Å（${ds.n * ds.L} 個 Cα）`, `best fit ${R.rmsd} Å (${ds.n * ds.L} Cα)`))}</span>` : '');
  const bad = [];
  if (gr[0] === 'r' || gr[1] === 'r') bad.push(Lx('螺旋擠得太近，原子相撞', 'helices are too close and atoms collide'));
  if (gr[2] === 'r' && CK.core > 8) bad.push(Lx('螺旋分得太開，核心沒貼上', 'helices are too far apart and the core does not touch'));
  if (gr[2] === 'r' && CK.core < 3.8) bad.push(Lx('核心側鏈擠在一起', 'core side chains are jammed together'));
  if (gr[3] === 'r') bad.push(Lx('核心殘基朝外——疏水面露在水裡（調相位 φ）', 'core residues face outward, exposing the hydrophobic face to water (adjust φ)'));
  if (gr[4] === 'r') bad.push(Lx('軸心留下大空洞，水會跑進核心', 'a large cavity on the axis would let water into the core'));
  const nY = gr.filter((x) => x === 'y').length;
  $('verdict').style.borderLeft = `4px solid ${GC[bad.length ? 'r' : nY ? 'y' : 'g']}`;
  $('verdict').textContent = bad.length ? Lx(`不可行：${bad.join('；')}。`, `Not viable: ${bad.join('; ')}.`)
    : nY ? Lx(`接近邊界：有 ${nY} 項落在黃區。幾何上勉強可行，但已偏離四個真實結構的範圍。`, `Borderline: ${nY} check(s) in the yellow zone. Geometrically just possible, but outside the range of the four real structures.`)
    : Lx('幾何上落在真實結構的範圍內。這只是必要條件：序列是否真的摺成它，要靠能量計算與實驗。', 'Geometrically within the range of the real structures. This is only a necessary condition: whether a sequence really folds into it takes energy calculations and experiments.');
  $('finding').textContent = R ? Lx(R.story, R.storyEn).replace('{rmsd}', R.rmsd) : Lx(
    `這是假設性的設計：${ds.n} 條${P.ori === 'anti' ? '上下交錯' : '平行'}的螺旋，以 Crick 方程式生成。四個真實結構告訴我們什麼範圍可行——拖動半徑、螺距與相位，看哪些組合會相撞、散開或把疏水核心翻到外面。核心選 Ile/Leu、Ile/Ile、Leu/Ile 時，右側表格會列出實驗上 GCN4 突變體形成的聚合數；本頁的幾何檢查本身分不出 Ile 與 Leu。`,
    `A hypothetical design: ${ds.n} ${P.ori === 'anti' ? 'alternating up/down' : 'parallel'} helices generated with Crick's equations. The four real structures tell us which range is viable — drag the radius, pitch and phase to see which combinations collide, fall apart or turn the hydrophobic core inside out. With Ile/Leu, Ile/Ile or Leu/Ile in the core, the table on the right lists the oligomer the GCN4 mutants formed in experiments; the geometric checks here cannot tell Ile from Leu.`);
  const cur = R ? R.core : `${P.a}/${P.d}`;
  const HR = [['ILE/LEU', 2, 'GCN4-pIL'], ['ILE/ILE', 3, 'GCN4-pII'], ['LEU/ILE', 4, 'GCN4-pLI'], ['VAL/LEU', 2, Lx('天然 GCN4-p1（a 位另有 Asn16）', 'natural GCN4-p1 (plus Asn16 at a)')]];
  const ON = { 2: Lx('二聚體', 'dimer'), 3: Lx('三聚體', 'trimer'), 4: Lx('四聚體', 'tetramer') };
  $('hTable').innerHTML = `<thead><tr><th>${esc(Lx('a／d', 'a / d'))}</th><th>${esc(Lx('實驗結果', 'Observed'))}</th><th>${esc(Lx('肽段', 'Peptide'))}</th></tr></thead><tbody>${HR.map(([k, o, nm]) => `<tr style="${k === cur ? 'background:var(--chip);font-weight:600' : ''}"><td>${k.split('/').map((x) => CORE_RN[x]).join(' / ')}</td><td>${ON[o]}</td><td>${esc(nm)}</td></tr>`).join('')}</tbody>`;
  $('hNote').textContent = Lx('Harbury、Zhang、Kim 與 Alber 1993（Science 262:1401）：只換 a、d 兩個核心位置，同一段 GCN4 肽就在二、三、四聚體之間切換。差別在側鏈形狀（β 分支的 Ile 與 γ 分支的 Leu 塞進核心的方式不同），而不是體積——所以本頁以體積為準的檢查無法預測它。', 'Harbury, Zhang, Kim & Alber 1993 (Science 262:1401): changing only the two core positions a and d switches the same GCN4 peptide between dimer, trimer and tetramer. The difference lies in side-chain shape (β-branched Ile vs γ-branched Leu pack differently in the core), not volume — so the volume-based checks on this page cannot predict it.');
  $('pNote').textContent = R ? Lx('擬合參數已載入；改動 n 或長度會切換成自訂設計。', 'Fitted parameters loaded; changing n or length switches to a custom design.') : Lx('相位 φ 決定 a、d 殘基朝向軸心的角度；反平行時第二組螺旋另有相位 φ₂。', 'Phase φ sets how the a and d residues face the axis; in antiparallel mode the reversed helices have their own phase φ₂.');
  $('wNote').textContent = Lx('金＝a 位、橘＝d 位、藍＝e／g 位（鹽橋位置）、灰＝其他；短線是 Cα→Cβ 方向。', 'Gold = a, orange = d, blue = e/g (salt-bridge positions), grey = others; the stub is the Cα→Cβ direction.');
  $('dockLbl').textContent = Lx(`R₀ = ${P.R0.toFixed(2)} Å · ${bad.length ? '不可行' : nY ? '邊界' : '可行範圍'}`, `R₀ = ${P.R0.toFixed(2)} Å · ${bad.length ? 'not viable' : nY ? 'borderline' : 'viable range'}`);
}
function drawWheel() {
  const cv = $('wheel'), g = cv.getContext('2d'), Wd = cv.width, H = cv.height, ds = CK.ds, { n, L } = ds;
  const mut = getComputedStyle(document.body).getPropertyValue('--muted').trim() || '#888';
  g.clearRect(0, 0, Wd, H);
  const mid = Math.floor(L / 2) - 3, ext = P.R0 + 6, sc = Math.min(Wd, H) / 2 / ext, X = (x) => Wd / 2 + x * sc, Y = (y) => H / 2 - y * sc;
  g.strokeStyle = mut; g.globalAlpha = 0.35; g.beginPath(); g.arc(X(0), Y(0), P.R0 * sc, 0, 7); g.stroke(); g.globalAlpha = 1;
  g.fillStyle = mut; g.beginPath(); g.arc(X(0), Y(0), 2.5, 0, 7); g.fill();
  const CC = { a: '#ffd24a', d: '#ff7a45', e: '#5aa0d6', g: '#5aa0d6' };
  g.font = '10px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let k = 0; k < n; k++) {
    let cx = 0, cy = 0; for (let t = mid; t < mid + 7; t++) { const o = 3 * (k * L + t); cx += G.CA[o] / 7; cy += G.CA[o + 1] / 7; }
    g.strokeStyle = HC[k % HC.length].getStyle(); g.lineWidth = 1.5; g.beginPath(); g.arc(X(cx), Y(cy), 2.3 * sc, 0, 7); g.stroke();
    for (let t = mid; t < mid + 7; t++) {
      const o = 3 * (k * L + t), h = ds.hep[k][t], x = G.CA[o], y = G.CA[o + 1], bx = G.CB[o], by = G.CB[o + 1];
      g.strokeStyle = CC[h] || mut; g.lineWidth = 2; g.beginPath(); g.moveTo(X(x), Y(y)); g.lineTo(X(x + (bx - x) * 1.6), Y(y + (by - y) * 1.6)); g.stroke();
      g.fillStyle = CC[h] || '#9fb1bc'; g.beginPath(); g.arc(X(x), Y(y), 7, 0, 7); g.fill();
      g.fillStyle = '#111'; g.fillText(h === 'x' ? '' : h, X(x), Y(y) + 0.5);
    }
  }
}
/* ---------------- controls ---------------- */
function setSlider(id, v, txt) { $(id).value = String(v); $('o' + id.slice(1)).textContent = txt; }
function syncUI() {
  const R = REF();
  setSlider('pN', R ? R.n : P.n, String(R ? R.n : P.n)); setSlider('pR', P.R0, `${P.R0.toFixed(2)} Å`); setSlider('pP', Math.min(1200, P.P), `${Math.round(P.P)} Å`);
  setSlider('pF', ((P.phi % 360) + 360) % 360, `${Math.round(((P.phi % 360) + 360) % 360)}°`); setSlider('pF2', ((P.phi2 % 360) + 360) % 360, `${Math.round(((P.phi2 % 360) + 360) % 360)}°`);
  setSlider('pL', R ? Math.round((R.L - 2) / 7) : P.Lh, R ? `${R.L}` : `${P.Lh} × 7`);
  $('rowF2').classList.toggle('off', !!R || P.ori !== 'anti');
  const set = (id, val) => document.querySelectorAll(`#${id} button`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === val)));
  set('oriRow', R ? (R.orient.some((o) => o < 0) ? 'anti' : 'par') : P.ori); set('coreA', R ? '' : P.a); set('coreD', R ? '' : P.d); set('qChips', S.quality);
  for (const id of ['oriRow', 'coreA', 'coreD']) $(id).style.opacity = R ? 0.45 : 1;
  $('ribBtn').setAttribute('aria-pressed', String(S.rib)); $('realBtn').setAttribute('aria-pressed', String(S.real && !!R)); $('realBtn').disabled = !R;
  $('coreBtn').setAttribute('aria-pressed', String(S.core)); $('axBtn').setAttribute('aria-pressed', String(S.ax)); $('rot').setAttribute('aria-pressed', String(S.autoRotate));
  $('dock').value = String(Math.round(((P.R0 - 3) / 9) * 1000));
  $('play').dataset.state = S.playing ? 'pause' : 'play';
}
function toCustom() { if (!REF()) return; const R = REF(); P.n = R.n; P.mode = D.refs.length; P.ori = R.orient.some((o) => o < 0) ? 'anti' : 'par'; P.phi2 = P.phi; buildReal(); }
function preset(i) {
  P.mode = i; const R = REF();
  if (R) { P.R0 = R.R0; P.P = R.P; P.phi = R.phi; }
  else { P.n = 2; P.R0 = 4.9; P.P = 145; P.phi = 98; P.phi2 = 98; P.Lh = 4; P.ori = 'par'; P.a = 'ILE'; P.d = 'LEU'; }
  S.playing = false; buildReal(); rebuild(); syncUI(); frameCam(false, true);
}
$('dChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) preset(+b.dataset.i); });
$('pN').addEventListener('input', (e) => { toCustom(); P.n = +e.target.value; P.R0 = R0DEF(P.n); P.P = PDEF[P.n]; schedule(); syncUI(); });
$('pL').addEventListener('input', (e) => { toCustom(); P.Lh = +e.target.value; schedule(); syncUI(); });
$('pR').addEventListener('input', (e) => { P.R0 = +e.target.value; S.playing = false; schedule(); syncUI(); });
$('pP').addEventListener('input', (e) => { P.P = +e.target.value; schedule(); syncUI(); });
$('pF').addEventListener('input', (e) => { P.phi = +e.target.value; schedule(); syncUI(); });
$('pF2').addEventListener('input', (e) => { P.phi2 = +e.target.value; schedule(); syncUI(); });
$('oriRow').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; toCustom(); P.ori = b.dataset.v; schedule(); syncUI(); });
$('coreA').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; toCustom(); P.a = b.dataset.v; schedule(); syncUI(); });
$('coreD').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; toCustom(); P.d = b.dataset.v; schedule(); syncUI(); });
$('ribBtn').addEventListener('click', () => { S.rib = !S.rib; applyVis(); syncUI(); needsRender = true; });
$('realBtn').addEventListener('click', () => { S.real = !S.real; applyVis(); syncUI(); needsRender = true; });
$('coreBtn').addEventListener('click', () => { S.core = !S.core; applyVis(); syncUI(); needsRender = true; });
$('axBtn').addEventListener('click', () => { S.ax = !S.ax; applyVis(); syncUI(); needsRender = true; });
$('rot').addEventListener('click', () => { S.autoRotate = !S.autoRotate; syncUI(); });
$('cut').addEventListener('input', (e) => { S.cut = +e.target.value; needsRender = true; });
$('qChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.quality = b.dataset.v; S.manualQ = true; setupPost(); load(); syncUI(); });
$('play').addEventListener('click', () => { if (!S.playing) { S.t = 0; S.base = P.R0; } S.playing = !S.playing; syncUI(); });
$('redock').addEventListener('click', () => { S.playing = false; const R = REF(); P.R0 = R ? R.R0 : R0DEF(P.n); schedule(); syncUI(); });
$('dock').addEventListener('input', (e) => { S.playing = false; P.R0 = 3 + (+e.target.value / 1000) * 9; schedule(); syncUI(); });
$('wholeBtn').addEventListener('click', () => frameCam(false, true));
$('topBtn').addEventListener('click', () => frameCam(false, false));
controls.addEventListener('start', () => { if (S.autoRotate) { S.autoRotate = false; syncUI(); } });
function pose() {
  if (!S.playing) return;
  P.R0 = clamp(S.base * (1 + 0.45 * Math.sin(2 * Math.PI * S.t)), 3, 12); rebuild(); syncUI();
}
let camAnim = null;
function frameCam(instant, side) {
  const L = CK ? CK.zmax - CK.zmin : 45, dist = Math.max(70, L * 1.9 + P.R0 * 4);
  const to = side ? new THREE.Vector3(dist, dist * 0.12, dist * 0.25) : new THREE.Vector3(0.01, dist * 0.9, 0.01);
  const tgt = new THREE.Vector3();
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
P.R0 = D.refs[0].R0; P.P = D.refs[0].P; P.phi = D.refs[0].phi;
load(); pose(); syncUI();
$('loading').hidden = true;
requestAnimationFrame(tick);
window.__bundle = { S, load, pose, frameCam };
