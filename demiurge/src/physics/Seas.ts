import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { Push } from './Push';

/** The sea and its waves. */
export class Seas implements System {
  readonly id = 'seas';
  readonly every = 4;
  private s: Sim | null = null;

  init(s: Sim): void {
    this.s = s;
  }

  tick(): void {
    // The waves are those of the storms above them.
  }

  /** Height of the waves at a place, 1 = the wildest sea of an ordinary storm. */
  heightAt(x: number, y: number): number {
    const { s } = this;
    return s ? Math.max(s.weather.thunderAt(x, y), s.blizzards.at(s, x, y)) : 0;
  }

  /** Where the waves go, as a vector as long as they are high. Returns their height. */
  swellAt(x: number, y: number, out: Push): number {
    const { s } = this;
    const high = this.heightAt(x, y);
    out.x = (s?.wind.x ?? 1) * high;
    out.y = (s?.wind.y ?? 0) * high;
    return high;
  }

  /** How far the sea stands above its usual level, in height units. */
  surgeAt(_x: number, _y: number): number {
    return 0;
  }
}
