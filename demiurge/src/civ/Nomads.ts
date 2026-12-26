import { BIOMES, CROP, FEEDING, MIND, NOMADS, YEAR, secondsToTicks } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { FLAG, STATE } from '../sim/Creatures';
import { passable } from '../sim/Ground';
import { WALK } from '../sim/Kinds';
import { go, goToward, idle, stay } from '../sim/Travel';
import { FRUIT } from '../sim/Vegetation';

const GRASSY = Uint8Array.from(BIOMES, (b) => (b.grass > 0.2 ? 1 : 0));
/** What a tile of ripe grain is worth, next to one with berries. */
const BOOTY = 1.3;
/** Tiles compared before one goes looking somewhere else. */
const CHOICES = 26;

/** How much a tile offers to somebody with empty hands: berries first, then roots. */
export function wildFood(s: Sim, i: number): number {
  const { world } = s;
  if (world.field[i] !== 0) return 0;
  if (world.berries[i] === FRUIT.ripe) return 1;
  // Nobody digs for roots under deep snow.
  return GRASSY[world.biome[i]] === 1 && world.grass[i] >= NOMADS.rootsFrom && s.seasons.snowAt(world, i) < YEAR.deep ? 0.15 + world.grass[i] / 1200 : 0;
}

/** Ripe grain of an enemy: whoever marches past with an army helps themselves. */
function booty(s: Sim, i: number, tile: number): boolean {
  const { world, cities, armies, wars } = s;
  if (world.crop[tile] < CROP.ripe) return false;
  const army = armies.get(s.animals.pool.army[i]);
  const c = army && cities.get(world.owner[tile]);
  return !!army && !!c && wars.between(army.kingdom, c.held || c.realm) !== null;
}

/** The best tile to forage within reach, or -1. */
export function findWildFood(s: Sim, i: number, reach: number, cx = s.animals.pool.x[i], cy = s.animals.pool.y[i]): number {
  const { world, rng } = s;
  const { x, y } = s.animals.pool;
  const home = world.landmass[world.at(x[i], y[i])];
  let best = -1;
  let bestWorth = 0;
  for (let n = 0; n < CHOICES; n++) {
    const tx = Math.floor(cx + rng.range(-reach, reach));
    const ty = Math.floor(cy + rng.range(-reach, reach));
    if (!world.inside(tx, ty)) continue;
    const j = ty * world.w + tx;
    if (world.landmass[j] !== home || !passable(world, j, false)) continue;
    const food = booty(s, i, j) ? BOOTY : wildFood(s, j);
    const worth = food - (Math.abs(tx - x[i]) + Math.abs(ty - y[i])) * 0.022;
    if (worth <= bestWorth || food === 0) continue;
    bestWorth = worth;
    best = j;
  }
  return best;
}

/** Slot `i` takes what the tile offers. Returns the hunger it stills. */
export function pickWildFood(s: Sim, i: number, tile: number): number {
  const { world } = s;
  if (booty(s, i, tile)) {
    world.crop[tile] = CROP.tilled;
    world.touchGrass(tile);
    return NOMADS.grain;
  }
  if (world.berries[tile] === FRUIT.ripe) {
    world.berries[tile] = FRUIT.eaten;
    world.touchTree(tile);
    return NOMADS.berries;
  }
  if (wildFood(s, tile) === 0) return 0;
  const level = world.grassLevel(tile);
  world.grass[tile] = Math.max(0, world.grass[tile] - NOMADS.rootsCost);
  if (world.grassLevel(tile) !== level) world.touchGrass(tile);
  return NOMADS.roots;
}

/** Eats straight from the land. */
export function forage(s: Sim, i: number): void {
  const { rng, world, effects } = s;
  const { pool } = s.animals;
  const kind = pool.species[i];
  if (pool.state[i] === STATE.eat) {
    if (s.tick < pool.until[i]) return;
    const meal = pickWildFood(s, i, world.at(pool.x[i], pool.y[i]));
    pool.hunger[i] = Math.max(0, pool.hunger[i] - meal);
    if (meal > 0 && rng.chance(0.4)) effects.burst('leaves', pool.x[i], pool.y[i], 0.3, 0.3);
    pool.until[i] = s.tick + secondsToTicks(NOMADS.pick);
    if (meal > 0 && pool.hunger[i] > FEEDING.full) return;
    pool.state[i] = STATE.graze;
    stay(s, i);
    return;
  }
  pool.state[i] = STATE.graze;
  if ((pool.flags[i] & FLAG.arrived) !== 0) {
    stay(s, i);
    pool.state[i] = STATE.eat;
    pool.until[i] = s.tick + secondsToTicks(NOMADS.pick);
    return;
  }
  if (!idle(s, i)) return;
  const tile = findWildFood(s, i, NOMADS.search * (pool.hunger[i] > 0.7 ? 1 : 0.6));
  if (tile >= 0) {
    const x = (tile % world.w) + rng.range(0.3, 0.7);
    const y = ((tile / world.w) | 0) + rng.range(0.4, 0.8);
    if (go(s, i, x, y, WALK[kind], MIND.patience)) return;
  }
  goToward(s, i, rng.range(-1, 1), rng.range(-1, 1), NOMADS.search, WALK[kind], MIND.patience);
}
