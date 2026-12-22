import { SEASONS, TICKS_PER_SEASON, TICKS_PER_YEAR, type Season } from './config';
import type { Game } from './Game';
import type { System } from './Scheduler';

/** Year 1 starts in spring at tick 0. */
export function yearOf(tick: number): number {
  return Math.floor(tick / TICKS_PER_YEAR) + 1;
}

export function seasonIndexOf(tick: number): number {
  return Math.floor((tick % TICKS_PER_YEAR) / TICKS_PER_SEASON);
}

export function seasonOf(tick: number): Season {
  return SEASONS[seasonIndexOf(tick)];
}

/** 0 at the first tick of the season, approaching 1 at its end. */
export function seasonProgress(tick: number): number {
  return (tick % TICKS_PER_SEASON) / TICKS_PER_SEASON;
}

/** Announces new seasons and years. */
export class Calendar implements System {
  readonly id = 'calendar';
  readonly every = 1;

  init(): void {}

  tick(g: Game): void {
    if (g.tick % TICKS_PER_SEASON !== 0) return;
    const year = yearOf(g.tick);
    g.events.emit('season.changed', 0, { season: seasonIndexOf(g.tick), year });
    if (g.tick % TICKS_PER_YEAR === 0) g.events.emit('year.changed', 0, { year });
  }
}
