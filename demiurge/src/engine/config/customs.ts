import type { ValueKey } from './cultures';

/** What can be seen of the life of a people, each 0..1: the land around its towns, its trades, its clans and its age. */
export const FACTS = ['dry', 'cold', 'wet', 'high', 'woods', 'farms', 'fish', 'hunt', 'herds', 'gather', 'harbor', 'swords', 'trade', 'cloth', 'clay', 'metal', 'clans', 'written', 'crowd', 'old', 'faithful'] as const;
export type FactKey = (typeof FACTS)[number];

/** What customs change in the towns of a people: all of them multiply, 1 = as elsewhere. Read with `manner(city, key)`. */
export const MANNERS = ['burns', 'clean', 'pride', 'cheer', 'guests', 'mix', 'feud', 'gold', 'blows', 'sack', 'cloth', 'pottery', 'boards', 'tools', 'dowry', 'arranged', 'kin'] as const;
export type MannerKey = (typeof MANNERS)[number];
export const MANNER = Object.fromEntries(MANNERS.map((key, n) => [key, n])) as Record<MannerKey, number>;

export interface CustomDef {
  readonly key: string;
  /** Points for all of a fact, and for all their heart. */
  readonly from?: Partial<Record<FactKey, number>>;
  readonly suits?: Partial<Record<ValueKey, number>>;
  readonly does?: Partial<Record<MannerKey, number>>;
}

/** How a people does what everybody does. Order is part of the save format: only append. */
export const CUSTOMS = [
  { key: 'house', choices: [
    { key: 'wood', from: { woods: 26 } },
    { key: 'clay', from: { dry: 44, clay: 8 }, does: { burns: 0.5 } },
    { key: 'turf', from: { cold: 40 }, does: { burns: 0.7 } },
    { key: 'reed', from: { wet: 44, fish: 6 }, does: { burns: 1.4 } },
    { key: 'stone', from: { high: 40, crowd: 14 }, does: { burns: 0.4 } },
  ] },
  { key: 'dish', choices: [
    { key: 'bread', from: { farms: 40 } },
    { key: 'fish', from: { fish: 90, harbor: 10 } },
    { key: 'meat', from: { hunt: 90, herds: 60 }, suits: { martial: 8 } },
    { key: 'garden', from: { gather: 38, woods: 10 }, suits: { spiritual: 6 } },
  ] },
  { key: 'feast', choices: [
    { key: 'harvest', from: { farms: 34 } },
    { key: 'sun', from: { cold: 16, faithful: 16 }, suits: { spiritual: 22 } },
    { key: 'sea', from: { harbor: 18, fish: 50 }, suits: { expansionist: 8 } },
    { key: 'elders', from: { clans: 24, old: 16 }, suits: { isolationist: 14, spiritual: 6 } },
    { key: 'games', from: { swords: 60, crowd: 10 }, suits: { martial: 24 } },
  ] },
  { key: 'burial', choices: [
    { key: 'earth', from: { farms: 26, old: 6 }, suits: { mercantile: 8 } },
    { key: 'fire', from: { cold: 14, crowd: 14, swords: 12 }, suits: { martial: 22 }, does: { clean: 1.06 } },
    { key: 'mound', from: { clans: 26, old: 14, high: 8 }, does: { pride: 1.15 } },
    { key: 'water', from: { harbor: 16, fish: 24, wet: 16 }, suits: { expansionist: 14 }, does: { clean: 0.97 } },
  ] },
  { key: 'wedding', choices: [
    { key: 'heart', from: { crowd: 12 }, suits: { expansionist: 12, scholarly: 8 }, does: { arranged: 0.5 } },
    { key: 'parents', from: { clans: 26, old: 8 }, suits: { isolationist: 12 }, does: { arranged: 1.5, dowry: 1.2 } },
    { key: 'gifts', from: { trade: 34, herds: 14 }, suits: { mercantile: 18 }, does: { dowry: 1.6 } },
  ] },
  { key: 'kin', choices: [
    { key: 'couple', from: { crowd: 24, trade: 12 }, suits: { expansionist: 8 }, does: { kin: 0.75 } },
    { key: 'hearth', from: { farms: 24 } },
    { key: 'clan', from: { clans: 34, herds: 14, high: 6 }, suits: { martial: 10, isolationist: 8 }, does: { kin: 1.35 } },
  ] },
  { key: 'wrongs', choices: [
    { key: 'judges', from: { written: 34, crowd: 10 }, suits: { scholarly: 14 }, does: { feud: 0.7, blows: 0.8 } },
    { key: 'gold', from: { trade: 30 }, suits: { mercantile: 16 }, does: { gold: 1.8, feud: 0.85 } },
    { key: 'blood', from: { clans: 26, swords: 24 }, suits: { martial: 20 }, does: { feud: 1.4, gold: 0.5, blows: 1.25 } },
  ] },
  { key: 'guests', choices: [
    { key: 'open', from: { trade: 34, harbor: 12 }, suits: { mercantile: 16, isolationist: -20 }, does: { guests: 0.75, mix: 1.4 } },
    { key: 'wary', from: { farms: 14 } },
    { key: 'closed', from: { swords: 14, high: 8 }, suits: { isolationist: 30 }, does: { guests: 1.5, mix: 0.6 } },
  ] },
  { key: 'battle', choices: [
    { key: 'mercy', from: { faithful: 14, trade: 12 }, suits: { spiritual: 12, martial: -12 }, does: { sack: 0.6 } },
    { key: 'honor', from: { clans: 12, old: 10 }, suits: { martial: 10 }, does: { pride: 1.05 } },
    { key: 'plunder', from: { swords: 40 }, suits: { martial: 14, expansionist: 14 }, does: { sack: 1.4 } },
  ] },
  { key: 'art', choices: [
    { key: 'song', from: { gather: 14, old: 6 }, suits: { spiritual: 12 }, does: { cheer: 1.12 } },
    { key: 'carving', from: { woods: 22, cold: 8 }, suits: { isolationist: 10 }, does: { boards: 1.08 } },
    { key: 'weaving', from: { cloth: 60, herds: 24 }, suits: { mercantile: 12 }, does: { cloth: 1.1 } },
    { key: 'pottery', from: { clay: 60, dry: 14 }, suits: { scholarly: 10 }, does: { pottery: 1.1 } },
    { key: 'metal', from: { metal: 24, high: 14 }, suits: { martial: 10 }, does: { tools: 1.08 } },
  ] },
] as const satisfies ReadonlyArray<{ readonly key: string; readonly choices: readonly CustomDef[] }>;
export type CustomKey = (typeof CUSTOMS)[number]['key'];
export const CUSTOM = Object.fromEntries(CUSTOMS.map(({ key }, n) => [key, n])) as Record<CustomKey, number>;
export const MANY: ReadonlyArray<readonly CustomDef[]> = CUSTOMS.map(({ choices }) => choices);

export const HABIT = {
  /** Points a custom has for being the old one, for every year of it, and at most; by which another must lead, and how likely it changes then in half a year; more for every point. */
  old: [8, 0.35, 20],
  lead: 5,
  chance: [0.12, 0.012],
  /** Points for what others do: for all of a town that lives by it, for each town they trade with, for the court; and for being ahead by an age. */
  live: 40,
  trade: 3,
  court: 8,
  ahead: 0.35,
  most: 24,
  /** Points of chance: no two peoples of the same land are quite alike. */
  whim: 16,
  /** Tiles around a town that tell what the land is like. */
  reach: 18,
  /** Share of cheer for the food a people loves best, when there is enough of it. */
  dish: 0.06,
  plenty: 0.4,
} as const;

/** The yearly day on which nobody works: when it is (tick of the year), how long it lasts, and what it does. */
export const FEAST = {
  days: { harvest: 420, sun: 225, sea: 90, elders: 560, games: 150 },
  lasts: 36,
  people: 10,
  /** Food eaten per head, warmth between those who stand together, and memory of it. */
  food: 0.25,
  warmth: 0.6,
  /** Nobody feasts with less than this share of a year's food in store; years without a feast after which one is news. */
  stores: 0.25,
  news: 8,
  /** One of so many keeps watch and goes on working. */
  watch: 9,
} as const;
/** All feasts there are: those of the peoples, in the order of the custom, and the day on which a town was saved. */
export const FEASTS = [...CUSTOMS[2].choices.map(({ key }) => key), 'rescue'] as const;
export type FeastKey = (typeof FEASTS)[number];

/** Two peoples in one town become a third: share the smaller one needs, years side by side, people of the town, and how far its heart may go its own way. */
export const BLEND = { share: 0.26, years: 9, people: 24, sway: 14 } as const;
