import { DOWNPOUR } from '../../engine/config';
import { Rng } from '../../engine/Rng';
import { ramp, SNOW, type Pixel } from '../Palette';
import { newCanvas } from './pictures';

const { tile: TILE, cell: CELL, levels: LEVELS } = DOWNPOUR;
/** A cell can start anywhere in the pattern, so the pattern goes on for one more cell. */
export const PLATE = TILE + CELL;

/** All levels of one layer, side by side: from a few drops to all of them. */
export type Plate = HTMLCanvasElement;

const faded = (pixel: Pixel, alpha: number): Pixel => (((pixel & 0xffffff) | (Math.round(alpha * 255) << 24)) >>> 0);

/** Draws drops into a pattern that repeats on all sides, then lays it out level by level. */
function bake(count: number, seed: number, drop: (rng: Rng, put: (x: number, y: number, pixel: Pixel) => void) => void): Plate {
  const ctx = newCanvas(PLATE * LEVELS, PLATE);
  const image = new ImageData(PLATE * LEVELS, PLATE);
  const out = new Uint32Array(image.data.buffer);
  const tile = new Uint32Array(TILE * TILE);
  const rng = new Rng(seed);
  let drawn = 0;
  for (let level = 0; level < LEVELS; level++) {
    // Every step up has all the drops of the one before.
    for (const until = Math.round(count * ((level + 1) / LEVELS) ** 1.35); drawn < until; drawn++) {
      drop(rng, (x, y, pixel) => {
        tile[(((y % TILE) + TILE) % TILE) * TILE + (((x % TILE) + TILE) % TILE)] = pixel;
      });
    }
    for (let y = 0; y < PLATE; y++) {
      for (let x = 0; x < PLATE; x++) out[y * PLATE * LEVELS + level * PLATE + x] = tile[(y % TILE) * TILE + (x % TILE)];
    }
  }
  ctx.putImageData(image, 0, 0);
  return ctx.canvas;
}

const rains = new Map<number, Plate>();

/** Streaks of rain, for one layer and one of the slants. */
export function rainPlate(layer: number, slant: number): Plate {
  const key = layer * 100 + slant + DOWNPOUR.slants;
  const ready = rains.get(key);
  if (ready) return ready;
  const { count, long, alpha } = DOWNPOUR.rain[layer];
  const lean = (slant / DOWNPOUR.slants) * DOWNPOUR.slant;
  const [tail, body, tip] = [ramp('shallow').pixels[4], ramp('foam').pixels[2], ramp('foam').pixels[4]];
  const plate = bake(count, 8800 + layer, (rng, put) => {
    const x = rng.int(0, TILE - 1);
    const y = rng.int(0, TILE - 1);
    const length = rng.int(long[0], long[1]);
    for (let k = 0; k < length; k++) {
      const share = (k + 1) / length;
      put(Math.round(x + k * lean), y + k, faded(k === length - 1 ? tip : share > 0.4 ? body : tail, alpha * (0.35 + 0.65 * share)));
    }
  });
  rains.set(key, plate);
  return plate;
}

const snows: Plate[] = [];

export function snowPlate(layer: number): Plate {
  const { count, size, alpha } = DOWNPOUR.snow[layer];
  snows[layer] ??= bake(count, 8900 + layer, (rng, put) => {
    const x = rng.int(0, TILE - 1);
    const y = rng.int(0, TILE - 1);
    const light = faded(rng.float() < 0.7 ? SNOW.pixels[4] : SNOW.pixels[3], alpha);
    // The shaded side lets flakes be seen even before a white field.
    const shaded = faded(SNOW.pixels[0], alpha * 0.8);
    if (size > 1) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1]] as const) put(x + dx, y + dy, light);
    put(x + size - 1, y + size, shaded);
    put(x + size, y + size - 1, shaded);
    put(x, y, light);
  });
  return snows[layer];
}
