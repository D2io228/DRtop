import { describe, expect, it } from 'vitest';
import { CRUST, FORCES, RELIEF, ROCK, SEA, TICKS_PER_YEAR, WATER } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { SEAM } from '../src/planet/Plates';
import { fallAt } from '../src/planet/Falls';
import { describeTile } from '../src/inspect/tile';
import { downstream, worldStats } from '../src/world/WorldGen';
import { calm, live, run } from './worlds';

/** The land alone lives through so many years, in steps of one count of the rivers. */
function ages(s: Sim, years: number): void {
  const { relief } = s.planet;
  for (let y = 0; y < years; y += RELIEF.recount) {
    for (let b = 0; b < s.world.chunksX * s.world.chunksY; b++) relief.age(s, b, RELIEF.recount);
    relief.meanders.settle(s);
    s.land.recount();
    s.land.finish(s);
    relief.meanders.compare(s);
  }
}

describe('the crust', () => {
  it('meets in seams where the land is high, and explains itself', () => {
    const s = live('crust');
    const { map, tension } = s.planet.crust;
    const high = [0, 0];
    const cells = [0, 0];
    map.seam.forEach((kind, c) => {
      if (kind !== SEAM.fold && kind !== SEAM.none) return;
      const k = kind === SEAM.fold ? 1 : 0;
      high[k] += s.world.height[(((c / map.wide) | 0) * 8 + 4) * s.world.w + (c % map.wide) * 8 + 4];
      cells[k]++;
    });
    expect(high[1] / cells[1]).toBeGreaterThan(high[0] / cells[0]);
    expect(map.plates.length).toBeGreaterThanOrEqual(CRUST.plates);
    const c = map.seam.findIndex((kind) => kind === SEAM.fold);
    tension[c] = 0.9;
    const { sections } = describeTile(s, (((c / map.wide) | 0) * 8 + 4) * s.world.w + (c % map.wide) * 8 + 4);
    expect(JSON.stringify(sections)).toContain('90%');
  });

  it('is drawn from the seed alone', () => {
    const [a, b] = [live('twins'), live('twins')];
    expect([...a.planet.crust.map.plate]).toEqual([...b.planet.crust.map.plate]);
    expect([...a.world.rock]).toEqual([...b.world.rock]);
    expect(new Set(a.world.rock).size).toBeGreaterThanOrEqual(5);
  });
});

describe('land that lives', () => {
  const s = live('a');
  const { world } = s;
  const before = world.water.slice();
  const { height } = world;
  const first = height.slice();
  ages(s, 500);
  const { relief } = s.planet;

  it('has other rivers after 500 years, and none of them is broken', () => {
    let was = 0;
    let same = 0;
    for (let i = 0; i < world.size; i++) {
      if (before[i] !== WATER.river) continue;
      was++;
      if (world.water[i] === WATER.river) same++;
    }
    expect(same / was).toBeLessThan(0.85);
    expect(same / was).toBeGreaterThan(0.3);
    const { brokenRivers, lakes, land } = worldStats(world);
    expect(brokenRivers).toBe(0);
    expect(lakes).toBeGreaterThan(0);
    expect(land).toBeGreaterThan(0.25);
    expect(relief.meanders.moved).toBeGreaterThan(100);
    expect(relief.meanders.cutOff).toBeGreaterThan(0);
    expect(relief.worn).toBeGreaterThan(1);
  });

  it('wears soft rock down faster than hard rock', () => {
    const cut = [0, 0];
    const n = [0, 0];
    for (let i = 0; i < world.size; i++) {
      if (before[i] !== WATER.river || world.water[i] !== WATER.river) continue;
      const k = world.rock[i] === ROCK.granite ? 0 : world.rock[i] === ROCK.sandstone ? 1 : -1;
      if (k < 0) continue;
      cut[k] += first[i] - height[i];
      n[k]++;
    }
    expect(n[0]).toBeGreaterThan(5);
    expect(cut[1] / n[1]).toBeGreaterThan(cut[0] / n[0]);
  });

  it('has beds that never run uphill into the sea, and falls that can be read', () => {
    let falls = -1;
    for (let i = 0; i < world.size; i++) {
      if (world.water[i] !== WATER.river) continue;
      expect(height[i]).toBeGreaterThanOrEqual(SEA);
      if (fallAt(world, i) > 0 && downstream(world, i) >= 0) falls = i;
    }
    expect(falls).toBeGreaterThanOrEqual(0);
    const n = Math.max(1, Math.round(fallAt(world, falls) * FORCES.meters));
    expect(JSON.stringify(describeTile(s, falls))).toContain(`${n} m`);
  });
});

describe('a living world', () => {
  it('ages block by block while time runs, and people keep their houses dry', () => {
    const s = calm(live('eden 3'));
    run(s, TICKS_PER_YEAR * 3);
    const { relief } = s.planet;
    expect(relief.risen).not.toBe(0);
    expect(relief.worn).toBeGreaterThan(0);
    for (const b of s.world.buildings) if (b) expect(s.world.isDeep(s.world.at(b.x, b.y))).toBe(false);
  });
});
