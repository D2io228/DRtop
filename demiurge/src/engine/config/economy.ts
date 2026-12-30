import { GOOD, JOBS, type GoodKey, type JobKey } from './civ';

/** Prices, wages and money. All sums are in worth: the price of one measure of grain in a normal year. */
export const MARKET = {
  /** Ticks between two rounds of prices, and how fast they follow. */
  every: 50,
  pace: 0.25,
  /** How strongly want and plenty show, and the limits as shares of the usual price. */
  bend: 0.5,
  low: 0.5,
  high: 3,
  /** Money per head at which prices are what they are, and the limits of the level. */
  norm: 16,
  levels: [0.35, 6],
  drift: 0.2,
  /** Worth in the chest of a new town, per head. */
  chest: 5,
  /** While people pay in kind, stores stand in for money: share of what is missing that is added per season. */
  kind: 0.15,
  /** Yearly share of everything above a usual purse that a household gives to the town, while no ruler asks for more. */
  dues: 0.1,
  /** How far the difference between two markets counts for a trader. */
  gap: [0.5, 2.5],
} as const;

export const WAGE = {
  /** Shares of what somebody brings in: in a workshop of the town, of their own, of somebody else, and the share of that owner. */
  free: 0.72,
  own: 0.85,
  hired: 0.52,
  owner: 0.3,
  /** Share of what a trip brings in that belongs to the trader. */
  margin: 0.4,
  /** Yearly pay from the chest. */
  salary: { builder: 7, soldier: 7, scholar: 8, priest: 7, ruler: 18, trader: 9, banker: 10, groom: 8, official: 11 } as Partial<Record<JobKey, number>>,
  /** Worth per head in the chest at which wages are paid in full, and the most they rise. */
  full: 4,
  most: 1.25,
} as const;
export const SALARY: Float32Array = Float32Array.from(JOBS, (key) => WAGE.salary[key] ?? 0);

/** What a household buys besides food: units per head and year, and from which wealth (worth per head) it buys more than it needs. */
export const WANTS: ReadonlyArray<readonly [number, number]> = (Object.entries({ cloth: 0.34, pottery: 0.24, leather: 0.17, furniture: 0.07, wine: 0.3 }) as Array<[GoodKey, number]>).map(([key, n]) => [GOOD[key], n] as const);
export const SPENDING = { share: 0.4, rich: 45, more: 2.5, fade: 0.5 } as const;

/** What a building costs somebody who has it built, per unit of wood, stone and work, and how many times that they must own. */
export const VENTURE = {
  wood: 1, stone: 1.5, work: 0.25, spare: 1.25,
  /** Points: spirit of enterprise, greed, the trade of the family, a wish for riches or a home, and from how many they act. */
  enterprise: 1.2, greed: 0.4, trade: 0.5, wish: 0.35, least: 0.42,
  /** From this price of its goods on (share of the usual) a workshop is founded although the town asks for none. */
  dear: 1.7,
} as const;

export const MONEY = ['barter', 'tokens', 'coins', 'currency', 'banks'] as const;
export type MoneyKey = (typeof MONEY)[number];
/** By level of trade and money: tokens with weights, coins with coinage, own coins, and bills of exchange. */
export const MONEY_OF: readonly number[] = [0, 0, 1, 1, 2, 2, 3, 4, 4];

export const MINT = {
  /** Share of the gold in store that becomes coins per season, and the worth of one piece. */
  share: 0.12,
  worth: 4,
  /** Below this share of full pay a ruler thinks of worse coins; share of all money added, and the greed it takes in peace. */
  need: 0.35,
  debase: 0.2,
  greed: 0.62,
  /** Loyalty a debased coin costs, and years it is remembered. */
  shame: -10,
  years: 6,
} as const;

export const CREDIT = {
  /** Share of a price that can be borrowed, wealth of a lender compared with the sum, and years. */
  most: 0.6,
  lender: 2.5,
  years: 5,
  /** Yearly interest where everybody is trusted, and what lost trust adds. */
  rate: 0.08,
  risk: 0.3,
  /** Rates that were missed in a row before it is over, and what trust loses and regains per year. */
  missed: 4,
  broken: [0.12, 0.45],
  heals: 0.04,
  /** Loans one banker looks after. Before there are banks a town knows only a few. */
  each: 14,
  private: 3,
  /** A town borrows below this share of full pay: worth per head. */
  town: 5,
  short: 0.3,
} as const;

/** Names of money, by race: every kingdom that strikes its own takes one. */
export const COINS = {
  human: ['crown', 'florin', 'mark', 'ducat', 'penny', 'shilling'],
  elf: ['leaf', 'star', 'petal', 'moonpiece', 'willow'],
  dwarf: ['hammer', 'ingot', 'anvil', 'beard', 'cog'],
  orc: ['fang', 'skull', 'claw', 'tusk', 'ring'],
} as const;
