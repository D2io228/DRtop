import { describe, expect, it, vi } from 'vitest';
import { BUILDING, CYCLONE, SEA, STORM_NAMES } from '../src/engine/config';
import type { EventData } from '../src/engine/EventBus';
import type { Sim } from '../src/engine/Sim';
import { describeTile } from '../src/inspect/tile';
import { tollOf } from '../src/inspect/tales';
import type { Cyclone } from '../src/physics/Cyclones';
import { swingAt } from '../src/sim/Seasons';
import { powersOf } from '../src/powers/PowerRegistry';
import { god } from './god';
import { build, flat, live, run, town } from './worlds';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

/** The south of the map is a deep sea of this temperature, the north a meadow. */
function shore(warmth = 27, coast = 90): Sim {
  const s = flat();
  const { world } = s;
  for (let i = coast * world.w; i < world.size; i++) s.land.shape(i, SEA - 0.2);
  s.land.finish(s);
  const swing = s.seasons.airAt(world, 0) - world.temperature[0];
  for (let i = coast * world.w; i < world.size; i++) world.temperature[i] = warmth - swing;
  return s;
}

/** One that stays where it is, so that a test can look at it. */
function still(s: Sim, x: number, y: number, size = 12): Cyclone {
  const c = s.cyclones.call(s, x, y, size);
  if (!c) throw new Error('no storm');
  Object.assign(c.front, { x, y, grown: 1 });
  Object.assign(s.cyclones, { go: () => undefined });
  Object.assign(c, { x, y, goal: null });
  Object.assign(c.front, { vx: 0, vy: 0 });
  return c;
}

describe('a great storm', () => {
  it('has a calm, clear eye, a wall of clouds around it, and rain far out', () => {
    const s = shore();
    const c = still(s, 128, 170);
    run(s, 80);
    const ring = (r: number, of: (x: number, y: number) => number): number => {
      let sum = 0;
      for (let k = 0; k < 24; k++) sum += of(128 + Math.cos(k * 0.262) * r, 170 + Math.sin(k * 0.262) * r) / 24;
      return sum;
    };
    const { weather } = s;
    expect(weather.cloudAt(128, 170)).toBeLessThan(0.1);
    expect(weather.rainAt(128, 170)).toBeLessThan(0.05);
    expect(ring(c.radius, (x, y) => weather.rainAt(x, y))).toBeGreaterThan(0.6);
    expect(ring(c.radius * 3, (x, y) => weather.cloudAt(x, y))).toBeGreaterThan(0.1);
    expect(ring(c.radius * 3, (x, y) => weather.rainAt(x, y))).toBeLessThan(ring(c.radius, (x, y) => weather.rainAt(x, y)) * 0.7);
    expect(weather.cloudAt(128, 170 - c.radius * (CYCLONE.reach + 0.5))).toBe(0);
  });

  it('grows over a warm sea, and loses its strength over land and over cold water', () => {
    const after = (warmth: number, y: number): number => {
      const s = shore(warmth);
      const c = still(s, 128, y);
      const { power } = c;
      run(s, 160);
      return c.power / power;
    };
    expect(after(27, 190)).toBeGreaterThan(1.2);
    expect(after(2, 190)).toBeLessThan(0.75);
    expect(after(27, 40)).toBeLessThan(after(2, 190));
  });

  it('is born at sea when it is called, comes over the place, and dies out some time later', () => {
    const s = shore();
    const told: string[] = [];
    for (const type of ['tempest.began', 'tempest.over'] as const) s.events.on(type, ({ data }) => told.push(`${type} ${String(data?.storm)}`));
    const c = s.cyclones.call(s, 128, 70, 12) as Cyclone;
    expect(s.world.isDeep(s.world.at(c.x, c.y))).toBe(true);
    let closest = Infinity;
    let strongest = 0;
    let ticks = 0;
    for (; ticks < 3000 && s.cyclones.list.length > 0; ticks++) {
      s.step();
      closest = Math.min(closest, Math.hypot(c.x - 128, c.y - 70));
      strongest = Math.max(strongest, c.force);
    }
    expect(closest).toBeLessThan(c.radius * 0.5);
    expect(strongest).toBeGreaterThan(1);
    expect(ticks).toBeGreaterThan(250);
    expect(ticks).toBeLessThan(1500);
    s.step();
    expect(told).toEqual([`tempest.began ${c.name}`, `tempest.over ${c.name}`]);
    expect(c.track.length).toBeGreaterThan(30);
    expect(s.weather.fronts).toHaveLength(0);
  });

  it('bends its way, and turns the other way round south of the equator', () => {
    const s = shore();
    const south = s.cyclones.call(s, 128, 200, 5) as Cyclone;
    const north = s.cyclones.call(s, 128, 100, 5) as Cyclone;
    expect(s.cyclones.call(s, 128, 100, 5)).toBeNull();
    const spins = [south, north].map(({ y, spin }) => [y > 128, spin]);
    for (const [below, spin] of spins) expect(spin).toBe(below ? 1 : -1);
    south.goal = null;
    const { heading } = south;
    run(s, 60);
    expect(Math.sign(south.heading - heading)).toBe(south.spin);
  });

  it('counts what it takes, and names the city that suffered most', () => {
    const s = shore();
    const a = town(s, 20, 128, 70);
    const told: EventData[] = [];
    s.events.on('tempest.over', ({ data }) => told.push(data ?? {}));
    s.events.on('tempest.landed', ({ data }) => told.push(data ?? {}));
    const c = still(s, 128, 72);
    const houses = [0, 1, 2].map((k) => build(s, a, BUILDING.house, 120 + k * 5, 60));
    run(s, 8);
    for (const house of houses) s.buildings.damage(s, house, 9, 'storm');
    const { pool } = s.animals;
    let killed = 0;
    for (let i = 0; i < pool.count && killed < 2; i++) if (pool.alive[i] !== 0 && pool.city[i] === a.id && ++killed) s.animals.kill(s, i, 'drowned');
    // Hunger would have come without it.
    for (let i = 0; i < pool.count; i++) if (pool.alive[i] !== 0 && pool.city[i] === a.id && pool.health[i] > 0) { s.animals.kill(s, i, 'hunger'); break; }
    run(s, 4);
    expect(c.toll).toEqual({ houses: 3, killed: 2, people: 2, boats: 0 });
    s.weather.clear();
    run(s, 200);
    expect(told[0]).toMatchObject({ storm: c.name, name: a.name });
    expect(told[1]).toMatchObject({ storm: c.name, name: a.name, houses: 3, people: 2 });
    expect(tollOf(told[1])).toBe('3 houses and 2 lives');
  });

  it('comes by itself now and then, but only over warm seas and never in winter or spring', () => {
    const s = live('eden 1', { size: 384 });
    const born: number[] = [];
    s.events.on('tempest.began', ({ tick }) => born.push(tick));
    const { cyclones } = s;
    const nature = (Object.getPrototypeOf(cyclones) as { nature: (s: Sim) => void }).nature.bind(cyclones);
    // Only its own rolls, over four hundred years: everything else stands still.
    for (let k = 0; k < 400 * 15; k++) {
      Object.assign(s, { tick: k * CYCLONE.natural.every });
      s.seasons.swing = swingAt(s.tick);
      nature(s);
      if (cyclones.list.length > 0) {
        const [c] = cyclones.list;
        expect(s.world.isDeep(s.world.at(c.x, c.y)) || c.land < 1).toBe(true);
        expect(Math.floor((s.tick % 600) / 150)).toBeGreaterThan(0);
        expect(Math.floor((s.tick % 600) / 150)).toBeLessThan(3);
        cyclones.list.length = 0;
      }
    }
    expect(cyclones.born).toBeGreaterThan(8);
    expect(cyclones.born).toBeLessThan(80);
  });

  it('has a name of its own, and tells the Inspector where its eye is', () => {
    expect(new Set(STORM_NAMES).size).toBe(STORM_NAMES.length);
    const s = shore();
    const c = still(s, 128, 170);
    run(s, 12);
    const rows = (x: number, y: number): string => JSON.stringify(describeTile(s, s.world.at(x, y)).sections);
    expect(rows(128, 170)).toContain('Right here');
    expect(rows(128, 200)).toContain(`Great storm ${c.name}`);
    expect(rows(128, 200)).toContain('tiles away');
    expect(rows(128, 20)).not.toContain('Great storm');
  });

  it('is a power with a size, that says how strong it will be', () => {
    const power = powersOf('disasters').find(({ id }) => id === 'tempest');
    expect(power?.gauge?.(1).readout).toBe('18 tiles across, 135 % of a gale');
    expect(power?.gauge?.(20).readout).toBe('34 tiles across, 200 % of a gale');
    const s = shore();
    const hand = god(s);
    hand.use('tempest', 10);
    hand.stroke([[128, 100]]);
    expect(s.cyclones.list).toHaveLength(1);
  });
});
