/** An army in the field lives on a line that begins at home. */
export const CAMPAIGN = {
  /** Ticks between two looks at every army. */
  every: 100,
  /** The line of supply: tiles that cost nothing, tiles after which nothing arrives any more, what a road adds to that, for each age, what is left of it in winter and in snow, and how near an enemy host has to be to cut it. */
  line: { free: 14, reach: 95, era: 14, winter: 0.55, cuts: 9 },
  /** People in the ranks for one cart behind them, and carts at most. */
  cart: 12,
  carts: 6,
  /** Years of bread somebody should have in the bag, and the share of a larder that may leave with one train. */
  bag: 0.7,
  share: 0.12,
  /** The age from which soldiers are paid, coins for a year in the ranks, by how rich the age is; what comes out of a sacked town counts as pay of so many years. */
  paid: 1,
  pay: 1.5,
  sack: 1.5,
  /** Years without pay are never remembered longer than this. */
  owed: 3,
  /** Camp fever: chance per look for one of a hundred people; for each year in one place, for hunger, in summer, in winter; what a hospital, an age and a friendly town take off it; what it does to somebody. */
  fever: { base: 0.12, stands: 1.1, hunger: 1.6, summer: 1.35, winter: 1.25, hospital: 0.45, era: 0.12, town: 0.5, harm: [0.18, 0.5], most: 0.3 },
  /** Cold: harm per look to somebody who sleeps outside in winter, less for each age. */
  cold: 0.035,
  /** From this openness of the line on, an army on foreign soil goes home when winter comes. */
  autumn: 0.32,
  /** In winter only rulers with at least this much love of war set out for goals farther away than so many tiles. */
  bold: 0.45,
  close: 22,
} as const;

/** What speaks for walking home by night, in points; from `from` on somebody goes: share of the ranks for each point, and at most per look. */
export const DESERT = {
  from: 0,
  each: 0.0022,
  most: 0.12,
  base: -40,
  hunger: 75,
  pay: 14,
  far: 0.16,
  long: 9,
  winter: 9,
  sick: 60,
  beaten: 0.5,
  weary: 0.22,
  general: -26,
  loyalty: -0.22,
  soldiers: -16,
  home: -40,
  /** An army with fewer than this share of those who set out breaks off without a battle; what that is worth to the enemy. */
  breaks: 0.55,
  /** Reasons from which on a whole army turns around at once. */
  mutiny: 62,
} as const;

/** Those who lay down their weapons. */
export const CAPTIVE = {
  every: 100,
  /** Chance that somebody who runs away is caught, with an enemy within so many tiles, and least health of those who are kept. */
  chance: 0.3,
  near: 5,
  most: 24,
  /** Coins to go free: for anybody, for each point of renown, for the head of a clan; years after which nobody waits any longer, and the share of them who stay for good. */
  price: 6,
  renown: 0.5,
  chief: 40,
  years: 7,
  stays: 0.6,
  /** Chance per look to slip away, by how near home is. */
  escapes: 0.012,
  far: 70,
} as const;
