import { describe, expect, it } from 'vitest';
import { BIOME, PRESET_IDS, SEA, WATER, type PresetId } from '../src/engine/config';
import { parseSeed } from '../src/engine/Seed';
import { defaultParams } from '../src/engine/WorldFlow';
import type { WorldParams } from '../src/world/World';
import { WorldGen, worldStats } from '../src/world/WorldGen';

function params(seed: string, change: Partial<WorldParams> = {}): WorldParams {
  const parsed = parseSeed(seed);
  if (!parsed) throw new Error('bad seed');
  return { ...defaultParams(parsed), size: 256, ...change };
}
const build = (p: WorldParams, preview = false) => new WorldGen(p, preview).finish().world;

describe('World generation', () => {
  it.each(PRESET_IDS.flatMap((preset) => ['1', 'velmora', '90210'].map((seed) => [preset, seed] as const)))(
    '%s / seed %s: rivers reach water, no specks of land or lake',
    (preset: PresetId, seed) => {
      const world = build(params(seed, { preset }));
      const stats = worldStats(world);
      expect(stats.brokenRivers).toBe(0);
      expect(stats.specks).toBe(0);
      expect(stats.rivers).toBeGreaterThan(3);
      expect(stats.land).toBeGreaterThan(0.12);
      expect(stats.land).toBeLessThan(0.6);
      // The frame of the map is always open sea.
      for (let k = 0; k < world.w; k++) expect(world.water[k]).toBe(WATER.ocean);
    },
  );

  it('gives the same world for the same seed, however the work is sliced', () => {
    const whole = build(params('same'));
    const sliced = new WorldGen(params('same'));
    while (!sliced.advance(0.2));
    const other = sliced.kit?.world;
    expect(other?.name).toBe(whole.name);
    expect(other?.height).toEqual(whole.height);
    expect(other?.biome).toEqual(whole.biome);
    expect(other?.treeSpecies).toEqual(whole.treeSpecies);
    expect(other?.founders).toEqual(whole.founders);
    expect(build(params('other')).height).not.toEqual(whole.height);
  });

  it('shows the same land in the 128² preview', () => {
    const large = build(params('shape'));
    const small = build(params('shape', { size: 128 }), true);
    let same = 0;
    for (let y = 0; y < 128; y++) {
      for (let x = 0; x < 128; x++) {
        const land = small.height[y * 128 + x] >= SEA;
        if (land === large.height[y * 2 * 256 + x * 2] >= SEA) same++;
      }
    }
    expect(same / (128 * 128)).toBeGreaterThan(0.95);
  });

  it('keeps sliders monotonic: more sea, more warmth, more rain', () => {
    const land = (seaLevel: number) => worldStats(build(params('s', { seaLevel, size: 128 }), true)).land;
    expect(land(0.8)).toBeLessThan(land(0));
    expect(land(0)).toBeLessThan(land(-0.8));
    const share = (change: Partial<WorldParams>, biome: number) =>
      build(params('s', { ...change, size: 128 }), true).biome.filter((b) => b === biome).length;
    expect(share({ temperature: 10 }, BIOME.snow)).toBeLessThan(share({ temperature: -10 }, BIOME.snow));
    expect(share({ moisture: 1 }, BIOME.desert)).toBeLessThan(share({ moisture: -1 }, BIOME.desert));
  });

  it('builds the blank worlds', () => {
    const ocean = build(params('b', { kind: 'ocean' }));
    expect(ocean.water.every((v) => v === WATER.ocean)).toBe(true);
    const plain = build(params('b', { kind: 'grassland' }));
    const middle = plain.index(128, 128);
    expect(plain.biome[middle]).toBe(BIOME.grassland);
    expect(plain.biome.some((b) => b === BIOME.forest || b === BIOME.desert)).toBe(false);
    expect(plain.grass[middle]).toBeGreaterThan(150);
    expect(plain.riverTiles).toBe(0);
    expect(plain.treeCount).toBe(0);
    expect(plain.founders).toHaveLength(0);
  });
});
