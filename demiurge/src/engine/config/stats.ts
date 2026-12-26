import { TICKS_PER_SEASON } from './time';

/** What the people of the world can be divided by. */
export const SPLITS = ['realms', 'peoples', 'faiths', 'cultures'] as const;
export type SplitKey = (typeof SPLITS)[number];

/** The record behind the charts: everybody is counted once per season. */
export const TALLY = {
  every: TICKS_PER_SEASON,
  /** Counts it holds. Then every second one of the older half goes: the further back, the coarser. */
  most: 800,
} as const;

/** Years the player can look back; 0 = to the beginning. */
export const SPANS = [0, 100, 25] as const;

/** Everything about the charts, in pixels of the interface (2 CSS px each) where not said otherwise. */
export const CHART = {
  columns: 160,
  rows: 76,
  /** Groups with a color of their own; the smaller ones are put together. */
  bands: 7,
  /** Lines across the chart, and years named below it, at most. */
  lines: 4,
  dates: 5,
  /** Room a name needs inside its band: width of a letter, and height. */
  letter: 3.6,
  name: 8,
  /** Rows of a line of wars, and columns the shortest war takes. */
  war: 4,
  brief: 2,
  /** Wars named in the list, the deadliest first. */
  wars: 5,
  /** Number of the banner color of each people. */
  peoples: [7, 3, 5, 6],
} as const;
