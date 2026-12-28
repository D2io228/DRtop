import { describe, expect, it, vi } from 'vitest';
import { BOAT, SEA, SEAS, WATER } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { dares } from '../src/sea/Harm';
import { flat, run } from './worlds';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

/** The wind of the world blows this way until the end of the test. */
function blow(s: Sim, x: number, y: number, strength: number): void {
  Object.assign(s.wind, { x, y, strength, tick: () => undefined });
}

/** Open sea with one island from x0, y0 to x1, y1, whose beaches rise gently. */
function island(x0 = 110, y0 = 100, x1 = 146, y1 = 156): Sim {
  const s = flat();
  const { world } = s;
  for (let i = 0; i < world.size; i++) {
    const x = i % world.w;
    const y = (i / world.w) | 0;
    const inside = Math.min(x - x0, x1 - x, y - y0, y1 - y);
    const land = inside >= 0;
    world.water[i] = land ? WATER.none : WATER.ocean;
    world.landmass[i] = land ? 1 : 0;
    world.level[i] = SEA;
    world.height[i] = land ? SEA + 0.0004 + inside * 0.0008 : Math.max(0.1, SEA + 0.02 * inside);
  }
  s.air.init(s);
  s.waters.init(s);
  s.seas.init(s);
  return s;
}

describe('waves', () => {
  it('need time and room to grow, and run on as swell when the wind has died', () => {
    const s = island();
    blow(s, 1, 0, 0);
    run(s, 400);
    const { seas } = s;
    expect(seas.heightAt(180, 60)).toBeLessThan(0.12);
    blow(s, 1, 0, 1);
    run(s, 60);
    const young = seas.heightAt(180, 60);
    run(s, 800);
    const old = seas.heightAt(180, 60);
    expect(old).toBeGreaterThan(young * 1.6);
    expect(old).toBeGreaterThan(0.6);
    blow(s, 1, 0, 0);
    run(s, 80);
    expect(seas.heightAt(180, 60)).toBeGreaterThan(old * 0.4);
    run(s, 2400);
    expect(seas.heightAt(180, 60)).toBeLessThan(old * 0.2);
  });

  it('roar on the windward shore of an island while its lee is calm', () => {
    const s = island();
    blow(s, 1, 0, 1);
    run(s, 900);
    const { seas } = s;
    expect(seas.surfAt(108, 128)).toBeGreaterThan(seas.surfAt(148, 128) * 2);
    expect(seas.heightAt(100, 128)).toBeGreaterThan(seas.heightAt(151, 128) * 1.5);
    // There the wind has come over land, here over the whole sea.
    expect(seas.fetchAt(156, 128)).toBeGreaterThan(0);
    expect(seas.fetchAt(80, 128)).toBe(-1);
    // They go where the wind goes.
    const out = { x: 0, y: 0 };
    expect(seas.swellAt(60, 60, out)).toBeGreaterThan(0.5);
    expect(out.x).toBeGreaterThan(Math.abs(out.y) * 3);
  });

  it('never stand higher than the water below them can bear', () => {
    const s = island();
    const { world } = s;
    blow(s, 1, 0, 1.2);
    run(s, 900);
    const { cells, high } = s.seas;
    for (const c of cells.list) expect(high[c]).toBeLessThanOrEqual(SEAS.most + 1e-6);
    // On a wide shoal they break long before they reach the land.
    const deep = high[s.seas.cellAt(60, 60)];
    for (let i = 0; i < world.size; i++) if (world.water[i] === WATER.ocean) world.height[i] = Math.max(world.height[i], SEA - 0.006);
    s.seas.init(s);
    run(s, 900);
    expect(high).not.toBe(s.seas.high);
    expect(s.seas.high[s.seas.cellAt(60, 60)]).toBeLessThan(deep * 0.8);
  });
});

describe('a gale', () => {
  it('pushes the sea over a low beach, on the side it comes from', () => {
    const s = island();
    const { world, waters } = s;
    blow(s, 1, 0, 1.5);
    run(s, 1200);
    expect(s.seas.surgeAt(108, 128)).toBeGreaterThan(s.seas.surgeAt(148, 128) + 0.0005);
    const wet = (x: number): number => {
      let n = 0;
      for (let y = 105; y < 151; y++) if (waters.depthAt(world.at(x, y)) > 0.0002) n++;
      return n;
    };
    expect(wet(111)).toBeGreaterThan(20);
    expect(wet(145)).toBe(0);
    blow(s, 1, 0, 0);
    run(s, 2400);
    expect(wet(112)).toBeLessThan(5);
  });

  it('keeps small boats in port sooner than large ones', () => {
    const s = island();
    const way = (kind: number, high: number): boolean => {
      Object.assign(s.seas, { heightAt: () => high });
      return dares(s, kind, 100, 128, 60, 128);
    };
    expect(way(BOAT.fisher, 0.1)).toBe(true);
    expect(way(BOAT.fisher, 1.3)).toBe(false);
    let last = -1;
    for (const kind of [BOAT.fisher, BOAT.warship]) {
      let most = 0;
      for (let high = 0.05; high < 3; high += 0.05) if (way(kind, high)) most = high;
      expect(most).toBeGreaterThan(last);
      last = most;
    }
  });
});
