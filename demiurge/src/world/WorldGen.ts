import { BORDER, EROSION, HYDRO, SEA, STAGES, WATER, type StageId } from '../engine/config';
import { Noise } from '../engine/Noise';
import { domainRng } from '../engine/Rng';
import { deriveBiome, settleGround } from './Biomes';
import { findBeautySpot } from './BeautySpot';
import { Climate } from './Climate';
import type { DeepTime } from './DeepTime';
import type { Past } from './Drift';
import { crumble, erode } from './Erosion';
import { placeFounders } from './Founders';
import { raiseContinents } from './Heightmap';
import { Hydrology } from './Hydrology';
import { Landmass } from './Landmass';
import { lakeName, worldName } from './Names';
import { plantWoods } from './Woods';
import { DX, DY, World, type WorldParams } from './World';

/** One stream per domain, so a change in one stage never shifts the ones after it. */
const DOMAIN = { height: 1, erosion: 2, climate: 3, ground: 4, woods: 5, animals: 6, names: 7 } as const;

/** Everything the simulation keeps from generation, to re-derive the world after edits. */
export interface WorldKit {
  readonly world: World;
  readonly climate: Climate;
  readonly hydrology: Hydrology;
  readonly landmass: Landmass;
  /** The age that has gone by before, if there was one: its plates move on. */
  readonly past?: Past;
}

export function nameFor(seed: number): string {
  return worldName(domainRng(seed, DOMAIN.names));
}

/**
 * The staged pipeline of section 7.2. `advance` works until its time slice is used up, so the
 * page stays alive; the result does not depend on how the work is sliced.
 */
export class WorldGen {
  stage: StageId = STAGES[0].id;
  /** 0..1 over all stages. */
  progress = 0;
  kit: WorldKit | null = null;
  /** Milliseconds per stage. */
  readonly timings: Array<{ stage: StageId; ms: number }> = [];

  private readonly work: Generator<number>;
  private stageStart = 0;
  private stageWeight = 0;
  private readonly totalWeight = STAGES.reduce((sum, s) => sum + s.weight, 0);

  constructor(
    private readonly params: WorldParams,
    private readonly preview = false,
    /** Set when no new world is made, but ages go by in one that was. */
    readonly ages: DeepTime | null = null,
  ) {
    this.work = this.run();
  }

  /** Returns true when the world is ready. */
  advance(budgetMs: number): boolean {
    const start = performance.now();
    let now = start;
    while (now - start < budgetMs) {
      const { done, value } = this.work.next();
      const after = performance.now();
      const last = this.timings.at(-1);
      if (last) last.ms += after - now;
      now = after;
      if (done) {
        this.progress = 1;
        return true;
      }
      this.progress = (this.stageStart + this.stageWeight * value) / this.totalWeight;
    }
    return false;
  }

  /** Without slices, for tests and headless runs. */
  finish(): WorldKit {
    while (!this.advance(Infinity));
    if (!this.kit) throw new Error('World generation ended without a world');
    return this.kit;
  }

  private enter(id: StageId): number {
    this.stage = id;
    this.stageStart = 0;
    for (const stage of STAGES) {
      this.stageWeight = stage.weight;
      if (stage.id === id) break;
      this.stageStart += stage.weight;
    }
    this.timings.push({ stage: id, ms: 0 });
    return 0;
  }

  private *run(): Generator<number> {
    const { params, preview, ages } = this;
    // Another age has other woods and other herds.
    const seed = params.seed.value + (ages?.past.until ?? 0);
    const world = new World(params);
    world.name = nameFor(params.seed.value);
    const climate = new Climate(world, domainRng(seed, DOMAIN.climate));
    const hydrology = new Hydrology(world);
    const landmass = new Landmass(world);

    yield this.enter('height');
    if (ages) yield* ages.run(world, domainRng(seed, DOMAIN.height));
    else if (params.kind === 'generated') yield* raiseContinents(world, domainRng(seed, DOMAIN.height));
    else layFlat(world);

    if (!preview) yield this.enter('erosion');
    if (!preview && params.kind === 'generated') {
      if (!ages) yield* erode(world, domainRng(seed, DOMAIN.erosion));
      yield* crumble(world, EROSION.thermalPasses);
    }

    yield this.enter('rivers');
    if (params.kind === 'generated') landmass.tidyCoast();
    yield* scaled(climate.derive(), 0, 0.2);
    yield* scaled(hydrology.run('shape'), 0.2, 0.55);
    landmass.drownIslets();
    yield* scaled(climate.derive(), 0.55, 0.7);
    if (!preview) {
      // Until rivers and rain agree, so the first live edit changes nothing far away from it.
      yield* scaled(hydrology.run('check'), 0.7, 0.8);
      landmass.drownIslets();
      yield* scaled(climate.derive(), 0.8, 0.85);
      yield* scaled(hydrology.run('check'), 0.85, 0.92);
      landmass.drownIslets();
      yield* scaled(climate.derive(), 0.92, 0.95);
    }
    yield* scaled(landmass.run(), 0.95, 1);
    const names = domainRng(seed, DOMAIN.names + 100);
    for (const lake of world.lakes) lake.name = lakeName(names);

    yield this.enter('biomes');
    yield* settleGround(world, domainRng(seed, DOMAIN.ground));

    if (!preview && params.kind === 'generated') {
      yield this.enter('forests');
      yield* plantWoods(world, domainRng(seed, DOMAIN.woods));
      yield this.enter('animals');
      yield* placeFounders(world, domainRng(seed, DOMAIN.animals));
      yield this.enter('views');
      findBeautySpot(world);
    } else {
      world.beautyX = world.w / 2;
      world.beautyY = world.h / 2;
    }
    this.kit = { world, climate, hydrology, landmass, past: ages?.past };
  }
}

function* scaled(inner: Generator<number>, from: number, to: number): Generator<number> {
  for (const p of inner) yield from + (to - from) * p;
}

/** Blank worlds: open sea, or gentle lowland inside an ocean border. */
function layFlat(world: World): void {
  const { w, h, height, params } = world;
  const rng = domainRng(params.seed.value, DOMAIN.height);
  const wave = rng.float() * 100;
  const noise = new Noise(rng);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const swell = Math.sin(x * 0.05 + wave) * Math.cos(y * 0.043 - wave) * 0.004;
      const i = y * w + x;
      if (params.kind === 'ocean') height[i] = SEA - 0.2 + swell;
      else {
        const edge = Math.min(x, y, w - 1 - x, h - 1 - y) / (w * BORDER);
        const shore = 1.15 + noise.fbm((x / w) * 5, (y / h) * 5, 4) * 0.55;
        height[i] = edge < shore ? SEA - 0.16 * (1 - edge / shore) - 0.002 : SEA + 0.03 + Math.min(0.03, (edge - shore) * 0.05) + swell;
      }
    }
  }
}

export interface WorldStats {
  land: number;
  mountains: number;
  /** River systems, counted at their mouths. */
  rivers: number;
  lakes: number;
  islands: number;
  trees: number;
  /** Should always be 0: rivers that end on dry land, islands and lakes under 3 tiles. */
  brokenRivers: number;
  specks: number;
}

export function worldStats(world: World): WorldStats {
  const { water, height, size } = world;
  let land = 0;
  let mountains = 0;
  let rivers = 0;
  let brokenRivers = 0;
  for (let i = 0; i < size; i++) {
    if (water[i] === WATER.ocean || water[i] === WATER.lake) continue;
    land++;
    if ((height[i] - SEA) / (1 - SEA) > 0.6) mountains++;
    if (water[i] !== WATER.river) continue;
    const next = downstream(world, i);
    if (next < 0 || water[next] === WATER.none) brokenRivers++;
    else if (water[next] !== WATER.river) rivers++;
  }
  let specks = 0;
  for (const tiles of world.landmassTiles) if (tiles < HYDRO.minTiles) specks++;
  for (const lake of world.lakes) if (lake.tiles < HYDRO.minTiles) specks++;
  return {
    land: land / size,
    mountains: land > 0 ? mountains / land : 0,
    rivers,
    lakes: world.lakes.length,
    islands: world.landmassTiles.length,
    trees: world.treeCount,
    brokenRivers,
    specks,
  };
}

/** Index of the tile the water flows to, or -1. */
export function downstream(world: World, i: number): number {
  const d = world.flowDir[i];
  if (d > 7) return -1;
  const x = (i % world.w) + DX[d];
  const y = ((i / world.w) | 0) + DY[d];
  return world.inside(x, y) ? world.index(x, y) : -1;
}

/** Re-derives biomes of a rectangle after an edit. */
export function deriveBiomes(world: World, x0: number, y0: number, x1: number, y1: number): void {
  for (let y = Math.max(0, y0); y < Math.min(world.h, y1); y++) {
    for (let x = Math.max(0, x0); x < Math.min(world.w, x1); x++) deriveBiome(world, y * world.w + x);
  }
}
