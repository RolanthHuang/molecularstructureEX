// Tiny zh/en layer. Language is fixed per page load (toggle reloads), so no re-render logic is needed.
// Static HTML + exact-string dynamic text: translated through a zh→en dictionary (DOM walk + MutationObserver).
// Templated text with numbers: use L(zh, en). Canvas / SVG strings: use t(zh).
const KEY = 'mol-lang';
const CJK = /[㐀-鿿＀-￯　-〿]/;

function detect() {
  let q = null;
  try { q = new URLSearchParams(location.search).get('lang'); } catch (e) { /* ignore */ }
  if (q === 'en' || q === 'zh') { try { localStorage.setItem(KEY, q); } catch (e) { /* ignore */ } return q; }
  try { const s = localStorage.getItem(KEY); if (s === 'en' || s === 'zh') return s; } catch (e) { /* ignore */ }
  const langs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en'];
  return /^zh/i.test(langs[0]) ? 'zh' : 'en';
}

export const lang = detect();
export const EN = lang === 'en';
let DICT = {};
export const t = (s) => (EN && DICT[s] !== undefined ? DICT[s] : s);
export const L = (zh, en) => (EN ? en : zh);
export const miss = (window.__i18nMiss = window.__i18nMiss || new Set());

function tr(s) {
  const k = s.trim();
  if (!k || !CJK.test(k)) return s;
  const v = DICT[k];
  if (v !== undefined) return s.replace(k, () => v);
  for (const [re, to] of DICT.__pats || []) { if (re.test(k)) return s.replace(k, () => (typeof to === 'function' ? to(k) : k.replace(re, to))); }
  // "名稱（Latin name）" → "Name (Latin name)"
  const m = /^(.*)（([^（）]*)）$/.exec(k);
  if (m) {
    const pre = DICT[m[1]] !== undefined ? DICT[m[1]] : (CJK.test(m[1]) ? null : m[1]);
    const inner = CJK.test(m[2]) ? (DICT[m[2]] !== undefined ? DICT[m[2]] : null) : m[2];
    if (pre !== null && inner !== null) { const nest = pre.includes('('); return s.replace(k, () => pre + (nest ? ' · ' : ' (') + inner + (nest ? '' : ')')); }
  }
  miss.add(k); return s;
}

function walk(root) {
  if (root.nodeType === 3) { const v = tr(root.nodeValue); if (v !== root.nodeValue) root.nodeValue = v; return; }
  if (root.nodeType !== 1) return;
  const tag = root.tagName;
  if (tag === 'SCRIPT' || tag === 'STYLE') return;
  if (root.hasAttribute('data-t')) {
    const id = root.getAttribute('data-t');
    if (DICT['#' + id] !== undefined) { root.innerHTML = DICT['#' + id]; return; }
    miss.add('#' + id);
  }
  for (const a of ['aria-label', 'title', 'placeholder', 'alt']) {
    const v = root.getAttribute(a);
    if (v && CJK.test(v)) { const w = tr(v); if (w !== v) root.setAttribute(a, w); }
  }
  if (tag === 'CANVAS') return;
  for (let c = root.firstChild; c; c = c.nextSibling) walk(c);
}

export function setLang(l) {
  try { localStorage.setItem(KEY, l); } catch (e) { /* ignore */ }
  const u = new URL(location.href); u.searchParams.set('lang', l); location.href = u.toString();
}

function addSwitcher() {
  const st = document.createElement('style');
  st.textContent = '.langsw{margin-left:auto;font:inherit;font-size:12px;line-height:1;padding:3px 9px;border-radius:999px;border:1px solid var(--line,rgba(128,128,128,.3));background:var(--chip,transparent);color:var(--ink,inherit);cursor:pointer;min-height:24px}.langsw:hover{border-color:currentColor}.langsw:focus-visible{outline:2px solid var(--q,#22aec6);outline-offset:2px}';
  document.head.appendChild(st);
  for (const nav of document.querySelectorAll('nav.exhibits')) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'langsw';
    b.textContent = EN ? '中文' : 'EN';
    b.setAttribute('aria-label', EN ? '切換為中文 (Switch to Chinese)' : 'Switch to English');
    b.title = b.getAttribute('aria-label');
    b.addEventListener('click', () => setLang(EN ? 'zh' : 'en'));
    nav.appendChild(b);
  }
}

export function initI18n(dict) {
  DICT = dict || {};
  document.documentElement.lang = EN ? 'en' : 'zh-Hant';
  // carry the language across pages and share-able links
  for (const a of document.querySelectorAll('a[href]')) {
    const h = a.getAttribute('href');
    if (/^[\w-]+\.html$/.test(h)) a.setAttribute('href', h + '?lang=' + lang);
  }
  if (!EN) { addSwitcher(); return; }
  if (CJK.test(document.title) && DICT[document.title] !== undefined) document.title = DICT[document.title];
  else if (CJK.test(document.title)) miss.add(document.title);
  walk(document.body);
  // aria-label / title on switcher are intentionally bilingual — add after walk
  const st = document.createElement('style'); st.textContent = '.stats dl,dl.kv{grid-template-columns:minmax(0,1fr) fit-content(62%)}.stats dd,dl.kv dd{white-space:normal;min-width:0}.stats .big,dl.kv .big{white-space:nowrap}'; document.head.appendChild(st);
  addSwitcher();
  new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === 'characterData') { const v = tr(m.target.nodeValue); if (v !== m.target.nodeValue) m.target.nodeValue = v; }
      else if (m.type === 'attributes') { const v = m.target.getAttribute(m.attributeName); if (v && CJK.test(v)) { const w = tr(v); if (w !== v) m.target.setAttribute(m.attributeName, w); } }
      else for (const n of m.addedNodes) walk(n);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['aria-label', 'title'] });
}

const RZ = { Ala: '丙胺酸', Arg: '精胺酸', Asn: '天門冬醯胺', Asp: '天門冬胺酸', Cys: '半胱胺酸', Gln: '麩醯胺酸', Glu: '麩胺酸', Gly: '甘胺酸', His: '組胺酸', Ile: '異白胺酸', Leu: '白胺酸', Lys: '離胺酸', Met: '甲硫胺酸', Phe: '苯丙胺酸', Pro: '脯胺酸', Ser: '絲胺酸', Thr: '蘇胺酸', Trp: '色胺酸', Tyr: '酪胺酸', Val: '纈胺酸' };
export const rz = (s) => (EN ? s : String(s).replace(/\b(Ala|Arg|Asn|Asp|Cys|Gln|Glu|Gly|His|Ile|Leu|Lys|Met|Phe|Pro|Ser|Thr|Trp|Tyr|Val)(?=\d)/g, (_, a) => RZ[a]));
