import { describe, expect, it, vi } from 'vitest';
import { BIOME, MAP_GROUPS, MAP_MODE_IDS, PLOT, ROCK, SCALES, STAGE, type ScaleId } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { firmnessAt } from '../src/planet/Firmness';
import { hazardsAt, PERILS, type Peril } from '../src/planet/Hazards';
import { PLANET_MODES, planetColor } from '../src/render/PlanetMaps';
import type { Camera } from '../src/render/Camera';
import { flat, live, run, still } from './worlds';

vi.mock('../src/render/icons', () => ({ iconUrl: () => '', iconUrls: () => [] }));

const risk = (s: Sim, i: number): Record<Peril, number> & { any: number } => {
  const out = new Float32Array(PERILS.length);
  const any = hazardsAt(s, i, out);
  return { ...(Object.fromEntries(PERILS.map((p, k) => [p, out[k]])) as Record<Peril, number>), any };
};

describe('maps of the planet', () => {
  it('has every map in the menu once, in the order of the keys', () => {
    expect(MAP_GROUPS.flatMap(({ modes }) => [...modes])).toEqual([...MAP_MODE_IDS]);
  });

  it('gives every tile of a living world a color, from values that fit the scale', () => {
    const s = live('eden 1', { size: 256 });
    run(s, 40);
    for (const mode of PLANET_MODES) {
      const seen = new Set<number>();
      let beyond = 0;
      let n = 0;
      for (let i = 0; i < s.world.size; i += 41) {
        const color = planetColor(mode, s, s.world, i, (id: ScaleId, v: number) => {
          expect(Number.isFinite(v), `${mode} at ${i}`).toBe(true);
          const stops = SCALES[id];
          if (v < stops[0][0] || v > stops[stops.length - 1][0]) beyond++;
          return 1 + Math.round(v * 50);
        });
        expect(Number.isFinite(color)).toBe(true);
        seen.add(color);
        n++;
      }
      if (mode !== 'wear') expect(seen.size, mode).toBeGreaterThan(3);
      expect(beyond / n, mode).toBeLessThan(0.05);
    }
  });
});

describe('perils', () => {
  it('see quakes at tight seams, fire in dry woods and none of it in a quiet meadow', () => {
    const s = flat();
    const { crust } = s.planet;
    crust.tension.fill(0);
    const [x, y] = [100, 100];
    const i = y * s.world.w + x;
    const calmly = risk(s, i);
    expect(calmly).toMatchObject({ quake: 0, eruption: 0, flood: 0, sea: 0, slide: 0 });
    const c = crust.cellAt(x, y);
    crust.tension[c] = 0.2;
    const loose = risk(s, i).quake;
    crust.tension[c] = 0.95;
    const tight = risk(s, i).quake;
    expect(tight).toBeGreaterThan(loose + 0.2);
    expect(risk(s, i + PLOT * 2).quake).toBeLessThan(tight);
    expect(risk(s, i + PLOT * 6).quake).toBe(0);
    s.world.treeStage[i] = STAGE.mature;
    expect(risk(s, i).fire).toBeGreaterThan(calmly.fire);
    expect(risk(s, i).any).toBeLessThanOrEqual(1);
  });
});

describe('firm ground', () => {
  it('is rock, not wet silt; frost and roots help', () => {
    const { world } = flat();
    const i = 90 * world.w + 90;
    world.rock[i] = ROCK.silt;
    world.soak[i] = 0;
    const dry = firmnessAt(world, i);
    world.soak[i] = 255;
    const wet = firmnessAt(world, i);
    expect(wet).toBeLessThan(dry - 0.2);
    world.temperature[i] = -12;
    expect(firmnessAt(world, i)).toBeGreaterThan(wet + 0.2);
    world.temperature[i] = 12;
    world.treeStage[i] = STAGE.mature;
    expect(firmnessAt(world, i)).toBeGreaterThan(wet);
    world.treeStage[i] = 0;
    world.biome[i] = BIOME.mountains;
    world.rock[i] = ROCK.granite;
    world.soak[i] = 0;
    expect(firmnessAt(world, i)).toBeGreaterThan(0.85);
  });
});

describe('the cut through the world', () => {
  it('has air above, then ground, rock and mantle, and names them', async () => {
    vi.stubGlobal('ImageData', class {
      readonly data: Uint8ClampedArray;
      constructor(readonly width: number, readonly height: number) {
        this.data = new Uint8ClampedArray(width * height * 4);
      }
    });
    const { CrossSection } = await import('../src/render/CrossSection');
    const s = still(live('eden 1', { size: 256 }));
    const cut = new CrossSection();
    let shown = 0;
    const canvas = { clientWidth: 600, width: 0, height: 0, getContext: () => ({ putImageData: () => shown++ }) };
    cut.attach(canvas as unknown as HTMLCanvasElement);
    const camera = { x: 128, y: 128, tilesWide: () => 256, screenX: (x: number) => x } as unknown as Camera;
    cut.draw(s, camera, 16, false);
    expect(shown).toBe(1);
    // Nothing has moved: the same picture stays for a while.
    cut.draw(s, camera, 16, false);
    expect(shown).toBe(1);
    const kinds = new Set<string>();
    for (let u = 0.01; u < 1; u += 0.02) {
      expect(cut.describe(u, 0.01)).toMatch(/^Air/);
      expect(cut.describe(u, 0.995)).toMatch(/^(Mantle|Basalt|Magma)/);
      for (let v = 0; v < 1; v += 0.02) {
        const text = cut.describe(u, v);
        expect(text).not.toMatch(/undefined|NaN|[{}]/);
        kinds.add(text.split(',')[0]);
      }
    }
    expect(kinds.size).toBeGreaterThan(6);
    expect(cut.xAt(0.5)).toBeCloseTo(128, 0);

    // Below a volcano there is a chamber, and it is called by its name.
    const v = s.volcanoes.call(s, 120, 128, 12);
    expect(v).not.toBeNull();
    run(s, 400);
    for (let k = 0; k < 40; k++) cut.draw(s, camera, 16, true);
    const below = Array.from({ length: 50 }, (_, k) => cut.describe(120 / 256, k / 50));
    expect(below).toContain(`Magma below ${v?.name}`);
  });
});
