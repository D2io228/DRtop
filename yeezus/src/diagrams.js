/* Diagrams of the literary device behind every song, plus book-level charts. Units: millimetres. */
const DUR = [156, 188, 231, 256, 326, 234, 360, 243, 178, 229], TOTAL = DUR.reduce((a, b) => a + b, 0);
const D = {};
const r2 = v => Math.round(v * 100) / 100;
function rng(seed) { let s = seed >>> 0; const f = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; return f; }
/* text helper: f 'o' Onest, 'n' Noto Display, 'l' Literata */
const X = (x, y, s, o = {}) => { const fam = { o: 'Onest', n: 'Noto D', l: 'Literata' }[o.f || 'o']; return `<text x="${r2(x)}" y="${r2(y)}" font-family="${fam}" font-size="${o.s || 3.1}" font-weight="${o.w || (o.f === 'n' ? 300 : 500)}" ${o.i ? 'font-style="italic"' : ''} fill="${o.c || 'var(--ink)'}" ${o.a ? `text-anchor="${o.a}"` : ''} ${o.op ? `opacity="${o.op}"` : ''} ${o.tr ? `transform="${o.tr}"` : ''} ${o.ls ? `letter-spacing="${o.ls}"` : ''}>${s}</text>`; };
const LN = (x1, y1, x2, y2, o = {}) => `<line x1="${r2(x1)}" y1="${r2(y1)}" x2="${r2(x2)}" y2="${r2(y2)}" stroke="${o.c || 'var(--ink)'}" stroke-width="${o.w || .3}" ${o.d ? `stroke-dasharray="${o.d}"` : ''} ${o.op ? `opacity="${o.op}"` : ''} stroke-linecap="${o.cap || 'butt'}"/>`;
const PT = (d, o = {}) => `<path d="${d}" fill="${o.fill || 'none'}" stroke="${o.fill && !o.c ? 'none' : (o.c || 'var(--ink)')}" stroke-width="${o.w || .4}" ${o.d ? `stroke-dasharray="${o.d}"` : ''} ${o.op ? `opacity="${o.op}"` : ''} stroke-linejoin="round" stroke-linecap="${o.cap || 'round'}"/>`;
const CR = (x, y, r, o = {}) => `<circle cx="${r2(x)}" cy="${r2(y)}" r="${r2(r)}" fill="${o.fill || 'none'}" ${o.c ? `stroke="${o.c}" stroke-width="${o.w || .4}"` : ''} ${o.d ? `stroke-dasharray="${o.d}"` : ''} ${o.op ? `opacity="${o.op}"` : ''}/>`;
const poly = p => 'M' + p.map(q => r2(q[0]) + ' ' + r2(q[1])).join('L');
const FW = 136;                       // figure width: text column plus the rail
const wrap = (h, s, w = FW) => `<svg viewBox="0 0 ${w} ${h}" style="width:${w}mm;height:${h}mm;display:block;overflow:visible">${s}</svg>`;
const fig = (title, svg, cap) => `<div class="ft">${title}</div>${svg}${cap ? `<div class="fc">${cap}</div>` : ''}`;
function tapeStrip(x, y, w, h, seed, c = 'var(--tape)') { const R = rng(seed), p = []; for (let i = 0; i <= 6; i++) p.push([x + (R() - .5) * 1.6, y + h * i / 6]); for (let i = 6; i >= 0; i--) p.push([x + w + (R() - .5) * 1.6, y + h * i / 6 - .5]); return `<path d="${poly(p)}Z" fill="${c}"/>`; }

/* 1. the distance between wanting and having */
D.d1 = () => { let s = ''; const cx = 78, ys = [8, 17, 26, 42, 58, 67, 76];
  ys.forEach((y, i) => { if (i === 3) { s += LN(cx - 47, y, cx + 47, y, { c: 'var(--acc)', w: .9 }) + CR(cx - 47, y, 2.6, { c: 'var(--acc)', w: .9, fill: 'var(--paper)' }) + CR(cx + 47, y, 3, { fill: 'var(--acc)' }) + X(cx - 47, y - 5.4, 'желание', { a: 'middle', c: 'var(--acc)', s: 3.3 }) + X(cx + 47, y - 5.4, 'потребность', { a: 'middle', c: 'var(--acc)', s: 3.3 }) + X(cx, y - 2.6, 'не одно и то же', { f: 'n', i: 1, a: 'middle', s: 6.4, w: 400, c: 'var(--acc)' }); }
    else s += CR(cx, y, 3.1, { fill: 'var(--ink)' }) + CR(cx, y, 4.3, { c: 'var(--ink)', w: .45 }); });
  s += X(cx + 8, 9, 'хочу = получил', { s: 3.3 }) + X(0, 9, 'начало песни', { op: .75 }) + X(0, 43, 'хор', { c: 'var(--acc)' }) + X(0, 77, 'возвращение') + LN(17.5, 12, 17.5, 73, { w: .3, op: .5, d: '.2 1.6', cap: 'round' });
  return fig('Расстояние между «хочу» и «получил»', wrap(82, s), 'Песня держит это расстояние на нуле. Только хор ненадолго его возвращает.'); };

/* 2. the double trap: an escalating spiral */
D.d2 = () => { let s = ''; const cx = 68, cy = 43, N = 460, T = 3.55; const P = t => { const a = -Math.PI / 2 + t * T * 2 * Math.PI, r = 3 + t * 33; return [cx + Math.cos(a) * r * 1.1, cy + Math.sin(a) * r]; };
  for (let i = 0; i < N; i++) { const t = i / N, a = P(t), b = P((i + 1.6) / N); s += LN(a[0], a[1], b[0], b[1], { w: .35 + t * t * 4.6, c: 'var(--acc)', cap: 'butt' }); }
  const lab = (t, x, y, a, h, l) => { const p = P(t); const ex = a === 'l' ? 12 : x - 1.5; return LN(p[0], p[1], ex, y - 1, { w: .28 }) + CR(p[0], p[1], 1.6, { fill: 'var(--paper)', c: 'var(--ink)', w: .5 }) + X(x, y, h, { s: 3, op: .8 }) + l.split('|').map((q, j) => X(x, y + 6 + j * 6, q, { f: 'n', i: 1, w: 400, s: 7 })).join(''); };
  s += X(cx, cy + 1.1, 'взгляд', { a: 'middle', s: 2.9 }) + lab(.739, 0, 76, 'l', 'Публика', 'опасен') + lab(.810, 0, 10, 'l', 'Герой', 'станет|опаснее') + lab(.880, 112, 10, 'r', 'Публика', 'чрезмерен') + lab(.951, 112, 76, 'r', 'Герой', 'увеличит|масштаб');
  return fig('Двойная ловушка', wrap(90, s), 'Каждый ответ на чужой взгляд делает петлю толще. Выйти из неё, нарушая ожидания, нельзя.'); };

/* 3. bathos */
D.d3 = () => { let s = ''; const xs = [0, 34, 44, 50, 53.5, 56, 62, 80, 108, 136]; const top = 13, bot = 70;
  s += PT(`M0 ${top}C20 ${top - 3} 34 ${top - 3} 44 ${top + 1}C50 ${top + 4} 51 ${top + 14} 52.5 ${top + 30}C54 ${bot - 14} 55 ${bot - 1} 60 ${bot}C66 ${bot + 1.5} 70 ${bot - 3} 76 ${bot - 1}C84 ${bot + 2} 96 ${bot} 136 ${bot}`, { c: 'var(--acc)', w: 1.5 });
  [0, 1, 2, 3].forEach(i => s += LN(0, top + i * 19, 136, top + i * 19, { w: .2, op: .28 }));
  s += X(0, top - 6.5, 'объявить себя богом', { f: 'n', i: 1, w: 400, s: 8 }) + X(63, 34, 'батос', { f: 'n', i: 1, w: 400, s: 12, c: 'var(--acc)' }) + X(63.6, 40.4, 'падение из высокого регистра в низкий', { s: 3 });
  s += X(62, bot - 5, 'массаж', { s: 3.4 }) + X(79, bot - 5, 'автомобиль', { s: 3.4 }) + X(136, bot - 5, 'круассаны', { a: 'end', f: 'n', i: 1, w: 400, s: 8 }) + X(136, top - 2, 'высокий регистр', { a: 'end', s: 2.8, op: .7 }) + X(0, bot + 4.6, 'бытовой регистр', { s: 2.8, op: .7 });
  return fig('Высота регистра', wrap(76, s)); };

/* 4. renaming, with tape over the old word */
D.d4 = () => { let s = ''; const rows = [['успех', 'зависимость'], ['свободный выбор', 'поведение по проекту рынка'], ['контракт', 'потеря самостоятельности'], ['тюрьма', 'источник прибыли']], w = [25, 59, 37, 28];
  rows.forEach(([a, b], i) => { const y = 9 + i * 30; s += LN(0, y + 16, 136, y + 16, { w: .2, op: .35 }) + X(0, y, a, { w: 600, s: 6.6 }) + tapeStrip(-1.8, y - 2.55, w[i], 1.5, 7 + i) + X(0, y + 10.6, b, { f: 'n', i: 1, w: 400, s: 9.6, c: 'var(--acc)' }); });
  return fig('Словарь переименований', wrap(116, s), 'Песня не спорит с фактами. Она меняет им имена.'); };

/* 5. one groove of sound */
D.d5 = () => { let s = ''; const o = 34, z = 58, st = 15.5; s += `<rect x="${o - 5.4}" y="0" width="10.8" height="54" fill="var(--acc)" opacity=".26" rx="5.4"/><rect x="${z - 7.6}" y="0" width="15.2" height="54" fill="var(--acc)" opacity=".16" rx="5.4"/>`;
  [['c', 'm', 'a'], ['s', 'f', 'a'], ['R', 'v', 'er']].forEach(([a, b, c], i) => { const y = 14.5 + i * st; s += X(o - 4.4, y, a, { f: 'n', i: 1, w: 400, s: 15, a: 'end' }) + X(o, y, 'o', { f: 'n', i: 1, w: 400, s: 15, a: 'middle', c: 'var(--acc)' }) + X((o + z) / 2 - 1.2, y, b, { f: 'n', i: 1, w: 400, s: 15, a: 'middle' }) + X(z, y, c, { f: 'n', i: 1, w: 400, s: 15, a: 'middle', c: 'var(--acc)' }); });
  s += X(o, 60, 'одна гласная', { a: 'middle', s: 2.8 }) + X(z + 1, 64.5, 'похожее окончание', { a: 'middle', s: 2.8 });
  s += X(86, 21, 'soul', { f: 'n', i: 1, w: 400, s: 15, c: 'var(--acc)' }) + X(108.5, 21, 'mates', { f: 'n', i: 1, w: 400, s: 15, op: .42 }) + LN(107.5, 17, 136, 17, { w: .6 }) + X(86, 40, 'soul', { f: 'n', i: 1, w: 400, s: 15, c: 'var(--acc)' }) + X(108.5, 40, 'less', { f: 'n', i: 1, w: 400, s: 15 }) + X(86, 49, 'родство душ становится бездушием', { s: 2.8 }) + X(86, 53, 'заменой одного слога', { s: 2.8 });
  return fig('Одна звуковая колея', wrap(67, s)); };

/* 6. desire that never lands */
D.d6 = () => { let s = ''; const p = [[0, 58]]; let y = 58, x = 0; const n = 9; for (let i = 0; i < n; i++) { const up = 11 + i * .55, dn = 6.2; x += 9.6; y -= up; p.push([x, y]); x += 4.4; y += dn; p.push([x, y]); } p.push([134, y - 9]);
  const k = 52 / (58 - Math.min(...p.map(q => q[1]))); const q = p.map(([a, b]) => [a, 58 - (58 - b) * k]); s += PT(poly(q), { c: 'var(--acc)', w: 1.3 });
  q.forEach(([a, b], i) => { if (i % 2 === 0 && i > 0 && i < q.length - 1) s += CR(a, b, 1.1, { fill: 'var(--ink)' }) + LN(a, b + 2, a, 62, { w: .2, d: '.2 1.4', cap: 'round', op: .7 }); });
  s += LN(0, 63, 136, 63, { w: .35, d: '2 1.6' }) + X(0, 68.5, 'покой: до него линия не опускается ни разу', { s: 3 }) + X(0, 10, 'каждая разрядка', { s: 3.1 }) + X(0, 14.6, 'начинается выше предыдущей', { s: 3.1 });
  return fig('Желание без разрядки', wrap(70, s)); };

/* 7. incommensurable */
D.d7 = () => { let s = `<clipPath id="c7"><rect x="-22" y="0" width="176" height="104"/></clipPath><g clip-path="url(#c7)">` + CR(101, 72, 68, { fill: 'var(--acc)' }) + '</g>'; const c = '#fff6ee';
  s += X(96, 38, 'историческая боль', { a: 'middle', f: 'n', i: 1, w: 400, s: 11.5, c }) + X(96, 47, '«Strange Fruit»', { a: 'middle', s: 3.4, c }) + X(96, 52.4, 'стихи Миропола — 1937', { a: 'middle', s: 3, c }) + X(96, 57, 'Билли Холидей — 1939', { a: 'middle', s: 3, c }) + X(96, 61.6, 'Нина Симон — 1965', { a: 'middle', s: 3, c });
  s += CR(6, 88, 1.25, { fill: 'var(--ink)' }) + LN(6, 85.4, 6, 74.5, { w: .3 }) + X(-1, 62, 'частная', { f: 'n', i: 1, w: 400, s: 6 }) + X(-1, 68, 'катастрофа', { f: 'n', i: 1, w: 400, s: 6 }) + X(-1, 72.4, 'героя', { f: 'n', i: 1, w: 400, s: 6, op: 0.0001 });
  return fig('Несоразмерность', wrap(104, s), 'В песне они звучат одновременно, но от этого не становятся равными. Размеры на схеме условны.'); };

/* 8. everything orbits the thing he does not say */
D.d8 = () => { let s = ''; const cx = 68, cy = 45; [[24, 13], [43, 25], [63, 39]].forEach(([a, b], i) => s += `<ellipse cx="${cx}" cy="${cy}" rx="${a}" ry="${b}" fill="none" stroke="var(--ink)" stroke-width=".3" opacity="${.75 - i * .14}" transform="rotate(-8 ${cx} ${cy})"/>`);
  const on = (a, b, t) => { const q = t * Math.PI / 180, x = Math.cos(q) * a, y = Math.sin(q) * b, w = -8 * Math.PI / 180; return [cx + x * Math.cos(w) - y * Math.sin(w), cy + x * Math.sin(w) + y * Math.cos(w)]; };
  [[24, 13, 205, 'Leos', 1], [43, 25, 330, 'trios', 1], [43, 25, 118, 'Rio', 1], [63, 39, 222, 'шутка', 0], [63, 39, 20, 'отсылка', 0], [63, 39, 98, 'Auto-Tune', 0]].forEach(([a, b, t, w, L]) => { const [x, y] = on(a, b, t); const wd = w.length * (L ? 3.1 : 1.9) + 3; s += `<rect x="${r2(x - wd / 2)}" y="${r2(y - 4)}" width="${r2(wd)}" height="8" fill="var(--paper)"/>` + (L ? X(x, y + 2.4, w, { a: 'middle', f: 'n', i: 1, w: 400, s: 8.4, c: 'var(--acc)' }) : X(x, y + 1.1, w, { a: 'middle', s: 3.3 })); });
  s += CR(cx, cy, 8.6, { c: 'var(--acc2)', w: .5, d: '1.1 1.1', fill: 'var(--paper)' }) + CR(cx, cy, 1.2, { fill: 'var(--acc2)' });
  s += LN(cx + 6.2, cy + 6, 96, 82, { w: .3, c: 'var(--acc2)' }) + X(97.5, 85, 'несказанное:', { s: 3, c: 'var(--acc2)' }) + X(97.5, 90.6, 'ты мне нужен', { f: 'n', i: 1, w: 400, s: 7, c: 'var(--acc2)' });
  return fig('Всё вращается вокруг несказанного', wrap(93, s)); };

/* 9. who stands at the door */
D.d9 = () => { let s = ''; const it = [['I Am a God', 'показ мод', 'решают другие:', 'приходи, если откажешься', 'от остальных показов', 0], ['New Slaves', 'магазин', 'решает продавец:', 'он заранее знает,', 'кто ты и что купишь', 0], ['Send It Up', 'клуб', 'решает герой:', 'теперь дверь', 'держит он', 1]];
  it.forEach(([t, p, a, b, c, inn], i) => { const x = i * 48, w = 34, h = 45, y = 6; s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${inn ? 'var(--acc)' : 'none'}" stroke="var(--ink)" stroke-width=".45"/>`;
    s += inn ? `<path d="M${x} ${y}L${x + 11} ${y + 5}V${y + h + 4}L${x} ${y + h}Z" fill="var(--paper)" stroke="var(--ink)" stroke-width=".45"/>` + CR(x + 22.5, y + h - 11, 4.2, { fill: 'var(--ink)' }) : LN(x + w - 5, y + 21, x + w - 5, y + 27, { w: .9 }) + CR(x + w + 5.8, y + h - 4.2, 4.2, { fill: 'var(--acc)' });
    s += X(x, y + h + 11, p, { f: 'n', i: 1, w: 400, s: 8 }) + X(x, y + h + 16.6, t, { s: 2.9, op: .75 }) + X(x, y + h + 23, a, { s: 3, w: 600 }) + X(x, y + h + 27.2, b, { s: 3 }) + X(x, y + h + 31.4, c, { s: 3 }); });
  return fig('Кто стоит у двери', wrap(84, s), 'Точка — герой. Дважды он снаружи. На третий раз он внутри и сам решает, кого впустить.'); };

/* 10. three meanings of one word */
D.d10 = () => { let s = ''; const c = [[31, 27], [68, 27], [105, 27]], r = 23; const ring = (x, y, a0, a1) => { const q = a => [x + Math.cos(a) * r, y + Math.sin(a) * r]; const A = q(a0), B = q(a1); return `<path d="M${r2(A[0])} ${r2(A[1])}A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${r2(B[0])} ${r2(B[1])}" fill="none" stroke="var(--acc)" stroke-width="2.6"/><path d="M${r2(A[0])} ${r2(A[1])}A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${r2(B[0])} ${r2(B[1])}" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width=".5"/>`; };
  c.forEach(([x, y]) => s += CR(x, y, r, { c: 'var(--acc)', w: 2.6 }) + CR(x, y, r, { c: 'rgba(255,255,255,.45)', w: .5 })); const cut = (x, y, a) => { const q = [x + Math.cos(a) * r, y + Math.sin(a) * r]; return CR(q[0], q[1], 2.5, { fill: 'var(--paper)' }); };
  // over-under crossings make the rings interlock
  [[0, 1], [1, 2]].forEach(([i, j]) => { const d = c[j][0] - c[i][0], a = Math.acos(d / 2 / r); s += cut(c[i][0], 27, -a) + ring(c[j][0], 27, Math.PI + a - .16, Math.PI + a + .16) + cut(c[i][0], 27, a) + ring(c[i][0], 27, a - .16, a + .16); });
  [['предопре-', 'делённость', 31], ['связан-', 'ность', 68], ['ограни-', 'чение', 105]].forEach(([a, b, x], i) => { const dx = [-5, 0, 5][i]; s += X(x + dx, 26, a, { a: 'middle', f: 'n', i: 1, w: 400, s: 6.4 }) + X(x + dx, 32.4, b, { a: 'middle', f: 'n', i: 1, w: 400, s: 6.4 }); });
  s += LN(49.5, 52, 49.5, 58, { w: .3 }) + LN(86.5, 52, 86.5, 58, { w: .3 }) + LN(49.5, 58, 86.5, 58, { w: .3 }) + LN(68, 58, 68, 61, { w: .3 }) + X(68, 67.5, 'добровольная близость', { a: 'middle', f: 'n', i: 1, w: 400, s: 8, c: 'var(--acc)' });
  return fig('Три значения слова bound', wrap(70, s), 'Одно и то же слово называет судьбу, близость и несвободу. Песня не выбирает одно из трёх.'); };

/* subtraction: minutes and tracks */
D.min = () => { let s = ''; const k = 136 / 68.7; s += X(0, 6, 'My Beautiful Dark Twisted Fantasy', { f: 'n', i: 1, w: 400, s: 6.6 }) + X(136, 6, '13 треков, 68:42', { a: 'end', s: 3.2 });
  s += `<rect x="0" y="9.5" width="136" height="13" fill="var(--ink)" opacity=".22"/>`; s += X(0, 33.5, 'Yeezus', { f: 'n', i: 1, w: 400, s: 6.6 }) + X(136, 33.5, '10 треков, 40:01', { a: 'end', s: 3.2 }); let x = 0; DUR.forEach((d, i) => { const w = d / 60 * k; s += `<rect x="${r2(x)}" y="37" width="${r2(w - .5)}" height="13" fill="var(--acc)"/>`; if (w > 4) s += X(x + w / 2 - .25, 45, i + 1, { a: 'middle', s: 3, c: '#fff', w: 600 }); x += w; });
  s += `<rect x="${r2(x)}" y="37" width="${r2(136 - x)}" height="13" fill="none" stroke="var(--ink)" stroke-width=".3" stroke-dasharray="1.2 1.2" opacity=".7"/>` + X(x + 3, 45, 'на 28 минут короче', { s: 3.1 });
  s += X(0, 63, 'Было около 16 треков, осталось 10', { s: 3.2 }); for (let i = 0; i < 16; i++) { const y = 67; const xx = i * 8.55; s += i < 10 ? `<rect x="${r2(xx)}" y="${y}" width="6.9" height="6.9" fill="var(--acc)"/>` : `<rect x="${r2(xx)}" y="${y}" width="6.9" height="6.9" fill="none" stroke="var(--ink)" stroke-width=".35"/>` + LN(xx, y, xx + 6.9, y + 6.9, { w: .35 }); }
  return fig('Искусство вычитания', wrap(75, s)); };

/* the voice in ten songs: one row per track, the line drawn as the voice behaves */
D.voice = () => { const R = rng(9); let s = ''; const H = 18.6, W = 92, x0 = 0;
  const F = [u => (Math.floor(u * 46) % 2 ? -1 : 1) * 6, u => (Math.floor(u * 34) % 2 ? -1 : 1) * (3 + 3.2 * Math.abs(Math.sin(u * 19))), u => u < .34 || u > .8 ? Math.sin(u * 60) * .9 : Math.sin(u * 230) * 7 * Math.sin(Math.PI * (u - .34) / .46), u => u < .7 ? (Math.floor(u * 40) % 2 ? -1 : 1) * (2.6 + u * 4) : Math.sin(u * 34) * 3.6, u => Math.sin(u * 40 + Math.sin(u * 9) * 2.4) * 4.4 * (1 - u * .3) + Math.sin(u * 97) * .9, u => Math.sin(u * 150) * (1.6 + 4.6 * ((u * 5) % 1)), u => Math.sin(u * 190) * (.6 + 7.2 * Math.pow(u, 1.7)) + (R() - .5) * 1.6 * u, u => ((u * 9) % 1 < .62 ? Math.sin(u * 160) * 3.4 : 0) * (1 - u * .72), u => (Math.floor(u * 60) % 2 ? -1 : 1) * (u < .82 ? 4.4 : 4.4 * (1 - (u - .82) / .18)), u => Math.sin(u * 27) * 3.8];
  const N1 = ['завоёвывает', 'ведёт и убегает', 'кричит', 'обвиняет', 'оправдывается', 'хвастается', 'захлёбывается', 'отшучивается', 'требует', 'поёт вместе'], T = ['On Sight', 'Black Skinhead', 'I Am a God', 'New Slaves', 'Hold My Liquor', 'I’m in It', 'Blood on the Leaves', 'Guilt Trip', 'Send It Up', 'Bound 2'];
  for (let i = 0; i < 10; i++) { const y = 9 + i * H; const ln = (f, o) => { const p = []; for (let k = 0; k <= 520; k++) { const u = k / 520; p.push([x0 + u * W, y + f(u)]); } return PT(poly(p), o); };
    if (i === 9) s += ln(u => Math.sin(u * 27 + 1.1) * 3.8 * Math.min(1, u * 3), { c: '#c98a1e', w: .7 }) + ln(u => Math.sin(u * 27 + 2.2) * 3.8 * Math.min(1, u * 2), { c: '#c98a1e', w: .7 });
    s += ln(F[i], { c: 'var(--acc)', w: .75 }) + X(W + 6, y + .6, N1[i], { f: 'n', i: 1, w: 400, s: 7.2 }) + X(W + 6, y + 5.2, T[i], { s: 2.9, op: .78 }); }
  return wrap(192, s, 146); };

/* interpretive pressure profile, shared by the score and the contents strip */
function profile(i, u, R) { const j = a => (R() - .5) * a; return [() => (u > .42 && u < .56) ? [.2 + j(.08), 1] : [.82 + j(.3), 0], () => [.88 + .1 * Math.abs(Math.sin(u * 80)) + j(.06), 0], () => [R() < .07 ? 1 : .6 + j(.3), 0], () => u >= .71 ? [.28 + j(.08), 1] : [.53 + u * .22 + j(.16), 0], () => u < .14 ? [.28 + j(.08), 1] : u >= .7 ? [.6 + .1 * Math.sin(u * 60) + j(.1), 1] : [.53 + j(.18), 0], () => [.72 + .12 * Math.sin(u * 50) + j(.16), 0], () => u < .17 ? [.26 + j(.1), 1] : [.88 + j(.22), 0], () => u >= .8 ? [.34 + j(.08), 1] : [.44 + .08 * Math.sin(u * 90) + j(.12), 0], () => u >= .86 ? [.48 + j(.1), 1] : [.86 + j(.18), 0], () => [.48 + .08 * Math.sin(u * 40) + j(.12), 1]][i](); }
D.strip = (w, h, hard, soft) => { const R = rng(4001); let s = '', acc = 0; DUR.forEach((d, i) => { const x0 = acc / TOTAL * w, x1 = (acc + d) / TOTAL * w, n = Math.round((x1 - x0) / .62); for (let k = 0; k < n; k++) { const [v, t] = profile(i, (k + .5) / n, R), hh = Math.min(1, v) * h; s += `<rect x="${r2(x0 + (x1 - x0 - .7) * k / n)}" y="${r2(h - hh)}" width=".38" height="${r2(hh)}" fill="${t ? soft : hard}"/>`; } acc += d; }); return s; };
