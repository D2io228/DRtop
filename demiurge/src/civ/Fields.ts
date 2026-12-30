import { CANALS, CROP, CROP_STAGES, DROUGHT, FLOOD, HARVEST, STAGE, TICKS_PER_SEASON, TICKS_PER_YEAR, TRADE } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { cropPace, swingAt } from '../sim/Seasons';

const { every, grow, season: SEASON, rot } = TRADE.crop;

/** 0 bare furrows, 1 sprouts, 2 green blades, 3 tall stalks, 4 ripe. */
export function cropStage(crop: number): number {
  let stage = 0;
  while (stage < CROP_STAGES.length && crop >= CROP_STAGES[stage]) stage++;
  return stage;
}

const bounties = new Map<number, number>();

/** What a field brings in a year where this is the mean temperature, compared with mild land. */
export function bountyOf(mean: number): number {
  const degrees = Math.round(mean);
  let known = bounties.get(degrees);
  if (known === undefined) bounties.set(degrees, (known = growthOf(degrees) / growthOf(HARVEST.mild)));
  return known;
}

/** Sum of a year's growth. */
function growthOf(mean: number): number {
  let sum = 0;
  for (let tick = 0; tick < TICKS_PER_YEAR; tick += every) sum += SEASON[Math.floor(tick / TICKS_PER_SEASON)] * cropPace(mean + swingAt(tick));
  return sum;
}

/** What farmers have sown grows with the soil, the rain, and the light and the air of the season. */
export class Fields implements System {
  readonly id = 'fields';
  readonly every = every;

  init(): void {}

  tick(s: Sim): void {
    const { world, rng, seasons } = s;
    const light = SEASON[Math.floor((s.tick % TICKS_PER_YEAR) / TICKS_PER_SEASON)] * (1 - s.planet.veil.dim);
    for (const b of s.buildings.list) {
      for (let k = 0; k < b.land.length; k++) {
        const i = b.land[k];
        const crop = world.crop[i];
        if (crop < CROP.sown) continue;
        const ripe = crop >= CROP.ripe;
        const pace = world.flood[i] >= FLOOD.wet ? 0 : cropPace(seasons.airAt(world, i)) * (1 - (DROUGHT.crops * world.dry[i] * (1 - CANALS.saves * world.watered[i])) / 255);
        let next: number;
        if (world.fire[i] !== 0 || world.treeStage[i] !== STAGE.none) next = CROP.tilled;
        // Frost lets green blades rest until it thaws, and what is ripe rot.
        else if (ripe !== (pace === 0)) continue;
        else if (ripe) {
          if (rng.float() >= rot) continue;
          next = CROP.tilled;
        } else {
          const step = grow * light * pace * (0.45 + 0.7 * world.fertilityAt(i)) * (0.6 + 0.5 * Math.max(CANALS.moist * world.watered[i], world.moistureAt(i)));
          // The layer holds whole numbers: chance carries the rest.
          next = Math.min(CROP.ripe, Math.floor(crop + step + rng.float()));
        }
        world.crop[i] = next;
        if (cropStage(next) !== cropStage(crop)) world.touchGrass(i);
      }
    }
  }
}
