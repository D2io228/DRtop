import type { RampId } from './palette';

/** The course of a year (Phase 5): air, snow, and the colors of everything that grows. */
export const YEAR = {
  /** Degrees by which the air of midsummer and of midwinter differ from the mean of the year. */
  swing: 10,
  /** Share of the year at which it is warmest: heat lags behind the sun. */
  warmest: 0.4,
  /** Snow lies where the mean temperature is below `middle` ± `reach`; both ends of the year in °C. */
  snow: { middle: -1, reach: 14, coldest: 0.9, soft: 5.5 },
  /** What is trodden, plowed or built keeps this share of the snow. */
  trodden: 0.55,
  /** Cover (0..1) from which rivers freeze and snow lies thick enough to hold everything back. */
  ice: 0.62,
  deep: 0.5,
} as const;

/** How something grows by the air around it: nothing below `none`, all it can from `good` to `hot`, `burnt` of it from `worst` on. */
export interface AirCurve {
  readonly none: number;
  readonly good: number;
  readonly hot: number;
  readonly worst: number;
  readonly burnt: number;
}
export const CROP_AIR = { none: 2, good: 10, hot: 33, worst: 44, burnt: 0.25 } as const satisfies AirCurve;
/** Grass wakes earlier than grain and tires of the heat sooner. */
export const GRASS_AIR = { none: 0, good: 11, hot: 30, worst: 44, burnt: 0.35 } as const satisfies AirCurve;

/** Mean temperature of the land whose harvests all others are compared with, and the share of them that people count on even at the pole. */
export const HARVEST = { mild: 14, least: 0.12 } as const;

/** Repainting for the season. */
export const SEASON_LOOK = {
  /** Different palettes per year, and the least time between two repaints. */
  steps: 96,
  everyMs: 400,
  /** Time per frame for it: on screen, for what is far behind, and for the map behind the minimap. */
  budgetMs: 0.7,
  urgentMs: 2.5,
  mapMs: 0.15,
} as const;

/** Colors of a ramp in the middle of spring, summer, autumn and winter; null = its own. */
export type Turn = readonly [spring: string | null, summer: string | null, autumn: string | null, winter: string | null];

/** What grows on the ground turns with the year. Everything else keeps its color. */
export const GROUND_TURNS: Partial<Record<RampId, Turn>> = {
  grassland: ['#78b94c', null, '#a99c4b', '#8e955f'],
  forestFloor: ['#4f8c3f', null, '#98682f', '#6b6447'],
  hills: ['#87a557', null, '#a78c4e', '#8b8768'],
  savanna: ['#a6b352', null, '#c0a64c', '#b7a05b'],
  swamp: ['#537648', null, '#6f6a40', '#5b5e48'],
  taiga: ['#42745a', null, '#596a48', '#4b6355'],
  tundra: ['#93ad80', null, '#b08657', '#97957f'],
};

/** Crowns that shed their leaves, one row for each of the four variants of a tree: spring, autumn. */
export const LEAF_TURNS = {
  oakLeaf: [['#7dbb4c', '#c04a2c'], ['#f0c3cf', '#d8892c'], ['#8cc254', '#e0ab30'], ['#e79ab6', '#a4532a']],
  birchLeaf: [['#a5cc58', '#e3b83a'], ['#b3d468', '#dca032'], ['#9cc850', '#ecc650'], ['#aed062', '#cf8a2e']],
} as const satisfies Partial<Record<RampId, ReadonlyArray<readonly [spring: string, autumn: string]>>>;

/** Bare twigs, and when the crowns turn: seasons since the beginning of spring. */
export const FOLIAGE = {
  twigs: '#6a5648',
  /** Leaves open, blossoms fall, leaves turn, are all red, have fallen. */
  open: 0.16,
  green: 1.05,
  turning: 2.02,
  red: 2.32,
  bare: 2.86,
  /** The last tree of a kind follows the first one after this time. */
  spread: 0.42,
  /** In lands with a warmer mean nothing is ever shed; single trees differ by up to half of `border` degrees. */
  evergreen: 19.5,
  border: 3,
} as const;

/** What comes loose from trees close to the camera. */
export const LITTER = {
  /** Gust from which green trees lose something, or the snow on them. */
  from: 0.3,
  /** Tiles looked at per second for each tile in the picture, and at most; only grown trees lose something. */
  tries: 0.45,
  most: 800,
  /** Chance that a tree loses something when it is looked at: in calm air, and in the strongest gust. */
  green: [0, 0.02],
  blossom: [0.5, 1],
  turning: [0.06, 0.4],
  autumn: [0.3, 1],
  snow: [0, 0.16],
} as const;

/** How single trees and roofs go from one look to the next, seen from close by. */
export const TURNING = {
  /** Every tree has its own day: the latest follows the earliest after this time (seasons). A change takes twice `fade`. */
  delay: 0.2,
  fade: 0.07,
  /** Share of snow on the ground from which it is seen on trees and roofs, and how much more the last one needs. */
  dusted: [0.26, 0.18],
  snowy: [0.52, 0.2],
  snowFade: 0.06,
  /** The picture follows the season in this time (ms). */
  easeMs: 180,
  /** With more tiles in view, single trees change at once instead of fading: they are tiny then, and there are thousands. */
  softTiles: 4000,
  /** Baking the looks of plants (ms per frame): in the background, and for what is already on screen. */
  warmMs: 0.3,
  /** So many sprites are put on the sheet together. */
  batch: 40,
  urgentMs: 2,
} as const;
