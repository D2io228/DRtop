import { CHUNK } from '../engine/config';
import { cropStage } from '../civ/Fields';
import { hash2 } from '../engine/Rng';
import type { World } from '../world/World';
import { lightAt } from './ChunkWindow';
import { ramp, type Pixel } from './Palette';

const SOIL = ramp('soil').pixels;
const ASH = ramp('ash').pixels;
const SPROUT = ramp('birchLeaf').pixels;
const BLADE = ramp('grassland').pixels;
const STALK = ramp('savanna').pixels;
const GOLD = ramp('thatch').pixels;
/** Native pixels between two rows of plants, and how much of a corner is rounded off. */
const ROW = 4;
const ROUND = 3;
/** Ash from which the furrows are black. */
const BURNT = 40;

/** Is this tile a field that has been worked? */
export const isTilled = (world: World, i: number): boolean => world.crop[i] !== 0 && world.field[i] !== 0;

/** One color for a whole tile, by growth: what the fields look like from high above. */
export function cropPixel(world: World, i: number, roll: number): Pixel {
  const odd = (roll & 3) === 0 ? 1 : 0;
  switch (cropStage(world.crop[i])) {
    case 0:
      return SOIL[1 + odd];
    case 1:
      return SOIL[2 + odd];
    case 2:
      return BLADE[2 + odd];
    case 3:
      return STALK[2 + odd];
    default:
      return GOLD[2 + odd];
  }
}

const shift = (step: number): number => (step < 0 ? 0 : step > 4 ? 4 : step);

/** Paints furrows and what grows in them over a finished chunk. */
export function paintCrops(world: World, pixels: Uint32Array, side: number, np: number, cx: number, cy: number): void {
  const { w } = world;
  const x1 = Math.min(w, (cx + 1) * CHUNK);
  const y1 = Math.min(world.h, (cy + 1) * CHUNK);
  for (let y = cy * CHUNK; y < y1; y++) {
    for (let x = cx * CHUNK; x < x1; x++) {
      const i = y * w + x;
      if (world.crop[i] === 0 || world.field[i] === 0) continue;
      paintTile(world, pixels, side, np, x, y, i, ((y - cy * CHUNK) * side + (x - cx * CHUNK)) * np);
    }
  }
}

function paintTile(world: World, pixels: Uint32Array, side: number, np: number, x: number, y: number, i: number, at: number): void {
  const { w, h } = world;
  const north = y > 0 && isTilled(world, i - w);
  const south = y < h - 1 && isTilled(world, i + w);
  const west = x > 0 && isTilled(world, i - 1);
  const east = x < w - 1 && isTilled(world, i + 1);
  const stage = cropStage(world.crop[i]);
  const light = Math.round(lightAt(world, x, y) * 0.7);
  const earth = world.ash[i] > BURNT ? ASH : SOIL;
  const last = np - 1;
  for (let py = 0; py < np; py++) {
    const depth = Math.min(north ? np : py, south ? np : last - py);
    for (let px = 0; px < np; px++) {
      const wx = x * np + px;
      const wy = y * np + py;
      const roll = hash2(wx, wy, 137);
      const inset = Math.min(west ? np : px, east ? np : last - px);
      // Corners are round, and the border with the grass is never quite straight.
      if (np > ROW && (depth + inset < ROUND || (Math.min(depth, inset) === 0 && (roll & 3) === 0))) continue;
      const row = wy % ROW;
      // A furrow: dark on the shaded side, light on the ridge.
      let color = earth[shift((row === ROW - 1 ? 1 : row === 1 ? 3 : 2) + light - ((roll >> 4) % 7 === 0 ? 1 : 0))];
      if (depth === 0 && !south && py === last) color = earth[0];
      const plant = stage === 0 ? 0 : plantAt(stage, row, wx, wy, light);
      pixels[at + py * side + px] = plant === 0 ? color : plant;
    }
  }
}

/** Pixel of a plant at a place, or 0: rows of blades that stand taller with every stage. */
function plantAt(stage: number, row: number, wx: number, wy: number, light: number): Pixel {
  // Height over the furrow the plant grows from: 0 at the foot, 3 at the tip.
  const up = ROW - 1 - row;
  const kind = hash2(wx, wy - row, 139);
  if (stage === 1) return up === 1 && kind % 3 === 0 ? SPROUT[shift(3 + light)] : 0;
  if (stage === 2) {
    if (up > 1 + (kind & 1) || kind % 5 === 0) return 0;
    return BLADE[shift((up === 0 ? 1 : up === 1 ? 2 : 4) + light)];
  }
  if (up > 2 + (kind & 1)) return 0;
  if (stage === 3) return (up > 1 ? STALK : BLADE)[shift((up === 0 ? 1 : up === 3 ? 4 : 2 + ((kind >> 3) & 1)) + light)];
  return GOLD[shift((up === 0 ? 0 : up === 1 ? 1 : up === 2 ? 3 : 4) + light + ((kind >> 3) % 4 === 0 ? -1 : 0))];
}
