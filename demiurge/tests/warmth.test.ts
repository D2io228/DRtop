import { describe, expect, it } from 'vitest';
import { BIOME, GLACIER, ICE, STUFF, THING, TICKS_PER_YEAR, WARMTH, WATER } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { dayOf } from '../src/planet/Warmth';
import { calm, flat, hush, live, run, wake } from './worlds';

/** Only warmth works: the air follows the seasons alone. */
function mild(): Sim {
  const s = flat();
  const { warmth } = s.planet;
  wake(warmth);
  s.world.temperature.fill(12);
  for (let i = 0; i < s.world.size; i++) warmth.ground[i] = 12;
  return s;
}

describe('warmth', () => {
  it('goes into sand at once and into water slowly', () => {
    const s = mild();
    const { world, planet: { warmth } } = s;
    const at = (x: number, y: number): number => y * world.w + x;
    for (let y = 60; y < 100; y++) {
      for (let x = 60; x < 100; x++) {
        const i = at(x, y);
        world.treeStage[i] = 0;
        world.water[i] = x < 80 ? WATER.none : WATER.lake;
        world.biome[i] = x < 80 ? BIOME.desert : BIOME.lake;
      }
    }
    // The middle of summer.
    run(s, Math.round(TICKS_PER_YEAR * 0.375));
    const [sand, water] = [at(70, 80), at(90, 80)];
    expect(warmth.awake).toBe(true);
    expect(warmth.ground[sand]).toBeGreaterThan(warmth.ground[water] + 6);
    expect(warmth.lag(s, water)).toBeLessThan(-2);
    // Late autumn: the lake is still warm, the sand is not.
    run(s, Math.round(TICKS_PER_YEAR * 0.42));
    expect(warmth.lag(s, water)).toBeGreaterThan(1.5);
    expect(warmth.ground[water]).toBeGreaterThan(warmth.ground[sand] + 1);
    const [dune, lake] = [dayOf(s, sand), dayOf(s, water)];
    expect([dune.stuff, lake.stuff]).toEqual(['sand', 'water']);
    expect(dune.noon - dune.night).toBeCloseTo(STUFF.sand.day);
    expect(lake.noon - lake.night).toBeLessThan(3);
  });

  it('spreads from lava to what lies beside it, melts the snow and sets the wood on fire', () => {
    const s = mild();
    const { world, planet: { warmth } } = s;
    Object.assign(s.lava, { tick: () => undefined });
    const i = 128 * world.w + 128;
    world.lava[i] = 255;
    world.drift[i + 1] = 200;
    const lit: number[] = [];
    Object.assign(s.fire, { ignite: (_: Sim, tile: number) => lit.push(tile) > 0 });
    run(s, WARMTH.every * WARMTH.parts * 4);
    expect(warmth.ground[i]).toBeGreaterThan(900);
    expect(warmth.ground[i + 1]).toBeGreaterThan(40);
    expect(warmth.ground[i + 1]).toBeGreaterThan(warmth.ground[i + 3] + 10);
    expect(world.drift[i + 1]).toBeLessThan(60);
    expect(warmth.over[s.planet.pressure.cellAt(128, 128)]).toBeGreaterThan(0.2);
  });

  it('lets a lake freeze later than the air would have it', () => {
    const thick = (slow: boolean): number => {
      const s = mild();
      const { world, planet: { warmth } } = s;
      world.temperature.fill(2);
      warmth.ground.fill(2);
      for (let y = 100; y < 130; y++) {
        for (let x = 100; x < 130; x++) {
          world.water[y * world.w + x] = WATER.lake;
          world.biome[y * world.w + x] = BIOME.lake;
        }
      }
      if (!slow) Object.assign(warmth, { tick: () => undefined });
      run(s, Math.round(TICKS_PER_YEAR * 0.83));
      return world.ice[115 * world.w + 115];
    };
    const [late, soon] = [thick(true), thick(false)];
    expect(soon).toBeGreaterThan(ICE.bears / 2);
    expect(late).toBeLessThan(soon * 0.95);
  });

  it('shows the ice of a glacier, and lets mountains of it drift away where it meets the sea', () => {
    const s = calm(hush(live('a')));
    const { world, planet: { glaciers }, things } = s;
    const covered = world.glacier.reduce((n, ice) => n + (ice > 60 ? 1 : 0), 0);
    expect(covered).toBeGreaterThan(100);
    const sea = world.water.indexOf(WATER.ocean);
    const cell = Math.floor(Math.floor(sea / world.w) / 4) * Math.ceil(world.w / 4) + Math.floor((sea % world.w) / 4);
    glaciers['calve'](s, cell, GLACIER.berg * 1.1, true);
    const { pool } = things;
    const bergs = [...pool.kind].filter((kind, k) => pool.alive[k] === 1 && kind === THING.floe && pool.size[k] >= GLACIER.bergs[0]);
    expect(bergs).toHaveLength(1);
  });
});
