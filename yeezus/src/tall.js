/* YZS Tall: the book's own display lettering.
   Letters are drawn as strokes of constant thickness, so a word can be stretched to any height
   (a line, a page) without the stems or bars changing weight. Latin, Cyrillic, digits. */
const TALL = (() => {
  const f = v => Math.round(v * 1000) / 1000;
  const W = { I: 0, ' ': .42, M: 1.38, 'М': 1.38, W: 1.42, 'Ш': 1.42, 'Щ': 1.5, 'Ы': 1.42, 'Ю': 1.45, 'Ж': 1.5, 'Ф': 1.3, 'Ц': 1.06, "'": 0, '’': 0, '-': .55, '1': .5, 'Д': 1.1 };
  // rounded polyline: [x, y, r?]
  function poly(p, closed) {
    const n = p.length; let d = '';
    for (let i = 0; i < n; i++) {
      const c = p[i], a = p[(i - 1 + n) % n], b = p[(i + 1) % n], end = !closed && (i === 0 || i === n - 1);
      if (end || !c[2]) { d += (d ? 'L' : 'M') + f(c[0]) + ' ' + f(c[1]); continue; }
      const la = Math.hypot(a[0] - c[0], a[1] - c[1]), lb = Math.hypot(b[0] - c[0], b[1] - c[1]), r = Math.min(c[2], la / 2, lb / 2);
      const p1 = [c[0] + (a[0] - c[0]) / la * r, c[1] + (a[1] - c[1]) / la * r], p2 = [c[0] + (b[0] - c[0]) / lb * r, c[1] + (b[1] - c[1]) / lb * r];
      const cr = (c[0] - a[0]) * (b[1] - c[1]) - (c[1] - a[1]) * (b[0] - c[0]);
      d += (d ? 'L' : 'M') + f(p1[0]) + ' ' + f(p1[1]) + `A${f(r)} ${f(r)} 0 0 ${cr > 0 ? 1 : 0} ${f(p2[0])} ${f(p2[1])}`;
    }
    return d + (closed ? 'Z' : '');
  }
  function glyph(ch, w, h, s, r) {
    const st = [], fl = [], a = s / 2, X = w - a, Y = h - a, m = h * .48, k = r;
    const L = (...p) => st.push(poly(p)), O = (...p) => st.push(poly(p, true));
    const dia = (x0, y0, x1, y1, t = s * 1.02) => fl.push(`M${f(x0)} ${f(y0)}h${f(t)}L${f(x1 + t)} ${f(y1)}h${f(-t)}Z`);
    const V = (x, y0 = 0, y1 = h) => L([x, y0], [x, y1]), H = (y, x0 = 0, x1 = w) => L([x0, y], [x1, y]), t = s * 1.02;
    switch (ch) {
      case 'A': case 'А': L([a, h], [a, a, k], [X, a, k], [X, h]); H(h * .60, a, X); break;
      case 'B': case 'В': L([a, a], [X, a, k], [X, m, k], [a, m]); L([a, m], [X, m, k], [X, Y, k], [a, Y]); V(a); break;
      case 'C': case 'С': L([X, h * .27], [X, a, k], [a, a, k], [a, Y, k], [X, Y, k], [X, h * .73]); break;
      case 'D': O([a, a], [X, a, k], [X, Y, k], [a, Y]); break;
      case 'F': L([w, a], [a, a], [a, h]); H(m, a, w * .88); break;
      case 'J': L([X, 0], [X, Y, k], [a, Y, k], [a, h * .74]); break;
      case 'Ъ': L([0, a], [a, a], [a, Y], [X, Y, k], [X, h * .45, k], [a, h * .45]); break;
      case 'E': case 'Е': case 'Ё': L([w, a], [a, a], [a, Y], [w, Y]); H(m, a, w * .90); break;
      case 'G': L([X, h * .27], [X, a, k], [a, a, k], [a, Y, k], [X, Y, k], [X, h * .53], [w * .50, h * .53]); break;
      case 'H': case 'Н': V(a); V(X); H(m, a, X); break;
      case 'I': V(a); break;
      case 'K': case 'К': V(a); dia(w - t, 0, s * .62, h * .53); dia(w * .34, h * .40, w - t, h); break;
      case 'L': L([a, 0], [a, Y], [w, Y]); break;
      case 'M': case 'М': L([a, h], [a, a, k], [X, a, k], [X, h]); V(w / 2, a, h * .70); break;
      case 'N': V(a); V(X); dia(0, 0, w - t, h); break;
      case 'И': V(a); V(X); dia(w - t, 0, 0, h); break;
      case 'Й': V(a); V(X); dia(w - t, 0, 0, h); H(a * .7, w * .36, w * .64); break;
      case 'O': case 'О': case '0': O([a, a, k], [X, a, k], [X, Y, k], [a, Y, k]); break;
      case 'Q': O([a, a, k], [X, a, k], [X, Y, k], [a, Y, k]); V(w * .56, h * .76, h); break;
      case 'P': case 'Р': V(a); L([a, a], [X, a, k], [X, h * .54, k], [a, h * .54]); break;
      case 'R': V(a); L([a, a], [X, a, k], [X, h * .52, k], [a, h * .52]); dia(w * .34, h * .52, w - t, h); break;
      case 'S': case '5': L([X, h * .25], [X, a, k], [a, a, ch === '5' ? 0 : k], [a, m, ch === '5' ? 0 : k], [X, m, k], [X, Y, k], [a, Y, k], [a, h * .75]); break;
      case 'T': case 'Т': H(a); V(w / 2); break;
      case 'U': L([a, 0], [a, Y, k], [X, Y, k], [X, 0]); break;
      case 'V': dia(0, 0, w / 2 - t / 2, h); dia(w - t, 0, w / 2 - t / 2, h); break;
      case 'W': L([a, 0], [a, Y, k], [X, Y, k], [X, 0]); V(w / 2, h * .30, Y); break;
      case 'Ш': L([a, 0], [a, Y], [X, Y], [X, 0]); V(w / 2, 0, Y); break;
      case 'Щ': L([a, 0], [a, Y - s * .6], [X - s * .7, Y - s * .6], [X - s * .7, 0]); V((w - s * .7) / 2, 0, Y - s * .6); L([X - s, Y - s * .6], [X, Y - s * .6], [X, h]); break;
      case 'Ц': L([a, 0], [a, Y - s * .6], [X - s * .6, Y - s * .6], [X - s * .6, 0]); L([X - s, Y - s * .6], [X, Y - s * .6], [X, h]); break;
      case 'X': case 'Х': dia(0, 0, w - t, h); dia(w - t, 0, 0, h); break;
      case 'Y': dia(0, 0, w / 2 - t / 2, h * .52); dia(w - t, 0, w / 2 - t / 2, h * .52); V(w / 2, h * .50, h); break;
      case 'У': L([a, 0], [a, h * .53, k], [X, h * .53]); L([X, 0], [X, Y, k], [w * .06, Y]); break;
      case 'Z': H(a); H(Y); dia(w - t, s * .9, 0, h - s * .9); break;
      case '2': L([a, h * .25], [a, a, k], [X, a, k], [X, h * .50, k], [a, h * .50, k], [a, Y], [w, Y]); break;
      case "'": case '’': V(a, 0, Math.min(h * .2, s * 2)); break;
      case '-': H(m); break;
      case 'П': L([a, h], [a, a], [X, a], [X, h]); break;
      case 'Л': L([a, h], [a, a, k], [X, a], [X, h]); break;
      case 'Д': L([a + w * .09, Y - s * .5], [a + w * .09, a, k], [X - w * .09, a], [X - w * .09, Y - s * .5]); L([a, h], [a, Y - s * .5], [X, Y - s * .5], [X, h]); break;
      case 'Г': L([a, h], [a, a], [w, a]); break;
      case 'Ь': V(a); L([a, h * .45], [X, h * .45, k], [X, Y, k], [a, Y]); break;
      case 'Ы': { const x = w * .60; V(a); L([a, h * .45], [x, h * .45, k], [x, Y, k], [a, Y]); V(X); break; }
      case 'Б': L([w * .94, a], [a, a], [a, h]); L([a, h * .43], [X, h * .43, k], [X, Y, k], [a, Y]); break;
      case 'Ч': case '4': L([a, 0], [a, h * .54, k], [X, h * .54]); V(X); break;
      case 'Я': V(X); L([X, a], [a, a, k], [a, h * .52, k], [X, h * .52]); dia(w * .66 - t, h * .52, 0, h); break;
      case 'З': case '3': L([a, h * .25], [a, a, k], [X, a, k], [X, m, k], [w * .32, m]); L([w * .32, m], [X, m, k], [X, Y, k], [a, Y, k], [a, h * .75]); break;
      case 'Э': L([a, h * .27], [a, a, k], [X, a, k], [X, Y, k], [a, Y, k], [a, h * .73]); H(m, w * .3, X); break;
      case 'Ю': { const x = w * .42; V(a); H(m, a, x); O([x, a, k], [X, a, k], [X, Y, k], [x, Y, k]); break; }
      case 'Ж': { const c = w / 2; V(c); dia(0, 0, c - s * .9, h * .52); dia(c - s * .9, h * .44, 0, h); dia(w - t, 0, c, h * .52); dia(c, h * .44, w - t, h); break; }
      case 'Ф': V(w / 2); O([a, h * .16, k], [X, h * .16, k], [X, h * .72, k], [a, h * .72, k]); break;
      case '1': L([0, a], [X, a], [X, h]); break;
      case '6': L([X, h * .25], [X, a, k], [a, a, k], [a, Y, k], [X, Y, k], [X, m, k], [a, m]); break;
      case '7': L([0, a], [X, a], [X, h]); break;
      case '8': O([a, a, k], [X, a, k], [X, m, k], [a, m, k]); O([a, m, k], [X, m, k], [X, Y, k], [a, Y, k]); break;
      case '9': L([a, h * .75], [a, Y, k], [X, Y, k], [X, a, k], [a, a, k], [a, m, k], [X, m]); break;
    }
    return { st, fl };
  }
  /* set a word to an exact width and height (mm). returns {svg, xs} */
  function set(txt, w, h, o = {}) {
    const s = o.s || 5, gap = o.gap != null ? o.gap : s * .55, ch = [...txt.toUpperCase()]; let units = 0, fixed = 0;
    ch.forEach((c, i) => { const u = W[c] != null ? W[c] : 1; units += u; if (u === 0) fixed += s; if (i < ch.length - 1) fixed += gap; });
    const u = units ? (w - fixed) / units : 0; let x = 0, st = '', fl = ''; const xs = [];
    for (const c of ch) {
      const uw = W[c] != null ? W[c] : 1, cw = uw === 0 ? s : uw * u; const g = glyph(c, cw, h, s, o.r != null ? o.r : Math.max(.2, Math.min((cw - s) * .5, s * 1.15))); xs.push(x);
      g.st.forEach(d => st += shift(d, x)); g.fl.forEach(d => fl += shift(d, x)); x += cw + gap;
    }
    return { svg: `<path d="${st}" fill="none" stroke="${o.c || 'currentColor'}" stroke-width="${s}" stroke-linejoin="miter"/>` + (fl ? `<path d="${fl}" fill="${o.c || 'currentColor'}"/>` : ''), xs, u, natural: s * ch.length };
  }
  function shift(d, dx) {  // translate absolute M/L coordinates and arc end points
    return d.replace(/([ML])(-?[\d.]+) (-?[\d.]+)/g, (m, c, x, y) => c + f(+x + dx) + ' ' + y).replace(/A([\d.]+) ([\d.]+) 0 0 (\d) (-?[\d.]+) (-?[\d.]+)/g, (m, a, b, sw, x, y) => `A${a} ${b} 0 0 ${sw} ${f(+x + dx)} ${y}`);
  }
  const block = (txt, x, y, w, h, o) => `<g transform="translate(${x} ${y})">${set(txt, w, h, o).svg}</g>`;
  return { set, block };
})();
if (typeof module !== 'undefined') module.exports = TALL;
