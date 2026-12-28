import { SEASONS, TICKS_PER_SEASON, TICKS_PER_YEAR, type Season } from './config';
import type { System } from './Scheduler';
import type { Sim } from './Sim';

/** Years that had gone by when the ticks of this world began: ages of the earth pass without ticks. */
let past = 0;

/** A world begins, or another age of it. */
export function beginCalendar(years: number): void {
  past = years;
}

/** Year 1 starts in spring at tick 0 of a young world. */
export function yearOf(tick: number): number {
  return past + Math.floor(tick / TICKS_PER_YEAR) + 1;
}

/** First tick of a year. */
export function tickOf(year: number): number {
  return (year - past - 1) * TICKS_PER_YEAR;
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

  tick(s: Sim): void {
    if (s.tick % TICKS_PER_SEASON !== 0) return;
    const year = yearOf(s.tick);
    s.events.emit('season.changed', 0, { season: seasonIndexOf(s.tick), year });
    if (s.tick % TICKS_PER_YEAR === 0) s.events.emit('year.changed', 0, { year });
  }
}
