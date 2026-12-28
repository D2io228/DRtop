import { describe, expect, it } from 'vitest';
import { BUILDING, FISSURE, QUAKE, SPECIE, STAGE, TICKS_PER_YEAR, WATER, yearsToTicks } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { STATE } from '../src/sim/Creatures';
import { Fissures } from '../src/sim/Fissures';
import { unsafe } from '../src/sim/Ground';
import { magnitudeOf, Quakes, reachOf } from '../src/sim/Quakes';
import { STAND, type Building } from '../src/world/Building';
import { UPHEAVAL } from '../src/powers/upheaval';
import { clearing, god } from './god';
import { build, city, flat, live, run } from './worlds';

/** A row of houses that begins at a place and leads away from it. */
function street(s: Sim, n: number): { x: number; y: number; houses: Building[] } {
  const [x, y] = clearing(s, 26, (i) => s.world.water[i] === WATER.none);
  const c = city(s, x, y, 6);
  const houses: Building[] = [];
  for (let k = 0; k < n; k++) for (const row of [-3, 1, 5]) houses.push(build(s, c, BUILDING.house, x - 20 + k * 3, y + row));
  run(s, 2);
  return { x, y, houses };
}

const lost = (b: Building): number => 1 - b.health;

describe('earthquake', () => {
  it('is a power whose brush is the magnitude', () => {
    expect(magnitudeOf(20)).toBeGreaterThan(magnitudeOf(1) + 3);
    expect(reachOf(20)).toBeGreaterThan(reachOf(1) * 2);
    expect(UPHEAVAL[0].gauge?.(10).readout).toContain(magnitudeOf(10).toFixed(1));
    const s = flat();
    const hand = god(s);
    const [x, y] = clearing(s, 20, (i) => s.world.water[i] === WATER.none);
    hand.use('earthquake', 12);
    hand.stroke([[x, y]]);
    expect(s.quakes.list).toHaveLength(1);
    expect(s.quakes.list[0].magnitude).toBeCloseTo(magnitudeOf(12));
    expect(hand.labels.join()).toContain(magnitudeOf(12).toFixed(1));
  });

  it('runs outward: what is near trembles first, and suffers more than what is far', () => {
    const s = flat();
    const { x, y, houses } = street(s, 12);
    const quake = s.quakes.strike(s, x - 20, y, 16);
    // The first shock needs its time.
    run(s, Math.floor(18 / quake.pace));
    const [front, back] = [houses.slice(0, 12), houses.slice(-9)];
    const mean = (list: Building[]): number => list.reduce((sum, b) => sum + lost(b), 0) / list.length;
    expect(mean(front)).toBeGreaterThan(0.25);
    expect(mean(back)).toBe(0);
    run(s, 200);
    expect(mean(front)).toBeGreaterThan(mean(back) * 1.8);
    expect(Quakes.forceAt(quake, 3)).toBeGreaterThan(Quakes.forceAt(quake, 20));
    expect(Quakes.forceAt(quake, quake.reach)).toBe(0);
  });

  it('never leaves a city unreadable, not even the strongest one right under it', () => {
    for (const seed of [1, 2, 3]) {
      const s = flat();
      for (let k = 0; k < seed; k++) s.rng.float();
      const { x, y, houses } = street(s, 8);
      const said: string[] = [];
      s.events.on('city.quaked', ({ data }) => said.push(`${data?.ruined}`));
      const { toll } = s.quakes.strike(s, x - 10, y + 1, 20);
      run(s, 240);
      const ruins = houses.filter((b) => b.stand === STAND.ruin).length;
      const cracked = houses.filter((b) => b.stand !== STAND.ruin && b.health < 0.7).length;
      expect(ruins).toBeGreaterThan(0);
      expect(cracked).toBeGreaterThan(2);
      expect(toll.ruined).toBeLessThanOrEqual(Math.ceil(houses.length * QUAKE.ruined));
      // Fires from the hearths take a few more, but the town still stands.
      expect(ruins).toBeLessThan(houses.length * 0.7);
      expect(s.quakes.rubble.length).toBeGreaterThan(3);
      expect(said).toEqual([String(toll.ruined)]);
    }
  });

  it('tears cracks open that nobody builds on, and that close again', () => {
    const s = flat();
    const { world } = s;
    const [x, y] = clearing(s, 24, (i) => world.water[i] === WATER.none);
    s.quakes.strike(s, x, y, 18);
    run(s, 2);
    const early = world.rift.reduce((sum, v) => sum + (v !== 0 ? 1 : 0), 0);
    run(s, 80);
    const torn = [...world.rift.keys()].filter((i) => world.rift[i] !== 0);
    expect(torn.length).toBeGreaterThan(early + 15);
    for (const i of torn) {
      expect(unsafe(world, i)).toBe(true);
      expect(s.buildings.fits(world, BUILDING.house, i % world.w, Math.floor(i / world.w))).toBe(false);
    }
    const [f] = s.quakes.fissures.list;
    expect(Fissures.gape(f, s.tick)).toBe(1);
    run(s, yearsToTicks((FISSURE.years[0] + FISSURE.years[1]) * 1.3) + 40);
    expect(s.quakes.fissures.list).toHaveLength(0);
    expect(torn.every((i) => world.rift[i] === 0)).toBe(true);
  });

  it('hurts whoever stands where the ground opens, throws others off their feet, and makes them run', () => {
    const s = flat();
    const { pool } = s.animals;
    const [x, y] = clearing(s, 24, (i) => s.world.water[i] === WATER.none);
    const herd = Array.from({ length: 24 }, (_, k) => s.animals.spawn(s, SPECIE.sheep, x + (k % 6) - 3 + 0.5, y + Math.floor(k / 6) - 2 + 0.5, 0)).filter((i) => i >= 0);
    s.quakes.strike(s, x, y, 18);
    const from = herd.map((i) => Math.hypot(pool.x[i] - x, pool.y[i] - y));
    let flew = 0;
    for (let k = 0; k < 90; k++) {
      run(s, 1);
      flew = Math.max(flew, herd.filter((i) => pool.state[i] === STATE.airborne).length);
    }
    expect(flew).toBeGreaterThan(3);
    const alive = herd.filter((i) => pool.alive[i] !== 0 && pool.state[i] !== STATE.dead);
    const hurt = herd.length - alive.length + alive.filter((i) => pool.health[i] < 1).length;
    expect(hurt).toBeGreaterThan(0);
    const now = alive.reduce((sum, i) => sum + Math.hypot(pool.x[i] - x, pool.y[i] - y), 0) / alive.length;
    expect(now).toBeGreaterThan(from.reduce((sum, d) => sum + d, 0) / from.length + 2);
  });

  it('fells trees and leaves the sea alone', () => {
    const s = live('godland', { kind: 'grassland' });
    const { world } = s;
    const [x, y] = clearing(s, 14, (i) => world.water[i] === WATER.none);
    const hand = god(s);
    hand.use('plantForest', 20);
    hand.stroke([[x - 6, y], [x + 6, y]]);
    for (let i = 0; i < world.size; i++) if (world.treeStage[i] !== STAGE.none) world.treeStage[i] = STAGE.old;
    run(s, 2);
    // Some fall and lie as logs, others break and roll away.
    const standing = (): number => world.treeStage.reduce((sum, v) => sum + (v === STAGE.old ? 1 : 0), 0);
    const before = standing();
    s.quakes.strike(s, x, y, 16);
    run(s, 60);
    expect(standing()).toBeLessThan(before * 0.9);
    const sea = live('quakesea');
    const [wx, wy] = clearing(sea, 12, (i) => sea.world.isDeep(i));
    sea.quakes.strike(sea, wx, wy, 6);
    run(sea, 60);
    expect(sea.quakes.fissures.list).toHaveLength(0);
  });

  it('happens by itself where the crust is tense, seldom, and sets it free', () => {
    const s = live('crust');
    const { crust } = s.planet;
    let n = 0;
    for (let year = 1; year <= 600; year++) {
      const at = s.tick;
      s.tick = year * TICKS_PER_YEAR;
      const top = crust.tightest();
      const was = crust.tension[top];
      crust.tick(s);
      s.tick = at;
      for (const { x, y } of s.quakes.list) {
        n++;
        expect(year).toBeGreaterThanOrEqual(QUAKE.natural.quietYears);
        expect(was).toBeGreaterThan(0.9);
        expect(crust.tension[crust.cellAt(x, y)]).toBeLessThan(0.5);
      }
      s.quakes.init();
      s.volcanoes.init(s);
    }
    expect(n).toBeGreaterThan(7);
    expect(n).toBeLessThan(36);
  });

  it('is the same every time', () => {
    const once = (): string => {
      const s = flat();
      const { x, y, houses } = street(s, 6);
      s.quakes.strike(s, x - 12, y, 15);
      run(s, 150);
      return JSON.stringify([houses.map((b) => b.health), s.quakes.fissures.list.map((f) => [...f.xs]), s.animals.pool.count, s.rng.float()]);
    };
    expect(once()).toBe(once());
  });
});
