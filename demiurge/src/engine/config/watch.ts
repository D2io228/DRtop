/** What the living do about water that comes over the land: they run uphill, and towns remember. */
export const WATCH = {
  /** Ticks between two looks of the towns. */
  every: 10,
  /** Tiles at which water that rises is frightening, and from which depth above its usual surface (height units) the sea is. */
  near: 3,
  looks: [1.3, 2.6],
  swell: 0.0035,
  /** Depth of water on land (steps of `world.flood`, 160 to the metre) that is worth running from, and that a town remembers in its houses. */
  deep: 120,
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
  rings: 70,
  longest: 320,
  rest: 500,
  /** Years after which it is told again. */
  tells: 20,
  /** Tiles of the river above a town that are watched, and between two of the marks. */
  upstream: 28,
  marks: 4,
  /** How high the river must stand above its banks up there (height units) before a town leaves its work, once it has lost people to it, and otherwise. */
  spill: [0.0014, 0.0036],
  /** By how much more of it for each alarm in a row that was for nothing, and how many of them count. */
  tires: 0.5,
  vain: 4,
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
  /** What one turn of work adds to a tile, tiles beside each other that it reaches, and the houses from which a town is large enough for it. */
  spade: 0.003,
  reach: 3,
  houses: 4,
  /** Lowest places among which a digger chooses, and ticks between two plans. */
  choice: 5,
  plans: 1800,
  /** The same, when the water has not come higher and the town has only grown beyond its ring. */
  grows: 5400,
  /** So many hands more are wanted while it is not closed. */
  hands: 2,
  /** Tiles a dike may have at most. */
  longest: 260,
} as const;

/** `forcetest`: ticks between two looks at every so many-th tile of the sea, and how fast waves should grow and fade per look. Then the share of water that may be missing, and how closely the waves must follow. */
export const FORCE_TEST = { seeds: 2, years: 20, every: 25, step: 211, grows: 0.11, fades: 0.045, leak: 0.01, answer: 0.5 } as const;
