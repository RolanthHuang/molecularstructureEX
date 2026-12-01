import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ribbonGeometry, mergeGeos } from './ribbon.js';
import { initI18n, t as tx, L as Lx, rz } from './i18n.js';
import DICT from './dict/drug.js';
initI18n(DICT);
import { initFormulas } from './formulas.js'; initFormulas('drug');

const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ease = (u) => u * u * (3 - 2 * u);
const easeOut = (u) => 1 - (1 - u) ** 3;
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const C = (h) => new THREE.Color(h);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const DATA = await (await fetch('drug_data.json')).json();
const byKey = Object.fromEntries(DATA.map((d) => [d.key, d]));
const ix = (d, t) => d.inter.filter((x) => x.t === t);
const fmtD = (x) => `${x.toFixed(1)} Å`;
const minD = (d, re, t) => Math.min(...d.inter.filter((x) => re.test(x.lab) && (!t || x.t === t)).map((x) => x.d));
const INFO = {
  indinavir: { zh: '茚地那韋', brand: 'Crixivan', disease: '愛滋病（HIV）', target: 'HIV-1 蛋白酶（同二聚體）', pdb: '1HSG',
    story: (d) => `HIV 蛋白酶是兩條相同鏈合成的剪刀，負責把病毒的長多蛋白剪開，病毒才組得出有感染力的顆粒。茚地那韋模仿「剪到一半」的過渡態：中央羥基同時被兩條鏈的催化 Asp25 與 Asp25′ 抓住（最近 ${fmtD(minD(d, /^Asp25/, 'hb'))}）；上方兩片 flap 合攏時，經由一個水分子（與兩邊 Ile50 的主鏈 N 各約 3 Å）把藥物壓進口袋。` ,
    storyEn: (d) => `HIV protease is a pair of scissors made of two identical chains; it cuts the virus's long polyprotein so that infectious particles can be assembled. Indinavir mimics the “half-cut” transition state: its central hydroxyl is gripped by the catalytic Asp25 and Asp25′ of both chains (closest ${fmtD(minD(d, /^Asp25/, 'hb'))}); when the two flaps above close, a water molecule (about 3 Å from the backbone N of Ile50 on each side) presses the drug into the pocket.` },
  imatinib: { zh: '伊馬替尼', brand: 'Gleevec／基利克', disease: '慢性骨髓性白血病', target: 'Abl 酪胺酸激酶（BCR-ABL）', pdb: '1IEP',
    story: (d) => `慢性骨髓性白血病來自一條融合基因 BCR-ABL 造出的失控激酶。伊馬替尼塞進 ATP 口袋與旁邊只在「非活化構形」才打開的口袋，同時抓住樞紐區 Met318、守門員 Thr315（${fmtD(minD(d, /^Thr315/, 'hb'))}）、Glu286 與 DFG 模組的 Asp381。Thr315 若突變成 Ile（T315I），這個氫鍵沒了、側鏈還擋住入口——這是臨床上最棘手的抗藥性突變。` ,
    storyEn: (d) => `Chronic myeloid leukaemia comes from a runaway kinase made by the fusion gene BCR-ABL. Imatinib slots into the ATP pocket and the adjacent pocket that opens only in the “inactive conformation”, gripping hinge Met318, gatekeeper Thr315 (${fmtD(minD(d, /^Thr315/, 'hb'))}), Glu286 and Asp381 of the DFG motif at once. If Thr315 mutates to Ile (T315I), that hydrogen bond is lost and the side chain also blocks the entrance — clinically the most troublesome resistance mutation.` },
  nirmatrelvir: { zh: '奈瑪特韋', brand: 'Paxlovid 的主成分', disease: 'COVID-19', target: 'SARS-CoV-2 主蛋白酶 Mpro', pdb: '7SI9',
    story: (d) => `新冠病毒要靠 Mpro 把長多蛋白剪成十幾段功能蛋白才能複製。奈瑪特韋的腈基碳直接和催化半胱胺酸 Cys145 的硫形成可逆共價鍵（${fmtD(ix(d, 'cov')[0].d)}）——這是一顆「會咬住」的藥；其餘部分以氫鍵掛在 His163、Glu166 上，把受質該坐的位置佔滿。` ,
    storyEn: (d) => `The coronavirus needs Mpro to cut its long polyprotein into a dozen functional proteins before it can replicate. The nitrile carbon of nirmatrelvir forms a reversible covalent bond directly with the sulfur of catalytic Cys145 (${fmtD(ix(d, 'cov')[0].d)}) — a drug that “bites and holds”; the rest hangs on His163 and Glu166 through hydrogen bonds, filling the space where the substrate should sit.` },
  donepezil: { zh: '多奈哌齊', brand: 'Aricept／愛憶欣', disease: '阿茲海默症', target: '乙醯膽鹼酯酶 AChE（電鰩）', pdb: '1EVE',
    story: (d) => `阿茲海默症患者的乙醯膽鹼不足，抑制分解它的酵素能讓神經訊號留久一點。AChE 的活性位藏在一條約 20 Å 深、內壁滿是芳香環的峽谷底部；多奈哌齊像一根棒子貫穿整條峽谷：底部與 Trp84 平行疊合（環心距 ${fmtD(minD(d, /^Trp84/, 'pi'))}），入口與 Trp279 疊合（${fmtD(minD(d, /^Trp279/, 'pi'))}）。這裡幾乎沒有直接氫鍵——靠的是 π 堆疊與形狀吻合。` ,
    storyEn: (d) => `Alzheimer's patients have too little acetylcholine, and inhibiting the enzyme that breaks it down lets nerve signals linger a little longer. AChE's active site sits at the bottom of a gorge about 20 Å deep lined with aromatic rings; donepezil runs through the whole gorge like a rod: at the bottom it stacks parallel to Trp84 (ring-centre distance ${fmtD(minD(d, /^Trp84/, 'pi'))}), and at the entrance with Trp279 (${fmtD(minD(d, /^Trp279/, 'pi'))}). There are almost no direct hydrogen bonds here — it relies on π stacking and shape fit.` },
  methotrexate: { zh: '甲氨蝶呤', brand: 'Methotrexate', disease: '癌症化療、類風濕性關節炎', target: '二氫葉酸還原酶 DHFR（大腸桿菌）', pdb: '4DFR',
    story: (d) => `DHFR 製造合成 DNA 鹼基所需的四氫葉酸。甲氨蝶呤長得像葉酸，卻黏得緊得多：蝶啶環的 N1 與 Asp27 只隔 ${fmtD(minD(d, /^Asp27/, 'hb'))}（質子化後形成鹽橋），麩胺酸尾巴的羧基被 Arg57 兩個 N 夾住。快速分裂的細胞缺了四氫葉酸就做不出 DNA。` ,
    storyEn: (d) => `DHFR makes the tetrahydrofolate needed to synthesise DNA bases. Methotrexate looks like folate but sticks far more tightly: N1 of the pteridine ring is only ${fmtD(minD(d, /^Asp27/, 'hb'))} from Asp27 (forming a salt bridge once protonated), and the carboxyl of the glutamate tail is clamped by two N atoms of Arg57. Rapidly dividing cells without tetrahydrofolate cannot make DNA.` },
  carazolol: { zh: '卡拉洛爾', brand: '研究用 β 受體反向促效劑', disease: '阻斷 β 腎上腺素受體', target: 'β2 腎上腺素受體（人類 GPCR）', pdb: '2RH1',
    story: (d) => `β2 腎上腺素受體是橫跨細胞膜七次的 GPCR（為了結晶，第三個胞內環被換成 T4 溶菌酶，本頁只畫受體本身）。卡拉洛爾整個埋在七個跨膜螺旋之間（${Math.round(d.buried * 100)}% 的表面被包住）：它的羥基 O 與仲胺 N 一起抓住 Asp113 與 Asn312（${fmtD(minD(d, /^Asp113/, 'hb'))}、${fmtD(minD(d, /^Asn312/, 'hb'))}），咔唑環的 N–H 伸向 Ser203（${fmtD(minD(d, /^Ser203/, 'hb'))}），咔唑環本身貼著 Phe193 與 Phe290 的苯環（${ix(d, 'pi').length} 處 π 接觸）。它是反向促效劑：卡在這個位置，受體就不會切換到活化構形。`,
    storyEn: (d) => `The β2 adrenergic receptor is a GPCR that crosses the membrane seven times (to crystallise it, the third intracellular loop was replaced by T4 lysozyme; only the receptor itself is drawn here). Carazolol sits wholly among the seven transmembrane helices (${Math.round(d.buried * 100)}% of its surface enclosed): its hydroxyl O and secondary amine N together grip Asp113 and Asn312 (${fmtD(minD(d, /^Asp113/, 'hb'))}, ${fmtD(minD(d, /^Asn312/, 'hb'))}), the carbazole N–H reaches Ser203 (${fmtD(minD(d, /^Ser203/, 'hb'))}), and the carbazole ring lies against the rings of Phe193 and Phe290 (${ix(d, 'pi').length} π contacts). It is an inverse agonist: held in this position, the receptor does not switch to its active conformation.` },
};
const ORDER = ['indinavir', 'imatinib', 'nirmatrelvir', 'donepezil', 'methotrexate', 'carazolol'];

/* ------------------------------------------------------------------ state & renderer */
const mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const S = { k: 'indinavir', surf: 'glass', rib: true, pocket: true, inter: true, cut: 0.3, t: 0, playing: true, quality: mobile ? 'high' : 'ultra', manualQ: false, autoRotate: false, hover: -1 };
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
let D = null, ribMesh = null, surfMesh = null, pocketG = null, interG = null, ligMeshes = null, waterMesh = null;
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
  for (const o of [ribMesh, surfMesh, pocketG, interG, waterMesh]) if (o) disposeObj(o);
  ligG.clear();
  const q = QUAL[S.quality];
  ligC.set(...D.ligc); appr.set(...D.approach).normalize();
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
  S.t = 0; S.playing = true;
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
  const e = easeOut(clamp(S.t, 0, 1));
  const far = 34 * (1 - e);
  ligG.position.copy(ligC).addScaledVector(appr, far);
  const wob = (1 - e) * 1.0;
  q0.setFromEuler(new THREE.Euler(2.1 * wob, 1.3 * wob, -1.7 * wob));
  ligG.quaternion.copy(q0).slerp(qI, e);
  const alpha = clamp((S.t - 0.82) / 0.18, 0, 1);
  updateInter(alpha);
  if (waterMesh) waterMesh.visible = alpha > 0.5;
  $('dockLbl').textContent = S.t >= 1 ? Lx(`已結合 · 藥物 ${Math.round(D.buried * 100)}% 的表面埋進蛋白質`, `Bound · ${Math.round(D.buried * 100)}% of the drug's surface is buried in the protein`) : Lx(`距離口袋 ${far.toFixed(1)} Å`, `${far.toFixed(1)} Å from the pocket`);
  $('dock').value = String(Math.round(S.t * 1000));
}
function applyVis() {
  ribMesh.visible = S.rib; surfMesh.visible = S.surf !== 'off'; pocketG.visible = S.pocket; interG.visible = S.inter;
  surfMat.opacity = S.surf === 'solid' ? 1 : 0.24; surfMat.transparent = S.surf !== 'solid'; surfMat.depthWrite = S.surf === 'solid'; surfMat.needsUpdate = true;
  ligG.children.forEach((c) => { if (c.userData.pi) c.visible = S.inter; });
}

/* ------------------------------------------------------------------ panels */
function renderPanel() {
  const I = INFO[S.k], d = D;
  $('dChips').innerHTML = ORDER.map((k) => `<button type="button" data-v="${k}" aria-pressed="${k === S.k}"><span>${esc(INFO[k].zh)}</span><small>${esc(INFO[k].disease)}</small></button>`).join('');
  $('dName').textContent = Lx(`${I.zh}（${I.brand}）`, `${tx(I.zh)}${tx(I.brand) === tx(I.zh) ? '' : ` (${tx(I.brand)})`}`);
  $('dTarget').textContent = `${Lx('標靶：', 'Target: ')}${tx(I.target)} · PDB ${I.pdb} · ${d.res.replace('ANGSTROMS.', 'Å').trim()}`;
  $('finding').textContent = rz(Lx(I.story(d), I.storyEn(d)));
  const nHb = ix(d, 'hb').length, nW = ix(d, 'hbw').length, nH = ix(d, 'hyd').length, nP = ix(d, 'pi').length, nC = ix(d, 'cov').length;
  $('sAtoms').textContent = `${d.lig.el.length}`; $('sHb').textContent = Lx(`${nHb}（另 ${nW} 條經水）`, `${nHb} (+${nW} via water)`);
  $('sHyd').textContent = Lx(`${nH} 個殘基`, `${nH} residues`); $('sPi').textContent = String(nP); $('sCov').textContent = nC ? `${nC} (${ix(d, 'cov')[0].lab})` : Lx('無', 'none');
  $('sBur').textContent = `${Math.round(d.buried * 100)}%`; $('sPocket').textContent = Lx(`${d.pocket.list.length} 個殘基`, `${d.pocket.list.length} residues`);
  const rows = d.inter.map((x, i) => ({ x, i })).filter(({ x }) => x.t !== 'hyd');
  rows.sort((a, b) => ['cov', 'hb', 'pi', 'hbw'].indexOf(a.x.t) - ['cov', 'hb', 'pi', 'hbw'].indexOf(b.x.t) || a.x.d - b.x.d);
  $('iTable').innerHTML = `<thead><tr><th>類型</th><th>藥物</th><th>蛋白質</th><th>距離</th></tr></thead><tbody>${rows.map(({ x, i }) => `<tr data-i="${i}"><td><i style="--c:${TCOL[x.t].getStyle()}"></i>${TNAME[x.t]}${x.kind ? `（${x.kind}）` : ''}</td><td>${x.li >= 0 ? esc(d.lig.name[x.li]) : '芳香環'}</td><td>${esc(rz(x.lab))}</td><td class="num">${x.d.toFixed(2)} Å</td></tr>`).join('')}</tbody>`;
  $('pocketList').textContent = d.pocket.list.map((r) => rz(r.lab)).join('、');
}
function syncUI() {
  const set = (id, val) => document.querySelectorAll(`#${id} button`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === val)));
  set('surfChips', S.surf); set('qChips', S.quality);
  $('ribBtn').setAttribute('aria-pressed', String(S.rib)); $('pkBtn').setAttribute('aria-pressed', String(S.pocket)); $('intBtn').setAttribute('aria-pressed', String(S.inter)); $('rot').setAttribute('aria-pressed', String(S.autoRotate));
  $('play').dataset.state = S.playing ? 'pause' : 'play';
}
$('dChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.k = b.dataset.v; load(S.k); syncUI(); });
$('surfChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.surf = b.dataset.v; applyVis(); syncUI(); needsRender = true; });
$('ribBtn').addEventListener('click', () => { S.rib = !S.rib; applyVis(); syncUI(); needsRender = true; });
$('pkBtn').addEventListener('click', () => { S.pocket = !S.pocket; applyVis(); syncUI(); needsRender = true; });
$('intBtn').addEventListener('click', () => { S.inter = !S.inter; applyVis(); pose(); syncUI(); needsRender = true; });
$('rot').addEventListener('click', () => { S.autoRotate = !S.autoRotate; syncUI(); });
$('cut').addEventListener('input', (e) => { S.cut = +e.target.value; needsRender = true; });
$('qChips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.quality = b.dataset.v; S.manualQ = true; setupPost(); load(S.k); S.t = 1; S.playing = false; pose(); syncUI(); });
$('play').addEventListener('click', () => { if (S.t >= 1) S.t = 0; S.playing = !S.playing; syncUI(); });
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
  if (S.playing && D) { S.t = Math.min(1, S.t + dt / 4.5); pose(); needsRender = true; if (S.t >= 1) { S.playing = false; S.autoRotate = true; syncUI(); } }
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
    if (gov > 4 && ft.length === 120) { const avg = ft.reduce((a, b) => a + b, 0) / 120; if (avg > 0.028 && S.quality !== 'fast') { S.quality = S.quality === 'ultra' ? 'high' : 'fast'; setupPost(); const t = S.t; load(S.k); S.t = t; S.playing = t < 1; pose(); syncUI(); toast('為了維持流暢，畫質自動調降一級——可隨時切回'); ft.length = 0; gov = 0; } }
  }
  requestAnimationFrame(tick);
}
function toast(m) { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => (t.hidden = true), 4200); }

setupPost(); applyTheme();
const start = ORDER.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'indinavir'; S.k = start;
load(S.k); pose(); syncUI();
$('loading').hidden = true;
requestAnimationFrame(tick);
window.__drug = { S, load, pose, frameCam };
