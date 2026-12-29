import type { RampId } from './palette';
import { RACES, type RaceKey } from './races';

/** How two kingdoms stand to each other. Order is part of the save format: only append. */
export const RELATIONS = ['peace', 'trade', 'alliance', 'vassal', 'truce', 'war', 'pact', 'defense', 'guarantee', 'embargo', 'crowns'] as const;
export type RelationKey = (typeof RELATIONS)[number];
/** Colors on the map of relations; the kingdom itself, and those it does not know. */
export const RELATION_RAMPS: Record<RelationKey | 'own' | 'lord' | 'unknown', RampId> = {
  own: 'gold', peace: 'linen', trade: 'info', alliance: 'success', vassal: 'copperOre', lord: 'gems', truce: 'blossom', war: 'danger', unknown: 'furGrey',
  pact: 'grassland', defense: 'jungle', guarantee: 'steel', embargo: 'ember', crowns: 'berry',
};
export const RELATION = Object.fromEntries(RELATIONS.map((k, i) => [k, i])) as Record<RelationKey, number>;

/**
 * What one kingdom remembers of another, besides its grudges. `points` of opinion for one deed, `most` of
 * them together, `years` after which about a third is left. Wrongs fade more slowly among those who bear
 * grudges. Order is part of the save format: only append.
 */
export const DEEDS = [
  { key: 'trade', points: 1.5, most: 18, years: 3 },
  { key: 'gift', points: 16, most: 32, years: 6 },
  { key: 'insult', points: -14, most: -28, years: 6 },
  { key: 'refused', points: -5, most: -10, years: 3 },
  { key: 'broken', points: -22, most: -44, years: 10 },
  { key: 'war', points: -26, most: -52, years: 16 },
  { key: 'rescued', points: 18, most: 30, years: 12 },
  { key: 'deserted', points: -24, most: -36, years: 10 },
  { key: 'seceded', points: -34, most: -34, years: 14 },
  { key: 'discord', points: -34, most: -48, years: 5 },
  { key: 'spied', points: -16, most: -32, years: 6 },
  { key: 'dealt', points: 14, most: 20, years: 8 },
] as const satisfies ReadonlyArray<{ key: string; points: number; most: number; years: number }>;
export type DeedKey = (typeof DEEDS)[number]['key'];
export const DEED = Object.fromEntries(DEEDS.map((d, i) => [d.key, i])) as Record<DeedKey, number>;

/** What the peoples think of each other before anybody has done anything. */
const KIN: Record<RaceKey, Record<RaceKey, number>> = {
  human: { human: 10, elf: 2, dwarf: 6, orc: -14 },
  elf: { human: 0, elf: 18, dwarf: -6, orc: -22 },
  dwarf: { human: 6, elf: -6, dwarf: 16, orc: -18 },
  orc: { human: -8, elf: -14, dwarf: -10, orc: 4 },
};
export const KINSHIP: ReadonlyArray<readonly number[]> = RACES.map(({ key }) => RACES.map((other) => KIN[key][other.key]));

/** Points of opinion, from -100 to 100. */
export const OPINION = {
  least: -100,
  most: 100,
  /** A long common border: points per tile of it, at most; allies mind it less. */
  border: { perTile: -0.2, most: -30, allied: 0.3 },
  /** Being next to somebody with so many times the strength. */
  fear: { from: 1.8, points: -6, most: -18 },
  /** A grudge with all its weight. */
  raid: -22,
  felling: -16,
  /** What a bond is worth every day. */
  trade: 8,
  alliance: 18,
  lord: 6,
  vassal: 12,
  truce: 4,
  pact: 4,
  defense: 12,
  guarantee: 14,
  crowns: 24,
  embargo: -10,
  war: -30,
  /** The same enemy. */
  foe: 22,
  /** Years a wrong is remembered by those who remember it for 15; the others in proportion, within limits. */
  memory: { years: 15, least: 0.6, most: 3 },
} as const;

/**
 * What it takes to agree on something: points against it on the side that asks and on the side that is
 * asked, the opinion from which it breaks, and how much more it is worth than a lesser bond.
 */
export const PACTS = {
  trade: { ask: 6, accept: 2, end: -22, weight: 10 },
  alliance: { ask: 38, accept: 34, end: 4, most: 3, weight: 30 },
  /** A small kingdom beside a strong one looks for protection: share of its strength, and least opinion. */
  vassal: { share: 0.42, ask: 4, accept: 0, end: -30, most: 3, weight: 20 },
  /**
   * Old friends of the same blood become one: years they have to stand together, share of the strength, and points for a
   * throne that shakes, for being weaker (each time by half, and at most), and for having sworn an oath already.
   */
  union: { ask: 40, accept: 48, years: 8, share: 0.8, weight: 50, shaky: 0.3, small: [7, 16], sworn: 8 },
  /** Not to attack each other for so many years. It takes no friendship: a foe elsewhere, awe, or a sword that is busy will do. */
  pact: { ask: 7, accept: 4, years: 9, weight: 4, opinion: 0.4, threat: 12, awe: 9, busy: 12, weary: 8, war: -22 },
  /** To stand by each other, but only when one of them is attacked. */
  defense: { ask: 24, accept: 20, end: -4, most: 4, weight: 22, threat: 20 },
  /** A strong crown gives its word for a small one, and asks nothing for it but to keep a rival out. */
  guarantee: { ask: 8, accept: -10, end: -24, most: 3, weight: 14, share: 0.5, interest: 20, opinion: 0.6 },
  /** No goods across the border: ill will it takes, chance per season for each point of pride and anger, years. */
  embargo: { below: -22, chance: 0.4, years: 4 },
  /** Land for coins: price per head and per building, tiles at most, and what speaks for it and against it. */
  buy: { head: 3, house: 1, near: 60, loyal: 0.7, foreign: 14, far: 0.18, poor: 16, pride: -26, caution: -26, opinion: 0.35, again: 8 },
  /** Children of two thrones: opinion it takes, ages, coins of the dowry, chance per season. */
  match: { least: 4, gap: 14, dowry: 20, chance: 0.3 },
  /** One head, two crowns: stability of the stronger one from which they stay together for good when it dies. */
  crowns: { firm: 52, kin: 14 },
  /** Points for each whole point of a trait: love of trade, honesty, and pride before somebody stronger. */
  traits: { trade: 20, trust: 12, pride: 24 },
  /** What an ally is worth when somebody strong and hostile is near. */
  threat: 14,
  /** Points for every tile between the courts. */
  distance: -0.05,
  /** Ill will from which a ruler with a sharp tongue sends an insult, and the chance per season for each point of pride and anger. */
  insult: { below: -18, chance: 0.35 },
  /** Good will bought: opinion below which a gift is worth it, share of the gold or food that is sent, least of it. */
  gift: { below: 14, chance: 0.22, share: 0.18, least: 6, most: 40 },
  /** Tiles to walk within which kingdoms hear of each other. */
  hearsay: 95,
  /** What makes the weak look for the wing of somebody they fear. */
  awe: 30,
  /** Years after a refusal before the same question is asked again. */
  patience: 6,
  /** Years a bond holds at least, whatever happens. */
  holds: 3,
  /** Traders carry more to a partner: worth of a journey. */
  bonus: 1.35,
} as const;

/** What an envoy carries to another court. Order is part of the save format: only append. */
export const ERRANDS = ['trade', 'alliance', 'vassal', 'gift', 'insult', 'tribute', 'end', 'peace', 'union', 'pact', 'defense', 'guarantee', 'embargo', 'buy', 'match', 'news', 'spy', 'aid'] as const;
export type ErrandKey = (typeof ERRANDS)[number];
export const ERRAND = Object.fromEntries(ERRANDS.map((k, i) => [k, i])) as Record<ErrandKey, number>;

export const ENVOY = {
  haste: 1.25,
  /** How much an envoy wants to arrive, compared with eating and sleeping. */
  wish: 0.74,
  /** Seconds of an audience, and years an envoy waits for a new ruler. */
  audience: 4,
  waits: 0.6,
  /** Years after which the errand is forgotten. */
  giveUp: 5,
  /** Tiles from the plaza at which an envoy is received. */
  court: 3.5,
  /** Share of the stores a vassal sends every year, and the most of it. */
  tribute: { share: 0.1, most: 30, years: 1 },
} as const;
