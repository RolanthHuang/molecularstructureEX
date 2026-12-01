
/* ------------------------------------------------------------------ Top7 extras: F(Q) vs ubiquitin, formation order */
const X7 = await (await fetch('top7_extra.json')).json();
function cssv(n, d) { return getComputedStyle(document.body).getPropertyValue(n).trim() || d; }
function drawFQ() {
  const cv = $('fq'); if (!cv) return; const g = cv.getContext('2d'), W = cv.width, H = cv.height, mut = cssv('--muted', '#888');
  g.clearRect(0, 0, W, H);
  const x0 = 26, x1 = W - 8, y0 = H - 22, y1 = 10, Fmax = 5.5, X = (q) => x0 + q * (x1 - x0), Y = (f) => y0 - (Math.min(f, Fmax) / Fmax) * (y0 - y1);
  g.strokeStyle = mut; g.globalAlpha = 0.5; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, y1); g.lineTo(x0, y0); g.lineTo(x1, y0); g.stroke(); g.globalAlpha = 1;
  g.fillStyle = mut; g.font = '10.5px sans-serif'; g.textAlign = 'center';
  for (const q of [0, 0.5, 1]) g.fillText(String(q), X(q), H - 8);
  g.fillText('Q →', X(0.78), H - 8); g.textAlign = 'right'; g.fillText('F', x0 - 5, y1 + 8); g.fillText('0', x0 - 4, y0);
  for (const [lab, q] of X7.basins) { g.fillStyle = mut; g.textAlign = 'center'; g.fillText(lab, X(q), y0 - 4); }
  const curve = (c, col, w, dash) => { g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash || []); g.beginPath(); let on = false; c.q.forEach((q, i) => { const f = c.F[i]; if (f == null) { on = false; return; } const x = X(q), y = Y(f); on ? g.lineTo(x, y) : g.moveTo(x, y); on = true; }); g.stroke(); g.setLineDash([]); };
  const SER = [['ubq', '#9fb1bc', 1.6, [4, 3]], ['top7', '#e0457b', 2.3], ['top7b', '#f0a030', 2.3]];
  let ly = y1 + 2; g.textAlign = 'left'; g.font = '10.5px sans-serif';
  for (const [k, col, w, dash] of SER) { const c = X7.fq[k]; if (!c) continue; curve(c, col, w, dash); g.fillStyle = col; g.fillText(Lx(c.zh, c.en), X(0.55), ly + 8); ly += 13; }
}
function drawOrd() {
  const cv = $('ord'); if (!cv) return; const g = cv.getContext('2d'), W = cv.width, H = cv.height, mut = cssv('--muted', '#888');
  g.clearRect(0, 0, W, H);
  const rows = X7.order, lab = 118, x0 = lab + 4, x1 = W - 10, rh = (H - 22) / rows.length, X = (u) => x0 + u * (x1 - x0);
  g.font = '11px sans-serif'; g.textBaseline = 'middle';
  rows.forEach((r, i) => {
    const y = 6 + i * rh + rh / 2;
    g.fillStyle = r.half === 'C' ? '#e0457b' : r.half === 'N' ? '#5aa0d6' : mut; g.textAlign = 'right'; g.fillText(Lx(r.zh, r.en), lab, y);
    g.strokeStyle = mut; g.globalAlpha = 0.25; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); g.globalAlpha = 1;
    g.fillStyle = r.half === 'C' ? 'rgba(224,69,123,.55)' : r.half === 'N' ? 'rgba(90,160,214,.6)' : 'rgba(150,150,150,.6)';
    for (const u of r.u) { g.beginPath(); g.arc(X(u), y, 3, 0, 7); g.fill(); }
    g.fillStyle = '#111'; g.fillRect(X(r.med) - 1, y - rh * 0.32, 2.5, rh * 0.64);
  });
  g.fillStyle = mut; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillText(Lx('開始', 'start'), X(0), H - 3); g.fillText(Lx('摺好', 'folded'), X(1), H - 3); g.fillText(Lx('成形時刻 ÷ 摺好時刻', 'formation time ÷ folding time'), X(0.5), H - 3);
}
$('fqNote').textContent = Lx(
  `同一個模型、同一套參數。泛素在摺疊溫度只有「未摺疊 U」和「摺好 N」兩個谷，是典型的兩態摺疊。Top7 卻有三個谷：T = 1.00 時 ${X7.ufrac}% 的時間在 U、${X7.ifrac}% 停在中間態 I（Q ≈ 0.4–0.65），只有 ${X7.nfrac}% 在 N；降到 T = 0.97，換成 I（${X7.cI}%）與 N（${X7.cN}%）並存。沒有一個溫度能讓它像泛素那樣只剩兩態。`,
  `Same model, same parameters. At its folding temperature ubiquitin has only two basins, unfolded U and folded N — classic two-state folding. Top7 has three: at T = 1.00 it spends ${X7.ufrac}% of the time in U, ${X7.ifrac}% in the intermediate I (Q ≈ 0.4–0.65) and only ${X7.nfrac}% in N; at T = 0.97 it is I (${X7.cI}%) and N (${X7.cN}%) that coexist. No temperature reduces it to two states as for ubiquitin.`);
$('ordNote').textContent = Lx(
  `${X7.nRuns} 次獨立摺疊（T = 0.90，其中 ${X7.nFolded} 次在 800 萬步內摺好）。每個點是一次摺疊，黑線是中位數。紅＝C 端半（β3–α2–β4–β5），藍＝N 端半（β1–β2–α1）。`,
  `${X7.nRuns} independent folding runs (T = 0.90; ${X7.nFolded} folded within 8 million steps). Each dot is one run, the black tick is the median. Red = C-terminal half (β3–α2–β4–β5), blue = N-terminal half (β1–β2–α1).`);
drawFQ(); drawOrd();
new MutationObserver(() => { drawFQ(); drawOrd(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
