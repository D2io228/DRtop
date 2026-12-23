import { CROP, CROP_STAGES, STAGE, TICKS_PER_SEASON, TICKS_PER_YEAR, TRADE } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';

const { every, grow, season: SEASON, rot } = TRADE.crop;

/** 0 bare furrows, 1 sprouts, 2 green blades, 3 tall stalks, 4 ripe. */
export function cropStage(crop: number): number {
  let stage = 0;
  while (stage < CROP_STAGES.length && crop >= CROP_STAGES[stage]) stage++;
  return stage;
}

/** What farmers have sown grows with the soil, the rain and the season. */
export class Fields implements System {
  readonly id = 'fields';
  readonly every = every;

  init(): void {}

  tick(s: Sim): void {
    const { world, rng } = s;
    const pace = SEASON[Math.floor((s.tick % TICKS_PER_YEAR) / TICKS_PER_SEASON)];
    for (const b of s.buildings.list) {
      for (let k = 0; k < b.land.length; k++) {
        const i = b.land[k];
        const crop = world.crop[i];
        if (crop < CROP.sown) continue;
        let next: number = crop;
        if (world.fire[i] !== 0 || world.treeStage[i] !== STAGE.none) next = CROP.tilled;
        else if (crop >= CROP.ripe) next = pace === 0 && rng.float() < rot ? CROP.tilled : crop;
        else next = Math.min(CROP.ripe, crop + grow * pace * (0.45 + 0.7 * world.fertilityAt(i)) * (0.6 + 0.5 * world.moistureAt(i)) + rng.float());
        world.crop[i] = next;
        if (cropStage(next) !== cropStage(crop)) world.touchGrass(i);
      }
    }
  }
}
