import { describe, expect, it, vi } from 'vitest';
import { SEA, SLOPES, STAGE, TICKS_PER_SECOND, WATER } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { dangerAt } from '../src/render/ForceMaps';
import { STATE } from '../src/sim/Creatures';
import { calm, city, flat, hush, live, run } from './worlds';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

const world1 = (): Sim => calm(hush(live('eden 1')));

/** A long ridge from north to south with slopes on both sides, in the middle of level land. */
function ridge(): Sim {
  const s = flat();
  const { world } = s;
  world.water.fill(WATER.none);
  world.flow.fill(0);
  for (let i = 0; i < world.size; i++) {
    const x = i % world.w;
    const y = (i / world.w) | 0;
    const off = Math.abs(x - 128);
    world.height[i] = 0.46 + (y > 70 && y < 186 ? Math.max(0, 8 - off) * 0.064 : 0);
  }
  s.slopes.init(s);
  s.waters.init(s);
  return s;
}
/** Middle of the western slope, where it is steepest. */
const at = (s: Sim, x = 124, y = 128): number => y * s.world.w + x;
const steepest = (s: Sim): number => {
  let best = 0;
  for (let i = 0; i < s.world.size; i++) if (!s.world.isDeep(i) && s.slopes.hold.gradeOf(s.world, i) > s.slopes.hold.gradeOf(s.world, best)) best = i;
  return best;
};
const volume = (s: Sim): number => s.world.height.reduce((sum, h) => sum + h, 0);
/** Until nothing moves any more. */
function rest(s: Sim): void {
  for (let k = 0; k < 90 && s.slopes.slides.busy; k++) run(s, TICKS_PER_SECOND);
  expect(s.slopes.slides.busy).toBe(false);
}

describe('slopes', () => {
  it('stand on their first day, and lose their hold with water, frost and roots', () => {
    const s = ridge();
    const i = at(s);
    const dry = s.slopes.weigh(s, i).safety;
    expect(dry).toBeGreaterThan(1);
    s.world.soak[i] = 255;
    const wet = s.slopes.weigh(s, i).safety;
    expect(wet).toBeLessThan(dry);
    s.world.soak[i] = 0;
    expect(s.slopes.weigh(s, i).safety).toBeGreaterThan(wet);
  });

  it('hold better under a wood than after it was lost', () => {
    const s = world1();
    const { world } = s;
    // The steepest wooded place that is not all rock.
    let best = -1;
    for (let i = 0; i < world.size; i++) {
      if (world.treeStage[i] < STAGE.mature || world.treeStage[i] >= STAGE.snag || s.slopes.hold.gradeOf(world, i) < SLOPES.steep) continue;
      if (best < 0 || s.slopes.hold.gradeOf(world, i) > s.slopes.hold.gradeOf(world, best)) best = i;
    }
    expect(best).toBeGreaterThan(0);
    for (let k = 0; k < 40; k++) s.slopes.hold.root(s, best);
    const wooded = s.slopes.weigh(s, best).roots;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) world.treeStage[best + dy * world.w + dx] = STAGE.none;
    for (let k = 0; k < 400; k++) s.slopes.hold.root(s, best);
    expect(s.slopes.weigh(s, best).roots).toBeLessThan(wooded);
  });

  it('come down when somebody pushes, and lose nothing on the way', () => {
    const s = ridge();
    const i = steepest(s);
    const before = volume(s);
    const high = s.world.height[i];
    expect(s.slopes.loosen(s, i % s.world.w, (i / s.world.w) | 0, 7)).toBe(true);
    rest(s);
    expect(s.world.height[i]).toBeLessThan(high);
    expect(Math.abs(volume(s) - before)).toBeLessThan(0.02);
  });

  it('are shaken loose by a blow, but level land is not', () => {
    const s = ridge();
    s.world.soak.fill(255);
    expect(s.slopes.shock(s, 40, 128, 14, 1)).toBe(false);
    let gone = false;
    for (let k = 0; k < 20 && !gone; k++) gone = s.slopes.shock(s, 124, 128, 14, 1);
    expect(gone).toBe(true);
    rest(s);
  });

  it('bury who stands below, and some of them are dug out again', () => {
    const s = ridge();
    const c = city(s, 108, 128, 24);
    const { pool } = s.animals;
    let under = 0;
    for (let round = 0; round < 6 && under === 0; round++) {
      // They stand at the foot of the slope.
      for (const [k, i] of c.members.entries()) {
        if (pool.alive[i] === 0 || pool.state[i] === STATE.buried) continue;
        pool.x[i] = 115 + (k % 5);
        pool.y[i] = 118 + round * 4 + Math.floor(k / 5);
      }
      s.slopes.loosen(s, 123, 121 + round * 4, 9);
      for (let k = 0; k < 30 * TICKS_PER_SECOND && s.slopes.slides.busy; k++) {
        s.step();
        under = Math.max(under, s.slopes.burials.list.length);
      }
    }
    expect(under).toBeGreaterThan(0);
    run(s, 60 * TICKS_PER_SECOND);
    // Nobody stays under the ground for ever.
    expect(s.slopes.burials.list.length).toBe(0);
  });

  it('dam a river that runs at their foot', () => {
    const s = ridge();
    const { world } = s;
    for (let y = 72; y < 184; y++) {
      const i = at(s, 118, y);
      world.water[i] = WATER.river;
      world.flow[i] = 60 + y;
      world.height[i] = 0.462 - y * 1e-5;
    }
    s.waters.init(s);
    let blocked = 0;
    for (let round = 0; round < 5 && blocked === 0; round++) {
      s.slopes.loosen(s, 123, 100 + round * 14, 10);
      for (let k = 0; k < 40 && s.slopes.slides.busy; k++) run(s, TICKS_PER_SECOND);
      if (s.slopes.records.some(({ dam }) => dam >= 0)) blocked++;
    }
    expect(blocked).toBeGreaterThan(0);
  });

  it('are on the map of dangers, and so is the land beside rivers', () => {
    const s = world1();
    const seen = new Map<string, number>();
    for (let i = 0; i < s.world.size; i++) {
      const danger = dangerAt(s, i);
      if (danger) seen.set(danger, (seen.get(danger) ?? 0) + 1);
      if (danger === 'plain') expect(s.world.height[i]).toBeGreaterThan(SEA - 0.01);
    }
    expect(seen.get('plain')).toBeGreaterThan(20);
    expect((seen.get('near') ?? 0) + (seen.get('gives') ?? 0)).toBeGreaterThan(20);
  });
});
