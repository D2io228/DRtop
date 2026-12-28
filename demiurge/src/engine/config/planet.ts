/** The slow forces: crust, relief, all the water there is, the great air (docs/PHYSICS.md, "The deep world"). */

/** Side of the cells the slow forces reckon in, in tiles. */
export const PLOT = 8;

/**
 * What the land is made of. Part of the save format: only append. `hard` = share of its bed that water leaves
 * standing (0 = washes away like silt), `pores` = how well it lets water in, `dense` in t/m³, `bears` = tension
 * it stands before it breaks, `ramp` = its color in a cut through the ground.
 */
export const ROCKS = [
  { key: 'silt', hard: 0.12, pores: 1.12, dense: 1.6, bears: 0.7, ramp: 'soil' },
  { key: 'sandstone', hard: 0.45, pores: 1.2, dense: 2.3, bears: 0.85, ramp: 'desert' },
  { key: 'limestone', hard: 0.58, pores: 1.1, dense: 2.6, bears: 0.95, ramp: 'beach' },
  { key: 'slate', hard: 0.66, pores: 0.86, dense: 2.7, bears: 1, ramp: 'hills' },
  { key: 'granite', hard: 0.88, pores: 0.8, dense: 2.7, bears: 1.3, ramp: 'rock' },
  { key: 'basalt', hard: 0.8, pores: 0.95, dense: 3, bears: 1.15, ramp: 'basalt' },
] as const;
export type RockKey = (typeof ROCKS)[number]['key'];
export const ROCK = Object.fromEntries(ROCKS.map(({ key }, k) => [key, k])) as Record<RockKey, number>;

export const CRUST = {
  /** Plates of a world of 256 tiles a side, and one more for so many cells. */
  plates: 5,
  perCells: 1100,
  /** High ground holds a growing plate up: so the seams come to lie along the ranges. */
  ridge: 26,
  /** Sets of drifts that are tried until one fits the mountains and the deeps. */
  tries: 60,
  /** Tiles per year. */
  drift: [0.008, 0.03],
  /** Cells over which a seam lifts or lowers the land beside it. */
  reach: 4,
  /** Height units per year at a seam, per tile per year of closing or parting. */
  lifts: 0.0011,
  sinks: 0.0007,
  /** Years between two quakes in a world of any size, and tension (0..1) that a new world starts with. */
  years: 29,
  start: [0.05, 0.8],
  /** Size of a quake: least, and added by the strength of the rock and by how much of the seam breaks. */
  size: [2.5, 11],
  /** Cells of rock at its limit that make the greatest one when they break together. */
  great: 15,
  /** Smooth and rough stretches of a seam hold so much, against the strength of the rock. */
  rough: [0.55, 1.7],
  /** Share of the tension of the neighborhood that a quake sets free, and how far, against the tiles it is felt over. */
  frees: 0.95,
  relief: 1.9,
  /** From this share of its strength on a seam groans. */
  groans: 0.94,
  /** Years between two new volcanoes, their radius, tiles they keep from towns, and quiet years at the start. */
  vents: 170,
  cone: [5, 9],
  apart: 34,
  quiet: 40,
} as const;

/** The land wears down and builds up, one block of CHUNK × CHUNK tiles at a time. */
export const RELIEF = {
  every: 20,
  /** A block that has not been looked at for longer than this many years does not make up for all of it at once. */
  most: 40,
  /** Height units a river of the least size takes from a bed of silt in a year, per unit of slope and flat. */
  cuts: [0.004, 0.0000025],
  /** Share of the height above the next tile that it may take at once. */
  share: 0.3,
  /** Share of a step between two tiles that levels out in a year, on bare silt; under trees, under grass. */
  creep: 0.0011,
  woods: 0.35,
  meadow: 0.6,
  /** Water that has just left a lake is clear and cuts little. */
  clear: 0.03,
  /** Height units of mud that settle in a lake in a year. */
  lakeMud: 0.0000035,
  /** Smaller changes are not worth painting. */
  seen: 0.0004,
  /** Years between two times the rivers are looked for anew. */
  recount: 9,
} as const;

export const MEANDER = {
  /** Steepest bed on which a river wanders, height units per tile, and least size, in rivers. */
  slope: 0.0035,
  flow: 1.3,
  /** What the outer bank of a bend loses in a year, per eighth of a turn, in silt (height units), and what a straight bed does. */
  gnaws: 0.00016,
  straight: 0.35,
  /** Weights of the bends above: the water still swings from them. */
  lag: [1, 0.7, 0.4],
  /** The river has moved over when so little is left of the bank. */
  left: 0.0009,
  /** Tiles it keeps from houses. */
  apart: 2,
  /** A bend of at least so many tiles is cut off where its ends come so near; the lake it leaves is this deep. */
  loop: 7,
  longest: 46,
  neck: 3,
  lake: 0.0105,
  /** Tiles between the old and the new mouth of a river that another one has taken, and its least size in rivers. */
  captured: 22,
  worth: 2.4,
} as const;

/** Rivers of at least `flow` rivers split so many tiles before the sea where the land lies lower than `low`; the second arm takes a share of the water. */
export const ARMS = { flow: 2.4, back: [5, 9], low: 0.02, longest: 22, share: 0.36 } as const;

/** Where the ground drops this much from one tile of a river to the next, it falls (height units). */
export const WATERFALL = { drop: 0.0115, high: 0.03 } as const;
/** Spray over falls: from this zoom on, puffs per second over the highest one. */
export const SPRAY = { zoom: 6, rate: 5 } as const;
