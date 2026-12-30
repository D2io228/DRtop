import { TICKS_PER_YEAR } from './time';

/** What people have dug: a dry ditch, a canal with water in it, a drain that takes water away. */
export const DITCH = { none: 0, dug: 1, full: 2, drain: 3 } as const;

/** Ditches that towns dig to thirsty fields and out of bogs. */
export const CANALS = {
  every: 25,
  /** Age of its farming from which a town digs, its people, and the hands more it wants while a ditch is open. */
  age: 2,
  people: 16,
  hands: 2,
  /** Years between two plans, and ditches of one town at most. */
  plans: 3 * TICKS_PER_YEAR,
  most: 3,
  /** Half the side of the land they look at, in tiles, and the longest ditch. */
  look: 20,
  longest: 30,
  /** Moisture below which a field is thirsty, how much of the drought of the last years counts, and thirsty tiles that are worth the work. */
  thirst: 0.5,
  drought: 0.5,
  fields: 5,
  /** Height units (220 m each) that the ground of the way may lie above the water: so deep can they dig, and more with every age in which they learn to lift it. */
  cut: 0.01,
  lifts: 0.006,
  /** What a step costs that climbs one height unit, one over a road, and one through a wood. */
  climb: 60,
  road: 1,
  wood: 0.6,
  /** Tiles on each side that drink from it; share of a drought that it takes off a field, and moisture it gives at least. */
  waters: 3,
  /** A canal ends where it reaches this share of what it could reach at the best place. */
  heart: 0.75,
  saves: 0.85,
  moist: 0.62,
  /** Tiles of bog in the land of a town that are worth a drain, tiles on each side that it dries, how fast in a season, and how dry. */
  bog: 10,
  /** Shortest drain: where the bog lies at the water, the water always comes back. */
  least: 4,
  /** Height of the bog layer from which ground counts as one. */
  wet: 20,
  drains: 3,
  dries: 0.05,
  dry: 0.5,
  /** Strokes of the spade for a tile, and places among which a digger chooses. */
  strokes: 5,
  choice: 4,
  /** Dryness of the ground at the source (0..255) from which a river gives nothing any more. */
  source: 215,
  /** Share of a full basin that a season without a river takes, and one with it gives back. */
  drinks: 0.2,
  fills: 0.5,
  /** Share of an abandoned ditch that falls in every season. */
  silts: 0.06
} as const;
