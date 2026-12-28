import { describe, expect, it } from 'vitest';
import { BIOME, CROP, DUST, PRESSURE, TICKS_PER_YEAR } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { calm, flat, hush, live, run } from './worlds';

/** The air alone: nothing comes over the edge, but highs, lows and winds work. */
function airy(seed = 'meadow'): Sim {
  const s = calm(hush(live(seed, { kind: 'grassland' })));
  Object.assign(s.planet.pressure, { births: () => undefined });
  return s;
}

function blow(s: Sim, strength: number): void {
  Object.assign(s.wind, { tick: () => undefined, x: 1, y: 0, strength });
}

describe('the great air', () => {
  it('goes around a low and into it, and around a high the other way', () => {
    const s = airy();
    const { pressure } = s.planet;
    const [x, y] = [128, 128];
    for (const force of [22, -22]) {
      pressure.highs.length = 0;
      pressure.highs.push({ x, y, radius: 60, force, age: 300, life: 3000 });
      run(s, 40);
      const c = pressure.cellAt(x + 36, y);
      // East of it: down around a high, up around a low.
      expect(Math.sign(pressure.y[c])).toBe(Math.sign(force));
      // Out of a high, into a low.
      const out = pressure.x[c] - pressure.x[pressure.cellAt(x - 36, y)];
      expect(Math.sign(out)).toBe(Math.sign(force));
      expect(pressure.at(x, y)).toBeCloseTo(PRESSURE.mean + pressure.field[pressure.cellAt(x, y)], 3);
      expect(Math.sign(pressure.at(x, y) - pressure.at(x + 110, y))).toBe(Math.sign(force));
    }
  });

  it('clears the sky below a high, and brings another air behind a front', () => {
    const rainOf = (high: boolean): { rain: number; mass: number } => {
      const s = airy();
      if (high) s.planet.pressure.highs.push({ x: 128, y: 128, radius: 90, force: 24, age: 2000, life: 4000 });
      run(s, 20);
      const front = Object.assign(s.weather.call(s, 'rain', 118, 128, {}), { mass: 5 });
      let rain = 0;
      for (let k = 0; k < 30; k++) {
        run(s, 10);
        for (const cell of s.weather.rain) rain += cell;
      }
      const { mass } = s.planet.pressure;
      return { rain, mass: Math.max(...mass.map(Math.abs)) / Math.max(1, Math.abs(front.mass)) };
    };
    const [open, below] = [rainOf(false), rainOf(true)];
    expect(below.rain).toBeLessThan(open.rain * 0.6);
    expect(open.mass).toBeGreaterThan(0.2);
  });

  it('is cooler in summer under trees than in town', () => {
    const s = airy();
    const { pressure } = s.planet;
    Object.assign(pressure, { count: () => undefined });
    pressure.woods.fill(0);
    pressure.town.fill(0);
    pressure.woods[5] = 1;
    pressure.town[6] = 1;
    // The middle of summer.
    run(s, Math.round(TICKS_PER_YEAR * 0.375));
    const { local } = s.seasons;
    expect(s.seasons.swing).toBeGreaterThan(4);
    expect(local[5]).toBeLessThan(local[7] - 1);
    expect(local[6]).toBeGreaterThan(local[7] + 2);
  });

  it('lifts dust from a desert, carries it with the wind over the fields, and lets it fall in a calm', () => {
    const s = airy();
    const { world, planet: { pressure, dust } } = s;
    for (let y = 80; y < 170; y++) {
      for (let x = 40; x < 110; x++) {
        const i = y * world.w + x;
        world.biome[i] = BIOME.desert;
        world.treeStage[i] = 0;
      }
    }
    for (let y = 100; y < 150; y++) for (let x = 116; x < 130; x++) world.crop[y * world.w + x] = CROP.sown;
    for (let row = 0; row < pressure.rows; row++) pressure['count'](world, row);
    blow(s, 0.3);
    run(s, 200);
    expect(dust.any).toBe(false);
    const began: string[] = [];
    s.events.on('dust.began', () => began.push('dust'));
    blow(s, 1);
    run(s, 260);
    expect(began).toHaveLength(1);
    expect(dust.at(120, 125)).toBeGreaterThan(DUST.storm / 2);
    expect(dust.at(120, 125)).toBeGreaterThan(dust.at(30, 125) + 0.2);
    expect(dust.pace(100, 125)).toBeLessThan(0.9);
    expect(world.crop.reduce((n, crop) => n + (crop === CROP.tilled ? 1 : 0), 0)).toBeGreaterThan(3);
    blow(s, 0.1);
    run(s, 500);
    expect(dust.any).toBe(false);
    expect(dust.storm).toBeNull();
  });

  it('gathers fog on damp ground below a high, and a wind takes it away', () => {
    const s = airy();
    const { world, planet: { pressure, mist } } = s;
    world.moisture.fill(0.8);
    world.temperature.fill(6);
    blow(s, 0.02);
    pressure.highs.push({ x: 128, y: 128, radius: 100, force: 24, age: 45_000, life: 90_000 });
    run(s, 560);
    let most = 0;
    for (const share of mist.share) most = Math.max(most, share);
    expect(most).toBeGreaterThan(0.3);
    blow(s, 0.9);
    run(s, 900);
    expect(Math.max(...mist.share)).toBeLessThan(0.05);
  });

  it('beats down fields with hail, and roofs only with large stones', () => {
    const fallen = (size: number): number => {
      const s = flat();
      const { world, planet: { hail } } = s;
      for (let i = 0; i < world.size; i++) if (world.water[i] === 0) world.crop[i] = CROP.sown;
      const front = s.weather.call(s, 'storm', 128, 128, {});
      const shower = hail.begin(s, front, 0, size);
      for (let k = 0; k < 12; k++) {
        s.tick += 10;
        hail['fall'](s, shower);
      }
      return shower.crops;
    };
    expect(fallen(0.7)).toBe(0);
    expect(fallen(2)).toBeGreaterThan(5);
    expect(fallen(5)).toBeGreaterThan(fallen(1.4));
  });

  it('gathers charge over warm land, and a bolt takes some of it away', () => {
    const chargeOf = (degrees: number): number => {
      const s = flat();
      s.world.temperature.fill(degrees);
      const front = s.weather.call(s, 'storm', 128, 128, {});
      Object.assign(s.storms, { hit: () => undefined });
      run(s, 120);
      return front.charge;
    };
    expect(chargeOf(24)).toBeGreaterThan(chargeOf(-5) * 1.5);
    const s = flat();
    const front = s.weather.call(s, 'storm', 128, 128, {});
    front.charge = 1;
    s.storms['hit'](s, front, 128 * s.world.w + 128);
    expect(front.charge).toBeLessThan(0.8);
  });
});
