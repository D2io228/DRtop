import { describe, expect, it } from 'vitest';
import { radiusOf } from '../src/civ/City';
import { findWildFood, pickWildFood } from '../src/civ/Nomads';
import { ARM, ARMY, CROP, HOSTS, JOB, NOMADS, ROAD, TICKS_PER_YEAR } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { ACTION, STATE } from '../src/sim/Creatures';
import { lengthOf, placeOf, rankOf, STAGE, type Army } from '../src/war/Army';
import { arm, callUp } from '../src/war/Levy';
import { planOf } from '../src/war/Strategy';
import { courts, run, temper } from './worlds';

const [HUMAN, ELF, DWARF, ORC] = [0, 1, 2, 3];
const place = { x: 0, y: 0 };

/** Everybody in the ranks, and how far each is from their place. */
function ranks(s: Sim, army: Army): number[] {
  const { pool } = s.animals;
  const away: number[] = [];
  for (let i = 0; i < pool.count; i++) {
    if (pool.army[i] !== army.id || pool.alive[i] === 0 || pool.post[i] === 0) continue;
    placeOf(army, pool.post[i], 0, place);
    away.push(Math.hypot(pool.x[i] - place.x, pool.y[i] - place.y));
  }
  return away.sort((a, b) => a - b);
}

/** An army that has just been raised; the other side stays at home. */
function raised(one = ORC, two = HUMAN, people = 40): { s: Sim; army: Army } & ReturnType<typeof courts> {
  const world = courts(one, two, 90, people);
  const { s, a, b } = world;
  s.wars.declare(s, a, b);
  const plan = planOf(s, a);
  const army = plan && s.armies.raise(s, a, plan);
  if (!army) throw new Error('no army');
  return { ...world, army };
}

describe('the call to arms', () => {
  it('follows the ways of each people', () => {
    const share = (race: number): number[] => {
      const { s, from } = courts(race, HUMAN, 60, 50);
      const band = callUp(s, from);
      arm(s, race, band);
      return [band.length / 50, band.filter((one) => (one.arm & ARM.bow) !== 0).length / band.length];
    };
    const [human, elf, dwarf, orc] = [HUMAN, ELF, DWARF, ORC].map(share);
    expect(orc[0]).toBeGreaterThan(human[0]);
    expect(human[0]).toBeGreaterThan(elf[0]);
    expect(elf[1]).toBe(1);
    expect(dwarf[1]).toBeLessThan(human[1]);
  });

  it('spares hungry cities, envoys, rulers and the old', () => {
    const { s, a, from } = courts(HUMAN, DWARF, 60, 30);
    const { pool } = s.animals;
    const ruler = from.members.find((i) => pool.job[i] === JOB.ruler) ?? -1;
    pool.errand[from.members[1]] = 1;
    pool.age[from.members[2]] = pool.life[from.members[2]] * 0.9;
    const called = callUp(s, from).map(({ i }) => i);
    for (const i of [ruler, from.members[1], from.members[2]]) expect(called).not.toContain(i);
    from.famine = true;
    expect(callUp(s, from)).toEqual([]);
    expect(planOf(s, a)).toBeNull();
  });
});

describe('bread', () => {
  it('decides whether anybody marches at all', () => {
    const { s, a, b, from } = courts(ORC, HUMAN, 90, 40);
    s.wars.declare(s, a, b);
    const plan = planOf(s, a);
    if (!plan) throw new Error('no plan');
    from.stock.fill(0, 0, 4);
    from.stock[0] = 4;
    expect(s.armies.raise(s, a, plan)).toBeNull();
    from.stock[0] = 400;
    expect(s.armies.raise(s, a, plan)?.people).toBeGreaterThanOrEqual(ARMY.least);
  });

  it('comes from the stores of friends as long as they are near, and from the bag after that', () => {
    const { s, army, from, to } = raised();
    const { pool } = s.animals;
    const band = from.members.filter((i) => pool.army[i] === army.id);
    const bags = (): number => band.reduce((sum, i) => sum + pool.rations[i], 0);
    from.stock[0] = 400;
    s.world.owner.fill(from.id);
    for (const i of band) pool.hunger[i] = 0.5;
    const [bread, store] = [bags(), from.stock[0]];
    run(s, 30);
    expect(bags()).toBeCloseTo(bread);
    expect(from.stock[0]).toBeLessThan(store - band.length);
    expect(band.every((i) => pool.hunger[i] < ARMY.eats)).toBe(true);
    // In the land of the enemy nobody brings anything.
    s.world.owner.fill(to.id);
    const theirs = to.stock[0];
    for (const i of band) pool.hunger[i] = 0.5;
    run(s, 30);
    expect(bags()).toBeLessThan(bread - band.length);
    expect(to.stock[0]).toBeGreaterThan(theirs - 20);
  });

  it('is reaped from the fields of the enemy, but not from those of anybody else', () => {
    const { s, army, from, to } = raised();
    const { world, animals } = s;
    const i = from.members.find((j) => animals.pool.army[j] === army.id) ?? -1;
    const tile = world.at(animals.pool.x[i] + 3, animals.pool.y[i]);
    world.crop[tile] = world.field[tile] = CROP.ripe;
    world.grass.fill(0);
    world.owner[tile] = from.id;
    const search = (): number => Array.from({ length: 80 }, () => findWildFood(s, i, 5)).find((n) => n >= 0) ?? -1;
    expect([search(), pickWildFood(s, i, tile)]).toEqual([-1, 0]);
    world.owner[tile] = to.id;
    expect(search()).toBe(tile);
    expect(pickWildFood(s, i, tile)).toBe(NOMADS.grain);
    expect([world.crop[tile], pickWildFood(s, i, tile)]).toEqual([CROP.tilled, 0]);
  });

  it('is looked for from a camp when the bags are empty, and an army that finds none goes home', () => {
    const { s, army } = raised();
    const { pool } = s.animals;
    for (let n = 0; n < 900 && army.stage === STAGE.muster; n++) run(s, 1);
    const starve = (hunger: number): void => {
      for (let i = 0; i < pool.count; i++) if (pool.army[i] === army.id) [pool.hunger[i], pool.rations[i], pool.energy[i]] = [hunger, 0, 0.9];
    };
    s.world.owner.fill(0);
    starve(0.65);
    run(s, 10);
    expect([army.camps, army.stage]).toEqual([true, STAGE.march]);
    // The meadow has roots for everybody.
    run(s, 300);
    expect(army.hunger).toBeLessThan(0.5);
    // And then nothing for anybody.
    for (let n = 0; n < 60 && army.stage !== STAGE.home; n++) {
      starve(0.95);
      run(s, 1);
    }
    expect(army.stage).toBe(STAGE.home);
  });
});

describe('an army', () => {
  it('musters, marches as a column, and comes home to its fields', () => {
    const { s, army, from, to } = raised();
    const { pool } = s.animals;
    expect(army.people).toBeGreaterThanOrEqual(ARMY.least);
    expect(lengthOf(army)).toBeGreaterThan(40);
    const levies = from.members.filter((i) => (pool.arm[i] & ARM.levy) !== 0);
    expect(levies.length).toBeGreaterThan(5);
    for (let n = 0; n < 900 && army.stage === STAGE.muster; n++) run(s, 1);
    expect(army.stage).toBe(STAGE.march);
    run(s, 120);
    const [before] = [army.along];
    run(s, 100);
    expect(army.along).toBeGreaterThan(before + 5);
    const away = ranks(s, army);
    expect(away[Math.floor(away.length * 0.7)]).toBeLessThan(1.5);
    // The general walks in front, and the others behind in ranks.
    const general = pool.resolve(army.general);
    expect(pool.post[general]).toBe(1);
    expect(pool.action[general]).toBe(ACTION.march);
    expect([1, 2, 1 + army.files, 2 + army.files].map((post) => rankOf(post, army.files))).toEqual([0, 1, 1, 2]);
    // The war is over: everybody goes home and takes up the plow again.
    const [war] = s.wars.list;
    s.wars.end(s, war);
    for (let n = 0; n < 3 * TICKS_PER_YEAR && s.armies.list.length > 0; n++) run(s, 1);
    expect(s.armies.list).toHaveLength(0);
    const back = levies.filter((i) => pool.alive[i] === 1 && pool.army[i] === 0);
    expect(back.length).toBeGreaterThan(levies.length * 0.7);
    for (const i of back) expect([pool.arm[i], pool.post[i]]).toEqual([0, 0]);
    expect(Math.hypot(pool.x[back[0]] - from.x, pool.y[back[0]] - from.y)).toBeLessThan(radiusOf(from) + 8);
    expect(to.realm).not.toBe(from.realm);
  }, 60000);

  it('is led by a warlike ruler in person, and by the next one when the general falls', () => {
    const world = courts(ORC, HUMAN, 90, 40);
    const { s, a, b } = world;
    temper(a, 'brave', 'wrathful');
    s.wars.declare(s, a, b);
    const plan = planOf(s, a);
    const army = plan && s.armies.raise(s, a, plan);
    if (!army) throw new Error('no army');
    const { pool } = s.animals;
    const first = pool.resolve(army.general);
    expect(pool.job[first]).toBe(JOB.ruler);
    expect(army.skill).toBeGreaterThan(1);
    run(s, 20);
    s.animals.kill(s, first, 'slain');
    run(s, 5);
    const second = pool.resolve(army.general);
    expect(second).not.toBe(first);
    expect(pool.post[second]).toBe(1);
    expect(army.generalName).not.toBe('');
  });

  it('takes the road where there is one', () => {
    const { s, from, to } = courts(HUMAN, HUMAN, 90, 20);
    const { world } = s;
    const stop = radiusOf(to) + ARMY.halt;
    const plain = s.routes.march(s, from.x, from.y, to, stop);
    if (!plain) throw new Error('no way');
    // A road that swings out to the south.
    const y = (x: number): number => 100 + Math.round(Math.sin(((x - 80) / 90) * Math.PI) * 14);
    for (let x = 80; x <= 170; x++) for (let ty = Math.min(y(x), y(x + 1)); ty <= Math.max(y(x), y(x + 1)); ty++) world.road[world.at(x, ty)] = ROAD.stone;
    s.routes.forget();
    const paved = s.routes.march(s, from.x, from.y, to, stop);
    if (!paved) throw new Error('no way');
    const south = (way: Float32Array): number => Math.max(...way.filter((_, n) => n % 2 === 1));
    expect(south(paved)).toBeGreaterThan(south(plain) + 6);
    // Marks are one tile apart.
    for (let n = 2; n < paved.length; n += 2) expect(Math.hypot(paved[n] - paved[n - 2], paved[n + 1] - paved[n - 1])).toBeCloseTo(1, 1);
  });

  it('rests by the fire when its people are tired, and goes on', () => {
    const { s, army } = raised(DWARF, HUMAN);
    const { pool } = s.animals;
    for (let n = 0; n < 900 && army.stage === STAGE.muster; n++) run(s, 1);
    run(s, 100);
    for (let i = 0; i < pool.count; i++) if (pool.army[i] === army.id) pool.energy[i] = 0.2;
    run(s, 10);
    expect(army.camps).toBe(true);
    let asleep = 0;
    for (let n = 0; n < 500 && army.camps; n++) {
      run(s, 1);
      asleep = Math.max(asleep, pool.state.slice(0, pool.count).filter((state, i) => pool.army[i] === army.id && state === STATE.sleep).length);
    }
    expect(asleep).toBeGreaterThan(army.people * 0.6);
    expect(army.camps).toBe(false);
    expect(HOSTS[army.race].files).toBe(army.files);
  });
});
