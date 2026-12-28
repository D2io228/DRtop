import { describe, expect, it } from 'vitest';
import { BODY, KIND_COUNT, SPECIE, SPECIES, TICKS_PER_SECOND, TICKS_PER_YEAR } from '../src/engine/config';
import { EcoTest, judge } from '../src/engine/EcoTest';
import type { Sim } from '../src/engine/Sim';
import { ACTION, Creatures, FLAG, NONE, STATE } from '../src/sim/Creatures';
import { bears } from '../src/physics/Ice';
import { lineIsFree, passable } from '../src/sim/Ground';
import { SWIMS } from '../src/sim/Kinds';
import { SpatialHash } from '../src/sim/SpatialHash';
import { strike } from '../src/sim/Strike';
import { live, run } from './worlds';

const meadow = (): Sim => live('meadow', { kind: 'grassland' });
const put = (sim: Sim, species: number, dx = 0, dy = 0, group = 0): number =>
  sim.animals.spawn(sim, species, sim.world.w / 2 + dx, sim.world.h / 2 + dy, group);

describe('creature pool', () => {
  it('never resolves a handle to the animal that took over the slot', () => {
    const pool = new Creatures(2);
    const first = pool.allocate();
    const handle = pool.handle(first);
    expect(pool.resolve(handle)).toBe(first);
    pool.release(first);
    expect(pool.resolve(handle)).toBe(-1);
    expect(pool.allocate()).toBe(first);
    expect(pool.resolve(handle)).toBe(-1);
    expect(pool.resolve(NONE)).toBe(-1);
  });

  it('keeps everybody when it grows', () => {
    const pool = new Creatures(2);
    for (let k = 0; k < 9; k++) {
      const i = pool.allocate();
      pool.x[i] = k + 0.5;
    }
    expect(Array.from(pool.x.subarray(0, 9))).toEqual([0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5, 8.5]);
    expect(pool.capacity).toBeGreaterThanOrEqual(9);
  });

  it('lists exactly the animals of a cell in the spatial hash', () => {
    const pool = new Creatures();
    const hash = new SpatialHash(64, 64);
    const spots = [[1, 1], [2, 2], [20, 1], [63.9, 63.9]];
    for (const [x, y] of spots) {
      const i = pool.allocate();
      pool.x[i] = x;
      pool.y[i] = y;
    }
    hash.rebuild(pool);
    const inCell = (cell: number): number[] => Array.from(hash.items.subarray(hash.start[cell], hash.start[cell + 1]));
    expect(inCell(0)).toEqual([0, 1]);
    expect(inCell(2)).toEqual([2]);
    expect(inCell(hash.cols * hash.cols - 1)).toEqual([3]);
  });
});

describe('bodies', () => {
  /** Lets a sheep hit the ground at `speed` tiles/s and returns its health. */
  const drop = (speed: number): number => {
    const sim = meadow();
    const i = put(sim, SPECIE.sheep);
    sim.bodies.launch(sim, i, 0, 0, speed);
    for (let k = 0; k < 200 && sim.animals.pool.state[i] === STATE.airborne; k++) sim.bodies.tick(sim);
    return sim.animals.pool.health[i];
  };

  it('forgives small falls and kills around 20 tiles/s', () => {
    expect(drop(BODY.safeLanding - 1)).toBe(1);
    const hurt = drop(14);
    expect(hurt).toBeGreaterThan(0.3);
    expect(hurt).toBeLessThan(0.75);
    expect(drop(22)).toBe(0);
  });

  it('gets up again after a tumble', () => {
    const sim = meadow();
    const i = put(sim, SPECIE.sheep);
    sim.bodies.launch(sim, i, 6, 0, 7);
    run(sim, 2);
    expect(sim.animals.pool.state[i]).toBe(STATE.airborne);
    run(sim, TICKS_PER_SECOND * 4);
    expect(sim.animals.pool.state[i]).toBeLessThan(STATE.swim);
    expect(sim.animals.pool.z[i]).toBe(0);
  });

  it('swims ashore when it lands in the sea', () => {
    const sim = meadow();
    const { world, animals } = sim;
    const row = world.h / 2;
    let coast = 0;
    while (world.landmass[row * world.w + coast] <= 0) coast++;
    const i = animals.spawn(sim, SPECIE.deer, coast + 1.5, row + 0.5);
    animals.pool.x[i] = coast - 2.5;
    run(sim, 6);
    expect(animals.pool.state[i]).toBe(STATE.swim);
    run(sim, TICKS_PER_SECOND * 4);
    expect(animals.pool.state[i]).toBeLessThan(STATE.swim);
    expect(world.landmass[world.at(animals.pool.x[i], animals.pool.y[i])]).toBeGreaterThan(0);
  });

  it('dies or is badly hurt under a lightning bolt, but not beside it', () => {
    const sim = meadow();
    const under = put(sim, SPECIE.bear);
    const near = put(sim, SPECIE.bear, 1);
    const far = put(sim, SPECIE.bear, 6);
    strike(sim, sim.world.w / 2, sim.world.h / 2);
    const { pool } = sim.animals;
    expect(pool.state[under]).toBe(STATE.dead);
    expect(pool.health[near]).toBeLessThan(0.5);
    expect(pool.health[far]).toBe(1);
    expect(sim.ecology.deathsOf(SPECIE.bear)).toBe(1);
  });
});

describe('minds', () => {
  it('runs from wolves and eats when hungry', () => {
    const sim = meadow();
    const rabbit = put(sim, SPECIE.rabbit);
    // A wolf that is not hunting is only feared when it comes close.
    put(sim, SPECIE.wolf, 2);
    sim.animals.hash.rebuild(sim.animals.pool);
    expect(sim.animals.brain.consider(sim, rabbit)).toBe(ACTION.flee);
    const lonely = meadow();
    const sheep = put(lonely, SPECIE.sheep);
    lonely.animals.pool.hunger[sheep] = 0.7;
    lonely.animals.hash.rebuild(lonely.animals.pool);
    expect(lonely.animals.brain.consider(lonely, sheep)).toBe(ACTION.graze);
  });

  it('lets a hungry pack catch and eat a sheep', () => {
    const sim = meadow();
    const { animals } = sim;
    const sheep = put(sim, SPECIE.sheep, 6);
    const pack = animals.groups.create();
    const wolves = [put(sim, SPECIE.wolf, 0, 0, pack), put(sim, SPECIE.wolf, 1, 0, pack), put(sim, SPECIE.wolf, 0, 1, pack)];
    for (const i of wolves) animals.pool.hunger[i] = 0.75;
    const handle = animals.pool.handle(sheep);
    for (let k = 0; k < TICKS_PER_YEAR && animals.pool.state[animals.pool.resolve(handle)] !== STATE.dead; k++) sim.step();
    expect(sim.ecology.counts[SPECIE.sheep]).toBe(0);
    run(sim, TICKS_PER_SECOND * 8);
    expect(wolves.some((i) => animals.pool.hunger[i] < 0.6)).toBe(true);
  });

  it('raises young when two meet in spring', () => {
    const sim = meadow();
    const { pool } = sim.animals;
    const herd = sim.animals.groups.create();
    for (let k = 0; k < 4; k++) {
      const i = put(sim, SPECIE.rabbit, k * 0.8, 0, herd);
      pool.flags[i] = (pool.flags[i] & ~FLAG.female) | (k & 1 ? FLAG.female : 0);
    }
    run(sim, TICKS_PER_YEAR / 2);
    expect(sim.ecology.births[SPECIE.rabbit]).toBeGreaterThan(0);
  });
});

describe('paths', () => {
  it('lead around water and only over walkable ground', () => {
    const sim = live('paths');
    const { world, animals } = sim;
    const { pool, paths } = animals;
    let checked = 0;
    for (let i = 0; i < pool.count && checked < 12; i++) {
      if (pool.alive[i] === 0 || SWIMS[pool.species[i]] === 1) continue;
      const home = world.landmass[world.at(pool.x[i], pool.y[i])];
      const goal = world.landmass.findIndex((land, k) => land === home && Math.hypot((k % world.w) - pool.x[i], Math.floor(k / world.w) - pool.y[i]) > 40);
      if (goal < 0 || !paths.request(pool, i, (goal % world.w) + 0.5, Math.floor(goal / world.w) + 0.5)) continue;
      for (let k = 0; k < 400 && (pool.flags[i] & FLAG.searching) !== 0; k++) paths.tick(pool);
      const base = i * (pool.pathX.length / pool.capacity);
      let x = pool.x[i];
      let y = pool.y[i];
      for (let k = 0; k < pool.pathLength[i]; k++) {
        const nx = pool.pathX[base + k] + 0.5;
        const ny = pool.pathY[base + k] + 0.5;
        expect(passable(world, world.at(nx, ny), false)).toBe(true);
        if (k > 0) expect(lineIsFree(world, x, y, nx, ny, false)).toBe(true);
        x = nx;
        y = ny;
      }
      checked++;
    }
    expect(checked).toBeGreaterThan(5);
  });
});

describe('ecology', () => {
  it('counts right, and keeps everybody in their element', () => {
    const sim = live('counting');
    run(sim, TICKS_PER_YEAR * 3);
    const { pool } = sim.animals;
    const counted = new Int32Array(KIND_COUNT);
    let misplaced = 0;
    for (let i = 0; i < pool.count; i++) {
      if (pool.alive[i] === 0 || pool.state[i] === STATE.dead) continue;
      counted[pool.species[i]]++;
      const deep = sim.world.landmass[sim.world.at(pool.x[i], pool.y[i])] <= 0;
      // Firm ice is as good as land, and whom the water has carried off swims back to the shore.
      const rescued = pool.state[i] === STATE.swim && SWIMS[pool.species[i]] === 0;
      if (deep !== (SWIMS[pool.species[i]] === 1) && !rescued && !bears(sim.world, sim.world.at(pool.x[i], pool.y[i]))) misplaced++;
    }
    expect(counted).toEqual(sim.ecology.counts);
    expect(sim.ecology.total).toBe(pool.living);
    expect(misplaced).toBe(0);
    expect(sim.ecology.births.reduce((a, b) => a + b, 0)).toBeGreaterThan(50);
  }, 30_000);

  it('reports when a species dies out and when it returns', () => {
    const sim = live('last ones');
    const news: string[] = [];
    let last = { x: 0, y: 0 };
    sim.events.on('species.extinct', ({ data, x = 0, y = 0 }) => {
      news.push(`-${data?.species}`);
      last = { x, y };
    });
    sim.events.on('species.returned', ({ data, x, y }) => news.push(`+${data?.species}${x === undefined || y === undefined ? ' nowhere' : ''}`));
    run(sim, 40);
    const { pool } = sim.animals;
    const homes = Array.from({ length: pool.count }, (_, i) => i).filter((i) => pool.alive[i] === 1 && pool.species[i] === SPECIE.wolf).map((i) => ({ x: pool.x[i], y: pool.y[i] }));
    expect(sim.animals.eraseAll(sim, SPECIE.wolf)).toBeGreaterThan(0);
    run(sim, 100);
    expect(news).toEqual([`-${SPECIE.wolf}`]);
    // The news lead to where the last ones were seen.
    expect(Math.min(...homes.map(({ x, y }) => Math.hypot(x - last.x, y - last.y)))).toBeLessThan(6);
    const spot = sim.world.founders.find((f) => f.species === SPECIE.wolf);
    expect(sim.animals.spawn(sim, SPECIE.wolf, spot?.x ?? 0, spot?.y ?? 0)).toBeGreaterThanOrEqual(0);
    run(sim, 100);
    expect(news).toEqual([`-${SPECIE.wolf}`, `+${SPECIE.wolf}`]);
  }, 30_000);

  it('judges a century by the three conditions of the design', () => {
    const steady = { min: SPECIES.map(() => 60), max: SPECIES.map(() => 140), mean: SPECIES.map(() => 100), end: SPECIES.map(() => 90), gone: SPECIES.map(() => 0), totalMin: 0.8, totalMax: 1.4 };
    expect(judge(steady).pass).toBe(true);
    expect(judge({ ...steady, end: [90, 90, 90, 0, 90, 90] })).toMatchObject({ alive: false, pass: false });
    expect(judge({ ...steady, totalMax: 3.2 })).toMatchObject({ bounded: false, pass: false });
    expect(judge({ ...steady, max: SPECIES.map(() => 110) })).toMatchObject({ cycles: false, pass: false });
  });

  it('runs whole worlds one after the other in small steps', () => {
    const seen: string[] = [];
    const never = (_: unknown, error: unknown): never => {
      throw error;
    };
    const test = new EcoTest(['a', 'b'], 1, { onFault: never, onEventError: never }, (r) => seen.push(r.seed), () => {});
    while (!test.step()) if (test.progress > 1) throw new Error('progress ran away');
    expect(seen).toEqual(['a', 'b']);
    expect(test.results[0].mean[SPECIE.rabbit]).toBeGreaterThan(100);
  }, 60_000);
});
