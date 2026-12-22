// layout QA: text outside the page, columns that overflow, overlapping labels, too-small type
const path = require('path'); const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 900, height: 1200 } });
  await p.goto('file://' + path.resolve(__dirname, '../build/book.html')); await p.waitForFunction(() => window.__done === true, null, { timeout: 120000 });
  const r = await p.evaluate(() => {
    const out = [], mm = 3.7795; let small = {};
    document.querySelectorAll('.page').forEach((pg, i) => {
      const P = pg.getBoundingClientRect(), n = i + 1, who = pg.dataset.anchor || pg.dataset.flow || '';
      const col = pg.querySelector('.col'); if (col && col.lastElementChild) { const d = col.lastElementChild.getBoundingClientRect().bottom - col.getBoundingClientRect().bottom; if (d > 2) out.push(`${n} ${who}: column overflow ${(d / mm).toFixed(1)}mm`); }
      const T = [];
      pg.querySelectorAll('svg text').forEach(t => { if (!t.textContent.trim() || +t.getAttribute('opacity') < .01 && t.getAttribute('opacity')) return; const q = t.getBoundingClientRect(); T.push([t.textContent, q]); if (q.left < P.left + 4 || q.right > P.right - 4 || q.top < P.top || q.bottom > P.bottom) out.push(`${n} ${who}: svg text near/over edge "${t.textContent}" ${((q.right - P.left) / mm).toFixed(0)}mm`); });
      for (let a = 0; a < T.length; a++) for (let c = a + 1; c < T.length; c++) { const A = T[a][1], B = T[c][1], w = Math.min(A.right, B.right) - Math.max(A.left, B.left), h = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top); if (w > 3 && h > Math.min(A.height, B.height) * .42) out.push(`${n} ${who}: overlap "${T[a][0]}" x "${T[c][0]}"`); }
      const w = document.createTreeWalker(pg, NodeFilter.SHOW_TEXT); let t; const R = document.createRange();
      while ((t = w.nextNode())) { if (!t.data.trim() || t.parentElement.closest('svg')) continue; const fs = parseFloat(getComputedStyle(t.parentElement).fontSize) * .75; if (fs > 0 && fs < 7.2) small[fs.toFixed(1)] = (small[fs.toFixed(1)] || 0) + 1; if (!fs) continue; R.selectNodeContents(t); for (const q of R.getClientRects()) if (q.width > 1 && (q.left < P.left + 8 || q.right > P.right - 8 || q.bottom > P.bottom - 8 || q.top < P.top + 8)) { out.push(`${n} ${who}: text at edge "${t.data.trim().slice(0, 30)}"`); break; } }
    });
    return { out, small, pages: document.querySelectorAll('.page').length };
  });
  console.log(r.out.join('\n') || 'no layout issues'); console.log('small type (pt: count)', r.small, 'pages', r.pages); await b.close();
})();
