import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';

export type ClimeCause = 'slider' | 'iceAge' | 'heatwave' | 'ash';

/** Something that warms or cools the whole world for a while. */
export interface Clime {
  readonly cause: ClimeCause;
  /** Degrees at its height; it comes and goes softly. */
  readonly degrees: number;
  readonly from: number;
  readonly until: number;
}

/** The climate of the whole world: how far it is from what the world was made with. */
export class Climes implements System {
  readonly id = 'climes';
  readonly every = 20;
  /** Degrees added to every place right now. */
  offset = 0;
  readonly list: Clime[] = [];

  init(): void {
    this.offset = 0;
    this.list.length = 0;
  }

  /** `ticks` = how long it lasts, coming and going included. */
  push(s: Sim, cause: ClimeCause, degrees: number, ticks: number): void {
    this.list.push({ cause, degrees, from: s.tick, until: s.tick + ticks });
  }

  tick(s: Sim): void {
    let sum = 0;
    for (let k = this.list.length - 1; k >= 0; k--) {
      const { degrees, from, until } = this.list[k];
      if (s.tick >= until) this.list.splice(k, 1);
      else sum += degrees * Math.min(1, (4 * (s.tick - from)) / (until - from), (4 * (until - s.tick)) / (until - from));
    }
    this.offset = sum;
  }
}
