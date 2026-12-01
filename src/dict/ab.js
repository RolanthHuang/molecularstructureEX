import C from './common.js';
import DR from './drug.js';
export default {
  ...DR, ...C,
  '抗體與抗原 3D': 'Antibody & Antigen 3D', '抗體與抗原 3D 檢視器': 'Antibody and antigen 3D viewer', '正在載入抗體–溶菌酶複合體晶體結構…': 'Loading the antibody–lysozyme complex crystal structure…',
  '互補的兩面': 'Two complementary faces', '真實晶體結構裡，抗體的六個環如何抓住溶菌酶的一個表面': 'How the six loops of an antibody grip one surface of lysozyme in a real crystal structure',
  '抗體 D1.3 Fv + 溶菌酶': 'Antibody D1.3 Fv + lysozyme',
  '介面（由晶體座標幾何判定）': 'Interface (judged from crystal-coordinate geometry)',
  '抗體殘基（輕鏈／重鏈）': 'Antibody residues (light / heavy)', '互補位／抗原決定位': 'Paratope / epitope', '氫鍵（直接）': 'H-bonds (direct)', '經水氫鍵': 'Water-bridged H-bonds', '疏水接觸': 'Hydrophobic contacts',
  '抗體側被埋面積': 'Buried area, antibody side', '抗原側被埋面積': 'Buried area, antigen side',
  '氫鍵': 'H-bond', '經水': 'via water', '疏水': 'hydrophobic', '類型': 'Type', '抗體': 'Antibody', '抗原': 'Antigen', '距離': 'Distance',
  '滑過一列可在 3D 中標亮；殘基名後面的 L／H 表示輕鏈／重鏈；疏水接觸只畫每對殘基最近的一對碳；經水氫鍵的距離是兩段相加，所以不列。': 'Hover a row to highlight it in 3D; a trailing L / H after a residue name marks the light / heavy chain; hydrophobic contacts draw only the closest carbon pair per residue pair; water-bridged bonds show no distance because it is the sum of two segments.',
  '六個環各貢獻多少接觸': 'Contacts contributed by each of the six loops', '抗原決定位（溶菌酶上被抓的殘基）': 'Epitope (lysozyme residues that are gripped)',
  '介面側鏈': 'Interface side chains', '預設切掉前方 15 Å，看得到介面的剖面；往右拖可把它補回來（剖面永遠面向你）。': 'By default 15 Å in front is cut away so you see a section through the interface; drag right to restore it (the section always faces you).',
  '對準介面': 'Focus interface', '播放結合': 'Play binding', '重新結合': 'Re-bind', '分開距離': 'Separation distance',
  '結合': 'Bound',
  '晶體結構：1VFB（小鼠抗體 D1.3 的 Fv 片段，輕鏈 A、重鏈 B，與雞蛋白溶菌酶 C 的複合體，1.8 Å，Bhat 等 1994）。六個環（CDR）按序列認出：輕鏈 L1 RASGNIHNYLA、L2 YTTTLAD、L3 QHFWSTPRT；重鏈 H1 GFSLTGYGVN、H2 MIWGDGNTDYNSALKS、H3 ERDYRLDY。': 'Crystal structure: 1VFB (Fv fragment of mouse antibody D1.3, light chain A and heavy chain B, in complex with hen egg-white lysozyme C, 1.8 Å, Bhat et al. 1994). The six loops (CDRs) are located by sequence: light chain L1 RASGNIHNYLA, L2 YTTTLAD, L3 QHFWSTPRT; heavy chain H1 GFSLTGYGVN, H2 MIWGDGNTDYNSALKS, H3 ERDYRLDY.',
  '交互作用只用重原子幾何判定：氫鍵＝N/O 對 N/O ≤ 3.4 Å；疏水＝C···C ≤ 4.0 Å；經水氫鍵＝同一個水分子離雙方的 N/O 都 ≤ 3.4 Å（只算結構裡解析出來的 48 個水）。被埋面積用 Shrake–Rupley（探針 1.4 Å）算：單獨表面積減去複合體表面積。「分開」動畫只是把溶菌酶沿介面法線剛體平移，不是結合路徑模擬。': 'Interactions are judged from heavy-atom geometry only: H-bond = N/O to N/O ≤ 3.4 Å; hydrophobic = C···C ≤ 4.0 Å; water-bridged = one water within 3.4 Å of an N/O on both sides (only the 48 waters resolved in the structure are considered). Buried area uses Shrake–Rupley (1.4 Å probe): free surface area minus complex surface area. The "separate" animation just translates lysozyme rigidly along the interface normal; it is not a binding-pathway simulation.',
  '輕鏈 107 殘基、重鏈 116 殘基、抗原 129 殘基 · PDB 1VFB': 'Light chain 107 residues, heavy chain 116, antigen 129 · PDB 1VFB',
  '小鼠抗體 D1.3（Fv 片段）與雞蛋白溶菌酶': 'Mouse antibody D1.3 (Fv fragment) with hen egg-white lysozyme',
  '結合': 'Bound', '分開滑桿': 'Separation slider',
};
