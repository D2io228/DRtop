import { describe, expect, it, vi } from 'vitest';
import { BOAT, BOAT_DEFS, BUILDING, GOOD, JOB } from '../src/engine/config';
import { describeBoat } from '../src/inspect/boat';
import { AFLOAT, ORDER } from '../src/sea/Fleet';
import { sendTo } from '../src/sea/Orders';
import { flagshipOf, LEG } from '../src/war/Voyage';
import { armyOf, campaign, crew, harbors, heard, moor, NORTH, until } from './straits';
import { aged, build, run } from './worlds';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

describe('warships', () => {
  it('are built by harbors at war, for wood and iron, and find a crew', { timeout: 60_000 }, () => {
    const { s, from } = harbors();
    const { fleet } = s.boats;
    aged(from, 4);
    from.stock[GOOD.ore] = 0;
    from.stock[GOOD.tools] = from.stock[GOOD.weapons] = 0;
    run(s, 400);
    expect(s.boats.countOf(from.id, BOAT.warship, true)).toBe(0);
    from.stock[GOOD.ore] = 40;
    /** Many hands make the work light. */
    const helped = (): void => {
      for (let b = 0; b < fleet.count; b++) if (fleet.alive[b] === 1 && fleet.state[b] === AFLOAT.slip) fleet.work[b] = Math.max(fleet.work[b], 0.95);
    };
    const begun = (): boolean => {
      helped();
      return s.boats.countOf(from.id, BOAT.warship, true) > 0;
    };
    expect(until(s, 200, begun)).toBe(true);
    expect(from.stock[GOOD.ore]).toBeLessThan(40);
    helped();
    const b = fleet.kind.indexOf(BOAT.warship);
    const manned = (): boolean => {
      for (const i of from.members.slice(0, 12)) s.animals.pool.job[i] = JOB.soldier;
      return fleet.state[b] === AFLOAT.sail && fleet.trip[b] === ORDER.guard;
    };
    expect(until(s, 200, manned)).toBe(true);
    expect(fleet.crew[b]).toBeGreaterThanOrEqual(BOAT_DEFS[BOAT.warship].crew[0]);
    // It comes back in the end, and its people go to their work again.
    expect(until(s, 400, () => fleet.state[b] === AFLOAT.moored && fleet.crew[b] === 0)).toBe(true);
  });

  it('hunt a fishing boat of the enemy, sink it, and leave the crew to swim', { timeout: 60_000 }, () => {
    const w = harbors();
    const { s, from, to, pier, news } = w;
    const { fleet } = s.boats;
    const { pool } = s.animals;
    const hunter = moor(w, BOAT.warship);
    const prey = moor(w, BOAT.fisher, to, pier);
    crew(s, from, hunter, 10, ORDER.guard);
    const fishers = crew(s, to, prey, 2, ORDER.fish).map((i) => pool.handle(i));
    for (const [b, x, y] of [[hunter, 80, 114], [prey, 92, 114]] as const) {
      fleet.x[b] = fleet.prevX[b] = x;
      fleet.y[b] = fleet.prevY[b] = y;
      sendTo(s, b, 150, 114, b === hunter ? ORDER.guard : ORDER.fish);
    }
    expect(until(s, 10, () => fleet.foe[hunter] === fleet.handle(prey))).toBe(true);
    expect(describeBoat(s, hunter, false).sections[0].rows[0].value).toContain('After the');
    expect(until(s, 120, () => fleet.alive[prey] === 0 || fleet.state[prey] === AFLOAT.sink)).toBe(true);
    expect(fishers.some((handle) => pool.resolve(handle) >= 0)).toBe(true);
    expect(until(s, 60, () => heard(news, 'sea.battle'))).toBe(true);
    const { data } = news.find(({ type }) => type === 'sea.battle') ?? {};
    expect(data).toMatchObject({ by: w.a.name, from: w.b.name, sunk: 1, own: 0 });
    expect(s.navy.fights.sunk).toBe(1);
  });

  it('go with the fleet that carries an army', { timeout: 60_000 }, () => {
    const w = campaign(24);
    const { s, a, b, to, from } = w;
    build(s, to, BUILDING.dock, 104, NORTH);
    expect(s.wars.between(a.id, b.id)).not.toBeNull();
    const { fleet } = s.boats;
    const ship = moor(w, BOAT.warship);
    expect(until(s, 200, () => s.armies.of(a.id)[0]?.voyage?.leg === LEG.embark)).toBe(true);
    if (fleet.crew[ship] === 0) crew(s, from, ship, 8, ORDER.guard);
    expect(until(s, 200, () => fleet.army[ship] !== 0 && fleet.state[ship] >= AFLOAT.sail)).toBe(true);
    const army = armyOf(s, a);
    let near = 0;
    let looks = 0;
    until(s, 60, () => {
      const flag = flagshipOf(fleet, army);
      if (flag >= 0 && army.voyage?.leg === LEG.land) return true;
      if (flag >= 0 && fleet.state[ship] !== AFLOAT.moored) {
        looks++;
        if (Math.hypot(fleet.x[flag] - fleet.x[ship], fleet.y[flag] - fleet.y[ship]) < 16) near++;
      }
      return false;
    });
    expect(near).toBeGreaterThan(looks * 0.6);
  });
});

describe('the war at sea', () => {
  it('goes the same way twice', { timeout: 60_000 }, () => {
    const life = (): string => {
      const { s, a } = campaign(20);
      run(s, 1600);
      const { fleet } = s.boats;
      return JSON.stringify([s.rng.float(), a.cities.length, s.armies.list.map((army) => [army.x, army.y, army.people, army.voyage?.leg]), Array.from(fleet.x.slice(0, fleet.count))]);
    };
    expect(life()).toBe(life());
  });
});
