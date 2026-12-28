import type { System } from '../engine/Scheduler';
import { Crust } from './Crust';

/** The slow forces of a world, in the order in which they work. */
export class Planet {
  readonly crust = new Crust();

  get systems(): System[] {
    return [this.crust];
  }
}
