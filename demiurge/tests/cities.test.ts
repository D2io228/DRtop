import { describe, expect, it } from 'vitest';
import { BUILDING, BUILDING_DEFS, CROP, FIRST_RACE, GOOD, HARVEST, STAGE, TICKS_PER_SEASON, TICKS_PER_YEAR } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { foodOf, goodsOf, store, take, type City } from '../src/civ/City';
import { cropStage } from '../src/civ/Fields';
import { BLOCKER, blockersOf } from '../src/civ/Growth';
import { describeCity } from '../src/inspect/city';
import { describePerson } from '../src/inspect/person';
import { ACTION, FLAG, STATE } from '../src/sim/Creatures';
import { STAND } from '../src/world/Building';
import { live, meadow, run } from './worlds';

/** Two grown people in a meadow without wild beasts, where grain ripens every year. */
function pair(seed = 'velmora', race = 0): Sim {
  const s = live(seed);
  for (let k = 0; k < FIRST_RACE; k++) s.animals.eraseAll(s, k);
  const { x, y } = meadow(s, HARVEST.mild);
  const { pool } = s.animals;
  for (let n = 0; n < 2; n++) {
    const i = s.animals.spawn(s, FIRST_RACE + race, x + n, y, 0);
    pool.flags[i] = n === 0 ? pool.flags[i] | FLAG.female : pool.flags[i] & ~FLAG.female;
    pool.age[i] = 15 + race * 6;
  }
  return s;
}

const only = (s: Sim): City => {
  // Young people may have set out for a place of their own by now: the first town is the one that is meant.
  expect(s.cities.list.length).toBeGreaterThanOrEqual(1);
  return s.cities.list[0];
};
const count = (c: City, type: number): number => c.buildings.filter((b) => b.type === type && b.stand === STAND.whole).length;

describe('settlements', () => {
  it('grow from two people: fire, house, children, fields', () => {
    const s = pair();
    run(s, 14 * TICKS_PER_YEAR);
    const c = only(s);
    // Few hands and many children: the first harvest may take until the eldest can help.
    for (let n = 0; n < 24 && c.won[GOOD.grain] + c.stock[GOOD.grain] === 0; n++) run(s, TICKS_PER_YEAR / 4);
    expect(c.members.length).toBeGreaterThanOrEqual(6);
    expect(count(c, BUILDING.hearth)).toBe(1);
    expect(count(c, BUILDING.house)).toBeGreaterThanOrEqual(1);
    expect(count(c, BUILDING.farm)).toBeGreaterThanOrEqual(1);
    expect(c.won[GOOD.grain] + c.stock[GOOD.grain]).toBeGreaterThan(0);

    // Nothing leaks: stores, doors and beds agree with the people.
    const { pool } = s.animals;
    const inside = new Map<number, number>();
    for (const i of c.members) {
      const tile = s.world.at(pool.x[i], pool.y[i]);
      expect(s.world.solid[tile]).toBe(0);
      // Whoever is out in a boat is no more on the land than somebody behind a door.
      expect(pool.state[i] === STATE.indoors).toBe(pool.inside[i] !== 0 || pool.boat[i] !== 0);
      if (pool.inside[i] !== 0) inside.set(pool.inside[i], (inside.get(pool.inside[i]) ?? 0) + 1);
    }
    for (const b of c.buildings) {
      expect(b.inside).toBe(inside.get(b.id) ?? 0);
      const residents = c.members.filter((i) => pool.home[i] === b.id).length;
      expect(residents).toBeLessThanOrEqual(BUILDING_DEFS[b.type].beds);
    }
    for (const n of c.stock) expect(n).toBeGreaterThanOrEqual(0);
    expect(foodOf(c)).toBeLessThanOrEqual(c.foodRoom + 1e-3);
    expect(goodsOf(c)).toBeLessThanOrEqual(c.goodsRoom + 1e-3);

    // Everybody and everything can explain itself.
    expect(describeCity(s, c).sections.map(({ label }) => label).filter((label) => label !== 'Faith')).toEqual(['People', 'Society', 'Stores', 'Craft and trade', 'Prices and money', 'Life in town', 'Culture', 'Knowledge', 'Guard and grudges', 'Work', 'Why people live here']);
    const home = describePerson(s, c.members[0], false).sections.flatMap(({ rows }) => rows).find(({ label }) => label === 'Home');
    expect(home?.value).toBe(c.name);
  }, 90_000);

  it('know what keeps them from growing', () => {
    const s = pair();
    const { pool } = s.animals;
    run(s, 4);
    let first = 0;
    while (pool.alive[first] === 0) first++;
    const c = s.cities.found(s, 0, pool.x[first], pool.y[first]);
    s.cities.join(s, first, c);
    expect(blockersOf(c) & BLOCKER.beds).toBe(BLOCKER.beds);
    expect(blockersOf(c) & BLOCKER.larder).toBe(BLOCKER.larder);
    expect(blockersOf(c) & BLOCKER.parents).toBe(BLOCKER.parents);
    c.beds = 5;
    c.couples = 1;
    store(c, GOOD.berries, 12);
    expect(blockersOf(c)).toBe(0);
    expect(describeCity(s, c).sections[0].rows.some(({ value }) => value === 'Growing')).toBe(true);
    // What does not fit is lost; nobody takes more than there is.
    store(c, GOOD.grain, 1e6);
    expect(foodOf(c)).toBeCloseTo(c.foodRoom, 3);
    expect(take(c, GOOD.berries, 1e6)).toBeCloseTo(12, 3);
    expect(c.stock[GOOD.berries]).toBe(0);
  });

  it('keep books over four seasons', () => {
    const s = pair();
    run(s, 2 * TICKS_PER_YEAR);
    const c = only(s);
    const before = c.seasons;
    let won = 0;
    for (let k = 0; k < 4 * TICKS_PER_SEASON; k++) {
      const stock = c.winning[GOOD.berries];
      s.step();
      if (c.winning[GOOD.berries] > stock) won += c.winning[GOOD.berries] - stock;
    }
    expect(c.seasons).toBe(before + 4);
    expect(Math.abs(c.won[GOOD.berries] - won)).toBeLessThan(9);
  });

  it('sow, wait, reap; and fire takes the harvest', () => {
    const s = pair();
    run(s, 10 * TICKS_PER_YEAR);
    const c = only(s);
    const farm = c.buildings.find((b) => b.type === BUILDING.farm && b.stand === STAND.whole);
    expect(farm).toBeDefined();
    if (!farm) return;
    const tile = farm.land[0];
    expect(s.world.field[tile]).toBe(farm.id);
    s.world.crop[tile] = CROP.sown;
    s.world.treeStage[tile] = STAGE.none;
    // From the first day of spring to the end of summer nothing but time is needed.
    while (s.tick % TICKS_PER_YEAR !== 0) s.step();
    s.world.crop[tile] = CROP.sown;
    let stage = 1;
    for (let k = 0; k < TICKS_PER_YEAR && s.world.crop[tile] >= CROP.sown; k++) {
      s.step();
      if (s.world.crop[tile] >= CROP.sown) stage = Math.max(stage, cropStage(s.world.crop[tile]));
    }
    expect(stage).toBe(4);
    s.world.crop[tile] = CROP.ripe;
    s.world.wet[tile] = s.world.ash[tile] = 0;
    s.world.grass[tile] = 200;
    expect(s.fire.ignite(s, tile)).toBe(true);
    for (let k = 0; k < 400 && s.world.fire[tile] !== 0; k++) s.step();
    expect(s.world.crop[tile]).toBeLessThan(CROP.ripe);
  }, 90_000);

  it('run to put out a fire close to home', () => {
    const s = pair();
    // Summer: the grass is dry.
    run(s, 6 * TICKS_PER_YEAR + 1.5 * TICKS_PER_SEASON);
    const c = only(s);
    const { pool } = s.animals;
    let helpers = 0;
    for (let k = 0; k < 160; k++) {
      // Sparks keep falling on the same patch of grass.
      if (k % 4 === 0) {
        for (let dx = -2; dx <= 2; dx++) {
          const tile = s.world.at(c.x + dx, c.y + 6);
          if (s.world.building[tile] !== 0) continue;
          s.world.wet[tile] = s.world.ash[tile] = 0;
          s.world.grass[tile] = 220;
          s.fire.ignite(s, tile);
        }
      }
      s.step();
      for (const i of c.members) if (pool.action[i] === ACTION.quench) helpers++;
    }
    expect(helpers).toBeGreaterThan(10);
    run(s, 10 * 20);
    expect(c.flames.length).toBeLessThan(4);
    expect(count(c, BUILDING.house)).toBeGreaterThanOrEqual(1);
  }, 90_000);

  it('lose a house without losing the people in it', () => {
    const s = pair();
    run(s, 6 * TICKS_PER_YEAR);
    const c = only(s);
    const house = c.buildings.find((b) => b.type === BUILDING.house && b.stand === STAND.whole);
    expect(house).toBeDefined();
    if (!house) return;
    const people = c.members.length;
    s.buildings.damage(s, house, 1e6, 'blast');
    const { pool } = s.animals;
    for (const i of c.members) {
      expect(pool.inside[i]).not.toBe(house.id);
      expect(pool.home[i]).not.toBe(house.id);
    }
    run(s, 40);
    // Nobody is missing; a child may have been born.
    expect(c.members.length).toBeGreaterThanOrEqual(people);
  }, 90_000);
});
