import { BIOMES, LIGHTNING, REFERENCE_AREA, STAGE, TICKS_PER_SEASON, TICKS_PER_YEAR } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { spotOf, strike } from './Strike';

/** Dry lightning: summers set forests on fire without any help from the player. */
export class Storms implements System {
  readonly id = 'storms';
  readonly every = 1;
  strikes = 0;

  init(): void {
    this.strikes = 0;
  }

  tick(s: Sim): void {
    const { world, rng, fire } = s;
    const summer = Math.floor((s.tick % TICKS_PER_YEAR) / TICKS_PER_SEASON) === 1;
    const rate = (LIGHTNING.perSummer / TICKS_PER_SEASON) * (summer ? 1 : LIGHTNING.offSeason);
    if (rng.float() >= rate * (world.size / REFERENCE_AREA)) return;
    // Of many places the driest wooded one wins.
    let best = -1;
    let bestDry: number = LIGHTNING.minDryness;
    for (let n = 0; n < LIGHTNING.samples; n++) {
      const i = rng.int(0, world.size - 1);
      if (BIOMES[world.biome[i]].flammable === 0) continue;
      const stage = world.treeStage[i];
      const dry = fire.flammability(world, i) * (stage === STAGE.none ? 0.8 : 1.2) * rng.range(0.8, 1.2);
      if (dry > bestDry) {
        bestDry = dry;
        best = i;
      }
    }
    if (best < 0) return;
    this.strikes++;
    strike(s, ...spotOf(world, best));
  }
}
