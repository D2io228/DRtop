import { TICKS_PER_SEASON } from './time';

/** How far the influence of a settlement reaches, and how the land is divided. */
export const TERRITORY = {
  /** Tiles around a camp, what the root of its people and every rank add. */
  base: 8,
  perHead: 1.35,
  perRank: 1.5,
  /** Ticks between two surveys, and tiles examined per tick. */
  every: TICKS_PER_SEASON,
  perTick: 900,
  /** How much slower influence spreads: over rivers, open water and high mountains; and how ragged its edge is. */
  river: 1.7,
  water: 2.6,
  mountain: 1.6,
  rough: 0.4,
  /** Land that is held already is cheaper to keep. */
  held: 0.85,
} as const;

/** Crowded settlements send people out to found new ones. */
export const EXPAND = {
  /** People from which each race feels crowded, and years between two treks of one city. */
  crowd: { human: 42, elf: 26, dwarf: 52, orc: 34 },
  years: { human: 4, elf: 8, dwarf: 6, orc: 3 },
  /** Settlers in a group, and what they take along. */
  party: 6,
  food: 30,
  wood: 24,
  /** Distance of new places from the old one, places compared, and the least worth of one. */
  from: 32,
  to: 84,
  tries: 90,
  least: 0.34,
  /** What every tile of distance costs, against the worth of a place (0..1). */
  far: 0.0022,
  /** Years after which a trek gives up, pace, and how much its people want to arrive. */
  giveUp: 4,
  haste: 1.15,
  /** Those who run from an enemy do not look back. */
  flight: 1.5,
  wish: 0.62,
  /** Tiles from the goal at which it is reached, and at which latecomers join. */
  there: 2.4,
  join: 7,
  /** Share of their life after which people stay where they are. */
  oldest: 0.5,
} as const;

/** Borders, names and the political map. */
export const BORDERS = {
  /** Opacity of the inner tint by distance from the border in tiles. */
  tint: [0.52, 0.34, 0.17],
  /** Tiles the line runs inside the border, and passes of smoothing. */
  inset: 0.3,
  smooth: 2,
  /** Line in CSS pixels: width, dash, gap, dark rim; and its width in tiles close up. */
  width: 2.1,
  dash: 7,
  gap: 4.5,
  rim: 1.4,
  near: 0.1,
  /** Milliseconds per frame spent on a new survey. */
  budgetMs: 1.5,
  /** The finished lines are kept in a picture this much larger than the view (CSS pixels). */
  margin: 160,
} as const;

/** Names of settlements: size in CSS pixels by rank, zoom below which small ones are left out. */
export const CITY_NAMES = {
  size: [11, 12, 12, 14, 15, 17, 20],
  leastZoom: [3.2, 2, 1.2, 0, 0, 0, 0],
  /** Tiles above the plaza, and pixels between two names. */
  above: 5,
  apart: 3,
  /** Names fade while the camera is very close. */
  fadeFrom: 26,
  fadeTo: 44,
  faint: 0.55,
} as const;

/** The map of good places: one value per cell of this many tiles, and rows worked out per frame. */
export const SITE_MAP = { cell: 4, rowsPerFrame: 12, claimed: 0.4 } as const;

/** `civtest`: what two people must have made of a world after so many years. */
export const CIV_TEST = {
  seeds: 3,
  years: 60,
  cities: 3,
  /** Tiles of trodden path and road per head: elves tread lightly, but they too have their ways. */
  ways: 0.25,
  /** They are set down this close to the most beautiful spot, and to each other. */
  reach: 14,
  near: 3,
} as const;
