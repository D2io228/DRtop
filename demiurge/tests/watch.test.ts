import { beforeAll, describe, expect, it, vi } from 'vitest';
import { findPlot } from '../src/civ/Layout';
import type { City } from '../src/civ/City';
import { planDike } from '../src/civ/Dikes';
import { BUILDING, FLOOD, GOOD } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { describeCity } from '../src/inspect/city';
import { waterSection } from '../src/inspect/water';
import { STAND } from '../src/world/Building';
import { shore } from './coast';
import { build, city, run } from './worlds';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

/** A town on a low coast, a few steps from the beach. */
function town(rise = 0.0005): { s: Sim; c: City } {
  const s = shore(rise);
  const c = city(s, 129, 128, 40);
  for (let k = 0; k < 9; k++) build(s, c, BUILDING.house, 123 + (k % 3) * 4, 116 + ((k / 3) | 0) * 6);
  c.stock[GOOD.grain] = 2000;
  run(s, 40);
  return { s, c };
}
const wave = (s: Sim, force: number): void => {
  s.greatWaves.rise(s, 84, 128, force, 'quake', Math.PI / 2);
  run(s, 800);
};
const text = (s: Sim, c: City): string => waterSection(s, c).flatMap(({ rows }) => rows.map((row) => `${row.label}: ${row.value} ${row.why ?? ''}`)).join('\n');

describe('a town that has seen the water', () => {
  let s: Sim;
  let c: City;
  let first = 0;
  beforeAll(() => {
    ({ s, c } = town());
    wave(s, 0.95);
    first = c.high?.lost ?? 0;
  }, 60000);

  it('remembers how high it was, and what it has cost', () => {
    expect(first).toBeGreaterThan(5);
    expect(c.high).toMatchObject({ times: 1, source: 'wave', fled: 0, before: -1 });
    expect((c.high!.mark - 0.4) * 220).toBeGreaterThan(3);
    expect(text(s, c)).toContain(`Lives lost: ${first}`);
  });

  it('loses fewer lives the next time, and its Inspector says why', () => {
    for (let n = 0; n < first; n++) s.cities.join(s, s.animals.spawn(s, 6, c.x + (n % 5) - 2, c.y + 3, 0), c);
    for (const i of c.members) s.animals.pool.age[i] = 20;
    const people = c.members.length;
    // Some years later. Hunger and age are not what this is about.
    s.tick += 1800;
    const told: string[] = [];
    s.events.on('water.watch', ({ data }) => void told.push(String(data?.name)));
    wave(s, 0.95);
    expect(people).toBeGreaterThan(25);
    expect(c.high!.times).toBe(2);
    expect(c.high!.before).toBe(first);
    expect(c.high!.lost).toBeLessThan(first * 0.5);
    expect(told).toEqual([c.name]);
    expect(text(s, c)).toContain(`The flood before took ${first}. This time the bells rang in time`);
    expect(describeCity(s, c).sections.some(({ label }) => label === 'The water')).toBe(true);
  });

  it('builds on higher ground from then on', () => {
    c.high!.mark = 0.409;
    let low = 0;
    for (let k = 0; k < 12; k++) {
      const plot = findPlot(s, c, BUILDING.house);
      if (plot && s.world.height[plot.y * s.world.w + plot.x] < 0.409) low++;
    }
    expect(low).toBeLessThan(3);
  });
});

describe('dikes', () => {
  it('are heaped up by builders, and keep the next flood out', () => {
    const wet = (diked: boolean): number => {
      const { s, c } = town(0.0003);
      const high = s.waterWatch.remember(s, c, 'sea', 0.4066);
      s.tick += 1200;
      if (diked) {
        planDike(s, c, high);
        const { dike } = high;
        expect(dike!.tiles.length).toBeGreaterThan(30);
        run(s, 300);
        // People have begun to carry earth. The rest of the years is left out.
        expect(dike!.tiles.some((i, k) => s.world.height[i] > dike!.ground[k] + 0.0005)).toBe(true);
        for (const i of dike!.tiles) s.land.lay(i, Math.max(s.world.height[i], dike!.crown));
        s.land.finish(s);
      }
      // For a quarter of a minute the sea stands as high at the coast as it once did.
      const houses = new Set<number>();
      for (let k = 0; k < 300; k++) {
        for (let y = 104; y < 150; y++) {
          const i = y * s.world.w + 120;
          const lacks = 0.4072 - s.world.height[i] - s.waters.depthAt(i);
          if (lacks > 0) s.waters.pour(s, i, lacks);
        }
        run(s, 1);
        for (const b of c.buildings) if (b.stand === STAND.whole && s.world.flood[b.y * s.world.w + b.x] >= FLOOD.wet) houses.add(b.id);
      }
      return houses.size;
    };
    const [open, behind] = [wet(false), wet(true)];
    expect(open).toBeGreaterThan(2);
    expect(behind).toBeLessThan(open * 0.4);
  });
});
