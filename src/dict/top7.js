import U from './ubq.js';
import EV from './top7_ev.js';
export default {
  ...U, ...EV,
  'Top7 設計摺疊 3D': 'Top7 Designed Fold 3D', '一個大自然沒有的摺疊': 'A fold nature never made',
  'Top7 · PDB 1QYS · 92 個殘基 · 2003 年由電腦從頭設計（Kuhlman 等）': 'Top7 · PDB 1QYS · 92 residues · designed from scratch by computer in 2003 (Kuhlman et al.)',
  'Top7 與泛素：自由能曲線': 'Top7 vs ubiquitin: free-energy curves', '各部位何時成形（多次摺疊）': 'When each part forms (many runs)',
  '以 1QYS 晶體結構（2.5 Å）建立 Cα 結構導向（Gō）模型：鍵長、鍵角、二面角加上 194 個天然接觸的 12–10 吸引，非天然對只有排斥（Clementi–Nymeyer–Onuchic 2000 參數），Langevin 動力學。摺疊溫度 Tf ≈ 1.00（溫度掃描）；先在高溫變性，再驟降到 T = 0.90 讓它自行摺回。': 'A Cα structure-based (Gō) model built from the 1QYS crystal structure (2.5 Å): bonds, angles and dihedrals plus 12–10 attraction for 194 native contacts, with non-native pairs only repulsive (Clementi–Nymeyer–Onuchic 2000 parameters), Langevin dynamics. Folding temperature Tf ≈ 1.00 (temperature scan); the chain is denatured at high temperature, then quenched to T = 0.90 to fold back on its own.',
  '全原子由 Cα 軌跡重建：肽平面與側鏈取自晶體結構、作為剛體依局部 Cα 幾何放置（硒代甲硫胺酸換回甲硫胺酸）。側鏈構象與溶劑沒有被模擬，所以原子細節是「可信的近似」，不是全原子 MD。': 'All atoms are rebuilt from the Cα trace: peptide planes and side chains are taken from the crystal structure and placed as rigid bodies on the local Cα geometry (selenomethionine converted back to methionine). Side-chain conformations and solvent are not simulated, so atomic detail is a plausible approximation, not all-atom MD.',
  'F(Q) 來自 T ≈ Tf 的兩段平衡模擬（各 2,000 萬步，80,000 個樣本）；泛素的曲線用同一個模型、同一套參數。部位成形時間＝該部位天然接觸比例最後一次越過 0.5 的時刻，除以整條軌跡摺好的時間。Gō 模型只有天然吸引，所以它能顯示「拓撲本身」造成的中間態，但無法重現實驗看到的非天然構形。': 'F(Q) comes from two equilibrium runs at T ≈ Tf (20 million steps each, 80,000 samples); the ubiquitin curve uses the same model and parameters. A part’s formation time = the last moment its native-contact fraction crosses 0.5, divided by the time the whole trajectory folds. A Gō model has only native attraction, so it can show intermediates caused by topology itself, but cannot reproduce the non-native conformations seen in experiments.',
  '接觸圖：右上＝194 個天然接觸（亮＝已形成），左下＝即時 Cα 距離': 'Contact map: upper right = 194 native contacts (bright = formed), lower left = live Cα distances',
  '自由能地景 F(Q, Rg) @ T ≈ Tf，白線＝這次摺疊的路徑': 'Free-energy landscape F(Q, Rg) at T ≈ Tf; white line = this folding path',
};
