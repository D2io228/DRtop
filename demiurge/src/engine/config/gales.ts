import type { TreeKey } from './flora';

/**
 * What strong wind does. Its load is the square of the force of a gust; what stands holds up to a load of its own.
 * A gust of an ordinary storm comes to 2, one of a great storm to 6 and more.
 */
export const GALE = {
  /** Load from which anything is looked at; and of so many rows of cells one is per run of the gales. */
  from: 1.25,
  every: 4,
  rows: 16,
  /** Trees: size of a young grown one and visits (see VEGETATION) until it is full; how much weaker old ones, dead ones and snags are. */
  slim: 0.72,
  full: 150,
  old: 0.84,
  dead: 0.46,
  deadSail: 0.5,
  /** Hold of one tree against another: the weakest, and the range above it. */
  own: [0.66, 1.0],
  /** Trees upwind that count, and the share of the load a full row of them takes. */
  screen: 3,
  screened: 0.6,
  /** Share of the hold that is lost when the ground is full of water, and the soak at which that begins (0..255). */
  soaked: 0.42,
  /** The same for a slope of 1 in soaked ground, and the most of that; and how much the fall of the ground counts for the way a trunk falls (a wind is 1). */
  steep: [0.8, 0.4],
  downhill: 1.6,
  wetFrom: 120,
  /** A bare crown catches this much of the wind. */
  bare: 0.55,
  bareBelow: 7,
  /** In firm ground a trunk rather breaks than tips: chance, and what is lost of it in soaked ground. */
  breaks: 0.42,
  /** Share of the tipped tall trunks that become loose logs; the others lie where they fell. */
  loose: 0.3,
  /** Houses: load a simple, a skilled and a grand one stands, and what each race makes of it (human, elf, dwarf, orc). */
  house: [1.75, 2.9, 5.2],
  race: [1, 0.95, 1.3, 0.85],
  /** Share of that for walls of a city, and for a site without a roof. */
  rampart: 2.6,
  site: 0.7,
  /** The hold of one house against another, and how much weaker a damaged one is. */
  odd: [0.75, 0.55],
  worn: 0.4,
  /** Damage per run of its turn and unit of load too much, for a building of health 1; every one has its turn once in so many runs. */
  wreck: 0.045,
  turns: 12,
  /** Crops: load they stand green and ripe, and chance per turn and unit of load too much that a field tile is laid flat. */
  crop: [2.1, 1.5],
  lodge: 0.3,
  /** Creatures: gust from which one of no weight loses its feet, more per unit of mass; chance per turn, and how they fly (tiles per second). */
  feet: 1.6,
  perMass: 0.42,
  tumble: 0.34,
  toss: [2.2, 2.4],
  /** A walker loses up to this share of the pace against a full gale, gains this much with it, and is never slower than that. Below `calmly` nobody notices. */
  against: 0.42,
  along: 0.16,
  slowest: 0.4,
  calmly: 0.45,
  /** Force from which people go home and beasts look for the lee, and how much people want to. */
  dread: 0.92,
  hide: 0.92,
  lee: 0.7,
  /** The toll of a gale is told after so many quiet seconds, if it is worth it: trees, houses. */
  quietS: 7,
  worth: { trees: 45, houses: 1, crops: 25 },
} as const;

/** What each kind of tree stands before it falls, how much wind its crown catches, and whether it is bare in winter. */
export const TIMBER: Record<TreeKey, { hold: number; sail: number; sheds: boolean }> = {
  none: { hold: 1, sail: 0, sheds: false },
  oak: { hold: 3.5, sail: 1, sheds: true },
  birch: { hold: 2.7, sail: 0.9, sheds: true },
  pine: { hold: 2.7, sail: 0.95, sheds: false },
  palm: { hold: 5.4, sail: 0.8, sheds: false },
  jungle: { hold: 3.2, sail: 1.05, sheds: false },
  swamp: { hold: 2.9, sail: 0.95, sheds: true },
  snowyPine: { hold: 3.2, sail: 0.85, sheds: false },
  cactus: { hold: 7, sail: 0.6, sheds: false },
  berry: { hold: 9, sail: 0.3, sheds: false },
};
