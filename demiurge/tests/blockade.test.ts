import { expect, it, vi } from 'vitest';
import { meet } from '../src/civ/Knowledge';
import { BOAT, BUILDING, CITY, GOOD, VOYAGE } from '../src/engine/config';
import { describeRoute } from '../src/inspect/route';
import { sendTo } from '../src/sea/Orders';
import { ORDER } from '../src/sea/Fleet';
import { crew, harbors, moor, SOUTH, until } from './straits';
import { build, realmOf, run, temper, town } from './worlds';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

it('warships before a harbor stop its trade with others over the sea, for as long as they lie there', { timeout: 60_000 }, () => {
  const w = harbors();
  const { s, from, to } = w;
  // A third town that has nothing to do with the war.
  const third = town(s, 40, 40, 146);
  build(s, third, BUILDING.dock, 44, SOUTH - 2);
  third.stock[GOOD.grain] = 900;
  run(s, CITY.census * 2);
  const realm = realmOf(s, third);
  temper(realm);
  s.diplomacy.init();
  meet(realm, realmOf(s, to));
  s.wars.declare(s, w.a, w.b);
  /** The way over the sea is worked out in slices. */
  let route = s.trade.open(s, third, to, true);
  expect(until(s, 60, () => {
    route ??= s.trade.open(s, third, to, true);
    return route !== null && route.way.length > 4;
  })).toBe(true);
  if (!route) throw new Error('no route');
  expect(route.halt).toBeNull();

  const ship = moor(w, BOAT.warship);
  const { fleet } = s.boats;
  crew(s, from, ship, 10, ORDER.guard);
  const lie = (x: number, y: number): void => {
    fleet.x[ship] = fleet.prevX[ship] = x;
    fleet.y[ship] = fleet.prevY[ship] = y;
    fleet.until[ship] = s.tick + 1e6;
    sendTo(s, ship, x + 1, y, ORDER.guard);
  };
  const harbor = s.boats.harbors.of(s, w.pier.id);
  if (!harbor) throw new Error('no harbor');
  expect(until(s, 60, () => {
    if (s.tick % 20 === 0) lie(harbor.x, harbor.y + VOYAGE.blockade - 3);
    return route?.halt === 'blockade';
  })).toBe(true);
  const card = JSON.stringify(describeRoute(s, route));
  expect(card).toContain('warships');
  expect(card).not.toMatch(/undefined|NaN/);
  expect(until(s, 60, () => {
    if (s.tick % 20 === 0) lie(170, 114);
    return route?.halt === null;
  })).toBe(true);
  expect(s.trade.between(third.id, to.id)).toBe(route);
});
