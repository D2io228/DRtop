import { describe, expect, it } from 'vitest';
import { SHOCK, STAGE, TICKS_PER_YEAR, TREE, VEIL } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { hardshipOf } from '../src/civ/Supply';
import { glare } from '../src/physics/Shocks';
import { flat, run, town, wake } from './worlds';

/** Grown pines on every fourth tile. */
function wood(s: Sim): void {
  const { world } = s;
  for (let y = 40; y < 216; y += 2) {
    for (let x = 40; x < 216; x += 2) {
      const i = y * world.w + x;
      world.treeSpecies[i] = TREE.pine;
      world.treeStage[i] = STAGE.mature;
      world.treeAge[i] = 200;
    }
  }
}

const standing = (s: Sim, near: number, far: number): number => {
  let n = 0;
  let all = 0;
  for (let y = 40; y < 216; y += 2) {
    for (let x = 40; x < 216; x += 2) {
      const d = Math.hypot(x + 0.5 - 128, y + 0.5 - 128);
      if (d < near || d >= far) continue;
      all++;
      if (s.world.treeStage[y * s.world.w + x] === STAGE.mature) n++;
    }
  }
  return n / all;
};

describe('the long winter', () => {
  it('a wall of air runs out from a great star: trees fall in a circle, fewer the farther away', () => {
    const s = flat();
    wood(s);
    s.shocks.start(s, 128, 128, 20, 80);
    run(s, 10);
    expect(standing(s, 60, 80)).toBe(1);
    run(s, 80);
    expect(s.shocks.list).toHaveLength(0);
    expect(standing(s, 21, 27)).toBeLessThan(0.4);
    expect(standing(s, 60, 80)).toBeGreaterThan(0.85);
    expect(s.shocks.force({ from: 20, x: 0, y: 0, reach: 1, at: 0, trees: 0, houses: 0, killed: 0 }, 80)).toBeLessThan(0.2);
    expect(SHOCK.reach).toBeGreaterThan(2);
  });

  it('its light sets on fire what lies open to it, not what stands behind a hill', () => {
    const s = flat();
    const { world } = s;
    for (let y = 60; y < 196; y++) for (let x = 60; x < 196; x++) world.grass[y * world.w + x] = 255;
    // A ridge in the west.
    for (let y = 60; y < 196; y++) for (let x = 100; x < 104; x++) world.height[y * world.w + x] += 0.2;
    expect(glare(s, 128, 128, 10)).toBeGreaterThan(20);
    let [west, east] = [0, 0];
    for (const i of s.fire.tiles) {
      if (i % world.w < 98) west++;
      if (i % world.w > 158) east++;
    }
    expect(east).toBeGreaterThan(0);
    expect(west).toBeLessThan(east * 0.5);
  });

  it('dust hides the sun for years: it is cold, nothing grows well, and the towns know why', () => {
    const s = flat();
    const { planet: { veil } } = s;
    wake(veil);
    const c = town(s, 20, 90, 100);
    const told: string[] = [];
    for (const type of ['veil.began', 'veil.over'] as const) s.events.on(type, () => told.push(type));
    veil.raise(s, VEIL.from);
    expect(s.climes.list).toHaveLength(0);
    veil.raise(s, VEIL.full);
    const [clime] = s.climes.list;
    expect(clime.degrees).toBeCloseTo(-VEIL.degrees, 1);
    run(s, Math.round(TICKS_PER_YEAR * 0.6));
    expect(veil.dim).toBeGreaterThan(0.5);
    expect(s.climes.offset).toBeLessThan(-6);
    expect(told).toEqual(['veil.began']);
    expect(hardshipOf(s, c)).toBe('veil');
    // Another one does not make it colder without end.
    for (let k = 0; k < 4; k++) veil.raise(s, VEIL.full);
    expect(s.climes.list.reduce((sum, { degrees }) => sum - degrees, 0)).toBeLessThanOrEqual(VEIL.most);
    s.tick += TICKS_PER_YEAR * 8;
    s.climes.tick(s);
    veil.tick(s);
    expect(veil.dim).toBe(0);
    run(s, 1);
    expect(told).toEqual(['veil.began', 'veil.over']);
  });
});
