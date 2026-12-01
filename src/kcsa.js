import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ribbonGeometry, mergeGeos } from './ribbon.js';
import { initI18n, t as tx, L as Lx, rz } from './i18n.js';
import DICT from './dict/kcsa.js';
initI18n(DICT);
import { initFormulas } from './formulas.js'; initFormulas('kcsa');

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

const D = await (await fetch('kcsa_data.json')).json();
const CHC = { A: C('#5aa0d6'), B: C('#6fcf94'), C: C('#e0a45a'), D: C('#c28be0') }, FILT = C('#ffd24a');
const ELC = { C: C('#c3cbd0'), N: C('#3d6be3'), O: C('#e3402e'), S: C('#f3c53a') };
const AX = new THREE.Vector3(...D.geom.axis).normalize(), ORI = new THREE.Vector3(...D.geom.origin);
const zMid = (D.geom.zmin + D.geom.zmax) / 2;
const root = new THREE.Group(); scene.add(root);
root.quaternion.setFromUnitVectors(AX, new THREE.Vector3(0, 1, 0));   // extracellular side (filter) on top
root.position.copy(ORI).addScaledVector(AX, zMid).applyQuaternion(root.quaternion).negate();
const UP = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Sv = new THREE.Vector3(), tmpV3 = new THREE.Vector3();
const ionMat = phys({ color: 0xb56cf0, emissive: 0xb56cf0, emissiveIntensity: 0.6, clearcoat: 1, roughness: 0.15 });
const probeMat = new THREE.MeshStandardMaterial({ color: 0xff4fd8, emissive: 0xff4fd8, emissiveIntensity: 0.35, transparent: true, opacity: 0.55, roughness: 0.3, depthWrite: false });
let ribG = null, surfM = null, filtG = null, gateG = null, ionG = null, coordG = null, probeM = null, labels = [];
const at = (z) => ORI.clone().addScaledVector(AX, z);
const zAt = (v) => v.clone().sub(ORI).dot(AX);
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
function load() {
  for (const o of [ribG, surfM, filtG, gateG, ionG, coordG, probeM]) if (o) disposeObj(o);
  const q = QUAL[S.quality];
  ribG = new THREE.Mesh(mergeGeos(D.rib.map((r) => {
    const n = r.ri.length, col = new Float32Array(n * 3), cb = CHC[r.ch];
    for (let i = 0; i < n; i++) { const c = r.filt[i] ? FILT : cb; col[3 * i] = c.r; col[3 * i + 1] = c.g; col[3 * i + 2] = c.b; }
    return ribbonGeometry({ ca: r.ca, c: r.c, o: r.o, ss: r.ss, colors: col, sps: q.sps, M: q.prof });
  })), ribMat); root.add(ribG);
  const sf = D.surf, nv = sf.nv, sp = new Int16Array(b64(sf.pos).buffer), sn = new Int8Array(b64(sf.nrm).buffer), raw = b64(sf.idx);
  const idx = nv < 65536 ? new Uint16Array(raw.buffer) : new Uint32Array(raw.buffer), hy = b64(sf.hyd);
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), tmp = new THREE.Color();
  for (let i = 0; i < nv * 3; i++) { pos[i] = sp[i] / 20; nor[i] = sn[i] / 127; }
  for (let i = 0; i < nv; i++) { ramp(HYD, hy[i] / 255, tmp); col[3 * i] = tmp.r; col[3 * i + 1] = tmp.g; col[3 * i + 2] = tmp.b; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  surfM = new THREE.Mesh(g, surfMat); surfM.renderOrder = 3; root.add(surfM);
  filtG = sticks(D.filt, C('#ffd24a'), 0.2); root.add(filtG); gateG = sticks(D.gate, C('#9fb1bc'), 0.17); root.add(gateG);
  ionG = sphereInst(ionMat, D.ions.length); D.ions.forEach((p, i) => { M.makeScale(1.38, 1.38, 1.38).setPosition(...p); ionG.setMatrixAt(i, M); }); root.add(ionG);
  coordG = new THREE.Group(); root.add(coordG);
  const nb = D.coord.reduce((s, r) => s + r.length, 0) * 7;
  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), beadMat, nb); beads.frustumCulled = false; beads.setColorAt(0, C('#fff'));
  let k = 0; const m = beads.instanceMatrix.array, cI = C('#5fe1ff');
  D.coord.forEach((row, ii) => row.forEach((c) => { for (let j = 1; j <= 7; j++) { const u = j / 8, o = 16 * k; m[o] = 0.09; m[o + 5] = 0.09; m[o + 10] = 0.09; m[o + 15] = 1; m[o + 12] = D.ions[ii][0] + (c.p[0] - D.ions[ii][0]) * u; m[o + 13] = D.ions[ii][1] + (c.p[1] - D.ions[ii][1]) * u; m[o + 14] = D.ions[ii][2] + (c.p[2] - D.ions[ii][2]) * u; beads.setColorAt(k, cI.clone().multiplyScalar(1.6)); k++; } }));
  beads.count = k; beads.instanceMatrix.needsUpdate = true; beads.instanceColor.needsUpdate = true; coordG.add(beads);
  probeM = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), probeMat); root.add(probeM);
  const zi = D.ionZ;
  labels = [
    { t: Lx('選擇性濾器 T75–G79', 'Selectivity filter T75–G79'), p: at((D.geom.filterZ[0] + D.geom.filterZ[1]) / 2).addScaledVector(new THREE.Vector3(1, 0, 0).sub(AX.clone().multiplyScalar(AX.x)).normalize(), 12) },
    ...D.ions.map((p, i) => ({ t: `K⁺ ${i + 1}`, p: new THREE.Vector3(...p).add(new THREE.Vector3(1, 0, 0).sub(AX.clone().multiplyScalar(AX.x)).normalize().multiplyScalar(2.6)) })),
    { t: Lx('中央空腔', 'Central cavity'), p: at(D.stats.cavZ).addScaledVector(new THREE.Vector3(1, 0, 0).sub(AX.clone().multiplyScalar(AX.x)).normalize(), 11) },
  ];
  renderPanel(); applyVis(); frameCam(true, true); drawProf();
}
function probeR(z) { const zs = D.prof.z; let i = Math.round((z - zs[0]) / 0.5); i = clamp(i, 0, zs.length - 1); return Math.max(0.3, D.prof.r[i]); }
function pose() {
  const z0 = D.geom.zmin - 2, z1 = D.geom.zmax + 2;
  const f = S.playing ? ease(S.t) : S.lift; if (S.playing) S.lift = f;
  const z = z0 + (z1 - z0) * f, r = probeR(z);
  probeM.position.copy(at(z)); probeM.scale.setScalar(r); probeM.visible = S.inter2 !== false && S.probe;
  $('dock').value = String(Math.round(f * 1000));
  $('dockLbl').textContent = Lx(`探針：孔道半徑 ${r.toFixed(1)} Å（z = ${z.toFixed(0)} Å）`, `Probe: pore radius ${r.toFixed(1)} Å (z = ${z.toFixed(0)} Å)`);
  S.probeZ = z; drawProf(); needsRender = true;
}
function applyVis() { ribG.visible = S.rib; surfM.visible = S.surf !== 'off'; filtG.visible = gateG.visible = S.pocket; ionG.visible = coordG.visible = S.inter; if (probeM) probeM.visible = S.probe; surfMat.opacity = S.surf === 'solid' ? 1 : 0.26; surfMat.transparent = S.surf !== 'solid'; surfMat.depthWrite = S.surf === 'solid'; surfMat.needsUpdate = true; }
function drawProf() {
  const cv = $('prof'); if (!cv) return; const g = cv.getContext('2d'), W = cv.width, H = cv.height, css = getComputedStyle(document.body);
  const ink = css.getPropertyValue('--ink').trim() || '#222', mut = css.getPropertyValue('--muted').trim() || '#888';
  g.clearRect(0, 0, W, H); const zs = D.prof.z, rs = D.prof.r, z0 = zs[0], z1 = zs[zs.length - 1], X = (r) => 34 + (r / 12) * (W - 44), Y = (z) => H - 14 - ((z - z0) / (z1 - z0)) * (H - 24);
  g.fillStyle = 'rgba(255,210,74,.18)'; g.fillRect(34, Y(D.geom.filterZ[1]), W - 44, Y(D.geom.filterZ[0]) - Y(D.geom.filterZ[1]));
  g.strokeStyle = mut; g.globalAlpha = 0.5; g.lineWidth = 1; g.beginPath(); g.moveTo(34, 8); g.lineTo(34, H - 14); g.lineTo(W - 8, H - 14); g.stroke(); g.globalAlpha = 1;
  g.fillStyle = mut; g.font = '10.5px sans-serif'; g.fillText('0', 30, H - 3); g.fillText('12 Å', W - 30, H - 3); g.fillText('z', 8, 14);
  g.strokeStyle = '#22aec6'; g.lineWidth = 2; g.beginPath(); rs.forEach((r, i) => { const x = X(Math.min(r, 12)), y = Y(zs[i]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
  g.strokeStyle = '#b56cf0'; g.setLineDash([3, 3]); g.lineWidth = 1.2; g.beginPath(); g.moveTo(X(1.38), 8); g.lineTo(X(1.38), H - 14); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#b56cf0'; D.ionZ.forEach((z) => { g.beginPath(); g.arc(34, Y(z), 4, 0, 7); g.fill(); });
  if (S.probeZ !== undefined) { g.strokeStyle = '#ff4fd8'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(34, Y(S.probeZ)); g.lineTo(W - 8, Y(S.probeZ)); g.stroke(); }
}
function renderPanel() {
  const st = D.stats, g = D.geom;
  $('dChips').innerHTML = `<button type="button" aria-pressed="true"><span>${esc(tx('KcsA 鉀通道'))}</span><small>1BL8 · 3.20 Å</small></button>`;
  $('dName').textContent = Lx('KcsA 鉀通道（Streptomyces lividans）四聚體', 'KcsA potassium channel (Streptomyces lividans) tetramer');
  $('dTarget').textContent = Lx('4 條鏈 × 97–100 殘基、3 個 K⁺ · PDB 1BL8', '4 chains × 97–100 residues, 3 K⁺ · PDB 1BL8');
  const nO = D.coord.map((r) => r.length), mean = D.coord.map((r) => (r.reduce((s, c) => s + c.d, 0) / r.length).toFixed(2));
  $('finding').textContent = rz(Lx(
    `四條鏈圍成一個孔，孔最窄的地方就是選擇性濾器（第 75–79 殘基 T–V–G–Y–G）：主鏈的羰基氧全部朝向孔軸，排成一條讓鉀離子穿過的軌道。結構裡的 3 個 K⁺ 幾乎正好在孔軸上（離軸 < 0.15 Å），各被 ${nO[0]}、${nO[1]}、${nO[2]} 個氧包住，平均距離 ${mean[0]}、${mean[1]}、${mean[2]} Å（3.2 Å 的解析度下誤差約 ±0.3 Å）。孔道半徑最窄 ${st.minR} Å（以氧的范德華球計），而濾器下方有個半徑 ${st.cavR} Å 的中央空腔，可以放下還帶著水的 K⁺。文獻上的解釋：氧的間距剛好和脫水後的 K⁺（離子半徑 1.38 Å）配位；Na⁺（1.02 Å）太小、湊不齊這些氧，所以通過的代價較高。拖動探針，看孔道半徑沿軸如何變化。`,
    `Four chains enclose one pore, and its narrowest part is the selectivity filter (residues 75–79, T–V–G–Y–G): every backbone carbonyl oxygen points at the axis, forming a track for potassium ions. The 3 K⁺ in the structure sit almost exactly on the pore axis (< 0.15 Å off) and are wrapped by ${nO[0]}, ${nO[1]} and ${nO[2]} oxygens at mean distances of ${mean[0]}, ${mean[1]} and ${mean[2]} Å (±0.3 Å at 3.2 Å resolution). The pore radius is only ${st.minR} Å at its narrowest (counting oxygen van der Waals spheres), while below the filter there is a central cavity of ${st.cavR} Å radius that can hold a K⁺ still carrying its water. The literature explanation: the oxygen spacing fits dehydrated K⁺ (ionic radius 1.38 Å); Na⁺ (1.02 Å) is too small to reach all these oxygens, so passing it costs more. Drag the probe to see how the pore radius changes along the axis.`));
  $('sCh').textContent = `4 / ${st.natoms.toLocaleString('en-US')}`; $('sDim').textContent = `${g.width} / ${(g.zmax - g.zmin).toFixed(0)} Å`;
  $('sMin').textContent = `${st.minR} Å`; $('sCav').textContent = `${st.cavR} Å`; $('sSeq').textContent = 'T–V–G–Y–G'; $('sIon').textContent = `3（${Lx('配位數', 'CN')} ${nO.join(' / ')}）`;
  $('iTable').innerHTML = `<thead><tr><th>K⁺</th><th>氧原子</th><th>距離</th></tr></thead><tbody>${D.coord.map((row, i) => row.map((c) => `<tr><td>K⁺ ${i + 1}</td><td>${esc(rz(c.r))} ${esc(c.a)}</td><td class="num">${c.d.toFixed(2)} Å</td></tr>`).join('')).join('')}</tbody>`;
  $('cpNote').textContent = Lx('青線＝各高度可放進孔道的最大球半徑；黃帶＝濾器；紫點＝K⁺；紫虛線＝K⁺ 離子半徑 1.38 Å；粉線＝探針目前位置。', 'Cyan = radius of the largest sphere that fits at each height; yellow band = filter; purple dots = K⁺; dashed purple = K⁺ ionic radius 1.38 Å; pink line = current probe position.');
}
function syncUI() {
  const set = (id, val) => document.querySelectorAll(`#${id} button`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === val)));
  set('surfChips', S.surf); set('qChips', S.quality);
  $('ribBtn').setAttribute('aria-pressed', String(S.rib)); $('pkBtn').setAttribute('aria-pressed', String(S.pocket)); $('intBtn').setAttribute('aria-pressed', String(S.inter)); $('probeBtn').setAttribute('aria-pressed', String(S.probe)); $('rot').setAttribute('aria-pressed', String(S.autoRotate));
  $('play').dataset.state = S.playing ? 'pause' : 'play';
}
$('surfChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.surf = b.dataset.v; applyVis(); syncUI(); needsRender = true; });
$('ribBtn').addEventListener('click', () => { S.rib = !S.rib; applyVis(); syncUI(); needsRender = true; });
$('pkBtn').addEventListener('click', () => { S.pocket = !S.pocket; applyVis(); syncUI(); needsRender = true; });
$('intBtn').addEventListener('click', () => { S.inter = !S.inter; applyVis(); syncUI(); needsRender = true; });
$('probeBtn').addEventListener('click', () => { S.probe = !S.probe; applyVis(); syncUI(); needsRender = true; });
$('rot').addEventListener('click', () => { S.autoRotate = !S.autoRotate; syncUI(); });
$('cut').addEventListener('input', (e) => { S.cut = +e.target.value; needsRender = true; });
$('qChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.quality = b.dataset.v; S.manualQ = true; setupPost(); load(); pose(); syncUI(); });
$('play').addEventListener('click', () => { if (!S.playing) S.t = 0; S.playing = !S.playing; syncUI(); });
$('redock').addEventListener('click', () => { S.t = 0; S.playing = true; S.autoRotate = false; syncUI(); });
$('dock').addEventListener('input', (e) => { S.lift = +e.target.value / 1000; S.playing = false; pose(); syncUI(); });
$('wholeBtn').addEventListener('click', () => frameCam(false, true));
$('pocketBtn').addEventListener('click', () => frameCam(false, false));
controls.addEventListener('start', () => { if (S.autoRotate) { S.autoRotate = false; syncUI(); } });
let camAnim = null;
function frameCam(instant, whole) {
  const tgt = whole ? new THREE.Vector3() : root.localToWorld(at((D.geom.filterZ[0] + D.geom.filterZ[1]) / 2));
  const dist = whole ? 150 : 55;
  const to = tgt.clone().add(new THREE.Vector3(dist, dist * 0.1, dist * 0.2));
  if (instant) { camera.position.copy(to); controls.target.copy(tgt); }
  else camAnim = { t0: performance.now(), from: camera.position.clone(), to, tf: controls.target.clone(), tt: tgt };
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
window.__kcsa = { S, load, pose, frameCam };
