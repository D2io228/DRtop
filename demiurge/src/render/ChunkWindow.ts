import {
  BIOME,
  BIOMES,
  DUNE,
  CHUNK,
  MATERIALS,
  SHADING,
  WATER,
  WATER_LOOK,
  type Material,
} from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { World } from '../world/World';
import { BIOME_INK, WATER_ABYSS, WATER_LAST } from './Codes';
import { BIOME_TEX } from './GroundTextures';

export const MAT = Object.fromEntries(MATERIALS.map((m, i) => [m, i])) as Record<Material, number>;
const BIOME_MAT = Uint8Array.from(BIOMES, (b) => MATERIALS.indexOf(b.material));

/** Tiles gathered around a chunk, so its edges know their neighbors. */
export const REACH = 3;
export const SPAN = CHUNK + REACH * 2;

/** Light from the north-west at a tile: positive on slopes that face it, in ramp steps. */
export function lightAt(world: World, x: number, y: number): number {
  const { w, h, height } = world;
  const x0 = x > 0 ? x - 1 : 0;
  const x1 = x < w - 1 ? x + 1 : x;
  const y0 = y > 0 ? y - 1 : 0;
  const y1 = y < h - 1 ? y + 1 : y;
  const rise = height[y * w + x1] - height[y * w + x0] + height[y1 * w + x] - height[y0 * w + x];
  // Previews squeeze the same land into fewer tiles, which makes every slope steeper.
  const light = (rise / 2 / SHADING.slope) * Math.min(1, w / SHADING.fullRelief);
  return light / (1 + Math.abs(light) / (2 * SHADING.soft));
}

/** Height change per tile along the steepest line. */
function steepness(world: World, x: number, y: number): number {
  const { w, h, height } = world;
  const dx = height[y * w + Math.min(w - 1, x + 1)] - height[y * w + Math.max(0, x - 1)];
  const dy = height[Math.min(h - 1, y + 1) * w + x] - height[Math.max(0, y - 1) * w + x];
  return Math.sqrt(dx * dx + dy * dy) / 2;
}

/** Snow does not hold on steep flanks: the bare rock shows. */
function isBareRock(world: World, i: number, x: number, y: number): boolean {
  return BIOME_MAT[world.biome[i]] === MAT.snow && steepness(world, x, y) > SHADING.bareRock;
}

/** Ink of the ground on a land tile. */
export function surfaceInk(world: World, i: number, x: number, y: number): number {
  return BIOME_INK[isBareRock(world, i, x, y) ? BIOME.mountains : world.biome[i]];
}

/** Ambient occlusion: how far a tile lies below its 5×5 surroundings, in ramp steps (0..1). */
export function hollowAt(world: World, x: number, y: number): number {
  const { w, h, height } = world;
  let sum = 0;
  let n = 0;
  for (let dy = -2; dy <= 2; dy += 2) {
    const ny = y + dy;
    if (ny < 0 || ny >= h) continue;
    for (let dx = -2; dx <= 2; dx += 2) {
      const nx = x + dx;
      if (nx < 0 || nx >= w) continue;
      sum += height[ny * w + nx];
      n++;
    }
  }
  return Math.min(1, Math.max(0, (sum / n - height[y * w + x]) / SHADING.hollow));
}

/** Position on the water ramp: depth, and the darkening toward the edge of the world. */
export function waterStep(world: World, x: number, y: number): number {
  const i = y * world.w + x;
  const depth = world.level[i] - world.height[i];
  const { steps, edge } = WATER_LOOK;
  let step: number;
  if (depth < steps[1]) step = (2.4 * Math.max(0, depth)) / steps[1];
  else if (depth < steps[2]) step = 2.4 + (2.6 * (depth - steps[1])) / (steps[2] - steps[1]);
  else step = Math.min(WATER_ABYSS, 5 + (3 * (depth - steps[2])) / (steps[3] - steps[2]));
  const rim = Math.min(x, y, world.w - 1 - x, world.h - 1 - y);
  const band = (edge * world.w) / 512;
  if (rim < band) step += (1 - rim / band) * (WATER_LAST - step);
  return step;
}

/** Everything the baker needs to know about the tiles of one chunk, copied into small arrays. */
export class ChunkWindow {
  readonly material = new Uint8Array(SPAN * SPAN);
  readonly ink = new Uint8Array(SPAN * SPAN);
  readonly texture = new Uint8Array(SPAN * SPAN);
  readonly light = new Float32Array(SPAN * SPAN);
  readonly depth = new Float32Array(SPAN * SPAN);
  /** Cover thresholds 0..255: bare soil showing through grass, and ash. */
  readonly bare = new Uint8Array(SPAN * SPAN);
  readonly ash = new Uint8Array(SPAN * SPAN);
  /** How much of a tile lies below the ice of a glacier, 0..255. */
  readonly glacier = new Uint8Array(SPAN * SPAN);
  /** Mud, and sand that has wandered onto other ground, 0..255. */
  readonly mud = new Uint8Array(SPAN * SPAN);
  readonly sand = new Uint8Array(SPAN * SPAN);
  /** How deep a river stands on it that has left its bed. */
  readonly flood = new Uint8Array(SPAN * SPAN);
  /** World index of the tile, or -1 outside. */
  readonly tile = new Int32Array(SPAN * SPAN);
  x0 = 0;
  y0 = 0;

  gather(world: World, cx: number, cy: number): void {
    this.x0 = cx * CHUNK - REACH;
    this.y0 = cy * CHUNK - REACH;
    let k = 0;
    for (let dy = 0; dy < SPAN; dy++) {
      const y = Math.min(world.h - 1, Math.max(0, this.y0 + dy));
      for (let dx = 0; dx < SPAN; dx++, k++) {
        const x = Math.min(world.w - 1, Math.max(0, this.x0 + dx));
        this.read(world, k, x, y);
      }
    }
  }

  private read(world: World, k: number, x: number, y: number): void {
    const i = y * world.w + x;
    this.tile[k] = i;
    const biome = world.biome[i];
    const water = world.water[i];
    this.ink[k] = BIOME_INK[biome];
    this.texture[k] = BIOME_TEX[biome];
    this.bare[k] = 0;
    this.ash[k] = 0;
    this.glacier[k] = this.mud[k] = this.sand[k] = 0;
    this.flood[k] = world.flood[i];
    if (water === WATER.ocean || water === WATER.lake) {
      this.material[k] = MAT.water;
      this.light[k] = 0;
      this.depth[k] = waterStep(world, x, y);
      return;
    }
    this.material[k] = BIOME_MAT[biome];
    this.depth[k] = 0;
    const alpine = biome === BIOME.peaks || biome === BIOME.mountains || biome === BIOME.basalt;
    if (isBareRock(world, i, x, y)) {
      this.material[k] = MAT.rock;
      this.ink[k] = BIOME_INK[BIOME.mountains];
      this.texture[k] = BIOME_TEX[BIOME.mountains];
    }
    if (world.mud[i] !== 0) this.mud[k] = 255;
    if (world.dune[i] !== 0 && biome !== BIOME.desert) this.sand[k] = Math.min(255, world.dune[i] * 5);
    this.light[k] = duneLight(world, i) + lightAt(world, x, y) * (alpine ? SHADING.alpine : 1) - hollowAt(world, x, y) * 0.8 + mottle(x, y);
    const ash = world.ash[i];
    this.glacier[k] = Math.min(255, world.glacier[i] * 2);
    this.ash[k] = ash > 0 ? 60 + ash * 0.76 : world.scorch[i];
    if (BIOMES[biome].grass > 0.25 && biome !== BIOME.soil) this.bare[k] = BARE[world.grassLevel(i)];
    else if (biome === BIOME.soil) this.bare[k] = 255 - BARE[Math.min(3, world.grass[i] >> 6)] * 0.9;
  }
}

/** Dunes have a lit side and a side in the shadow, as all hills. */
function duneLight({ dune, w, size }: World, i: number): number {
  const rise = (i + 1 < size ? dune[i + 1] : 0) - (i > 0 ? dune[i - 1] : 0) + (i + w < size ? dune[i + w] : 0) - (i >= w ? dune[i - w] : 0);
  return rise === 0 ? 0 : Math.max(-1.6, Math.min(1.6, (rise / 2 / DUNE.slab) * DUNE.light));
}

/** Share of soil that shows at each of the four grass levels. */
const BARE = [205, 138, 74, 0];

/** Large soft patches of light and shade, so wide plains are not one flat tone. Never repeats. */
function mottle(x: number, y: number): number {
  return (smoothNoise(x / 9, y / 9, 101) - 0.5) * 1.1 + (smoothNoise(x / 3.7, y / 3.7, 103) - 0.5) * 0.7;
}

function smoothNoise(x: number, y: number, salt: number): number {
  const gx = Math.floor(x);
  const gy = Math.floor(y);
  const u = x - gx;
  const v = y - gy;
  const su = u * u * (3 - 2 * u);
  const sv = v * v * (3 - 2 * v);
  const top = hash01(gx, gy, salt) * (1 - su) + hash01(gx + 1, gy, salt) * su;
  const bottom = hash01(gx, gy + 1, salt) * (1 - su) + hash01(gx + 1, gy + 1, salt) * su;
  return top * (1 - sv) + bottom * sv;
}
