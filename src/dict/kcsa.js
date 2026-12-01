import C from './common.js';
import DR from './drug.js';
export default {
  ...DR, ...C,
  '鉀通道 KcsA 3D': 'KcsA Potassium Channel 3D', 'KcsA 鉀通道 3D 檢視器': 'KcsA potassium channel 3D viewer', '正在載入 KcsA 鉀通道四聚體…': 'Loading the KcsA potassium channel tetramer…',
  '只放行鉀的窄門': 'A narrow gate for potassium only', '真實晶體結構裡，四條蛋白鏈的羰基氧如何在孔道中央排成一條給鉀離子的軌道': 'How the carbonyl oxygens of four protein chains line up into a track for potassium ions, in a real crystal structure',
  'KcsA 鉀通道': 'KcsA K⁺ channel',
  '通道（由晶體座標算出）': 'Channel (computed from crystal coordinates)', '蛋白鏈／重原子': 'Chains / heavy atoms', '四聚體寬度／孔道長': 'Tetramer width / pore length', '最窄處孔道半徑': 'Narrowest pore radius', '中央空腔最大半徑': 'Central cavity max radius', '濾器序列（第 75–79 殘基）': 'Filter sequence (residues 75–79)', 'K⁺ 離子數': 'K⁺ ions',
  '選擇性濾器': 'Selectivity filter', '配位': 'Coordination', '探針球': 'Probe sphere',
  'K⁺': 'K⁺', '氧原子': 'Oxygen atom', '距離': 'Distance',
  '每個 K⁺ 周圍 3.4 Å 內的氧原子。解析度只有 3.2 Å，距離的誤差約 ±0.3 Å。': 'Oxygen atoms within 3.4 Å of each K⁺. The resolution is only 3.2 Å, so distances carry about ±0.3 Å error.',
  '孔道半徑沿軸的變化': 'Pore radius along the axis',
  '濾器與閘門側鏈': 'Filter and gate side chains', 'K⁺ 配位': 'K⁺ coordination',
  '預設從孔道軸把前半切掉，看得到孔道；往右拖可把它補回來（剖面永遠面向你）。': 'By default the front half is cut away at the pore axis so you can see the pore; drag right to restore it (the section always faces you).',
  '對準選擇性濾器': 'Focus selectivity filter', '播放掃描': 'Play scan', '重新掃描': 'Rescan', '探針位置': 'Probe position',
  '晶體結構：1BL8（Streptomyces lividans KcsA 鉀通道，3.2 Å，Doyle 等 1998）。四條鏈（A–D，第 23–119 殘基）各貢獻一段跨膜螺旋與一段濾器序列 T75–V76–G77–Y78–G79；結構裡解出 3 個 K⁺。': 'Crystal structure: 1BL8 (Streptomyces lividans KcsA potassium channel, 3.2 Å, Doyle et al. 1998). Each of the four chains (A–D, residues 23–119) contributes transmembrane helices and one filter sequence T75–V76–G77–Y78–G79; 3 K⁺ are resolved.',
  '四重對稱軸取四條鏈 Cα 重心所在平面的法線（三個 K⁺ 離軸只有 0.03–0.13 Å，證實它是孔道軸）。孔道半徑採 HOLE 式的簡化算法：沿軸每 0.5 Å 一層，在離軸 3 Å 的圓盤內找「不與任何原子范德華球重疊」的最大球，其半徑即孔道半徑；探針球就是這個最大球。配位＝K⁺ 3.4 Å 內的氧。表面為高斯分子表面，依 Kyte–Doolittle 疏水度著色。K⁺／Na⁺ 的選擇性討論是文獻解釋，不是本頁算出來的。': 'The four-fold axis is the normal of the plane through the four chain Cα centroids (the three K⁺ lie only 0.03–0.13 Å off it, confirming it is the pore axis). The pore radius uses a simplified HOLE-style method: in layers every 0.5 Å along the axis, find the largest sphere within a 3 Å disk of the axis that overlaps no atomic van der Waals sphere; its radius is the pore radius, and the probe sphere is that sphere. Coordination = oxygens within 3.4 Å of K⁺. The surface is a Gaussian molecular surface coloured by Kyte–Doolittle hydropathy. The K⁺/Na⁺ selectivity discussion is a literature explanation, not computed on this page.',
  '4 條鏈 × 97–100 殘基、3 個 K⁺ · PDB 1BL8': '4 chains × 97–100 residues, 3 K⁺ · PDB 1BL8',
  '配位數': 'CN', '選擇性濾器 T75–G79': 'Selectivity filter T75–G79', '中央空腔': 'Central cavity',
};
