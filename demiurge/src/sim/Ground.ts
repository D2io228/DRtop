import { BIOMES, DRIFTS, EARTH, FIRST_RACE, ICE, KIND_COUNT, ROAD, ROADS, SPATE, WATER } from '../engine/config';
import { onBridge, WADE } from '../physics/Wading';
import type { World } from '../world/World';
import { DEFS, SWIMS } from './Kinds';

/** Speed factor per species and biome: nobody is slowed down much where it is at home. */
const PACE = new Float32Array(KIND_COUNT * BIOMES.length);
for (let k = 0; k < KIND_COUNT; k++) {
  const home: readonly string[] = DEFS[k].habitat;
  for (let b = 0; b < BIOMES.length; b++) {
    PACE[k * BIOMES.length + b] = Math.max(home.includes(BIOMES[b].key) ? 0.95 : 0.35, BIOMES[b].speed);
  }
}

/** Fresh snow holds everybody back a little. On ways it is trodden down. */
const WADING = Float32Array.from({ length: 256 }, (_, drift) => 1 - (DRIFTS.slow * drift) / 255);

/** Mark in `World.solid` of a gate that is shut: no way for today, but one for tomorrow. */
export const SHUT = 2;

/** Two kinds of legs: land animals wade through rivers and walk over thick ice, fish never leave standing water. */
export function passable(world: World, i: number, swims: boolean): boolean {
  if (i < 0) return false;
  return swims ? world.landmass[i] <= 0 : (world.landmass[i] > 0 || world.ice[i] >= ICE.bears) && world.solid[i] === 0;
}

/** Can one walk here in times of peace, when all gates are open? */
export const walkable = (world: World, i: number): boolean => i >= 0 && world.landmass[i] > 0 && (world.solid[i] === 0 || world.solid[i] === SHUT);

/** Ground nobody builds or sows on: lava, or a crack that has not closed. */
export const unsafe = (world: World, i: number): boolean => world.lava[i] !== 0 || world.rift[i] !== 0;

/** Speed factor of the ground. */
export function paceAt(world: World, i: number, kind: number): number {
  if (SWIMS[kind] === 1) return 1;
  const deep = world.flood[i];
  if (deep >= SPATE.soaks) {
    if (world.water[i] !== WATER.river) return WADE[deep] * PACE[kind * BIOMES.length + world.biome[i]];
    // A river in spate is no ford, but a bridge stands above it.
    if (deep >= SPATE.ford.from && !onBridge(world, i)) return SPATE.ford.pace;
  }
  if (kind >= FIRST_RACE && world.road[i] !== ROAD.none) return (world.mud[i] !== 0 && world.road[i] === ROAD.path ? EARTH.mud.pace : 1) * (world.road[i] === ROAD.path && world.water[i] === WATER.river ? ROADS.ford : ROADS.pace[world.road[i]] * WADING[world.drift[i] >> 1]);
  if (world.water[i] === WATER.river && world.ice[i] < ICE.bears) return 0.55;
  return PACE[kind * BIOMES.length + world.biome[i]] * WADING[world.drift[i]] * (world.mud[i] !== 0 ? EARTH.mud.pace : 1);
}

/** Can one walk the straight line? Checks every tile it crosses, corners included. */
export function lineIsFree(world: World, x0: number, y0: number, x1: number, y1: number, swims: boolean): boolean {
  let x = Math.floor(x0);
  let y = Math.floor(y0);
  const ex = Math.floor(x1);
  const ey = Math.floor(y1);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const stepX = dx > 0 ? 1 : -1;
  const stepY = dy > 0 ? 1 : -1;
  const perX = dx === 0 ? Infinity : Math.abs(1 / dx);
  const perY = dy === 0 ? Infinity : Math.abs(1 / dy);
  let nextX = dx === 0 ? Infinity : (dx > 0 ? x + 1 - x0 : x0 - x) * perX;
  let nextY = dy === 0 ? Infinity : (dy > 0 ? y + 1 - y0 : y0 - y) * perY;
  for (let guard = Math.abs(ex - x) + Math.abs(ey - y) + 2; guard > 0; guard--) {
    if (!world.inside(x, y) || !passable(world, y * world.w + x, swims)) return false;
    if (x === ex && y === ey) return true;
    if (nextX < nextY) {
      nextX += perX;
      x += stepX;
    } else {
      nextY += perY;
      y += stepY;
    }
  }
  return true;
}
