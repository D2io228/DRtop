/** What happens to the ground itself: feet press it, rain softens and leaches it, wind moves its sand. */
export const EARTH = {
  /** Ticks between two runs, and every how many-th creature leaves its print in one of them. */
  every: 4,
  herd: 6,
  /** What one print presses (0..255) per unit of mass, and what a year of frost, worms and roots loosens: open ground, and more below a tree. */
  prints: 3.2,
  loosens: 11,
  roots: 30,
  /** Pressed ground lets in so much less water, and lets grow so much less grass. */
  sheds: 0.55,
  stunts: 0.6,

  /** Trodden ground turns to mud above this soak and dries below that one; from this pressure on. Paths need none. */
  mud: { from: 188, until: 158, trodden: 70, pace: 0.7 },

  /** Rain washes the goodness out of bare slopes: share per year for a slope of 1 in the wettest climate, what grass and roots hold back, and what arrives below. */
  leach: 9,
  held: [0.45, 0.85],
  arrives: 0.7,
  /** Living ground heals toward what the climate gives: share per year below full grass. */
  humus: 0.02,

  /** Lowlands above high ground water turn to bog: from this fill of the wells and this moisture on, how wet at most, and steps per year. A basin counts as wetter: so much per height unit that it lies below the land `reach` tiles away. */
  bog: { from: 0.72, damp: 0.5, reach: 6, basin: 18, most: 90, perYear: 4, flat: 0.003 },
} as const;

/** Dunes after Werner (1995): slabs of sand hop with the wind, rest behind others, and slide where they stand too steep. */
export const DUNE = {
  /** Slabs a tile starts with on average, height of a slab in steps of `world.dune`, and in units of light. */
  start: 3,
  slab: 14,
  light: 0.55,
  /** Tries per run and 1,000 tiles of desert, and tries per tile when a world begins. */
  tries: 5,
  first: 90,
  /** Wind from which on sand moves, and tiles of one hop. */
  wind: 0.22,
  hop: 2.4,
  /** Chance that a slab stays: on sand, on bare ground, and where something grows. */
  stays: [0.6, 0.4, 0.9],
  /** Behind a dune the air is calm over so many tiles, for each slab that it is higher. */
  lee: 3,
  /** Slabs of difference between neighbors that slide. */
  repose: 2,
  /** Slabs that bury grass, crops and paths. */
  buries: 2,
  /** Changes in a block until it is painted again. */
  shows: 260,
} as const;
