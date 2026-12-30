import { describe, expect, it } from 'vitest';
import { BUILDING, FIRST_RACE, GOOD, HORSES, JOB, MARKET, RIDING, ROAD, SHIP, SHIPS, SHIP_DEFS, STEP, TICKS_PER_SEASON, TICKS_PER_YEAR, VEHICLE, VEHICLES, WATER } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { store, type City } from '../src/civ/City';
import { quote } from '../src/economy/Market';
import { lackOf, stallsOf } from '../src/civ/Supply';
import { modelFor } from '../src/sea/Shipyard';
import { fill } from '../src/sea/Swell';
import { TREK } from '../src/trade/Caravan';
import { TRIP } from '../src/trade/Caravans';
import type { TradeRoute } from '../src/trade/Route';
import { HORSE, keep, vehicleOf } from '../src/transport/Herd';
import { aged, build, city, flat, run, town } from './worlds';

function stabled(people = 24): { s: Sim; c: City } {
  const s = flat();
  const c = town(s, people);
  build(s, c, BUILDING.stable, c.x + 6, c.y - 7);
  c.stock[GOOD.grain] = 400;
  return { s, c };
}

describe('horses', () => {
  it('are caught with a rope, led home, and broken in', { timeout: 40000 }, () => {
    const { s, c } = stabled();
    for (let n = 0; n < 14; n++) s.animals.spawn(s, HORSE, c.x + 16 + (n % 5), c.y - 6 + n, 0);
    expect(stallsOf(c)).toBe(HORSES.stalls);
    let most = 0;
    for (let t = 0; t < 4 && c.stock[GOOD.horses] < 1; t++) {
      run(s, TICKS_PER_YEAR / 2);
      c.stock[GOOD.grain] = 400;
      most = Math.max(most, c.jobs[JOB.groom]);
    }
    expect(most).toBeGreaterThan(0);
    expect(c.stock[GOOD.horses]).toBeGreaterThanOrEqual(1);
    // Never the last ones.
    expect(s.ecology.counts[HORSE]).toBeGreaterThanOrEqual(HORSES.spare - 1);
  });

  it('eat grain, have foals when they are fed, and die when they are not', () => {
    const { s, c } = stabled();
    c.stock[GOOD.horses] = 4;
    const before = c.stock[GOOD.grain];
    for (let n = 0; n < 4; n++) {
      s.tick += TICKS_PER_SEASON;
      keep(s, c);
    }
    expect(c.stock[GOOD.grain]).toBeLessThan(before - 4);
    expect(c.foals).toBeGreaterThan(0.4);
    expect(c.stock[GOOD.horses] % 1).toBe(0);
    c.stock[GOOD.horses] = 40;
    const fed = c.stock[GOOD.horses] + c.foals;
    for (let n = 0; n < 8; n++) {
      s.tick += TICKS_PER_SEASON;
      c.stock[GOOD.grain] = 0;
      c.stock[GOOD.meat] = 0;
      keep(s, c);
    }
    expect(c.mettle).toBeLessThan(0.3);
    expect(c.stock[GOOD.horses] + c.foals).toBeLessThan(fed * 0.7);
  });

  it('carry whoever travels alone, faster, and come home or run free', () => {
    const { s, c } = stabled();
    const { pool } = s.animals;
    const i = c.members[0];
    const far = (on: boolean): void => {
      pool.task[i] = on ? JOB.trader : 0;
      pool.step[i] = on ? STEP.labor : STEP.none;
      pool.strokes[i] = TRIP.away;
    };
    c.stock[GOOD.horses] = 1;
    pool.x[i] = c.x;
    pool.y[i] = c.y;
    far(true);
    s.transport.tick(s);
    expect(pool.mount[i]).toBeGreaterThan(0);
    expect(c.stock[GOOD.horses]).toBe(0);
    expect(s.transport.riders).toBe(1);
    far(false);
    s.transport.tick(s);
    expect(pool.mount[i]).toBe(0);
    expect(c.stock[GOOD.horses]).toBe(1);
    // Dead riders lose their horse.
    far(true);
    s.transport.tick(s);
    const wild = s.ecology.counts[HORSE];
    const herd = [...Array(pool.count).keys()].filter((k) => pool.alive[k] === 1 && pool.species[k] === HORSE).length;
    s.animals.kill(s, i, 'age');
    s.transport.tick(s);
    expect([...Array(pool.count).keys()].filter((k) => pool.alive[k] === 1 && pool.species[k] === HORSE).length).toBe(herd + 1);
    expect(wild).toBeGreaterThanOrEqual(0);
  });
});

describe('carts', () => {
  it('need horses, wheels and a dry way', () => {
    const { c } = stabled();
    expect(vehicleOf(c, 2)).toBe(VEHICLE.mule);
    c.stock[GOOD.horses] = 3;
    expect(vehicleOf(c, 2)).toBe(VEHICLE.horse);
    c.stock[GOOD.carts] = 3;
    expect(vehicleOf(c, 2)).toBe(VEHICLE.cart);
    expect(vehicleOf(c, 2, false)).toBe(VEHICLE.horse);
    expect(VEHICLES[VEHICLE.cart].holds).toBeGreaterThan(VEHICLES[VEHICLE.horse].holds * 2);
    expect(VEHICLES[VEHICLE.cart].rough).toBeLessThan(VEHICLES[VEHICLE.mule].rough);
  });

  /** Grain on one side of a river, hunger on the other, and one bridge between them. */
  function banks(): { s: Sim; a: City; b: City; route: TradeRoute; at: number } {
    const s = flat();
    const { world } = s;
    for (let y = 60; y < 200; y++) world.water[y * world.w + 118] = WATER.river;
    const a = town(s, 26, 100, 128);
    const b = town(s, 64, 142, 128, 1);
    for (const c of [a, b]) {
      build(s, c, BUILDING.market, c.x + 3, c.y - 8);
      build(s, c, BUILDING.store, c.x + 9, c.y - 2);
      for (let k = 0; k < 3; k++) build(s, c, BUILDING.store, c.x + 9 + k * 4, c.y + 3);
      build(s, c, BUILDING.stable, c.x - 3, c.y - 12);
    }
    const at = 128 * world.w + 118;
    for (let x = 102; x < 140; x++) s.traffic.lay(s, 128 * world.w + x, ROAD.road);
    run(s, 80);
    const route = s.trade.open(s, a, b, false);
    if (!route) throw new Error('no route');
    return { s, a, b, route, at };
  }

  it('are built by whoever saws the boards, once there are boards enough', { timeout: 40000 }, () => {
    const s = flat();
    const c = town(s, 40);
    build(s, c, BUILDING.sawmill, c.x + 6, c.y + 4);
    const yard = build(s, c, BUILDING.wainwright, c.x - 9, c.y + 4);
    const { pool } = s.animals;
    let there = 0;
    for (let t = 0; t < 6 * TICKS_PER_YEAR && c.stock[GOOD.carts] < 1; t += 25) {
      c.stock[GOOD.grain] = c.foodRoom * 0.8;
      c.stock[GOOD.wood] = Math.max(c.stock[GOOD.wood], 40);
      c.stock[GOOD.tools] = Math.max(c.stock[GOOD.tools], 6);
      run(s, 25);
      if (c.members.some((i) => pool.job[i] === JOB.carpenter && pool.work[i] === yard.id)) there++;
      // Without boards nobody stands before an empty bench.
      else if (c.stock[GOOD.boards] < 8) expect(yard.people).toBe(0);
    }
    expect(there).toBeGreaterThan(0);
    expect(c.stock[GOOD.carts]).toBeGreaterThanOrEqual(1);
  });

  it('a lost bridge changes prices', { timeout: 60000 }, () => {
    const prices = [false, true].map((lost) => {
      const { s, a, b, route, at } = banks();
      let carts = 0;
      const seen = new Set<number>();
      for (let t = 0; t < 7 * TICKS_PER_YEAR; t += 50) {
        a.stock[GOOD.grain] = a.foodRoom * 0.95;
        a.stock[GOOD.wood] = 0;
        b.stock[GOOD.wood] = b.goodsRoom * 0.8;
        b.stock[GOOD.grain] *= 0.85;
        for (const c of [a, b]) for (const good of [GOOD.horses, GOOD.carts]) c.stock[good] = Math.max(c.stock[good], 4);
        // Somebody keeps the road and its bridge in repair, or takes the bridge away again as soon as the towns have built a new one.
        if (lost && s.world.road[at] !== ROAD.none) s.traffic.lay(s, at, ROAD.none);
        for (let k = at - 16; k < at + 22; k++) if ((k !== at || !lost) && s.world.road[k] < ROAD.road) s.traffic.lay(s, k, ROAD.road);
        run(s, 50);
        for (const caravan of s.trade.caravans.list) {
          // Sooner or later there is a third town, on this side of the river.
          if (seen.has(caravan.id) || caravan.stage === TREK.load || caravan.route !== route.id) continue;
          seen.add(caravan.id);
          if (caravan.vehicle === VEHICLE.cart) carts++;
        }
      }
      expect(route.fords).toBe(lost ? 1 : 0);
      expect(seen.size).toBeGreaterThan(1);
      if (lost) expect(carts).toBe(0);
      else expect(carts).toBeGreaterThan(0);
      // The same empty market, and one caravan the way it can come now: what it brings decides what bread costs.
      b.stock.fill(0);
      const { bag, bulk = 1 } = s.trade.caravans.roomFor(a, route);
      store(b, GOOD.grain, Math.min(bag * bulk, lackOf(b, GOOD.grain)));
      for (let round = 0; round < 12; round++) quote(b, MARKET.pace);
      return b.prices[GOOD.grain];
    });
    expect(prices[1]).toBeGreaterThan(prices[0] * 1.05);
  });
});

describe('ships', () => {
  it('are as good as the age, the yard and the wood allow', () => {
    const s = flat();
    const c = city(s, 100, 100, 12);
    c.stock[GOOD.wood] = 500;
    c.stock[GOOD.cloth] = 100;
    aged(c, 3);
    const early = modelFor(c, 1);
    aged(c, 6);
    const bare = modelFor(c, 1);
    build(s, c, BUILDING.shipyard, 110, 100);
    const late = modelFor(c, 1);
    expect(SHIPS[early].key).toBe('barge');
    expect(SHIP_DEFS[late].hold).toBeGreaterThan(SHIP_DEFS[bare].hold);
    c.stock[GOOD.wood] = 3;
    expect(SHIP_DEFS[modelFor(c, 0)].key).toBe('raft');
  });

  it('take less water where a light burns', () => {
    const s = flat();
    const c = city(s, 100, 100, 4);
    expect(s.transport.lit(110, 100)).toBe(false);
    build(s, c, BUILDING.lighthouse, 104, 100);
    run(s, RIDING.every);
    expect(s.transport.lit(110, 100)).toBe(true);
    expect(s.transport.lit(100 + RIDING.shines * 2, 100)).toBe(false);
    const { fleet } = s.boats;
    const b = fleet.allocate();
    fleet.model[b] = SHIP.boat;
    fleet.roll[b] = 3;
    fill(fleet, b, 1);
    const dark = fleet.water[b];
    fleet.water[b] = 0;
    fill(fleet, b, RIDING.guides);
    expect(fleet.water[b]).toBeLessThan(dark);
  });
});

it('riders are people', () => expect(HORSE).toBeLessThan(FIRST_RACE));
