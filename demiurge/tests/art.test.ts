import { describe, expect, it } from 'vitest';
import { BASE_COLORS, HIGHLIGHT, INK, type RampId } from '../src/engine/config';
import { bakeAscii } from '../src/render/ascii';
import { ICONS, ICON_SIZE } from '../src/render/icons';
import { hexToOklch, hexToPixel, oklchToHex, ramp } from '../src/render/Palette';

const RAMPS = Object.keys(BASE_COLORS) as RampId[];

describe('Palette', () => {
  it('converts to OKLCH and back without loss', () => {
    expect(hexToOklch('#ff0000').l).toBeCloseTo(0.628, 3);
    expect(hexToOklch('#ff0000').h).toBeCloseTo(29.2, 1);
    for (const hex of Object.values(BASE_COLORS)) expect(oklchToHex(hexToOklch(hex))).toBe(hex);
  });

  it.each(RAMPS)('%s: gets lighter step by step, between ink and highlight', (id) => {
    const light = ramp(id).hex.map((hex) => hexToOklch(hex).l);
    for (let i = 1; i < light.length; i++) expect(light[i]).toBeGreaterThanOrEqual(light[i - 1] - 0.004);
    expect(light[0]).toBeGreaterThanOrEqual(hexToOklch(INK).l - 0.004);
    expect(light[4]).toBeLessThanOrEqual(hexToOklch(HIGHLIGHT).l + 0.004);
    expect(ramp(id).hex[2]).toBe(BASE_COLORS[id]);
  });

  it('shifts shadows toward blue and highlights toward yellow', () => {
    const [shadow, , base, , light] = ramp('grassland').hex.map((hex) => hexToOklch(hex).h);
    expect(shadow - base).toBeCloseTo(14, 0);
    expect(base - light).toBeCloseTo(10, 0);
  });

  it('packs pixels for little-endian ImageData', () => {
    expect(hexToPixel('#123456')).toBe(0xff563412);
  });
});

describe('ASCII art', () => {
  it('adds an outline in the darkest step of the neighboring ramp, without diagonals', () => {
    const { w, h, pixels } = bakeAscii({ primary: 'gold', rows: ['3'] }, 1);
    const rim = ramp('gold').pixels[0];
    expect([w, h]).toEqual([3, 3]);
    expect([...pixels]).toEqual([0, rim, 0, rim, ramp('gold').pixels[2], rim, 0, rim, 0]);
  });

  it('rejects broken art', () => {
    expect(() => bakeAscii({ primary: 'gold', rows: ['33', '3'] }, 0)).toThrow(/row 1/);
    expect(() => bakeAscii({ primary: 'gold', rows: ['A'] }, 0)).toThrow(/without a ramp/);
  });

  it.each(Object.entries(ICONS))('icon %s is 16×16 and bakes', (_, frame) => {
    expect(frame.rows).toHaveLength(ICON_SIZE);
    expect(bakeAscii(frame, 0).w).toBe(ICON_SIZE);
  });
});
