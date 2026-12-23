import { FIRE, GRASS, RAIN, ROAD, STAGE, TICKS_PER_SEASON, TICKS_PER_YEAR, WATER } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { World } from '../world/World';
import { VISIT_TICKS } from './Vegetation';

/** Ash and scorch are repainted in steps of this size. */
const FADE_STEP = 5;
const SCORCH_FADE = 7;

/** Grass grows back, rain dries up, ash and scorch marks fade. */
export class Grass implements System {
  readonly id = 'grass';
  readonly every = 1;

  init(): void {}

  tick(s: Sim): void {
    const { world } = s;
    const { size, water } = world;
    const season = Math.floor((s.tick % TICKS_PER_YEAR) / TICKS_PER_SEASON);
    // Half a period away from the vegetation, so both do not touch the same tiles.
    for (let i = (s.tick + VISIT_TICKS / 2) % VISIT_TICKS; i < size; i += VISIT_TICKS) {
      if (water[i] === WATER.ocean || water[i] === WATER.lake || world.crop[i] > 0) continue;
      if (world.wet[i] > 0) world.wet[i] = Math.max(0, world.wet[i] - RAIN.drying);
      if (world.ash[i] > 0 || world.scorch[i] > 0) this.fade(world, i);
      if (world.fire[i] === 0 && world.road[i] === ROAD.none) this.grow(world, i, season);
    }
  }

  private fade(world: World, i: number): void {
    const before = (world.ash[i] >> FADE_STEP) + (world.scorch[i] >> FADE_STEP);
    world.ash[i] = Math.max(0, world.ash[i] - FIRE.ashFade);
    world.scorch[i] = Math.max(0, world.scorch[i] - SCORCH_FADE);
    if ((world.ash[i] >> FADE_STEP) + (world.scorch[i] >> FADE_STEP) !== before || world.ash[i] === 0) world.touchGrass(i);
  }

  private grow(world: World, i: number, season: number): void {
    const limit = world.grassLimit(i);
    const grass = world.grass[i];
    if (Math.abs(limit - grass) < 1) return;
    let rate: number;
    if (grass > limit) rate = -GRASS.growth * 0.25;
    else {
      const moisture = world.moistureAt(i);
      if (moisture < GRASS.dryBelow || (season === 3 && world.temperature[i] < GRASS.frost)) return;
      rate = GRASS.growth * GRASS.season[season] * (0.35 + world.fertilityAt(i)) * (0.4 + 0.6 * moisture);
      const stage = world.treeStage[i];
      if (stage === STAGE.mature || stage === STAGE.old) rate /= GRASS.shade;
    }
    const level = world.grassLevel(i);
    world.grass[i] = Math.max(0, Math.min(255, rate > 0 ? Math.min(limit, grass + rate) : Math.max(limit, grass + rate)));
    if (world.grassLevel(i) !== level) world.touchGrass(i);
  }
}
