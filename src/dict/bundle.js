import C from './common.js';
import DR from './drug.js';
export default {
  ...DR, ...C,
  '參數與幾何檢查': 'Parameters and geometric checks',
  '螺旋束設計台 3D': 'Helix Bundle Designer 3D', '螺旋束 3D 檢視器': 'Helix bundle 3D viewer', '正在載入螺旋束與參考結構…': 'Loading helix bundles and reference structures…',
  '設計一束螺旋': 'Design a helix bundle', '用 Crick 的超螺旋方程式生成螺旋束，再和真實的 GCN4 與 α3D 結構逐一比對': "Generate helix bundles with Crick's supercoil equations, then compare them one by one with real GCN4 and α3D structures",
  '超螺旋參數': 'Supercoil parameters', '螺旋數 n': 'Helices n', '超螺旋半徑 R₀': 'Supercoil radius R₀', '超螺旋螺距 P': 'Supercoil pitch P', '螺旋相位 φ₁': 'Helix phase φ₁', '反向螺旋相位 φ₂': 'Reversed-helix phase φ₂', '長度（七肽數）': 'Length (heptads)',
  '方向': 'Direction', '全部平行': 'All parallel', '上下交錯': 'Alternating', '核心 a': 'Core a', '核心 d': 'Core d',
  '幾何檢查（每次調整即時計算）': 'Geometric checks (recomputed on every change)', '俯視螺旋輪（取中段七肽的真實座標）': 'Top-down helical wheel (real coordinates of the middle heptad)',
  '文獻：核心決定幾聚體': 'Literature: the core decides the oligomer',
  '參數模型': 'Parametric model', '真實結構': 'Real structure', '核心 Cβ': 'Core Cβ', '超螺旋軸': 'Supercoil axis', '從軸上俯視': 'Look down the axis', '側面全景': 'Side view',
  '回到擬合值': 'Back to fit', '播放半徑掃描': 'Play radius sweep', '超螺旋半徑': 'Supercoil radius', '自訂設計': 'Custom design',
  'GCN4 二聚體': 'GCN4 dimer', 'GCN4 三聚體': 'GCN4 trimer', 'GCN4 四聚體': 'GCN4 tetramer', 'α3D 三螺旋束': 'α3D three-helix bundle',
  '參考結構：2ZTA（GCN4-p1 白胺酸拉鍊二聚體，1.8 Å，O’Shea 等 1991）、1GCM（GCN4-pII 三聚體，1.8 Å）、1GCL（GCN4-pLI 四聚體，2.1 Å；Harbury 等 1993、1994）、2A3D（α3D 從頭設計的單鏈三螺旋束，NMR，Walsh 等 1999）。': 'Reference structures: 2ZTA (GCN4-p1 leucine-zipper dimer, 1.8 Å, O’Shea et al. 1991), 1GCM (GCN4-pII trimer, 1.8 Å), 1GCL (GCN4-pLI tetramer, 2.1 Å; Harbury et al. 1993, 1994), 2A3D (α3D, a de novo designed single-chain three-helix bundle, NMR, Walsh et al. 1999).',
  '生成器：理想 α 螺旋（φ −57.8°、ψ −47°）量出每個主鏈原子與 Cβ 的柱座標，沿左旋超螺旋曲線鋪開；每殘基沿螺旋軸前進 1.54 Å、相位轉 102.857°（每 7 個殘基轉兩圈）。對每個真實結構，只用 R₀、P、φ（α3D 另加各螺旋相位與高度）以 Nelder–Mead 最小化 Cα RMSD（Kabsch 疊合）。': 'Generator: the cylindrical coordinates of each backbone atom and Cβ are measured on an ideal α-helix (φ −57.8°, ψ −47°) and laid along a left-handed supercoil curve; each residue advances 1.54 Å along the helix axis and turns 102.857° (two turns every 7 residues). For each real structure only R₀, P and φ (for α3D also each helix’s phase and height) are fitted by Nelder–Mead minimisation of the Cα RMSD (Kabsch superposition).',
  '幾何檢查是必要條件、不是充分條件：主鏈或 Cβ 相撞、核心沒貼上、核心朝外、或軸心留下大空洞，這種螺旋束一定不行；但全部通過也不代表序列真的會摺成它——那需要能量函數（例如 Rosetta）與實驗。綠色範圍以四個真實結構的數值為準。側鏈以「Cα→Cβ 方向上的質心球」粗略表示，體積取自 Zamyatnin 1972。核心決定聚合數的表是文獻實驗結果，不是本頁算出來的。': 'The geometric checks are necessary, not sufficient: a bundle whose backbone or Cβ atoms collide, whose core does not touch, whose core faces outward or that leaves a large cavity on the axis cannot work; but passing all of them does not mean a sequence will really fold into it — that needs an energy function (e.g. Rosetta) and experiments. The green ranges are set by the four real structures. Side chains are crudely represented as centroid spheres along Cα→Cβ, with volumes from Zamyatnin 1972. The table of core vs oligomer is an experimental literature result, not computed on this page.',
};
