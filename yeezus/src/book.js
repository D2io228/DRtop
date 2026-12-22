/* YEEZUS: book assembly. Page 170 x 240 mm. */
const $ = (s, e = document) => e.querySelector(s), book = document.getElementById('book');
const pad = n => String(n).padStart(2, '0');
const el = h => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild; };
const G = window.GEO || {};                                    // label positions projected from the 3D scenes
const IMG = n => `../assets/p/${n}.jpg`;

/* palettes sampled from each scene's light */
const PAL = {
  prologue: ['#0d0a09', '#efe3d6', '#ff4a32'], context: ['#e4ddd0', '#1a1613', '#a3160c'], sound: ['#1a0504', '#f7e0d2', '#ffa84a'],
  t1: ['#0f0907', '#f3e4d2', '#ffa63d'], t2: ['#ecebe7', '#0c0c0d', '#c9140b'], t3: ['#cfd6db', '#12171b', '#8a4a10'], t4: ['#cbc4b8', '#18130f', '#7d4c05'], t5: ['#21110a', '#f5dfc3', '#ffab45'],
  t6: ['#8e0a04', '#ffeae0', '#ffd0be'], t7: ['#d9d4ce', '#181311', '#9c0d12'], t8: ['#0b1626', '#dbe7f7', '#93b9f5'], t9: ['#1c0403', '#fbdfd4', '#ff5a40'], t10: ['#f2d6ba', '#2b160a', '#a94711'],
  whole: ['#e4ddd0', '#1a1613', '#a3160c'], limit: ['#0d0a09', '#efe3d6', '#ff4a32'], sources: ['#e4ddd0', '#1a1613', '#a3160c'],
};
const pal = k => { const [p, i, a] = PAL[k]; const dark = parseInt(p.slice(1, 3), 16) < 150; return `--paper:${p};--ink:${i};--acc:${a};--acc2:${k === 't8' ? '#ff6b57' : a};--tape:#c4120a;--tint:${dark ? 'rgba(255,240,225,.085)' : 'rgba(30,18,8,.075)'};`; };

const TR = [
  { id: 't1', n: 1, title: 'On Sight', ru: 'Агрессия как способ немедленно завладеть миром', dur: '2:36', who: 'Хор: заново исполненная «Sermon (He’ll Give Us What We Really Need)»', dev: 'Обрыв', vibe: 'Стена звука. И щель, за которой на несколько секунд горит совсем другой свет.' },
  { id: 't2', n: 2, title: 'Black Skinhead', ru: 'Тело под наблюдением', dur: '3:08', who: 'Барабаны из неиспользованного материала Daft Punk', dev: 'Присвоение чужого символа', vibe: 'Прожекторы ищут на вершине того, кого внизу уже назвали чудовищем.' },
  { id: 't3', n: 3, title: 'I Am a God', ru: 'Самообожествление и страх', dur: '3:51', who: 'В официальном треклисте: feat. God', dev: 'Батос', vibe: 'Божественный свет. Мраморный алтарь. Завтрак.' },
  { id: 't4', n: 4, title: 'New Slaves', ru: 'Освобождение, которое застревает в языке господства', dur: '4:16', who: 'Frank Ocean. Семпл: Omega, «Gyöngyhajú lány»', dev: 'Переименование', vibe: 'Железо можно покрыть золотом. Цепь от этого не перестаёт быть цепью.' },
  { id: 't5', n: 5, title: 'Hold My Liquor', ru: 'Когда возвращение оказывается повторением', dur: '5:26', who: 'Justin Vernon, Chief Keef. Соло: Mike Dean', dev: 'Звуковая петля', vibe: 'Каждый круг на столе — ещё один раз, когда он обещал, что это в последний.' },
  { id: 't6', n: 6, title: 'I’m in It', ru: 'Желание, утратившее обещание свободы', dur: '3:54', who: 'Assassin, Justin Vernon', dev: 'Нагнетание без разрядки', vibe: 'За каждой дверью ещё одна такая же. Окон здесь нет.' },
  { id: 't7', n: 7, title: 'Blood on the Leaves', ru: 'Частная катастрофа перед лицом исторической боли', dur: '6:00', who: 'Семплы: Нина Симон, «Strange Fruit»; TNGHT, «R U Ready»', dev: 'Несоразмерность', vibe: 'Дерево помнит больше, чем тот, кто под ним плачет.' },
  { id: 't8', n: 8, title: 'Guilt Trip', ru: 'Остроумие как защита от признания', dur: '4:03', who: 'Голос: Kid Cudi. Семплы: Lords of the Underground, Pusha T', dev: 'Каламбур вместо признания', vibe: 'Два красных огня уходят в туман. Догонять их уже незачем. Он всё равно едет.' },
  { id: 't9', n: 9, title: 'Send It Up', ru: 'Последняя попытка заглушить память', dur: '2:58', who: 'King Louie. Семпл: Beenie Man, «Memories»', dev: 'Самоумаление', vibe: 'Канат натянут. Дверь закрыта. Теперь решает он — и внутри всё равно пусто.' },
  { id: 't10', n: 10, title: 'Bound 2', ru: 'Возможность связи и предел превращения', dur: '3:49', who: 'Ponderosa Twins Plus One, Brenda Lee, Charlie Wilson', dev: 'Двусмысленность', vibe: 'От цепи осталось два звена. Их уже не хочется разомкнуть.' },
];
const CH = [
  { n: 'I', en: 'FIGHTING', ru: 'Борьба', t: [1, 2], note: 'Голос входит без стука и требует, чтобы на него смотрели.', c: '#c4130a', ink: '#f6e7d6', s: 6 },
  { n: 'II', en: 'RISING', ru: 'Восхождение', t: [3, 4], note: 'Подъём на вершину и вопрос о том, кому она принадлежит.', c: '#0c0c0d', ink: '#f4f2ee', s: 7.6 },
  { n: 'III', en: 'FALLING', ru: 'Падение', t: [5, 6, 7], note: 'Частная жизнь, желание и катастрофа, которую не удаётся объяснить.', c: '#e8220f', ink: '#fbe6da', s: 7 },
  { n: 'IV', en: 'SEARCHING', ru: 'Поиск', t: [8, 9], note: 'Вина, клуб, память. И попытки ничего не чувствовать.', c: '#a9c8ff', ink: '#e6efff', s: 4.6 },
  { n: 'V', en: 'FINDING', ru: 'Обретение', t: [10], note: 'Маска снята. Окно открыто.', c: '#fff0df', ink: '#fff3e6', s: 6.8 },
];

/* ---------------------------------------------------------------- page helpers */
function add(inner, o = {}) { const p = el(`<section class="page ${o.cls || ''}" style="${o.style || ''}">${inner}</section>`); if (o.id) { p.dataset.anchor = o.id; p.id = 'pg-' + o.id; } if (o.name) p.dataset.name = o.name; p.dataset.lv = o.lv || 1; book.appendChild(p); return p; }
const img = n => `<img class="full" src="${IMG(n)}">`;
const typo = h => String(h).replace(/ — /g, '\u00a0— ').replace(/(^|[\s«(>\u00a0])([вкосуияВКОСУИЯ]|на|не|по|за|из|от|до|но|На|Не|По|За|Из|От|До|Но) (?=[^\s<])/g, '$1$2\u00a0');
const at = (style, html, cls = '') => `<div class="over ${cls}" style="${style}">${typo(html)}</div>`;
/* full-bleed photograph with lettering that can pass behind the subject */
function photo(n, lettering = '', o = {}) {
  const clip = (window.CLIPS || {})[n];
  return img(n) + `<svg class="full" viewBox="0 0 170 240" style="${o.blend ? 'mix-blend-mode:' + o.blend : ''}">${o.under || ''}${lettering}</svg>` + (clip && !o.front ? `<svg class="full" viewBox="0 0 170 240"><defs><clipPath id="cp-${n}"><path d="${clip}" clip-rule="evenodd"/></clipPath></defs><image href="${IMG(n)}" width="170" height="240" preserveAspectRatio="none" clip-path="url(#cp-${n})"/></svg>` : '');
}
const shade = (id, stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1) => `<defs><linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</linearGradient></defs><rect width="170" height="240" fill="url(#${id})"/>`;

/* ---------------------------------------------------------------- flow engine */
function flowPage(c, i) {
  const p = add(`<div class="run ui"><span>${c.head}</span><span class="folio"></span></div><div class="col ${i === 0 && c.low ? 'low' : ''}"></div>`, { style: pal(c.pal || c.id) + (c.low ? `--low:${c.low}mm;` : '') });
  if (i === 0 && c.top) p.insertAdjacentHTML('beforeend', c.top); if (i === 0 && c.anchor) { p.dataset.anchor = c.anchor; p.id = 'pg-' + c.anchor; p.dataset.name = c.name; p.dataset.lv = c.lv || 1; } p.dataset.flow = c.id; return p;
}
function bounds(node) { const r = [], w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT); let t; while ((t = w.nextNode())) for (let i = 1; i < t.data.length; i++) if (t.data[i] === ' ' && t.data[i - 1] !== ' ') r.push([t, i]); return r; }
const texts = node => { const r = [], w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT); let t; while ((t = w.nextNode())) r.push(t); return r; };
const pathTo = (from, to, node) => texts(to)[texts(from).indexOf(node)];
function softs(o, from) { const r = [], d = from[0].data; for (let i = from[1] + 1; i < d.length && !/[\s\u00a0]/.test(d[i]); i++) if (d[i] === '\u00ad') r.push([from[0], i]); return r; }
function cutAt(n, o, h) { const c = o.cloneNode(true), e = pathTo(o, c, h[0]), r = document.createRange(); r.setStart(e, h[1]); r.setEnd(c, c.childNodes.length); r.deleteContents(); e.data += '-'; n.replaceChildren(...c.childNodes); }
function lastFill(n) { const old = n.style.textAlignLast; n.style.textAlignLast = 'left'; const r = document.createRange(); r.selectNodeContents(n); const R = [...r.getClientRects()].filter(q => q.width > 1), b = Math.max(...R.map(q => q.bottom)), L = R.filter(q => q.bottom > b - 8), f = (Math.max(...L.map(q => q.right)) - n.getBoundingClientRect().left) / n.getBoundingClientRect().width; n.style.textAlignLast = old; return f; }
function initial(p, h) {                                        // hanging initial in the book's own lettering
  const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT), t = w.nextNode(), ch = t.data[0]; const r = t.splitText(1); r.data = r.data.replace(/^[\s\u00a0]+/, ''); const z = document.createElement('span'); z.className = 'z'; z.textContent = ch; t.replaceWith(z);
  p.insertAdjacentHTML('afterbegin', `<svg class="init" viewBox="0 0 17 ${h}" style="height:${h}mm">${TALL.block(ch, 0, 0, /[ШЩЖМЮЫ]/.test(ch) ? 17 : 14, h, { s: 3.5 })}</svg>`);
}
// a short last page dissolves into a picture instead of ending in blank paper
function tail(page, n, top, bg, fade = .4) {
  page.insertAdjacentHTML('afterbegin', `<svg class="full" viewBox="0 0 170 240"><defs><linearGradient id="tl-${n}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--paper)" stop-opacity="1"/><stop offset="${fade}" stop-color="var(--paper)" stop-opacity="0"/></linearGradient><clipPath id="tc-${n}"><rect y="${top}" width="170" height="${240 - top}"/></clipPath></defs><g clip-path="url(#tc-${n})"><image href="${IMG(n)}" x="${bg.x || 0}" y="${bg.y}" width="${bg.w || 170}" height="${(bg.w || 170) * 240 / 170}" preserveAspectRatio="none"/></g><rect y="${top - .5}" width="170" height="${240 - top + .5}" fill="url(#tl-${n})"/></svg>`);
}
function flow(c) {
  const nodes = [...$(`#src section[data-flow="${c.id}"]`).children]; if (nodes[0].tagName === 'P' && !nodes[0].classList.contains('thesis')) nodes[0].classList.add('lead');
  nodes.forEach(n => { if (n.tagName === 'FIGURE') n.innerHTML = D[n.dataset.fig](); });
  let i = 0, page = flowPage(c, 0), col = $('.col', page); const pages = [page], q = nodes.slice(); const bot = () => col.getBoundingClientRect().bottom;
  const fits = () => { const l = col.lastElementChild; return !l || l.getBoundingClientRect().bottom <= bot() + .6; }; const next = () => { page = flowPage(c, ++i); col = $('.col', page); pages.push(page); };
  let lead = false;
  while (q.length) {
    const n = q.shift(); col.appendChild(n); if (!lead && n.classList.contains('lead')) { lead = true; const h = n.getBoundingClientRect().height / 3.7795 - 3.2; initial(n, Math.max(18, Math.min(52, h))); }
    if (fits()) continue;
    if (n.tagName === 'P' && !n.classList.contains('lead')) {
      const lh = parseFloat(getComputedStyle(n).lineHeight), tot = Math.round(n.getBoundingClientRect().height / lh), av = Math.floor((bot() - n.getBoundingClientRect().top + 1) / lh);
      if (av >= 2 && tot - av >= 1 && tot > 3) {
        const o = n.cloneNode(true), B = bounds(o).length; const cut = k => { n.replaceChildren(...o.cloneNode(true).childNodes); const b = bounds(n)[k], r = document.createRange(); r.setStart(b[0], b[1]); r.setEnd(n, n.childNodes.length); r.deleteContents(); return fits(); };
        let lo = 0, hi = B - 1, best = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (cut(m)) { best = m; lo = m + 1; } else hi = m - 1; }
        if (best >= 0) { cut(best); let hl = Math.round(n.getBoundingClientRect().height / lh); if (tot - hl < 2 && hl >= 3) { const tg = n.getBoundingClientRect().bottom - lh; while (best > 0) { cut(--best); if (n.getBoundingClientRect().bottom <= tg + .5) break; } hl--; }
          if (hl >= 2) {
            // the line that ends the page is justified: when it is too empty, carry part of the next word over instead of stretching the spaces
            let hy = null; if (lastFill(n) < .88) { const H = n.getBoundingClientRect().height, from = bounds(o)[best]; for (const h of softs(o, from)) { cutAt(n, o, h); if (n.getBoundingClientRect().height > H + 1) break; hy = h; } if (hy) cutAt(n, o, hy); else cut(best); }
            const t = o.cloneNode(true), r = document.createRange(), e = hy ? pathTo(o, t, hy[0]) : bounds(t)[best][0]; r.setStart(t, 0); r.setEnd(e, (hy ? hy[1] : bounds(t)[best][1]) + 1); r.deleteContents(); t.classList.add('cont'); n.classList.add('sh'); next(); q.unshift(t); continue; } }
        n.replaceChildren(...o.childNodes);
      }
    }
    // a figure that does not fit: let the following text fill the page, then place the figure at the top of the next one
    if (n.tagName === 'FIGURE' && !n.dataset.def) { col.removeChild(n); n.dataset.def = 1; let k = 0; while (k < q.length && k < 3 && !['FIGURE', 'H3'].includes(q[k].tagName)) k++; if (k) { q.splice(k, 0, n); continue; } col.appendChild(n); if (fits()) continue; }
    col.removeChild(n); const car = []; while (col.lastElementChild && col.lastElementChild.tagName === 'H3') car.unshift(col.removeChild(col.lastElementChild)); next(); car.forEach(x => col.appendChild(x)); col.appendChild(n);
  }
  return pages;
}
const insertAfter = (page, ...ps) => ps.reduce((a, b) => (a.after(b), b), page);

/* ---------------------------------------------------------------- pages */
function cover() { add(img('cover') + at('left:32.6mm;top:83mm;width:0;height:0;transform:rotate(-84.6deg)', `<div style="position:absolute;width:96mm;left:-48mm;top:-6.4mm;text-align:center;color:#fff3ea;font:600 9pt/1.32 'Onest'">Власть, желание<br>и человек внутри машины</div>`), { id: 'cover', name: 'Обложка' }); }
function epigraph() { add(`<svg class="full" viewBox="0 0 170 240"><rect width="170" height="240" fill="#a80d05"/></svg>` + at('left:18mm;right:18mm;top:26mm;font-size:45pt;line-height:.98;color:#ffe9dc;letter-spacing:-.02em', 'Сначала он даёт почувствовать себя неуязвимым.', 'dis') + at('left:18mm;right:18mm;top:129mm;font-size:45pt;line-height:.98;color:#1a0302;letter-spacing:-.02em', 'Потом предъявляет счёт.', 'dis')
  + at('left:18mm;width:98mm;bottom:16mm;color:#ffe9dc', 'Авторское критическое прочтение альбома Kanye West «Yeezus» (2013). Сведения о записи опираются на источники, их список в конце. Трактовки образов остаются интерпретациями: альбом допускает больше одного честного прочтения.', 'ui'), { style: '--paper:#a80d05;--ink:#ffe9dc;' }); }
function contents() {
  const row = t => `<a class="trk" href="#pg-${t.id}"><span class="n">${pad(t.n)}</span><span class="t">${t.title}</span><span class="s">${t.ru}</span><span class="p" data-ref="${t.id}"></span></a>`, sec = (t, a) => `<a class="sec" href="#pg-${a}"><span class="t">${t}</span><span class="p" data-ref="${a}"></span></a>`;
  add(at('left:18mm;right:16mm;top:16mm;display:flex;justify-content:space-between', `<span>Содержание</span><span>10 треков, 40 минут 1 секунда</span>`, 'ui') + at('left:18mm;top:24mm', `<svg viewBox="0 0 136 19" style="width:136mm;height:19mm;display:block">${D.strip(136, 19, 'var(--acc)', '#c98a1e')}</svg>`)
    + at('left:18mm;right:16mm;top:45.5mm', `<div style="display:flex;justify-content:space-between"><span>Высота штриха — давление. Золото — моменты нежности.</span></div>`, 'uis')
    + at('left:18mm;width:136mm;top:53mm', sec('Пролог. Неисправность', 'prologue') + sec('Контекст. После вершины', 'context') + sec('Звук. Тщательно устроенная грубость', 'sound') + sec('Партитура, возраст голосов, корона, гора', 'score')
      + CH.map((c, i) => `<a class="ch" href="#pg-ch${i}"><span>${c.ru}</span></a>` + c.t.map(n => row(TR[n - 1])).join('')).join('') + `<div class="ch"><span>После музыки</span></div>` + sec('Целое. Человек внутри машины', 'whole') + sec('Предел. Выразительность и правота', 'limit') + sec('Кода', 'coda') + sec('Источники', 'sources'), 'toc'), { id: 'contents', name: 'Содержание', style: pal('context') });
}
function prologueOpener() { add(photo('cables', '', {}) + `<svg class="full" viewBox="0 0 170 240" style="color:#fff0e2">${shade('pg', [[.62, '#000', 0], [1, '#000', .75]])}${TALL.block('НЕИСПРАВНОСТЬ', 12, 158, 146, 54, { s: 2.9, gap: 2 })}</svg>` + at('left:12mm;bottom:12mm;width:120mm;font-size:18pt;line-height:1.08;color:#fff0e2', 'Человек внутри машины', 'dis'), { id: 'prologue', name: 'Пролог. Неисправность', style: '--paper:#000;' }); }
function contextOpener() {
  add(`<svg class="full" viewBox="0 0 170 240"><image href="${IMG('hall')}" x="0" y="0" width="85" height="240" preserveAspectRatio="none"/><image href="${IMG('room')}" x="85" y="0" width="85" height="240" preserveAspectRatio="none"/>${`<defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset=".72" stop-color="#1a0802" stop-opacity="0"/><stop offset="1" stop-color="#1a0802" stop-opacity=".82"/></linearGradient></defs><rect width="170" height="240" fill="url(#cg)"/>`}<g style="color:#fff3df">${TALL.block('ПОСЛЕ', 9, 12, 67, 62, { s: 4.4 })}</g><g style="color:#ffe2b4">${TALL.block('ВЕРШИНЫ', 94, 12, 67, 62, { s: 2.7, gap: 1.7 })}</g></svg>`
    + at('left:9mm;width:68mm;bottom:12mm;color:#fff3df', `<div class="dis" style="font-size:25pt;line-height:1">Дворец</div><div class="ui" style="margin-top:2mm">«My Beautiful Dark Twisted Fantasy», 2010. Длинные композиции, хоры гостей, роскошь как среда обитания.</div>`) + at('left:94mm;width:67mm;bottom:12mm;color:#ffe7c4', `<div class="dis" style="font-size:25pt;line-height:1">Одна лампа</div><div class="ui" style="margin-top:2mm">«Yeezus», 2013. Голый бетон, один источник света. Красоту теперь приходится ждать.</div>`), { id: 'context', name: 'Контекст. После вершины', style: '--paper:#000;' });
}
const PEOPLE = [['Daft Punk', 'Mike Dean', 'Arca', 'Gesaffelstein', 'Hudson Mohawke', 'Evian Christ', 'Rick Rubin'], ['Frank Ocean', 'Justin Vernon', 'Chief Keef', 'Assassin', 'Kid Cudi', 'King Louie', 'Charlie Wilson'], ['«Sermon»', 'Omega', 'Nina Simone', 'TNGHT', 'Beenie Man', 'Ponderosa Twins +1', 'Brenda Lee']];
function consolePage() {
  const xs = G.console || [], all = PEOPLE.flat(); let s = ''; all.forEach((n, i) => { const x = xs[i] || 10 + i * 7.4; s += `<rect x="${x - 3.1}" y="184" width="6.2" height="35" fill="${i === 6 ? '#c4120a' : '#efe6d6'}"/>` + X(0, 0, n, { s: 3.05, w: 600, c: i === 6 ? '#fff' : '#17120e', tr: `translate(${x + 1.1} 216.8) rotate(-90)` }); });
  [['Продакшн', 0], ['Голоса', 7], ['Семплы', 14]].forEach(([t, i]) => s += X(xs[i] - 3, 230, t, { f: 'n', i: 1, w: 400, s: 7.4, c: '#ffe6cf' }));
  add(img('console') + `<svg class="full" viewBox="0 0 170 240">${s}</svg>` + at('left:9mm;right:9mm;top:9mm;display:flex;justify-content:space-between;align-items:flex-end;color:#ffe6cf', `<div class="dis" style="font-size:25pt;line-height:1">Люди внутри машины</div>`), { id: 'people', name: 'Люди внутри машины', lv: 2, style: '--paper:#0a0a0b;' });
}
function chronicle() {
  const E = [['Январь', 'Париж. Первые сессии проходят в гостиной лофта.<sup class="fnx" data-s="wiki"></sup>'], ['17 мая', 'Лицо Канье появляется на 66 зданиях мира. Так звучит премьера «New Slaves».<sup class="fnx" data-s="ns-wiki"></sup>'], ['18 мая', 'Saturday Night Live: ценники, оскаленные псы, надпись «Not for sale».<sup class="fnx" data-s="ns-wiki"></sup>'], ['Конец мая', 'Малибу, студия Shangri-La. Рик Рубин начинает убирать лишнее.<sup class="fnx" data-s="wiki"></sup>'], ['18 июня', 'Альбом выходит: прозрачный футляр, красная лента, ни одной картинки.<sup class="fnx" data-s="apple"></sup>'], ['25 августа', 'MTV VMA. «Blood on the Leaves» на фоне леса.<sup class="fnx" data-s="blood-wiki"></sup>'], ['19 октября', 'Начинается тур: гора, маски, пять актов.<sup class="fnx" data-s="tour"></sup>'], ['19 ноября', 'Клип «Bound 2», который должен был выглядеть как можно фальшивее.<sup class="fnx" data-s="b2-wiki"></sup>']];
  add(`<svg class="full" viewBox="0 0 170 240" style="color:#f7e6d6"><rect width="170" height="240" fill="#b10f07"/>${TALL.block('2013', 12, 12, 146, 78, { s: 11 })}</svg>` + at('left:12mm;right:12mm;top:101mm;color:#fff0e4', E.map(([d, t]) => `<div style="display:grid;grid-template-columns:44mm 1fr;align-items:baseline;padding:1.95mm 0;border-top:.2mm solid rgba(255,240,228,.35)"><span class="dis" style="font-size:17pt;line-height:1">${d}</span><span class="ui" style="font-size:9pt">${t}</span></div>`).join('')) + at('left:12mm;right:12mm;bottom:8mm;color:#ffe3d2', 'Хроника одного года: от парижской гостиной до клипа «Bound 2».', 'uis'), { id: 'year', name: 'Хроника 2013 года', lv: 2, style: '--paper:#b10f07;--ink:#fff0e4;--acc:#ffe3d2;' });
}
function soundOpener() {
  const g = G.terrain || {}; const L = (p, x, y, h, t, a = 'start') => `<path d="M${p[0]} ${p[1]}L${x} ${y + 2}" stroke="#ffe3cf" stroke-width=".28"/><circle cx="${p[0]}" cy="${p[1]}" r=".9" fill="#ffe3cf"/>` + X(x, y - (t.length - 1) * 4.2 - 4.4, h, { f: 'n', i: 1, w: 400, s: 7.2, c: '#ffe3cf', a }) + t.map((q, i) => X(x, y - (t.length - 1 - i) * 4.2, q, { s: 3, c: '#ffe3cf', a })).join('');
  add(img('terrain') + `<svg class="full" viewBox="0 0 170 240">${shade('sg', [[0, '#120202', .55], [.3, '#120202', 0], [.72, '#000', 0], [1, '#000', .6]])}<g style="color:#ffe3cf">${TALL.block('ГРУБОСТЬ', 12, 12, 146, 40, { s: 5 })}</g>` + L(g.pa || [30, 118], 12, 82, 'Давление', ['тембр вместо гармонии,', 'сигнал без разрешения']) + L(g.pg || [82, 104], 78, 72, 'Госпел', ['другое пространство,', 'в котором герой не остаётся']) + L(g.pc || [150, 108], 158, 86, 'Снова давление', ['теперь оно звучит иначе'], 'end') + '</svg>'
    + at('left:12mm;right:26mm;bottom:12mm;color:#ffe3cf', `<div class="dis" style="font-size:25pt;line-height:1.02">Анатомия обрыва</div><div class="ui" style="margin-top:2.4mm">Условный рельеф звука: шум, внезапная поляна, снова шум. После неё жестокость звучит иначе, потому что мы уже знаем, что существует другое место.</div>`), { id: 'sound', name: 'Звук. Тщательно устроенная грубость', style: '--paper:#120202;' });
}
function packaging() {
  const g = G.exploded || {}; const lab = [['tape', 'Лента', 'вместо обложки'], ['lid', 'Крышка', 'прозрачная, без вкладыша'], ['disc', 'Диск', 'выставлен напоказ'], ['tray', 'Лоток', 'механизм без корпуса'], ['base', 'Дно', 'сквозь него видно всё'], ['sheet', 'Наклейка', 'семплы, штрихкод']]; let s = '';
  const ys = [44, 74, 103, 131, 159, 187]; lab.forEach(([k, h, t], i) => { const p = g[k] || [110, ys[i]], x = 131, y = ys[i]; s += `<path d="M${p[0]} ${p[1]}L${x - 2} ${y - 2}" stroke="#1a1613" stroke-width=".28"/><circle cx="${p[0]}" cy="${p[1]}" r="1" fill="#c4120a"/>` + X(x, y, h, { f: 'n', i: 1, w: 400, s: 7.2, c: '#1a1613' }) + t.split(', ').map((q, j, a) => X(x, y + 4.6 + j * 3.9, q + (j < a.length - 1 ? ',' : ''), { s: 2.9, c: '#1a1613' })).join(''); });
  add(img('exploded') + `<svg class="full" viewBox="0 0 170 240" style="color:#120f0d">${TALL.block('ОТКРЫТЫЙ ГРОБ', 12, 11, 146, 21, { s: 3 })}${s}</svg>` + at('left:12mm;width:120mm;bottom:12mm;color:#1a1613', 'Уэст говорил, что формат компакт-диска показывают публике в последний раз. Даже отказ от украшений становится предметом желания.', 'ui'), { id: 'packaging', name: 'Открытый гроб', lv: 2, style: '--paper:#d8d5ce;' });
}
/* the whole album on one sheet: time runs downwards */
function score() {
  const R = rng(88), top = 33, H = 193, bg = '#0e0b0a', ink = '#f2e6d8'; let s = '', y = top; const V = ['', '', '', 'Frank Ocean', 'Justin Vernon, Chief Keef', 'Assassin, Justin Vernon', '', 'Kid Cudi', 'King Louie', 'Charlie Wilson'], S = ['«Sermon»', '', 'Capleton, R. D. Burman', 'Omega', '', '', 'Nina Simone, TNGHT', 'Lords of the, Underground, Pusha T', 'Beenie Man', 'Ponderosa Twins +1, Brenda Lee'];
  const HL = [[.49, 'хор'], [.5, 'дыхание'], [.5, 'крик'], [.86, 'кода, ≈ 75 с'], [.85, 'соло Mike Dean'], [.5, 'ни одной разрядки'], [.30, 'медь, ≈ 1:00'], [.9, 'голос Кади'], [.93, '«Memories»'], [.5, 'соул целиком']];
  DUR.forEach((d, i) => { const h = d / TOTAL * H, n = Math.round(h / .62), cx = 83; for (let k = 0; k < n; k++) { const u = (k + .5) / n, [v, t] = profile(i, u, R), w = Math.min(1, v) * 22; s += `<rect x="${r2(cx - w)}" y="${r2(y + (h - 1.3) * k / n)}" width="${r2(2 * w)}" height=".36" fill="${t ? '#e9b04c' : '#d3170c'}"/>`; }
    const lines = (t, x) => t.split(', ').map((q, j, a) => X(x, y + 3.3 + j * 3.9, q + (j < a.length - 1 && q !== 'Lords of the' ? ',' : ''), { s: 2.8, c: ink })).join('');
    s += X(12, y + 3.4, pad(i + 1), { s: 2.9, c: ink, op: .6 }) + X(19, y + 3.4, TR[i].title, { s: 3.35, w: 600, c: ink }) + X(19, y + 7.6, TR[i].dur, { s: 2.9, c: ink, op: .7 }) + lines(V[i], 108) + lines(S[i], 129);
    const [u, t] = HL[i], yy = y + u * (h - 1.3); s += `<path d="M58.5 ${r2(yy)}H61" stroke="${ink}" stroke-width=".25"/>` + X(57.5, yy + 1, t, { s: 2.75, a: 'end', c: '#e9b04c' }); if (i) s += LN(12, y - .75, 158, y - .75, { w: .18, c: ink, op: .28 }); y += h; });
  s += X(61, top - 4, 'давление', { s: 2.9, c: ink, op: .75 }) + X(108, top - 4, 'голоса', { s: 2.9, c: ink, op: .75 }) + X(129, top - 4, 'семплы', { s: 2.9, c: ink, op: .75 });
  add(`<svg class="full" viewBox="0 0 170 240" style="color:${ink}"><rect width="170" height="240" fill="${bg}"/>${s}</svg>` + at(`left:12mm;top:9mm;font-size:25pt;line-height:1;color:${ink}`, 'Партитура альбома', 'dis') + at(`left:12mm;right:12mm;bottom:6.5mm;color:${ink};opacity:.75`, 'Время идёт сверху вниз, высота строки равна длительности трека. Красный — давление, золотой — нежность; их рисунок — интерпретация.', 'uis'), { id: 'score', name: 'Партитура альбома', style: '--paper:#0e0b0a;' });
}
/* how much older than the album are the voices inside it */
function ages() {
  const it = [[1959, 'Brenda Lee', '«Sweet Nothin’s»', 'Bound 2', 'sweet'], [1965, 'Nina Simone', '«Strange Fruit»', 'Blood on the Leaves', 'blood-wiki'], [1969, 'Omega', '«Gyöngyhajú lány»', 'New Slaves', 'ns-wiki'], [1971, 'Ponderosa Twins +1', '«Bound»', 'Bound 2', 'b2-wiki'], [1993, 'Lords of the Underground', '«Chief Rocka»', 'Guilt Trip', 'chief'], [1996, 'Beenie Man', '«Memories»', 'Send It Up', 'mem']];
  let s = ''; const base = 196, k = 2.62, x0 = 14, st = 24.4, col = ['#f2c98f', '#f2c98f', '#f2c98f', '#f2c98f', '#f2c98f', '#f2c98f'];
  it.forEach(([y, a, t, to, src], i) => { const age = 2013 - y, h = age * k, x = x0 + i * st; s += `<g style="color:#2b0f06">${TALL.block(String(age), x, base - h, 18.6, h, { s: 4.6 })}</g>`; s += X(x, base - h - 3, age + (age % 10 === 4 || age % 10 === 2 ? ' года' : ' лет'), { s: 3.4, w: 600, c: '#2b0f06' });
    const nm = a.split(' '); const L = a.length > 13 ? (a.includes('Under') ? ['Lords of the', 'Underground'] : ['Ponderosa', 'Twins +1']) : nm; L.forEach((q, j) => s += X(x, base + 5.6 + j * 3.9, q, { s: 3, w: 600, c: '#2b0f06' })); s += X(x, base + 5.6 + L.length * 3.9 + .4, t.length > 13 ? t.split(' ')[0] : t, { s: 2.75, c: '#2b0f06' }); if (t.length > 13) s += X(x, base + 9.9 + L.length * 3.9, t.split(' ').slice(1).join(' '), { s: 2.75, c: '#2b0f06' }); s += X(x, base + 9.9 + L.length * 3.9 + (t.length > 13 ? 3.9 : 0), y, { s: 2.75, c: '#2b0f06' }); });
  add(`<svg class="full" viewBox="0 0 170 240"><rect width="170" height="240" fill="#e2a052"/>${s}</svg>` + at('left:14mm;top:11mm;width:140mm;font-size:32pt;line-height:.98;color:#2b0f06', 'Голоса, которые старше альбома', 'dis') + at('left:88mm;width:68mm;top:50mm;color:#2b0f06', `Цифры — возраст записей к выходу «Yeezus» в 2013 году. Альбом, который звучит как поломка из будущего, держится на голосах из прошлого.<sup class="fnx" data-s="sweet"></sup><sup class="fnx">,\u00a0</sup><sup class="fnx" data-s="chief"></sup><sup class="fnx">,\u00a0</sup><sup class="fnx" data-s="mem"></sup>`, 'ui') + at('left:14mm;right:14mm;bottom:8mm;color:#2b0f06', 'Шесть семплов, чьи годы записи удалось подтвердить. Год «Bound» указан по альбому группы.', 'uis'), { id: 'ages', name: 'Голоса, которые старше альбома', lv: 2, style: '--paper:#e2a052;--acc:#7c1206;' });
}
function crown() {
  let s = ''; const C = '#ffe6cf';   // label x, y, anchor, then the leader: from the label to its sector
  [[88, 50, 'middle', 89, 53, 89, 63], [116, 57, 'start', 124, 60, 119, 69], [167, 71, 'end', 154, 74, 149, 90], [162, 168, 'end', 154, 162, 150, 143], [121, 189, 'start', 128, 183, 121, 163], [66, 203, 'middle', 66, 196, 66, 165], [10, 186, 'start', 20, 180, 29, 159], [4.5, 86, 'start', 13, 89, 23, 102], [17, 62, 'start', 32, 65, 41, 76], [58, 56, 'middle', 60, 59, 69, 76]].forEach(([x, y, a, x1, y1, x2, y2], k) => { s += LN(x1, y1, x2, y2, { c: C, w: .28 }) + CR(x2, y2, .9, { fill: C }) + X(x, y, TR[k].title, { f: 'n', i: 1, w: 400, s: 6.6, a, c: C }); });
  add(img('map') + `<svg class="full" viewBox="0 0 170 240">${s}</svg>` + at('left:12mm;top:10mm;width:140mm;font-size:32pt;line-height:.98;color:#ffe6cf', 'Корона, которую он надел сам', 'dis') + at('left:12mm;width:112mm;bottom:12mm;color:#ffe6cf', 'Тот же альбом, свёрнутый в кольцо. Высота зубцов — давление, золото — моменты нежности. Целиком золотой сектор только один, последний. Рельеф — интерпретация, длина секторов точна.', 'ui'), { id: 'crown', name: 'Корона', lv: 2, style: '--paper:#050303;' });
}
function stage() {
  const g = G.mountain || {}; const c = '#fff'; let s = ''; const P = g.peak || [85, 101], B = g.base || [85, 182], l = g.l || [20, 182], sl = g.sl || [40, 100], sr = g.sr || [130, 100], st = g.st || [85, 60], h0 = g.h0, h1 = g.h1;
  s += LN(13, P[1], 13, B[1], { c, w: .35 }) + LN(11.5, P[1], 14.5, P[1], { c, w: .35 }) + LN(11.5, B[1], 14.5, B[1], { c, w: .35 }) + LN(16, P[1], P[0] - 3, P[1], { c, w: .2, d: '.6 1.2', op: .8 }) + X(0, 0, 'гора, около 15 м', { s: 3.1, c, tr: `translate(10 ${(P[1] + B[1]) / 2 + 13}) rotate(-90)` });
  s += LN(sl[0], st[1] - 6, sr[0], st[1] - 6, { c, w: .35 }) + LN(sl[0], st[1] - 7.5, sl[0], st[1] - 4.5, { c, w: .35 }) + LN(sr[0], st[1] - 7.5, sr[0], st[1] - 4.5, { c, w: .35 }) + X((sl[0] + sr[0]) / 2, st[1] - 9, 'круглый экран, около 18 м', { s: 3.1, c, a: 'middle' });
  s += X(P[0] + 5, P[1] - 8, 'человек, 1,8 м', { s: 2.9, c: '#1a1613' });
  add(img('mountain') + `<svg class="full" viewBox="0 0 170 240">${shade('mg', [[0, '#000', .55], [.24, '#000', 0], [.74, '#000', 0], [1, '#000', .85]])}${s}</svg>` + at('left:12mm;top:10mm;width:146mm;font-size:32pt;line-height:.98;color:#fff', 'Гора, экран и пять актов', 'dis')
    + at('left:12mm;right:12mm;bottom:8mm;color:#fff', `<div class="ui" style="width:140mm">Тур Yeezus шёл как мистерия в пяти актах. По ним названы главы этой книги. Сцену строила Es Devlin, хореографию ставила Vanessa Beecroft, маски сшил Maison Margiela, а отправной точкой стала «Святая гора» Ходоровского.<sup class="fnx" data-s="tour"></sup></div><div class="uis" style="display:grid;grid-template-columns:repeat(5,1fr);gap:3mm;margin-top:4mm">${CH.map((c, i) => `<div><span class="dis" style="font-size:12.5pt">${c.ru}</span><br>${['маска в стразах', 'с заклёпками', 'белая плитка', 'зеркальная', 'без маски'][i]}</div>`).join('')}</div>`), { id: 'stage', name: 'Гора, экран и пять актов', lv: 2, style: '--paper:#000;' });
}
function chapter(c, i) {
  const n = 'm' + (i + 1); add(photo(n, `<g style="color:${c.c}">${TALL.block(c.en, 8, 8, 154, 196, { s: c.s })}</g>`) + `<svg class="full" viewBox="0 0 170 240">${shade('cs' + i, [[.70, i === 4 ? '#3a1a08' : '#000', 0], [1, i === 4 ? '#3a1a08' : '#000', i === 1 ? .6 : .82]])}</svg>`
    + at(`left:12mm;right:12mm;bottom:12mm;color:${c.ink};display:grid;grid-template-columns:1fr 52mm;align-items:end;gap:8mm`, `<div><div class="dis" style="font-size:42pt;line-height:.9">${c.ru}</div><div class="ui" style="margin-top:3mm;max-width:74mm">${c.note}</div></div><div class="ui" style="font-weight:600">${c.t.map(k => `${pad(k)}&ensp;${TR[k - 1].title}`).join('<br>')}</div>`), { id: 'ch' + i, name: `Глава ${c.n}. ${c.ru}`, style: '--paper:#000;' });
}
/* every song gets its own way of letting the title live in the picture */
const T = TALL.block;
const OPEN = {
  t1: { l: () => `<g style="color:#fff0db">${T('ON', 9, 14, 62, 168, { s: 7.4 })}${T('SIGHT', 97, 14, 64, 168, { s: 4.6 })}</g>`, sub: 'left:9mm;width:64mm;bottom:12mm;color:#ffe9cf', no: 'right:9mm;bottom:12mm;color:#ffe9cf' },
  t2: { l: () => `<g style="color:#e11a0e">${T('BLACK', 9, 9, 152, 70, { s: 9 })}${T('SKINHEAD', 9, 88, 152, 104, { s: 5.8 })}</g>`, sub: 'left:9mm;width:90mm;bottom:12mm;color:#fff', no: 'right:9mm;bottom:12mm;color:#fff', sh: [[.76, '#000', 0], [1, '#000', .85]] },
  t3: { l: () => `<g style="color:#10161b">${T('I AM', 9, 10, 152, 38, { s: 7.6 })}${T('A GOD', 9, 55, 152, 66, { s: 7.6 })}</g>`, sub: 'left:9mm;width:44mm;bottom:12mm;color:#10161b', no: 'right:9mm;bottom:12mm;color:#10161b' },
  t4: { l: () => `<g style="color:#17110c">${T('NEW', 9, 10, 152, 58, { s: 9.4 })}${T('SLAVES', 9, 77, 152, 100, { s: 9.4 })}</g>`, sub: 'left:9mm;width:50mm;bottom:12mm;color:#17110c', no: 'right:9mm;bottom:12mm;color:#17110c' },
  t5: { l: () => `<g style="color:#ffdca6">${T('HOLD MY', 9, 10, 152, 26, { s: 4.6 })}${T('LIQUOR', 9, 42, 152, 25, { s: 4.6 })}</g>`, sub: 'left:9mm;width:84mm;bottom:12mm;color:#ffe6c0', no: 'right:9mm;bottom:12mm;color:#ffe6c0', sh: [[0, '#0b0402', .6], [.3, '#0b0402', 0], [.72, '#0b0402', 0], [1, '#0b0402', .8]] },
  t6: { l: () => `<g style="color:#fff3ec">${T('I’M IN IT', 9, 148, 152, 60, { s: 6.4 })}</g>`, sub: 'left:9mm;width:90mm;bottom:11mm;color:#fff0e8', no: 'right:9mm;bottom:11mm;color:#fff0e8', sh: [[.8, '#1a0000', 0], [1, '#1a0000', .8]] },
  t7: { l: () => `<g style="color:#8f0a0f">${T('BLOOD ON', 9, 9, 152, 72, { s: 6.2 })}${T('THE LEAVES', 9, 88, 152, 78, { s: 5.2 })}</g>`, sub: 'left:9mm;width:82mm;bottom:12mm;color:#14100e', no: 'right:9mm;bottom:12mm;color:#14100e', sh: [[.76, '#d9d4ce', 0], [.88, '#d9d4ce', .78], [1, '#d9d4ce', .92]] },
  t8: { l: () => `<g style="color:#c6dcff">${T('GUILT', 9, 10, 108, 58, { s: 5.6 })}${T('TRIP', 9, 75, 70, 46, { s: 5.6 })}</g>`, sub: 'left:9mm;width:80mm;bottom:12mm;color:#dbe9ff', no: 'right:9mm;bottom:12mm;color:#dbe9ff' },
  t9: { l: () => `<g style="color:#ffd9cc">${T('SEND', 9, 10, 47, 108, { s: 3.7 })}${T('IT', 114, 10, 15, 108, { s: 3.7 })}${T('UP', 135, 10, 26, 108, { s: 3.7 })}</g>`, sub: 'left:9mm;width:80mm;bottom:12mm;color:#ffe2d8', no: 'right:9mm;bottom:12mm;color:#ffe2d8' },
  t10: { l: () => `<g style="color:#3a1608">${T('BOUND', 9, 10, 116, 124, { s: 6.6 })}${T('2', 133, 10, 28, 124, { s: 6.6 })}</g>`, sub: 'left:9mm;width:76mm;bottom:12mm;color:#fff0de', no: 'right:9mm;bottom:12mm;color:#fff0de', sh: [[.76, '#2b1206', 0], [1, '#2b1206', .6]] },
};
function opener(t) { const o = OPEN[t.id]; add(photo(t.id, o.l(), { under: o.sh ? shade('os' + t.n, o.sh) : '' }) + at(o.sub + ';font-size:19pt;line-height:1.04;text-wrap:balance', t.ru, 'dis') + at(o.no + ';font-size:19pt;line-height:1.04;text-align:right', t.n, 'dis'), { id: t.id, name: `${pad(t.n)} ${t.title}`, lv: 2, style: '--paper:#000;' }); }
const TAIL = { t5: ['t5', 152, { y: 0 }, .55], t8: ['t8', 150, { y: 0 }, .55], t7: ['t7', 118, { x: -20, y: -58, w: 214 }, .5], t10: ['m5b', 62, { y: 0 }, .28] };
const DET = { t1: ['#ffe9cf', 0], t2: ['#fff', 0], t3: ['#10161b', 0], t4: ['#17110c', 1], t5: ['#ffe2b8', 0], t6: ['#fff3ec', 1], t7: ['#fff4ea', 0], t8: ['#e2edff', 0], t9: ['#ffe2d8', 0], t10: ['#fff0de', 0] };
function detail(t) { const [c, topp] = DET[t.id]; const dk = !['t3', 't4'].includes(t.id), nar = t.id === 't4', col = t.id === 't1'; return add(img(t.id + 'b') + `<svg class="full" viewBox="0 0 170 240">${dk ? shade('ds' + t.n, topp ? [[0, '#0a0201', .7], [.42, '#0a0201', 0]] : [[.52, '#0a0201', 0], [1, '#0a0201', .72]]) : ''}</svg>` + at(nar ? `left:9mm;width:43mm;top:12mm;font-size:21.5pt;line-height:1.04;color:${c}` : `left:12mm;${col ? 'width:76mm' : 'right:20mm'};${topp ? 'top:14mm' : 'bottom:13mm'};font-size:27pt;line-height:1.03;color:${c};text-wrap:balance`, t.vibe, 'dis'), { style: '--paper:#000;' }); }
const facts = t => `<dl class="facts"><div><dt>Время</dt><dd>${t.dur}</dd></div><div><dt>Приём</dt><dd>${t.dev}</dd></div><div><dt>В кадре</dt><dd>${t.who}</dd></div></dl>`;

function wholeOpener() {
  const w = 34, h = 48; let s = ''; const cells = TR.map((t, i) => { const c = i % 5, r = Math.floor(i / 5); return `<a href="#pg-${t.id}"><div style="position:absolute;left:${c * w}mm;top:${72 + r * 60}mm;width:${w}mm;height:${h}mm;background:url(${IMG(t.id)}) ${['50% 46%', '50% 50%', '50% 46%', '52% 88%', '50% 62%', '50% 50%', '52% 62%', '46% 56%', '50% 60%', '50% 84%'][i]} / ${[60, 60, 82, 78, 60, 34, 52, 66, 60, 62][i]}mm auto"></div><div class="uis" style="position:absolute;left:${c * w + 2.4}mm;top:${72 + r * 60 + h + 2}mm;font-weight:600;font-size:7.4pt">${t.title}</div></a>`; }).join('');
  add(`<svg class="full" viewBox="0 0 170 240" style="color:var(--ink)">${TALL.block('ЦЕЛОЕ', 12, 12, 146, 50, { s: 8 })}</svg>${cells}` + at('left:12mm;right:26mm;bottom:14mm', `<div class="dis" style="font-size:27pt;line-height:1.02">Десять предметов, один человек</div><div class="ui" style="margin-top:2.6mm;max-width:112mm">Стена, взгляд, алтарь, цепь, стакан, коридор, дерево, дорога, дверь, кольца. Ни одного лица, но это портрет.</div>`), { id: 'whole', name: 'Целое. Человек внутри машины', style: pal('whole') });
}
function motifs() {
  const M = [['Внимание должно принадлежать ему', 'Входит так, будто прежние правила отменены', 'Желание и исполнение слиты в одно'], ['Право на собственное тело и образ', '', 'Уверенность нужно подзаряжать без остановки'], ['Ценность, которую никто не вправе оценивать', 'Показ мод с чужим условием', 'Круассаны нужны быстрее'], ['Одежда, контракты, тюрьма: способы владеть человеком', 'Магазин: подозрение или приветствие', ''], ['Близость как способ вернуть власть', 'Возвращение к бывшей', 'Оправдание возникает раньше правды'], ['Чужое тело как знак статуса', 'Выключенные телефоны, мир остаётся снаружи', 'Всё новая стимуляция'], ['Денежные обязательства вместо любви', '', 'Последствия не ждут и не слушаются'], ['', 'Признание так и не впускают', 'Шутка успевает раньше чувства'], ['Автомобиль как пропуск', 'Клуб: теперь решает он', 'Ещё одна вспышка, чтобы не помнить'], ['Связь вместо присвоения', '', 'Дожить вместе до следующего праздника']];
  add(at('left:12mm;top:10mm;width:140mm;font-size:32pt;line-height:.98', 'Три мотива, десять песен', 'dis') + at('left:12mm;right:12mm;top:34mm', `<div class="mt"><div class="h"></div><div class="h">Владение</div><div class="h">Доступ</div><div class="h">Без отсрочки</div>${M.map((r, i) => `<div class="t">${TR[i].title}</div>` + r.map(c => c ? `<div>${c}</div>` : '<div class="e"></div>').join('')).join('')}</div>`) + at('left:12mm;right:12mm;bottom:9mm;opacity:.8', 'Точка означает, что мотив в песне не звучит в полную силу. Так видно, где меняется герой: в последней строке присвоение уступает место связи, а немедленность — ожиданию.', 'uis'), { id: 'motifs', name: 'Три мотива, десять песен', lv: 2, style: pal('whole') });
}
function voicePage() { add(at('left:12mm;top:10mm;width:140mm;font-size:32pt;line-height:.98', 'Что делает голос', 'dis') + at('left:12mm;top:29mm', D.voice()) + at('left:12mm;right:12mm;bottom:9mm;opacity:.8', 'Каждая линия нарисована по поведению голоса в песне, а не измерена по записи. Последнюю он впервые ведёт не один.', 'uis'), { id: 'voice', name: 'Что делает голос', lv: 2, style: pal('whole') }); }
function coda() {
  add(img('open') + `<svg class="full" viewBox="0 0 170 240">${shade('cd', [[0, '#0b0706', .82], [.42, '#0b0706', .1], [.62, '#0b0706', .1], [1, '#0b0706', .88]])}</svg>` + at('left:14mm;right:18mm;top:13mm;color:#f6e8d9;font:400 11.2pt/1.5 Literata', `Когда в «On Sight» вступает хор, слышно пространство, в котором герой пока не способен жить. Когда заканчивается «Hold My Liquor», гитара удерживает чувство, от которого он пытается увернуться. Когда в «Bound 2» раскрывается соул, становится ясно, как долго альбом обходил потребность, которую невозможно утолить демонстрацией силы.`)
    + at('left:14mm;right:14mm;bottom:13mm;color:#fff2e4;font-size:25pt;line-height:1.05', `К последним минутам человек внутри машины всё ещё тщеславен, груб и противоречив. Но его голос уже допускает простую вещь: другой человек может быть нужен ему сильнее, чем очередное доказательство собственного величия.`, 'dis'), { id: 'coda', name: 'Кода', style: '--paper:#0b0706;' });
}
function sources(F) {
  add(at('left:12mm;top:10mm;font-size:32pt;line-height:1', 'Источники', 'dis') + at('left:12mm;right:12mm;top:28mm', F.order.map(k => `<div class="src"><span class="sn">${F.num[k]}</span><span>${SOURCES[k][0]}<span class="su">${SOURCES[k][1]}</span></span></div>`).join(''), 'srcs')
    + at('left:12mm;right:40mm;bottom:12mm', 'Текст — литературная редакция авторского разбора. Все изображения построены и отрендерены в 3D специально для этой книги; фотографий и чужих обложек здесь нет. Заголовки набраны собственным шрифтом издания, текст — Literata, цитаты — Noto Serif Display, подписи — Onest.', 'uis'), { id: 'sources', name: 'Источники', style: pal('sources') });
}
function back() { add(img('back'), { name: 'Оборот' }); }

/* ---------------------------------------------------------------- */
async function build() {
  await document.fonts.ready; await Promise.all(['400 10pt Literata', 'italic 400 10pt Literata', '600 10pt Literata', 'italic 600 10pt Literata', '400 15pt "Literata Lead"', 'italic 400 15pt "Literata Lead"', 'italic 400 20pt "Noto D"', '300 20pt "Noto D"', 'italic 300 20pt "Noto D"', '400 8pt Onest', '500 8pt Onest', '600 8pt Onest', '700 8pt Onest'].map(f => document.fonts.load(f, 'АБВ abc')));
  const order = [], num = {}, as = k => { if (!(k in num)) { order.push(k); num[k] = order.length; } return num[k]; };
  ['prologue', 'context', 'sound'].forEach(i => document.querySelectorAll(`#src section[data-flow="${i}"] sup[data-s]`).forEach(s => s.textContent = as(s.dataset.s))); ['sweet', 'chief', 'mem', 'tour'].forEach(as);
  [...TR.map(t => t.id), 'whole', 'limit'].forEach(i => document.querySelectorAll(`#src section[data-flow="${i}"] sup[data-s]`).forEach(s => s.textContent = as(s.dataset.s)));
  cover(); epigraph(); contents(); prologueOpener(); { const p = flow({ id: 'prologue', head: 'Пролог' }); tail(p[p.length - 1], 'cables', 62, { x: -34, y: 62, w: 238 }, .35); }
  contextOpener(); flow({ id: 'context', head: 'Контекст' }); chronicle(); consolePage(); soundOpener(); flow({ id: 'sound', head: 'Звук' }); packaging(); score(); ages(); crown(); stage();
  CH.forEach((c, i) => { chapter(c, i); c.t.forEach(n => { const t = TR[n - 1]; opener(t); const ps = flow({ id: t.id, head: t.title, low: 47, top: facts(t) }); const d = detail(t); ps[0].after(d); const z = TAIL[t.id]; if (z) tail(ps[ps.length - 1], ...z); if (t.id === 't9' && ps.length > 2) tail(ps[ps.length - 2], 't9', 112, { y: 4 }, .42); }); });
  wholeOpener(); flow({ id: 'whole', head: 'Целое' }); motifs(); voicePage(); flow({ id: 'limit', head: 'Предел', low: 62, anchor: 'limit', name: 'Предел. Выразительность и правота', top: `<svg class="full" viewBox="0 0 170 240" style="color:var(--acc);pointer-events:none">${TALL.block('ПРЕДЕЛ', 12, 20, 146, 34, { s: 5.6 })}</svg>` }); coda(); sources({ order, num }); back();
  document.querySelectorAll('sup.fnx[data-s]').forEach(s => { s.textContent = num[s.dataset.s]; });
  const P = [...document.querySelectorAll('.page')], A = {}; P.forEach((p, i) => { const f = $('.folio', p); if (f) f.textContent = i + 1; if (p.dataset.anchor && !(p.dataset.anchor in A)) A[p.dataset.anchor] = i + 1; });
  document.querySelectorAll('[data-ref]').forEach(r => r.textContent = A[r.dataset.ref] || '');
  window.__outline = P.map((p, i) => p.dataset.name ? [p.dataset.name, i, +p.dataset.lv] : null).filter(Boolean); window.__pages = P.length;
  await Promise.all([...document.images].map(i => i.decode().catch(() => {}))); window.__done = true;
}
window.addEventListener('load', () => build().catch(e => { window.__err = String(e.stack || e); window.__done = true; }));
