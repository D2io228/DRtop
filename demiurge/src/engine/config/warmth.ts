/** What the ground is made of, as far as warmth has to do with it. Part of the save format: only append. */
export const STUFFS = ['water', 'snow', 'ice', 'sand', 'soil', 'wood', 'rock', 'basalt', 'ash', 'lava', 'town'] as const;
export type StuffId = (typeof STUFFS)[number];

interface Stuff {
  /** How much warmth it holds: ticks until it has followed the air most of the way. */
  readonly holds: number;
  /** Degrees that the sun of midsummer adds to its surface; less than nothing for what throws the light back. */
  readonly sun: number;
  /** Degrees between noon and the end of the night. */
  readonly day: number;
  /** Share of the difference between neighbors that evens out per visit. */
  readonly leads: number;
}

export const STUFF: Record<StuffId, Stuff> = {
  water: { holds: 260, sun: 0, day: 1, leads: 0.3 },
  snow: { holds: 24, sun: -7, day: 9, leads: 0.03 },
  ice: { holds: 90, sun: -4, day: 5, leads: 0.18 },
  sand: { holds: 8, sun: 9, day: 24, leads: 0.03 },
  soil: { holds: 40, sun: 3, day: 9, leads: 0.08 },
  wood: { holds: 60, sun: -1, day: 5, leads: 0.04 },
  rock: { holds: 130, sun: 5, day: 12, leads: 0.2 },
  basalt: { holds: 150, sun: 8, day: 13, leads: 0.2 },
  ash: { holds: 16, sun: 7, day: 15, leads: 0.05 },
  lava: { holds: 20, sun: 0, day: 0, leads: 0.3 },
  town: { holds: 110, sun: 5, day: 7, leads: 0.12 },
};

export const WARMTH = {
  /** Every so many ticks a part of all rows is worked out; after so many parts it begins anew. */
  every: 4,
  parts: 32,
  /** Degrees of fresh lava, and of a tile in full flames. */
  lava: 1050,
  fire: 420,
  /** Difference to the neighbors (degrees) from which on they glow, and how much more of it arrives then. */
  shines: [120, 6],
  /** Share of the difference between ground and air that the air above takes on, and the most it can (degrees). */
  breathes: 0.3,
  most: 9,
  /** Warmth of the ground above that of the air from which on fresh snow melts on it, and share that goes per visit. */
  thaws: 7,
  melts: 0.5,
  /** Wood that lies next to something this hot catches fire, sooner the hotter it is. */
  ignites: 130,
  catches: 0.004,
  /** How much the slowness of water counts when it freezes and thaws. */
  freezes: 0.4,
  /** Ground this many degrees warmer than the air dries out what grows on it: share of the dampness of wood per degree. */
  dries: 0.012,
  /** Frost that comes and goes splits rock: degrees around zero in which it does, and how much faster the land wears there. */
  splits: 7,
  frost: 1.6,
} as const;
