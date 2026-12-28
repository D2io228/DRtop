import { describe, expect, it } from 'vitest';
import { SEA, TICKS_PER_YEAR, TIDE, WATER } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { describeTile } from '../src/inspect/tile';
import { tideAt, totalOf } from '../src/planet/Hydrosphere';
import { EARTH } from '../src/sim/Landslide';
import { worldStats } from '../src/world/WorldGen';
import { calm, live, run } from './worlds';

function years(s: Sim, n: number): void {
  for (let k = 0; k < n * 20; k++) {
    run(s, TICKS_PER_YEAR / 20);
    s.land.finish(s);
  }
}

const count = (s: Sim, kind: number): number => s.world.water.reduce((n, w) => n + (w === kind ? 1 : 0), 0);

/** Nothing of the sea stands above its own level, and no land beside it lies below. */
function tight(s: Sim): void {
  const { world } = s;
  while (s.planet.sea.moving) run(s, 4);
  s.land.finish(s);
  let odd = 0;
  for (let i = 0; i < world.size; i++) if (world.water[i] === WATER.ocean && world.height[i] >= SEA) odd++;
  expect(odd).toBe(0);
  expect(worldStats(world).brokenRivers).toBe(0);
}

describe('all the water there is', () => {
  it('turns to ice in the cold: the sea falls, its shelves lie bare, and the books balance', () => {
    const s = calm(live('a'));
    run(s, 1);
    const { sea, glaciers } = s.planet;
    const [ice, ocean] = [glaciers.volume, count(s, WATER.ocean)];
    s.climes.wish = -9;
    years(s, 7);
    expect(glaciers.volume).toBeGreaterThan(ice * 1.6);
    expect(sea.level).toBeLessThan(-0.003);
    expect(count(s, WATER.ocean)).toBeLessThan(ocean - 300);
    expect(Math.abs(totalOf(sea.books) / sea.total - 1)).toBeLessThan(0.01);
    tight(s);
    const i = s.world.water.indexOf(WATER.ocean);
    expect(JSON.stringify(describeTile(s, i))).toContain('lower');
  });

  it('comes back when it gets warm: ice melts, wells fail, small rivers run dry', () => {
    const s = calm(live('a'));
    run(s, 1);
    const { sea, glaciers } = s.planet;
    const [ice, ocean, rivers] = [glaciers.volume, count(s, WATER.ocean), count(s, WATER.river)];
    s.climes.wish = 9;
    years(s, 7);
    expect(glaciers.volume).toBeLessThan(ice * 0.5);
    expect(sea.level).toBeGreaterThan(0.003);
    expect(count(s, WATER.ocean)).toBeGreaterThan(ocean + 300);
    expect(count(s, WATER.river)).toBeLessThan(rivers * 0.95);
    expect(count(s, WATER.river)).toBeGreaterThan(rivers * 0.3);
    tight(s);
  });

  it('goes somewhere when land is put into the sea, and heaves a wave at once', () => {
    const s = calm(live('a'));
    run(s, 8);
    const { world } = s;
    let at = -1;
    for (let y = 20; y < world.h - 20 && at < 0; y += 4) {
      for (let x = 20; x < world.w - 20 && at < 0; x += 4) {
        let open = true;
        for (let dy = -14; dy <= 14 && open; dy += 7) for (let dx = -14; dx <= 14; dx += 7) if (world.water[(y + dy) * world.w + x + dx] !== WATER.ocean) open = false;
        if (open) at = y * world.w + x;
      }
    }
    expect(at).toBeGreaterThan(0);
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) s.land.shape(at + dy * world.w + dx, SEA + 0.02, EARTH.same);
    s.land.update(s, 16);
    run(s, 8);
    expect(s.waters.flow.count).toBeGreaterThan(40);
  });
});

describe('the tide', () => {
  it('is highest around the equinoxes, and runs over the lowest shores', () => {
    let [spring, summer] = [0, 0];
    for (let t = 0; t < TICKS_PER_YEAR * 4; t++) {
      const year = (t / TICKS_PER_YEAR) % 1;
      const high = tideAt(t);
      if (year < 0.12 || (year > 0.45 && year < 0.62)) spring = Math.max(spring, high);
      if (year > 0.3 && year < 0.42) summer = Math.max(summer, high);
    }
    expect(spring).toBeGreaterThan(TIDE.height * 0.8);
    expect(summer).toBeLessThan(spring);
  });
});
