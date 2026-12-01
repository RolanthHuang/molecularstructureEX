import C from './common.js';
import DR from './drug.js';
export default {
  ...DR, ...C,
  '螢光蛋白 3D': 'Fluorescent Proteins 3D', '螢光蛋白 3D 檢視器': 'Fluorescent protein 3D viewer', '正在載入 2 個螢光蛋白晶體結構…': 'Loading 2 fluorescent-protein crystal structures…',
  '一個桶，一盞燈': 'One barrel, one lamp', '真實晶體結構裡，桶狀蛋白如何把發色團護在正中央發光': 'How a barrel-shaped protein shields its chromophore at the centre in real crystal structures',
  '發色團重原子': 'Chromophore heavy atoms', 'β 股數': 'β-strands', '桶半徑／高': 'Barrel radius / height', '發色團偏離桶軸': 'Chromophore off barrel axis', '發色團周圍殘基': 'Residues around the chromophore',
  '預設已切開發色團前方 9 Å 的桶壁，看得到裡面；往右拖可把它補回來（剖面永遠面向你）。': 'By default the barrel wall 9 Å in front of the chromophore is cut away so you can see inside; drag right to restore it (the section always faces you).',
  '桶導引線': 'Barrel guide', '對準發色團': 'Focus chromophore', '發色團': 'Chromophore', '播放發光': 'Play glow',
  '晶體結構：1EMA（Aequorea victoria 綠色螢光蛋白 S65T 突變體，1.9 Å，Ormö 等 1996）與 1G7K（Discosoma 紅色螢光蛋白 DsRed，2.0 Å，Yarbrough 等 2001，四聚體只取 A 鏈）。': 'Crystal structures: 1EMA (Aequorea victoria green fluorescent protein, S65T mutant, 1.9 Å, Ormö et al. 1996) and 1G7K (Discosoma red fluorescent protein DsRed, 2.0 Å, Yarbrough et al. 2001; only chain A of the tetramer).',
  '桶的幾何由 β 股 Cα 的主軸擬合（半徑取各 Cα 到軸距離的中位數）；β 股由 DSSP 氫鍵能量判定。發色團的主鏈位置用一個替身殘基接上，讓卡通繞過去。交互作用只用重原子幾何判定：氫鍵＝N/O 對 N/O ≤ 3.4 Å；疏水＝C···C ≤ 4.0 Å；π 堆疊＝環心距 ≤ 5.5 Å 且近平行，或 ≤ 6 Å 且近垂直；與發色團共價相連的兩個殘基不列入接觸。發光是示意動畫，不是光物理模擬。': 'The barrel geometry is fitted from the principal axis of the β-strand Cα atoms (radius = median Cα-to-axis distance); β-strands are assigned from DSSP hydrogen-bond energies. The chromophore is joined into the backbone through a stand-in residue so the cartoon runs through it. Interactions are judged from heavy-atom geometry only: H-bond = N/O to N/O ≤ 3.4 Å; hydrophobic = C···C ≤ 4.0 Å; π stacking = ring-centre distance ≤ 5.5 Å and near-parallel, or ≤ 6 Å and near-perpendicular; the two residues covalently bonded to the chromophore are not counted as contacts. The glow is a schematic animation, not a photophysics simulation.',
  '蛋白質：': 'Protein: ', '發光示意已暫停': 'Glow paused',
  '綠色螢光蛋白 GFP': 'Green fluorescent protein (GFP)', '維多利亞多管發光水母': 'Aequorea victoria jellyfish', '發 509 nm 綠光': 'Emits green light at 509 nm', '綠色螢光蛋白 S65T（Aequorea victoria）': 'Green fluorescent protein S65T (Aequorea victoria)',
  '紅色螢光蛋白 DsRed': 'Red fluorescent protein (DsRed)', '盤珊瑚': 'Discosoma coral', '發 583 nm 紅橙光': 'Emits orange-red light at 583 nm', '紅色螢光蛋白 DsRed（Discosoma，珊瑚）': 'Red fluorescent protein DsRed (Discosoma, coral)',
};
