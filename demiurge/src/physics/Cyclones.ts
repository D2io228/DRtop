import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';

/** A great storm: an eye, walls of cloud around it, a name and a way. */
export interface Cyclone {
  readonly id: number;
  readonly name: string;
  x: number;
  y: number;
  /** Tiles from the eye to the strongest wind, and that wind (1 = a full gale). */
  radius: number;
  force: number;
}

/** Great storms that are born over warm seas. */
export class Cyclones implements System {
  readonly id = 'cyclones';
  readonly every = 4;
  readonly list: Cyclone[] = [];

  init(): void {
    this.list.length = 0;
  }

  tick(): void {
    // None is under way.
  }

  /** One gathers near a place and comes over it. `size` = that of the brush, 1..20. */
  call(_s: Sim, _x: number, _y: number, _size: number): Cyclone | null {
    return null;
  }
}
