import { RACES, type RaceKey } from './races';

/** Years from which people marry, years until which women have children, and how many of them at most. */
const YEARS: Record<RaceKey, { from: number; until: number; children: number }> = {
  human: { from: 18, until: 45, children: 8 },
  elf: { from: 26, until: 170, children: 6 },
  dwarf: { from: 22, until: 78, children: 7 },
  orc: { from: 18, until: 38, children: 10 },
};
export const ADULT = Float32Array.from(RACES, ({ key }) => YEARS[key].from);
export const BEARS = Float32Array.from(RACES, ({ key }) => YEARS[key].until);
export const CHILDREN = Uint8Array.from(RACES, ({ key }) => YEARS[key].children);

/** Weddings. Points decide who is asked; see `weighMatch`. */
export const WED = {
  /** Those who appear in the world grown are at most this much older than that. */
  arrive: 1.35,
  /** Nobody looks for somebody any more after the last years of children, times this. */
  until: 1.2,
  /** Years a widow or widower stays alone. */
  mourning: 1.5,
  /** Tiles to the cities where people also look, and how much of the loveliness the way costs. */
  reach: 70,
  far: 8,
  /** All the way between two classes, and what it means to come from a house one's own has sworn revenge to. */
  class: 22,
  feud: 26,
  /** Points from which somebody says yes if there are others to choose from, and what waiting for a whole life is worth. */
  least: 12,
  choice: 4,
  late: 90,
  /** The spark between two, the most warmth can add, and what a trait in common and an opposite one are worth. */
  spark: 24,
  warmth: 0.3,
  alike: 7,
  unlike: -5,
  charm: 0.8,
  /** Lost for a difference in age of a whole life. */
  age: 70,
  crown: 18,
  hero: 14,
  /** Points one behind the winner at which a suitor does not forget it, and how much they mind. */
  close: 12,
  jealous: -48,
  /** Tiles between husband and wife from which there are no children. */
  apart: 30,
} as const;

/** People from beyond the horizon: they are drawn to the first fire of a people, and come where nobody is left but relatives. */
export const STRANGERS = {
  /** So many come to one settlement at most, so many years apart. */
  most: 8,
  every: 1.2,
  /** People up to which a first settlement draws others, and up to which somebody comes to marry. */
  young: 14,
  people: 40,
  /** Tiles away at which they are first seen. */
  from: [16, 28],
  tries: 8,
} as const;

/** What two people can be to each other apart from family. Order is part of the save format: only append. */
export const TIE_ROOTS = ['street', 'home', 'work', 'plaza', 'army', 'love', 'crown', 'blood', 'rescue', 'help', 'fraud', 'estate'] as const;
export type TieRoot = (typeof TIE_ROOTS)[number];

/** Friends and rivals. Warmth goes from -100 to 100. */
export const TIES = {
  friend: 40,
  rival: -40,
  /** So many people one can keep in mind. */
  most: 8,
  /** Everybody spends time with others: people per meeting and decision of their city, and the chance that it is somebody known. */
  people: 5,
  known: 0.65,
  /** Others looked at to find somebody from the same house or trade. */
  tries: 5,
  /** Warmth of a meeting for two who get along perfectly, of a word on the plaza, and how much chance adds. */
  meeting: 11,
  word: 6,
  chance: 3,
  /** How well two get along: by nature, per trait in common, per opposite one, and per point of charm. */
  base: 0.12,
  nature: 0.75,
  alike: 0.25,
  unlike: -0.35,
  charm: 0.025,
  /** Loneliness that a word with a friend takes away, and that the death of one leaves. */
  comfort: 0.25,
  grief: 0.5,
  /** Passed over for the crown. */
  passed: -55,
} as const;
