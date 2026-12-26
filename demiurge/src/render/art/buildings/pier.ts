import type { RampId } from '../../../engine/config';
import { hash01 } from '../../../engine/Rng';
import type { Mason } from './Mason';
import { barrel, crate, pole, skull } from './props';
import { STYLES, type Site } from './styles';

const ELF = 1;
const DWARF = 2;
const ORC = 3;

/** What each people lays over the water, and what it stands on. */
const DECKS: ReadonlyArray<{ readonly top: RampId; readonly pile: RampId }> = [
  { top: 'plank', pile: 'timber' },
  { top: 'livingWood', pile: 'bark' },
  { top: 'masonry', pile: 'rock' },
  { top: 'driftwood', pile: 'bark' },
];

/** Left and right edge of the deck, and its first and last row. */
interface Deck {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
}

/** Boards across the pier, seen from above, on piles that stand in the water. */
function deck(m: Mason, race: number, { x0, x1, y0, y1 }: Deck, open: boolean): void {
  const { top } = DECKS[race];
  for (let y = y0; y <= y1; y++) {
    // Every board is three pixels deep, with a gap before the next one; its ends are not sawn to a line.
    const board = Math.floor((y - y0) / 3);
    const gap = (y - y0) % 3 === 2 && y < y1;
    const end = race === DWARF || gap ? 0 : race === ORC ? hash01(board, 3, m.seed) * 2.4 : hash01(board, 3, m.seed) * 1.5;
    const worn = hash01(board, 5, m.seed + 9);
    for (let x = x0 - Math.floor(end); x <= x1 + Math.floor((end * 7) % 2); x++) {
      let step = 3;
      if (race === DWARF) step = gap || (x + (board % 2) * 3) % 6 === 0 ? 2 : (y - y0) % 3 === 1 ? 4 : 3;
      else if (gap) step = 0;
      else step = (y - y0) % 3 === 1 ? (worn > 0.7 ? 3 : 4) : worn < 0.25 ? 2 : 3;
      if (!gap && x >= x1) step -= 1;
      m.dot(x, y, top, Math.max(0, step));
    }
  }
  // Its south edge is seen from the front.
  if (open) {
    for (let x = x0; x <= x1; x++) {
      m.dot(x, y0 - 1, top, 0);
      m.dot(x, y0, top, 4);
    }
  }
  m.level(x0, y0 + 1, x1 - x0 + 1, y1 - y0);
}

/** Posts along both sides of the jetty: boats are tied to them, and the last ones are the tallest. */
function posts(m: Mason, race: number, { x0, x1, y0, y1 }: Deck, tall: number): void {
  const { pile } = DECKS[race];
  for (let y = y0; y <= y1; y += 5) {
    for (const x of [x0 - 1, x1 + 1]) {
      const high = y === tall ? 5 : 3;
      m.rect(x, y - 2, 1, high, pile, x < x0 ? 2 : 1);
      m.dot(x, y - 2 + high, pile, 4);
      m.dot(x, y - 3 + high, 'linen', 3);
      // The sea washes around its foot.
      m.dot(x, y - 3, 'foam', 1);
    }
  }
}

/** A crane with a net full of fish. */
function crane(m: Mason, x: number, y: number, wood: RampId, high: number): void {
  pole(m, x, y, high, wood);
  m.dot(x + 1, y, wood, 1);
  for (let k = 0; k < 5; k++) m.dot(x - 1 + k, y + high - 1 + (k >> 1), wood, k === 4 ? 2 : 4);
  m.dot(x + 1, y + high - 3, wood, 2);
  const rope = y + high - 1;
  for (let k = 0; k < 4; k++) m.dot(x + 4, rope - k, 'linen', 2);
  m.rect(x + 3, rope - 7, 3, 3, 'scaleBlue', 3);
  m.dot(x + 3, rope - 5, 'foam', 4);
  m.dot(x + 5, rope - 7, 'scaleBlue', 1);
  m.dot(x + 4, rope - 6, 'linen', 2);
}

/** A net hung to dry between two poles, with a few fish. */
function rack(m: Mason, x: number, y: number, w: number, wood: RampId): void {
  pole(m, x, y, 7, wood);
  pole(m, x + w, y, 7, wood);
  m.rect(x, y + 6, w + 1, 1, wood, 3);
  for (let k = 1; k < w; k++) {
    const deep = 3 + (k === 1 || k === w - 1 ? 0 : 1);
    for (let d = 0; d < deep; d++) if ((k + d) % 2 === 0) m.dot(x + k, y + 5 - d, 'linen', d === 0 ? 4 : 3);
  }
  m.dot(x + 2, y + 4, 'scaleBlue', 4);
  m.dot(x + 2, y + 3, 'scaleBlue', 2);
}

function lantern(m: Mason, x: number, y: number, wood: RampId): void {
  pole(m, x, y, 6, wood);
  m.dot(x, y + 6, 'glow', 4);
  m.dot(x, y + 5, 'glow', 2);
  m.shines('lamp', x, y + 5, 1, 2);
}

/** A basket with today's catch. */
function basket(m: Mason, x: number, y: number): void {
  m.rect(x, y, 4, 2, 'thatch', 2);
  m.rect(x, y + 1, 4, 1, 'thatch', 3);
  m.rect(x, y + 2, 4, 1, 'scaleBlue', 3);
  m.dot(x + 1, y + 2, 'foam', 4);
  m.dot(x + 2, y + 3, 'scaleBlue', 4);
}

/**
 * A dock: the hut of the harbor master at the landward end, a deck on piles, and what fishermen
 * need. `south` = the pier runs toward the viewer.
 */
export function dock(c: Site, variant: number): void {
  const { m, race, look, cloth, seed } = c;
  const south = (variant & 2) !== 0;
  const { pile } = DECKS[race];
  const wood = race === ELF ? 'livingWood' : pile;
  const [x0, x1] = race === DWARF ? [7, 13] : [8, 13];
  // The hut stands on a broad deck at the end where the land is, and from there the jetty runs out.
  const foot = south ? 8 : 0;
  const jetty = south ? { x0, x1, y0: -3, y1: 8 } : { x0, x1, y0: 7, y1: 23 };
  if (south) deck(m, race, { x0: 1, x1: 14, y0: 7, y1: 15 }, true);
  deck(m, race, jetty, south);
  posts(m, race, jetty, south ? -3 : 22);
  if (!south) {
    deck(m, race, { x0: 1, x1: 14, y0: 0, y1: 8 }, false);
    if (look > 0) crane(m, 8, 13, wood, 10);
    barrel(m, 11, 17);
  }
  m.lift = foot;
  STYLES[race].shell(c, 0, 8, 6, 6);
  STYLES[race].door(c, 2, 3, 4);
  // The colors of the kingdom fly over the ridge.
  if (look > 0) {
    pole(m, 1, 10, 6, wood);
    for (let k = 0; k < 4; k++) for (let dy = 0; dy < 3 - (k >> 1); dy++) m.put(2 + k, 15 - dy, cloth, k === 0 ? 4 : 3 - (dy >> 1));
  }
  rack(m, 9, 3, 5, wood);
  m.lift = 0;
  if (south) {
    if (look > 0) crane(m, 13, 2, wood, 10);
    basket(m, 9, 1);
    if ((seed & 1) === 0) barrel(m, 10, 7);
    else crate(m, 9, 7);
    lantern(m, 8, -2, wood);
  } else {
    basket(m, 9, 0);
    if ((seed & 1) === 0) barrel(m, 13, 0);
    else crate(m, 13, 0);
    lantern(m, 13, 10, wood);
  }
  if (race === ORC) skull(m, 9, south ? 5 : 11);
}
