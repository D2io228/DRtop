import type { TraitKey } from './rulers';
import type { ValueKey } from './cultures';

/** What a faith can teach. Every faith has three. Order is part of the save format: only append. */
export const TENETS = ['word', 'sword', 'mercy', 'alms', 'crown', 'books', 'plow', 'hammer', 'scales', 'horizon', 'purity', 'groves'] as const;
export type TenetKey = (typeof TENETS)[number];

/** What a tenet does: shares of work and learning on top of the way of life, points of loyalty, of opinion and of the wish for war. */
export const TENET = {
  /** Sermons win over more people, and more of them are held far away. */
  word: { sermon: 6, missions: 2.2 },
  /** Whoever believes something else is an enemy. */
  sword: { zeal: 0.6, war: 8, arms: 0.3, guards: 0.35 },
  /** No war in the name of faith, and few others. */
  mercy: { war: -14, opinion: 5, loyalty: 2 },
  /** Nobody goes hungry alone. */
  alms: { loyalty: 6, famine: 0.5 },
  /** The crown is holy, as long as it kneels at the same altar. */
  crown: { loyal: 8, apart: -8 },
  books: { wit: 0.2, study: 0.4 },
  plow: { farming: 0.12, gathering: 0.12 },
  hammer: { smithing: 0.2, mining: 0.15 },
  scales: { trading: 0.25 },
  /** Go forth: settlers leave earlier. */
  horizon: { crowd: -0.2, rest: -0.25 },
  /** Nobody else is clean: hard to win over, hard to live with. */
  purity: { opinion: 1.6, stays: -7 },
  /** Trees are holy. */
  groves: { replant: 1, hunting: 0.15, gathering: 0.2 },
} as const;

/** Tenets that cannot be taught together. */
export const QUARREL: ReadonlyArray<readonly [TenetKey, TenetKey]> = [['sword', 'mercy'], ['hammer', 'groves'], ['horizon', 'purity']];

/** What the customs of the people, and the nature of the prophet, make of a faith. */
export const TENET_OF_VALUE: Record<ValueKey, readonly TenetKey[]> = {
  martial: ['sword', 'crown'], mercantile: ['scales'], scholarly: ['books'], spiritual: ['word', 'alms'], expansionist: ['horizon', 'sword'], isolationist: ['purity', 'groves'],
};
export const TENET_OF_TRAIT: Partial<Record<TraitKey, TenetKey>> = {
  kind: 'mercy', calm: 'mercy', generous: 'alms', humble: 'alms', cruel: 'sword', wrathful: 'sword', brave: 'sword', clever: 'books', diligent: 'plow', strong: 'hammer', ambitious: 'crown', proud: 'crown',
  charismatic: 'word', honest: 'scales', greedy: 'scales', paranoid: 'purity', grim: 'purity', content: 'groves',
};

/** Under which sign people gather. Order is part of the save format: only append. */
export const SIGNS_OF_FAITH = ['sun', 'moon', 'star', 'flame', 'tree', 'river', 'mountain', 'eye', 'hand', 'wheel', 'raven', 'horn'] as const;
export type FaithSign = (typeof SIGNS_OF_FAITH)[number];

export const FAITH = {
  /** Ticks between two looks at who believes what. */
  every: 50,
  tenets: 3,
  /** Living faiths a world has room for; the last ones are kept for the god. */
  most: 7,
  grown: 5,
  /** A prophet: people a city needs, chance per year in a city without a faith, how much a famine, a war or a sign from above raise it. */
  prophet: { people: 24, chance: 0.05, need: 2.5, sign: 5, ages: [18, 0.55] },
  /** Those who hear a prophet for the first time, tiles around, and the share who follow at once. */
  first: { reach: 7, share: 0.6 },
  /** Of a city: share of its people, and lead over the next one, that make it a city of one faith. */
  prevail: 0.4,
  margin: 3,
  /** Chance per year to believe what everybody else in town believes, for a town where all of them do. */
  mingle: 0.06,
  /** Whoever falls in line with the crown: share of its court, and of the people of a capital. */
  court: 0.7,
  /** Forced on the loser of a holy war: share of the people of each of its cities. */
  forced: 0.35,
} as const;

/** One sermon: chance in percent that a listener is won over. */
export const SERMON = {
  /** Strokes of half a second, tiles a voice carries, and sermons a missionary gives before going home. */
  strokes: 11,
  reach: 7,
  stay: 4,
  base: 6,
  /** Points for all the skill there is, for a winning way, and for a prophet. */
  skill: 9,
  charm: 4,
  prophet: 7,
  /** The listener believes something already; more or less if they are pious or doubting; without a faith the pious are waiting for it. */
  settled: -4,
  pious: [6, -4],
  doubting: [-3, 3],
  /** Husband or wife believes; everybody in town does; the crown does, or kneels elsewhere. */
  family: 7,
  town: 8,
  crown: 5,
  against: -3,
  /** A ruler whose own people believe the same as they do. */
  duty: -10,
  /** Of another people than the prophet; a culture that likes to be left alone. */
  foreign: -3,
  aloof: -4,
  least: 0.5,
  top: 40,
} as const;

/** Those who carry the word to other cities. */
export const MISSION = {
  /** Farthest city in tiles, share of the way's length that counts, and the chance to leave rather than preach at home; much less while home is not won. */
  reach: 130,
  chance: 0.3,
  won: 0.65,
  /** At most so many from one city, and on the way to one. */
  from: 1,
  order: 1,
  to: 2,
  haste: 1.1,
  ration: 1.4,
  /** Seconds of prayer in the temple. */
  prays: 5,
} as const;

/** Priests a city wants: one for so many believers, at most so many per temple. */
export const PRIESTS = { each: 45, most: 2 } as const;

/** How a crown and its cities get along when they pray to different things: points of loyalty, and of opinion. */
export const ALTAR = {
  same: 5, other: -11, heresy: -15, none: -4,
  opinion: { same: 12, other: -8, heresy: -13, none: -3 },
  /** Friends who are asked to come along against unbelievers. */
  call: 12,
} as const;

/** How close to somebody a god has to speak, in tiles. */
export const REVELATION = { reach: 3 } as const;

/** Holy war: share of its full weight for another faith, a daughter or mother of the own, the zeal of people and ruler, the holy city in foreign hands; the share that is left against those who have no faith at all. */
export const HOLY_WAR = { other: 0.25, heresy: 0.45, creed: 0.35, pious: 0.2, city: 0.6, wild: 0.5, least: 0.4 } as const;

/** What drives the believers of a city away from the rest of their faith. Points per year; at 100 it breaks. */
export const SCHISM = {
  time: 0.5,
  distance: [30, 0.045, 3.2],
  crown: 1.6,
  war: 2,
  culture: 1.8,
  people: 1.8,
  large: [4, 0.25, 2.5],
  /** What holds it together. */
  priest: -1,
  realm: -1.4,
  prophet: -1.3,
  /** Years a faith has to be old, years between two breaks, people a city needs, share others need to come along, and believers who follow. */
  age: 14,
  rest: 14,
  least: 22,
  along: 0.45,
  follow: 0.8,
} as const;
