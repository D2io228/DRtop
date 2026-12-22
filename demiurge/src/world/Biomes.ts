import {
  BANDS,
  BIOME,
  CLIMATE_TABLE as C,
  DEPOSITS,
  FERTILITY,
  FLAT_SLOPE,
  HYDRO,
  REFERENCE_AREA,
  SEA,
  WATER,
} from '../engine/config';
import { Noise } from '../engine/Noise';
import type { Rng } from '../engine/Rng';
import { landHeight, type World } from './World';

/** Largest height step to a direct neighbor. */
export function slopeAt(world: World, i: number): number {
  const { w, height, size } = world;
  const x = i % w;
  const here = height[i];
  let steepest = 0;
  if (x > 0) steepest = Math.abs(here - height[i - 1]);
  if (x < w - 1) steepest = Math.max(steepest, Math.abs(here - height[i + 1]));
  if (i >= w) steepest = Math.max(steepest, Math.abs(here - height[i - w]));
  if (i < size - w) steepest = Math.max(steepest, Math.abs(here - height[i + w]));
  return steepest;
}

function nearOcean(world: World, x: number, y: number): boolean {
  const { w, h, water } = world;
  const r = BANDS.beachReach;
  for (let ny = Math.max(0, y - r); ny <= Math.min(h - 1, y + r); ny++) {
    for (let nx = Math.max(0, x - r); nx <= Math.min(w - 1, x + r); nx++) {
      if (water[ny * w + nx] === WATER.ocean) return true;
    }
  }
  return false;
}

/** Lowland climate table of section 7.2. */
function byClimate(t: number, m: number, flat: boolean): number {
  if (t < C.polar) return BIOME.snow;
  if (t < C.cold) return m < C.taigaMoisture ? BIOME.tundra : BIOME.taiga;
  if (t < C.mild) {
    if (m < C.forestMoisture) return BIOME.grassland;
    return m > C.swampMoisture && flat ? BIOME.swamp : BIOME.forest;
  }
  if (t < C.warm) {
    if (m < C.desertWarm) return BIOME.desert;
    if (m < C.savannaWarm) return BIOME.savanna;
    if (m < C.grassWarm) return BIOME.grassland;
    return m > C.swampMoisture && flat ? BIOME.swamp : BIOME.forest;
  }
  if (m < C.desertHot) return BIOME.desert;
  return m < C.savannaHot ? BIOME.savanna : BIOME.jungle;
}

/** The biome a tile gets from height, water and climate alone. */
export function classify(world: World, i: number): number {
  const { w, height, water, temperature, moisture } = world;
  const kind = water[i];
  if (kind === WATER.ocean) {
    const depth = SEA - height[i];
    return depth > BANDS.deepOcean ? BIOME.deepOcean : depth > BANDS.ocean ? BIOME.ocean : BIOME.shallows;
  }
  if (kind === WATER.lake) return BIOME.lake;
  const land = landHeight(height[i]);
  const t = temperature[i];
  if (land < BANDS.beachHeight && t >= C.polar && nearOcean(world, i % w, (i / w) | 0)) return BIOME.beach;
  if (land > BANDS.peaks) return BIOME.peaks;
  if (land > BANDS.mountains) return t < BANDS.frozenPeak ? BIOME.peaks : BIOME.mountains;
  if (land > BANDS.hills) return t < C.polar ? BIOME.snow : BIOME.hills;
  const m = moisture[i];
  const flat = slopeAt(world, i) < FLAT_SLOPE;
  if (flat && isFloodplain(world, i, land, t, m)) return BIOME.swamp;
  return byClimate(t, m, flat);
}

/** Flat, wet and mild land by a lake or a strong river. */
function isFloodplain(world: World, i: number, land: number, t: number, m: number): boolean {
  if (land > C.floodHeight || m < C.floodMoisture || t < C.floodWarmth) return false;
  if (world.riverDistance[i] > C.floodReach) return false;
  const { w, flow, water, size } = world;
  const strong = ((HYDRO.riverFlow * size) / REFERENCE_AREA) * C.floodFlow;
  const x = i % w;
  for (let dy = -C.floodReach; dy <= C.floodReach; dy++) {
    for (let dx = -C.floodReach; dx <= C.floodReach; dx++) {
      const nx = x + dx;
      const j = i + dy * w + dx;
      if (nx < 0 || nx >= w || j < 0 || j >= size) continue;
      if (water[j] === WATER.lake || (water[j] === WATER.river && flow[j] > strong)) return true;
    }
  }
  return false;
}

/** Re-derives one tile. Painted ground keeps its override as long as it is land. */
export function deriveBiome(world: World, i: number): void {
  const painted = world.biomeOverride[i];
  const wet = world.water[i] === WATER.ocean || world.water[i] === WATER.lake;
  const next = painted !== 0 && !wet ? painted : classify(world, i);
  if (world.biome[i] === next) return;
  world.biome[i] = next;
  world.touch(i);
}

export function climateFertility(world: World, i: number): number {
  const F = FERTILITY;
  const land = landHeight(world.height[i]);
  if (land < 0 && world.isDeep(i)) return 0;
  const m = world.moisture[i];
  const flood = land < C.floodHeight * 2 ? F.flood * Math.exp(-world.riverDistance[i] / F.floodReach) : 0;
  const cold = Math.max(0, 4 - world.temperature[i]) * F.cold;
  const biome = world.biome[i];
  const dry = biome === BIOME.desert || biome === BIOME.beach ? F.desert : 1;
  return Math.min(1, Math.max(0, (F.base + F.moisture * m + flood - land * F.height - cold) * dry));
}

/** Soil, grass and fish of a fresh world, and clustered ore in the highlands. */
export function* settleGround(world: World, rng: Rng): Generator<number> {
  const { w, h, size } = world;
  for (let i = 0; i < size; i++) {
    world.biome[i] = classify(world, i);
    if ((i & 32767) === 32767) yield (0.5 * i) / size;
  }
  const veins = DEPOSITS.map(() => new Noise(rng));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      world.fertility[i] = climateFertility(world, i);
      const limit = world.grassLimit(i);
      world.grass[i] = limit * Math.min(1, 0.35 + world.fertility[i] * 1.3);
      if (world.isDeep(i)) world.fish[i] = fishDensity(world, i);
      else placeOre(world, i, x / w, y / h, veins);
    }
    if ((y & 31) === 31) yield 0.5 + (0.5 * y) / h;
  }
}

function placeOre(world: World, i: number, u: number, v: number, veins: Noise[]): void {
  const land = landHeight(world.height[i]);
  for (let d = DEPOSITS.length - 1; d >= 0; d--) {
    const deposit = DEPOSITS[d];
    if (land < deposit.minHeight) continue;
    const value = veins[d].simplex(u * deposit.frequency, v * deposit.frequency);
    if (value < deposit.threshold) continue;
    world.resource[i] = deposit.resource;
    world.resourceAmount[i] = 60 + (195 * (value - deposit.threshold)) / (1 - deposit.threshold);
    return;
  }
}

/** Shallow coasts feed fish, river mouths and lakes even more. */
export function fishDensity(world: World, i: number): number {
  const depth = world.level[i] - world.height[i];
  const shallow = Math.max(0, 1 - depth / BANDS.deepOcean);
  const fresh = Math.exp(-world.riverDistance[i] / 6);
  if (world.water[i] === WATER.lake) return 130 + 90 * shallow;
  return Math.min(255, 150 * shallow + 105 * fresh * shallow);
}
