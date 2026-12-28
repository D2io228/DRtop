import { describe, expect, it, vi } from 'vitest';
import { BLIZZARD, BUILDING, CROP, GOOD, SPECIE, TICKS_PER_SECOND } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import type { Blizzard } from '../src/sim/Blizzards';
import { ACTION, STATE } from '../src/sim/Creatures';
import { build, city, flat, run } from './worlds';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

/** A blizzard in its full strength that stays where it is. */
function still(s: Sim, x: number, y: number, radius = 22): Blizzard {
  const blizzard = s.blizzards.call(s, x, y, radius);
  Object.assign(blizzard.front, { pace: 0, x, y, grown: 1 });
  return blizzard;
}
const over = (s: Sim, b: Blizzard): void => {
  b.age = b.life;
  for (let k = 0; k < 400 && s.blizzards.list.length > 0; k++) s.step();
};

describe('a blizzard', () => {
  it('buries the ground, even in summer, and puts out fires', () => {
    const s = flat();
    const { world } = s;
    run(s, 200);
    const i = world.at(128, 128);
    s.fire.ignite(s, world.at(130, 128), s.fire.open());
    still(s, 128, 128);
    run(s, 160);
    expect(s.weather.rainAt(128, 128)).toBeGreaterThan(0.4);
    expect(world.drift[i]).toBeGreaterThan(200);
    expect(s.fire.tiles.length).toBe(0);
    // Far away nothing has changed.
    expect(world.drift[world.at(128, 220)]).toBe(0);
  });

  it('freezes those who are not made for it sooner than those who are', () => {
    const s = flat();
    const slots = (kind: number, y: number): number[] => Array.from({ length: 10 }, (_, k) => s.animals.spawn(s, kind, 122 + k, y));
    const [sheep, wolves] = [slots(SPECIE.sheep, 121), slots(SPECIE.wolf, 135)];
    const told: Record<string, unknown>[] = [];
    s.events.on('blizzard.over', ({ data }) => told.push(data ?? {}));
    const { pool } = s.animals;
    const blizzard = still(s, 127, 128);
    for (const i of wolves) pool.hunger[i] = 0;
    run(s, 120);
    const mean = (who: number[]): number => who.reduce((sum, i) => sum + Math.max(0, pool.health[i]), 0) / who.length;
    expect(mean(sheep)).toBeLessThan(0.75);
    expect(1 - mean(wolves)).toBeLessThan((1 - mean(sheep)) * 0.7);
    for (const i of sheep) pool.health[i] = 0.03;
    run(s, 60);
    expect(sheep.every((i) => pool.state[i] === STATE.dead)).toBe(true);
    expect(blizzard.frozen).toBeGreaterThanOrEqual(10);
    over(s, blizzard);
    expect(told).toHaveLength(1);
    expect(told[0]).toMatchObject({ name: '', people: 0 });
  });

  it('holds walkers back', () => {
    const s = flat();
    still(s, 128, 128);
    run(s, 20);
    const middle = s.blizzards.pace(s, 128, 128);
    expect(middle).toBeLessThan(0.75);
    expect(middle).toBeGreaterThanOrEqual(BLIZZARD.slow - 1e-6);
    expect(s.blizzards.pace(s, 128, 240)).toBe(1);
  });

  it('sends people home, where nothing happens to them, and breaks the crops', () => {
    const s = flat();
    const { pool } = s.animals;
    const c = city(s, 128, 128, 8);
    c.stock[GOOD.grain] = 400;
    build(s, c, BUILDING.house, 124, 124);
    build(s, c, BUILDING.house, 131, 124);
    run(s, 100);
    for (let x = 120; x < 136; x++) s.world.crop[s.world.at(x, 134)] = CROP.sown;
    const blizzard = still(s, 128, 128);
    // It holds them back on their way to the door.
    run(s, 24 * TICKS_PER_SECOND);
    const inside = c.members.filter((i) => pool.state[i] === STATE.indoors);
    expect(inside.length).toBeGreaterThanOrEqual(5);
    expect(c.members.some((i) => pool.action[i] === ACTION.hide)).toBe(true);
    expect(c.members.length).toBeGreaterThanOrEqual(8);
    expect(blizzard.crops).toBeGreaterThan(3);
    expect(blizzard.city).toBe(c.id);
    over(s, blizzard);
    run(s, 40);
    expect(c.members.some((i) => pool.action[i] === ACTION.hide)).toBe(false);
  });
});
