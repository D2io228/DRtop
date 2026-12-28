import { describe, expect, it, vi } from 'vitest';
import { AIR, FIRE, HURRICANE, SEA, SQUALL, STAGE, TREE } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import type { Cyclone } from '../src/physics/Cyclones';
import { stormWind, holland } from '../src/physics/Holland';
import { setTree } from '../src/sim/Trees';
import { god } from './god';
import { flat, run } from './worlds';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

/** The wind of the world blows this way until the end of the test. */
export function blow(s: Sim, x: number, y: number, strength: number): void {
  Object.assign(s.wind, { x, y, strength, tick: () => undefined });
  s.air.tick(s);
}

/** A mountain chain from north to south, `x0`..`x1`, as high as mountains are. */
function ridge(s: Sim, x0: number, x1: number, high = 0.45): void {
  const { world } = s;
  const middle = (x0 + x1) / 2;
  for (let y = 0; y < world.h; y++) {
    for (let x = x0; x < x1; x++) world.height[y * world.w + x] += high * (1 - SEA) * (1 - Math.abs(x + 0.5 - middle) / (middle - x0));
  }
  s.air.init(s);
}

describe('the wind over the land', () => {
  it('leaves the lee of a mountain chain calm, and blows harder on its ridge', () => {
    const s = flat();
    ridge(s, 110, 134);
    blow(s, 1, 0, 0.6);
    const [before, top, behind, far] = [70, 122, 142, 200].map((x) => s.air.forceAt(x, 128));
    expect(top).toBeGreaterThan(before * 1.4);
    expect(behind).toBeLessThan(before * 0.5);
    expect(far).toBeGreaterThan(before * 0.85);
    // The other way round it is the other side that is sheltered.
    blow(s, -1, 0, 0.6);
    expect(s.air.forceAt(142, 128)).toBeGreaterThan(behind * 1.6);
    expect(s.air.forceAt(102, 128)).toBeLessThan(before * 0.5);
  });

  it('goes around a mountain and lets no air pile up', () => {
    const s = flat();
    const { world, air } = s;
    for (let y = 0; y < world.h; y++) {
      for (let x = 0; x < world.w; x++) world.height[y * world.w + x] += 0.4 * Math.max(0, 1 - Math.hypot(x - 128, y - 128) / 26);
    }
    air.init(s);
    blow(s, 1, 0, 0.5);
    let worst = 0;
    for (let c = 0; c < air.cols * air.rows; c++) worst = Math.max(worst, Math.abs(air.terrain.leak(c, false)), Math.abs(air.terrain.leak(c, true)));
    expect(worst).toBeLessThan(0.01);
    // It gives way to both sides in front of it, and closes again behind it.
    const [north, south, out] = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }];
    air.at(98, 112, north);
    air.at(98, 144, south);
    air.at(98, 128, out);
    expect(Math.abs(out.y)).toBeLessThan(0.01);
    expect(Math.sign(north.y)).toBe(-Math.sign(south.y));
    expect(Math.abs(north.y)).toBeGreaterThan(0.002);
  });

  it('is the sum of a wind from the west and one from the north', () => {
    const s = flat();
    ridge(s, 110, 134);
    const { terrain, cols } = s.air;
    const [cos, sin] = [Math.cos(0.7), Math.sin(0.7)];
    const c = 32 * cols + 29;
    // Straight against the slope it is squeezed the most, along it not at all.
    expect(terrain.ex[c]).toBeGreaterThan(1.05);
    expect(terrain.sy[c]).toBeCloseTo(1, 1);
    blow(s, cos, sin, 0.5);
    const [x, y] = [s.air.x[c], s.air.y[c]];
    const flow = [cos * terrain.ex[c] + sin * terrain.sx[c], cos * terrain.ey[c] + sin * terrain.sy[c]];
    expect(y / x).toBeCloseTo(flow[1] / flow[0], 4);
  });

  it('is slowed down by a wood, at its edge less than in its middle', () => {
    const s = flat();
    for (let y = 80; y < 176; y++) for (let x = 100; x < 160; x++) setTree(s.world, y * 256 + x, TREE.oak, STAGE.mature);
    s.air.init(s);
    blow(s, 1, 0, 0.8);
    const [open, edge, deep] = [60, 101, 130].map((x) => s.air.forceAt(x, 128));
    expect(deep).toBeLessThan(open * 0.7);
    expect(edge).toBeGreaterThan(deep * 1.1);
  });

  it('notices new mountains by itself, a little at a time', () => {
    const s = flat();
    blow(s, 1, 0, 0.6);
    const before = s.air.forceAt(146, 128);
    const { world } = s;
    for (let y = 90; y < 166; y++) for (let x = 120; x < 136; x++) world.height[y * world.w + x] += 0.3;
    s.scheduler.regionEdited({ x0: 120, y0: 90, x1: 136, y1: 166 });
    run(s, 4 * (AIR.rework.runs + 40));
    expect(s.air.terrain.busy).toBe(false);
    expect(s.air.forceAt(146, 128)).toBeLessThan(before * 0.5);
  });

  it('runs ahead of a thunderstorm before its rain is there', () => {
    const s = flat();
    blow(s, 1, 0, 0.35);
    s.weather.call(s, 'storm', 70, 128, { growing: 40 });
    let first = -1;
    let rain = -1;
    let most = 0;
    for (let k = 0; k < 200; k++) {
      s.step();
      const force = s.air.forceAt(190, 128);
      most = Math.max(most, force);
      if (first < 0 && force > 0.35 + SQUALL.force * 0.6) first = k;
      if (rain < 0 && s.weather.rainAt(190, 128) > 0.15) rain = k;
    }
    expect(first).toBeGreaterThan(0);
    expect(rain).toBeGreaterThan(first + 15);
    expect(most).toBeGreaterThan(0.8);
    expect(s.air.forceAt(20, 128)).toBeLessThan(0.45);
  });
});

describe('a great storm', () => {
  it('has a calm eye, a wall around it, and turns against the clock', () => {
    expect(holland(1)).toBeCloseTo(1, 6);
    expect(holland(0.2)).toBeLessThan(0.1);
    expect(holland(4)).toBeLessThan(0.7);
    const out = { x: 0.3, y: 0 };
    stormWind(0, 0, 12, 2, -1, 0, 0, out);
    expect(Math.hypot(out.x, out.y)).toBeLessThan(0.01);
    // East of the eye it blows north, and a little inward.
    Object.assign(out, { x: 0.3, y: 0 });
    stormWind(12, 0, 12, 2, -1, 0, 0, out);
    expect(Math.hypot(out.x, out.y)).toBeCloseTo(2, 1);
    expect(out.y).toBeLessThan(-1.8);
    expect(out.x).toBeLessThan(-0.5);
    // On the other half of the world it is the other way round.
    Object.assign(out, { x: 0.3, y: 0 });
    stormWind(12, 0, 12, 2, 1, 0, 0, out);
    expect(out.y).toBeGreaterThan(1.8);
    expect(out.x).toBeLessThan(-0.5);
    // Far away the wind of the world is back.
    Object.assign(out, { x: 0.3, y: 0 });
    expect(stormWind(12 * HURRICANE.reach, 0, 12, 2, -1, 0, 0, out)).toBe(1);
    expect(out).toEqual({ x: 0.3, y: 0 });
  });

  it('is stronger on the right of its way, and is felt on the map', () => {
    const s = flat();
    blow(s, 1, 0, 0.3);
    const storm = { id: 1, name: 'Ada', x: 100, y: 128, radius: 14, force: 1.8, spin: -1 } as Cyclone;
    // Only its wind: nothing feeds it, moves it or ends it.
    Object.assign(s.cyclones, { tick: () => undefined });
    s.cyclones.list.push(storm);
    for (let k = 0; k < 60; k++) {
      storm.x += 0.4;
      s.step();
    }
    const { x, y } = storm;
    // It goes east: south of it both add up.
    expect(s.air.forceAt(x, y + 14)).toBeGreaterThan(s.air.forceAt(x, y - 14) * 1.1);
    expect(s.air.forceAt(x, y)).toBeLessThan(0.6);
    expect(s.air.peak).toBeGreaterThan(1.6);
    s.cyclones.list.length = 0;
    run(s, 8);
    expect(s.air.peak).toBeLessThan(0.5);
  });
});

describe('fire and wind', () => {
  it('a large fire draws the air in from all sides', () => {
    const s = flat();
    blow(s, 1, 0, 0);
    for (let y = 118; y < 138; y++) for (let x = 118; x < 138; x++) s.world.fire[y * 256 + x] = 255;
    for (let y = 118; y < 138; y++) for (let x = 118; x < 138; x++) s.fire.tiles.push(y * 256 + x);
    for (let k = 0; k < 2; k++) s.air.tick(s);
    const out = { x: 0, y: 0 };
    expect(s.air.at(110, 128, out)).toBeGreaterThan(0.15);
    expect(out.x).toBeGreaterThan(0.1);
    s.air.at(146, 128, out);
    expect(out.x).toBeLessThan(-0.1);
    expect(s.air.at(128, 128, out)).toBeLessThan(0.1);
    s.air.at(200, 128, out);
    expect(Math.hypot(out.x, out.y)).toBeLessThan(0.05);
    expect(FIRE.every).toBeGreaterThan(0);
  });
});

describe('the power over the wind', () => {
  it('sends it along the line of the hand, the longer the harder', () => {
    const s = flat();
    const g = god(s);
    g.use('wind');
    g.stroke([[100, 100], [100, 110], [100, 118]]);
    run(s, 160);
    expect(s.wind.y).toBeGreaterThan(0.9);
    const gentle = s.wind.strength;
    g.stroke([[100, 100], [80, 100], [60, 100]]);
    run(s, 160);
    expect(s.wind.x).toBeLessThan(-0.9);
    expect(s.wind.strength).toBeGreaterThan(gentle + 0.2);
    // A click lets it fall asleep.
    g.stroke([[100, 100]]);
    run(s, 160);
    expect(s.wind.strength).toBeLessThan(0.15);
    expect(g.labels).toHaveLength(3);
  });
});
