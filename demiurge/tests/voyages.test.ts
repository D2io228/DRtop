import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { City } from '../src/civ/City';
import { bestDeal, partners } from '../src/civ/Commerce';
import { BOAT, BOAT_DEFS, BUILDING, CITY, GOOD, SEA, SICKNESS, STEP, TICKS_PER_YEAR, TRADE_GAIN } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { describeBoat } from '../src/inspect/boat';
import type { InspectorModel } from '../src/inspect/model';
import { mate } from '../src/sea/Crews';
import { AFLOAT, ORDER } from '../src/sea/Fleet';
import { wreck } from '../src/sea/Harm';
import { turnTo } from '../src/sea/Orders';
import { pierPlot } from '../src/sea/Piers';
import { layKeel } from '../src/sea/Shipyard';
import { LEG } from '../src/trade/Merchants';
import { bestVoyage, ports } from '../src/trade/Overseas';
import { gainOf, richFrom } from '../src/trade/Route';
import { harborOf } from '../src/trade/Survey';
import { aged, build, city, flat, run } from './worlds';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

const texts = (model: InspectorModel): string => model.sections.flatMap(({ rows }) => rows.map((r) => `${r.label}: ${r.value} ${(r.links ?? []).map((l) => l.name).join(', ')} ${r.why ?? ''}`)).join('\n');

/** A strait from one side of the map to the other: two lands, and no way around. */
const STRAIT = { y0: 62, y1: 90 };

interface Shores {
  readonly s: Sim;
  readonly a: City;
  readonly b: City;
}

/** A town on each shore, both with a market and a finished dock: one is full of grain, the other one of wood. */
function shores(people = 26): Shores {
  const s = flat();
  const { world } = s;
  for (let y = STRAIT.y0; y < STRAIT.y1; y++) for (let x = 0; x < world.w; x++) s.land.shape(y * world.w + x, SEA - 0.15);
  s.land.finish(s);
  s.boats.ways.begin(world);
  world.fish.fill(0);
  const found = (y: number, shore: number, race: number): City => {
    const c = city(s, 100.5, y, people, race);
    const away = Math.sign(y - shore);
    build(s, c, BUILDING.hearth, 99, y - 0.5);
    build(s, c, BUILDING.store, 92, y - 2.5);
    build(s, c, BUILDING.store, 92, y + 2.5);
    build(s, c, BUILDING.market, 107, y + away * 3 - 0.5);
    const plot = pierPlot(s, shore * world.w + 100);
    if (!plot) throw new Error('no place for a pier');
    build(s, c, BUILDING.dock, plot.x, plot.y);
    c.shore = shore * world.w + 100;
    aged(c, 4);
    const realm = s.kingdoms.get(c.realm);
    if (realm) realm.era = 4;
    return c;
  };
  const a = found(100.5, STRAIT.y1, 0);
  const b = found(50.5, STRAIT.y0 - 1, 1);
  run(s, CITY.census * 2);
  return { s, a, b };
}

function fill({ a, b }: Shores): void {
  a.stock.fill(0, 0, GOOD.gold);
  b.stock.fill(0, 0, GOOD.gold);
  a.stock[GOOD.grain] = a.foodRoom * 0.95;
  b.stock[GOOD.grain] = 30;
  b.stock[GOOD.wood] = b.goodsRoom * 0.8;
}

/** A finished trade ship at the quay of the first town. */
function moor({ s, a }: Shores): number {
  a.stock[GOOD.wood] = 400;
  const harbor = harborOf(s, a);
  if (!harbor) throw new Error('no harbor');
  const b = layKeel(s, a, s.world.buildings[harbor.dock] as NonNullable<(typeof s.world.buildings)[number]>, BOAT.trader);
  const { fleet, harbors } = s.boats;
  const { x, y, dir } = harbors.berth(harbor, BOAT.trader, fleet.berth[b]);
  fleet.x[b] = fleet.prevX[b] = x;
  fleet.y[b] = fleet.prevY[b] = y;
  fleet.dir[b] = dir;
  fleet.work[b] = 1;
  turnTo(s, b, AFLOAT.moored, ORDER.none);
  return b;
}

/** Runs until something is true; the stores are kept full all the while. */
function until(p: Shores, years: number, done: () => boolean): boolean {
  for (let k = 0; k < years * TICKS_PER_YEAR; k++) {
    if (k % 60 === 0) fill(p);
    if (done()) return true;
    p.s.step();
  }
  return done();
}

describe('two towns with a sea between them', () => {
  let p: Shores;
  beforeEach(() => {
    p = shores();
    fill(p);
  });

  it('are no partners on foot, but by ship', () => {
    const { s, a, b } = p;
    expect(s.world.landmass[s.world.at(a.x, a.y)]).not.toBe(s.world.landmass[s.world.at(b.x, b.y)]);
    expect([...partners(s, a)]).toEqual([]);
    expect(bestDeal(s, a)).toBeNull();
    const harbor = harborOf(s, a);
    if (!harbor) throw new Error('no harbor');
    // The way over the sea is worked out first.
    let list = ports(s, a, harbor);
    for (let k = 0; k < 40 && !list; k++) {
      s.step();
      list = ports(s, a, harbor);
    }
    fill(p);
    expect(list).toHaveLength(1);
    expect(list?.[0].city).toBe(b);
    expect(list?.[0].far).toBeGreaterThan(8);
    expect(bestVoyage(s, a, harbor, BOAT_DEFS[BOAT.trader].hold)?.deal).toMatchObject({ city: b.id, good: GOOD.grain });
    // Not with a town that is shut because of a plague, and not in a war.
    b.sick = SICKNESS.known;
    b.locked = s.tick;
    expect(ports(s, a, harbor)).toEqual([]);
  });

  it('trade by ship: loaded, over the sea, a bargain, and home with goods and gold; and then regularly', { timeout: 60000 }, () => {
    const { s, a, b } = p;
    const ship = moor(p);
    const { fleet } = s.boats;
    const { merchants } = s.trade;
    const { pool } = s.animals;
    const legs = new Set<number>();
    const told: string[] = [];
    let lowest = Infinity;
    let most = 0;
    let bread = Infinity;
    const home = until(p, 6, () => {
      const voyage = merchants.of(s, ship);
      if (voyage && !legs.has(voyage.leg)) {
        legs.add(voyage.leg);
        told.push(texts(describeBoat(s, ship, false)));
      }
      if (fleet.state[ship] === AFLOAT.sail || fleet.state[ship] === AFLOAT.work) {
        lowest = Math.min(lowest, fleet.y[ship]);
        most = Math.max(most, fleet.load[ship]);
        for (let seat = 0; seat < fleet.crew[ship]; seat++) bread = Math.min(bread, pool.rations[mate(s, ship, seat)]);
      }
      return legs.has(LEG.home) && !voyage && fleet.state[ship] === AFLOAT.moored;
    });
    expect(home).toBe(true);
    expect([...legs].sort()).toEqual([LEG.load, LEG.out, LEG.unload, LEG.haggle, LEG.stow, LEG.home]);
    expect(lowest).toBeLessThan(STRAIT.y0 + 10);
    expect(most).toBeGreaterThan(8);
    // Nobody goes hungry on board.
    expect(bread).toBeGreaterThan(0);
    for (const text of told) {
      expect(text).toContain(b.name);
      expect(text).not.toMatch(/undefined|NaN|[{}]/);
    }
    const opened = until(p, 8, () => s.trade.between(a.id, b.id) !== null);
    expect(opened).toBe(true);
    const route = s.trade.between(a.id, b.id);
    if (!route) throw new Error('no route');
    expect(route.sea).toBe(true);
    expect(gainOf(s, route, a, b).some(({ key, points }) => key === 'sea' && points === TRADE_GAIN.sea)).toBe(true);
    // The line on the map runs from town to town, over the water.
    const { way } = route;
    expect(Math.hypot(way[0] - a.x, way[1] - a.y) + Math.hypot(way[way.length - 2] - b.x, way[way.length - 1] - b.y)).toBeLessThan(2);
    let wet = 0;
    for (let k = 0; k < way.length; k += 2) if (s.world.isDeep(s.world.at(way[k], way[k + 1]))) wet++;
    expect(wet).toBeGreaterThan(1);
    expect(until(p, 8, () => route.trips > 1 && a.stock[GOOD.gold] > 0 && b.stock[GOOD.gold] > 0)).toBe(true);
    for (const c of [a, b]) expect(c.stock[GOOD.gold]).toBeLessThanOrEqual(richFrom(c));
  });

  it('a town with a market and a worthwhile partner over the sea builds a trade ship', { timeout: 60000 }, () => {
    const { s, a, b: other } = p;
    const { fleet } = s.boats;
    // There is wood enough at home: the others pay with gold.
    other.stock[GOOD.gold] = 60;
    const own = (): number => {
      for (let b = 0; b < fleet.count; b++) if (fleet.alive[b] === 1 && fleet.city[b] === a.id && fleet.kind[b] === BOAT.trader) return b;
      return -1;
    };
    expect(until(p, 2, () => {
      a.stock[GOOD.wood] = Math.max(a.stock[GOOD.wood], 120);
      return own() >= 0;
    })).toBe(true);
    const ship = own();
    expect(fleet.state[ship]).toBe(AFLOAT.slip);
    expect(until(p, 8, () => fleet.state[ship] > AFLOAT.launch)).toBe(true);
  });

  it('a storm keeps the merchants in port', () => {
    const { s } = p;
    const ship = moor(p);
    const { fleet } = s.boats;
    expect(until(p, 3, () => s.trade.merchants.of(s, ship)?.leg === LEG.load)).toBe(true);
    vi.spyOn(s.weather, 'thunderAt').mockReturnValue(0.9);
    for (let k = 0; k < 400; k++) {
      s.step();
      expect(fleet.state[ship]).toBeLessThan(AFLOAT.sail);
    }
    expect(texts(describeBoat(s, ship, false))).toMatch(/storm/);
  });

  it('nobody is left behind when their ship is gone', () => {
    const { s } = p;
    const ship = moor(p);
    const { fleet } = s.boats;
    expect(until(p, 5, () => fleet.state[ship] === AFLOAT.sail)).toBe(true);
    expect(s.trade.merchants.voyages.size).toBe(1);
    const crew = Array.from({ length: fleet.crew[ship] }, (_, seat) => mate(s, ship, seat));
    wreck(s, ship, 'fire');
    run(s, 400);
    expect(s.trade.merchants.voyages.size).toBe(0);
    for (const i of crew) expect(s.animals.pool.boat[i] === 0 || s.animals.pool.alive[i] === 0 || s.animals.pool.step[i] !== STEP.labor).toBe(true);
  });
});
