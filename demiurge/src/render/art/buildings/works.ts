import { hash01 } from '../../../engine/Rng';
import { ramp } from '../../Palette';
import type { Mason } from './Mason';
import { logPile, stones } from './props';

/** Height of one floor of a scaffold. */
const FLOOR = 6;

/** Poles, boards and a ladder in front of a house that is being made new. The house stays visible. */
export function scaffold(m: Mason): void {
  const { wide } = m;
  const high = Math.max(FLOOR * 2, Math.min(m.top() - 2, FLOOR * 3 + 1));
  const inner = wide > 10 ? [-2, (wide >> 1) - 1, wide + 1] : [-2, wide + 1];
  for (const x of inner) for (let y = -1; y < high; y++) m.dot(x, y, 'plank', x < wide / 2 ? 4 : 2);
  for (let y = FLOOR; y < high; y += FLOOR) {
    for (let x = -3; x < wide + 3; x++) {
      m.dot(x, y, 'plank', 4);
      if ((x + y) % 5 === 0) m.dot(x, y - 1, 'timber', 2);
    }
  }
  if (wide <= 10) return;
  const ladder = wide - 6;
  for (let y = -1; y < FLOOR * 2; y++) {
    m.dot(ladder, y, 'timber', 3);
    m.dot(ladder + 3, y, 'timber', 2);
    if (y % 2 === 0) for (let x = 1; x < 3; x++) m.dot(ladder + x, y, 'timber', 3);
  }
}

/** The marked plot: dug earth, pegs with a cord, and the first timber and stone. */
export function stakeOut(m: Mason): void {
  const { wide, deep, seed } = m;
  const soil = ramp('soil');
  for (let y = 0; y < deep - 1; y++) {
    for (let x = 0; x < wide; x++) {
      const edge = Math.min(x, wide - 1 - x, y, deep - 2 - y);
      const roll = hash01(x, y, seed + 13);
      if (edge < 1 ? roll < 0.55 : edge < 2 && roll < 0.2) continue;
      m.put(x, y, soil, edge < 2 ? 1 : roll < 0.14 ? 1 : roll > 0.86 ? 3 : 2);
    }
  }
  for (const y of [1, deep - 3]) for (let x = 1; x < wide - 1; x++) m.dot(x, y, 'linen', x % 3 === 0 ? 2 : 3);
  for (const x of [1, wide - 2]) for (let y = 1; y < deep - 2; y++) m.dot(x, y, 'linen', y % 3 === 0 ? 2 : 3);
  for (const x of [1, wide - 2]) {
    for (const y of [1, deep - 3]) {
      m.rect(x, y - 1, 1, 4, 'timber', 3);
      m.dot(x, y + 2, 'timber', 4);
    }
  }
  logPile(m, 4, 4, 2);
  stones(m, wide - 9, deep >> 1, 'masonry', 1);
}

/**
 * The finished picture taken apart again: walls up to a ragged edge, above it only the bare frame
 * of the roof, and a scaffold with a ladder around it.
 */
export function halfBuilt(m: Mason, roofed: boolean, open: boolean): void {
  const { wide, seed } = m;
  const top = m.top();
  const cut = Math.max(3, Math.round(top * (roofed ? 0.55 : 0.24)));
  for (const [x, y] of m.places()) {
    const edge = cut + Math.round((hash01(x >> 1, 3, seed) - 0.5) * 2.4);
    if (y < edge || !m.has(x, y)) continue;
    if (roofed && !open && (x % 4 === 0 || y === top - 3 || y === cut + 5)) m.dot(x, y, 'plank', x % 4 === 0 ? 3 : 4);
    else m.clear(x, y);
  }
  if (open) return;
  const high = roofed ? Math.min(top, cut + FLOOR + 2) : Math.max(FLOOR + 3, cut + 4);
  for (const x of [-2, (wide >> 1) - 1, wide + 1]) {
    for (let y = -1; y < high; y++) m.dot(x, y, 'timber', x < wide / 2 ? 3 : 2);
  }
  for (let y = FLOOR - 1; y < high; y += FLOOR) {
    for (let x = -3; x < wide + 3; x++) {
      m.dot(x, y, 'plank', 4);
      if ((x + y) % 5 === 0) m.dot(x, y - 1, 'plank', 2);
    }
  }
  const ladder = wide - 5;
  for (let y = -1; y < high - 1; y++) {
    m.dot(ladder, y, 'plank', 3);
    m.dot(ladder + 3, y, 'plank', 2);
    if (y % 2 === 0) m.rect(ladder + 1, y, 2, 1, 'plank', 4);
  }
}

/** Holes, soot and missing boards. */
export function wear(m: Mason): void {
  const { wide, seed } = m;
  const top = m.top();
  for (let k = 0; k < 3 + (wide >> 3); k++) {
    const cx = hash01(k, 1, seed + 29) * wide;
    const cy = top * (0.35 + hash01(k, 2, seed + 29) * 0.6);
    const r = 1.6 + hash01(k, 3, seed + 29) * 2;
    for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) {
      for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
        if (!m.has(x, y)) continue;
        const d = Math.hypot(x - cx, y - cy) - hash01(x, y, seed) * 1.2;
        if (d < r * 0.4) m.dot(x, y, 'night', 1);
        else if (d < r && hash01(x, y, 5) < 0.7) m.dot(x, y, 'ash', hash01(x, y, 5) < 0.4 ? 2 : 1);
      }
    }
  }
}

/** Stumps of walls, charred beams and rubble. */
export function ruin(m: Mason, stone: boolean): void {
  const { wide, seed } = m;
  for (const [x, y] of m.places()) {
    if (!m.has(x, y)) continue;
    const wall = 2 + hash01(x >> 2, 1, seed + 41) * 7 + hash01(x, 2, seed) * 1.6;
    if (y > wall) m.clear(x, y);
    else if (hash01(x, y, seed + 43) < (stone ? 0.3 : 0.55)) m.dot(x, y, stone ? 'rock' : 'ash', hash01(x, y, 7) < 0.5 ? 1 : 0);
  }
  for (let k = 0; k < 2 + (wide >> 3); k++) {
    const x = hash01(k, 5, seed) * (wide - 5);
    const y = hash01(k, 6, seed) * 5;
    const lean = hash01(k, 7, seed) < 0.5 ? -1 : 1;
    if (stone) stones(m, x, y - 1, 'rock', 1);
    else for (let n = 0; n < 7; n++) m.dot(x + 2 + n * lean * 0.7, y + n, 'ash', n % 3 === 0 ? 2 : 0);
  }
  for (let k = 0; k < wide; k++) {
    const x = hash01(k, 8, seed) * wide;
    const y = hash01(k, 9, seed) * 6 - 2;
    m.dot(x, y, k % 3 === 0 ? 'masonry' : stone ? 'rock' : 'ash', 1 + (k % 3));
  }
}
