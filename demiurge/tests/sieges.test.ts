import { describe, expect, it } from 'vitest';
import { fortify } from '../src/civ/Walls';
import type { City } from '../src/civ/City';
import { ERA, BUILDING, ENGINE, JOB, SIEGE, WALLS } from '../src/engine/config';
import type { GameEvent } from '../src/engine/EventBus';
import type { Sim } from '../src/engine/Sim';
import { describeCity } from '../src/inspect/city';
import { ACTION, STATE } from '../src/sim/Creatures';
import { passable } from '../src/sim/Ground';
import { remember } from '../src/realm/Memory';
import { sumOf } from '../src/realm/Opinions';
import { STAGE, type Army } from '../src/war/Army';
import { crewOf, SIEGE_PHASE, type Siege } from '../src/war/Siege';
import { weighFate } from '../src/war/Spoils';
import { STAND } from '../src/world/Building';
import { aged, city, courts, run, temper, town } from './worlds';

const [HUMAN, ELF, ORC] = [0, 1, 3];
const NEWS = ['siege.begun', 'siege.lifted', 'wall.breached', 'city.captured', 'city.razed', 'city.freed', 'refugees.fled'] as const;

type Field = ReturnType<typeof courts> & { news: GameEvent[]; until: (done: () => boolean, ticks?: number) => void };

/** Two towns at war; the second one has a ring of walls if it knows how to build one. */
function war(attackers = 90, defenders = 40, era = 4, one = HUMAN, two = HUMAN): Field {
  const world = courts(one, two, 60, Math.max(attackers, defenders));
  const { s, a, b, from, to } = world;
  for (const [c, n] of [[from, attackers], [to, defenders]] as const) {
    for (const i of c.members.slice(n)) s.animals.kill(s, i, 'erased');
    c.stock.fill(900);
    aged(c, era);
  }
  a.era = b.era = era;
  run(s, 1);
  to.rank = WALLS.rank;
  if (era > 1) for (let n = 0; n < 60; n++) {
    fortify(s, to);
    for (const piece of [...to.walls]) if (piece.stand === STAND.site) s.buildings.finish(s, piece);
  }
  arm(s, from, attackers * 0.3);
  arm(s, to, defenders * 0.12);
  const news: GameEvent[] = [];
  for (const type of NEWS) s.events.on(type, (e) => news.push({ ...e }));
  const until = (done: () => boolean, ticks = 3600): void => {
    for (let n = 0; n < ticks && !done(); n++) run(s, 1);
    expect(done()).toBe(true);
  };
  return { ...world, news, until };
}

function arm(s: Sim, c: City, n: number): void {
  for (const i of c.members) if (s.animals.pool.alive[i] === 1 && n-- > 0) s.animals.pool.job[i] = JOB.soldier;
}

const siegeOf = (s: Sim, c: City): Siege => {
  const siege = s.sieges.of(c.id);
  if (!siege) throw new Error('no siege');
  return siege;
};
const armyOf = (s: Sim, siege: Siege): Army => {
  const army = s.armies.get(siege.army);
  if (!army) throw new Error('no army');
  return army;
};
const heard = (news: readonly GameEvent[], type: string): boolean => news.some((e) => e.type === type);
const gates = (c: City): City['walls'] => c.walls.filter((b) => b.type === BUILDING.gate && b.stand === STAND.whole);

describe('a walled city', () => {
  it('shuts its gates, is battered, and falls through a breach', { timeout: 60_000 }, () => {
    // Few enough on the wall that luck cannot save them.
    const { s, a, b, to, news, until } = war(90, 32);
    s.wars.declare(s, a, b);
    const { world } = s;
    const before = gates(to).length;
    expect(before).toBeGreaterThan(2);
    until(() => s.sieges.shut(to.id));
    for (const g of gates(to)) expect([g.shut, passable(world, g.y * world.w + g.x, false)]).toEqual([true, false]);
    until(() => heard(news, 'siege.begun'));
    const siege = siegeOf(s, to);
    expect(siege.phase).toBe(SIEGE_PHASE.works);
    // The people of the city are on the wall, at home, or at a meal, unless there is a fire to run from.
    run(s, 160);
    const { pool } = s.animals;
    const garrison = s.armies.get(siege.garrison);
    expect(garrison?.stage).toBe(STAGE.guard);
    expect(garrison?.people).toBeGreaterThan(8);
    const others = to.members.filter((i) => pool.alive[i] === 1 && pool.army[i] === 0);
    expect(others.filter((i) => pool.state[i] === STATE.indoors || pool.action[i] === ACTION.hide || pool.action[i] === ACTION.eat || pool.action[i] === ACTION.flee).length).toBeGreaterThan(others.length * 0.7);
    // Engines are built where the army stands, and carried to the wall.
    until(() => siege.phase === SIEGE_PHASE.batter);
    expect(siege.engines.map(({ kind }) => kind).sort()).toEqual([ENGINE.ram, ENGINE.catapult, ENGINE.catapult]);
    for (const engine of siege.engines) expect([engine.built, crewOf(engine, s.tick) > 0]).toEqual([1, true]);
    expect(world.buildings[siege.goal]).toBeTruthy();
    // The ram strikes the gate, catapults whatever is weakest.
    until(() => to.walls.some((p) => p.health < 0.99));
    expect(heard(news, 'wall.breached')).toBe(false);
    until(() => heard(news, 'wall.breached'));
    expect(to.walls.filter((p) => p.stand === STAND.whole).length).toBeGreaterThan(50);
    expect(describeCity(s, to).sections[0].rows.some(({ label }) => label === 'Under siege')).toBe(true);
    until(() => heard(news, 'city.captured'));
    expect([to.held, to.realm]).toEqual([a.id, b.id]);
    expect(describeCity(s, to).sections[0].rows.find(({ label }) => label === 'Held by')?.value).toBe(a.name);
    // The gates are open again, and nobody in the city is a soldier.
    for (const g of gates(to)) expect(g.shut).toBe(false);
    run(s, 40);
    expect(to.members.filter((i) => pool.alive[i] === 1 && pool.job[i] === JOB.soldier && pool.army[i] === 0)).toEqual([]);
    // Peace gives the city to those who hold it.
    until(() => s.wars.list.length === 0, 6000);
    expect([to.realm, to.held]).toEqual([a.id, 0]);
  });

  it('is left alone again when the war ends before it has fallen', () => {
    const { s, a, b, to, news, until } = war();
    const fight = s.wars.declare(s, a, b);
    until(() => heard(news, 'siege.begun'));
    run(s, 40);
    s.wars.end(s, fight);
    run(s, 25);
    expect(s.sieges.of(to.id)).toBeNull();
    for (const g of gates(to)) expect([g.shut, passable(s.world, g.y * s.world.w + g.x, false)]).toEqual([false, true]);
    expect(heard(news, 'city.captured')).toBe(false);
  });

  it('holds out when those before it are too few', { timeout: 60_000 }, () => {
    const { s, a, b, to, news, until } = war(90, 40);
    s.wars.declare(s, a, b);
    until(() => heard(news, 'siege.begun'));
    const army = armyOf(s, siegeOf(s, to));
    // Half of them fall to an illness of the camp.
    const { pool } = s.animals;
    let n = Math.ceil(army.raised * (1 - SIEGE.holds)) + 1;
    for (let i = 0; i < pool.count && n > 0; i++) {
      if (pool.alive[i] === 0 || pool.army[i] !== army.id) continue;
      s.animals.kill(s, i, 'erased');
      n--;
    }
    until(() => heard(news, 'siege.lifted'), 400);
    expect(to.held).toBe(0);
    for (const g of gates(to)) expect(g.shut).toBe(false);
  });
});

describe('towers', () => {
  it('shoot at enemies in reach, and at nobody else', () => {
    const { s, a, b, to, until } = war();
    const tower = to.walls.find((p) => p.type === BUILDING.tower);
    if (!tower) throw new Error('no tower');
    s.wars.declare(s, a, b);
    until(() => s.sieges.of(to.id) !== null);
    const { pool } = s.animals;
    const x = tower.x + (tower.x < to.x ? -4 : 4);
    /** Arrows in the air while somebody stands before the tower. */
    const shotsAt = (i: number): number => {
      let seen = 0;
      for (let n = 0; n < 60; n++) {
        [pool.x[i], pool.y[i], pool.health[i]] = [x, tower.y + 0.5, 1];
        run(s, 1);
        seen = Math.max(seen, s.projectiles.count);
      }
      return seen;
    };
    const peddler = city(s, 40, 40, 1, HUMAN).members[0];
    expect(shotsAt(peddler)).toBe(0);
    const enemy = armyOf(s, s.sieges.list[0]).general;
    expect(shotsAt(pool.resolve(enemy))).toBeGreaterThan(0);
  });
});

describe('the fate of a city', () => {
  it('is weighed: hatred and temper burn, a prize and kin are kept', () => {
    const { s, a, b, to } = courts(HUMAN, ORC, 60, 24);
    const points = (wanted: boolean): number => sumOf(weighFate(s, a, to, wanted));
    const calm = points(false);
    expect(calm).toBeLessThan(0);
    temper(a, 'wrathful');
    const angry = points(false);
    expect(angry).toBeGreaterThan(calm + 10);
    remember(a, b, 'war', 2);
    expect(points(false)).toBeGreaterThan(angry);
    expect(points(true)).toBeCloseTo(points(false) + SIEGE.fate.prize);
    expect(weighFate(s, a, to, false).map(({ key }) => key)).toEqual(expect.arrayContaining(['mercy', 'hatred', 'temper', 'people']));
  });

  it('can be fire: everything burns down and the people run to their neighbors', { timeout: 60_000 }, () => {
    const { s, a, b, to, news, until } = war(80, 24, ERA.bronze, ORC, HUMAN);
    temper(a, 'wrathful', 'cruel');
    remember(a, b, 'war', 2);
    const haven = town(s, 12, 190, 60, HUMAN);
    s.kingdoms.join(s, haven, b);
    // The war is about another city: this one is only in the way.
    Object.assign(s.wars.declare(s, a, b), { prize: 0 });
    until(() => heard(news, 'siege.begun'), 6000);
    const taken = s.cities.get(Number(news.find(({ type }) => type === 'siege.begun')?.data?.city));
    if (!taken) throw new Error('no city');
    expect(taken.id).toBe(to.id);
    until(() => heard(news, 'city.razed') || heard(news, 'city.captured'), 4000);
    expect(heard(news, 'city.razed')).toBe(true);
    const party = Number(news.find(({ type }) => type === 'refugees.fled')?.data?.people);
    expect(party).toBeGreaterThan(3);
    const before = haven.members.length;
    run(s, SIEGE.razes * 20 + 40);
    expect(to.buildings.filter(({ stand }) => stand === STAND.whole)).toHaveLength(0);
    until(() => haven.members.length > before + 2, 3000);
  });
});

describe('an occupied city', () => {
  it('is freed by its own kingdom', { timeout: 60_000 }, () => {
    const { s, a, b, from, to, news, until } = war(30, 90, ERA.high);
    const outpost = town(s, 14, 110, 60, HUMAN);
    s.kingdoms.join(s, outpost, b);
    s.wars.declare(s, a, b);
    s.wars.hold(s, outpost, a.id);
    expect(outpost.held).toBe(a.id);
    arm(s, to, 30);
    until(() => heard(news, 'city.freed') || heard(news, 'siege.begun'), 5000);
    until(() => outpost.held === 0, 4000);
    expect(outpost.realm).toBe(b.id);
    expect(from.held).toBe(0);
  });
});

it('elves shoot over the wall while it stands', { timeout: 60_000 }, () => {
  // Two sieges: a single one can be over quickly (measured over seven: 19 to 107 shots).
  let shots = 0;
  for (const attackers of [86, 94]) {
    const { s, a, b, to, until } = war(attackers, 40, ERA.iron, ELF, HUMAN);
    s.wars.declare(s, a, b);
    until(() => s.sieges.of(to.id)?.phase === SIEGE_PHASE.batter);
    const { projectiles } = s;
    for (let n = 0; n < 1600 && s.sieges.of(to.id)?.phase === SIEGE_PHASE.batter; n++) {
      const old = projectiles.count;
      run(s, 1);
      if (projectiles.count > old) shots++;
    }
  }
  expect(shots).toBeGreaterThan(40);
});
