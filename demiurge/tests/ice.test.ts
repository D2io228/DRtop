import { describe, expect, it, vi } from 'vitest';
import { ICE, SEA, SPECIE, WATER } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { describeTile } from '../src/inspect/tile';
import { bears, freezesAt } from '../src/physics/Ice';
import { STATE } from '../src/sim/Creatures';
import { passable } from '../src/sim/Ground';
import { flat, run } from './worlds';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

/** A lake across the meadow from north to south, 12 tiles wide, in air that stays at one temperature. */
function lake(air: number): Sim {
  const s = flat();
  const { world } = s;
  for (let y = 90; y < 166; y++) for (let x = 120; x < 132; x++) s.land.shape(y * world.w + x, SEA - 0.05);
  s.land.finish(s);
  for (let y = 90; y < 166; y++) {
    for (let x = 120; x < 132; x++) {
      const i = y * world.w + x;
      world.water[i] = WATER.lake;
      world.landmass[i] = -1;
    }
  }
  world.lakes.push({ name: 'Elm', tiles: 912, x: 126, y: 128 });
  weather(s, air);
  return s;
}
function weather(s: Sim, air: number): void {
  Object.assign(s.seasons, { tick: () => undefined, swing: 0 });
  s.world.temperature.fill(air);
}
const thick = (s: Sim): number => s.world.ice[s.world.at(126, 128)];

describe('ice', () => {
  it('grows fast at first and slowly later: twice the thickness takes four times as long', () => {
    const s = lake(-3);
    const { world } = s;
    expect(world.water[world.at(126, 128)]).toBe(WATER.lake);
    const until = (goal: number): number => {
      const from = s.tick;
      while (thick(s) < goal && s.tick - from < 4000) s.step();
      return s.tick;
    };
    const start = s.tick;
    const half = until(70) - start;
    const whole = until(140) - start;
    expect(whole / half).toBeGreaterThan(3);
    expect(whole / half).toBeLessThan(5.6);
  });

  it('needs colder air on the sea than on a lake, and none lies on warm water', () => {
    const s = lake(-8);
    const { world } = s;
    const i = world.at(126, 128);
    expect(freezesAt(world, i)).toBe(ICE.freezes.lake);
    const still = { ...world, water: Uint8Array.from([WATER.ocean]), biome: Uint8Array.from([world.biome[i]]) };
    expect(freezesAt(still as unknown as typeof world, 0)).toBeLessThan(-8);
    const warm = lake(12);
    run(warm, 200);
    expect(warm.world.ice.some((v) => v > 0)).toBe(false);
    expect(warm.ice.firm).toBe(0);
  });

  it('carries herds across a lake in winter, and not after the thaw', () => {
    const s = lake(-15);
    const { world } = s;
    const i = world.at(126, 128);
    expect(passable(world, i, false)).toBe(false);
    run(s, 300);
    expect(bears(world, i)).toBe(true);
    expect(passable(world, i, false)).toBe(true);
    expect(passable(world, i, true)).toBe(true);
    expect(s.ice.firm).toBeGreaterThan(600);
    // Somebody whose goal lies on the other shore takes the short way.
    const deer = s.animals.spawn(s, SPECIE.deer, 117.5, 128.5);
    const { pool } = s.animals;
    expect(s.animals.paths.request(pool, deer, 134.5, 128.5)).toBe(true);
    // Nobody makes a goal of the ice itself.
    expect(s.animals.paths.request(pool, deer, 126.5, 128.5)).toBe(false);
    weather(s, 9);
    run(s, 200);
    expect(thick(s)).toBeLessThan(ICE.bears);
    expect(passable(world, i, false)).toBe(false);
  });

  it('gives way below whoever is still on it, and they swim ashore', () => {
    const s = lake(-15);
    run(s, 300);
    const { pool } = s.animals;
    const deer = s.animals.spawn(s, SPECIE.deer, 126.5, 128.5);
    run(s, 8);
    expect(pool.state[deer]).not.toBe(STATE.swim);
    s.world.ice.fill(20);
    run(s, 8);
    expect(pool.state[deer]).toBe(STATE.swim);
    run(s, 160);
    expect(pool.alive[deer]).toBe(1);
    expect(s.world.landmass[s.world.at(pool.x[deer], pool.y[deer])]).toBeGreaterThan(0);
  });

  it('leads those who stand around on it back to the shore', () => {
    const s = lake(-15);
    run(s, 300);
    const { pool } = s.animals;
    const deer = s.animals.spawn(s, SPECIE.deer, 126.5, 128.5);
    run(s, 300);
    expect(s.world.landmass[s.world.at(pool.x[deer], pool.y[deer])]).toBeGreaterThan(0);
    expect(pool.state[deer]).not.toBe(STATE.dead);
  });

  it('holds boats back, grows below a blizzard even in mild air, and says in the Inspector whether it holds', () => {
    const s = lake(6);
    const { world } = s;
    const i = world.at(126, 128);
    expect(s.ice.drag(world, i)).toBe(1);
    const blizzard = s.blizzards.call(s, 126, 128, 26);
    Object.assign(blizzard.front, { pace: 0, x: 126, y: 128, vx: 0, vy: 0, grown: 1 });
    run(s, 420);
    expect(bears(world, i)).toBe(true);
    expect(s.ice.drag(world, i)).toBeCloseTo(ICE.boats);
    const row = describeTile(s, i).sections[0].rows.find(({ label }) => label === 'Ice');
    expect(row?.why).toContain('carries people');
    world.ice[i] = 30;
    expect(describeTile(s, i).sections[0].rows.find(({ label }) => label === 'Ice')).toMatchObject({ value: '12 cm', tone: 'bad' });
  });
});
