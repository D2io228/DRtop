import { beforeEach, describe, expect, it } from 'vitest';
import { BIOME, METEOR, POWER_SLOTS, SEA, SPECIE, STAGE, TREE, WATER } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { t } from '../src/engine/strings';
import { ICONS } from '../src/render/icons';
import { Brush, outline } from '../src/powers/Brush';
import { POWERS, powersOf } from '../src/powers/PowerRegistry';
import { CATEGORIES } from '../src/powers/types';
import { STATE } from '../src/sim/Creatures';
import { DX, DY, landHeight, NO_FLOW, type World } from '../src/world/World';
import { clearing, god } from './god';
import { live, run } from './worlds';

/** The tile a river runs to, or -1. */
const downstream = ({ flowDir, w }: World, i: number): number =>
  flowDir[i] === NO_FLOW ? -1 : i + DY[flowDir[i]] * w + DX[flowDir[i]];

const SANDY = new Set<number>([BIOME.beach, BIOME.desert]);

describe('registry', () => {
  it('holds every power of the book, each with a key, an icon and words', () => {
    expect(CATEGORIES.map(({ id }) => powersOf(id).length)).toEqual([13, 7, 7, 9, 7, 13, 3]);
    expect(new Set(POWERS.map(({ id }) => id)).size).toBe(POWERS.length);
    for (const { icon, nameKey, descKey } of POWERS) {
      expect(ICONS[icon]).toBeDefined();
      expect(t(nameKey)).not.toBe(nameKey);
      expect(t(descKey).length).toBeGreaterThan(15);
    }
    expect(POWER_SLOTS.length).toBeGreaterThanOrEqual(13);
  });
});

describe('brush', () => {
  it('covers whole tiles and is outlined exactly', () => {
    const { world } = live('brush', { size: 256 });
    const brush = new Brush();
    for (const shape of ['circle', 'square'] as const) {
      for (let size = 1; size <= 20; size++) {
        brush.size = size;
        brush.shape = shape;
        brush.place(world, 100.3, 100.8);
        if (shape === 'square') expect(brush.count).toBe(size * size);
        else expect(Math.abs(brush.count - (Math.PI * size * size) / 4)).toBeLessThan(size + 1.5);
        // The area inside a closed line of corners (shoelace).
        const line = outline(size, shape);
        const sum = line.reduce((a, [x, y], k) => {
          const [nx, ny] = line[(k + 1) % line.length];
          return a + x * ny - nx * y;
        }, 0);
        expect(Math.abs(sum / 2)).toBeCloseTo(brush.count);
      }
    }
  });
});

describe('terrain', () => {
  let sim: Sim;
  let hand: ReturnType<typeof god>;
  beforeEach(() => {
    sim = live('godland', { kind: 'grassland' });
    hand = god(sim);
  });
  const at = (x: number, y: number): number => Math.floor(y) * sim.world.w + Math.floor(x);

  it('leaves no gaps, however fast the hand', () => {
    for (const size of [1, 2, 5, 12]) {
      const y0 = 60 + size * 6;
      hand.use('sand', size);
      hand.stroke([[60, y0], [150, y0 + 30], [100, y0 + 4]]);
      for (const [ax, ay, bx, by] of [[60, y0, 150, y0 + 30], [150, y0 + 30, 100, y0 + 4]]) {
        const steps = Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)));
        for (let k = 0; k < steps; k++) {
          const x = ax + ((bx - ax) * k) / steps;
          const y = ay + ((by - ay) * k) / steps;
          let sandy = false;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) sandy ||= SANDY.has(sim.world.biomeOverride[at(x + dx, y + dy)]);
          expect(sandy, `${size} ${x} ${y}`).toBe(true);
        }
      }
    }
  });

  it('turns land into sea and sea into land', () => {
    const { world } = sim;
    hand.use('deepOcean', 10);
    hand.stroke([[100, 100], [110, 100]], 5);
    expect(world.isDeep(at(105, 100))).toBe(true);
    expect(world.treeStage[at(105, 100)]).toBe(STAGE.none);
    const dug = world.height[at(105, 100)];
    hand.use('shallowWater', 10);
    hand.stroke([[100, 100], [110, 100]], 5);
    expect(world.isDeep(at(105, 100))).toBe(true);
    expect(world.height[at(105, 100)]).toBeGreaterThan(dug);
    hand.use('grass', 14);
    hand.stroke([[98, 100], [112, 100]], 5);
    expect(world.isDeep(at(105, 100))).toBe(false);
    expect(world.biome[at(105, 100)]).toBe(BIOME.grassland);
    expect(world.grass[at(105, 100)]).toBe(255);
    sim.land.finish(sim);
    expect(world.isDeep(at(105, 100))).toBe(false);
    expect(world.height[at(105, 100)]).toBeGreaterThan(SEA);
  });

  it('paints sand, soil and snow', () => {
    const { world } = sim;
    hand.use('soil');
    const fertile = world.fertility[at(120, 120)];
    hand.stroke([[120, 120]]);
    expect(world.biome[at(120, 120)]).toBe(BIOME.soil);
    expect(world.fertility[at(120, 120)]).toBeGreaterThan(Math.min(0.99, fertile + 0.15));
    expect(world.grass[at(120, 120)]).toBe(0);
    hand.use('snow');
    hand.stroke([[120, 120]]);
    expect(world.biome[at(120, 120)]).toBe(BIOME.snow);
    hand.use('sand');
    hand.stroke([[120, 120]]);
    expect(world.biome[at(120, 120)]).toBe(BIOME.desert);
    sim.land.finish(sim);
    run(sim, 100);
    expect(world.biome[at(120, 120)]).toBe(BIOME.desert);
  });

  it('raises mountains that settle: no plateaus, no walls', () => {
    const { world } = sim;
    hand.use('mountain', 16);
    hand.stroke([[110, 110], [140, 112], [112, 114]], 90);
    sim.land.finish(sim);
    const heights: number[] = [];
    let steepest = 0;
    for (let y = 95; y < 130; y++) {
      for (let x = 95; x < 155; x++) {
        const i = at(x, y);
        steepest = Math.max(steepest, Math.abs(world.height[i] - world.height[i + 1]), Math.abs(world.height[i] - world.height[i + world.w]));
        if (Math.abs(y - 112) < 4 && x > 112 && x < 138) heights.push(landHeight(world.height[i]));
      }
    }
    expect(Math.max(...heights)).toBeGreaterThan(0.6);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.12);
    expect(steepest).toBeLessThan(0.115);
    expect([BIOME.mountains, BIOME.peaks]).toContain(world.biome[at(125, 112)]);
  });

  it('raises, lowers, flattens and smooths', () => {
    const { world } = sim;
    const middle = at(120, 120);
    const before = world.height[middle];
    hand.use('raise', 12);
    hand.powers.setStrength(5);
    hand.stroke([[120, 120]], 60);
    const high = world.height[middle];
    expect(high).toBeGreaterThan(before + 0.05);
    hand.use('lower', 12);
    hand.stroke([[120, 120]], 20);
    expect(world.height[middle]).toBeLessThan(high - 0.02);
    const spread = (): number => {
      let low = 1;
      let top = 0;
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          low = Math.min(low, world.height[middle + dy * world.w + dx]);
          top = Math.max(top, world.height[middle + dy * world.w + dx]);
        }
      }
      return top - low;
    };
    const rough = spread();
    hand.use('smooth', 14);
    hand.stroke([[120, 120]], 40);
    const smoother = spread();
    expect(smoother).toBeLessThan(rough);
    hand.use('flatten', 14);
    hand.stroke([[120, 120]], 200);
    expect(spread()).toBeLessThan(smoother * 0.4);
  });

  it('lets the sea into a trench dug from the shore', () => {
    sim = live('godland');
    hand = god(sim);
    const { world } = sim;
    // The first shore that has land behind it for a while.
    let x = 0;
    let y = 0;
    for (y = 60; y < 200 && x === 0; y += 5) {
      for (let k = 20; k < 200 && x === 0; k++) {
        let land = true;
        for (let d = 1; d < 14; d++) land &&= world.water[at(k + d, y)] === WATER.none;
        if (land && world.water[at(k, y)] === WATER.ocean) x = k;
      }
    }
    y -= 5;
    expect(x).toBeGreaterThan(0);
    hand.use('lower', 5);
    hand.powers.setStrength(5);
    for (let pass = 0; pass < 6; pass++) hand.stroke([[x, y], [x + 12, y], [x, y]], 10);
    sim.land.finish(sim);
    expect(world.water[at(x + 9, y)]).toBe(WATER.ocean);
    expect(world.landmass[at(x + 9, y)]).toBe(0);
  });

  it('works while time stands still', () => {
    hand.loop.paused = true;
    const tick = sim.tick;
    hand.use('lower', 10);
    hand.powers.setStrength(5);
    hand.stroke([[120, 120]], 300);
    sim.land.finish(sim);
    expect(sim.tick).toBe(tick);
    expect(sim.world.height[at(120, 120)]).toBeLessThan(SEA);
  });
});

describe('water', () => {
  it('springs run down to the sea or a lake', () => {
    const sim = live('springs', { kind: 'grassland' });
    const { world } = sim;
    const hand = god(sim);
    const [x, y] = clearing(sim, 6, (i) => world.water[i] === WATER.none && landHeight(world.height[i]) > 0.08);
    hand.use('river', 1);
    hand.stroke([[x, y]]);
    sim.land.finish(sim);
    let i = y * world.w + x;
    expect(world.water[i]).toBe(WATER.river);
    let steps = 0;
    while (world.water[i] === WATER.river && steps++ < 600) {
      const next = downstream(world, i);
      if (next < 0) break;
      i = next;
    }
    expect(world.isDeep(i)).toBe(true);
    expect(steps).toBeGreaterThan(3);
  });

  it('a dug channel leads a river somewhere else', () => {
    const sim = live('channel');
    const { world } = sim;
    const { w } = world;
    const hand = god(sim);
    // A river tile with a long way to go and dry ground beside it.
    const flow = (from: number): number[] => {
      const way = [from];
      for (let i = from; way.length < 400; ) {
        i = downstream(world, i);
        if (i < 0 || world.water[i] !== WATER.river) break;
        way.push(i);
      }
      return way;
    };
    let best: number[] = [];
    for (let i = 0; i < world.size; i++) {
      if (world.water[i] !== WATER.river) continue;
      const way = flow(i);
      if (way.length > best.length) best = way;
    }
    expect(best.length).toBeGreaterThan(20);
    const start = best[8];
    const sx = start % w;
    const sy = (start / w) | 0;
    // A deep trench across the river, sideways from its bed.
    const ahead = best[14];
    const dx = (ahead % w) - sx;
    const dy = ((ahead / w) | 0) - sy;
    const length = Math.hypot(dx, dy);
    const [ox, oy] = [-dy / length, dx / length];
    hand.use('lower', 5);
    hand.powers.setStrength(5);
    const points: Array<[number, number]> = [];
    for (let k = 0; k <= 24; k++) points.push([sx + 0.5 + ox * k, sy + 0.5 + oy * k]);
    for (let pass = 0; pass < 4; pass++) hand.stroke(points);
    const old = new Set(best.slice(9));
    sim.land.finish(sim);
    const now = flow(start);
    const wet = world.isDeep(start) || world.water[start] !== WATER.none;
    expect(wet).toBe(true);
    const kept = now.filter((i) => old.has(i)).length;
    expect(kept).toBeLessThan(old.size * 0.8);
    const trench = points.slice(4, 14).filter(([x, y]) => world.water[Math.floor(y) * w + Math.floor(x)] !== WATER.none);
    expect(trench.length).toBeGreaterThan(5);
  });
});

describe('nature and life', () => {
  let sim: Sim;
  let hand: ReturnType<typeof god>;
  beforeEach(() => {
    sim = live('eden', { kind: 'grassland' });
    hand = god(sim);
  });

  it('plants trees that grow up within seconds', () => {
    const { world } = sim;
    const before = world.treeCount;
    hand.use('plantForest', 12);
    hand.stroke([[120, 120], [150, 120]], 5);
    const planted = world.treeCount - before;
    expect(planted).toBeGreaterThan(25);
    let saplings = 0;
    const count = (stage: number): number => {
      let n = 0;
      for (let y = 112; y < 128; y++) for (let x = 112; x < 158; x++) n += world.treeStage[y * world.w + x] === stage ? 1 : 0;
      return n;
    };
    saplings = count(STAGE.sapling);
    expect(saplings).toBeGreaterThan(20);
    run(sim, 100);
    expect(count(STAGE.mature)).toBeGreaterThan(saplings * 0.6);
  });

  it('makes flowers bloom', () => {
    const { world } = sim;
    const i = 90 * world.w + 90;
    world.grass[i] = 10;
    world.fertility[i] = 0.2;
    hand.use('bloom');
    hand.stroke([[90.5, 90.5]], 40);
    expect(world.fertility[i]).toBeGreaterThan(0.2);
    expect(world.grass[i]).toBeGreaterThan(60);
  });

  it('makes herds on land and shoals in water, and refuses the wrong place', () => {
    const { pool } = sim.animals;
    const { counts } = sim.ecology;
    for (const [id, kind] of [['rabbit', 0], ['sheep', 1], ['deer', 2], ['wolf', 3], ['bear', 4]] as const) {
      const before = counts[kind];
      hand.use(id, 8);
      hand.stroke([[60 + kind * 25, 100], [60 + kind * 25, 130]]);
      expect(counts[kind], id).toBeGreaterThan(before + 1);
    }
    const last = pool.count - 1;
    expect(pool.group[last]).toBeDefined();
    const [x, y] = clearing(sim, 4, (i) => sim.world.isDeep(i));
    const fish = counts[SPECIE.fish];
    const sheep = counts[SPECIE.sheep];
    hand.use('fish', 6);
    hand.stroke([[x, y], [x + 3, y + 2]]);
    expect(counts[SPECIE.fish]).toBeGreaterThan(fish);
    hand.use('sheep', 3);
    hand.hover(x, y);
    expect(hand.powers.preview.valid).toBe(false);
    expect(hand.canvas.style.cursor).toBe('denied');
    hand.stroke([[x, y]]);
    expect(counts[SPECIE.sheep]).toBe(sheep);
  });

  it('puts out a fire with rain', () => {
    const { world } = sim;
    run(sim, 160);
    // Lightning may have lit a wood far away: only the fires around the cloud count.
    const burning = (): number => sim.fire.tiles.filter((i) => Math.hypot((i % world.w) - 122, Math.floor(i / world.w) - 121) < 40).length;
    hand.use('fire', 8);
    hand.stroke([[120, 120], [124, 122]]);
    hand.frames(10, 1);
    expect(burning()).toBeGreaterThan(8);
    hand.use('rainCloud', 20);
    hand.gesture.move(1, 122, 121, 0);
    hand.gesture.down(1, 122, 121, 1);
    hand.frames(220, 1);
    expect(sim.rain.falling).toBeGreaterThan(0.5);
    expect(burning()).toBeLessThan(4);
    expect(world.wet[121 * world.w + 122]).toBeGreaterThan(60);
    hand.gesture.up(1, 0);
    hand.frames(100, 1);
    expect(sim.rain.cover).toBe(0);
  });

  it('erases animals and trees', () => {
    hand.use('eraser', 20, 'square');
    hand.stroke([[70, 70], [170, 70], [70, 90], [170, 90], [70, 110], [170, 110]]);
    const { pool } = sim.animals;
    const { world } = sim;
    for (let i = 0; i < pool.count; i++) {
      if (pool.alive[i] !== 0) expect(pool.x[i] > 72 && pool.x[i] < 168 && pool.y[i] > 74 && pool.y[i] < 104).toBe(false);
    }
    for (let y = 75; y < 104; y++) for (let x = 90; x < 150; x++) expect(world.treeSpecies[y * world.w + x]).toBe(TREE.none);
  });
});

describe('disasters', () => {
  it('a meteor warns, digs a crater with a rim, kills inside and throws outside', () => {
    const sim = live('impact', { kind: 'grassland' });
    const { world } = sim;
    const { pool } = sim.animals;
    const hand = god(sim);
    const [x, y] = clearing(sim, 14, (i) => world.water[i] === WATER.none);
    hand.use('plantForest', 20);
    hand.stroke([[x - 10, y], [x + 10, y]]);
    run(sim, 100);
    const inside = sim.animals.spawn(sim, SPECIE.sheep, x, y, 0);
    const outside = sim.animals.spawn(sim, SPECIE.wolf, x + 9, y, 0);
    const news: number[] = [];
    sim.events.on('meteor.impact', ({ data }) => news.push(Number(data?.killed)));
    const before = world.height[y * world.w + x];
    hand.use('meteor', 6);
    hand.stroke([[x + 0.5, y + 0.5]]);
    expect(sim.meteors.falling).toHaveLength(1);
    const [{ warning, flight, radius }] = sim.meteors.falling;
    expect(radius).toBeCloseTo(METEOR.base + METEOR.perSize * 6);
    pool.x[inside] = x + 0.5;
    pool.y[inside] = y + 0.5;
    run(sim, Math.floor(warning + flight) - 2);
    pool.x[outside] = x + 8;
    pool.y[outside] = y + 0.5;
    pool.x[inside] = x + 0.5;
    pool.y[inside] = y + 0.5;
    expect(world.height[y * world.w + x]).toBeCloseTo(before, 1);
    let flew = false;
    for (let k = 0; k < 30; k++) {
      run(sim, 1);
      flew ||= pool.state[outside] === STATE.airborne;
    }
    expect(news).toHaveLength(1);
    expect(news[0]).toBeGreaterThan(0);
    expect(flew).toBe(true);
    hand.frames(120, 1);
    sim.land.finish(sim);
    const depth = before - world.height[y * world.w + x];
    expect(depth).toBeGreaterThan(0.05);
    const rim = world.height[y * world.w + Math.round(x + radius * 1.1)];
    expect(rim).toBeGreaterThan(world.height[y * world.w + x] + 0.05);
  });

  it('lightning strikes the tallest thing nearby', () => {
    const sim = live('storm', { kind: 'grassland' });
    const { world } = sim;
    const hand = god(sim);
    run(sim, 160);
    hand.use('plantForest', 6);
    hand.stroke([[120, 120]], 3);
    run(sim, 100);
    hand.use('lightning');
    hand.stroke([[120, 120]]);
    hand.frames(20, 1);
    let marks = 0;
    for (let y = 115; y < 126; y++) for (let x = 115; x < 126; x++) marks += world.scorch[y * world.w + x] > 0 || world.fire[y * world.w + x] > 0 ? 1 : 0;
    expect(marks).toBeGreaterThan(0);
  });
});

describe('hands', () => {
  it('the Divine Hand carries, throws and drops into the sea', () => {
    const sim = live('hands', { kind: 'grassland' });
    const { pool } = sim.animals;
    const { world } = sim;
    const hand = god(sim);
    const [x, y] = clearing(sim, 12, (i) => world.water[i] === WATER.none && world.treeStage[i] === STAGE.none && world.biome[i] !== BIOME.mountains);
    const wolf = sim.animals.spawn(sim, SPECIE.wolf, x, y, 0);
    pool.x[wolf] = x;
    pool.y[wolf] = y;
    hand.use('hand');
    hand.gesture.move(1, x, y - 0.45, 0);
    hand.gesture.down(1, x, y - 0.45, 1);
    hand.frames(1);
    expect(pool.state[wolf]).toBe(STATE.held);
    for (let k = 0; k < 40; k++) {
      hand.gesture.move(1, x - 5, y - 3, 1);
      hand.frames(1, 1);
    }
    expect(pool.z[wolf]).toBeGreaterThan(1);
    expect(pool.x[wolf]).toBeCloseTo(x - 5, 0);
    for (let k = 0; k < 8; k++) {
      hand.gesture.move(1, x - 5 + k, y - 3, 1);
      hand.frames(1);
    }
    hand.gesture.up(1, 0);
    hand.frames(1);
    expect(pool.state[wolf]).toBe(STATE.airborne);
    const health = pool.health[wolf];
    const from = pool.x[wolf];
    let peak = 0;
    let dizzy = false;
    for (let k = 0; k < 120; k++) {
      run(sim, 1);
      peak = Math.max(peak, pool.z[wolf]);
      dizzy ||= pool.state[wolf] === STATE.dizzy;
    }
    expect(peak).toBeGreaterThan(1.2);
    expect(pool.x[wolf]).toBeGreaterThan(from + 3);
    expect(dizzy || pool.health[wolf] < health).toBe(true);
  });
});
