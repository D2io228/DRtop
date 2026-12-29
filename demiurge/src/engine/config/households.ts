import { RACES, type RaceKey } from './races';

/** Families as they live and own together. */
export const FAMILY = {
  /** Ticks between two rounds, and into how many turns all families are divided: each is looked at twice a year. */
  every: 25,
  turns: 12,
  /** What the first families of the world own, at least and at most, in worth of grain. */
  first: [6, 40],
  /** Share of the purse of their parents that two take along into a marriage: for love, and when the parents have arranged it. */
  dowry: [0.12, 0.3],
  /** Of an inheritance: what the single heir gets where everything goes to one, and what is left for the others. */
  sole: 0.85,
  /** Share by which heirs must have been treated differently for the one with less to mind, and how much they do. */
  slight: 0.3,
  slighted: -45,
  /** Points for the trade of one's family, and share of it that children learn at home per year. */
  trade: 0.3,
  taught: 0.12,
  /** How much the parents have to say: tradition from which they choose for their children, and what they make of love and of money. */
  arranges: 0.5,
  love: 0.35,
  worth: 7,
} as const;

/** What two who are married feel for each other, -100..100. */
export const WEDLOCK = {
  /** At the wedding: for love, or arranged. */
  start: [58, 14],
  /** Where it is heading: how well they get along by nature, with children, in need, and with somebody else in between. */
  nature: 95,
  children: 14,
  need: -45,
  affair: -40,
  base: 14,
  /** Share of the way per year. */
  pace: 0.3,
  /** From here on somebody looks for warmth elsewhere, chance per year for whoever is not loyal at all, and chance per year that it comes out. */
  strays: 0,
  straying: 0.5,
  found: 0.45,
  betrayed: -70,
  /** From here on they part, lower where customs forbid it, and chance per year. */
  breaks: -38,
  sacred: 34,
  parting: 0.6,
  /** Years a divorced person stays alone. */
  alone: 0.6,
} as const;

/** Who takes in children without parents. Points. */
export const ADOPTION = {
  grandparent: 60, sibling: 55, uncle: 45, kin: 25, friend: 18, childless: 22, heart: 40, full: -8, away: -30, least: 5,
  /** Tiles to other towns where relatives are looked for. */
  reach: 90,
} as const;

/** Endings of family names, by race; the first part comes from the tongue of their culture. */
const ENDS: Record<RaceKey, readonly string[]> = {
  human: ['dell', 'mont', 'ward', 'low', 'rick', 'sen', 'ova', 'ard', 'ett', 'mer', 'iano', 'wyn'],
  elf: ['anor', 'iel', 'thalas', 'orien', 'ellan', 'avar', 'issar', 'ondil'],
  dwarf: ['brand', 'grim', 'stein', 'hammer', 'delve', 'mund', 'gard', 'ingr'],
  orc: ['gash', 'mok', 'zug', 'nakh', 'dur', 'gor', 'ruk', 'thar'],
};
export const LINE_ENDS: ReadonlyArray<readonly string[]> = RACES.map(({ key }) => ENDS[key]);
