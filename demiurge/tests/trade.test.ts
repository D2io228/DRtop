import { describe, expect, it } from 'vitest';
import { radiusOf, type City } from '../src/civ/City';
import { bestDeal } from '../src/civ/Commerce';
import { MARCH, PART } from '../src/civ/Raids';
import { BUILDING, CARAVAN, CITY, GOOD, JOB, SICKNESS, TICKS_PER_YEAR, TRADE_BRINGS, TRADE_GAIN, TRADE_ROUTE, yearsToTicks } from '../src/engine/config';
import type { GameEvent } from '../src/engine/EventBus';
import type { Game } from '../src/engine/Game';
import type { Sim } from '../src/engine/Sim';
import { Toasts, type ToastView } from '../src/engine/Toasts';
import { reportTrade } from '../src/engine/TradeNews';
import { describeCity } from '../src/inspect/city';
import type { InspectorModel } from '../src/inspect/model';
import { describePerson } from '../src/inspect/person';
import { describeRoute } from '../src/inspect/route';
import { statsOf } from '../src/inspect/stats';
import { opinions, sumOf } from '../src/realm/Opinions';
import { curveOf, TradeLines, widthOf } from '../src/render/TradeLines';
import { placeAt, slotOf, TREK, type Caravan } from '../src/trade/Caravan';
import { closeBooks, gainOf, richFrom, worthOf, type TradeRoute } from '../src/trade/Route';
import { god } from './god';
import { build, flat, realmOf, run, town } from './worlds';

const texts = (model: InspectorModel | null): string =>
  (model?.sections ?? []).flatMap(({ label, rows }) => [label, ...rows.map((r) => `${r.label}: ${r.value} ${(r.links ?? []).map((l) => l.name).join(', ')} ${r.why ?? ''}`)]).join('\n');

interface Pair {
  readonly s: Sim;
  readonly a: City;
  readonly b: City;
}

/** Two towns with markets: one is full of grain, the other one of wood. */
function pair(kin = false, apart = 34, people = 26): Pair {
  const s = flat();
  const a = town(s, people, 90, 100);
  const b = town(s, people, 90 + apart, 100, kin ? 0 : 1);
  if (kin) b.realm = a.realm;
  for (const c of [a, b]) {
    build(s, c, BUILDING.market, c.x + 3, c.y - 8);
    build(s, c, BUILDING.store, c.x + 9, c.y - 2);
    build(s, c, BUILDING.store, c.x + 9, c.y + 3);
  }
  // Until they know how much room there is in the stores.
  run(s, CITY.census * 2);
  return { s, a, b };
}

function fill({ a, b }: Pair): void {
  a.stock.fill(0, 0, GOOD.gold);
  b.stock.fill(0, 0, GOOD.gold);
  a.stock[GOOD.grain] = a.foodRoom * 0.95;
  b.stock[GOOD.grain] = 30;
  b.stock[GOOD.wood] = b.goodsRoom * 0.8;
}

function open({ s, a, b }: Pair): TradeRoute {
  const route = s.trade.open(s, a, b, false);
  if (!route) throw new Error('no route');
  return route;
}

/** Hands over a load by hand: what a journey does when somebody stands at the stall. */
const deal = ({ s, a, b }: Pair, grain = 30, wood = 25): number => {
  const i = a.members[0];
  return s.trade.journey(s, i, a, b, { good: GOOD.grain, amount: grain }, wood > 0 ? { good: GOOD.wood, amount: wood } : null, false);
};

/** Runs until something is true; the stores are kept full all the while. */
function until(p: Pair, years: number, done: () => boolean): boolean {
  for (let k = 0; k < years * TICKS_PER_YEAR; k++) {
    if (k % 60 === 0) fill(p);
    if (done()) return true;
    p.s.step();
  }
  return done();
}

/** Two seconds pass for the routes, and for nobody else. */
function look({ s }: Pair): void {
  for (let k = 0; k < 41; k++) {
    s.tick++;
    s.trade.tick(s);
  }
  s.events.flush();
}

const heard = (s: Sim, ...types: Array<GameEvent['type']>): GameEvent[] => {
  const list: GameEvent[] = [];
  for (const type of types) s.events.on(type, (event) => list.push(event));
  return list;
};

describe('a standing route', () => {
  it('opens when two towns have dealt with each other often enough, and not before', () => {
    const p = pair();
    const events = heard(p.s, 'route.opened');
    for (let n = 1; n < TRADE_ROUTE.opens.land; n++) expect(deal(p)).toBe(0);
    expect(p.s.trade.between(p.a.id, p.b.id)).toBeNull();
    // One journey long ago is forgotten.
    p.s.tick += yearsToTicks(TRADE_ROUTE.opens.forgets) + 1;
    expect(deal(p)).toBe(0);
    expect(p.s.trade.list).toHaveLength(0);
    for (let n = 1; n < TRADE_ROUTE.opens.land; n++) deal(p);
    const route = p.s.trade.between(p.b.id, p.a.id);
    expect(route).toMatchObject({ a: p.a.id, b: p.b.id, sea: false, trips: 1, halt: null });
    expect(route?.length).toBeGreaterThan(30);
    p.s.events.flush();
    expect(events).toHaveLength(1);
    expect(events[0].data).toMatchObject({ from: p.a.name, to: p.b.name, first: 1, sea: 0, kin: 0 });
  });

  it('earns more with age, distance, different goods, roads and friendship', () => {
    const p = pair();
    const route = open(p);
    const gain = (): number => sumOf(gainOf(p.s, route, p.a, p.b));
    const young = gain();
    p.s.tick += 20 * TICKS_PER_YEAR;
    const old = gain();
    expect(old).toBeGreaterThan(young);
    for (const g of [GOOD.grain, GOOD.wood, GOOD.ore]) route.there.now[g] = 9;
    const mixed = gain();
    expect(mixed).toBeGreaterThan(old);
    const { paved } = route;
    route.paved = 1;
    expect(gain()).toBeCloseTo(mixed - paved * TRADE_GAIN.roads + TRADE_GAIN.roads, 1);
    route.length *= 3;
    expect(gain()).toBeGreaterThan(mixed + TRADE_GAIN.roads);
  });

  it('makes both towns richer, but never rich without end', () => {
    const p = pair();
    open(p);
    for (const c of [p.a, p.b]) c.stock[GOOD.gold] = 0;
    const own = deal(p);
    expect(own).toBeGreaterThan(0);
    expect(p.b.stock[GOOD.gold]).toBeGreaterThan(0);
    // A poor load earns less.
    const poor = pair();
    open(poor);
    for (const c of [poor.a, poor.b]) c.stock[GOOD.gold] = 0;
    expect(deal(poor, 5, 0)).toBeLessThan(own);
    // Three hundred journeys later.
    for (let n = 0; n < 300; n++) p.a.stock[GOOD.gold] += deal(p);
    for (const c of [p.a, p.b]) {
      expect(c.stock[GOOD.gold]).toBeGreaterThan(richFrom(c) * 0.8);
      expect(c.stock[GOOD.gold]).toBeLessThanOrEqual(richFrom(c));
    }
  });

  it('keeps books: what a year brings, and what the last years count', () => {
    const p = pair();
    const route = open(p);
    deal(p, 30, 20);
    const first = worthOf(route);
    expect(first).toBeCloseTo(30 + 20, 3);
    closeBooks(route);
    expect(worthOf(route)).toBeCloseTo(first, 3);
    closeBooks(route);
    expect(worthOf(route)).toBeCloseTo(first / 2, 3);
    for (let n = 0; n < 30; n++) closeBooks(route);
    expect(worthOf(route)).toBeLessThan(first * 0.05);
  });

  it('improves relations a little, passes on knowledge, and wins people for a faith', () => {
    const p = pair();
    const { s, a, b } = p;
    const [here, there] = [realmOf(s, a), realmOf(s, b)];
    const points = (): number => opinions(s, here, there).find(({ key }) => key === 'routes')?.points ?? 0;
    expect(points()).toBe(0);
    const route = open(p);
    run(s, 80);
    expect(points()).toBeCloseTo(TRADE_BRINGS.opinion.route, 0);
    Object.assign(route, { since: route.since - 40 * TICKS_PER_YEAR });
    run(s, 80);
    expect(points()).toBeCloseTo(TRADE_BRINGS.opinion.route + TRADE_BRINGS.opinion.year * TRADE_BRINGS.opinion.years, 1);
    expect(points()).toBeLessThanOrEqual(TRADE_BRINGS.opinion.most);
    deal(p);
    expect(route.lessons).toBeGreaterThan(0);
    // Every believer of the town talks at the market of the other one, for years.
    const faith = s.faiths.arise(s, a.members.filter((i) => s.animals.pool.job[i] !== JOB.ruler)[0], 'voice', null);
    for (const i of a.members) s.faiths.convert(s, s.folk.of(s, i), faith, 'neighbors');
    for (let n = 0; n < 200 && route.souls === 0; n++) deal(p);
    expect(route.souls).toBeGreaterThan(0);
    expect(b.members.some((i) => s.folk.of(s, i).faith === faith.id)).toBe(true);
  });

  it('closes for a plague and for a siege, opens again, and is given up when it takes too long', () => {
    const p = pair();
    const events = heard(p.s, 'route.closed');
    const route = open(p);
    p.a.locked = p.s.tick;
    p.a.sick = SICKNESS.known;
    look(p);
    expect(route.halt).toBe('plague');
    expect(p.s.trade.due(p.s, route, p.a.id)).toBe(false);
    p.a.locked = p.a.sick = 0;
    look(p);
    expect(route.halt).toBeNull();
    p.a.sick = SICKNESS.known;
    look(p);
    p.s.tick += yearsToTicks(TRADE_ROUTE.shut);
    look(p);
    expect(p.s.trade.list).toHaveLength(0);
    expect(events.map(({ data }) => data?.why)).toEqual(['plague']);
  });

  it.each([
    ['war', (p: Pair) => p.s.wars.declare(p.s, realmOf(p.s, p.a), realmOf(p.s, p.b))],
    ['robbed', (p: Pair, route: TradeRoute) => route.robbed.push(p.s.tick, p.s.tick, p.s.tick)],
    ['idle', (_: Pair, route: TradeRoute) => { route.last = route.left[0] = route.left[1] = -yearsToTicks(TRADE_ROUTE.idle) - 1; }],
    ['gone', (p: Pair) => { p.b.members.length = 0; }],
  ] as const)('ends for a reason that can be read: %s', (why, happen) => {
    const p = pair();
    const events = heard(p.s, 'route.closed');
    happen(p, open(p));
    look(p);
    expect(p.s.trade.list).toHaveLength(0);
    expect(p.s.trade.between(p.a.id, p.b.id)).toBeNull();
    expect(events.map(({ data }) => data?.why)).toEqual([why]);
  });
});

it.each([0, 1])('the news name the town that is gone, whichever it is (%i)', (n) => {
  const p = pair();
  const events = heard(p.s, 'route.closed');
  open(p);
  const lost = [p.a, p.b][n];
  lost.members.length = 0;
  look(p);
  expect(events[0].data).toMatchObject({ why: 'gone', gone: lost.name });
});

describe('caravans', () => {
  /** Runs until a caravan has left the first town. */
  function leave(p: Pair): Caravan {
    const { list } = p.s.trade.caravans;
    if (!until(p, 6, () => list.some(({ stage, from }) => stage === TREK.away && from === p.a.id))) throw new Error('no caravan');
    return list.find(({ stage, from }) => stage === TREK.away && from === p.a.id) as Caravan;
  }

  it('walk with their animals to the other market and back, and bring gold home', { timeout: 40000 }, () => {
    const p = pair();
    const { s } = p;
    const route = open(p);
    const caravan = leave(p);
    const { pool } = s.animals;
    const leader = pool.resolve(caravan.leader);
    expect(pool.task[leader]).toBe(JOB.trader);
    expect(caravan.beasts).toBeGreaterThanOrEqual(1);
    const size = 1 + caravan.hands.length + caravan.beasts;
    expect(size).toBeGreaterThanOrEqual(CARAVAN.size[0]);
    expect(size).toBeLessThanOrEqual(CARAVAN.size[1]);
    expect(texts(describePerson(s, leader, false))).toMatch(/Leads the caravan|empty packs/);
    let farthest = 0;
    let torn = 0;
    const here = { x: 0, y: 0 };
    const home = until(p, 6, () => {
      const i = pool.resolve(caravan.leader);
      if (caravan.stage !== TREK.away && caravan.stage !== TREK.back) return caravan.stage === TREK.over;
      if (i < 0) return true;
      farthest = Math.max(farthest, pool.x[i]);
      // The animals walk behind, one after the other, and are never torn apart.
      for (let n = 0; n < caravan.beasts; n++) {
        placeAt(caravan, slotOf(caravan, n, true), 1, here);
        torn = Math.max(torn, Math.hypot(here.x - pool.x[i], here.y - pool.y[i]) - slotOf(caravan, n, true));
      }
      return false;
    });
    expect(home).toBe(true);
    expect(farthest).toBeGreaterThan(p.b.x - 14);
    expect(torn).toBeLessThan(0.6);
    expect(route.trips).toBeGreaterThan(0);
    expect(route.gold).toBeGreaterThan(0);
    expect(p.b.stock[GOOD.gold] + p.a.stock[GOOD.gold]).toBeGreaterThan(0);
    // The animals fade away, and the caravan is forgotten.
    run(s, 40);
    expect(s.trade.caravans.list).not.toContain(caravan);
  });

  it('are robbed by raiders, come home with nothing, and are not forgotten', { timeout: 40000 }, () => {
    const p = pair(false, 60);
    const { s, a } = p;
    const route = open(p);
    const c = town(s, 12, 106, 150, 3);
    const events = heard(s, 'caravan.robbed');
    const caravan = leave(p);
    const { pool } = s.animals;
    expect(until(p, 1, () => pool.x[pool.resolve(caravan.leader)] > a.x + radiusOf(a) + 1)).toBe(true);
    const band = c.members.slice(0, 5);
    const raid = s.raids.send(s, c, p.b, band);
    raid.stage = MARCH.out;
    const i = pool.resolve(caravan.leader);
    for (const [n, j] of band.entries()) {
      pool.x[j] = pool.prevX[j] = pool.x[i] + 2 + n * 0.3;
      pool.y[j] = pool.prevY[j] = pool.y[i] + 2;
    }
    run(s, 20);
    expect(events).toHaveLength(1);
    expect(events[0].data).toMatchObject({ from: a.name, to: p.b.name, by: c.name, byId: c.id });
    expect(Number(events[0].data?.worth)).toBeGreaterThan(0);
    expect([caravan.beasts, caravan.amount, caravan.stage]).toEqual([0, 0, TREK.back]);
    expect(pool.load[i]).toBe(0);
    expect(band.some((j) => pool.load[j] > 0 && pool.strokes[j] === PART.back)).toBe(true);
    expect(route.robbed).toHaveLength(1);
    expect(texts(describeRoute(s, route))).toContain('Robbed lately');
  });
});

describe('what can be seen of it', () => {
  it('a card tells everything about a route, and the card of a town leads there', () => {
    const p = pair();
    const { s, a, b } = p;
    const route = open(p);
    deal(p);
    run(s, 41);
    const plague = s.plagues.begin(s, 'fever', a.x, a.y, a, 'crowd', a.members[0]);
    a.plague = plague.id;
    s.trade.sicken(s, a, b);
    const card = describeRoute(s, route);
    const text = texts(card);
    expect(card?.title).toBe(`${a.name} and ${b.name}`);
    expect(text).toMatch(/Grain 30/);
    expect(text).toMatch(/Wood 25/);
    expect(text).toMatch(/a market \+0\.7/);
    expect(text).toMatch(/Good will: \+1\.\d/);
    expect(text).toContain(plague.name);
    expect(text).not.toMatch(/undefined|NaN|[{}]/);
    const rows = describeCity(s, b).sections.find(({ label }) => label === 'Trade routes')?.rows ?? [];
    expect(rows).toHaveLength(1);
    expect(rows[0].links).toEqual([{ id: route.id, name: a.name, to: 'route', gone: false }]);
  });

  it('news come only of what ties two realms together, of robbers, and of the end of something old', () => {
    const p = pair();
    const { s, a, b } = p;
    const read = new Set<string>();
    const called: string[] = [];
    const toasts = new Toasts((views: readonly ToastView[]) => {
      for (const { text } of views) read.add(text);
    });
    const g = { forward: { active: false }, sim: s, toasts, stage: { fx: { labels: { add: (text: string) => called.push(text) } } } };
    reportTrade(g as unknown as Game, s);
    const tell = (): string[] => {
      s.events.flush();
      for (let k = 0; k < 400; k++) toasts.update(50);
      const news = [...read];
      read.clear();
      return news;
    };
    const route = open(p);
    expect(tell()).toEqual([expect.stringMatching(new RegExp(`${a.name}.*${b.name}`))]);
    expect(called).toHaveLength(1);
    // A second one between the same two realms is everyday life.
    const c = town(s, 8, 90, 150);
    c.realm = a.realm;
    expect(s.trade.open(s, c, b, false)).not.toBeNull();
    s.trade.close(s, route, 'idle');
    // Three years are soon forgotten, a war has news of its own; twenty years are not.
    expect(tell().filter((text) => text.includes('trade') && text.includes(a.name) && text.includes('over'))).toEqual([]);
    const old = open(p);
    Object.assign(old, { since: old.since - 20 * TICKS_PER_YEAR });
    tell();
    s.trade.close(s, old, 'idle');
    expect(tell().join()).toMatch(/after 20 years/);
  });

  it('statistics count routes, their worth, and trade ships', () => {
    const p = pair();
    const tiles = (): Array<[string, number]> => statsOf(p.s, 'realms', 0).tiles.map(({ key, value }) => [key, value]);
    expect(tiles()).toEqual(expect.arrayContaining([['routes', 0], ['trade', 0], ['ships', 0]]));
    open(p);
    deal(p, 30, 20);
    expect(tiles()).toEqual(expect.arrayContaining([['routes', 1], ['trade', 50]]));
  });

  it('a click beside a line on the map of trade opens its card, and only there', () => {
    const p = pair();
    const route = open(p);
    const { selection } = god(p.s);
    const game = selection as unknown as { g: { stage: { mapModes: { mode: string }; tradeMap: { lines: TradeLines } } } };
    const lines = new TradeLines();
    lines.update(p.s, 16, true);
    game.g.stage.tradeMap = { lines };
    const k = (route.way.length >> 2) * 2;
    const [x, y] = [route.way[k], route.way[k + 1]];
    expect(lines.at(x, y, 1.5)).toBe(route);
    expect(lines.at(x, y + 9, 1.5)).toBeNull();
    selection.pick(p.s, x, y, 6);
    expect(selection.route).toBeNull();
    game.g.stage.mapModes.mode = 'trade';
    selection.pick(p.s, x, y, 6);
    expect(selection.route).toBe(route);
    expect(selection.model(p.s)?.key).toBe(`route ${route.id}`);
    // A route that has ended takes its card along.
    p.s.trade.close(p.s, route, 'war');
    expect(selection.model(p.s)).toBeNull();
  });

  it('lines begin and end at the towns, are smooth, and are wider the more they are worth', () => {
    const corner = Float32Array.from([...Array.from({ length: 20 }, (_, k) => [k, 0]), ...Array.from({ length: 20 }, (_, k) => [19, k + 1])].flat());
    const line = curveOf(corner, 3);
    expect([line[0], line[1]]).toEqual([0, 0]);
    expect([line[line.length - 2], line[line.length - 1]]).toEqual([19, 20]);
    let sharpest = 0;
    for (let k = 2; k < line.length - 2; k += 2) {
      const [one, two] = [Math.atan2(line[k + 1] - line[k - 1], line[k] - line[k - 2]), Math.atan2(line[k + 3] - line[k + 1], line[k + 2] - line[k])];
      sharpest = Math.max(sharpest, Math.abs(Math.atan2(Math.sin(two - one), Math.cos(two - one))));
    }
    expect(sharpest).toBeLessThan(0.75);
    expect(widthOf(60)).toBeGreaterThan(widthOf(5));
    expect(widthOf(9000)).toBe(widthOf(90));
  });

  it('nobody walks to a town that has nothing they want', () => {
    const { s, a, b } = pair();
    for (const c of [a, b]) c.stock.fill(0);
    expect(bestDeal(s, a)).toBeNull();
  });
});
