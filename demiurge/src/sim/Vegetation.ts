import { BIOME, BIOMES, CLIME, ROAD, SEASONS, STAGE, TICKS_PER_SEASON, TICKS_PER_YEAR, TREE, TREES, VEGETATION, WATER, WOODS } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { Push } from '../physics/Push';
import type { World } from '../world/World';
import { speciesFor, stageVisits } from '../world/Woods';
import { setTree, treesAround } from './Trees';

/** Ticks between two visits of the same tile. */
export const VISIT_TICKS = TICKS_PER_YEAR / VEGETATION.visitsPerYear;

/** How willingly trees spread into each biome: its share of woods, softened. */
const WELCOME = Float32Array.from(BIOMES, (b) => Math.sqrt(WOODS[b.key]?.density ?? 0));
const WOODED = Uint8Array.from(BIOMES, (b) => ((WOODS[b.key]?.density ?? 0) > 0.45 ? 1 : 0));

/** Fruit on a berry bush. */
export const FRUIT = { none: 0, ripe: 1, eaten: 2 } as const;

/** Trees grow old, die, sow and come back after fires. A fixed slice of tiles per tick. */
export class Vegetation implements System {
  readonly id = 'vegetation';
  readonly every = 1;
  /** Since the world began: trees sown and dead, for statistics. */
  sown = 0;
  private s: Sim | null = null;
  private readonly draft: Push = { x: 0, y: 0 };

  init(s: Sim): void {
    this.s = s;
    this.sown = 0;
  }

  tick(s: Sim): void {
    const { world, rng, seasons } = s;
    const { size, treeStage, treeAge, treeSpecies } = world;
    const season = Math.floor((s.tick % TICKS_PER_YEAR) / TICKS_PER_SEASON);
    // Stepping by the period visits scattered tiles instead of a line that sweeps over the map.
    for (let i = s.tick % VISIT_TICKS; i < size; i += VISIT_TICKS) {
      const stage = treeStage[i];
      if (stage === STAGE.none) {
        // Birds and wind bring a seed now and then, so burnt forests return even without neighbors.
        if (WOODED[world.biome[i]] === 1 && rng.float() < VEGETATION.stray) this.sowStray(world, i);
        continue;
      }
      const species = treeSpecies[i];
      treeAge[i]++;
      if (stage === STAGE.mature || stage === STAGE.old) {
        if (rng.float() < TREES[species].seedChance / VEGETATION.visitsPerYear) this.sow(s, i, species);
        if (species === TREE.berry) this.ripen(world, i, season, seasons.airAt(world, i));
      }
      if (stage === STAGE.sapling && rng.float() < this.misfit(world, i, species)) {
        setTree(world, i, 0, STAGE.none);
        continue;
      }
      if ((stage === STAGE.mature || stage === STAGE.old) && this.strange(world, i, species) && rng.float() < CLIME.trees.dies / VEGETATION.visitsPerYear) {
        setTree(world, i, species, species === TREE.berry || species === TREE.cactus ? STAGE.log : STAGE.snag);
        continue;
      }
      const x = i % world.w;
      const y = (i / world.w) | 0;
      if (treeAge[i] >= this.span(species, stage, x, y)) this.advance(s, i, x, y, species, stage);
    }
  }

  /** The climate has left this tree behind: it is far too cold or too hot for it by now. */
  private strange(world: World, i: number, species: number): boolean {
    if (this.s?.kit.climate.shift === 0) return false;
    const { warmth } = TREES[species];
    const t = world.temperature[i];
    return t < warmth[0] - CLIME.trees.slack || t > warmth[1] + CLIME.trees.slack;
  }

  /** Visits this stage lasts. */
  private span(species: number, stage: number, x: number, y: number): number {
    if (stage <= STAGE.old) return stageVisits(species, stage, x, y);
    return (stage === STAGE.log ? VEGETATION.logYears : VEGETATION.snagYears) * VEGETATION.visitsPerYear;
  }

  private advance(s: Sim, i: number, x: number, y: number, species: number, stage: number): void {
    const { world, effects } = s;
    switch (stage) {
      case STAGE.sapling:
        setTree(world, i, species, STAGE.mature);
        effects.burst('leaves', x + 0.5, y + 0.5, 0.4, 1);
        return;
      case STAGE.mature:
        return setTree(world, i, species, STAGE.old);
      case STAGE.old:
        // Bushes and cacti simply wither; tall trees stay standing for a while.
        return setTree(world, i, species, species === TREE.berry || species === TREE.cactus ? STAGE.log : STAGE.snag);
      case STAGE.snag:
      case STAGE.charred:
        setTree(world, i, species, STAGE.log);
        effects.burst('dust', x + 0.5, y + 0.6, 0.5);
        return;
      default:
        world.fertility[i] = Math.min(1, world.fertility[i] + VEGETATION.logFertility);
        setTree(world, i, 0, STAGE.none);
    }
  }

  /** Chance per visit that a sapling dies because its place does not suit it. */
  private misfit(world: World, i: number, species: number): number {
    return this.suits(world, i, species) > 0 ? 0 : VEGETATION.misfit / VEGETATION.visitsPerYear;
  }

  /** 0 = cannot live here … 1 = ideal climate, soil and neighborhood. */
  private suits(world: World, i: number, species: number): number {
    const def = TREES[species];
    const t = world.temperature[i];
    const m = world.moistureAt(i);
    if (t < def.warmth[0] || t > def.warmth[1] || m < def.wetness[0] || m > def.wetness[1]) return 0;
    const fertility = world.fertilityAt(i);
    if (fertility < def.minFertility) return 0;
    const biome = world.biome[i];
    if (species === TREE.palm ? biome !== BIOME.beach && biome !== BIOME.jungle && biome !== BIOME.savanna : biome === BIOME.beach) return 0;
    if (species === TREE.cactus) return biome === BIOME.desert ? 0.6 : 0;
    if (species !== TREE.palm && this.s && this.s.seas.shore.salty(this.s.seas, world, (i % world.w) + 0.5, Math.floor(i / world.w) + 0.5)) return 0;
    return WELCOME[biome] * Math.min(1, 0.45 + fertility);
  }

  private sow(s: Sim, i: number, species: number): void {
    const { world, rng } = s;
    const def = TREES[species];
    const r = def.seedRadius;
    let dx = rng.range(-r, r);
    let dy = rng.range(-r, r);
    if (def.windborne) {
      s.air.at((i % world.w) + 0.5, Math.floor(i / world.w) + 0.5, this.draft);
      dx += this.draft.x * r;
      dy += this.draft.y * r;
    }
    const x = (i % world.w) + Math.round(dx);
    const y = ((i / world.w) | 0) + Math.round(dy);
    if (world.inside(x, y)) this.root(world, y * world.w + x, x, y, species);
  }

  private sowStray(world: World, i: number): void {
    const { s } = this;
    if (!s) return;
    const species = speciesFor(world, i, s.rng.float());
    if (species !== TREE.none) this.root(world, i, i % world.w, (i / world.w) | 0, species);
  }

  /** A seed lands. Pioneers love fresh ash, slow species wait until it is gone. */
  private root(world: World, i: number, x: number, y: number, species: number): void {
    const { s } = this;
    if (!s || world.water[i] !== WATER.none || world.treeStage[i] !== STAGE.none || world.fire[i] !== 0 || world.lava[i] !== 0 || world.building[i] !== 0 || world.field[i] !== 0 || world.road[i] !== ROAD.none) return;
    let chance = this.suits(world, i, species);
    if (chance === 0) return;
    if (world.ash[i] > 0) chance *= TREES[species].pioneer ? VEGETATION.ashPioneer : VEGETATION.ashOther;
    if (s.rng.float() >= chance || treesAround(world, x, y) > VEGETATION.maxNeighbors) return;
    setTree(world, i, species, STAGE.sapling);
    this.sown++;
  }

  /** Berries need the light of summer and autumn, and mild air. */
  private ripen(world: World, i: number, season: number, air: number): void {
    const warm = (SEASONS[season] === 'summer' || SEASONS[season] === 'autumn') && air > VEGETATION.berryAir;
    const fruit = world.berries[i];
    if (warm && fruit === FRUIT.none) {
      world.berries[i] = FRUIT.ripe;
      world.touchTree(i);
    } else if (!warm && fruit !== FRUIT.none) {
      world.berries[i] = FRUIT.none;
      if (fruit === FRUIT.ripe) world.touchTree(i);
    }
  }
}
