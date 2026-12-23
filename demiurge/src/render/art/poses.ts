import type { SpeciesKey } from '../../engine/config';
import { bakeAscii, type PixelImage } from '../ascii';
import { HIGHLIGHT_PIXEL } from '../Palette';
import { CREATURE_ART, FISH_STROKE, type BodyArt } from './creatures';

/** Pictures of one creature, in atlas order. */
export const FRAME = { idle: 0, breathe: 1, walk: 2, run: 6, eat: 10, sleep: 12, tipped: 13, upside: 14, fallen: 15 } as const;
export const FRAMES = 16;

type Rows = readonly string[];

const blank = (n: number): string => '.'.repeat(n);

/** Breathing: the body sinks by one pixel, the feet stay. */
export function squash(rows: Rows, bodyRows: number): Rows {
  const cut = Math.max(1, Math.floor(bodyRows * 0.65));
  return [blank(rows[0].length), ...rows.slice(0, cut), ...rows.slice(cut + 1)];
}

/** Running: the upper half of the body leans one pixel forward. */
export function lean(rows: Rows, bodyRows: number): Rows {
  const upper = Math.ceil(bodyRows / 2);
  return rows.map((row, y) => (y < upper ? `.${row}` : `${row}.`));
}

/** All sixteen frames of a body as character maps, facing right. */
export function framesOf(species: SpeciesKey, art: BodyArt, young: boolean): Rows[] {
  const n = art.body.length;
  if (species === 'fish') {
    const swim = art.body;
    const beat = young ? FISH_STROKE.young : FISH_STROKE.adult;
    const side = turn(swim);
    return [swim, beat, swim, beat, swim, beat, swim, beat, swim, beat, swim, beat, swim, side, flip(swim), flip(side)];
  }
  const idle = [...art.body, ...art.stand];
  const walk = art.walk.map((legs) => [...art.body, ...legs]);
  const side = turn(idle);
  return [
    idle, squash(idle, n), ...walk, ...walk.map((rows) => lean(rows, n)), ...art.eat, art.sleep,
    side, flip(idle), flip(side),
  ];
}

/** 90° clockwise: exact for pixel art. */
export function turn(rows: Rows): Rows {
  const h = rows.length;
  const out: string[] = [];
  for (let x = 0; x < rows[0].length; x++) {
    let line = '';
    for (let y = h - 1; y >= 0; y--) line += rows[y][x];
    out.push(line);
  }
  return out;
}

/** 180°. */
export function flip(rows: Rows): Rows {
  return [...rows].reverse().map((row) => [...row].reverse().join(''));
}

export function bakeCreature(species: SpeciesKey, rows: Rows, coat: number): PixelImage {
  const art = CREATURE_ART[species];
  return bakeAscii({ primary: art.coats[coat], secondary: art.secondary, rows }, 1);
}

export function mirrored({ w, h, pixels }: PixelImage): PixelImage {
  const out = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = pixels[y * w + w - 1 - x];
  return { w, h, pixels: out };
}

/** The picture of a hit: the same shape in the brightest color. */
export function whitened({ w, h, pixels }: PixelImage): PixelImage {
  return { w, h, pixels: pixels.map((p) => (p >>> 24 === 255 ? HIGHLIGHT_PIXEL : p)) };
}

/** A light line around the shape, for the creature under the cursor. */
export function haloed({ w, h, pixels }: PixelImage): PixelImage {
  const ow = w + 2;
  const oh = h + 2;
  const out = new Uint32Array(ow * oh);
  const solid = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && pixels[y * w + x] >>> 24 === 255;
  for (let y = 0; y < oh; y++) {
    for (let x = 0; x < ow; x++) {
      const ix = x - 1;
      const iy = y - 1;
      if (solid(ix, iy)) out[y * ow + x] = pixels[iy * w + ix];
      else if (solid(ix - 1, iy) || solid(ix + 1, iy) || solid(ix, iy - 1) || solid(ix, iy + 1)) out[y * ow + x] = HIGHLIGHT_PIXEL;
    }
  }
  return { w: ow, h: oh, pixels: out };
}
