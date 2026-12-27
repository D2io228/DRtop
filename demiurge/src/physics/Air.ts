import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { Push } from './Push';

/** The wind at a place. `sim/Wind` says how the air of the whole world moves; this says what becomes of it here. */
export class Air implements System {
  readonly id = 'air';
  readonly every = 4;
  private x = 0;
  private y = 0;

  init(s: Sim): void {
    this.tick(s);
  }

  tick({ wind }: Sim): void {
    this.x = wind.x * wind.strength;
    this.y = wind.y * wind.strength;
  }

  /** The wind at a place as a vector, 1 = a full gale. Returns its force. */
  at(_x: number, _y: number, out: Push): number {
    out.x = this.x;
    out.y = this.y;
    return Math.hypot(this.x, this.y);
  }

  forceAt(_x: number, _y: number): number {
    return Math.hypot(this.x, this.y);
  }

  /** The same with the gust of this moment: what a wall or a trunk has to stand. */
  gustAt(x: number, y: number): number {
    return this.forceAt(x, y);
  }
}
