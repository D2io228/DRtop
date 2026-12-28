import { DROUGHT, EARTH, FIRE, GRASS, GRASS_AIR, RAIN, ROAD, STAGE, TICKS_PER_SEASON, TICKS_PER_YEAR, WATER } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { World } from '../world/World';
import { grassPace } from './Seasons';
import { VISIT_TICKS } from './Vegetation';

/** Ash and scorch are repainted in steps of this size. */
const FADE_STEP = 5;
const SCORCH_FADE = 7;

/** Share of the grass on the driest ground that air of this temperature burns. */
const scald = (air: number): number => GRASS.wither * Math.min(1, (air - GRASS_AIR.hot) / (GRASS_AIR.worst - GRASS_AIR.hot));

/** Grass grows back with the air of the season, rain dries up, ash and scorch marks fade. */
export class Grass implements System {
  readonly id = 'grass';
  readonly every = 1;

  init(): void {}

  tick(s: Sim): void {
    const { world, seasons } = s;
    const { size, water } = world;
    const light = GRASS.season[Math.floor((s.tick % TICKS_PER_YEAR) / TICKS_PER_SEASON)] * (1 - s.planet.veil.dim);
    // Half a period away from the vegetation, so both do not touch the same tiles.
    for (let i = (s.tick + VISIT_TICKS / 2) % VISIT_TICKS; i < size; i += VISIT_TICKS) {
      if (water[i] === WATER.ocean || water[i] === WATER.lake) continue;
      if (world.crop[i] === 0) {
        if (world.ash[i] > 0 || world.scorch[i] > 0) this.fade(world, i);
        if (world.fire[i] === 0 && world.lava[i] === 0 && world.road[i] === ROAD.none) this.grow(world, i, light, seasons.airAt(world, i));
      }
      // What has grown has drunk of the rain first.
      if (world.wet[i] > 0) world.wet[i] = Math.max(0, world.wet[i] - RAIN.drying);
    }
  }

  private fade(world: World, i: number): void {
    const before = (world.ash[i] >> FADE_STEP) + (world.scorch[i] >> FADE_STEP);
    world.ash[i] = Math.max(0, world.ash[i] - FIRE.ashFade);
    world.scorch[i] = Math.max(0, world.scorch[i] - SCORCH_FADE);
    if ((world.ash[i] >> FADE_STEP) + (world.scorch[i] >> FADE_STEP) !== before || world.ash[i] === 0) world.touchGrass(i);
  }

  private grow(world: World, i: number, light: number, air: number): void {
    const heat = air > GRASS_AIR.hot;
    // In great heat the blades of dry land turn brown and thin, and in a drought the ground cannot feed all of it any longer.
    const limit = world.grassLimit(i) * (heat ? 1 - scald(air) * (1 - world.moistureAt(i)) : 1) * (1 - (DROUGHT.grass * world.dry[i]) / 255);
    const grass = world.grass[i];
    if (Math.abs(limit - grass) < 1) return;
    let rate: number;
    if (grass > limit) rate = -GRASS.growth * Math.max(heat ? 0.5 : 0.25, 0.25 + world.dry[i] / 400);
    else {
      const moisture = world.moistureAt(i);
      const pace = grassPace(air);
      if (moisture < GRASS.dryBelow || pace === 0) return;
      rate = GRASS.growth * light * pace * (1 - (EARTH.stunts * world.packed[i]) / 255) * (0.35 + world.fertilityAt(i)) * (0.4 + 0.6 * moisture);
      const stage = world.treeStage[i];
      if (stage === STAGE.mature || stage === STAGE.old) rate /= GRASS.shade;
    }
    const level = world.grassLevel(i);
    world.grass[i] = Math.max(0, Math.min(255, rate > 0 ? Math.min(limit, grass + rate) : Math.max(limit, grass + rate)));
    if (world.grassLevel(i) !== level) world.touchGrass(i);
  }
}
