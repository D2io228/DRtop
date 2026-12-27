import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';

/** Slopes that hold, and slopes that do not. */
export class Slopes implements System {
  readonly id = 'slopes';
  readonly every = 10;

  init(): void {
    // Nothing is moving yet.
  }

  tick(): void {
    // Nothing is moving yet.
  }

  /** Factor of safety of the ground of a tile: below 1 it gives way. */
  steadiness(_s: Sim, _i: number): number {
    return 2;
  }

  /** Brings down what lies loose on the slopes around a place. False if nothing there can fall. */
  loosen(_s: Sim, _x: number, _y: number, _radius: number): boolean {
    return false;
  }
}
