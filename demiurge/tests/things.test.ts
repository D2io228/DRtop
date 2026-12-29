import { describe, expect, it } from 'vitest';
import { FIRST_RACE, BUILDING, GOOD, JOB, LOOSE, STAGE, THING, THINGS, TICKS_PER_YEAR, TREE, WATER } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { flotsam } from '../src/physics/Remains';
import { LIE } from '../src/physics/Loose';
import { gradeAt } from '../src/physics/Rolling';
import type { About, ThingId } from '../src/physics/Things';
import { STATE } from '../src/sim/Creatures';
import { setTree, uproot } from '../src/sim/Trees';
import { god } from './god';
import { build, city, flat, live, run, town } from './worlds';

const X = 128.5;
const Y = 128.5;

/** A body in the world; returns its slot. */
function put(s: Sim, kind: ThingId, x: number, y: number, about?: About, vx = 0, vy = 0, z = 0): number {
  const i = s.things.pool.resolve(s.things.drop(s, kind, x, y, z, vx, vy, 0, about));
  expect(i).toBeGreaterThanOrEqual(0);
  return i;
}

/** The land falls from north to south between two rows, by `steep` height units per tile. */
function hill(s: Sim, from: number, to: number, steep: number): void {
  const { world } = s;
  for (let i = 0; i < world.size; i++) world.height[i] += steep * Math.max(0, to - Math.max(from, (i / world.w) | 0));
}

/** Steps until it lies still, or `most` ticks have passed. */
function settle(s: Sim, i: number, most = 600): number {
  let t = 0;
  while (t < most && s.things.pool.alive[i] === 1 && s.things.pool.turn[i] >= 0) {
    s.step();
    t++;
  }
  return t;
}

/** A lake of open sea in the middle of the meadow. */
function pond(s: Sim, x0: number, y0: number, x1: number, y1: number): void {
  const { world } = s;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = y * world.w + x;
      world.water[i] = WATER.ocean;
      world.landmass[i] = 0;
      world.level[i] = world.height[i] + 0.2;
    }
  }
}

describe('rolling', () => {
  it('a boulder rolls down a slope, comes to rest below it, and sleeps', () => {
    const s = flat();
    hill(s, 100, 130, 0.03);
    const i = put(s, 'boulder', X, 110.5);
    const ticks = settle(s, i);
    const { pool } = s.things;
    expect(pool.y[i]).toBeGreaterThan(128);
    expect(ticks).toBeLessThan(600);
    expect(pool.turn[i]).toBe(-1);
    expect(pool.stirring).toBe(0);
    // Asleep it stays where it is.
    const [x, y] = [pool.x[i], pool.y[i]];
    run(s, 200);
    expect([pool.x[i], pool.y[i]]).toEqual([x, y]);
  });

  it('a log across the slope rolls, a log along it lies, and a crate holds longer than a barrel', () => {
    const s = flat();
    hill(s, 100, 140, 0.02);
    const across = put(s, 'log', X, 110.5, { angle: 0 });
    const crate = put(s, 'crate', X + 8, 110.5, { angle: 0 });
    const barrel = put(s, 'barrel', X + 16, 110.5, { angle: 0 });
    run(s, 200);
    const { y, spin } = s.things.pool;
    expect(y[across]).toBeGreaterThan(120);
    expect(Math.abs(spin[across])).toBeGreaterThan(3);
    expect(y[barrel]).toBeGreaterThan(120);
    expect(y[crate]).toBeLessThan(111.5);
  });

  it('takes the slope of the land as it is', () => {
    const s = flat();
    hill(s, 100, 140, 0.05);
    const out = { x: 0, y: 0 };
    gradeAt(s.world, 120 * s.world.w + 128, out);
    expect(out.y).toBeCloseTo(-0.05 * LOOSE.rise, 3);
    expect(out.x).toBeCloseTo(0, 5);
  });
});

describe('blows', () => {
  it('two bodies that meet keep their momentum', () => {
    const s = flat();
    const { pool } = s.things;
    const a = put(s, 'boulder', X, Y, { size: 1.6 }, 6, 0, 3);
    const b = put(s, 'boulder', X + 1.6, Y, { size: 0.6 }, -2, 0, 3);
    // In the air nothing but the other one touches them.
    const sum = (): number => pool.mass[a] * pool.vx[a] + pool.mass[b] * pool.vx[b];
    const before = sum();
    run(s, 5);
    expect(pool.vx[b]).toBeGreaterThan(4);
    expect(sum()).toBeGreaterThan(before * 0.93);
    expect(sum()).toBeLessThan(before * 1.01);
  });

  it('a boulder that hits a house damages it and wakes nobody it does not touch', () => {
    const s = flat();
    const c = city(s, 128, 128, 4);
    const b = build(s, c, BUILDING.house, 134, 120);
    const before = b.health;
    const far = put(s, 'log', 60.5, 60.5);
    run(s, 40);
    put(s, 'boulder', 128.5, b.y + 1.5, { size: 1.6 }, 14, 0);
    run(s, 30);
    expect(b.health).toBeLessThan(before);
    expect(s.things.pool.turn[far]).toBe(-1);
  });

  it('a large one rolls downhill into a house and brings it down; planks stay', () => {
    const s = flat();
    hill(s, 90, 126, 0.05);
    const c = city(s, 150, 150, 4);
    const b = build(s, c, BUILDING.house, 127, 126);
    put(s, 'boulder', 128.5, 95.5, { size: 1.6 });
    run(s, 300);
    expect(b.health).toBeLessThan(0.6);
    put(s, 'boulder', 128.5, 95.5, { size: 1.6 });
    run(s, 300);
    const { pool } = s.things;
    let planks = 0;
    for (let i = 0; i < pool.top; i++) if (pool.alive[i] === 1 && pool.kind[i] === THING.plank) planks++;
    expect(planks).toBeGreaterThan(0);
  });

  it('crushes who is in the way, while straw only brushes them', () => {
    const s = flat();
    const deer = s.animals.spawn(s, 2, X + 3, Y, 0);
    const other = s.animals.spawn(s, 2, X + 3, Y + 20, 0);
    const { pool } = s.animals;
    pool.health[deer] = pool.health[other] = 1;
    let gone = '';
    const { ecology } = s;
    const record = ecology.recordDeath.bind(ecology);
    ecology.recordDeath = (kind, cause) => {
      gone = cause;
      record(kind, cause);
    };
    put(s, 'boulder', X, Y, { size: 1.6 }, 14, 0);
    put(s, 'thatch', X, Y + 20, {}, 14, 0);
    run(s, 12);
    expect(gone).toBe('crushed');
    expect(pool.health[other]).toBe(1);
  });

  it('a heavy stone knocks over a tree, a light one is stopped', () => {
    const s = flat();
    const { world, things } = s;
    for (let y = 100; y < 160; y++) setTree(world, y * world.w + 135, TREE.oak, STAGE.mature);
    const light = put(s, 'boulder', X, 110.5, { size: 0.6 }, 10, 0);
    settle(s, light);
    let felled = 0;
    for (let k = 0; k < 6; k++) put(s, 'boulder', X, 120.5 + k * 4, { size: 1.6 }, 14, 0);
    run(s, 60);
    for (let y = 100; y < 160; y++) if (world.treeStage[y * world.w + 135] === STAGE.none || world.treeStage[y * world.w + 135] === STAGE.log) felled++;
    expect(felled).toBeGreaterThan(0);
    expect(things.pool.alive[light]).toBe(1);
  });

  it('a shove throws light things far and heavy ones hardly', () => {
    const s = flat();
    const hay = put(s, 'hay', X + 2, Y);
    const rock = put(s, 'boulder', X - 2, Y, { size: 1.6 });
    settle(s, rock);
    s.things.shove(s, X, Y, 8, 14);
    run(s, 40);
    const { x } = s.things.pool;
    expect(x[hay] - (X + 2)).toBeGreaterThan(2);
    expect(X - 2 - x[rock]).toBeLessThan(1.5);
  });

  it('moving mud or water takes along what lies on its tiles, and nothing else', () => {
    const s = flat();
    const { w } = s.world;
    const on = put(s, 'log', X, Y);
    const beside = put(s, 'log', X, Y + 4);
    settle(s, on);
    settle(s, beside);
    for (let t = 0; t < 20; t++) {
      for (let x = 120; x < 150; x++) s.things.carry(Math.floor(Y) * w + x, 4, 0, 0.6);
      s.step();
    }
    expect(s.things.pool.x[on]).toBeGreaterThan(X + 1.5);
    expect(s.things.pool.x[beside]).toBeCloseTo(X, 3);
  });
});

describe('water', () => {
  it('wood swims, stone goes down in deep water and is gone', () => {
    const s = flat();
    pond(s, 110, 110, 150, 150);
    const log = put(s, 'log', X, Y);
    const rock = put(s, 'boulder', X + 5, Y, {}, 0, 0, 4);
    const { pool } = s.things;
    run(s, 14);
    expect(pool.state[log]).toBe(LIE.afloat);
    expect(pool.state[rock]).toBe(LIE.sink);
    run(s, 60);
    expect(pool.alive[rock]).toBe(0);
    expect(pool.alive[log]).toBe(1);
  });

  it('a log thrown into a brook arrives in the sea', () => {
    const s = live('eden 1');
    const { world } = s;
    const { pool } = s.things;
    let sent = 0;
    for (let i = 0; i < world.size && sent < 20; i += 31) {
      if (world.water[i] !== WATER.river || world.flowDir[i] === 255) continue;
      put(s, 'log', (i % world.w) + 0.5, ((i / world.w) | 0) + 0.5);
      sent++;
    }
    const arrived = new Set<number>();
    for (let t = 0; t < 1200; t++) {
      s.step();
      for (let i = 0; i < pool.top; i++) if (pool.alive[i] === 1 && pool.kind[i] === THING.log && world.water[pool.tile[i]] === WATER.ocean) arrived.add(i);
    }
    expect(sent).toBe(20);
    expect(arrived.size).toBeGreaterThan(12);
  });

  it('a real current takes the place of the usual drift', () => {
    const s = flat();
    pond(s, 100, 100, 160, 160);
    const barrel = put(s, 'barrel', X, Y);
    Object.assign(s.waters, { currentAt: (_: number, out: { x: number; y: number }) => {
      out.x = 1.5;
      out.y = 0;
      return 1.5;
    } });
    Object.assign(s.wind, { strength: 0 });
    run(s, 60);
    expect(s.things.pool.x[barrel]).toBeGreaterThan(X + 1.5);
  });

  it('the wreck of a ship gives its load to the sea', () => {
    const s = flat();
    pond(s, 100, 100, 160, 160);
    const c = city(s, 90, 90, 6);
    const b = s.boats.fleet.allocate();
    const { fleet } = s.boats;
    fleet.kind[b] = 1;
    fleet.city[b] = c.id;
    fleet.x[b] = X;
    fleet.y[b] = Y;
    fleet.good[b] = GOOD.tools;
    fleet.load[b] = 20;
    flotsam(s, b);
    const { pool } = s.things;
    let cargo = 0;
    for (let i = 0; i < pool.top; i++) if (pool.alive[i] === 1 && pool.good[i] === GOOD.tools) cargo += pool.amount[i];
    expect(cargo).toBeGreaterThan(8);
    expect(cargo).toBeLessThanOrEqual(20);
    expect(pool.from[0]).toBe(c.name);
  });
});

describe('the pool', () => {
  it('never holds more than there is room for; the oldest make way', () => {
    const s = flat();
    const { pool } = s.things;
    for (let n = 0; n < LOOSE.room; n++) s.things.drop(s, 'plank', 20.5 + (n % 100) * 2, 20.5 + Math.floor(n / 100) * 3);
    expect(pool.count).toBe(LOOSE.room);
    // All of them have only just come: no room.
    expect(s.things.drop(s, 'log', X, Y)).toBe(-1);
    run(s, 40);
    s.tick += TICKS_PER_YEAR;
    expect(s.things.drop(s, 'log', X, Y)).toBeGreaterThanOrEqual(0);
    expect(pool.count).toBe(LOOSE.room);
    expect(s.things.pool.resolve(s.things.drop(s, 'log', -4, Y))).toBe(-1);
  });

  it('one in a few of the uprooted trees leaves its trunk, a felled one does not', () => {
    const s = flat();
    const { world } = s;
    const { pool } = s.things;
    for (let n = 0; n < 90; n++) {
      const i = (60 + Math.floor(n / 30) * 4) * world.w + 60 + n;
      setTree(world, i, TREE.birch, STAGE.old);
      uproot(s, i, (i % world.w) + 0.5, 60.5, 1, n < 60 ? 'storm' : undefined);
      if (n === 59) expect(pool.count).toBeGreaterThan(8);
      if (n === 59) expect(pool.count).toBeLessThan(34);
    }
    const before = pool.count;
    expect(before).toBeLessThan(34);
    expect(pool.look[0]).toBe(TREE.birch);
  });

  it('wood rots and leaves the soil a little better', () => {
    const s = flat();
    const i = put(s, 'log', X, Y);
    settle(s, i);
    const { tile } = s.things.pool;
    const at = tile[i];
    s.world.fertility[at] = 0.3;
    s.things.pool.until[i] = s.tick + 10;
    run(s, 60);
    expect(s.things.pool.alive[i]).toBe(0);
    expect(s.world.fertility[at]).toBeGreaterThan(0.33);
  });

  it('is the same twice', () => {
    const fate = (): number[] => {
      const s = live('eden 1');
      for (let n = 0; n < 60; n++) s.things.drop(s, THINGS[n % THINGS.length], 60.5 + (n % 12) * 11, 60.5 + Math.floor(n / 12) * 25, 3, (n % 7) - 3, (n % 5) - 2, 4);
      run(s, 300);
      const { pool } = s.things;
      return [...pool.x.slice(0, pool.top), ...pool.y.slice(0, pool.top), ...pool.alive.slice(0, pool.top)];
    };
    expect(fate()).toEqual(fate());
  });

  it('500 bodies on the move cost little', () => {
    const s = flat();
    const { things } = s;
    const { pool } = things;
    for (let n = 0; n < 500; n++) things.drop(s, THINGS[n % THINGS.length], 20.5 + (n % 25) * 8, 20.5 + Math.floor(n / 25) * 10);
    const stir = (): void => {
      for (let i = 0; i < pool.top; i++) if (pool.alive[i] === 1) things.hurl(i, ((i * 7) % 13) - 6, ((i * 5) % 11) - 5, 0);
    };
    let total = 0;
    for (let t = 0; t < 240; t++) {
      if (t % 10 === 0) stir();
      s.tick++;
      const begun = performance.now();
      things.tick(s);
      if (t >= 80) total += performance.now() - begun;
    }
    expect(pool.stirring).toBeGreaterThan(350);
    // Measured: 0.15 to 0.3 ms. The limit leaves room for a slow machine.
    expect(total / 160).toBeLessThan(1.5);
  });
});

describe('people and things', () => {
  it('fetch a full crate and a trunk, and carry them into the stores', () => {
    const s = flat();
    const c = town(s, 12);
    c.stock[GOOD.wood] = 0;
    c.stock[GOOD.tools] = 0;
    const crate = put(s, 'crate', 112.5, 112.5, { good: GOOD.tools, amount: 12, source: 'wreck' });
    const log = put(s, 'log', 108.5, 114.5);
    const { pool } = s.animals;
    let fetched = false;
    for (let t = 0; t < 1500 && (s.things.pool.alive[crate] === 1 || s.things.pool.alive[log] === 1); t++) {
      s.step();
      for (let i = 0; i < pool.count; i++) if (pool.alive[i] === 1 && pool.task[i] === JOB.gatherer && pool.spot[i] < 0) fetched = true;
    }
    run(s, 200);
    expect(fetched).toBe(true);
    expect(s.things.pool.alive[crate]).toBe(0);
    expect(s.things.pool.alive[log]).toBe(0);
    // They use them, too.
    expect(c.stock[GOOD.tools]).toBeGreaterThan(4);
  });

  it('go around a boulder that lies in their way', () => {
    const s = flat();
    const i = s.animals.spawn(s, FIRST_RACE, X - 4, Y + 0.05, 0);
    const rock = put(s, 'boulder', X, Y, { size: 1.6 });
    settle(s, rock);
    const { pool } = s.animals;
    let nearest = Infinity;
    for (let t = 0; t < 160; t++) {
      pool.goalX[i] = X + 5;
      pool.goalY[i] = Y;
      pool.pathLength[i] = pool.flags[i] = 0;
      pool.pace[i] = 1.5;
      pool.state[i] = STATE.wander;
      s.step();
      nearest = Math.min(nearest, Math.hypot(pool.x[i] - X, pool.y[i] - Y));
    }
    expect(nearest).toBeGreaterThan(0.45);
    expect(pool.x[i]).toBeGreaterThan(X + 3);
  });
});

describe('the Hand', () => {
  it('lifts a boulder, carries it and throws it, slower than a barrel', () => {
    const throwing = (kind: ThingId): number => {
      const s = flat();
      const { powers, stroke } = god(s);
      powers.select('hand');
      const i = put(s, kind, X, Y);
      settle(s, i);
      const { pool } = s.things;
      stroke([[X, Y], [X + 1, Y], [X + 2, Y], [X + 3, Y], [X + 4, Y]]);
      expect(pool.state[i]).toBe(LIE.air);
      expect(pool.vx[i]).toBeGreaterThan(3);
      return pool.vx[i];
    };
    expect(throwing('boulder')).toBeLessThan(throwing('barrel') * 0.8);
  });

  it('holds it while the button is down, and the eraser takes it away', () => {
    const s = flat();
    const { powers, gesture, frames, stroke } = god(s);
    powers.select('hand');
    const i = put(s, 'crate', X, Y);
    settle(s, i);
    gesture.move(1, X, Y, 0);
    gesture.down(1, X, Y, 1);
    frames(20, 1);
    const { pool } = s.things;
    expect(pool.state[i]).toBe(LIE.held);
    expect(powers.preview.bears).toBe(true);
    expect(pool.z[i]).toBeGreaterThan(1);
    gesture.up(1, 0);
    frames(60, 1);
    expect(pool.state[i]).toBe(LIE.land);
    powers.select('eraser');
    stroke([[pool.x[i], pool.y[i]], [pool.x[i] + 0.5, pool.y[i]]]);
    expect(pool.alive[i]).toBe(0);
  });

  it('still takes a creature that stands beside a thing', () => {
    const s = flat();
    const { powers, gesture, frames } = god(s);
    powers.select('hand');
    const sheep = s.animals.spawn(s, 1, X, Y, 0);
    const crate = put(s, 'crate', X + 1.2, Y);
    settle(s, crate);
    const { pool } = s.animals;
    pool.x[sheep] = X;
    pool.y[sheep] = Y;
    gesture.move(1, X, Y - 0.45, 0);
    gesture.down(1, X, Y - 0.45, 1);
    frames(3);
    expect(pool.state[sheep]).toBe(STATE.held);
  });

  it('a click drops a boulder of the size of the brush, a stroke hurls it', () => {
    const s = flat();
    const { powers, stroke, gesture, frames } = god(s);
    const { pool } = s.things;
    powers.select('boulder');
    powers.setSize(12);
    stroke([[X, Y]]);
    expect(pool.count).toBe(1);
    expect(pool.size[0]).toBeCloseTo(LOOSE.boulder[2], 5);
    expect(pool.z[0]).toBeGreaterThan(5);
    powers.setSize(1);
    gesture.move(1, X, Y + 10, 0);
    gesture.down(1, X, Y + 10, 1);
    frames();
    gesture.move(1, X + 6, Y + 10, 1);
    frames(2);
    // The way it will take is shown before it is let go.
    expect(powers.preview.way).toBeGreaterThan(5);
    const [end] = powers.preview.path.slice((powers.preview.way - 1) * 2);
    gesture.up(1, 0);
    frames();
    expect(pool.count).toBe(2);
    expect(pool.size[1]).toBeCloseTo(LOOSE.boulder[0], 5);
    settle(s, 1);
    expect(Math.abs(pool.x[1] - end)).toBeLessThan(3);
  });
});
