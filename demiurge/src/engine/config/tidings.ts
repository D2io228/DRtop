/** What a crown is told about its own towns, and by its neighbors. Order is part of the save format: only append. */
export const TIDINGS = ['revolt', 'returned', 'war', 'host', 'famine', 'fallen'] as const;
export type TidingKey = (typeof TIDINGS)[number];

/** How news travels when nobody carries it on purpose. */
export const RUMOR = {
  every: 20,
  /** Ticks per tile: from market to market, and over the sea, where only sailors talk. */
  land: 21,
  sea: 28,
  /** What is seen from the walls needs nobody to tell it: tiles. */
  sight: 16,
  /** Tiles from an enemy host at which it catches those who ride by, and the chance every second. */
  caught: 7,
  catches: 0.3,
  /** Years after which old news is thrown away, and how many a court keeps. */
  keeps: 6,
  most: 14,
  /** Years a town waits before it cries for bread again. */
  again: 1.5,
} as const;

/** Fresh horses on the way: tiles around a station, ticks they stay fresh, and how much faster they are. */
export const POST = { reach: 13, lasts: 160, haste: 1.55, horses: 1, near: 0.65, far: 24 } as const;

/** A bed on the way: visits a town needs before it builds an inn, tiles around it, what a night does, and coins for the town. */
export const INN = { visits: 12, reach: 6, hunger: 0.15, energy: 0.9, pays: 0.4 } as const;

/** What a crown sends to a hungry town as soon as it hears of it: share of its food, least and most of it, warmth for the crown. */
export const BREAD_AID = { share: 0.2, least: 8, most: 60, loyalty: 6 } as const;

/** How wrong a crown may be about the strength of another one: share of it at most, for how many years it believes it, and what makes it surer. */
export const GUESS = { most: 0.5, years: 5, friend: 0.75, trade: 0.35, near: 0.25, spy: 0.85, fresh: 5 } as const;

/** What somebody may be sent to a foreign court for, without saying so. Order is part of the save format: only append. */
export const MISSIONS = ['eyes', 'books', 'bribe', 'letters', 'lies'] as const;
export type MissionKey = (typeof MISSIONS)[number];

export const SPY = {
  every: 100,
  /** Years between two of them, coins it takes, age from which it is done. */
  years: 3,
  cost: 30,
  era: 3,
  /** Years somebody stays at a court, and the chance to be found out: at least, for the guards of a court, for wit, and at most. */
  stays: 0.6,
  risk: [0.12, 0.4, -0.3, 0.75],
  /** Of those who are found out, how many hang; the others are sent home in shame. */
  hangs: 0.5,
  /** What comes of it: lessons brought home, loyalty lost by a town that was bought, years letters are read for. */
  books: 26,
  bribe: 14,
  letters: 2,
  /** Points from which it is worth the trouble. */
  least: 14,
} as const;
