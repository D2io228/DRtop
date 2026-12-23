import { describe, expect, it } from 'vitest';
import { BIOMES, BUILDING, BUILDINGS, COMMERCE, DEMAND, FOODS, GOOD, GOODS, INDUSTRY, JOB, RESOURCES, TICKS_PER_SEASON, TICKS_PER_YEAR, WATER } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { foodOf, hungerOf, type City } from '../src/civ/City';
import { bestDeal } from '../src/civ/Commerce';
import { nextBuilding } from '../src/civ/Planner';
import { goalOf, lackOf, quarryYield, reasonOf, spareOf, veinNear, wear } from '../src/civ/Supply';
import { describeBuilding } from '../src/inspect/building';
import { describeCity } from '../src/inspect/city';
import { lack } from '../src/inspect/stores';
import { LOAD_ART } from '../src/render/art/gear';
import type { Building } from '../src/world/Building';
import { city, flat, run } from './worlds';

/** A finished building of a city. */
function build(s: Sim, c: City, type: number, x: number, y: number): Building {
  const b = s.buildings.begin(s, { type, race: c.race, look: 0, color: c.color, x, y, city: c.id });
  s.buildings.finish(s, b);
  c.buildings.push(b);
  return b;
}

/** A town with a hearth, stores, and nothing to worry about. */
function town(s: Sim, people = 20, x = 100, y = 100, race = 0): City {
  const c = city(s, x, y, people, race);
  build(s, c, BUILDING.hearth, x - 1, y - 1);
  build(s, c, BUILDING.store, x - 7, y - 6);
  for (let n = 0; n < Math.ceil(people / 5); n++) build(s, c, BUILDING.house, x - 10 + n * 4, y + 9);
  run(s, 40);
  c.stock[GOOD.grain] = 200;
  c.stock[GOOD.wood] = 80;
  return c;
}

/** Deposits in a square around a tile. */
function deposit(s: Sim, x: number, y: number, key: string): void {
  const kind = RESOURCES.findIndex((r) => r.key === key);
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      s.world.resource[(y + dy) * s.world.w + x + dx] = kind;
      s.world.resourceAmount[(y + dy) * s.world.w + x + dx] = 200;
    }
  }
}

/** Runs until something is true, with the larder kept full. */
function until(s: Sim, c: City, years: number, done: () => boolean): boolean {
  for (let k = 0; k < years * TICKS_PER_YEAR; k++) {
    if (k % 100 === 0) c.stock[GOOD.grain] = 200;
    s.step();
    if (done()) return true;
  }
  return false;
}

describe('quarries and mines', () => {
  it('give more stone on bare rock than on a meadow', () => {
    const s = flat();
    const c = town(s, 4);
    const b = build(s, c, BUILDING.quarry, 110, 96);
    const poor = quarryYield(s.world, b);
    expect(poor).toBeCloseTo(INDUSTRY.quarry.poor);
    const rock = BIOMES.findIndex(({ key }) => key === 'mountains');
    for (let y = 90; y < 104; y++) for (let x = 104; x < 118; x++) s.world.biome[y * s.world.w + x] = rock;
    expect(quarryYield(s.world, b)).toBe(1);
  });

  it('fill the stores by the hands of miners, and use up the vein', { timeout: 30000 }, () => {
    const s = flat();
    const c = town(s);
    build(s, c, BUILDING.smithy, 104, 92);
    build(s, c, BUILDING.quarry, 92, 100);
    const mine = build(s, c, BUILDING.mine, 110, 100);
    deposit(s, 111, 103, 'iron');
    expect(veinNear(s, c, mine)).toBeGreaterThan(0);
    const before = s.world.resourceAmount.reduce((sum, n) => sum + n, 0);
    let below = false;
    let carried = false;
    const { pool } = s.animals;
    const ok = until(s, c, 6, () => {
      below ||= mine.inside > 0;
      for (const i of c.members) carried ||= pool.load[i] > 0 && pool.carry[i] === GOOD.ore;
      return c.winning[GOOD.ore] + c.won[GOOD.ore] > 0 && c.winning[GOOD.stone] + c.won[GOOD.stone] > 0;
    });
    expect(ok).toBe(true);
    expect(below).toBe(true);
    expect(carried).toBe(true);
    expect(s.world.resourceAmount.reduce((sum, n) => sum + n, 0)).toBeLessThan(before);
    expect(describeBuilding(s, mine).sections[0].rows.some((r) => r.value.startsWith('Iron'))).toBe(true);
  });

  it('dig for gold when there is enough ore', () => {
    const s = flat();
    const c = town(s, 4);
    const mine = build(s, c, BUILDING.mine, 110, 100);
    deposit(s, 111, 104, 'copper');
    c.stock[GOOD.ore] = 100;
    expect(veinNear(s, c, mine)).toBe(-1);
    deposit(s, 111, 98, 'gold');
    const vein = veinNear(s, c, mine);
    expect(RESOURCES[s.world.resource[vein]].key).toBe('gold');
  });
});

describe('smithies', () => {
  it('turn wood and stone or ore into tools and weapons, which are worn out', { timeout: 30000 }, () => {
    const s = flat();
    const c = town(s);
    build(s, c, BUILDING.smithy, 104, 92);
    c.stock[GOOD.stone] = 30;
    const wood = c.stock[GOOD.wood];
    expect(until(s, c, 5, () => c.winning[GOOD.tools] + c.won[GOOD.tools] > 0 && c.winning[GOOD.weapons] + c.won[GOOD.weapons] > 0)).toBe(true);
    expect(c.using[GOOD.stone] + c.used[GOOD.stone]).toBeGreaterThan(0);
    expect(wood).toBeGreaterThan(0);
    c.stock[GOOD.tools] = 50;
    c.equipped = 0;
    wear(c);
    wear(c);
    expect(c.equipped).toBeCloseTo(0.75);
    expect(c.stock[GOOD.tools]).toBeLessThan(50);
    c.stock[GOOD.tools] = 0;
    wear(c);
    expect(c.equipped).toBeLessThan(0.5);
  });
});

describe('piers', () => {
  it('stand in the water with one foot on dry land', () => {
    const s = flat();
    const { world } = s;
    expect(s.buildings.fits(world, BUILDING.dock, 110, 100)).toBe(false);
    for (let y = 94; y < 102; y++) for (let x = 104; x < 118; x++) world.water[y * world.w + x] = WATER.lake;
    expect(s.buildings.fits(world, BUILDING.dock, 110, 100)).toBe(true);
    expect(s.buildings.fits(world, BUILDING.dock, 110, 97)).toBe(false);
    expect(s.buildings.fits(world, BUILDING.house, 110, 100)).toBe(false);
  });
});

describe('trade', () => {
  /** Two towns of one kingdom or of two, and what each has in store. */
  function pair(kin: boolean): { s: Sim; a: City; b: City } {
    const s = flat();
    const a = town(s, 20, 100, 100);
    const b = town(s, 12, 130, 100, kin ? 0 : 1);
    for (const c of [a, b]) c.stock.fill(0);
    if (kin) b.realm = a.realm;
    build(s, a, BUILDING.market, 104, 92);
    a.foodRoom = b.foodRoom = a.goodsRoom = b.goodsRoom = 400;
    return { s, a, b };
  }

  it('sends what one city has too much of to where it is missing', () => {
    const { s, a, b } = pair(true);
    a.stock[GOOD.grain] = 300;
    expect(spareOf(a, GOOD.grain)).toBeGreaterThan(COMMERCE.least);
    expect(lackOf(b, GOOD.grain)).toBeGreaterThan(COMMERCE.least);
    expect(bestDeal(s, a)).toMatchObject({ city: b.id, good: GOOD.grain });
    // Whoever is full buys nothing.
    b.stock[GOOD.grain] = 400;
    expect(bestDeal(s, a)).toBeNull();
  });

  it('takes payment from strangers: goods, or gold', () => {
    const { s, a, b } = pair(false);
    a.stock[GOOD.grain] = 300;
    expect(bestDeal(s, a)).toBeNull();
    b.stock[GOOD.gold] = 10;
    expect(bestDeal(s, a)).toMatchObject({ city: b.id, good: GOOD.grain });
  });

  it('is done by traders who walk there and back', { timeout: 30000 }, () => {
    const { s, a, b } = pair(false);
    a.stock[GOOD.grain] = 300;
    b.stock[GOOD.gold] = 40;
    const { pool } = s.animals;
    let far = false;
    let ok = false;
    for (let k = 0; k < 8 * TICKS_PER_YEAR && !ok; k++) {
      s.step();
      if (k % 100 === 0) a.stock[GOOD.grain] = 300;
      for (const i of a.members) far ||= pool.job[i] === JOB.trader && pool.x[i] > 122;
      ok = a.stock[GOOD.gold] > 0;
    }
    expect(far).toBe(true);
    expect(ok).toBe(true);
    expect(a.visits).toBeGreaterThan(0);
    expect(b.stock[GOOD.gold]).toBeLessThan(40);
  });
});

describe('shortages', () => {
  it('are explained: for every good that is missing there is a reason', () => {
    const s = flat();
    const { world } = s;
    const c = town(s, DEMAND.smithy.from + 4);
    c.stock.fill(0);
    c.goodsRoom = 200;
    c.ore = c.gold = -1;
    c.wanted.fill(0);
    c.jobs.fill(0);
    expect(reasonOf(world, c, GOOD.stone)).toBe('planned');
    const quarry = s.buildings.begin(s, { type: BUILDING.quarry, race: 0, look: 0, color: 0, x: 92, y: 100, city: c.id });
    c.buildings.push(quarry);
    expect(reasonOf(world, c, GOOD.stone)).toBe('site');
    s.buildings.finish(s, quarry);
    expect(reasonOf(world, c, GOOD.stone)).toBe('hands');
    c.jobs[JOB.miner] = 1;
    expect(reasonOf(world, c, GOOD.stone)).toBe('soon');
    expect(reasonOf(world, c, GOOD.ore)).toBe('vein');
    build(s, c, BUILDING.smithy, 104, 92);
    expect(reasonOf(world, c, GOOD.tools)).toBe('input');
    for (let g = FOODS; g < GOODS.length; g++) expect(lack(s, c, g)).not.toMatch(/[{}]/);
    const stores = describeCity(s, c).sections[1].rows;
    for (const good of ['Stone', 'Tools', 'Weapons', 'Wood']) expect(stores.find((r) => r.label === good)?.why, good).toBeTruthy();
  });

  it('call for the right building next', () => {
    const s = flat();
    const c = town(s, 24);
    build(s, c, BUILDING.house, 90, 92);
    build(s, c, BUILDING.house, 94, 88);
    build(s, c, BUILDING.lumber, 112, 92);
    build(s, c, BUILDING.hall, 98, 88);
    build(s, c, BUILDING.farm, 116, 100);
    build(s, c, BUILDING.farm, 116, 106);
    c.ore = c.gold = c.shore = -1;
    const order: string[] = [];
    for (let n = 0; n < 4; n++) {
      const type = nextBuilding(c, false);
      if (type < 0 || type === BUILDING.house) break;
      order.push(BUILDINGS[type].key);
      build(s, c, type, 84, 80 + n * 5);
      if (n === 1) c.ore = 1;
    }
    expect(order).toEqual(['quarry', 'smithy', 'mine']);
  });

  it('of food become a famine, which is reported once', () => {
    const s = flat();
    const c = town(s, 14);
    const seen: string[] = [];
    s.events.on('city.famine', ({ data }) => seen.push(String(data?.name)));
    for (let k = 0; k < TICKS_PER_SEASON; k++) {
      c.stock.fill(0);
      for (const i of c.members) s.animals.pool.hunger[i] = 0.8;
      s.step();
    }
    expect(seen).toEqual([c.name]);
    expect(describeCity(s, c).sections[1].rows[0].label).toBe('Famine');
    c.stock[GOOD.grain] = 100;
    for (const i of c.members) s.animals.pool.hunger[i] = 0;
    run(s, 80);
    expect(c.famine).toBe(false);
    expect(foodOf(c)).toBeGreaterThan(hungerOf(c));
  });

  it('can be seen on the roads: every good has a load of its own', () => {
    for (const { key } of GOODS) expect(LOAD_ART[key]?.rows.length, key).toBeGreaterThan(3);
    const s = flat();
    const c = town(s, 30);
    build(s, c, BUILDING.smithy, 104, 92);
    for (const good of [GOOD.wood, GOOD.stone, GOOD.ore, GOOD.tools, GOOD.weapons]) expect(goalOf(c, good), GOODS[good].key).toBeGreaterThan(0);
  });
});
