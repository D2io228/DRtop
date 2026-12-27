import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';

/** Kinds of loose bodies. Part of the save format: only append. */
export const THINGS = ['log', 'boulder', 'plank', 'barrel', 'crate', 'thatch', 'floe'] as const;
export type ThingId = (typeof THINGS)[number];

/** Loose bodies: what rolls, floats, flies and lies about. */
export class Things implements System {
  readonly id = 'things';
  readonly every = 1;

  init(): void {
    // Nothing lies about yet.
  }

  tick(): void {
    // Nothing lies about yet.
  }

  /** Puts a body into the world, with a speed in tiles per second. Returns its number, or -1 if there is no room for more. */
  drop(_s: Sim, _kind: ThingId, _x: number, _y: number, _z = 0, _vx = 0, _vy = 0, _vz = 0): number {
    return -1;
  }

  /** A blow that runs outward from a place throws all bodies within `radius`. */
  shove(_s: Sim, _x: number, _y: number, _radius: number, _force: number): void {
    // Nothing lies about yet.
  }
}
