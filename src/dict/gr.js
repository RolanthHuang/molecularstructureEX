import C from './common.js';
import DR from './drug.js';
export default {
  ...DR, ...C,
  '分子伴護蛋白 GroEL–GroES 3D': 'Chaperonin GroEL–GroES 3D', 'GroEL–GroES 3D 檢視器': 'GroEL–GroES 3D viewer', '正在載入 GroEL–GroES 複合體（約 5.9 萬個原子）…': 'Loading the GroEL–GroES complex (about 59,000 atoms)…',
  '分子伴護蛋白': 'Chaperonin', '摺疊的房間': 'A room to fold in', '真實晶體結構裡，GroEL 的兩個七聚體環與 GroES 蓋子如何圍出一間給蛋白質摺疊的密室': 'How the two heptameric rings of GroEL and the GroES lid enclose a private chamber for protein folding, in a real crystal structure',
  'GroEL–GroES 複合體': 'GroEL–GroES complex',
  '複合體（由晶體座標算出）': 'Complex (computed from crystal coordinates)', '蛋白鏈（GroEL／GroES）': 'Chains (GroEL / GroES)', '重原子數': 'Heavy atoms', '外徑／環間距': 'Outer diameter / ring spacing', 'GroES 蓋子離頂環': 'GroES lid above cis ring',
  '蓋子與環的接觸殘基': 'Residues touching across lid–ring', '蓋子側被埋面積': 'Buried area, lid side', '頂環側被埋面積': 'Buried area, cis-ring side',
  '赤道域': 'Equatorial domain', '中間域': 'Intermediate domain', '頂端域': 'Apical domain', '疏水側鏈': 'Hydrophobic side chains',
  'GroES 殘基': 'GroES residue', '接觸數': 'Contacts', 'GroEL 頂端域': 'GroEL apical domain',
  '同一塊疏水區：沒有蓋子的環 vs 有蓋子的環': 'The same hydrophobic patch: ring without lid vs ring with lid', '殘基': 'Residue', '下環（開口）': 'Trans ring (open)', '上環（有蓋）': 'Cis ring (capped)',
  '上表是 GroES 的「動盪環」（第 22–31 殘基）貼住的 GroEL 頂端域殘基。接觸數＝重原子間 ≤ 4.0 Å 的原子對，七條鏈加總。': 'The table lists GroEL apical-domain residues touched by the GroES mobile loop (residues 22–31). Contacts = heavy-atom pairs ≤ 4.0 Å, summed over seven chains.',
  'ADP': 'ADP',
  '預設從中軸把前半切掉，看得到腔室內部；往右拖可把它補回來（剖面永遠面向你）。': 'By default the front half is cut away at the axis so you can see inside the chamber; drag right to restore it (the section always faces you).',
  '對準頂環腔室': 'Focus cis chamber', '播放開蓋': 'Play lid lift', '蓋回去': 'Close lid', '蓋子抬起距離': 'Lid lift distance',
  '晶體結構：1AON（大腸桿菌 GroEL–GroES–(ADP)₇ 不對稱複合體，3.0 Å，Xu 等 1997）。上環（A–G）與 GroES（O–U）結合並帶 7 個 ADP，下環（H–N）沒有蓋子。三個功能域依殘基編號：赤道域 2–133 與 409–525，中間域 134–190 與 365–408，頂端域 191–364。': 'Crystal structure: 1AON (E. coli GroEL–GroES–(ADP)₇ asymmetric complex, 3.0 Å, Xu et al. 1997). The upper ring (A–G) binds GroES (O–U) and carries 7 ADP; the lower ring (H–N) has no lid. The three domains follow residue numbers: equatorial 2–133 and 409–525, intermediate 134–190 and 365–408, apical 191–364.',
  '七重對稱軸取兩個環中心的連線。外徑＝所有 Cα 到軸距離的第 99 百分位的兩倍。被埋面積用 Shrake–Rupley（探針 1.4 Å）算：蓋子或頂環在介面附近（6 Å 內）原子的「單獨表面積」減去「在複合體裡的表面積」。疏水側鏈＝頂端域的 Ile／Val／Leu／Phe／Met／Ala／Cys／Trp，側鏈重心比 Cα 更靠近軸（朝腔內）且側鏈暴露面積 ≥ 15 Å²，至少在 5 條鏈都出現。「蓋子」滑桿只是把 GroES 沿軸剛體平移，不是構形變化的模擬：真實的 GroEL 在結合 GroES 時頂端域會大幅轉動、腔室加倍。': 'The seven-fold axis is the line through the two ring centres. Outer diameter = twice the 99th percentile of Cα-to-axis distances. Buried area uses Shrake–Rupley (1.4 Å probe): free surface area of the lid or cis-ring atoms near the interface (within 6 Å) minus their area in the complex. Hydrophobic side chains = apical-domain Ile/Val/Leu/Phe/Met/Ala/Cys/Trp whose side-chain centroid lies closer to the axis than the Cα (facing the cavity), with side-chain exposure ≥ 15 Å², present in at least 5 chains. The lid slider only translates GroES rigidly along the axis; it does not simulate the conformational change — real GroEL rotates its apical domains on binding GroES and roughly doubles the cavity.',
  '蓋上': 'Capped', '主要計算公式': 'Main formulas',
  '14 條鏈 × 524 殘基': '14 chains × 524 residues',
};
