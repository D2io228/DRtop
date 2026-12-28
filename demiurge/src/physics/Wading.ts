import { FORCES, ROAD, SPATE, WATER } from '../engine/config';
import type { World } from '../world/World';

/** Speed factor of a wader for every depth of `world.flood`. */
export const WADE = Float32Array.from({ length: 256 }, (_, steps) => {
  const deep = (steps / FORCES.flood) * FORCES.meters;
  const table = SPATE.wade;
  for (let k = 1; k < table.length; k++) {
    const [to, slow] = table[k];
    const [from, fast] = table[k - 1];
    if (deep <= to) return fast + ((slow - fast) * (deep - from)) / (to - from);
  }
  return table[table.length - 1][1];
});

/** Stands on a bridge above the water. */
export const onBridge = (world: World, i: number): boolean => world.water[i] === WATER.river && world.road[i] >= ROAD.road && world.flood[i] < SPATE.bridge;
