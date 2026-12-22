import { bakeAscii } from './ascii';
import { CURSORS, type CursorId } from './art/cursors';
import { toDataUrl } from './IconSheet';

/** CSS pixels per art pixel. */
const SCALE = 2;
const cache = new Map<CursorId, string>();

/** A pixel-art cursor as a CSS `cursor` value, with a system cursor behind it. */
export function cursorStyle(id: CursorId): string {
  let style = cache.get(id);
  if (!style) {
    const art = CURSORS[id];
    const url = toDataUrl(bakeAscii(art, 1), SCALE);
    style = `url(${url}) ${(art.hot[0] + 1) * SCALE} ${(art.hot[1] + 1) * SCALE}, ${id === 'denied' ? 'not-allowed' : 'default'}`;
    cache.set(id, style);
  }
  return style;
}
