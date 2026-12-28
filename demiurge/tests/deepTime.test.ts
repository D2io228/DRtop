import { afterEach, describe, expect, it } from 'vitest';
import { beginCalendar, tickOf, yearOf } from '../src/engine/Calendar';
import { AGES, SEA, TICKS_PER_YEAR } from '../src/engine/config';
import { domainRng } from '../src/engine/Rng';
import { Sim } from '../src/engine/Sim';
import { DeepTime, pastOf, volumeOf } from '../src/world/DeepTime';
import { World } from '../src/world/World';
import { WorldGen, worldStats, type WorldKit } from '../src/world/WorldGen';
import { live, run } from './worlds';

const landOf = (height: Float32Array): number => height.reduce((n, h) => n + (h >= SEA ? 1 : 0), 0) / height.length;
/** Share of tiles that are land in both or sea in both. */
const alike = (a: Float32Array, b: Float32Array): number => a.reduce((n, h, i) => n + (h >= SEA === b[i] >= SEA ? 1 : 0), 0) / a.length;

const fail = (_: unknown, error: unknown): void => {
  throw error;
};

function age(s: Sim, span: number): { kit: WorldKit; deep: DeepTime } {
  const deep = new DeepTime(pastOf(s, span));
  return { kit: new WorldGen({ ...s.world.params, kind: 'generated' }, false, deep).finish(), deep };
}

describe('ages of the earth', () => {
  afterEach(() => beginCalendar(0));

  it('move the land the more the longer they last, and keep the water of the sea', () => {
    const s = live('eden 1', { size: 256 });
    const before = s.world.height.slice();
    const water = volumeOf(before, SEA);
    const kept = AGES.spans.map((_, span) => {
      const deep = new DeepTime(pastOf(s, span));
      const world = new World(s.world.params);
      let last = 0;
      for (const share of deep.run(world, domainRng(7, 1))) {
        expect(share).toBeGreaterThanOrEqual(last);
        last = share;
      }
      expect(deep.years).toBe(AGES.spans[span].years);
      expect(world.height.every((h) => h >= 0 && h <= 1)).toBe(true);
      expect(volumeOf(world.height, SEA) / water).toBeGreaterThan(0.93);
      expect(volumeOf(world.height, SEA) / water).toBeLessThan(1.07);
      expect(landOf(world.height)).toBeGreaterThan(0.14);
      expect(landOf(world.height)).toBeLessThan(0.5);
      return alike(before, world.height);
    });
    // After a thousand years one knows the continents, after a million one does not.
    expect(kept[0]).toBeGreaterThan(0.82);
    expect(kept[3]).toBeLessThan(kept[0] - 0.08);
    // The land that was handed on is not touched.
    expect(s.world.height).toEqual(before);
  }, 60_000);

  it('end in a world like any other: rivers reach the sea, life goes on, plates move on', () => {
    const s = live('aurora 7', { size: 256 });
    run(s, TICKS_PER_YEAR * 2);
    const { kit, deep } = age(s, 2);
    const stats = worldStats(kit.world);
    expect(stats.brokenRivers).toBe(0);
    expect(stats.rivers).toBeGreaterThan(0);
    expect(kit.world.treeCount).toBeGreaterThan(200);
    beginCalendar(deep.past.until);
    const next = new Sim(kit, { onFault: fail, onEventError: fail });
    next.begin();
    expect(next.planet.crust.map).toBe(deep.past.map);
    expect(next.world.rock).toEqual(kit.world.rock);
    run(next, 600);
    expect(next.ecology.total).toBeGreaterThan(50);
    expect(yearOf(next.tick)).toBe(100_000 + 2 + 2);
    expect(tickOf(yearOf(0))).toBe(0);
  }, 60_000);

  it('are the same every time', () => {
    const s = live('eden 1', { size: 256 });
    const [a, b] = [age(s, 1).kit.world, age(s, 1).kit.world];
    expect(a.height).toEqual(b.height);
    expect(a.rock).toEqual(b.rock);
    expect(a.treeCount).toBe(b.treeCount);
  }, 60_000);
});
