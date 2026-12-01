import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ribbonGeometry, mergeGeos } from './ribbon.js';
import { initI18n, t as tx, L as Lx, rz } from './i18n.js';
import DICT from './dict/ab.js';
initI18n(DICT);
import { initFormulas } from './formulas.js'; initFormulas('ab');

const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ease = (u) => u * u * (3 - 2 * u);
const easeOut = (u) => 1 - (1 - u) ** 3;
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const C = (h) => new THREE.Color(h);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ------------------------------------------------------------------ state & renderer */
const mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const S = { k: 'd13', surf: 'glass', rib: true, pocket: true, inter: true, cut: 0.5, t: 0, sepM: 0, playing: true, quality: mobile ? 'high' : 'ultra', manualQ: false, autoRotate: false, hover: -1 };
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
const stickMat = phys({ clearcoat: 0.7 });
const ligMat = phys({ clearcoat: 0.9, clearcoatRoughness: 0.12, roughness: 0.22, emissive: 0x2a1a00, emissiveIntensity: 0.25 });
const beadMat = new THREE.MeshStandardMaterial({ roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 0.0 });
const covMat = new THREE.MeshStandardMaterial({ color: 0xff4fd8, emissive: 0xff4fd8, emissiveIntensity: 0.8, roughness: 0.3 });
const discMat = new THREE.MeshStandardMaterial({ color: 0xffb347, emissive: 0xffb347, emissiveIntensity: 0.5, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
const waterMat = phys({ color: 0xe8f4ff, transmission: 0.6, thickness: 1, roughness: 0.1, transparent: true, opacity: 0.85 });
const LIGC = C('#f5b83d');
const SSC = { H: C('#e7849f'), G: C('#c79ae0'), E: C('#f0c36a'), C: C('#9fb1bc') };
const HYD = ['#1c8aa6', '#7fc7cf', '#e8e4dc', '#f0b072', '#d9662a'].map(C);
const ramp = (P, t, out) => { t = clamp(t, 0, 1) * (P.length - 1); const i = Math.min(P.length - 2, Math.floor(t)); return out.copy(P[i]).lerp(P[i + 1], t - i); };

const DATA = await (await fetch('ab_data.json')).json();
const D = DATA;
const INFO = { d13: { zh: '抗體 D1.3 的 Fv 片段 + 雞蛋白溶菌酶', pdb: '1VFB' } };
const TCOL = { hb: C('#5fe1ff'), hbw: C('#8ad8ff'), hyd: C('#9be37a') };
const TNAME = { hb: '氫鍵', hbw: '經水氫鍵', hyd: '疏水接觸' };
const CDRC = { L1: '#4cc9f0', L2: '#4895ef', L3: '#6a6df0', H1: '#f9c74f', H2: '#f8961e', H3: '#f3722c' };
const FRC = [C('#aebfd3'), C('#c9b9de')];
const AGC = C('#7ed6a8');
const SURFC = [C('#aebfd3'), C('#c9b9de'), ...['L1', 'L2', 'L3', 'H1', 'H2', 'H3'].map((k) => C(CDRC[k]))];
const ELC = { C: C('#c3cbd0'), N: C('#3d6be3'), O: C('#e3402e'), S: C('#f3c53a') };

/* ------------------------------------------------------------------ build */
const root = new THREE.Group(); scene.add(root);
const agG = new THREE.Group(); root.add(agG);   // antigen: ribbon, surface and side chains travel together
let ribA = null, ribG = null, surfA = null, surfG = null, sideAm = null, sideGm = null, interG = null, waterMesh = null;
const midP = new THREE.Vector3(...D.geom.mid), nrm = new THREE.Vector3(...D.geom.normal).normalize();
const SEP = 36; let sepD = 0;
let labels = [];
function disposeObj(o) { o.traverse((x) => { if (x.geometry) x.geometry.dispose(); }); o.removeFromParent(); }
function sphereInst(mat, n) { const m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, QUAL[S.quality].seg, Math.round(QUAL[S.quality].seg * 0.7)), mat, n); m.frustumCulled = false; return m; }
function cylInst(mat, n) { const g = new THREE.CylinderGeometry(1, 1, 1, Math.max(10, QUAL[S.quality].seg >> 1), 1, true); g.translate(0, 0.5, 0); const m = new THREE.InstancedMesh(g, mat, n); m.frustumCulled = false; return m; }
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Sv = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
function cylM(a, b, r) { const d = b.clone().sub(a); const l = d.length() || 1e-6; Q.setFromUnitVectors(UP, d.multiplyScalar(1 / l)); Sv.set(r, l, r); return M.compose(a, Q, Sv); }
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpV3 = new THREE.Vector3();
const hyd0 = new Set();
function sticks(P, carbon) {
  const g = new THREE.Group(), na = P.el.length, pb = P.bonds;
  const ps = sphereInst(stickMat, na), pc = cylInst(stickMat, pb.length);
  const cc = (el) => (el === 'C' ? carbon : ELC[el] || ELC.C);
  for (let i = 0; i < na; i++) { M.makeScale(0.16, 0.16, 0.16).setPosition(P.x[3 * i], P.x[3 * i + 1], P.x[3 * i + 2]); ps.setMatrixAt(i, M); ps.setColorAt(i, cc(P.el[i])); }
  for (let b = 0; b < pb.length; b += 2) {
    const a1 = pb[b], a2 = pb[b + 1], pa = tmpV.set(P.x[3 * a1], P.x[3 * a1 + 1], P.x[3 * a1 + 2]).clone(), pq = tmpV2.set(P.x[3 * a2], P.x[3 * a2 + 1], P.x[3 * a2 + 2]).clone(), mid = pa.clone().add(pq).multiplyScalar(0.5);
    pc.setMatrixAt(b, cylM(pa, mid, 0.16)); pc.setColorAt(b, cc(P.el[a1]));
    pc.setMatrixAt(b + 1, cylM(pq, mid, 0.16)); pc.setColorAt(b + 1, cc(P.el[a2]));
  }
  pc.count = pb.length; g.add(ps, pc); return g;
}
function surfMesh(sf, colorFn) {
  const nv = sf.nv, sp = new Int16Array(b64(sf.pos).buffer), sn = new Int8Array(b64(sf.nrm).buffer), raw = b64(sf.idx);
  const idx = nv < 65536 ? new Uint16Array(raw.buffer) : new Uint32Array(raw.buffer), cls = b64(sf.cls), ifc = b64(sf.ifc);
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), tmp = new THREE.Color();
  for (let i = 0; i < nv * 3; i++) { pos[i] = sp[i] / 20; nor[i] = sn[i] / 127; }
  for (let i = 0; i < nv; i++) { colorFn(cls[i], ifc[i] / 255, tmp); col[3 * i] = tmp.r; col[3 * i + 1] = tmp.g; col[3 * i + 2] = tmp.b; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  const m = new THREE.Mesh(g, surfMat); m.renderOrder = 3; return m;
}
const WHITE = C('#ffffff');
function ribGroup(mol) {
  const q = QUAL[S.quality], geos = [];
  for (const r of D.rib) {
    if (r.mol !== mol) continue;
    const n = r.ri.length, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const c = mol === 1 ? AGC : r.cdr[i] ? C(CDRC[r.cdr[i]]) : FRC[r.ch === 'A' ? 0 : 1];
      col[3 * i] = c.r; col[3 * i + 1] = c.g; col[3 * i + 2] = c.b;
    }
    geos.push(ribbonGeometry({ ca: r.ca, c: r.c, o: r.o, ss: r.ss, colors: col, sps: q.sps, M: q.prof }));
  }
  return new THREE.Mesh(mergeGeos(geos), ribMat);
}
function load() {
  for (const o of [ribA, ribG, surfA, surfG, sideAm, sideGm, interG, waterMesh]) if (o) disposeObj(o);
  agG.clear();
  ribA = ribGroup(0); root.add(ribA); ribG = ribGroup(1); agG.add(ribG);
  surfA = surfMesh(D.surfA, (c, f, out) => { out.copy(SURFC[c]).lerp(WHITE, 0.4 * (1 - f)); }); root.add(surfA);
  surfG = surfMesh(D.surfG, (c, f, out) => { out.copy(AGC).lerp(WHITE, 0.45 * (1 - f)); }); agG.add(surfG);
  sideAm = sticks(D.sideA, C('#8d9fb2')); root.add(sideAm);
  sideGm = sticks(D.sideG, C('#5fae86')); agG.add(sideGm);
  waterMesh = sphereInst(phys({ color: 0xe8f4ff, transmission: 0.6, thickness: 1, roughness: 0.1, transparent: true, opacity: 0.85 }), Math.max(1, D.water.length));
  D.water.forEach((w, i) => { M.makeScale(0.55, 0.55, 0.55).setPosition(...w); waterMesh.setMatrixAt(i, M); });
  waterMesh.count = D.water.length; root.add(waterMesh);
  interG = new THREE.Group(); root.add(interG);
  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), beadMat, D.inter.length * 9); beads.frustumCulled = false; beads.count = 0; beads.setColorAt(0, C('#fff'));
  interG.add(beads); interG.userData = { beads };
  labels = []; const seen = new Set();
  for (const x of D.inter) {
    if (x.t !== 'hb') continue;
    if (!seen.has('a' + x.la)) { seen.add('a' + x.la); labels.push({ t: x.la, p: new THREE.Vector3(...x.a), mv: false }); }
    if (!seen.has('g' + x.lb)) { seen.add('g' + x.lb); labels.push({ t: x.lb, p: new THREE.Vector3(...x.b), mv: true }); }
  }
  renderPanel(); applyVis(); frameCam(true, true);
}
function updateInter() {
  const { beads } = interG.userData, m = beads.instanceMatrix.array; let k = 0;
  const alpha = clamp(1 - sepD / 6, 0, 1);
  for (let xi = 0; xi < D.inter.length; xi++) {
    const x = D.inter[xi];
    tmpV.set(...x.a); tmpV2.set(...x.b).add(agG.position);
    const nB = x.t === 'hyd' ? 5 : 7, rB = (x.t === 'hyd' ? 0.065 : 0.09) * alpha * (S.hover === xi ? 1.8 : 1), c = TCOL[x.t];
    for (let j = 1; j <= nB; j++) {
      const u = j / (nB + 1), o = 16 * k;
      m[o] = rB; m[o + 1] = 0; m[o + 2] = 0; m[o + 3] = 0; m[o + 4] = 0; m[o + 5] = rB; m[o + 6] = 0; m[o + 7] = 0; m[o + 8] = 0; m[o + 9] = 0; m[o + 10] = rB; m[o + 11] = 0;
      m[o + 12] = tmpV.x + (tmpV2.x - tmpV.x) * u; m[o + 13] = tmpV.y + (tmpV2.y - tmpV.y) * u; m[o + 14] = tmpV.z + (tmpV2.z - tmpV.z) * u; m[o + 15] = 1;
      beads.instanceColor.setXYZ(k, c.r * 1.6, c.g * 1.6, c.b * 1.6); k++;
    }
  }
  beads.count = S.inter ? k : 0;
  beads.instanceMatrix.needsUpdate = true; beads.instanceColor.needsUpdate = true;
}
function pose() {
  const sep = S.playing ? 1 - ease(S.t) : S.sepM;
  if (S.playing) S.sepM = sep;
  sepD = sep * SEP;
  agG.position.copy(nrm).multiplyScalar(sepD);
  if (waterMesh) waterMesh.visible = sepD < 1;
  $('dock').value = String(Math.round(sep * 1000));
  updateInter(); needsRender = true;
  $('dockLbl').textContent = sepD < 0.3 ? Lx('結合', 'Bound') : Lx(`分開 ${sepD.toFixed(0)} Å`, `Apart ${sepD.toFixed(0)} Å`);
}
function applyVis() {
  ribA.visible = ribG.visible = S.rib; surfA.visible = surfG.visible = S.surf !== 'off'; sideAm.visible = sideGm.visible = S.pocket; interG.visible = S.inter;
  surfMat.opacity = S.surf === 'solid' ? 1 : 0.24; surfMat.transparent = S.surf !== 'solid'; surfMat.depthWrite = S.surf === 'solid'; surfMat.needsUpdate = true;
}

/* ------------------------------------------------------------------ panels */
const esc2 = esc;
function renderPanel() {
  const st = D.stats, I = INFO.d13;
  $('dChips').innerHTML = `<button type="button" aria-pressed="true"><span>${esc(tx('抗體 D1.3 Fv + 溶菌酶'))}</span><small>1VFB · 1.80 Å</small></button>`;
  $('dName').textContent = Lx('小鼠抗體 D1.3（Fv 片段）與雞蛋白溶菌酶', 'Mouse antibody D1.3 (Fv fragment) with hen egg-white lysozyme');
  $('dTarget').textContent = Lx('輕鏈 107 殘基、重鏈 116 殘基、抗原 129 殘基 · PDB 1VFB', 'Light chain 107 residues, heavy chain 116, antigen 129 · PDB 1VFB');
  const hbs = D.inter.filter((x) => x.t === 'hb'), nL = hbs.filter((x) => /L$/.test(x.la)).length, nH = hbs.length - nL;
  const gln = D.inter.filter((x) => x.t === 'hb' && /^Gln121$/.test(x.lb));
  $('finding').textContent = rz(Lx(
    `抗體不是整個抓住溶菌酶，只用六個環（CDR）去貼它的一小塊表面：互補位 ${st.nPara} 個殘基對上抗原決定位 ${st.nEpi} 個殘基，兩邊各被埋掉約 ${st.dbsaA}、${st.dbsaG} Å²。${hbs.length} 條直接氫鍵裡，重鏈 ${nH} 條、輕鏈 ${nL} 條；還有 ${st.nW} 條要靠水分子搭橋。溶菌酶的 Gln121 被輕鏈 Phe91、Ser93 與重鏈 Tyr101 同時抓住（${gln.length} 條氫鍵），是兩條鏈合作的地方。分開滑桿把溶菌酶拉開：氫鍵一條條斷掉，介面上的水也跟著消失。`,
    `The antibody does not grip the whole lysozyme — only six loops (CDRs) press against one small patch: ${st.nPara} paratope residues meet ${st.nEpi} epitope residues, burying about ${st.dbsaA} and ${st.dbsaG} Å² on the two sides. Of ${hbs.length} direct hydrogen bonds, ${nH} come from the heavy chain and ${nL} from the light chain, and another ${st.nW} are bridged by water. Lysozyme Gln121 is held at once by light-chain Phe91, Ser93 and heavy-chain Tyr101 (${gln.length} hydrogen bonds) — the spot where the two chains cooperate. Drag the separation slider to pull lysozyme away: the hydrogen bonds let go one by one and the interface water disappears.`));
  $('sAb').textContent = `${st.nres[0]} / ${st.nres[1]}`; $('sPE').textContent = `${st.nPara} / ${st.nEpi}`;
  $('sHb').textContent = String(st.nHb); $('sW').textContent = String(st.nW); $('sHyd').textContent = Lx(`${st.nHyd} 對殘基`, `${st.nHyd} residue pairs`);
  $('sBA').textContent = `${st.dbsaA} Å²`; $('sBG').textContent = `${st.dbsaG} Å²`;
  const keys = ['L1', 'L2', 'L3', 'H1', 'H2', 'H3'], cnt = {}; for (const k of keys) cnt[k] = 0;
  for (const x of D.inter) if ((x.t === 'hb' || x.t === 'hyd') && cnt[x.cdr] !== undefined) cnt[x.cdr]++;
  const mx = Math.max(...keys.map((k) => cnt[k]), 1);
  $('cp').innerHTML = keys.map((k) => `<div><span style="color:${CDRC[k]};font-weight:600">${k}</span><b style="width:${(cnt[k] / mx * 100).toFixed(0)}%;background:${CDRC[k]}"></b><em>${cnt[k]}</em></div>`).join('');
  $('cpNote').textContent = Lx('數字＝該環貢獻的氫鍵加疏水接觸數（互補位殘基有 1 個在框架區，沒有算進來）。', 'Number = hydrogen bonds plus hydrophobic contacts made by that loop (one paratope residue lies in the framework and is not counted).');
  const rows = D.inter.map((x, i) => ({ x, i })).filter(({ x }) => x.t !== 'hyd');
  rows.sort((a, b) => ['hb', 'hbw'].indexOf(a.x.t) - ['hb', 'hbw'].indexOf(b.x.t) || a.x.d - b.x.d);
  $('iTable').innerHTML = `<thead><tr><th>類型</th><th>抗體</th><th>抗原</th><th>距離</th></tr></thead><tbody>${rows.map(({ x, i }) => `<tr data-i="${i}"><td><i style="--c:${TCOL[x.t].getStyle()}"></i>${TNAME[x.t]}</td><td>${esc(rz(x.la))} ${esc(x.na)}</td><td>${esc(rz(x.lb))} ${esc(x.nb)}</td><td class="num">${x.t === 'hbw' ? '—' : x.d.toFixed(2) + ' Å'}</td></tr>`).join('')}</tbody>`;
  $('pocketList').textContent = D.epi.map((r) => rz(r)).join('、');
}
function syncUI() {
  const set = (id, val) => document.querySelectorAll(`#${id} button`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === val)));
  set('surfChips', S.surf); set('qChips', S.quality);
  $('ribBtn').setAttribute('aria-pressed', String(S.rib)); $('pkBtn').setAttribute('aria-pressed', String(S.pocket)); $('intBtn').setAttribute('aria-pressed', String(S.inter)); $('rot').setAttribute('aria-pressed', String(S.autoRotate));
  $('play').dataset.state = S.playing ? 'pause' : 'play';
}
$('surfChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.surf = b.dataset.v; applyVis(); syncUI(); needsRender = true; });
$('ribBtn').addEventListener('click', () => { S.rib = !S.rib; applyVis(); syncUI(); needsRender = true; });
$('pkBtn').addEventListener('click', () => { S.pocket = !S.pocket; applyVis(); syncUI(); needsRender = true; });
$('intBtn').addEventListener('click', () => { S.inter = !S.inter; applyVis(); pose(); syncUI(); });
$('rot').addEventListener('click', () => { S.autoRotate = !S.autoRotate; syncUI(); });
$('cut').addEventListener('input', (e) => { S.cut = +e.target.value; needsRender = true; });
$('qChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.quality = b.dataset.v; S.manualQ = true; setupPost(); load(); pose(); syncUI(); });
$('play').addEventListener('click', () => { if (!S.playing && S.t >= 1) S.t = 0; S.playing = !S.playing; if (!S.playing) S.sepM = S.sepM; syncUI(); });
$('redock').addEventListener('click', () => { S.t = 0; S.playing = true; S.autoRotate = false; syncUI(); });
$('dock').addEventListener('input', (e) => { S.sepM = +e.target.value / 1000; S.playing = false; pose(); syncUI(); });
$('wholeBtn').addEventListener('click', () => frameCam(false, true));
$('pocketBtn').addEventListener('click', () => frameCam(false, false));
$('iTable').addEventListener('pointerover', (e) => { const tr = e.target.closest('tr[data-i]'); S.hover = tr ? +tr.dataset.i : -1; pose(); });
$('iTable').addEventListener('pointerleave', () => { S.hover = -1; pose(); });
controls.addEventListener('start', () => { if (S.autoRotate) { S.autoRotate = false; syncUI(); } });

let camAnim = null;
function frameCam(instant, whole) {
  const perp = new THREE.Vector3().crossVectors(nrm, UP).normalize();
  const tgt = midP.clone().addScaledVector(nrm, whole ? SEP * 0.3 : 0);
  const dist = whole ? 150 : 62;
  const to = tgt.clone().addScaledVector(perp, dist).addScaledVector(UP, dist * 0.16);
  if (instant) { camera.position.copy(to); controls.target.copy(tgt); }
  else camAnim = { t0: performance.now(), from: camera.position.clone(), to, tf: controls.target.clone(), tt: tgt };
  needsRender = true;
}

/* ------------------------------------------------------------------ labels */
const labelsEl = $('labels');
function placeLabels() {
  if (!S.inter || sepD > 3 || camera.position.distanceTo(controls.target) > 95) { labelsEl.innerHTML = ''; return; }
  labelsEl.innerHTML = labels.map((l) => {
    tmpV.copy(l.p); if (l.mv) tmpV.add(agG.position); tmpV.project(camera); if (tmpV.z > 1) return '';
    const x = (tmpV.x * 0.5 + 0.5) * stage.clientWidth, y = (-tmpV.y * 0.5 + 0.5) * stage.clientHeight;
    return `<span class="lbl tag" style="transform:translate(${x.toFixed(0)}px,${y.toFixed(0)}px) translate(8px,-50%)">${esc(rz(l.t))}</span>`;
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
  if (S.playing && D) { S.t = Math.min(1, S.t + dt / 5); pose(); needsRender = true; if (S.t >= 1) { S.playing = false; S.autoRotate = true; syncUI(); } }
  controls.autoRotate = S.autoRotate;
  if (controls.update()) needsRender = true;
  if (needsRender) {
    dirCam.copy(camera.position).sub(controls.target).normalize();
    clip.normal.copy(dirCam).negate(); clip.constant = dirCam.dot(midP) + S.cut * 30;
    const d = camera.position.distanceTo(controls.target);
    v3.set(-0.55, 0.75, 0.45).normalize().applyQuaternion(camera.quaternion).multiplyScalar(d * 1.3).add(controls.target); key.position.copy(v3); keyT.position.copy(controls.target);
    v3.set(0.6, -0.2, -1).normalize().applyQuaternion(camera.quaternion).multiplyScalar(d).add(controls.target); rim.position.copy(v3);
    scene.fog.near = d - 10; scene.fog.far = d + 120;
    if (composer) composer.render(); else renderer.render(scene, camera);
    placeLabels(); needsRender = false;
  }
  if (!S.manualQ) {
    ft.push(dt); if (ft.length > 120) ft.shift(); gov += dt;
    if (gov > 4 && ft.length === 120) { const avg = ft.reduce((a, b) => a + b, 0) / 120; if (avg > 0.028 && S.quality !== 'fast') { S.quality = S.quality === 'ultra' ? 'high' : 'fast'; setupPost(); const t = S.t; load(S.k); S.t = t; pose(); syncUI(); toast('為了維持流暢，畫質自動調降一級——可隨時切回'); ft.length = 0; gov = 0; } }
  }
  requestAnimationFrame(tick);
}
function toast(m) { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => (t.hidden = true), 4200); }

setupPost(); applyTheme();
load(); pose(); syncUI();
$('loading').hidden = true;
requestAnimationFrame(tick);
window.__ab = { S, load, pose, frameCam };
