import { describe, expect, it } from 'vitest';
import { CLIMATE, METERS_TOP, WATER, WHIRLPOOL } from '../src/engine/config';
import { streamAt } from '../src/planet/Whirlpools';
import { landHeight } from '../src/world/World';
import { calm, live, run } from './worlds';

describe('the great currents', () => {
  const s = calm(live('eden 1'));
  const { world, kit: { climate } } = s;
  const { currents } = climate;

  it('run in closed circles: what flows into a cell flows out of it', () => {
    const { x, y, wide } = currents;
    let worst = 0;
    let fastest = 0;
    for (let c = wide * 2; c < x.length - wide * 2; c++) {
      const [cx] = [c % wide];
      if (cx < 2 || cx > wide - 3) continue;
      if (![c, c - 1, c + 1, c - wide, c + wide].every((n) => currents.isOpen(n))) continue;
      const fast = Math.hypot(x[c], y[c]);
      fastest = Math.max(fastest, fast);
      if (fast < 1.4) worst = Math.max(worst, Math.abs(x[c + 1] - x[c - 1] + y[c + wide] - y[c - wide]) / 2);
    }
    expect(fastest).toBeGreaterThan(0.4);
    expect(worst).toBeLessThan(0.35);
  });

  it('make coasts warmer or colder than others of the same latitude', () => {
    let [warm, cold] = [0, 0];
    for (let i = 0; i < world.size; i++) {
      if (world.water[i] === WATER.ocean) continue;
      const heat = currents.heatAt((i % world.w) + 0.5, ((i / world.w) | 0) + 0.5);
      warm = Math.max(warm, heat);
      cold = Math.min(cold, heat);
      const lat = Math.abs((((i / world.w) | 0) + 0.5) / world.h - 0.5) * 2;
      const plain = CLIMATE.equator + (CLIMATE.poles - CLIMATE.equator) * lat + world.params.temperature + climate.warmth[i] - ((Math.max(0, landHeight(world.height[i])) * METERS_TOP) / 1000) * CLIMATE.lapsePerKm;
      if (Math.abs(heat) > 2) expect(Math.sign(climate.temperatureAt(i) - plain)).toBe(Math.sign(heat));
    }
    expect(warm).toBeGreaterThan(2);
    expect(cold).toBeLessThan(-2);
  });

  it('turn in whirlpools where they meet in a narrow sea, and carry what floats into them', () => {
    let whirls = 0;
    for (const seed of ['eden 1', 'a', 'd', 'isles']) {
      const t = calm(live(seed));
      let open = 0;
      for (let k = 0; k < 60; k++) {
        run(t, 10);
        for (const whirl of t.planet.whirlpools.list) open = Math.max(open, whirl.force);
      }
      const { list } = t.planet.whirlpools;
      expect(list.length).toBeLessThanOrEqual(WHIRLPOOL.most);
      whirls += list.length;
      for (const whirl of list) {
        whirl.force = 1;
        const out = { x: 0, y: 0 };
        const [x, y] = [whirl.x + whirl.radius * 0.5, whirl.y];
        streamAt(t, x, y, out);
        expect(Math.hypot(out.x, out.y)).toBeGreaterThan(0.6);
      }
      if (list.length > 0) expect(open).toBeGreaterThan(0);
    }
    expect(whirls).toBeGreaterThan(0);
  });
});
