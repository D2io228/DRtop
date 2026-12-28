import { WATER } from '../engine/config';
import { wipeTraces } from '../civ/Traffic';
import type { Sim } from '../engine/Sim';
import { fishDensity } from '../world/Biomes';
import type { World } from '../world/World';
import { clearTree } from './Trees';

/** Deep water covers a tile: nothing of the land is left. */
export function drown(s: Sim, i: number): void {
  const { world } = s;
  if (world.fire[i] !== 0) s.fire.extinguish(s, i);
  clearTree(world, i);
  world.biomeOverride[i] = 0;
  wipeTraces(s, i);
  world.grass[i] = 0;
  world.ash[i] = 0;
  world.scorch[i] = 0;
  world.wet[i] = 0;
  world.drift[i] = 0;
  world.resource[i] = 0;
  world.resourceAmount[i] = 0;
  world.fertility[i] = 0;
  world.fish[i] = fishDensity(world, i);
}

/** Is there standing water within a few tiles? Decides between beach and desert. */
export function nearWater(world: World, i: number, reach: number): boolean {
  const x = i % world.w;
  const y = (i / world.w) | 0;
  for (let ny = Math.max(0, y - reach); ny <= Math.min(world.h - 1, y + reach); ny++) {
    for (let nx = Math.max(0, x - reach); nx <= Math.min(world.w - 1, x + reach); nx++) {
      if (world.isDeep(ny * world.w + nx)) return true;
    }
  }
  return false;
}

/** Low land stays dry as long as the sea does not reach it. */
export function besideSea({ water, w, size }: World, i: number): boolean {
  const x = i % w;
  return (x > 0 && water[i - 1] === WATER.ocean) || (x < w - 1 && water[i + 1] === WATER.ocean) || (i >= w && water[i - w] === WATER.ocean) || (i < size - w && water[i + w] === WATER.ocean);
}
