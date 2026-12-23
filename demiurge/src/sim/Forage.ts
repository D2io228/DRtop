import { BIOMES, ECOLOGY, FEEDING, SPECIE, STAGE } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { World } from '../world/World';
import { FRUIT } from './Vegetation';
import { passable } from './Ground';
import { DEFS, SWIMS } from './Kinds';
import { IS_PREDATOR } from './Senses';
import { clearTree } from './Trees';

/** Grass torn up while digging, like a bite of a deer. */
const DIG = 8;
const GRASSY = Uint8Array.from(BIOMES, (b) => (b.grass > 0.2 ? 1 : 0));

/** Berry eaters that also hunt take roots when there is nothing better. */
const digs = (species: number, hunger: number): boolean => hunger > FEEDING.famine && IS_PREDATOR[species] === 1 && DEFS[species].diet.berries === true;

/** How much a species wants what grows on a tile, 0 = nothing to eat here. */
function appeal(world: World, species: number, i: number, hunger: number): number {
  const { diet } = DEFS[species];
  if (diet.berries && world.berries[i] === FRUIT.ripe) return 1.4;
  if (diet.saplings && world.treeStage[i] === STAGE.sapling) return 0.75;
  if (diet.fish && nearFish(world, i)) return 0.7;
  if (GRASSY[world.biome[i]] === 0 || world.fire[i] !== 0) return 0;
  const grass = world.grass[i];
  if (!diet.grass) return grass >= FEEDING.worthwhile && digs(species, hunger) ? 0.4 : 0;
  return grass < FEEDING.worthwhile ? 0 : grass / 255;
}

/** A bear on the bank reaches the fish of the neighbor tiles. */
function nearFish(world: World, i: number): boolean {
  return fishingSpot(world, i) >= 0;
}

function fishingSpot(world: World, i: number): number {
  const { w, size, fish } = world;
  if (i + 1 < size && fish[i + 1] > 90) return i + 1;
  if (i > 0 && fish[i - 1] > 90) return i - 1;
  if (i + w < size && fish[i + w] > 90) return i + w;
  if (i >= w && fish[i - w] > 90) return i - w;
  return -1;
}

/** Picks the best of some tiles around; -1 when the whole neighborhood is bare. */
export function chooseFood(s: Sim, i: number, reach: number): number {
  const { world, rng, animals } = s;
  const { pool } = animals;
  const kind = pool.species[i];
  const swims = SWIMS[kind] === 1;
  const px = pool.x[i];
  const py = pool.y[i];
  const home = world.landmass[world.at(px, py)];
  let best = -1;
  let bestWorth = 0;
  const choices = Math.round((FEEDING.choices * reach) / FEEDING.reach);
  const laziness = (FEEDING.laziness * FEEDING.reach) / reach;
  for (let n = 0; n < choices; n++) {
    const x = Math.floor(px + (n === 0 ? 0 : rng.range(-reach, reach)));
    const y = Math.floor(py + (n === 0 ? 0 : rng.range(-reach, reach)));
    if (!world.inside(x, y)) continue;
    const j = y * world.w + x;
    if (world.landmass[j] !== home || !passable(world, j, swims)) continue;
    const taste = appeal(world, kind, j, pool.hunger[i]);
    const worth = taste - (Math.abs(x + 0.5 - px) + Math.abs(y + 0.5 - py)) * laziness;
    if (worth > bestWorth && taste > 0) {
      bestWorth = worth;
      best = j;
    }
  }
  return best;
}

/** One bite of whatever the tile offers. Returns false when nothing is left. */
export function bite(s: Sim, i: number): boolean {
  const { world, animals, effects } = s;
  const { pool } = animals;
  const kind = pool.species[i];
  const { diet } = DEFS[kind];
  const tile = world.at(pool.x[i], pool.y[i]);
  if (tile < 0) return false;
  if (diet.berries && world.berries[tile] === FRUIT.ripe) {
    world.berries[tile] = FRUIT.eaten;
    world.touchTree(tile);
    return still(pool.hunger, i, FEEDING.berries * (kind === SPECIE.bear ? 0.7 : 1.1));
  }
  if (diet.saplings && world.treeStage[tile] === STAGE.sapling) {
    clearTree(world, tile);
    effects.burst('leaves', pool.x[i], pool.y[i], 0.5, 0.4);
    return still(pool.hunger, i, FEEDING.sapling);
  }
  if (diet.fish) {
    const spot = fishingSpot(world, tile);
    if (spot >= 0) {
      world.fish[spot] = Math.max(0, world.fish[spot] - FEEDING.catch);
      if (s.rng.chance(0.25)) effects.burst('droplets', (spot % world.w) + 0.5, ((spot / world.w) | 0) + 0.5);
      return still(pool.hunger, i, FEEDING.fish);
    }
  }
  if (world.grass[tile] < FEEDING.worthwhile * 0.6 || GRASSY[world.biome[tile]] === 0) return false;
  if (!diet.grass && !digs(kind, pool.hunger[i])) return false;
  const level = world.grassLevel(tile);
  world.grass[tile] = Math.max(0, world.grass[tile] - (diet.grass ?? DIG) * 2);
  if (world.grassLevel(tile) !== level) world.touchGrass(tile);
  return still(pool.hunger, i, diet.grass ? FEEDING.grass : FEEDING.roots);
}

/** Takes a bite of a carcass. Returns false when only bones are left. */
export function biteCarcass(s: Sim, i: number, carcass: number): boolean {
  const { pool } = s.animals;
  if (pool.food[carcass] <= 0) return false;
  // A bear needs more than a wolf, so the same bite stills less of its hunger.
  const size = ECOLOGY.weight[pool.species[i]];
  pool.food[carcass] -= FEEDING.meat;
  return still(pool.hunger, i, FEEDING.meat / size);
}

/** Less hungry; tells whether it still wants more. */
function still(hunger: Float32Array, i: number, amount: number): boolean {
  hunger[i] = Math.max(0, hunger[i] - amount);
  return hunger[i] > FEEDING.full;
}

