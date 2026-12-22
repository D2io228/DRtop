import { BIOMES, GROVES, STAGE, TREES, TREE, VEGETATION, WATER, WOODS } from '../engine/config';
import { Noise } from '../engine/Noise';
import { hash01, type Rng } from '../engine/Rng';
import type { World } from './World';

const SALT = { x: 211, y: 223, keep: 227, species: 229, age: 233, stage: 239, extra: 241 };

/** Length of a life stage of the tree on tile (x, y), in vegetation visits. */
export function stageVisits(species: number, stage: number, x: number, y: number): number {
  const def = TREES[species];
  const range = stage === STAGE.sapling ? def.sapling : stage === STAGE.mature ? def.mature : def.old;
  const years = range[0] + (range[1] - range[0]) * hash01(x, y, SALT.stage + stage);
  return Math.max(1, Math.round(years * VEGETATION.visitsPerYear));
}

/** Picks a species for a tile from the mix of its biome; 0 = nothing grows here. */
export function speciesFor(world: World, i: number, roll: number): number {
  const woods = WOODS[BIOMES[world.biome[i]].key];
  if (!woods) return TREE.none;
  let total = 0;
  for (const entry of woods.mix) total += entry[1];
  let left = roll * total;
  for (const entry of woods.mix) {
    left -= entry[1];
    if (left <= 0) return settle(world, i, TREE[entry[0]]);
  }
  return TREE.none;
}

/** Local climate has the last word within a mix. */
function settle(world: World, i: number, species: number): number {
  const t = world.temperature[i];
  if (species === TREE.palm && t < TREES[TREE.palm].warmth[0]) return TREE.none;
  if (species === TREE.pine && t < -9) return TREE.snowyPine;
  if (species === TREE.oak && t < 3) return TREE.pine;
  return species;
}

/**
 * First forests: a hash-jittered grid (blue-noise spacing) thinned by a density noise, so groves
 * and clearings form instead of an even sprinkle. Ages are spread over all stages.
 */
export function* plantWoods(world: World, rng: Rng): Generator<number> {
  const groves = new Noise(rng);
  const salt = rng.u32() | 0;
  const step = GROVES.spacing;
  for (let gy = 0; gy < world.h; gy += step) {
    for (let gx = 0; gx < world.w; gx += step) {
      plant(world, gx, gy, salt, groves, 0);
      plant(world, gx + 1, gy + 1, salt ^ SALT.extra, groves, GROVES.thicket);
    }
    if ((gy & 31) === 0) yield gy / world.h;
  }
}

function plant(world: World, gx: number, gy: number, salt: number, groves: Noise, floor: number): void {
  const step = GROVES.spacing;
  const x = gx + Math.floor(hash01(gx, gy, salt ^ SALT.x) * step);
  const y = gy + Math.floor(hash01(gx, gy, salt ^ SALT.y) * step);
  if (!world.inside(x, y)) return;
  const i = world.index(x, y);
  if (world.water[i] !== WATER.none || world.treeStage[i] !== 0) return;
  const woods = WOODS[BIOMES[world.biome[i]].key];
  if (!woods) return;
  const f = GROVES.frequency;
  const u = x / world.w;
  const v = y / world.h;
  const grove = groves.fbm(u * f, v * f, 3) + 0.35 * groves.simplex(u * f * 0.3 + 50, v * f * 0.3);
  if (grove < floor) {
    if (floor > 0) return;
  }
  // Closed forests are dense except for clearings; open land has trees only where groves peak.
  const closed = woods.density > 0.45;
  const thinning = closed
    ? Math.min(1, Math.max(0, (grove - GROVES.clearing) * 2.6))
    : Math.max(0, 0.25 + grove * 3.2);
  if (hash01(x, y, salt ^ SALT.keep) > woods.density * thinning) return;
  const species = speciesFor(world, i, hash01(x, y, salt ^ SALT.species));
  if (species === TREE.none) return;
  world.treeSpecies[i] = species;
  age(world, i, x, y, hash01(x, y, salt ^ SALT.age));
  world.treeCount++;
}

function age(world: World, i: number, x: number, y: number, roll: number): void {
  const species = world.treeSpecies[i];
  const young = stageVisits(species, STAGE.sapling, x, y);
  const grown = stageVisits(species, STAGE.mature, x, y);
  const old = stageVisits(species, STAGE.old, x, y);
  let left = Math.floor(roll * (young + grown + old * 0.8));
  if (left < young) world.treeStage[i] = STAGE.sapling;
  else if ((left -= young) < grown) world.treeStage[i] = STAGE.mature;
  else {
    left -= grown;
    world.treeStage[i] = STAGE.old;
  }
  world.treeAge[i] = left;
}
