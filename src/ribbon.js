import * as THREE from 'three';

const smooth = (u) => u * u * (3 - 2 * u);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Static cartoon ribbon for one protein chain (same profile maths as the folding exhibit).
 * ca, c, o: Float32/Array n*3 ; ss: string (H/G helix, E strand) ; colors: Float32Array n*3 (linear)
 */
export function ribbonGeometry({ ca, c, o, ss, colors, sps = 10, M = 18 }) {
  const n = ca.length / 3;
  const hW = new Float32Array(n), sW = new Float32Array(n);
  for (let i = 0; i < n; i++) { hW[i] = ss[i] === 'H' || ss[i] === 'G' ? 1 : 0; sW[i] = ss[i] === 'E' ? 1 : 0; }
  const blur = (a) => { const b = Float32Array.from(a); for (let i = 1; i < n - 1; i++) b[i] = 0.25 * a[i - 1] + 0.5 * a[i] + 0.25 * a[i + 1]; return b.map((v, i) => Math.max(v, a[i] * 0.85)); };
  const H = blur(hW), Sx = blur(sW);
  const P = new Float32Array(n * 3), W = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      const a = ca[3 * i + k];
      const avg = i > 0 && i < n - 1 ? 0.25 * (ca[3 * i - 3 + k] + 2 * a + ca[3 * i + 3 + k]) : a;
      P[3 * i + k] = a + Sx[i] * 0.9 * (avg - a);
    }
    let w0 = o[3 * i] - c[3 * i], w1 = o[3 * i + 1] - c[3 * i + 1], w2 = o[3 * i + 2] - c[3 * i + 2];
    if (i > 0 && w0 * W[3 * i - 3] + w1 * W[3 * i - 2] + w2 * W[3 * i - 1] < 0) { w0 = -w0; w1 = -w1; w2 = -w2; }
    W[3 * i] = w0; W[3 * i + 1] = w1; W[3 * i + 2] = w2;
  }
  const rings = (n - 1) * sps + 1, V = rings * (M + 1);
  const pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), col = new Float32Array(V * 3);
  const cs = [], sn = [], lc = [], ls = [];
  for (let k = 0; k <= M; k++) { const th = (2 * Math.PI * k) / M + Math.PI / M; cs.push(Math.cos(th)); sn.push(Math.sin(th)); lc.push(Math.log(Math.max(1e-7, Math.abs(cs[k])))); ls.push(Math.log(Math.max(1e-7, Math.abs(sn[k])))); }
  const cp = (i, k) => (i < 0 ? 2 * P[k] - P[3 + k] : i > n - 1 ? 2 * P[3 * (n - 1) + k] - P[3 * (n - 2) + k] : P[3 * i + k]);
  const RC = 0.36, HWD = 2.2, HTH = 0.46, SWD = 2.4, STH = 0.55, ARW = 3.8;
  let v = 0; const p = [0, 0, 0], T = [0, 0, 0];
  for (let r = 0; r < rings; r++) {
    const i = Math.min(n - 2, Math.floor(r / sps)), u = (r - i * sps) / sps, u2 = u * u, u3 = u2 * u;
    for (let k = 0; k < 3; k++) {
      const p0 = cp(i - 1, k), p1 = cp(i, k), p2 = cp(i + 1, k), p3 = cp(i + 2, k);
      p[k] = 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
      T[k] = 0.5 * ((-p0 + p2) + 2 * (2 * p0 - 5 * p1 + 4 * p2 - p3) * u + 3 * (-p0 + 3 * p1 - 3 * p2 + p3) * u2);
    }
    let tl = Math.sqrt(T[0] * T[0] + T[1] * T[1] + T[2] * T[2]) || 1; const t0 = T[0] / tl, t1 = T[1] / tl, t2 = T[2] / tl;
    let w0 = lerp(W[3 * i], W[3 * i + 3], u), w1 = lerp(W[3 * i + 1], W[3 * i + 4], u), w2 = lerp(W[3 * i + 2], W[3 * i + 5], u);
    const d = w0 * t0 + w1 * t1 + w2 * t2; w0 -= d * t0; w1 -= d * t1; w2 -= d * t2;
    tl = Math.sqrt(w0 * w0 + w1 * w1 + w2 * w2) || 1; w0 /= tl; w1 /= tl; w2 /= tl;
    const b0 = t1 * w2 - t2 * w1, b1 = t2 * w0 - t0 * w2, b2 = t0 * w1 - t1 * w0;
    const su = smooth(u), h = lerp(H[i], H[i + 1], su), s = lerp(Sx[i], Sx[i + 1], su);
    let wd = 2 * RC + (HWD - 2 * RC) * h + (SWD - 2 * RC) * s, th = 2 * RC + (HTH - 2 * RC) * h + (STH - 2 * RC) * s;
    const arrow = clamp(Sx[i] - Sx[i + 1], 0, 1);
    if (arrow > 0.02) { const aw = u < 0.1 ? lerp(SWD, ARW, u / 0.1) : lerp(ARW, 2 * RC, (u - 0.1) / 0.9); wd = lerp(wd, aw, arrow); th = lerp(th, STH, arrow); }
    const pe = 1 - 0.68 * clamp(Math.max(h, s, arrow), 0, 1);
    const cap = Math.sqrt(clamp(Math.min(r, rings - 1 - r) / 3, 0, 1)), ha = 0.5 * wd * cap, hb = 0.5 * th * cap;
    const cu = smooth(clamp((u - 0.3) / 0.4, 0, 1));
    const cr = lerp(colors[3 * i], colors[3 * i + 3], cu), cg = lerp(colors[3 * i + 1], colors[3 * i + 4], cu), cb = lerp(colors[3 * i + 2], colors[3 * i + 5], cu);
    for (let k = 0; k <= M; k++) {
      const xp = Math.exp(pe * lc[k]), yp = Math.exp(pe * ls[k]), sc = Math.sign(cs[k]), ss_ = Math.sign(sn[k]);
      const x = ha * sc * xp, y = hb * ss_ * yp;
      let nx = (cs[k] * cs[k]) / xp * sc / (ha + 1e-4), ny = (sn[k] * sn[k]) / yp * ss_ / (hb + 1e-4);
      const nl = Math.sqrt(nx * nx + ny * ny) || 1; nx /= nl; ny /= nl;
      pos[v] = p[0] + w0 * x + b0 * y; pos[v + 1] = p[1] + w1 * x + b1 * y; pos[v + 2] = p[2] + w2 * x + b2 * y;
      nor[v] = w0 * nx + b0 * ny; nor[v + 1] = w1 * nx + b1 * ny; nor[v + 2] = w2 * nx + b2 * ny;
      col[v] = cr; col[v + 1] = cg; col[v + 2] = cb; v += 3;
    }
  }
  const idx = new Uint32Array((rings - 1) * M * 6); let t = 0;
  for (let r = 0; r < rings - 1; r++) for (let k = 0; k < M; k++) {
    const a = r * (M + 1) + k, b = a + M + 1;
    idx[t++] = a; idx[t++] = a + 1; idx[t++] = b; idx[t++] = a + 1; idx[t++] = b + 1; idx[t++] = b;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

/** merge several non-indexed/indexed geometries that share position/normal/color */
export function mergeGeos(geos) {
  let nv = 0, ni = 0;
  for (const g of geos) { nv += g.attributes.position.count; ni += g.index.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = new Uint32Array(ni);
  let ov = 0, oi = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, ov * 3); nor.set(g.attributes.normal.array, ov * 3); col.set(g.attributes.color.array, ov * 3);
    const ix = g.index.array; for (let i = 0; i < ix.length; i++) idx[oi + i] = ix[i] + ov;
    ov += g.attributes.position.count; oi += ix.length;
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); m.setAttribute('color', new THREE.BufferAttribute(col, 3));
  m.setIndex(new THREE.BufferAttribute(idx, 1));
  return m;
}
