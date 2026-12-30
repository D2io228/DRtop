import { describe, expect, it, vi } from 'vitest';
import { BOAT, JOB, NAVY, secondsToTicks } from '../src/engine/config';
import { doingOf } from '../src/inspect/army';
import { describeBoat } from '../src/inspect/boat';
import { weighWar } from '../src/realm/Causes';
import { mate } from '../src/sea/Crews';
import { AFLOAT } from '../src/sea/Fleet';
import { hurtBoat } from '../src/sea/Harm';
import { landingsAt } from '../src/sea/Landings';
import { STATE } from '../src/sim/Creatures';
import { LEG } from '../src/war/Voyage';
import { armyOf, campaign, heard, moor, NORTH, shores, until } from './straits';
import { aged, run } from './worlds';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

describe('a way over the sea', () => {
  it('is known to captains, and makes a war thinkable', () => {
    const w = shores();
    const { s, a, b, from, to, dock } = w;
    expect(s.world.landmass[s.world.at(from.x, from.y)]).not.toBe(s.world.landmass[s.world.at(to.x, to.y)]);
    expect(weighWar(s, a, b).some(({ key }) => key === 'noWay')).toBe(true);
    moor(w, BOAT.fisher);
    expect(until(s, 40, () => s.lanes.best(s, a, to.id) !== null)).toBe(true);
    const lane = s.lanes.best(s, a, to.id);
    if (!lane) return;
    expect(lane.dock).toBe(dock.id);
    expect(lane.far).toBeGreaterThan(15);
    expect(lane.far).toBeLessThan(70);
    expect(s.world.landmass[s.world.at(lane.beach.x, lane.beach.y)]).toBe(s.world.landmass[s.world.at(to.x, to.y)]);
    const reasons = weighWar(s, a, b).map(({ key }) => key);
    expect(reasons).not.toContain('noWay');
    expect(reasons).toContain('sea');
    expect(reasons).toContain('cause.waters');
    // The other town has no harbor.
    expect(s.lanes.best(s, b, from.id)).toBeNull();
    const places = landingsAt(s, lane, 3);
    expect(places).toHaveLength(3);
    for (const p of places) expect(s.world.isDeep(s.world.at(p.x, p.y))).toBe(true);
  });
});

describe('an invasion', () => {
  it('takes people over the water, up the beach, into the city, and home again', { timeout: 60_000 }, () => {
    const { s, a, to, news, ship } = campaign(24);
    const { pool } = s.animals;
    const { fleet } = s.boats;
    expect(until(s, 60, () => s.armies.of(a.id).some((army) => army.voyage !== null))).toBe(true);
    const army = armyOf(s, a);
    const { raised } = army;
    expect(fleet.army[ship]).toBe(army.id);
    expect(doingOf(s, army)).toContain('harbor');
    expect(until(s, 90, () => army.voyage?.leg === LEG.sail && fleet.state[ship] === AFLOAT.sail)).toBe(true);
    expect(fleet.crew[ship]).toBeGreaterThanOrEqual(raised - 2);
    for (let seat = 0; seat < fleet.crew[ship]; seat++) {
      const i = mate(s, ship, seat);
      expect(pool.army[i]).toBe(army.id);
      expect(pool.state[i]).toBe(STATE.indoors);
    }
    expect(describeBoat(s, ship, false).sections[0].rows[0].value).toContain(to.name);
    expect(until(s, 120, () => heard(news, 'army.landed'))).toBe(true);
    // Two stay with the boat.
    expect(fleet.crew[ship]).toBe(NAVY.watch);
    expect(army.people).toBeGreaterThanOrEqual(raised - 2 - NAVY.watch);
    const land = s.world.landmass[s.world.at(to.x, to.y)];
    expect(s.world.landmass[s.world.at(army.x, army.y)]).toBe(land);
    expect(until(s, 240, () => heard(news, 'city.captured'))).toBe(true);
    // The war is over with it, and everybody goes home the way they came.
    expect(until(s, 240, () => s.armies.get(army.id) === null)).toBe(true);
    expect(fleet.army[ship]).toBe(0);
    run(s, secondsToTicks(20));
    for (let i = 0; i < pool.count; i++) if (pool.alive[i] === 1 && pool.city[i] === army.base && pool.boat[i] === 0) expect(s.world.landmass[s.world.at(pool.x[i], pool.y[i])]).not.toBe(land);
  });

  it('goes by itself: the ruler orders the ships, and waits for them', { timeout: 60_000 }, () => {
    const w = shores(90, 14);
    const { s, a, b, from, to } = w;
    aged(a, 4);
    from.era = 4;
    moor(w, BOAT.fisher);
    expect(until(s, 40, () => s.lanes.best(s, a, to.id) !== null)).toBe(true);
    s.wars.declare(s, a, b);
    expect(until(s, 30, () => s.navy.wants.has(a.id))).toBe(true);
    expect(s.armies.of(a.id)).toHaveLength(0);
    // A boat for the fishers on the slip is finished first, but quickly.
    expect(until(s, 120, () => s.boats.countOf(from.id, BOAT.transport, true) > 0)).toBe(true);
    const { fleet } = s.boats;
    for (let k = 0; k < fleet.count; k++) if (fleet.kind[k] === BOAT.transport && fleet.state[k] === AFLOAT.slip) fleet.work[k] = 0.96;
    expect(until(s, 200, () => s.armies.of(a.id).some((army) => army.voyage !== null))).toBe(true);
  });

  it('ends in the water when the fleet is sunk, and nobody stays on a foreign beach for good', { timeout: 60_000 }, () => {
    const { s, a, to, ship } = campaign(24);
    const { pool } = s.animals;
    const { fleet } = s.boats;
    expect(until(s, 200, () => s.armies.of(a.id)[0]?.voyage?.leg === LEG.sail && fleet.y[ship] < NORTH + 8)).toBe(true);
    const army = armyOf(s, a);
    const land = s.world.landmass[s.world.at(to.x, to.y)];
    const crew = Array.from({ length: fleet.crew[ship] }, (_, seat) => pool.handle(mate(s, ship, seat)));
    hurtBoat(s, ship, 99, 'war');
    expect(until(s, 60, () => s.armies.get(army.id) === null)).toBe(true);
    run(s, secondsToTicks(NAVY.strands * 5));
    let saved = 0;
    for (const handle of crew) {
      const i = pool.resolve(handle);
      if (i < 0 || pool.state[i] === STATE.dead) continue;
      saved++;
      const c = s.cities.get(pool.city[i]);
      if (c && pool.trek[i] === 0 && s.world.landmass[s.world.at(pool.x[i], pool.y[i])] === land) expect(s.world.landmass[s.world.at(c.x, c.y)]).toBe(land);
    }
    expect(saved).toBeGreaterThan(0);
  });

  it('is met on the beach by those who live there', { timeout: 60_000 }, () => {
    const { s, a, b, news } = campaign(40, 34, 1);
    const muster = (): void => {
      for (const c of b.cities) for (const i of c.members.slice(0, 14)) s.animals.pool.job[i] = JOB.soldier;
    };
    muster();
    expect(until(s, 200, () => heard(news, 'army.landed') || s.armies.of(b.id).length > 0)).toBe(true);
    // They stay under arms until the end.
    const met = (): boolean => {
      muster();
      return s.battles.list.length > 0 || heard(news, 'battle.ended');
    };
    expect(until(s, 200, met)).toBe(true);
    expect(s.armies.of(a.id).length + s.armies.of(b.id).length).toBeGreaterThan(0);
  });

  it('waits in the harbor for a storm to pass, and takes back a boat whose watch has fallen', { timeout: 60_000 }, () => {
    const { s, a, news, ship } = campaign(24);
    const { pool } = s.animals;
    const { fleet } = s.boats;
    const { weather } = s;
    const sky = weather.thunderAt.bind(weather);
    expect(until(s, 60, () => s.armies.of(a.id)[0]?.voyage?.leg === LEG.embark)).toBe(true);
    Object.assign(weather, { thunderAt: () => 1 });
    const army = armyOf(s, a);
    run(s, secondsToTicks(25));
    expect(army.voyage?.leg).toBe(LEG.embark);
    expect(doingOf(s, army)).toContain('storm');
    Object.assign(weather, { thunderAt: sky });
    expect(until(s, 120, () => heard(news, 'army.landed'))).toBe(true);
    // Arrows from the shore: nobody is left on deck.
    for (let seat = 0; seat < fleet.crew[ship]; seat++) {
      const i = mate(s, ship, seat);
      if (i >= 0) s.animals.kill(s, i, 'slain');
    }
    expect(until(s, 5, () => fleet.state[ship] === AFLOAT.adrift)).toBe(true);
    s.armies.turnBack(s, army);
    expect(until(s, 120, () => army.voyage?.leg === LEG.home && fleet.state[ship] === AFLOAT.sail)).toBe(true);
    expect(fleet.crew[ship]).toBeGreaterThan(NAVY.watch);
    expect(pool.army[mate(s, ship, 0)]).toBe(army.id);
  });
});

describe('people left behind on a foreign shore', () => {
  it('ask for shelter in the nearest town when they are few, and begin one of their own when they are many', { timeout: 60_000 }, () => {
    const w = shores(60, 24);
    const { s, from } = w;
    const { pool } = s.animals;
    moor(w, BOAT.fisher);
    const land = s.world.landmass[s.world.at(100, 76)];
    const put = (n: number, x: number, y: number): number[] => from.members.filter((i) => pool.y[i] > NORTH && pool.boat[i] === 0 && pool.spot[i] === 0 && pool.age[i] > 15).slice(0, n).map((i) => {
      pool.x[i] = pool.prevX[i] = x + (i % 4) * 0.5;
      pool.y[i] = pool.prevY[i] = y + (i % 3) * 0.5;
      return pool.handle(i);
    });
    // In need they knock at the door of the enemy; a crowd rather stays away from it.
    s.wars.declare(s, w.a, w.b);
    const few = put(3, 60, 90);
    const many = put(NAVY.colony + 3, 200, 60);
    const at = (handle: number): number => {
      const i = pool.resolve(handle);
      const c = i < 0 ? null : s.cities.get(pool.city[i]);
      return c && s.world.landmass[s.world.at(c.x, c.y)] === land ? c.id : 0;
    };
    const lives = (all: number[]): number[] => all.filter((handle) => pool.resolve(handle) >= 0);
    run(s, secondsToTicks(5));
    expect(s.castaways.stranded(s, pool.resolve(few[0]))).toBe(true);
    expect(until(s, NAVY.strands * 6, () => lives([...few, ...many]).every((handle) => at(handle) !== 0))).toBe(true);
    expect(lives(few).length).toBeGreaterThan(0);
    expect(new Set(lives(few).map(at))).toEqual(new Set([w.to.id]));
    expect(lives(many).some((handle) => at(handle) !== w.to.id)).toBe(true);
  });
});
