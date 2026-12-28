import { describe, expect, it, vi } from 'vitest';
import { BUILDING, FORCES, RUNOFF, SPATE, SPECIE, WATER } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { DX, DY, NO_FLOW } from '../src/world/World';
import { build, calm, city, flat, hush, live, run } from './worlds';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

const world1 = (): Sim => calm(hush(live('eden 1')));

/** The longest way of a river to the sea or a lake, from its first tile on. */
function longest(s: Sim): number[] {
  const { world } = s;
  let best: number[] = [];
  for (let i = 0; i < world.size; i++) {
    if (world.water[i] !== WATER.river || s.waters.beds.above(i) >= 0) continue;
    const way = [i];
    for (let at = i; world.flowDir[at] !== NO_FLOW && way.length < 400; ) {
      at += DY[world.flowDir[at]] * world.w + DX[world.flowDir[at]];
      if (world.water[at] !== WATER.river) break;
      way.push(at);
    }
    if (way.length > best.length) best = way;
  }
  return best;
}
/** A wide basin of level land with a rim, so that nothing runs away. */
function basin(): Sim {
  const s = flat();
  const { world } = s;
  world.water.fill(WATER.none);
  world.landmass.fill(1);
  world.flowDir.fill(NO_FLOW);
  world.flow.fill(0);
  for (let i = 0; i < world.size; i++) {
    const x = i % world.w;
    const y = (i / world.w) | 0;
    world.height[i] = 0.5 + (x < 90 || x > 166 || y < 90 || y > 166 ? 0.1 : 0);
  }
  s.waters.init(s);
  return s;
}

describe('the ground', () => {
  it('drinks a shower when it is dry, and sends it to the river when it is full or frozen', () => {
    const s = flat();
    const { world, soil } = s;
    const i = world.at(128, 128);
    const over = (soak: number, air: number): number => {
      world.soak[i] = soak;
      return soil.drink(world, i, 30, air, 100);
    };
    expect(over(30, 15)).toBe(0);
    expect(world.soak[i]).toBe(60);
    expect(over(250, 15)).toBeGreaterThan(20);
    expect(over(30, -8)).toBe(30);
  });

  it('dries again, below trees and on slopes sooner', () => {
    const s = flat();
    const { world } = s;
    world.soak.fill(255);
    run(s, 400);
    expect(world.soak[world.at(128, 128)]).toBeLessThan(200);
  });
});

describe('running water', () => {
  it('is neither lost nor made: what is poured lies somewhere, or has seeped away', () => {
    const s = basin();
    const { waters, world } = s;
    waters.pour(s, world.at(128, 128), 0.4);
    const first = waters.depthAt(world.at(128, 128));
    let far = 0;
    for (let k = 0; k < 6; k++) {
      run(s, 40);
      far = Math.max(far, world.flood[world.at(134, 128)]);
      let there = 0;
      for (let i = 0; i < world.size; i++) there += waters.flow.depth[i];
      expect(there + waters.lost).toBeCloseTo(0.4, 3);
    }
    // It has spread: the middle has sunk, and it has come this far.
    expect(waters.depthAt(world.at(128, 128))).toBeLessThan(first * 0.02);
    expect(far).toBeGreaterThan(0);
  });

  it('runs downhill, and around what is higher', () => {
    const s = basin();
    const { waters, world } = s;
    for (let y = 91; y < 166; y++) for (let x = 91; x < 166; x++) world.height[world.at(x, y)] = 0.5 - (x - 91) * 0.0008 + (Math.abs(x - 130) < 3 && Math.abs(y - 128) < 4 ? 0.05 : 0);
    for (let k = 0; k < 10; k++) {
      waters.pour(s, world.at(110, 128), 0.05);
      run(s, 12);
    }
    const out = { x: 0, y: 0 };
    waters.currentAt(world.at(118, 128), out);
    expect(out.x).toBeGreaterThan(0.3);
    run(s, 100);
    const mean = (x0: number, x1: number): number => {
      let sum = 0;
      for (let y = 91; y < 166; y++) for (let x = x0; x < x1; x++) sum += waters.depthAt(world.at(x, y));
      return sum;
    };
    expect(mean(115, 166)).toBeGreaterThan(mean(91, 109) * 5);
    expect(waters.depthAt(world.at(130, 128))).toBe(0);
  });

  it('rain in the mountains raises the river far below later than above, and only for a while', () => {
    const s = world1();
    const { waters, world } = s;
    const way = longest(s);
    expect(way.length).toBeGreaterThan(40);
    const [up, down] = [way[Math.floor(way.length * 0.15)], way[Math.floor(way.length * 0.85)]];
    // A long shower over the upper valley, on ground that is full.
    for (let i = 0; i < world.size; i++) {
      const bed = waters.beds.outlet[i];
      if (bed >= 0 && way.indexOf(bed) >= 0 && way.indexOf(bed) < way.length * 0.3) for (let k = 0; k < 6; k++) waters.send(i, 200 * RUNOFF.unit);
    }
    let [first, second, highest] = [0, 0, 0];
    for (let t = 1; t < 1600; t++) {
      s.step();
      if (first === 0 && waters.depthAt(up) > 0.0006) first = t;
      if (second === 0 && waters.depthAt(down) > 0.0006) second = t;
      highest = Math.max(highest, waters.depthAt(down));
    }
    expect(first).toBeGreaterThan(0);
    expect(second).toBeGreaterThan(first + 10);
    run(s, 2400);
    expect(waters.depthAt(down)).toBeLessThan(highest * 0.35);
  });

  it('leaves its bed when it gets too much, and somebody tells of it', () => {
    const s = world1();
    const { waters } = s;
    const told: Record<string, unknown>[] = [];
    s.events.on('river.flood', ({ data }) => told.push(data ?? {}));
    const way = longest(s);
    const at = way[Math.floor(way.length * 0.6)];
    expect(s.floods.rise(s, at, 0.014)).not.toBeNull();
    let dry = 0;
    for (let k = 0; k < 16; k++) {
      run(s, 10);
      for (const flood of s.floods.list) dry = Math.max(dry, flood.most);
    }
    expect(dry).toBeGreaterThan(10);
    run(s, 2400);
    expect(told.length).toBeGreaterThan(0);
    expect(s.floods.list.length).toBe(0);
    expect(waters.depthAt(at)).toBeLessThan(0.002);
  });
});

describe('a heap of earth in a river', () => {
  it('holds it back, until the water runs over, cuts it down and comes down the valley', () => {
    const s = world1();
    const { waters, world, land } = s;
    const way = longest(s);
    const k = Math.floor(way.length * 0.6);
    const [dam, above, below] = [way[k], way[k - 2], way[k + 6]];
    const top = world.height[dam] + 0.012;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (world.height[dam + dy * world.w + dx] < top) land.lay(dam + dy * world.w + dx, top);
    let [lake, wave, burst] = [0, 0, 0];
    for (let t = 1; t < 2400 && (burst === 0 || t < burst + 120); t++) {
      s.step();
      if (burst === 0) lake = Math.max(lake, waters.depthAt(above));
      else wave = Math.max(wave, waters.depthAt(below));
      if (burst === 0 && waters.dams.burstAt(dam, 0)) burst = t;
    }
    expect(lake).toBeGreaterThan(0.004);
    expect(burst).toBeGreaterThan(20);
    expect(wave).toBeGreaterThan(0.0015);
    expect(world.height[dam]).toBeLessThan(top - 0.005);
  });
});

describe('high water', () => {
  /** Water of this depth in meters runs east over everything around the middle, as fast as one likes. */
  function torrent(s: Sim, meters: number, speed: number): void {
    const { waters, world } = s;
    const deep = meters / FORCES.meters;
    for (let y = 118; y < 139; y++) {
      for (let x = 108; x < 150; x++) {
        const i = world.at(x, y);
        world.flood[i] = Math.min(255, Math.ceil(deep * FORCES.flood));
        waters.flow.depth[i] = deep;
        waters.flow.wake(i);
      }
    }
    Object.assign(waters, {
      depthAt: () => deep,
      currentAt: (_: number, out: { x: number; y: number }) => {
        out.x = speed;
        out.y = 0;
        return speed;
      },
    });
  }

  it('takes the legs away from whoever stands in fast water, not from those in a puddle', () => {
    for (const [meters, speed, goes] of [[0.2, 0.5, false], [1.4, 4, true]] as const) {
      const s = flat();
      const deer = s.animals.spawn(s, SPECIE.deer, 126.5, 128.5);
      const { pool } = s.animals;
      const x = pool.x[deer];
      for (let k = 0; k < 40; k++) {
        torrent(s, meters, speed);
        s.waters.spate.tick(s, 2);
        s.step();
      }
      expect(pool.x[deer] - x > 3).toBe(goes);
    }
  });

  it('eats at houses, faster where it runs', () => {
    const harm = (speed: number): number => {
      const s = flat();
      const c = city(s, 128, 128, 4);
      const b = build(s, c, BUILDING.house, 127, 127);
      for (let k = 0; k < 60; k++) {
        torrent(s, 1, speed);
        s.waters.spate.tick(s, 2);
        s.step();
      }
      return 1 - b.health;
    };
    const [still, wild] = [harm(0), harm(5)];
    expect(still).toBeGreaterThan(0);
    expect(wild).toBeGreaterThan(still * 1.8);
    expect(SPATE.leaves).toBeLessThan(1);
  });
});
