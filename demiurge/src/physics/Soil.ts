import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { World } from '../world/World';

/** Runs until every tile has been looked at once. */
const VISITS = 20;

/** The water in the ground. It decides what runs off, what grows, and which slope still holds. */
export class Soil implements System {
  readonly id = 'soil';
  readonly every = 5;
  private turn = 0;

  init({ world }: Sim): void {
    this.turn = 0;
    for (let i = 0; i < world.size; i++) world.soak[i] = usual(world, i);
  }

  tick({ world }: Sim): void {
    this.turn = (this.turn + 1) % VISITS;
    for (let i = this.turn; i < world.size; i += VISITS) world.soak[i] += Math.trunc((Math.min(255, usual(world, i) + world.wet[i]) - world.soak[i]) / 4);
  }
}

/** What the climate alone keeps in the ground. */
const usual = (world: World, i: number): number => (world.isDeep(i) ? 255 : world.moisture[i] * 130 * (1 - world.dry[i] / 300));
