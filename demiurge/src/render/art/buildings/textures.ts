import { hash01 } from '../../../engine/Rng';
import type { Texture } from './Mason';

/** Surfaces of walls and roofs as steps of a ramp. All are made of hard pixels, no noise blur. */

export const plain: Texture = () => 2;

/** Standing boards. */
export const boards: Texture = (dx, dy, _w, _h, seed) => (dx % 3 === 2 ? 1 : hash01(dx, dy >> 1, seed) > 0.82 ? 3 : 2);

/** Stacked logs. */
export const logs: Texture = (dx, dy) => (dy % 3 === 0 ? 1 : dy % 3 === 2 ? 3 : dx % 7 === 3 ? 1 : 2);

/** Plaster between dark beams is drawn by the style; this is the plaster. */
export const plastered: Texture = (dx, dy, _w, _h, seed) => (hash01(dx, dy, seed + 5) > 0.86 ? 2 : 3);

/** Cut stones in courses of two. */
export const blocks: Texture = (dx, dy, _w, _h, seed) => {
  const course = dy >> 1;
  const joint = (dx + (course & 1) * 2) % 4 === 0;
  if (dy % 2 === 0 && hash01(dx >> 2, course, seed) > 0.3) return joint ? 1 : 2;
  return joint ? 1 : hash01((dx + (course & 1) * 2) >> 2, course, seed + 9) > 0.62 ? 4 : 3;
};

/** Larger, smoother stones for halls. */
export const ashlar: Texture = (dx, dy, _w, _h, seed) => {
  const course = Math.floor(dy / 3);
  const shift = (course & 1) * 3;
  if (dy % 3 === 0) return 1;
  if ((dx + shift) % 6 === 0) return 1;
  return hash01(Math.floor((dx + shift) / 6), course, seed + 3) > 0.55 ? 3 : 2;
};

/** Straw: vertical streaks and a ragged look. */
export const straw: Texture = (dx, dy, _w, h, seed) => {
  const streak = hash01(dx, (dy + (dx & 1)) >> 2, seed + 21);
  if (dy === h - 3) return 1;
  return streak > 0.72 ? 4 : streak < 0.22 ? 1 : streak > 0.45 ? 3 : 2;
};

/** Rows of rounded tiles. */
export const tiles: Texture = (dx, dy, _w, _h, seed) => {
  const row = dy >> 1;
  if (dy % 2 === 0) return (dx + (row & 1)) % 2 === 0 ? 1 : 2;
  return hash01((dx + (row & 1)) >> 1, row, seed + 13) > 0.7 ? 4 : 3;
};

/** Wooden shingles: broader and calmer than tiles. */
export const shingles: Texture = (dx, dy, _w, _h, seed) => {
  const row = Math.floor(dy / 3);
  if (dy % 3 === 0) return 1;
  if ((dx + (row & 1) * 2) % 4 === 0) return 1;
  return hash01((dx + (row & 1) * 2) >> 2, row, seed + 17) > 0.6 ? 3 : 2;
};

/** Hides sewn together: broad panels with a dark seam. */
export const hides: Texture = (dx, dy, w, _h, seed) => {
  const panel = Math.floor((dx + dy * 0.3) / 5);
  const seam = Math.floor(dx + dy * 0.3) % 5 === 0;
  if (seam) return dy % 2 === 0 ? 1 : 2;
  return hash01(panel, Math.floor(dy / 6), seed + 29) > 0.5 && dx < w * 0.6 ? 3 : 2;
};

/** Bark that grew into a wall: long wavy grain. */
export const grain: Texture = (dx, dy, _w, _h, seed) => {
  const wave = dx + Math.round(Math.sin(dy * 0.7 + seed) * 0.8);
  return wave % 4 === 0 ? 1 : hash01(wave >> 1, dy >> 2, seed + 31) > 0.7 ? 3 : 2;
};

/** Leaves as roof shingles. */
export const leaves: Texture = (dx, dy, _w, _h, seed) => {
  const row = Math.floor(dy / 2);
  const roll = hash01((dx + row) >> 1, row, seed + 37);
  return roll > 0.74 ? 4 : roll > 0.42 ? 3 : roll > 0.16 ? 2 : 1;
};
