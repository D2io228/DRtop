/** What the living do about water that comes over the land: they run uphill, and towns remember. */
export const WATCH = {
  /** Ticks between two looks of the towns. */
  every: 10,
  /** Tiles at which water that rises is frightening, and from which depth above its usual surface (height units) the sea is. */
  near: 3,
  looks: [1.3, 2.6],
  swell: 0.0035,
  /** How far uphill somebody looks for dry ground, in tiles. */
  uphill: [4, 8],
  /** Ticks without a flood after which the next one is another one. */
  apart: 300,
  /** Years after which nobody is left who has seen it. */
  forgets: 90,
  /** Tiles from the plaza to safe ground at most, its height above the mark, and tiles around it on which people stand. */
  climb: 44,
  margin: 0.0012,
  stand: 2.6,
  /** Members farther from the plaza than this do not hear the bells. */
  heard: 48,
  /** The bells ring this long after the last sign, at most so long, and then not again for a while (ticks). */
  rings: 160,
  longest: 1500,
  rest: 450,
  /** Tiles of the river above a town that are watched, and between two of the marks. */
  upstream: 28,
  marks: 4,
  /** Tiles from the plaza to the river, and to a great wave that is seen or felt. */
  river: 16,
  wave: 130,
  /** How much a building place below the mark is disliked. */
  low: 7,
} as const;

/** Banks of earth that towns heap up against the water. */
export const DIKES = {
  /** Tiles between the houses and the dike. */
  gap: 2,
  /** Height above the mark, and above the ground at most, in height units (220 m each). */
  crown: 0.0011,
  most: 0.0078,
  /** One load of earth, and the houses from which a town is large enough for it. */
  spade: 0.0007,
  houses: 4,
  /** Lowest places among which a digger chooses, and ticks between two plans. */
  choice: 5,
  plans: 1800,
  /** Tiles a dike may have at most. */
  longest: 260,
} as const;
