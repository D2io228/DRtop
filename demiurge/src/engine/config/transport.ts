import { GOOD } from './civ';

/** Horses, carts and what they carry. */
export const HORSES = {
  /** Horses a stable has room for; those a town likes to keep per head. */
  stalls: 8,
  keep: 0.09,
  /** Measures of grain one eats in a year, and how much of it by season: in summer there is grass. */
  eats: 2.4,
  fodder: [0.6, 0.2, 0.9, 2.3],
  /** Foals per pair and spring when they are well fed, share that dies in a year, and of those that starve. */
  foals: 0.45,
  dies: 0.05,
  starves: 0.4,
  /** Meat a hungry town makes of a horse. */
  meat: 16,
  /** Tiles around the town in which wild ones are caught, those always left to run free, chance per throw of the rope, and throws. */
  reach: 34,
  spare: 8,
  luck: 0.22,
  throws: 14,
  /** Strokes until a young horse takes a saddle. */
  breaks: 12,
} as const;

/** Goods that need much room: one mule carries little of them, a cart as much as of anything else. */
export const BULKY: ReadonlySet<number> = new Set((['grain', 'wood', 'stone', 'ore', 'flour', 'boards', 'furniture', 'clay', 'grapes', 'carts'] as const).map((key) => GOOD[key]));

/**
 * Ways to carry goods over land: what one of them takes as a share of the bag of a trader, how much of that when
 * the goods are bulky, its speed, and how it copes without a road and on soft ground.
 */
export const VEHICLES = [
  { key: 'mule', holds: 0.6, bulk: 0.5, pace: 1, rough: 1, soft: 0.9, horses: 0, carts: 0 },
  { key: 'horse', holds: 0.8, bulk: 0.5, pace: 1.35, rough: 0.95, soft: 0.8, horses: 1, carts: 0 },
  { key: 'cart', holds: 2.4, bulk: 1, pace: 1.12, rough: 0.72, soft: 0.5, horses: 1, carts: 1 },
] as const;
export type VehicleKey = (typeof VEHICLES)[number]['key'];
export const VEHICLE = Object.fromEntries(VEHICLES.map(({ key }, n) => [key, n])) as Record<VehicleKey, number>;

export const RIDING = {
  /** How much faster somebody is on horseback; ticks between two looks at who needs a horse. */
  pace: 1.65,
  every: 20,
  /** Share of a cart that a journey wears out. */
  wear: 0.08,
  /** Tiles a lighthouse shines, share of the water it keeps out of ships, and how much rougher a sea they dare to leave for. */
  shines: 36,
  guides: 0.5,
  dares: 1.25,
  /** How much faster hammers go in a shipyard. */
  yard: 1.7,
} as const;
