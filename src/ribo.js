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
import DICT from './dict/ribo.js';
initI18n(DICT);
import { initFormulas } from './formulas.js'; initFormulas('ribo');

const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ease = (u) => u * u * (3 - 2 * u);
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const C = (h) => new THREE.Color(h);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const D = await (await fetch('ribo_data.json')).json();

/* ------------------------------------------------------------------ state & renderer */
const mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const S = { rep: 'cartoon', col: 'kind', split: 0, splitT: 0, cycle: true, t0: performance.now(), quality: mobile ? 'high' : 'ultra', manualQ: false, autoRotate: true };
const stage = $('stage'), canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NeutralToneMapping;
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0, 200, 2000);
const camera = new THREE.PerspectiveCamera(32, 1, 2, 8000);
const controls = new OrbitControls(camera, canvas); controls.enableDamping = true; controls.dampingFactor = 0.08; controls.autoRotateSpeed = 0.4;
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.55;
const hemi = new THREE.HemisphereLight(0xdfeaf5, 0x3a2f2a, 0.6); scene.add(hemi);
const key = new THREE.DirectionalLight(0xfff4e6, 2.2); const keyT = new THREE.Object3D(); scene.add(keyT, key); key.target = keyT;
const rim = new THREE.DirectionalLight(0x9cc9ff, 0.9); scene.add(rim);
const QUAL = { fast: { pr: 1, ao: false, sps: 4, prof: 8, tube: 3, rad: 6, msaa: 0 }, high: { pr: 1.5, ao: true, sps: 6, prof: 10, tube: 4, rad: 8, msaa: 4 }, ultra: { pr: 2, ao: true, sps: 8, prof: 12, tube: 6, rad: 10, msaa: 4 } };
const phys = (o = {}) => new THREE.MeshPhysicalMaterial({ roughness: 0.34, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.28, ...o });
const KC = { r16: C('#22aec6'), r23: C('#3b82f6'), r5: C('#a66bff'), pS: C('#f5b83d'), pL: C('#f2733a'), trnaA: C('#2fbf71'), trnaP: C('#ff4fd8'), trnaE: C('#c9d0d4'), mrna: C('#ffffff') };
const KN = { r16: '16S rRNA', r23: '23S rRNA', r5: '5S rRNA', pS: '30S 蛋白質', pL: '50S 蛋白質', trnaA: 'A 位 tRNA', trnaP: 'P 位 tRNA', mrna: 'mRNA' };
const BASEC = { A: C('#2fbf71'), U: C('#e5484d'), G: C('#f5b83d'), C: C('#3b82f6') };
const RNAC = C('#4f8fe8'), PROTC = C('#f2973a');

/* ------------------------------------------------------------------ geometry builders */
const solidMat = phys({ vertexColors: true });
const surfMat = phys({ vertexColors: true, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, roughness: 0.25, clearcoat: 0.9 });
const g30 = new THREE.Group(), g50 = new THREE.Group(), gM = new THREE.Group(), gA = new THREE.Group(), gP = new THREE.Group(), gE = new THREE.Group();
scene.add(g30, g50, gM, gA, gP, gE);
const group = (kind) => (kind === 'r16' || kind === 'pS' ? g30 : kind === 'trnaA' ? gA : kind === 'trnaP' ? gP : kind === 'trnaE' ? gE : kind === 'mrna' ? gM : g50);
const withColor = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[3 * i] = c.r; a[3 * i + 1] = c.g; a[3 * i + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (g.attributes.uv) g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
function colorFor(kind, isRna, base) {
  if (S.col === 'kind') return KC[kind] || C('#ccc');
  if (S.col === 'rnaprot') return isRna ? RNAC : PROTC;
  return isRna && base && BASEC[base] ? BASEC[base] : isRna ? RNAC : C('#9aa6ad');
}
function naGeo(ch, q) {
  const d = ch.na, n = d.b.length, parts = [], kind = ch.kind;
  const pts = []; for (let i = 0; i < n; i++) pts.push(new THREE.Vector3(d.p[3 * i], d.p[3 * i + 1], d.p[3 * i + 2]));
  let seg = [pts[0]];
  const tubeCol = S.col === 'base' ? C('#d5dbdf') : colorFor(kind, true);
  const flush = () => { if (seg.length > 1) parts.push(withColor(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(seg, false, 'centripetal'), seg.length * q.tube, kind.startsWith('trna') || kind === 'mrna' ? 1.15 : 0.95, q.rad, false), tubeCol)); };
  for (let i = 1; i < n; i++) { if (pts[i].distanceTo(pts[i - 1]) > 9) { flush(); seg = []; } seg.push(pts[i]); }
  flush();
  const box = new THREE.BoxGeometry(1, 1, 1); box.deleteAttribute('uv');
  const mats = [];
  for (let i = 0; i < n; i++) {
    const a = new THREE.Vector3(d.c1[3 * i], d.c1[3 * i + 1], d.c1[3 * i + 2]), b = new THREE.Vector3(d.bc[3 * i], d.bc[3 * i + 1], d.bc[3 * i + 2]);
    const dir = b.clone().sub(a), len = dir.length() * 1.75; dir.normalize();
    const nrm = new THREE.Vector3(d.bn[3 * i], d.bn[3 * i + 1], d.bn[3 * i + 2]);
    const side = new THREE.Vector3().crossVectors(nrm, dir).normalize(), up = new THREE.Vector3().crossVectors(dir, side).normalize();
    const m = new THREE.Matrix4().makeBasis(dir.clone().multiplyScalar(len), side.clone().multiplyScalar('AG'.includes(d.b[i]) ? 2.4 : 1.8), up.clone().multiplyScalar(0.7)).setPosition(a.clone().addScaledVector(dir, len / 2));
    const g = box.clone().applyMatrix4(m);
    const c = S.col === 'base' ? BASEC[d.b[i]] || RNAC : colorFor(kind, true).clone().lerp(C('#ffffff'), 0.18);
    mats.push(withColor(g, c));
  }
  if (mats.length) parts.push(mergeGeometries(mats));
  return mergeGeometries(parts);
}
function protGeo(ch, q) {
  const c = colorFor(ch.kind, false);
  return mergeGeos(ch.segs.map((s) => { const n = s.ss.length, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) { col[3 * i] = c.r; col[3 * i + 1] = c.g; col[3 * i + 2] = c.b; } return ribbonGeometry({ ca: s.ca, c: s.c, o: s.o, ss: s.ss, colors: col, sps: q.sps, M: q.prof }); }));
}
const cartoon = []; let surf30 = null, surf50 = null;
function buildCartoon() {
  for (const m of cartoon) { m.removeFromParent(); m.geometry.dispose(); }
  cartoon.length = 0;
  const q = QUAL[S.quality];
  const buckets = new Map(); // group -> [geoms (non-indexed)]
  for (const ch of D.chains) {
    let g = ch.na ? naGeo(ch, q) : ch.segs.length ? protGeo(ch, q) : null;
    if (!g) continue;
    if (g.index) g = g.toNonIndexed();
    const grp = group(ch.kind); if (!buckets.has(grp)) buckets.set(grp, []); buckets.get(grp).push(g);
  }
  for (const [grp, geos] of buckets) { const m = new THREE.Mesh(mergeGeometries(geos), solidMat); m.castShadow = m.receiveShadow = true; grp.add(m); cartoon.push(m); geos.forEach((g) => g.dispose()); }
}
function buildSurface(s, grp) {
  const nv = s.nv, sp = new Int16Array(b64(s.pos).buffer), sn = new Int8Array(b64(s.nrm).buffer), raw = b64(s.idx), fr = b64(s.rna);
  const idx = nv < 65536 ? new Uint16Array(raw.buffer) : new Uint32Array(raw.buffer);
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3);
  for (let i = 0; i < nv * 3; i++) { pos[i] = sp[i] / 10; nor[i] = sn[i] / 127; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.userData.fr = fr;
  const m = new THREE.Mesh(g, surfMat); m.renderOrder = 3; grp.add(m); return m;
}
function colorSurfaces() {
  for (const [m, kindR, kindP] of [[surf30, 'r16', 'pS'], [surf50, 'r23', 'pL']]) {
    const col = m.geometry.attributes.color.array, fr = m.geometry.userData.fr, t = new THREE.Color();
    const cr = S.col === 'kind' ? KC[kindR] : RNAC, cp = S.col === 'kind' ? KC[kindP] : PROTC;
    for (let i = 0; i < fr.length; i++) { t.copy(cp).lerp(cr, fr[i] / 255); col[3 * i] = t.r; col[3 * i + 1] = t.g; col[3 * i + 2] = t.b; }
    m.geometry.attributes.color.needsUpdate = true;
  }
}
function applyRep() {
  const cart = S.rep !== 'solid';
  cartoon.forEach((m) => (m.visible = cart || m.parent === gA || m.parent === gP || m.parent === gM || m.parent === gE));
  surf30.visible = surf50.visible = S.rep !== 'cartoon';
  surfMat.opacity = S.rep === 'solid' ? 1 : 0.3; surfMat.transparent = S.rep !== 'solid'; surfMat.depthWrite = S.rep === 'solid'; surfMat.needsUpdate = true;
}

/* ------------------------------------------------------------------ markers */
const glow = (col, r) => new THREE.Mesh(new THREE.SphereGeometry(r, 32, 22), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.0, transparent: true, opacity: 0.55, depthWrite: false }));
const ptcM = glow(0xffd25e, 5); ptcM.position.set(...D.ptc.p); g50.add(ptcM);
const decM = glow(0x7df0ff, 5); decM.position.set(...D.ptc.dec); g30.add(decM);
const flash = glow(0xffffff, 9); flash.position.set(...D.ptc.p); g50.add(flash); flash.material.opacity = 0;

/* ------------------------------------------------------------------ translocation geometry: A-site pose -> P-site pose */
const chA = D.chains.find((c) => c.kind === 'trnaA'), chP = D.chains.find((c) => c.kind === 'trnaP'), chM = D.chains.find((c) => c.kind === 'mrna');
const T_AP = (() => { const r = D.trnaT.R, m = new THREE.Matrix4().set(r[0], r[1], r[2], 0, r[3], r[4], r[5], 0, r[6], r[7], r[8], 0, 0, 0, 0, 1); return { q: new THREE.Quaternion().setFromRotationMatrix(m), cp: new THREE.Vector3(...D.trnaT.cp), cq: new THREE.Vector3(...D.trnaT.cq) }; })();
const centroid = (ch) => { const v = new THREE.Vector3(), n = ch.na.b.length; for (let i = 0; i < n; i++) v.add(new THREE.Vector3(ch.na.p[3 * i], ch.na.p[3 * i + 1], ch.na.p[3 * i + 2])); return v.multiplyScalar(1 / n); };
const cA = centroid(chA), cP = centroid(chP);
const apply = (T, x) => x.clone().sub(T.cp).applyQuaternion(T.q).add(T.cq);
const tA = apply(T_AP, cA).sub(cA), tP = apply(T_AP, cP).sub(cP);
const mShift = (() => { const p = chM.na.p, n = chM.na.b.length; if (n < 5) return new THREE.Vector3(); const a = new THREE.Vector3(p[0], p[1], p[2]), b = new THREE.Vector3(p[3 * (n - 1)], p[3 * (n - 1) + 1], p[3 * (n - 1) + 2]); return b.sub(a).multiplyScalar(-3 / (n - 1)); })();
const outA = cA.clone().normalize().multiplyScalar(140), outP = cP.clone().normalize().multiplyScalar(140);
const qI = new THREE.Quaternion(), tmpQ = new THREE.Quaternion();
function pose(grp, c, tr, u, extra) {
  // rotate about the tRNA's own centroid c by slerp(I, q, u), translate by u*tr (+ extra)
  tmpQ.copy(qI).slerp(T_AP.q, u);
  grp.quaternion.copy(tmpQ);
  const p = c.clone().sub(c.clone().applyQuaternion(tmpQ)).addScaledVector(tr, u);
  if (extra) p.add(extra);
  grp.position.copy(p);
}
const STAGES = [['tRNA 帶著胺基酸進入 A 位', 1.6], ['肽鍵形成：鏈轉到 A 位 tRNA 上', 1.2], ['移位：tRNA A→P、P→E，mRNA 前進 3 個核苷酸', 2.4], ['E 位 tRNA 離開', 1.4]];
const TOTAL = STAGES.reduce((s, x) => s + x[1], 0);
function setCycle(tt) {
  let t = tt % TOTAL, st = 0; while (t > STAGES[st][1]) { t -= STAGES[st][1]; st++; }
  const u = t / STAGES[st][1];
  const sep = new THREE.Vector3(...D.sep);
  let aIn = 1, aMove = 0, pMove = 0, pOut = 0, mv = 0, fl = 0;
  if (st === 0) { aIn = ease(u); }
  if (st === 1) { fl = Math.sin(u * Math.PI); }
  if (st === 2) { aMove = ease(u); pMove = ease(u); mv = ease(u); }
  if (st === 3) { aMove = 1; pMove = 1; mv = 1; pOut = ease(u); }
  pose(gA, cA, tA, aMove, outA.clone().multiplyScalar(1 - aIn));
  gA.scale.setScalar(1); gA.visible = true;
  pose(gP, cP, tP, pMove, outP.clone().multiplyScalar(pOut));
  gP.visible = pOut < 0.98;
  gM.position.copy(mShift).multiplyScalar(mv).addScaledVector(sep, S.split * 70);
  flash.material.opacity = 0.75 * fl; flash.scale.setScalar(1 + fl);
  $('stage1').textContent = STAGES[st][0];
  document.querySelectorAll('#cycleSteps li').forEach((li, i) => li.classList.toggle('on', i === st));
}
function setSplit(s) {
  const sep = new THREE.Vector3(...D.sep);
  g30.position.copy(sep).multiplyScalar(s * 70); g50.position.copy(sep).multiplyScalar(-s * 70);
  gM.position.copy(sep).multiplyScalar(s * 70);
}

/* ------------------------------------------------------------------ labels */
const labelsEl = $('labels'), va = new THREE.Vector3();
const L = [
  [() => new THREE.Vector3(...D.ptc.p).add(g50.position), '肽基轉移中心（23S A2451）', '#ffd25e'],
  [() => new THREE.Vector3(...D.ptc.dec).add(g30.position), '解碼中心（16S A1492/A1493）', '#7df0ff'],
  [() => new THREE.Vector3(...D.sep).multiplyScalar(110).add(g30.position), '30S 小次單元', KC.r16.getStyle()],
  [() => new THREE.Vector3(...D.sep).multiplyScalar(-120).add(g50.position), '50S 大次單元', KC.r23.getStyle()],
];
function placeLabels() {
  labelsEl.innerHTML = L.map(([f, t, c]) => { va.copy(f()).project(camera); if (va.z > 1) return ''; const x = (va.x * 0.5 + 0.5) * stage.clientWidth, y = (-va.y * 0.5 + 0.5) * stage.clientHeight; return `<span class="lbl tag" style="color:${c};transform:translate(${x.toFixed(0)}px,${y.toFixed(0)}px) translate(-50%,-50%)">${esc(t)}</span>`; }).join('');
}

/* ------------------------------------------------------------------ panel & controls */
const nProt = D.chains.filter((c) => c.kind === 'pS' || c.kind === 'pL').length;
const nNt = D.chains.filter((c) => c.kind.startsWith('r')).reduce((s, c) => s + c.n, 0);
const nAa = D.chains.filter((c) => c.kind === 'pS' || c.kind === 'pL').reduce((s, c) => s + c.n, 0);
const rnaFrac = D.mass.rna / (D.mass.rna + D.mass.prot);
$('finding').textContent = Lx(`細胞裡每一個蛋白質都是在這台機器上組出來的：小次單元（30S）讀 mRNA 的密碼子，大次單元（50S）把胺基酸接成鏈。它大約 ${Math.round(rnaFrac * 100)}% 是 RNA，真正接肽鍵的催化中心也全是 RNA——離 23S rRNA 的 A2451 最近的蛋白質原子（${D.ptc.prot.name}）都還有 ${D.ptc.prot.d} Å。一條 tRNA 從解碼中心的反密碼子伸到 ${D.ptc.dist} Å 外的催化中心，同時跨在兩個次單元上。`, `Every protein in the cell is assembled on this machine: the small subunit (30S) reads the codons of the mRNA, and the large subunit (50S) links the amino acids into a chain. It is about ${Math.round(rnaFrac * 100)}% RNA, and the catalytic centre that actually forms the peptide bond is also all RNA — the nearest protein atom (${D.ptc.prot.name}) is still ${D.ptc.prot.d} Å away from A2451 of the 23S rRNA. A single tRNA stretches from the anticodon at the decoding centre to the catalytic centre ${D.ptc.dist} Å away, spanning both subunits at once.`);
$('sChains').textContent = Lx(`${nProt} 個蛋白 + 3 條 rRNA`, `${nProt} proteins + 3 rRNAs`);
$('sNt').textContent = `${nNt.toLocaleString()} nt`; $('sAa').textContent = `${nAa.toLocaleString()} aa`;
$('sAtoms').textContent = D.natoms.toLocaleString();
$('sMass').textContent = Lx(`RNA ${D.mass.rna} ／ 蛋白 ${D.mass.prot} MDa（${Math.round(rnaFrac * 100)}% RNA）`, `RNA ${D.mass.rna} / protein ${D.mass.prot} MDa (${Math.round(rnaFrac * 100)}% RNA)`);
$('sPtc').textContent = `${D.ptc.prot.d} Å（${D.ptc.prot.name}）`;
$('sSpan').textContent = Lx(`${D.facts.trnaP.span} Å（P 位）`, `${D.facts.trnaP.span} Å (P site)`);
$('cycleSteps').innerHTML = STAGES.map((s) => `<li>${esc(s[0])}</li>`).join('');
$('legend').innerHTML = Object.entries(KN).map(([k, n]) => `<span><i style="--c:${KC[k].getStyle()}"></i>${esc(n)}</span>`).join('');
function syncUI() {
  const set = (id, val) => document.querySelectorAll(`#${id} button`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === val)));
  set('repChips', S.rep); set('colChips', S.col); set('qChips', S.quality);
  $('cycleBtn').setAttribute('aria-pressed', String(S.cycle)); $('rot').setAttribute('aria-pressed', String(S.autoRotate));
  $('legend').hidden = S.col !== 'kind';
}
const chip = (id, fn) => $(id).addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { fn(b.dataset.v); syncUI(); } });
chip('repChips', (v) => { S.rep = v; applyRep(); });
chip('colChips', (v) => { S.col = v; buildCartoon(); colorSurfaces(); applyRep(); });
chip('qChips', (v) => { S.quality = v; S.manualQ = true; setupPost(); buildCartoon(); applyRep(); });
$('cycleBtn').addEventListener('click', () => { S.cycle = !S.cycle; syncUI(); });
$('rot').addEventListener('click', () => { S.autoRotate = !S.autoRotate; syncUI(); });
$('splitR').addEventListener('input', (e) => { S.splitT = +e.target.value / 100; });
$('resetCam').addEventListener('click', () => frameCam(false));
controls.addEventListener('start', () => { if (S.autoRotate) { S.autoRotate = false; syncUI(); } });
let camAnim = null;
function frameCam(instant) {
  const asp = stage.clientWidth / Math.max(1, stage.clientHeight), half = Math.min(THREE.MathUtils.degToRad(16), Math.atan(Math.tan(THREE.MathUtils.degToRad(16)) * asp));
  const side = new THREE.Vector3().crossVectors(new THREE.Vector3(...D.sep), new THREE.Vector3(0, 1, 0)).normalize();
  const to = side.multiplyScalar(1).add(new THREE.Vector3(0, 0.35, 0)).normalize().multiplyScalar((D.radius * 1.05) / Math.sin(half));
  if (instant) { camera.position.copy(to); controls.target.set(0, 0, 0); } else camAnim = { t0: performance.now(), from: camera.position.clone(), to };
}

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
    gt.updateGtaoMaterial({ radius: 9, distanceExponent: 1.5, thickness: 6, scale: 1.2, samples: S.quality === 'ultra' ? 16 : 12 });
    gt.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    composer.addPass(gt); composer.addPass(new OutputPass());
  }
  resize();
}
const probe = document.createElement('i'); probe.style.cssText = 'position:absolute;width:0;height:0;color:var(--scene);visibility:hidden'; document.body.appendChild(probe);
function applyTheme() { const c = new THREE.Color(getComputedStyle(probe).color); scene.background = c; scene.fog.color.copy(c); hemi.intensity = c.getHSL({}).l < 0.4 ? 0.6 : 0.85; }
new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
function resize() { const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); if (composer) composer.setSize(w, h); }
new ResizeObserver(resize).observe(stage);
let last = performance.now(), simT = 0;
const ft = []; let gov = 0; const v3 = new THREE.Vector3();
function tick(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (S.cycle) simT += dt;
  S.split += (S.splitT - S.split) * Math.min(1, dt * 4);
  setSplit(S.split);
  if (S.cycle) setCycle(simT); else { pose(gA, cA, tA, 0); pose(gP, cP, tP, 0); gP.visible = true; gM.position.copy(new THREE.Vector3(...D.sep)).multiplyScalar(S.split * 70); flash.material.opacity = 0; $('stage1').textContent = '晶體中的狀態：A 位與 P 位各有一條 tRNA'; document.querySelectorAll('#cycleSteps li').forEach((li) => li.classList.remove('on')); }
  $('splitLbl').textContent = S.split < 0.02 ? '兩個次單元扣在一起' : Lx(`分開 ${Math.round(S.split * 140)} Å`, `Separated by ${Math.round(S.split * 140)} Å`);
  if (camAnim) { const u = ease(clamp((now - camAnim.t0) / 900, 0, 1)); camera.position.lerpVectors(camAnim.from, camAnim.to, u); if (u >= 1) camAnim = null; }
  controls.autoRotate = S.autoRotate; controls.update();
  const d = camera.position.distanceTo(controls.target);
  v3.set(-0.55, 0.75, 0.45).normalize().applyQuaternion(camera.quaternion).multiplyScalar(d * 1.3).add(controls.target); key.position.copy(v3); keyT.position.copy(controls.target);
  v3.set(0.6, -0.2, -1).normalize().applyQuaternion(camera.quaternion).multiplyScalar(d).add(controls.target); rim.position.copy(v3);
  scene.fog.near = d - 120; scene.fog.far = d + 520;
  if (composer) composer.render(); else renderer.render(scene, camera);
  placeLabels();
  if (!S.manualQ) {
    ft.push(dt); if (ft.length > 120) ft.shift(); gov += dt;
    if (gov > 4 && ft.length === 120) { const avg = ft.reduce((a, b) => a + b, 0) / 120; if (avg > 0.028 && S.quality !== 'fast') { S.quality = S.quality === 'ultra' ? 'high' : 'fast'; setupPost(); buildCartoon(); applyRep(); syncUI(); toast('為了維持流暢，畫質自動調降一級——可隨時切回'); ft.length = 0; gov = 0; } }
  }
  requestAnimationFrame(tick);
}
function toast(m) { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => (t.hidden = true), 4200); }

setupPost(); applyTheme(); buildCartoon();
surf30 = buildSurface(D.surf30, g30); surf50 = buildSurface(D.surf50, g50); colorSurfaces(); applyRep();
frameCam(true); syncUI();
$('loading').hidden = true;
requestAnimationFrame(tick);
window.__ribo = { S, T_AP };
