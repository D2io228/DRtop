import { RACES, type RaceKey } from './races';

/** What a culture can care about, and as what others know it. Order is part of the save format: only append. */
export const VALUES = ['martial', 'mercantile', 'scholarly', 'spiritual', 'expansionist', 'isolationist'] as const;
export type ValueKey = (typeof VALUES)[number];

/** How much a people as a whole cares, 0..100; 50 is what everybody does. Every culture begins somewhere around it. */
const LEANS: Record<RaceKey, Record<ValueKey, number>> = {
  human: { martial: 48, mercantile: 58, scholarly: 50, spiritual: 50, expansionist: 58, isolationist: 40 },
  elf: { martial: 40, mercantile: 42, scholarly: 58, spiritual: 58, expansionist: 40, isolationist: 58 },
  dwarf: { martial: 52, mercantile: 52, scholarly: 52, spiritual: 48, expansionist: 42, isolationist: 58 },
  orc: { martial: 62, mercantile: 40, scholarly: 38, spiritual: 52, expansionist: 60, isolationist: 48 },
};
export const LEANS_OF: ReadonlyArray<Record<ValueKey, number>> = RACES.map(({ key }) => LEANS[key]);

/** What caring about something with all one's heart does, compared with everybody else. Shares, or points where the word says so. */
export const CREED = {
  martial: { guards: 0.7, arms: 0.4, barracks: -0.35, war: 9 },
  mercantile: { trading: 0.4, gold: 0.4, pact: 14 },
  scholarly: { wit: 0.35, scholars: 0.7 },
  spiritual: { loyalty: 9, weary: -0.35 },
  expansionist: { crowd: -0.28, years: -0.4, border: 0.5 },
  isolationist: { opinion: -10, pact: -14, spread: -0.7, strangers: 1.5 },
} as const;

export const CULTURE = {
  /** Ticks between two looks at who lives where. */
  every: 50,
  /** Bands of one people that begin closer to each other than this many tiles are of one culture; at most so many of them begin with the world. */
  kin: 48,
  roots: 4,
  /** The first values: up to so many points around those of the people, and two that stand out by this much. */
  sway: 12,
  heart: [22, 14],
  /** A value is worth mentioning from here on. */
  tells: 60,
  /** Share, and people, by which newcomers must outnumber the others before a city counts as theirs. */
  prevail: 1.15,
  margin: 3,
  /** Chance per year that somebody lives like everybody else in town; children learn this much faster. */
  adopt: 0.1,
  young: 3,
  /** Chance per year to live like people elsewhere, for as strong a pull as the pull of home. */
  pull: 0.05,
  /** How strongly another city pulls, per head: the seat of the crown, the same kingdom, trade, and a neighbor within so many tiles. */
  crown: 1,
  realm: 0.3,
  trade: 0.35,
  near: [0.5, 50],
  /** How two cultures of one people see each other, in points of opinion; and what a city thinks of a crown with other customs. */
  same: 8,
  other: -5,
  rule: -9,
  /** Parents of two cultures: how often a child is named by the customs of the mother. */
  mother: 0.6,
  /** Values follow the way people live: share of the way per year, and the points of what each habit is worth. */
  follow: 0.04,
  habits: { soldiers: 180, war: 14, traders: 220, visits: 10, scholars: 260, pious: 60, temples: 60, young: 45, alone: 16 },
} as const;

/** Living apart until two cultures have grown out of one. Points per year; at 100 the break is complete. */
export const DRIFT = {
  /** Tiles from the heart of the culture that change nothing, points per tile beyond them, and the most. */
  distance: [34, 0.05, 3.4],
  /** Another crown, a war between the two, a land of another kind, a sea in between. */
  crown: 2.4,
  war: 2,
  land: 0.9,
  sea: 1.5,
  /** What holds it together: the same crown, and trade with the heart. */
  realm: -1.6,
  trade: -1.1,
  /** A culture that likes to be alone, or likes to spread. */
  alone: 0.8,
  /** Everybody forgets a little. */
  time: 0.3,
  /** People a city needs to go its own way, years between two breaks in one culture, and the share others need to come along. */
  people: 26,
  rest: 12,
  along: 0.45,
  /** Points by which each value of a daughter may differ, and what the life of its people adds to one of them. */
  sway: 10,
  push: 16,
  /** Sounds that change. */
  shifts: 3,
  /** At most so many cultures of one people at a time. */
  most: 7,
} as const;

/** The map: size in tiles of the specks that show who else lives there, and how solid the color lies on the land. */
export const CULTURE_MAP = { speck: 3, veil: 0.8, deep: 0.45 } as const;
