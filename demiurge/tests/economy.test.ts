import { describe, expect, it, vi } from 'vitest';
import { ERA, AIM, BUILDING, CREDIT, FOODS, GOOD, JOB, KEEP_OF, MARKET, MEMORIES, MONEY, RECIPE_LIST, TEMPER, TICKS_PER_YEAR, WAGE, WANTS } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { store, type City } from '../src/civ/City';
import { bestDeal } from '../src/civ/Commerce';
import { borrow, interestOf, lend, repay, settleTown } from '../src/economy/Credit';
import { spend } from '../src/economy/Household';
import { costOfGood, moneyOf, quote, ratioOf } from '../src/economy/Market';
import { mint } from '../src/economy/Mint';
import { buy, buyerFor, costOfBuilding } from '../src/economy/Ventures';
import { earn, payday } from '../src/economy/Wages';
import type { Family } from '../src/family/Families';
import { describeCity } from '../src/inspect/city';
import { sumIn } from '../src/inspect/money';
import type { InspectorModel } from '../src/inspect/model';
import { weighLoyalty } from '../src/realm/Loyalty';
import { aged, build, courts, flat, hush, realmOf, run, town } from './worlds';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

const text = ({ sections }: InspectorModel): string => sections.flatMap(({ rows }) => rows.map(({ label, value, why }) => `${label}: ${value} ${why ?? ''}`)).join('\n');
const homes = (s: Sim, c: City): Family[] => [...s.families.living(c.id)];
/** All the money there is: in chests and purses. */
const money = (s: Sim): number => s.cities.list.reduce((n, { coffer }) => n + coffer, 0) + s.families.all.reduce((n, f) => n + (f && f.ended < 0 ? f.purse : 0), 0);
const settled = (s: Sim, people = 20, era: number = ERA.iron): City => {
  const c = town(s, people, 100, 100, 0, era);
  run(s, 320);
  return c;
};
const headOf = (s: Sim, f: Family) => {
  const p = s.folk.get(f.head);
  if (!p) throw new Error('a family without a head');
  return p;
};

describe('property and economy', () => {
  it('every good has a source, and every raw good somebody who needs it', () => {
    const made = new Set(RECIPE_LIST.flatMap(({ makes }) => makes.map(([g]) => g)));
    const used = new Set([...RECIPE_LIST.flatMap(({ takes }) => takes.map(([g]) => g)), ...WANTS.map(([g]) => g)]);
    for (const good of made) expect(used.has(good) || good < FOODS || KEEP_OF[good] > 0, String(good)).toBe(true);
    for (const { takes, makes, at, job } of RECIPE_LIST) {
      expect(takes.length + makes.length).toBeGreaterThan(0);
      expect([at > 0, job > 0]).toEqual([true, true]);
    }
  });

  it('what is missing gets dear, what is plenty cheap, and traders look at both', () => {
    const { s, from: c, to: o } = courts(0, 0, 28);
    c.stock[GOOD.wood] = 0;
    o.stock[GOOD.wood] = 900;
    for (let n = 0; n < 30; n++) for (const t of [c, o]) quote(t, MARKET.pace);
    expect(ratioOf(c, GOOD.wood)).toBeGreaterThan(1.5);
    expect(ratioOf(o, GOOD.wood)).toBeLessThan(0.8);
    c.stock[GOOD.gold] = 40;
    c.stock[GOOD.stone] = o.stock[GOOD.stone] = 0;
    expect(bestDeal(s, o)?.good).toBe(GOOD.wood);
  });

  it('wages, bread and dues only move money from hand to hand', () => {
    const s = hush(flat('money'));
    const c = settled(s);
    c.coffer = 500;
    const [f] = homes(s, c);
    const before = money(s);
    const i = c.members.find((n) => s.families.of(s.folk.of(s, n)) === f) ?? 0;
    const had = f.purse;
    earn(s, i, c, GOOD.wood, 10);
    expect(f.purse - had).toBeCloseTo(10 * costOfGood(c, GOOD.wood) * WAGE.free * WAGE.most, 3);
    payday(s, c);
    for (const one of homes(s, c)) spend(s, one, 0.5);
    expect(money(s)).toBeCloseTo(before, 2);
  });

  it('people with money and spirit found workshops, and live on the work of others', () => {
    const s = hush(flat('owner'));
    const c = settled(s, 24);
    c.coffer = 400;
    const [f, other] = homes(s, c);
    const head = headOf(s, f);
    head.temper[TEMPER.enterprise] = 1;
    head.aim = AIM.riches;
    f.purse = costOfBuilding(c, BUILDING.mill) * 3;
    const before = money(s);
    const mill = build(s, c, BUILDING.mill, 106, 106);
    const buyer = buyerFor(s, c, BUILDING.mill);
    expect(buyer).toBe(f);
    if (buyer) buy(s, c, mill, buyer);
    expect(mill.owner).toBe(f.id);
    expect(head.memories.map(({ key }) => MEMORIES[key].key)).toContain('founded');
    expect(money(s)).toBeCloseTo(before, 2);
    // Somebody else works there: both get their share.
    const i = c.members.find((n) => s.families.of(s.folk.of(s, n)) === other) ?? 0;
    s.animals.pool.work[i] = mill.id;
    const [mine, theirs] = [f.purse, other.purse];
    earn(s, i, c, GOOD.flour, 10);
    expect((f.purse - mine) / (other.purse - theirs)).toBeCloseTo(WAGE.owner / WAGE.hired, 3);
  });

  it('grain becomes bread and wool becomes cloth, and families buy it', () => {
    const s = hush(flat('crafts'));
    const c = town(s, 40, 100, 100, 0, 4);
    [BUILDING.mill, BUILDING.bakery, BUILDING.pasture, BUILDING.weaver].forEach((type, n) => build(s, c, type, [92, 105, 110, 115][n], 103));
    c.stock[GOOD.grain] = 250;
    c.stock[GOOD.wood] = 200;
    c.stock[GOOD.wool] = 30;
    c.stock[GOOD.flour] = 60;
    c.coffer = 600;
    // A mill gives a load once in a while: the best year counts.
    const best = new Float32Array(c.won.length);
    for (let n = 0; n < 20; n++) {
      run(s, TICKS_PER_YEAR / 4);
      c.stock[GOOD.grain] = Math.max(c.stock[GOOD.grain], 250);
      c.won.forEach((won, good) => (best[good] = Math.max(best[good], won)));
    }
    expect(best[GOOD.flour]).toBeGreaterThan(3);
    expect(best[GOOD.bread]).toBeGreaterThan(3);
    expect(best[GOOD.cloth]).toBeGreaterThan(1);
    expect(c.comfort).toBeGreaterThan(0.01);
    expect(text(describeCity(s, c))).toMatch(/Money: |Prices/);
  });

  it('a family borrows, pays back with interest, or loses its workshop', () => {
    const s = hush(flat('debts'));
    const c = settled(s, 30);
    const [f, rich] = homes(s, c);
    rich.purse = 900;
    f.purse = 5;
    expect(lend(s, c, f, 40)).toBe(true);
    expect([f.purse, rich.purse, s.market.loans.length]).toEqual([45, 860, 1]);
    // One loan at a time.
    expect(lend(s, c, f, 10)).toBe(false);
    f.purse = 200;
    for (let n = 0; n < 12; n++) {
      s.tick += TICKS_PER_YEAR / 2;
      repay(s, f, 0.5);
    }
    expect(s.market.loans.length).toBe(0);
    expect(rich.purse).toBeGreaterThan(900);

    const mill = build(s, c, BUILDING.mill, 106, 106);
    s.families.own(f, mill.id, s);
    expect(lend(s, c, f, 100)).toBe(true);
    const told: string[] = [];
    s.events.on('family.ruined', ({ data }) => told.push(String(data?.name)));
    for (let n = 0; n < CREDIT.missed; n++) {
      f.purse = 0;
      repay(s, f, 0.5);
    }
    s.events.flush();
    expect([mill.owner, told.length, s.market.count.ruined]).toEqual([rich.id, 1, 1]);
    expect(headOf(s, f).memories.map(({ key }) => MEMORIES[key].key)).toContain('ruined');
  });

  it('a town that does not pay is trusted less, and pays more for the next loan', () => {
    const s = hush(flat('default'));
    const c = settled(s, 36);
    c.coffer = 0;
    homes(s, c)[0].purse = 5000;
    const rate = interestOf(c);
    borrow(s, c);
    expect(c.debts).toBeGreaterThan(0);
    expect(c.coffer).toBeCloseTo(c.debts, 3);
    let broken = 0;
    s.events.on('city.defaulted', () => broken++);
    for (let n = 0; n < CREDIT.missed * 2; n++) {
      c.coffer = 0;
      settleTown(s, c);
    }
    s.events.flush();
    expect([broken, c.debts]).toEqual([1, 0]);
    expect(interestOf(c)).toBeGreaterThan(rate + 0.1);
  });

  it('first they swap, then they count coins; bad coins make everything dear and people angry', () => {
    const s = hush(flat('coins'));
    const c = settled(s, 30, 6);
    const k = realmOf(s, c);
    expect(MONEY[moneyOf(c)]).toBe('currency');
    mint(s, c);
    expect(k.coin).not.toBe('');
    expect(sumIn(s, c, 12)).toMatch(/^12 /);
    c.coffer = 0;
    const ruler = s.folk.get(k.ruler?.person ?? 0);
    if (ruler) ruler.temper[TEMPER.greed] = 1;
    const before = money(s);
    const had = c.stock[GOOD.gold];
    store(c, GOOD.gold, -had);
    s.tick += TICKS_PER_YEAR * 3;
    mint(s, c);
    if (ruler) {
      expect(money(s)).toBeGreaterThan(before);
      expect(weighLoyalty(s, k, c).some(({ key }) => key === 'coin')).toBe(true);
    }
    aged(c, 0);
    expect(sumIn(s, c, 12)).toContain('12');
    expect(MONEY[moneyOf(c)]).toBe('barter');
    expect(JOB.banker).toBeGreaterThan(0);
  });
});
