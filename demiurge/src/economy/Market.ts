import { CITY, COMMERCE, GOODS, LORE, MARKET, MONEY_OF, RECIPE_LIST, TICKS_PER_YEAR } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { foodOf, hungerOf, isFood, type City } from '../civ/City';
import { goalOf } from '../civ/Supply';
import type { Family } from '../family/Families';
import { slotOf } from '../folk/Person';
import { borrow, settleTown, type Loan } from './Credit';
import { mint } from './Mint';
import { payday } from './Wages';

const { price } = COMMERCE;
const clamp = (n: number, [low, high]: readonly [number, number]): number => Math.max(low, Math.min(high, n));

/** Prices, wages and money of all towns. Everything somebody pays goes to somebody else: money is only made in `Mint`, and lost with people who leave no heirs. */
export class Market implements System {
  readonly id = 'market';
  readonly every = MARKET.every;
  readonly loans: Loan[] = [];
  /** Counted since the world began. */
  readonly count = { workshops: 0, homes: 0, loans: 0, ruined: 0, defaults: 0, debased: 0 };
  private readonly owned = new Map<number, number[]>();

  init(s: Sim): void {
    this.loans.length = 0;
    this.owned.clear();
    for (const key of Object.keys(this.count) as Array<keyof typeof this.count>) this.count[key] = 0;
    s.families.onHeirless = (sim, p, purse) => {
      const { [slotOf(sim, p)]: at } = sim.animals.pool.city;
      const home = sim.cities.get(at) ?? sim.cities.list.find(({ name }) => name === p.home);
      if (home) home.coffer += purse;
    };
  }

  tick(s: Sim): void {
    const round = Math.floor(s.tick / MARKET.every);
    for (const c of s.cities.list) quote(c, MARKET.pace);
    if (round % 3 === 0) this.tally(s);
    s.cities.list.forEach((c, n) => {
      if ((round + n) % 3 !== 0 || c.members.length === 0) return;
      mint(s, c);
      payday(s, c);
      settleTown(s, c);
      borrow(s, c);
      const money = (c.coffer + c.wealth) / (MARKET.norm * c.members.length);
      c.level += (clamp(money, MARKET.levels) - c.level) * MARKET.drift;
    });
  }

  /** Once per season: who lives where, and who owns how much. */
  private tally(s: Sim): void {
    this.owned.clear();
    for (const f of s.families.all) {
      if (!f || f.ended >= 0) continue;
      f.city = cityOf(s, f);
      if (f.city === 0) continue;
      const list = this.owned.get(f.city);
      if (list) list.push(f.purse);
      else this.owned.set(f.city, [f.purse]);
    }
    for (const c of s.cities.list) {
      const list = (this.owned.get(c.id) ?? []).sort((a, b) => a - b);
      const tenth = Math.max(1, Math.round(list.length / 10));
      const mean = (part: number[]): number => (part.length === 0 ? 0 : part.reduce((a, b) => a + b, 0) / part.length);
      c.wealth = list.reduce((a, b) => a + b, 0);
      c.poorest = mean(list.slice(0, tenth));
      c.richest = mean(list.slice(-tenth));
    }
  }
}

/** Where a household lives: with whoever is around, first of all its head. */
function cityOf(s: Sim, f: Family): number {
  const { pool } = s.animals;
  for (const id of [f.head, ...f.members]) {
    const i = slotOf(s, s.folk.get(id));
    if (i >= 0 && pool.city[i] !== 0) return pool.city[i];
  }
  return 0;
}

/** What is missing becomes dear, what is plenty becomes cheap. */
export function quote(c: City, pace: number): void {
  const need = Math.max(1, hungerOf(c) * CITY.reserve);
  const meals = ((need + 1) / (foodOf(c) + 1)) ** MARKET.bend;
  for (let g = 0; g < GOODS.length; g++) {
    const goal = goalOf(c, g);
    const ratio = isFood(g) ? meals : goal < 1 ? 1 : ((goal + 2) / (c.stock[g] + 2)) ** MARKET.bend;
    c.prices[g] += (price[g] * clamp(ratio, [MARKET.low, MARKET.high]) - c.prices[g]) * pace;
  }
}

/** Price of a good as a share of the usual one. */
export const ratioOf = (c: City, good: number): number => c.prices[good] / price[good];

/** How much dearer a good is in one town than in another, within limits. */
export const gapOf = (from: City, to: City, good: number): number => clamp(to.prices[good] / from.prices[good], MARKET.gap);

/** What a good costs whoever buys it here. */
export const costOfGood = (c: City, good: number): number => c.prices[good] * c.level;

/** How dear the goods of a kind of workshop are, as a share of the usual price. */
export function dearness(c: City, type: number): number {
  let sum = 0;
  let n = 0;
  for (const { at, makes } of RECIPE_LIST) {
    if (at !== type) continue;
    sum += ratioOf(c, makes[0][0]);
    n++;
  }
  return n === 0 ? 1 : sum / n;
}

/** How people pay here: number of MONEY. */
export const moneyOf = (c: City): number => MONEY_OF[Math.min(c.ages[LORE.economy], MONEY_OF.length - 1)];

/** Years since a tick. */
export const yearsSince = (s: Sim, tick: number): number => (s.tick - tick) / TICKS_PER_YEAR;
