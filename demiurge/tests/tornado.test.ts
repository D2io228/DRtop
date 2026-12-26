import { describe, expect, it, vi } from 'vitest';
import { BUILDING, CROP, SPECIE, STAGE, TICKS_PER_SECOND, TORNADO, TREE } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { STATE } from '../src/sim/Creatures';
import { REACH, DREAD, type Heat } from '../src/sim/Heat';
import type { Tornado } from '../src/sim/Tornadoes';
import { build, city, flat, run } from './worlds';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

/** A tornado that stands still in its full strength. */
function still(s: Sim, x: number, y: number, size = 0.5): Tornado {
  const tornado = s.tornadoes.call(s, x, y, size);
  tornado.age = TORNADO.rise * TICKS_PER_SECOND;
  return tornado;
}
const hold = (s: Sim, t: Tornado, x: number, y: number, ticks: number): void => {
  for (let k = 0; k < ticks; k++) {
    [t.x, t.y] = [x, y];
    s.step();
  }
};

describe('a tornado', () => {
  it('lifts creatures on an orbit and flings them out', () => {
    const s = flat();
    const { pool } = s.animals;
    const slots = Array.from({ length: 8 }, (_, k) => s.animals.spawn(s, SPECIE.sheep, 128 + (k % 3) - 1, 128 + ((k / 3) | 0) - 1));
    const tornado = still(s, 128, 128);
    let top = 0;
    let far = 0;
    let turned = 0;
    let flew = 0;
    for (let k = 0; k < 160; k++) {
      hold(s, tornado, 128, 128, 1);
      for (const i of slots) {
        if (i < 0 || pool.z[i] < 0.5) continue;
        flew++;
        top = Math.max(top, pool.z[i]);
        far = Math.max(far, Math.hypot(pool.x[i] - 128, pool.y[i] - 128));
        // The sense in which it goes around.
        turned += Math.sign((pool.x[i] - 128) * pool.vy[i] - (pool.y[i] - 128) * pool.vx[i]) * tornado.spin;
      }
    }
    expect(tornado.lifted).toBeGreaterThan(4);
    expect(top).toBeGreaterThan(2.5);
    expect(top).toBeLessThan(TORNADO.top + 2);
    expect(turned / flew).toBeGreaterThan(0.6);
    expect(far).toBeGreaterThan(tornado.radius * 2);
  });

  it('hurts by the fall, not by itself, and counts whom it killed', () => {
    const s = flat();
    for (let k = 0; k < 24; k++) s.animals.spawn(s, SPECIE.sheep, 126 + (k % 5), 126 + ((k / 5) | 0));
    const tornado = still(s, 128, 128);
    const told: Record<string, unknown>[] = [];
    s.events.on('tornado.over', ({ data }) => told.push(data ?? {}));
    hold(s, tornado, 128, 128, 240);
    tornado.age = tornado.life;
    run(s, 200);
    expect(s.tornadoes.list).toHaveLength(0);
    expect(told).toHaveLength(1);
    expect(Number(told[0].lifted)).toBeGreaterThan(8);
    expect(Number(told[0].killed)).toBeGreaterThan(0);
    expect(Number(told[0].killed)).toBeLessThan(Number(told[0].lifted));
    for (let i = 0; i < s.animals.pool.count; i++) if (s.animals.pool.alive[i] === 1) expect(s.animals.pool.state[i]).not.toBe(STATE.airborne);
  });

  it('takes houses apart, tears out trees and flattens the fields', () => {
    const s = flat();
    const { world } = s;
    const c = city(s, 140, 128, 4);
    const house = build(s, c, BUILDING.house, 127, 127);
    const [tree, field, grass] = [world.at(130, 128), world.at(127, 130), world.at(129, 129)];
    world.treeSpecies[tree] = TREE.oak;
    world.treeStage[tree] = STAGE.mature;
    world.crop[field] = CROP.ripe;
    world.field[field] = 999;
    const before = world.grass[grass];
    const tornado = still(s, 128, 128, 1);
    const lost: unknown[] = [];
    s.events.on('building.lost', ({ data }) => lost.push(data?.cause));
    hold(s, tornado, 128, 128, 60);
    expect(house.health).toBe(0);
    expect(lost).toContain('storm');
    expect(tornado.houses).toBe(1);
    expect(tornado.city).toBe(c.id);
    expect(world.treeStage[tree]).toBe(STAGE.none);
    expect(world.crop[field]).toBe(CROP.tilled);
    expect(world.grass[grass]).toBeLessThan(before * 0.4);
  });

  it('frightens those who see it, and leaves the others alone', () => {
    const s = flat();
    const tornado = still(s, 128, 128);
    const dread = TORNADO.dread + tornado.radius * TORNADO.dreadPerRadius;
    const near: Heat = { fireAt: Infinity, fireX: 0, fireY: 0, dragon: 0 };
    s.tornadoes.scare(128 + dread * 0.5, 128, near);
    expect(near).toMatchObject({ fireX: 128, dragon: DREAD.tornado });
    expect(near.fireAt).toBeCloseTo(REACH * 0.5);
    const far: Heat = { fireAt: Infinity, fireX: 0, fireY: 0, dragon: 0 };
    s.tornadoes.scare(128 + dread * 1.1, 128, far);
    expect(far.fireAt).toBe(Infinity);
  });

  it('falls out of a thunderstorm over land now and then, and out of nothing else', () => {
    const s = flat();
    const luck = s.rng.float;
    const wait = (kind: 'rain' | 'storm'): number => {
      s.weather.clear();
      run(s, 120);
      s.weather.call(s, kind, 128, 128, { length: 120, depth: 90 });
      run(s, 60);
      s.rng.float = () => 0;
      for (let k = 0; k < TORNADO.natural.every; k++) {
        s.tick++;
        s.tornadoes.tick(s);
      }
      s.rng.float = luck;
      return s.tornadoes.list.length;
    };
    expect(wait('rain')).toBe(0);
    s.rng.range = (from, to) => from + (to - from) * 0.5;
    expect(wait('storm')).toBe(1);
    expect(s.world.isDeep(s.world.at(s.tornadoes.list[0].x, s.tornadoes.list[0].y))).toBe(false);
  });

  it('wanders, stays on the map, and dies down in the end', () => {
    const s = flat();
    const tornadoes = Array.from({ length: 6 }, (_, k) => s.tornadoes.call(s, 20 + k * 40, k % 2 === 0 ? 14 : 240, k / 5));
    const starts = tornadoes.map(({ x, y }) => [x, y]);
    let far = 0;
    for (let k = 0; k < TORNADO.life[1] * TICKS_PER_SECOND + 200; k++) {
      s.tick++;
      s.tornadoes.tick(s);
      for (const [n, t] of tornadoes.entries()) {
        expect(s.world.at(t.x, t.y)).toBeGreaterThanOrEqual(0);
        far = Math.max(far, Math.hypot(t.x - starts[n][0], t.y - starts[n][1]));
      }
    }
    expect(far).toBeGreaterThan(25);
    expect(s.tornadoes.list).toHaveLength(0);
  });
});
