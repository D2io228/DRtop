import { describe, expect, it, vi } from 'vitest';
import { BUILDING, FLOOD, SEA, WATER } from '../src/engine/config';
import type { EventData } from '../src/engine/EventBus';
import type { Sim } from '../src/engine/Sim';
import { WAVE_CAUSES } from '../src/physics/GreatWaves';
import { god } from './god';
import { build, calm, city, flat, hush, live, run } from './worlds';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

/** Sea in the west that gets deeper and deeper, and land in the east that rises gently. */
function shore(rise = 0.0009): Sim {
  const s = flat();
  const { world } = s;
  world.landmass.fill(1);
  world.flow.fill(0);
  for (let i = 0; i < world.size; i++) {
    const x = i % world.w;
    const sea = x < 120;
    world.water[i] = sea ? WATER.ocean : WATER.none;
    world.height[i] = sea ? SEA - Math.min(0.2, (120 - x) * 0.004) : SEA + 0.0015 + (x - 120) * rise;
    world.level[i] = sea ? SEA : world.height[i];
    if (sea) world.landmass[i] = 0;
  }
  s.waters.init(s);
  s.seas.init(s);
  s.slopes.init(s);
  return s;
}
const flooded = ({ world }: Sim): number => {
  let n = 0;
  for (let i = 0; i < world.size; i++) if (world.water[i] === WATER.none && world.flood[i] >= FLOOD.wet) n++;
  return n;
};
const heard = (s: Sim, type: 'wave.over' | 'river.flood'): EventData[] => {
  const list: EventData[] = [];
  s.events.on(type, ({ data }) => void (data && list.push(data)));
  return list;
};

describe('great waves', () => {
  it('a quake at sea floods the coast some seconds later', () => {
    const s = shore();
    const floods = heard(s, 'river.flood');
    s.quakes.strike(s, 70, 128, 16);
    expect(s.greatWaves.list).toHaveLength(1);
    run(s, 20);
    expect(flooded(s)).toBe(0);
    let most = 0;
    for (let k = 0; k < 30; k++) {
      run(s, 10);
      most = Math.max(most, flooded(s));
    }
    expect(most).toBeGreaterThan(150);
    expect(floods.some(({ source }) => source === 'wave')).toBe(true);
    // And the sea goes back to where it belongs.
    run(s, 1500);
    expect(flooded(s)).toBeLessThan(most * 0.2);
    expect(s.greatWaves.list).toHaveLength(0);
  });

  it('rise where the water gets shallow, and larger ones reach farther', () => {
    const reach = (force: number): number => {
      const s = shore();
      s.greatWaves.rise(s, 70, 128, force, 'god', Math.PI / 2);
      let far = 0;
      for (let k = 0; k < 24; k++) {
        run(s, 10);
        for (let x = 120; x < 200; x++) if (s.world.flood[128 * 256 + x] >= FLOOD.wet) far = Math.max(far, x - 119);
      }
      return far;
    };
    const [small, large] = [reach(0.1), reach(1)];
    expect(small).toBeGreaterThan(2);
    expect(large).toBeGreaterThan(small * 1.5);
  });

  it('answer for the lives and houses they take', () => {
    const s = shore(0.0004);
    const over = heard(s, 'wave.over');
    const c = city(s, 128, 128, 30);
    for (let k = 0; k < 5; k++) build(s, c, BUILDING.house, 122 + (k % 2) * 4, 118 + k * 4);
    s.greatWaves.rise(s, 80, 128, 1, 'star', Math.PI / 2);
    run(s, 900);
    expect(over).toHaveLength(1);
    expect(over[0]).toMatchObject({ cause: 'star', name: c.name });
    expect(Number(over[0].houses) + Number(over[0].people)).toBeGreaterThan(1);
  });

  it('need water, and the power says so', () => {
    const s = shore();
    const g = god(s);
    g.use('greatWave', 12);
    g.hover(180, 128);
    expect(g.powers.preview.valid).toBe(false);
    g.stroke([[180, 128]]);
    expect(s.greatWaves.list).toHaveLength(0);
    g.stroke([[60, 128]]);
    expect(s.greatWaves.list).toHaveLength(1);
    expect(WAVE_CAUSES).toContain(s.greatWaves.list[0].cause);
  });
});

describe('coasts that move', () => {
  it('rivers build land into the sea within a century', () => {
    const s = calm(hush(live('eden 1')));
    const was = s.world.water.slice();
    // A hundred years of nothing but this.
    for (let t = 0; t < 1500; t++) {
      s.strand.tick(s);
      s.land.finish(s);
    }
    expect(s.strand.built).toBeGreaterThan(20);
    let born = 0;
    for (let i = 0; i < s.world.size; i++) if (was[i] === WATER.ocean && s.world.water[i] !== WATER.ocean) born++;
    expect(born).toBeGreaterThan(15);
  });

  it('storms take beaches, but not the ground below houses', () => {
    const s = shore();
    const c = city(s, 150, 128, 4);
    build(s, c, BUILDING.house, 121, 126);
    s.wind.send(s, 1, 0, 1);
    run(s, 500);
    expect(s.seas.wildest).toBeGreaterThan(0.5);
    for (let t = 0; t < 3000; t++) s.strand.tick(s);
    expect(s.strand.taken).toBeGreaterThan(3);
    for (let y = 126; y < 128; y++) expect(s.world.water[y * 256 + 121]).toBe(WATER.none);
  });
});
