import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ribbonGeometry, mergeGeos } from './ribbon.js';
import { initI18n, t as tx, L as Lx, rz } from './i18n.js';
import DICT from './dict/fp.js';
initI18n(DICT);
import { initFormulas } from './formulas.js'; initFormulas('fp');

const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ease = (u) => u * u * (3 - 2 * u);
const easeOut = (u) => 1 - (1 - u) ** 3;
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const C = (h) => new THREE.Color(h);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const DATA = await (await fetch('fp_data.json')).json();
const byKey = Object.fromEntries(DATA.map((d) => [d.key, d]));
const ix = (d, t) => d.inter.filter((x) => x.t === t);
const fmtD = (x) => `${x.toFixed(1)} Å`;
const minD = (d, re, t) => Math.min(...d.inter.filter((x) => re.test(x.lab) && (!t || x.t === t)).map((x) => x.d));
const INFO = {
  gfp: { zh: '綠色螢光蛋白 GFP', brand: '維多利亞多管發光水母', disease: '發 509 nm 綠光', target: '綠色螢光蛋白 S65T（Aequorea victoria）', pdb: '1EMA', abs: 489, em: 509, glow: 0x35ff7a,
    story: (d) => { const g = d.geom; return `GFP 的 ${g.strands} 條 β 股捲成半徑約 ${g.radius} Å、高約 ${g.height} Å 的桶，一條螺旋從桶中央穿過，發色團（Thr65–Tyr66–Gly67 自己環化而成）就掛在螺旋中段，離桶軸只有 ${g.ligPerp} Å。桶壁把它埋得很深（${Math.round(d.buried * 100)}% 的表面被包住），並用氫鍵固定：酚羥基抓住 His148（${fmtD(minD(d, /^His148/, 'hb'))}）與 Thr203（${fmtD(minD(d, /^Thr203/, 'hb'))}），咪唑啉酮的羰基被 Arg96（${fmtD(minD(d, /^Arg96/, 'hb'))}）與 Gln94 夾住，Thr65 的羥基連到 Glu222。桶一旦被拆開（變性），螢光就消失——折疊本身就是發光的條件。`; },
    storyEn: (d) => { const g = d.geom; return `GFP's ${g.strands} β-strands roll into a barrel about ${g.radius} Å in radius and ${g.height} Å tall, with a helix running through its centre; the chromophore (formed when Thr65–Tyr66–Gly67 cyclise on their own) hangs on the middle of that helix, only ${g.ligPerp} Å from the barrel axis. The barrel wall buries it deeply (${Math.round(d.buried * 100)}% of its surface is enclosed) and pins it with hydrogen bonds: the phenol OH grips His148 (${fmtD(minD(d, /^His148/, 'hb'))}) and Thr203 (${fmtD(minD(d, /^Thr203/, 'hb'))}), the imidazolinone carbonyl is clamped by Arg96 (${fmtD(minD(d, /^Arg96/, 'hb'))}) and Gln94, and the hydroxyl of Thr65 reaches Glu222. Once the barrel is taken apart (denatured) the fluorescence disappears — folding itself is the condition for light.`; } },
  dsred: { zh: '紅色螢光蛋白 DsRed', brand: '盤珊瑚', disease: '發 583 nm 紅橙光', target: '紅色螢光蛋白 DsRed（Discosoma，珊瑚）', pdb: '1G7K', abs: 558, em: 583, glow: 0xff9a1a,
    story: (d) => { const g = d.geom; return `珊瑚的 DsRed 長得和水母的 GFP 幾乎是同一種桶：${g.strands} 條 β 股、半徑約 ${g.radius} Å、高約 ${g.height} Å，發色團同樣懸在中央、離桶軸 ${g.ligPerp} Å。差別在發色團本身——它在 Gln 這一側多出一個 C=N（醯亞胺）雙鍵，共軛系統更長，吸收與發射都往長波長移：從綠色變成橙紅色。周圍的氫鍵網路也不同：酚羥基抓 Ser146 與 Lys163，咪唑啉酮羰基抓 Arg95（${fmtD(minD(d, /^Arg95/, 'hb'))}），Gln 一側的側鏈還連到 Asn42 與 Gln213。同一座桶，換掉發色團與它的鄰居，就換了顏色。`; },
    storyEn: (d) => { const g = d.geom; return `DsRed from coral is almost the same barrel as jellyfish GFP: ${g.strands} β-strands, about ${g.radius} Å in radius and ${g.height} Å tall, with the chromophore hanging in the centre ${g.ligPerp} Å from the axis. The difference is the chromophore itself — on the Gln side it carries an extra C=N (acylimine) double bond, giving a longer conjugated system, so both absorption and emission shift to longer wavelengths: from green to orange-red. The surrounding hydrogen-bond network differs too: the phenol OH grips Ser146 and Lys163, the imidazolinone carbonyl grips Arg95 (${fmtD(minD(d, /^Arg95/, 'hb'))}), and the Gln-side group also reaches Asn42 and Gln213. Same barrel, different chromophore and neighbours, different colour.`; } },
};
const ORDER = ['gfp', 'dsred'];

/* ------------------------------------------------------------------ state & renderer */
const mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const S = { glowT: 0, k: 'gfp', surf: 'glass', rib: true, pocket: true, inter: true, cut: 0.3, t: 0, playing: true, quality: mobile ? 'high' : 'ultra', manualQ: false, autoRotate: false, hover: -1, barrel: false };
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
const ELC = { C: C('#c3cbd0'), N: C('#3d6be3'), O: C('#e3402e'), S: C('#f3c53a'), F: C('#8fe36b'), CL: C('#4fd06b'), P: C('#f29a38') };
const LIGC = C('#f5b83d');
const SSC = { H: C('#e7849f'), G: C('#c79ae0'), E: C('#f0c36a'), C: C('#9fb1bc') };
const HYD = ['#1c8aa6', '#7fc7cf', '#e8e4dc', '#f0b072', '#d9662a'].map(C);
const ramp = (P, t, out) => { t = clamp(t, 0, 1) * (P.length - 1); const i = Math.min(P.length - 2, Math.floor(t)); return out.copy(P[i]).lerp(P[i + 1], t - i); };
const TCOL = { hb: C('#5fe1ff'), hbw: C('#8ad8ff'), hyd: C('#9be37a'), pi: C('#ffb347'), cov: C('#ff4fd8') };
const TNAME = { hb: '氫鍵', hbw: '經水氫鍵', hyd: '疏水接觸', pi: 'π 堆疊', cov: '共價鍵' };

/* ------------------------------------------------------------------ build one complex */
const root = new THREE.Group(); scene.add(root);
const ligG = new THREE.Group(); root.add(ligG);   // ligand + its interaction ends move together during docking
let barrelMesh = null, D = null, ribMesh = null, surfMesh = null, pocketG = null, interG = null, ligMeshes = null, waterMesh = null;
const ligC = new THREE.Vector3(), appr = new THREE.Vector3();
let labels = [];
function disposeObj(o) { o.traverse((x) => { if (x.geometry) x.geometry.dispose(); }); o.removeFromParent(); }
function sphereInst(mat, n) { const m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, QUAL[S.quality].seg, Math.round(QUAL[S.quality].seg * 0.7)), mat, n); m.frustumCulled = false; return m; }
function cylInst(mat, n) { const g = new THREE.CylinderGeometry(1, 1, 1, Math.max(10, QUAL[S.quality].seg >> 1), 1, true); g.translate(0, 0.5, 0); const m = new THREE.InstancedMesh(g, mat, n); m.frustumCulled = false; return m; }
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Sv = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
function cylM(a, b, r) { const d = b.clone().sub(a); const l = d.length() || 1e-6; Q.setFromUnitVectors(UP, d.multiplyScalar(1 / l)); Sv.set(r, l, r); return M.compose(a, Q, Sv); }
const V3 = (arr, i) => new THREE.Vector3(arr[3 * i], arr[3 * i + 1], arr[3 * i + 2]);

function load(k) {
  D = byKey[k];
  for (const o of [ribMesh, surfMesh, pocketG, interG, waterMesh, barrelMesh]) if (o) disposeObj(o);
  ligG.clear();
  const q = QUAL[S.quality];
  ligC.set(...D.ligc);
  { const ax = new THREE.Vector3(...D.geom.axis).normalize(), cen = new THREE.Vector3(...D.geom.center), rel = ligC.clone().sub(cen); rel.addScaledVector(ax, -rel.dot(ax)); if (rel.length() < 0.5) rel.crossVectors(ax, UP); appr.copy(rel).normalize(); }
  ligMat.emissive.setHex(INFO[S.k].glow); ligMat.emissiveIntensity = 0.3;
  // ribbons
  ribMesh = new THREE.Mesh(mergeGeos(D.rib.map((r) => {
    const n = r.ri.length, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const c = SSC[r.ss[i]] || SSC.C; col[3 * i] = c.r; col[3 * i + 1] = c.g; col[3 * i + 2] = c.b; }
    return ribbonGeometry({ ca: r.ca, c: r.c, o: r.o, ss: r.ss, colors: col, sps: q.sps, M: q.prof });
  })), ribMat);
  root.add(ribMesh);
  // surface
  const s = D.surf, nv = s.nv, sp = new Int16Array(b64(s.pos).buffer), sn = new Int8Array(b64(s.nrm).buffer), raw = b64(s.idx);
  const idx = nv < 65536 ? new Uint16Array(raw.buffer) : new Uint32Array(raw.buffer), hyd = b64(s.hyd), dl = b64(s.dl);
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3);
  const tmp = new THREE.Color();
  for (let i = 0; i < nv * 3; i++) { pos[i] = sp[i] / 20; nor[i] = sn[i] / 127; }
  for (let i = 0; i < nv; i++) { ramp(HYD, hyd[i] / 255, tmp); if (dl[i] / 4 < 5) tmp.lerp(C('#ffffff'), 0.25 * (1 - dl[i] / 20)); col[3 * i] = tmp.r; col[3 * i + 1] = tmp.g; col[3 * i + 2] = tmp.b; }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); sg.setAttribute('color', new THREE.BufferAttribute(col, 3)); sg.setIndex(new THREE.BufferAttribute(idx, 1));
  surfMesh = new THREE.Mesh(sg, surfMat); surfMesh.renderOrder = 3; root.add(surfMesh);
  // pocket side chains
  pocketG = new THREE.Group(); root.add(pocketG);
  const P = D.pocket, na = P.el.length, pb = P.bonds;
  const ps = sphereInst(stickMat, na), pc = cylInst(stickMat, pb.length);
  for (let i = 0; i < na; i++) { const r = 0.15; M.makeScale(r, r, r).setPosition(P.x[3 * i], P.x[3 * i + 1], P.x[3 * i + 2]); ps.setMatrixAt(i, M); ps.setColorAt(i, P.el[i] === 'C' ? C('#7f949e') : ELC[P.el[i]] || ELC.C); }
  for (let b = 0; b < pb.length; b += 2) {
    const a1 = pb[b], a2 = pb[b + 1], pa = V3(P.x, a1), pq = V3(P.x, a2), mid = pa.clone().add(pq).multiplyScalar(0.5);
    pc.setMatrixAt(b, cylM(pa, mid, 0.15)); pc.setColorAt(b, P.el[a1] === 'C' ? C('#7f949e') : ELC[P.el[a1]] || ELC.C);
    pc.setMatrixAt(b + 1, cylM(pq, mid, 0.15)); pc.setColorAt(b + 1, P.el[a2] === 'C' ? C('#7f949e') : ELC[P.el[a2]] || ELC.C);
  }
  pc.count = pb.length; pocketG.add(ps, pc);
  // waters
  waterMesh = sphereInst(waterMat, Math.max(1, D.water.length));
  D.water.forEach((w, i) => { M.makeScale(0.55, 0.55, 0.55).setPosition(...w); waterMesh.setMatrixAt(i, M); });
  waterMesh.count = D.water.length; root.add(waterMesh);
  // ligand (in a group, so docking can move it); positions relative to ligand centroid
  const L = D.lig, nl = L.el.length;
  const ls = sphereInst(ligMat, nl), lc = cylInst(ligMat, L.bonds.length);
  const lp = (i) => V3(L.x, i).sub(ligC);
  for (let i = 0; i < nl; i++) { const r = 0.4 * (L.el[i] === 'C' ? 1 : 1.05); M.makeScale(r, r, r).setPosition(lp(i)); ls.setMatrixAt(i, M); ls.setColorAt(i, L.el[i] === 'C' ? LIGC : ELC[L.el[i]] || ELC.C); }
  for (let b = 0; b < L.bonds.length; b += 2) {
    const a1 = L.bonds[b], a2 = L.bonds[b + 1], pa = lp(a1), pq = lp(a2), mid = pa.clone().add(pq).multiplyScalar(0.5);
    lc.setMatrixAt(b, cylM(pa, mid, 0.2)); lc.setColorAt(b, L.el[a1] === 'C' ? LIGC : ELC[L.el[a1]] || ELC.C);
    lc.setMatrixAt(b + 1, cylM(pq, mid, 0.2)); lc.setColorAt(b + 1, L.el[a2] === 'C' ? LIGC : ELC[L.el[a2]] || ELC.C);
  }
  ligG.add(ls, lc);
  // ring discs on the ligand
  for (const r of L.rings) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.15, 40), discMat);
    disc.position.set(...r.c).sub(ligC); disc.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...r.n)); disc.userData.pi = true;
    ligG.add(disc);
  }
  ligG.position.copy(ligC);
  // interactions (static ends on the protein; ligand ends are recomputed during docking)
  interG = new THREE.Group(); root.add(interG);
  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), beadMat, D.inter.length * 9); beads.frustumCulled = false; beads.count = 0; beads.setColorAt(0, C('#fff'));
  const cov = cylInst(covMat, 4); cov.count = 0;
  interG.add(beads, cov); interG.userData = { beads, cov };
  labels = [];
  const seen = new Set();
  for (const x of D.inter) {
    const lab = x.lab.split(' ')[0];
    if (x.t === 'hyd' || seen.has(lab) || lab === '水分子') continue; seen.add(lab);
    labels.push({ t: lab, p: new THREE.Vector3(...x.p) });
  }
  { const g = D.geom, ax = new THREE.Vector3(...g.axis).normalize();
    barrelMesh = new THREE.Mesh(new THREE.CylinderGeometry(g.radius, g.radius, g.height, 56, 1, true), new THREE.MeshBasicMaterial({ color: 0x7df0ff, wireframe: true, transparent: true, opacity: 0.22, depthWrite: false, clippingPlanes: [clip] }));
    barrelMesh.position.set(...g.center); barrelMesh.quaternion.setFromUnitVectors(UP, ax); barrelMesh.visible = S.barrel; root.add(barrelMesh); }
  S.t = 1; S.playing = true;
  renderPanel(); applyVis(); frameCam(true);
}
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();
function ligAtomWorld(i, out) { return out.set(D.lig.x[3 * i], D.lig.x[3 * i + 1], D.lig.x[3 * i + 2]).sub(ligC).applyQuaternion(ligG.quaternion).add(ligG.position); }
function updateInter(alpha) {
  const { beads, cov } = interG.userData;
  const m = beads.instanceMatrix.array; let k = 0, kc = 0;
  for (let xi = 0; xi < D.inter.length; xi++) {
    const x = D.inter[xi];
    if (x.t === 'cov') {
      ligAtomWorld(x.li, tmpV); tmpV2.set(...x.p);
      cov.setMatrixAt(kc++, cylM(tmpV.clone(), tmpV2.clone(), 0.26 * alpha));
      continue;
    }
    const a = x.t === 'pi' ? tmpV.set(...x.lc).sub(ligC).applyQuaternion(ligG.quaternion).add(ligG.position) : ligAtomWorld(x.li, tmpV);
    const b = tmpV2.set(...x.p);
    const nB = x.t === 'hyd' ? 5 : 7, rB = (x.t === 'hyd' ? 0.065 : x.t === 'pi' ? 0.1 : 0.09) * alpha * (S.hover === xi ? 1.8 : 1);
    const c = TCOL[x.t];
    for (let j = 1; j <= nB; j++) {
      const u = j / (nB + 1), o = 16 * k;
      m[o] = rB; m[o + 1] = 0; m[o + 2] = 0; m[o + 3] = 0; m[o + 4] = 0; m[o + 5] = rB; m[o + 6] = 0; m[o + 7] = 0; m[o + 8] = 0; m[o + 9] = 0; m[o + 10] = rB; m[o + 11] = 0;
      m[o + 12] = a.x + (b.x - a.x) * u; m[o + 13] = a.y + (b.y - a.y) * u; m[o + 14] = a.z + (b.z - a.z) * u; m[o + 15] = 1;
      beads.instanceColor.setXYZ(k, c.r * 1.6, c.g * 1.6, c.b * 1.6); k++;
    }
  }
  beads.count = S.inter ? k : 0; cov.count = kc;
  beads.instanceMatrix.needsUpdate = true; beads.instanceColor.needsUpdate = true; cov.instanceMatrix.needsUpdate = true;
}
const q0 = new THREE.Quaternion(), qI = new THREE.Quaternion();
function pose() {
  const I = INFO[S.k];
  ligG.position.copy(ligC); ligG.quaternion.identity();
  updateInter(1);
  if (waterMesh) waterMesh.visible = true;
  $('dockLbl').textContent = S.playing ? Lx(`示意：發色團吸收 ${I.abs} nm 的光，放出 ${I.em} nm 的螢光`, `Schematic: the chromophore absorbs ${I.abs} nm light and emits ${I.em} nm fluorescence`) : Lx('發光示意已暫停', 'Glow paused');
}
function applyVis() {
  ribMesh.visible = S.rib; surfMesh.visible = S.surf !== 'off'; pocketG.visible = S.pocket; interG.visible = S.inter;
  if (barrelMesh) barrelMesh.visible = S.barrel; surfMat.opacity = S.surf === 'solid' ? 1 : 0.24; surfMat.transparent = S.surf !== 'solid'; surfMat.depthWrite = S.surf === 'solid'; surfMat.needsUpdate = true;
  ligG.children.forEach((c) => { if (c.userData.pi) c.visible = S.inter; });
}

/* ------------------------------------------------------------------ panels */
function renderPanel() {
  const I = INFO[S.k], d = D, g = d.geom;
  $('dChips').innerHTML = ORDER.map((k) => `<button type="button" data-v="${k}" aria-pressed="${k === S.k}"><span>${esc(INFO[k].zh)}</span><small>${esc(INFO[k].disease)}</small></button>`).join('');
  $('dName').textContent = Lx(`${I.zh}（${I.brand}）`, `${tx(I.zh)} (${tx(I.brand)})`);
  $('dTarget').textContent = `${Lx('蛋白質：', 'Protein: ')}${tx(I.target)} · PDB ${I.pdb} · ${d.res.replace('ANGSTROMS.', 'Å').trim()}`;
  $('finding').textContent = rz(Lx(I.story(d), I.storyEn(d)));
  const nHb = ix(d, 'hb').length, nW = ix(d, 'hbw').length, nH = ix(d, 'hyd').length, nP = ix(d, 'pi').length, nC = ix(d, 'cov').length;
  $('sAtoms').textContent = `${d.lig.el.length}`; $('sHb').textContent = Lx(`${nHb}（另 ${nW} 條經水）`, `${nHb} (+${nW} via water)`);
  $('sHyd').textContent = Lx(`${nH} 個殘基`, `${nH} residues`); $('sPi').textContent = String(nP); $('sCov').textContent = String(nC);
  $('sStr').textContent = String(g.strands); $('sBarrel').textContent = `${g.radius} Å / ${g.height} Å`; $('sOff').textContent = `${g.ligPerp} Å`;
  $('sBur').textContent = `${Math.round(d.buried * 100)}%`; $('sPocket').textContent = Lx(`${d.pocket.list.length} 個殘基`, `${d.pocket.list.length} residues`);
  const rows = d.inter.map((x, i) => ({ x, i })).filter(({ x }) => x.t !== 'hyd');
  rows.sort((a, b) => ['cov', 'hb', 'pi', 'hbw'].indexOf(a.x.t) - ['cov', 'hb', 'pi', 'hbw'].indexOf(b.x.t) || a.x.d - b.x.d);
  $('iTable').innerHTML = `<thead><tr><th>類型</th><th>發色團</th><th>蛋白質</th><th>距離</th></tr></thead><tbody>${rows.map(({ x, i }) => `<tr data-i="${i}"><td><i style="--c:${TCOL[x.t].getStyle()}"></i>${TNAME[x.t]}${x.kind ? `（${x.kind}）` : ''}</td><td>${x.li >= 0 ? esc(d.lig.name[x.li]) : '芳香環'}</td><td>${esc(rz(x.lab))}</td><td class="num">${x.d.toFixed(2)} Å</td></tr>`).join('')}</tbody>`;
  $('pocketList').textContent = d.pocket.list.map((r) => rz(r.lab)).join('、');
}
function syncUI() {
  const set = (id, val) => document.querySelectorAll(`#${id} button`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === val)));
  set('surfChips', S.surf); set('qChips', S.quality);
  $('ribBtn').setAttribute('aria-pressed', String(S.rib)); $('pkBtn').setAttribute('aria-pressed', String(S.pocket)); $('intBtn').setAttribute('aria-pressed', String(S.inter)); $('rot').setAttribute('aria-pressed', String(S.autoRotate)); $('barrelBtn').setAttribute('aria-pressed', String(S.barrel));
  $('play').dataset.state = S.playing ? 'pause' : 'play';
}
$('dChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.k = b.dataset.v; load(S.k); pose(); syncUI(); });
$('surfChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.surf = b.dataset.v; applyVis(); syncUI(); needsRender = true; });
$('ribBtn').addEventListener('click', () => { S.rib = !S.rib; applyVis(); syncUI(); needsRender = true; });
$('pkBtn').addEventListener('click', () => { S.pocket = !S.pocket; applyVis(); syncUI(); needsRender = true; });
$('intBtn').addEventListener('click', () => { S.inter = !S.inter; applyVis(); pose(); syncUI(); needsRender = true; });
$('barrelBtn').addEventListener('click', () => { S.barrel = !S.barrel; applyVis(); syncUI(); needsRender = true; });
$('rot').addEventListener('click', () => { S.autoRotate = !S.autoRotate; syncUI(); });
$('cut').addEventListener('input', (e) => { S.cut = +e.target.value; needsRender = true; });
$('qChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.quality = b.dataset.v; S.manualQ = true; setupPost(); load(S.k); S.playing = true; pose(); syncUI(); });
$('play').addEventListener('click', () => { S.playing = !S.playing; if (!S.playing) { ligMat.emissiveIntensity = 0.3; } pose(); syncUI(); needsRender = true; });
$('redock').addEventListener('click', () => { S.t = 0; S.playing = true; syncUI(); });
$('dock').addEventListener('input', (e) => { S.t = +e.target.value / 1000; S.playing = false; pose(); syncUI(); needsRender = true; });
$('wholeBtn').addEventListener('click', () => frameCam(false, true));
$('pocketBtn').addEventListener('click', () => frameCam(false, false));
$('iTable').addEventListener('pointerover', (e) => { const tr = e.target.closest('tr[data-i]'); S.hover = tr ? +tr.dataset.i : -1; pose(); needsRender = true; });
$('iTable').addEventListener('pointerleave', () => { S.hover = -1; pose(); needsRender = true; });
controls.addEventListener('start', () => { if (S.autoRotate) { S.autoRotate = false; syncUI(); } });

let camAnim = null;
function frameCam(instant, whole) {
  const side = new THREE.Vector3().crossVectors(appr, new THREE.Vector3(0, 1, 0)).normalize();
  const tgt = whole ? new THREE.Vector3() : ligC.clone();
  const dist = whole ? 120 : 60 * (stage.clientWidth / stage.clientHeight < 1 ? 1.5 : 1);
  const to = tgt.clone().addScaledVector(appr, dist).addScaledVector(side, dist * 0.35).add(new THREE.Vector3(0, dist * 0.18, 0));
  if (instant) { camera.position.copy(to); controls.target.copy(tgt); }
  else camAnim = { t0: performance.now(), from: camera.position.clone(), to, tf: controls.target.clone(), tt: tgt };
  needsRender = true;
}

/* ------------------------------------------------------------------ labels */
const labelsEl = $('labels');
function placeLabels() {
  if (!S.inter || S.t < 0.9) { labelsEl.innerHTML = ''; return; }
  labelsEl.innerHTML = labels.map((l) => {
    tmpV.copy(l.p).project(camera); if (tmpV.z > 1) return '';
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
  if (S.playing && D) { S.glowT += dt; const u = 0.5 + 0.5 * Math.sin(S.glowT * 2.6); ligMat.emissiveIntensity = 0.15 + 1.6 * u * u; needsRender = true; }
  controls.autoRotate = S.autoRotate;
  if (controls.update()) needsRender = true;
  if (needsRender) {
    dirCam.copy(camera.position).sub(controls.target).normalize();
    clip.normal.copy(dirCam).negate(); clip.constant = dirCam.dot(ligC) + S.cut * 30;
    const d = camera.position.distanceTo(controls.target);
    v3.set(-0.55, 0.75, 0.45).normalize().applyQuaternion(camera.quaternion).multiplyScalar(d * 1.3).add(controls.target); key.position.copy(v3); keyT.position.copy(controls.target);
    v3.set(0.6, -0.2, -1).normalize().applyQuaternion(camera.quaternion).multiplyScalar(d).add(controls.target); rim.position.copy(v3);
    scene.fog.near = d - 10; scene.fog.far = d + 120;
    if (composer) composer.render(); else renderer.render(scene, camera);
    placeLabels(); needsRender = false;
  }
  if (!S.manualQ) {
    ft.push(dt); if (ft.length > 120) ft.shift(); gov += dt;
    if (gov > 4 && ft.length === 120) { const avg = ft.reduce((a, b) => a + b, 0) / 120; if (avg > 0.028 && S.quality !== 'fast') { S.quality = S.quality === 'ultra' ? 'high' : 'fast'; setupPost(); const t = S.t; load(S.k); S.t = t; S.playing = true; pose(); syncUI(); toast('為了維持流暢，畫質自動調降一級——可隨時切回'); ft.length = 0; gov = 0; } }
  }
  requestAnimationFrame(tick);
}
function toast(m) { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => (t.hidden = true), 4200); }

setupPost(); applyTheme();
const start = ORDER.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'gfp'; S.k = start;
load(S.k); pose(); syncUI();
$('loading').hidden = true;
requestAnimationFrame(tick);
window.__fp = { S, load, pose, frameCam };
