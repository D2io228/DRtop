import { FORCES } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { World } from '../world/World';
import type { Push } from './Push';

/** Water where it does not stand or run on other days. */
export class Waters implements System {
  readonly id = 'waters';
  readonly every = 2;
  private world: World | null = null;

  init({ world }: Sim): void {
    this.world = world;
  }

  tick(): void {
    // Rivers that leave their beds are still the business of `sim/Floods`.
  }

  /** Depth of the water above what always stands or runs on a tile, in height units. */
  depthAt(i: number): number {
    return (this.world?.flood[i] ?? 0) / FORCES.flood;
  }

  /** How fast the water of a tile moves, in tiles per second. Returns its speed. */
  currentAt(_i: number, out: Push): number {
    out.x = out.y = 0;
    return 0;
  }

  /** Adds water to a tile: `volume` is the depth it would have there if it stayed. */
  pour(s: Sim, i: number, volume: number): void {
    s.world.wet[i] = Math.min(255, s.world.wet[i] + volume * FORCES.flood);
  }

  /** Lifts the surface of the sea or a lake around a place by `height` in the middle: a wave runs out from there. */
  heave(_s: Sim, _x: number, _y: number, _radius: number, _height: number): void {
    // Waves of the surface come with the step that brings the great wave.
  }
}
