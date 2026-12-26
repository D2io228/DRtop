import { describe, expect, it } from 'vitest';
import { live } from './worlds';
import { BIOME, FAIR, SNOWFALL, WATER } from '../src/engine/config';
import { FAIR_SIZES, FAIR_VARIANTS, shapeFairCloud, shapeFog, shapeShade, Tufts } from '../src/render/art/clouds';
import { hexToPixel } from '../src/render/Palette';
import { FogMap } from '../src/render/sky/FogMap';

const opaque = (pixels: Uint32Array): number => pixels.reduce((n, p) => n + (p >>> 24 === 255 ? 1 : 0), 0);

describe('clouds', () => {
  it('of a fair day are whole, in the colors of snow, and lit from the north-west', () => {
    const colors = new Set(SNOWFALL.map((hex) => hexToPixel(hex)));
    for (let size = 0; size < FAIR_SIZES.length; size++) {
      for (let variant = 0; variant < FAIR_VARIANTS; variant++) {
        const { w, h, pixels } = shapeFairCloud(size, variant);
        expect(opaque(pixels)).toBeGreaterThan(w * h * 0.3);
        for (const pixel of pixels) if (pixel !== 0) expect(colors.has(pixel)).toBe(true);
        // Nothing is cut off at the edge.
        for (let x = 0; x < w; x++) expect(pixels[x] + pixels[(h - 1) * w + x]).toBe(0);
        for (let y = 0; y < h; y++) expect(pixels[y * w] + pixels[y * w + w - 1]).toBe(0);
      }
    }
    const inks = Uint32Array.of(1, 2, 3, 4, 5);
    const one = new Tufts(21, 21);
    one.add(10, 10, 9, 0, inks);
    expect(one.pixels[6 * 21 + 6]).toBeGreaterThan(one.pixels[14 * 21 + 14]);
  });

  it('throw a soft shadow that is a little larger than they are', () => {
    const picture = shapeFairCloud(2, 1);
    const { w, h, pixels } = shapeShade(picture, FAIR.soft, hexToPixel('#172150'));
    expect([w, h]).toEqual([picture.w + FAIR.soft * 2, picture.h + FAIR.soft * 2]);
    const alphas = new Set(Array.from(pixels, (p) => p >>> 24));
    expect(alphas.has(255)).toBe(true);
    expect(alphas.size).toBeGreaterThan(8);
  });
});

describe('fog', () => {
  it('gathers over rivers, lakes and swamps of humid lands, never over the sea or the desert', () => {
    const s = live('fog');
    const { world } = s;
    const map = new FogMap();
    map.survey(s);
    /** Is a place at least as high as the land a stone's throw away on all four sides? */
    const isHigh = (x: number, y: number, r = 14): boolean =>
      [[-r, 0], [r, 0], [0, -r], [0, r]].every(([dx, dy]) => world.height[world.at(x, y)] >= (world.height[world.at(x + dx, y + dy)] ?? 1));
    const mean = { river: [0, 0], swamp: [0, 0], high: [0, 0], desert: [0, 0], sea: [0, 0] };
    for (let i = 0; i < world.size; i++) {
      const x = i % world.w;
      const y = Math.floor(i / world.w);
      const share = map.at(x + 0.5, y + 0.5);
      const air = s.seasons.airAt(world, i);
      const kind = world.water[i] === WATER.ocean ? 'sea' : world.biome[i] === BIOME.desert ? 'desert'
        : air < 0 || air > 20 || world.moisture[i] < 0.4 ? null
          : world.biome[i] === BIOME.swamp ? 'swamp' : world.riverDistance[i] < 1 ? 'river' : world.riverDistance[i] > 10 && isHigh(x, y) ? 'high' : null;
      if (!kind) continue;
      mean[kind][0] += share;
      mean[kind][1]++;
    }
    const of = ([sum, n]: number[]): number => sum / Math.max(1, n);
    expect(of(mean.river)).toBeGreaterThan(0.4);
    expect(of(mean.swamp)).toBeGreaterThan(0.4);
    expect(mean.high[1]).toBeGreaterThan(50);
    expect(of(mean.high)).toBeLessThan(of(mean.river) * 0.3);
    expect(of(mean.sea)).toBeLessThan(0.03);
    expect(of(mean.desert)).toBeLessThan(0.1);
  });

  it('lies in soft banks that fade out before their picture ends', () => {
    for (let variant = 0; variant < 6; variant++) {
      const { w, h, pixels } = shapeFog(variant, 4);
      for (let x = 0; x < w; x++) expect((pixels[x] >>> 24) + (pixels[(h - 1) * w + x] >>> 24)).toBe(0);
      expect(new Set(Array.from(pixels, (p) => p >>> 24)).size).toBeGreaterThan(3);
    }
  });
});
