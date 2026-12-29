/** Schools, letters and books. */
export const LEARNING = {
  /** Ticks between two looks; the age in which people begin to write. */
  every: 50,
  era: 1,
  /** Years between which a child learns to read, chance per year at home when a parent reads, and when nobody is taught at school (law: learning is a matter of the family). */
  ages: [5, 0.95],
  home: 0.02,
  family: 0.04,
  /** Children one teacher can look after, and their chance per year. */
  desks: 9,
  class: 0.3,
  /** Seats a temple offers where learning is a matter of faith, and an abbey anywhere. */
  temple: 5,
  abbey: 7,
  /** Whoever needs it for their work picks it up: chance per year. */
  trade: 0.2,
  /** What reading does: how quickly a realm learns without it, and what everybody who reads adds. */
  wit: [0.95, 0.6],
  /** What an hour of study is worth: at a school people teach, elsewhere they think; and what books at hand add to it. */
  study: { school: 0.35, temple: 1, monastery: 1, academy: 1.45, university: 1.8 },
  library: 0.25,
  /** What the conqueror of a town learns from its books, in hours of study. */
  books: 30,
  /** How much a people has to care about books to open schools on its own; share of readers from which a town wants a library, and twice that an academy. */
  keen: 0.15,
  readers: 0.12,
  /** Strangers who can read, for each age. */
  strangers: 0.12,
} as const;

/** What people pray to. Order is part of the save format: only append. The last one is founded by towns that were saved, never by a prophet. */
export const KINDS_OF_FAITH = ['heavens', 'elders', 'elements', 'many', 'one', 'wisdom', 'savior'] as const;
export type FaithKind = (typeof KINDS_OF_FAITH)[number];
export interface CreedDef {
  /** Signs it gathers under, first age it can be thought of, and points for what the first town is like (FACTS) and cares about. */
  readonly signs: readonly string[];
  readonly era: number;
  readonly from: Readonly<Record<string, number>>;
  /** Points of a sermon, points of schism per year, points of loyalty, share of wit, share of zeal against others. */
  readonly sermon: number;
  readonly schism: number;
  readonly loyalty: number;
  readonly wit: number;
  readonly zeal: number;
}
export const CREEDS: Readonly<Record<FaithKind, CreedDef>> = {
  heavens: { signs: ['sun', 'moon', 'star'], era: 0, from: { farms: 16, dry: 10, cold: 10 }, sermon: 0, schism: 0, loyalty: 1, wit: 0.04, zeal: 1 },
  elders: { signs: ['raven', 'horn', 'eye'], era: 0, from: { clans: 26, old: 8, high: 8 }, sermon: -2, schism: 0.4, loyalty: 3, wit: 0, zeal: 0.8 },
  elements: { signs: ['flame', 'river', 'mountain', 'tree'], era: 0, from: { woods: 16, wet: 12, high: 10, harbor: 8, hunt: 20 }, sermon: 0, schism: 0, loyalty: 0, wit: 0, zeal: 0.8 },
  many: { signs: ['star', 'flame', 'horn', 'river', 'wheel'], era: 1, from: { crowd: 16, trade: 14, harbor: 10 }, sermon: -1, schism: -0.8, loyalty: 1, wit: 0.02, zeal: 0.6 },
  one: { signs: ['sun', 'eye', 'hand', 'flame'], era: 2, from: { written: 18, crowd: 10, swords: 10 }, sermon: 3, schism: 0.8, loyalty: 3, wit: 0, zeal: 1.4 },
  wisdom: { signs: ['wheel', 'eye', 'star', 'mountain'], era: 2, from: { written: 12, trade: 10 }, sermon: 0, schism: -0.4, loyalty: 0, wit: 0.14, zeal: 0.4 },
  savior: { signs: ['hand'], era: 0, from: {}, sermon: 2, schism: -0.6, loyalty: 4, wit: 0, zeal: 0.7 },
};
/** What a daughter faith may turn into: old gods become one, and one god becomes a question. */
export const NEXT_CREED: Readonly<Partial<Record<FaithKind, readonly FaithKind[]>>> = { heavens: ['many', 'one'], elders: ['many'], elements: ['many', 'one'], many: ['one', 'wisdom'], one: ['wisdom'] };

export const REFORM = {
  /** Share of believers under strain, strain in percent and years since the last change from which a faith looks at itself; chance per look, more with books at its holy place. */
  strain: 55,
  rest: 18,
  chance: 0.05,
  books: 2.5,
  /** What is left of the strain afterwards. */
  eases: 0.35,
  /** A daughter faith thinks of another kind of god: chance. */
  turns: 0.4,
} as const;

/** What can befall a town that a god can end. */
export const DANGERS = ['fire', 'plague', 'famine', 'siege'] as const;
export type DangerKey = (typeof DANGERS)[number];

/** A town that was saved by a hand from above remembers it, and in the end builds a temple to whoever it was. */
export const RESCUE = {
  every: 10,
  /** Tiles around the plaza in which the hand is felt, ticks within which the danger has to be over, ticks before the same town counts again. */
  reach: 22,
  within: 300,
  rest: 200,
  /** Powers that can end each of them; whatever strikes a camp of besiegers helps a siege. */
  helps: {
    fire: ['rainCloud', 'blizzard', 'greatWave', 'tempest', 'terrain'],
    plague: ['bless'],
    famine: ['gift', 'bloom', 'rainCloud', 'bless', 'fertility', 'life', 'climate'],
    siege: ['lightning', 'meteor', 'tornado', 'blizzard', 'fire', 'forcePeace', 'hero', 'bless', 'earthquake', 'tempest', 'boulder', 'slide', 'greatWave', 'madness', 'discord', 'undead', 'dragon', 'hand', 'terrain', 'wind', 'volcano'],
  } satisfies Record<DangerKey, readonly string[]>,
  /** Times a town is saved before it kneels, people it needs, the share that believes at once, and how much warmer hearts get each time. */
  cult: 3,
  people: 16,
  share: 0.7,
} as const;
