import { describe, expect, it } from 'vitest';
import { BIOME, BUILDING, LAVA, SEA, SPECIE, TICKS_PER_YEAR, VOLCANO, WATER, yearsToTicks } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { STATE } from '../src/sim/Creatures';
import { isIsland, MOOD_OF_FIRE, type Volcano } from '../src/sim/Volcanoes';
import { STAND } from '../src/world/Building';
import { coneOf } from '../src/powers/upheaval';
import { clearing, god } from './god';
import { build, city, flat, live, run } from './worlds';

/** Runs the world and lets the land follow. The game does that in slices of real time; here it has to be the same in every run. */
function pass(s: Sim, ticks: number): void {
  for (let k = 0; k < ticks; k++) {
    s.step();
    if (k % 40 === 0) s.land.finish(s);
  }
}

/** Until the volcano sleeps and all its lava is stone. */
function burnOut(s: Sim, v: Volcano): void {
  for (let k = 0; k < 40 && (v.mood !== MOOD_OF_FIRE.asleep || s.lava.tiles.length > 0 || s.volcanoes.hot); k++) pass(s, 100);
  s.land.finish(s);
}

const onLand = (s: Sim, r = 20): [number, number] => clearing(s, r, (i) => s.world.water[i] === WATER.none);
const inSea = (s: Sim, r = 16): [number, number] => clearing(s, r, (i) => s.world.isDeep(i));

describe('lava', () => {
  it('flows downhill, slower as it cools, and stops', () => {
    const s = flat();
    const { world, lava } = s;
    const [x, y] = onLand(s);
    // A slope down to the east.
    for (let dy = -12; dy <= 12; dy++) for (let dx = -16; dx <= 16; dx++) s.land.lay((y + dy) * world.w + x + dx, 0.75 - dx * 0.008);
    const start = y * world.w + x - 6;
    for (let k = 0; k < 40; k++) {
      lava.pour(s, start, 0.012, 1, 0);
      run(s, 2);
    }
    const mean = (): number => lava.tiles.reduce((sum, i) => sum + (i % world.w) * lava.amountAt(i), 0) / lava.tiles.reduce((sum, i) => sum + lava.amountAt(i), 0);
    expect(mean()).toBeGreaterThan(x - 5);
    let far = 0;
    const steps: number[] = [];
    for (let k = 0; k < 8; k++) {
      for (const i of lava.tiles) far = Math.max(far, i % world.w);
      steps.push(far);
      run(s, 60);
    }
    expect(steps[steps.length - 1]).toBeGreaterThan(x);
    // Most of the way is made while it is hot.
    expect(steps[2] - (x - 6)).toBeGreaterThan(steps[7] - steps[2]);
    run(s, 900);
    expect(lava.tiles).toHaveLength(0);
    // Uphill nothing has come far.
    let west = Infinity;
    for (let i = 0; i < world.size; i++) if (world.biomeOverride[i] === BIOME.basalt) west = Math.min(west, i % world.w);
    expect(west).toBeGreaterThan(x - 12);
  });

  it('cools to basalt that lies higher than the ground before, and weathers to good soil', () => {
    const s = flat();
    const { world, lava } = s;
    const [x, y] = onLand(s);
    const i = y * world.w + x;
    const before = world.height.slice();
    const soil = world.fertility[i];
    for (let k = 0; k < 10; k++) lava.pour(s, i, 0.01, 1, 0);
    expect(world.biome[i]).not.toBe(BIOME.basalt);
    pass(s, 1200);
    s.land.finish(s);
    expect(world.lava[i]).toBe(0);
    expect(world.biome[i]).toBe(BIOME.basalt);
    let [stone, raised] = [0, 0];
    for (let k = 0; k < world.size; k++) {
      if (world.biome[k] !== BIOME.basalt) continue;
      stone++;
      raised += world.height[k] - before[k];
    }
    // All of the lava has become ground.
    expect(stone).toBeGreaterThan(4);
    expect(raised).toBeCloseTo(0.1, 2);
    pass(s, TICKS_PER_YEAR);
    expect(world.biome[i]).toBe(BIOME.basalt);
    // Decades later.
    s.tick += yearsToTicks(LAVA.weather[1]);
    pass(s, TICKS_PER_YEAR);
    expect(world.biome[i]).not.toBe(BIOME.basalt);
    expect(world.fertility[i]).toBeGreaterThan(soil);
  });

  it('burns what stands in its way, and creatures run from it', () => {
    const s = flat();
    const { world, lava } = s;
    const { pool } = s.animals;
    const [x, y] = onLand(s);
    const c = city(s, x, y, 4);
    const house = build(s, c, BUILDING.house, x + 8, y);
    const sheep = Array.from({ length: 12 }, (_, k) => s.animals.spawn(s, SPECIE.sheep, x - 6 + (k % 4), y - 2 + Math.floor(k / 4), 0));
    const slow = s.animals.spawn(s, SPECIE.sheep, x - 9, y, 0);
    pool.x[slow] = x - 8.5;
    pool.y[slow] = y + 0.5;
    const at = [y * world.w + x - 9, y * world.w + x + 8];
    const from = sheep.map((i) => Math.hypot(pool.x[i] - (x - 8.5), pool.y[i] - y));
    for (let k = 0; k < 50; k++) {
      for (const i of at) lava.pour(s, i, 0.006, 1, 0);
      run(s, 2);
    }
    expect(pool.alive[slow] === 0 || pool.state[slow] === STATE.dead).toBe(true);
    expect(house.stand === STAND.ruin || world.buildings[house.id] !== house).toBe(true);
    const alive = sheep.filter((i) => pool.alive[i] !== 0 && pool.state[i] !== STATE.dead);
    expect(alive.length).toBeGreaterThan(6);
    const now = alive.reduce((sum, i) => sum + Math.hypot(pool.x[i] - (x - 8.5), pool.y[i] - y), 0) / alive.length;
    expect(now).toBeGreaterThan(from.reduce((sum, d) => sum + d, 0) / from.length + 1.5);
  });
});

describe('volcano', () => {
  it('rises where the god points, but not at the rim of the world and not beside another one', () => {
    const s = flat();
    const hand = god(s);
    const [x, y] = onLand(s, 24);
    hand.use('volcano', 8);
    hand.hover(3, 3);
    expect(s.volcanoes.possible(s.world, 3, 3, coneOf(8))).toBe(false);
    hand.stroke([[3, 3]]);
    expect(s.volcanoes.list).toHaveLength(0);
    const before = s.world.height[y * s.world.w + x];
    hand.stroke([[x + 0.5, y + 0.5]]);
    const [v] = s.volcanoes.list;
    expect(v.mood).toBe(MOOD_OF_FIRE.rising);
    expect(s.volcanoes.possible(s.world, x + v.radius * 1.3, y, coneOf(8))).toBe(false);
    pass(s, VOLCANO.rise * 20 + 5);
    expect(v.mood).toBe(MOOD_OF_FIRE.erupting);
    // The flank stands high over the plain; the crater is a bowl.
    const flank = s.world.height[y * s.world.w + Math.floor(x + v.crater * 1.5)];
    expect(flank).toBeGreaterThan(before + 0.12);
    expect(s.world.height[y * s.world.w + x]).toBeLessThan(flank + 0.06);
  });

  it('erupts: lava runs from the crater, bombs land outside of it, ash falls down the wind', () => {
    const s = flat();
    const { world, lava } = s;
    const [x, y] = onLand(s, 24);
    const v = s.volcanoes.call(s, x, y, coneOf(10)) as Volcano;
    let [most, reach, bombs] = [0, 0, 0];
    const fell: number[] = [];
    let flying: { x: number; y: number }[] = [];
    for (let k = 0; k < 1500 && v.mood !== MOOD_OF_FIRE.asleep; k++) {
      pass(s, 1);
      most = Math.max(most, lava.tiles.length);
      if (k % 20 === 0) for (const i of lava.tiles) reach = Math.max(reach, Math.hypot((i % world.w) - x, Math.floor(i / world.w) - y));
      const now = s.volcanoes.eruptions[0]?.bombs ?? [];
      bombs = Math.max(bombs, now.length);
      for (const b of flying) if (!now.includes(b as (typeof now)[number])) fell.push(Math.hypot(b.x - x, b.y - y));
      flying = [...now];
    }
    expect(most).toBeGreaterThan(120);
    expect(most).toBeLessThan(LAVA.tiles);
    expect(reach).toBeGreaterThan(v.radius * 0.8);
    expect(bombs).toBeGreaterThan(1);
    expect(fell.length).toBeGreaterThan(8);
    expect(fell.filter((d) => d > v.crater).length).toBeGreaterThan(fell.length * 0.8);
    let ash = 0;
    for (const value of world.ash) if (value > 0) ash++;
    expect(ash).toBeGreaterThan(60);
    burnOut(s, v);
    expect(lava.tiles).toHaveLength(0);
    // It sleeps for decades, and then it wakes again.
    expect((v.wakes - s.tick) / TICKS_PER_YEAR).toBeGreaterThan(VOLCANO.sleep[0] - 10);
    v.wakes = s.tick + 30;
    pass(s, 60);
    expect(v.eruptions).toBe(2);
    expect(v.mood).toBe(MOOD_OF_FIRE.erupting);
  });

  it('leaves an island in the sea: a landmass with a name', () => {
    const s = live('quakesea');
    const { world } = s;
    const [x, y] = inSea(s);
    const born: unknown[] = [];
    s.events.on('island.formed', ({ data }) => born.push(data?.name));
    const lands = new Set(world.landmass).size;
    const v = s.volcanoes.call(s, x, y, coneOf(5)) as Volcano;
    burnOut(s, v);
    const i = y * world.w + x;
    expect(world.height[i]).toBeGreaterThan(SEA);
    expect(world.water[i]).not.toBe(WATER.ocean);
    expect(isIsland(world, i)).toBe(true);
    const id = world.landmass[i];
    expect(id).toBeGreaterThan(0);
    expect(new Set(world.landmass).size).toBeGreaterThan(lands);
    let size = 0;
    let coast = 0;
    for (let k = 0; k < world.size; k++) {
      if (world.landmass[k] !== id) continue;
      size++;
      if (world.isDeep(k - 1) || world.isDeep(k + 1)) coast++;
      // Water all around it: nothing of it is far away.
      expect(Math.hypot((k % world.w) - x, Math.floor(k / world.w) - y)).toBeLessThan(v.radius * 3);
    }
    expect(size).toBeGreaterThan(200);
    expect(coast).toBeGreaterThan(10);
    expect(born).toEqual([v.island]);
    expect(v.island.length).toBeGreaterThan(2);
  });

  it('dims the sun with its ash, for some years', () => {
    const s = flat();
    const [x, y] = onLand(s, 24);
    const v = s.volcanoes.call(s, x, y, coneOf(10)) as Volcano;
    let coldest = 0;
    for (let k = 0; k < 22; k++) {
      pass(s, 100);
      coldest = Math.min(coldest, s.climes.offset);
    }
    expect(v.mood).toBe(MOOD_OF_FIRE.asleep);
    expect(coldest).toBeLessThan(-0.6);
    expect(coldest).toBeGreaterThan(-VOLCANO.coldest);
    s.tick += yearsToTicks(VOLCANO.coolYears);
    pass(s, 40);
    expect(s.climes.offset).toBeCloseTo(0);
  });

  it('is the same every time', () => {
    const once = (): string => {
      const s = flat();
      const [x, y] = onLand(s, 24);
      s.volcanoes.call(s, x, y, coneOf(4));
      pass(s, 500);
      return JSON.stringify([s.volcanoes.list[0], [...s.lava.tiles], s.lava.tiles.map((i) => s.lava.amountAt(i)), s.rng.float()]);
    };
    expect(once()).toBe(once());
  });
});
