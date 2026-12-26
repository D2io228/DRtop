import { describe, expect, it, vi } from 'vitest';
import { build, flat, live, meadow, run, town } from './worlds';
import { BUILDING, CROP, DRIFTS, RAIN, SHOWER, STAGE, TICKS_PER_YEAR, TREE, WEATHER } from '../src/engine/config';
import type { GameEvent } from '../src/engine/EventBus';
import type { Sim } from '../src/engine/Sim';
import { describeTile } from '../src/inspect/tile';
import { frostOf } from '../src/sim/Drifts';
import { densityOf, type Front } from '../src/sim/Fronts';
import { paceAt } from '../src/sim/Ground';
import { snowOn } from '../src/sim/Seasons';
import { prominence } from '../src/sim/Storms';
import { setTree } from '../src/sim/Trees';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

/** From now on the wind blows evenly to the east, and no front comes by itself. */
function eastward(s: Sim): Sim {
  Object.assign(s.wind, { x: 1, y: 0, strength: 0.5, tick: () => undefined });
  Object.assign(s.weather, { arrive: () => undefined });
  s.weather.init(s);
  return s;
}
const along = (s: Sim, f: Front): number => (f.x - s.world.w / 2) * f.cos + (f.y - s.world.h / 2) * f.sin;
const sum = (layer: Iterable<number>): number => {
  let n = 0;
  for (const v of layer) n += v;
  return n;
};
/** Everywhere the same climate. */
function climate(s: Sim, degrees: number, moisture = 0.6): void {
  s.world.temperature.fill(degrees);
  s.world.moisture.fill(moisture);
  s.weather.init(s);
}

describe('fronts', () => {
  it('are born over the windward edge and cross the whole map', () => {
    const s = live('crossing', { kind: 'grassland' });
    climate(s, 14);
    // The first one that is not a dry thunderstorm.
    let front: Front | undefined;
    for (let k = 0; k < TICKS_PER_YEAR * 12 && !front; k++) {
      s.step();
      front = s.weather.fronts.find((f) => f.age <= WEATHER.every && f.yields === 1);
    }
    if (!front) throw new Error('no front');
    const born = along(s, front);
    expect(born).toBeLessThan(-s.world.w / 2);
    let farthest = born;
    const visited = new Set<number>();
    for (let k = 0; k < TICKS_PER_YEAR * 1.5 && s.weather.fronts.includes(front); k++) {
      s.step();
      farthest = Math.max(farthest, along(s, front));
      for (let q = -4; q <= 4; q++) if (s.weather.rainAt(front.x, front.y + q * 5) > 0.2) visited.add(Math.floor((along(s, front) / s.world.w + 0.5) * 4));
    }
    expect(farthest).toBeGreaterThan(s.world.w / 2);
    // It has rained in every quarter of the way.
    expect([0, 1, 2, 3].every((quarter) => visited.has(quarter))).toBe(true);
    expect(s.weather.fronts).not.toContain(front);
  }, 30_000);

  it('are the same for the same seed', () => {
    const [a, b] = [live('twin fronts'), live('twin fronts')];
    for (const s of [a, b]) run(s, TICKS_PER_YEAR * 2);
    expect(a.weather.fronts).toEqual(b.weather.fronts);
    expect(a.weather.rain).toEqual(b.weather.rain);
    expect([a.world.wet, a.world.drift]).toEqual([b.world.wet, b.world.drift]);
    expect(a.rng.getState()).toEqual(b.rng.getState());
  }, 30_000);

  it('bend, thin out towards their edges and have holes', () => {
    const s = eastward(flat());
    climate(s, 14);
    const f = s.weather.call(s, 'rain', 128, 128);
    run(s, 60);
    expect(densityOf(f, f.depth * 1.01, 0)).toBe(0);
    expect(densityOf(f, 0, f.length * 1.01)).toBe(0);
    const inside: number[] = [];
    for (let y = -f.length * 0.5; y < f.length * 0.5; y += 3) for (let x = -f.depth * 0.4; x < f.depth * 0.4; x += 3) inside.push(densityOf(f, x, y));
    expect(Math.max(...inside)).toBeGreaterThan(0.85);
    expect(Math.min(...inside)).toBeLessThan(0.65);
    expect(sum(inside) / inside.length).toBeGreaterThan(0.4);
  });

  it('rain more where the land rises towards them, and hardly at all over deserts', () => {
    const s = eastward(flat());
    const { world } = s;
    const { w } = world;
    for (let i = 0; i < world.size; i++) {
      const y = Math.floor(i / w);
      // The north climbs in the middle of the map and falls again; the south is flat, and its far end a desert.
      if (y < 100) world.height[i] += Math.max(0, 0.3 - Math.abs((i % w) - 128) * 0.006);
    }
    climate(s, 14);
    for (let y = 160; y < 256; y++) world.moisture.fill(0.05, y * w, (y + 1) * w);
    s.weather.init(s);
    const got = { windward: 0, lee: 0, desert: 0, plain: 0 };
    s.weather.call(s, 'rain', 40, 128, { length: 200, depth: 40 });
    for (let k = 0; k < 220; k++) {
      s.step();
      for (let y = 20; y < 90; y += 5) {
        got.windward += s.weather.rainAt(104, y);
        got.lee += s.weather.rainAt(152, y);
      }
      for (let y = 172; y < 224; y += 4) got.desert += s.weather.rainAt(120, y);
      for (let y = 104; y < 156; y += 4) got.plain += s.weather.rainAt(120, y);
    }
    expect(got.windward).toBeGreaterThan(got.lee * 1.4);
    expect(got.desert).toBeLessThan(got.plain * 0.15);
  });

  it('dissolve when they are told to, and never come while the world is dry', () => {
    const s = eastward(flat());
    climate(s, 14);
    s.weather.call(s, 'rain', 128, 128);
    run(s, 60);
    expect(sum(s.weather.rain)).toBeGreaterThan(100);
    s.weather.clear();
    run(s, 100);
    expect(s.weather.fronts).toHaveLength(0);
    expect(sum(s.weather.rain) + sum(s.weather.cloud)).toBe(0);

    s.weather.dryness = 1;
    s.world.wet.fill(0);
    s.weather.call(s, 'rain', 128, 128);
    run(s, 60);
    expect(sum(s.weather.rain) + sum(s.world.wet)).toBe(0);

    const dry = live('no drop', { kind: 'grassland' });
    dry.weather.dryness = 1;
    run(dry, TICKS_PER_YEAR * 4);
    expect(dry.weather.fronts).toHaveLength(0);
    expect(sum(dry.world.wet) + sum(dry.world.drift)).toBe(0);
  }, 30_000);
});

describe('rain and snow', () => {
  it('wets fields and puts out the fires on its way', () => {
    const s = eastward(flat());
    climate(s, 22);
    const { world, fire } = s;
    const at = (x: number, y: number): number => y * world.w + x;
    for (let y = 118; y < 138; y++) for (let x = 60; x < 200; x++) world.crop[at(x, y)] = CROP.sown;
    s.weather.call(s, 'rain', 60, 128);
    run(s, 50);
    const burning: number[] = [];
    for (let y = 90; y < 166; y += 4) {
      const i = at(150, y);
      world.crop[i] = CROP.none;
      world.grass[i] = 255;
      world.wet[i] = 0;
      if (fire.ignite(s, i)) burning.push(i);
    }
    expect(burning.length).toBeGreaterThan(10);
    // The fires are kept alive until the rain is there: without it none of them ends.
    let wet = 0;
    for (let k = 0; k < 90; k++) {
      for (const i of burning) if (world.fire[i] !== 0 && world.fuel[i] < 200) world.fuel[i] = 200;
      s.step();
      wet = Math.max(wet, world.wet[at(150, 128)]);
    }
    expect(burning.filter((i) => world.fire[i] !== 0).length).toBeLessThan(burning.length * 0.35);
    expect(wet).toBeGreaterThan(60);
    expect(wet).toBeLessThanOrEqual(SHOWER.most);
    // Fields dry again like all other land.
    s.weather.clear();
    run(s, 80 + 60 * Math.ceil(SHOWER.most / RAIN.drying));
    expect(world.wet[at(150, 128)]).toBe(0);
  });

  it('falls as snow only where the air is cold, and holds walkers back there', () => {
    const s = eastward(flat());
    const { world, seasons } = s;
    // Cold in the north, warm in the south.
    for (let i = 0; i < world.size; i++) world.temperature[i] = Math.floor(i / world.w) < 128 ? -4 : 14;
    world.moisture.fill(0.6);
    s.weather.init(s);
    const mean = (layer: Uint8Array, y: number): number => sum(layer.subarray((y - 12) * world.w, (y + 12) * world.w)) / (24 * world.w);
    s.weather.call(s, 'rain', 128, 128, { length: 120 });
    run(s, 75);
    expect(mean(world.drift, 100)).toBeGreaterThan(20);
    expect(mean(world.drift, 150)).toBe(0);
    expect(mean(world.wet, 150)).toBeGreaterThan(5);
    expect(mean(world.wet, 100)).toBeLessThan(1);
    // The deepest of it.
    const i = world.drift.reduce((most, v, k) => (v > world.drift[most] ? k : most), 0);
    const pace = paceAt(world, i, 0);
    expect(seasons.airAt(world, i)).toBeLessThan(DRIFTS.below);
    for (let k = 0; k < world.size; k++) if (world.drift[k] > 0) expect(seasons.airAt(world, k)).toBeLessThan(DRIFTS.below + DRIFTS.sleet + DRIFTS.chill);
    // Whoever asks for snow sees it: ground, trees and roofs.
    expect(snowOn(world, i, -40)).toBeCloseTo(world.drift[i] / 255);
    world.drift[i] = 0;
    expect(snowOn(world, i, -40)).toBe(0);
    expect(pace).toBeLessThan(paceAt(world, i, 0));
    expect(pace).toBeGreaterThan(paceAt(world, i, 0) * 0.75);
    expect([frostOf(-3), frostOf(DRIFTS.below), frostOf(8)]).toEqual([1, 0.5, 0]);
  });

  it('leaves drifts that melt in the warmth and last in the cold', () => {
    const s = eastward(flat());
    const { world } = s;
    climate(s, 16);
    s.weather.call(s, 'snow', 128, 128);
    run(s, 50);
    const fallen = sum(world.drift);
    expect(Math.max(...world.drift)).toBeGreaterThan(150);
    s.weather.clear();
    run(s, 220);
    expect(sum(world.drift)).toBe(0);

    climate(s, -20);
    s.weather.call(s, 'rain', 128, 128);
    run(s, 50);
    s.weather.clear();
    run(s, 220);
    expect(sum(world.drift)).toBeGreaterThan(fallen * 0.4);
  });
});

describe('thunder', () => {
  it('looks for what stands out: towers, lone trees, hill tops', () => {
    const s = eastward(flat());
    const { world } = s;
    const { x, y } = meadow(s);
    const i = world.at(x, y);
    const bare = prominence(s, i);
    setTree(world, i, TREE.oak, STAGE.old);
    const alone = prominence(s, i);
    for (const d of [-1, 1]) setTree(world, i + d + world.w, TREE.oak, STAGE.old);
    const among = prominence(s, i);
    expect(alone).toBeGreaterThan(among);
    expect(among).toBeGreaterThan(bare);
    const c = town(s, 12, 100, 100);
    const tower = build(s, c, BUILDING.tower, 112, 96);
    expect(prominence(s, tower.y * world.w + tower.x)).toBeGreaterThan(alone);
    world.height[i - 60] += 0.09;
    expect(prominence(s, i - 60)).toBeGreaterThan(alone);
  });

  it('strikes high points out of the rain, and is told of once when it hits a town', () => {
    const s = eastward(flat());
    climate(s, 16);
    const { world } = s;
    const c = town(s, 20, 128, 110);
    for (let n = 0; n < 24; n++) build(s, c, BUILDING.tower, 104 + (n % 8) * 7, 92 + Math.floor(n / 8) * 17);
    const told: GameEvent[] = [];
    s.events.on('storm.hit', (e) => told.push(e));
    let high = 0;
    let all = 0;
    const front = s.weather.call(s, 'storm', 128, 128);
    for (let k = 0; k < 4000 && all < 30; k++) {
      // It stays where it is, so that there is enough of it.
      Object.assign(front, { x: 128, y: 128, water: 1 });
      const before = s.storms.strikes;
      s.step();
      if (s.storms.strikes === before) continue;
      all++;
      const i = world.scorch.findIndex((v, k) => v >= 200 && world.scorch[k] !== 0);
      if (i < 0) continue;
      if (world.building[i] !== 0) high++;
      world.scorch.fill(0);
    }
    expect(all).toBeGreaterThan(4);
    // The towers stand on one tile in a hundred of its land.
    expect(high / all).toBeGreaterThan(0.25);
    expect(told).toHaveLength(1);
    expect(told[0].data?.name).toBe(c.name);
    expect(s.chronicle.entries.some((e) => e.type === 'storm.hit')).toBe(true);
  });
});

describe('the Inspector', () => {
  it('says what falls and where it comes from', () => {
    const s = eastward(flat());
    climate(s, 14);
    const i = 128 * s.world.w + 128;
    const say = (label: string): string => {
      const row = describeTile(s, i).sections.flatMap(({ rows }) => rows).find((r) => r.label === label);
      return `${row?.value} ${row?.why}`;
    };
    expect(say('Weather')).toBe('Clear No front is near.');
    expect(say('Wind')).toContain('from the west');
    s.weather.call(s, 'rain', 60, 128);
    run(s, 40);
    expect(say('Weather')).toContain('on its way here from the west');
    let seen = '';
    for (let k = 0; k < 120; k++) {
      s.step();
      seen += say('Weather');
    }
    expect(seen).toMatch(/(Rain|Heavy rain), \d+ %/);
    s.weather.call(s, 'snow', 128, 128);
    run(s, 40);
    expect(say('Weather')).toMatch(/[Ss]now|flakes/);
    expect(say('Snow')).toContain('fresh snow');
  });
});
