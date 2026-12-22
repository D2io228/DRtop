# Yeezus: власть, желание и человек внутри машины

Иллюстрированный разбор альбома Kanye West «Yeezus» (2013). Готовая книга: **`Yeezus.pdf`**, формат 170 × 240 мм.

## Как устроено
- `src/content.html` — текст. Сноски: `<sup data-s="…">`, место схемы: `<figure data-fig="…">`.
- `src/book.js` — план книги, страницы и движок вёрстки. `src/style.css` — типографика и палитры.
- `src/tall.js` — собственный шрифт заголовков, латиница и кириллица: буквы тянутся на любую высоту, толщина штриха не меняется.
- `src/diagrams.js` — схемы литературных приёмов и общие графики.
- `src/sources.js` — источники.
- `render/` — 3D-сцены для Blender/Cycles. `lib.py` — материалы, свет, камера; `head.py` — скульптурная голова; `s_masks.py`, `s_tracks1.py`, `s_tracks2.py`, `s_book.py` — сцены; `post.py` — цвет, зерно и контуры, по которым заголовок уходит за предмет.
- `assets/p/` — готовые кадры для вёрстки.

## Сборка
Только вёрстка (кадры уже лежат в `assets/p`):

```bash
cd tools && npm install && cd .. && node tools/build.js --pdf && python3 tools/finish.py
```

Превью страниц: `node tools/build.js --png 1-10` (файлы появятся в `build/png`).

Перерендерить сцену (нужен Python 3.13 с `bpy`, `numpy`, `scipy`, `scikit-image`):

```bash
python render/s_tracks1.py t3 --final && python render/s_tracks1.py t3 --final --mask && python render/post.py t3
```
