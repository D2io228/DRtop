/** Sicknesses that go from person to person, cities that lock their gates, and the dead who do not stay in their graves. */

/** A `fever` leaves its dead alone; those who die of `undeath` get up again. */
export const PLAGUE_KINDS = ['fever', 'undeath'] as const;
export type PlagueKind = (typeof PLAGUE_KINDS)[number];

/** Per kind, in the same order. Times in years, chances per half second. */
export const PLAGUES = [
  {
    /** From the first contact to the first cough: nobody knows yet, but the others can already catch it. */
    hatch: [0.5, 1.1],
    /** From the first cough to the last. */
    lasts: [0.4, 0.7],
    /** Chance to pass it on to somebody next to them, before and after the first cough. */
    catches: [0.05, 0.11],
    /** The same between those under one roof. */
    indoors: 0.05,
    /** Share of health it takes, how much luck adds or takes away, and how different two plagues are. */
    toll: 84, luck: 42, strain: 11,
  },
  { hatch: [0.05, 0.12], lasts: [0.16, 0.3], catches: [0, 0], indoors: 0, toll: 92, luck: 38, strain: 4 },
] as const;

export const SICKNESS = {
  /** Tiles within which somebody catches it. */
  reach: 1.35,
  /** What makes a sickness worse or easier to bear, in points of health. `frail`: per share of harm that nature adds. */
  frail: 34, child: 6, old: 16, hungry: 14, tired: 5,
  /** Priests who look after the sick; the same where their faith asks for mercy; a blessing and a curse. */
  care: -10, mercy: -8, blessed: -24, cursed: 22,
  /** From which share of life somebody counts as old, and from which hunger it hurts. */
  oldFrom: 0.72, hungryFrom: 0.62,
  /** Chance that a blessing keeps it away altogether. */
  shield: 0.7,
  /** Years after which people have learned to keep away from the sick, and after which hardly anybody catches it any more. */
  wanes: [4, 10],
  /** Score of staying in bed, and how much slower the sick walk. */
  wish: 0.93, pace: 0.7,
  /** Chance of a cough per half second. */
  cough: 0.05,
  /** From this many sick people on everybody in a city knows, and tells others. */
  known: 3,
  /** Chance that rats travel in the bales of a trader who comes from a sick city, or goes home from one. */
  bales: 0.55,
  /** Loyalty lost when everybody is sick. */
  loyalty: -30,
} as const;

/** Where a plague comes from: chance per city and year, for a city of `people`, and what makes it more likely. */
export const ORIGIN_OF_PLAGUE = {
  chance: 0.007, people: 60, power: 1.6, least: 34,
  crowd: 1.6, famine: 1.8, war: 1.5, beasts: 0.5,
  /** Years without a new one after the last has ended. */
  rest: 20,
  /** Sick people to begin with, by a god and by itself. */
  first: 3,
} as const;

/** Reasons for a city to lock out strangers, in points. It does so from `from` on, and opens again below `until`. */
export const QUARANTINE = {
  from: 26, until: 14,
  /** Sickness in a city that is `far` tiles away at most; less for those farther off. */
  near: 48, far: 90,
  /** It has been here before; it is here already. */
  before: 8, here: -40,
  /** Customs, times their lean, and the temper of the ruler: times what they are known for (`trust`, `war`, `trade`). */
  isolationist: 14, mercantile: -18, trust: -34, war: -10, trade: -16,
  /** Stores that will not last without trade. */
  hungry: -14,
  /** Strangers are turned back this many tiles from the plaza. */
  halt: 22,
  /** A city looks at it this often (years). */
  every: 0.12,
} as const;

/** The dead that walk. */
export const DEAD_WALK = {
  /** They get up this long after they have died (years). */
  rises: [0.05, 0.14],
  /** Share of those who die by them that get up at all. */
  wakes: 0.62,
  /** Years until they fall to dust on their own. */
  crumble: [2.2, 3.6],
  /** Tiles at which they notice the living; harm of a bite, seconds between two, and the chance that it makes sick. */
  smell: 9, bite: 10, every: 1, sick: 0.5,
  /** Share of their speed while nobody is near. */
  shuffle: 0.8,
  /** They look for another city this often (years), and forget one that is empty. */
  hunger: 0.4,
  /** Ticks somebody needs to climb out of the ground. */
  climb: 26,
  /** How much each of them within sight of the brave counts, compared with an enemy who is alive. */
  dread: 0.35,
  /** Flames harm them this many times more, and blessed ground takes this share of what holds them together per half second. */
  burns: 1.8, holy: 0.05,
  /** Most of them at a time. */
  most: 400,
  /** Raised by a god: with the smallest brush, and per size. */
  power: { least: 5, each: 1.1, radius: 1.2, perSize: 0.22 },
  /** Chance that the fallen of a battle with at least `dead` of them rise again within a season. */
  field: { dead: 34, chance: 0.05, share: 0.4 },
  /** Sound now and then (chance per half second). */
  groans: 0.008,
} as const;
