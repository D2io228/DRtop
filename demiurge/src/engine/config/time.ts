/** Simulation time. Everything else is written in seconds or years and converted here. */
export const TICKS_PER_SECOND = 20;
export const TICK_MS = 1000 / TICKS_PER_SECOND;

export const SECONDS_PER_YEAR = 30;
export const TICKS_PER_YEAR = SECONDS_PER_YEAR * TICKS_PER_SECOND;

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = (typeof SEASONS)[number];
export const TICKS_PER_SEASON = TICKS_PER_YEAR / SEASONS.length;

/** Game speeds bound to keys 1-5. Pause is a separate flag, so it keeps the chosen speed. */
export const SPEEDS = [1, 2, 5, 10, 25] as const;

/** Slow systems (ecology, economy, statistics) run once per simulated second. */
export const SLOW_TICK = TICKS_PER_SECOND;

export function secondsToTicks(seconds: number): number {
  return Math.max(1, Math.round(seconds * TICKS_PER_SECOND));
}

export function yearsToTicks(years: number): number {
  return Math.max(1, Math.round(years * TICKS_PER_YEAR));
}
