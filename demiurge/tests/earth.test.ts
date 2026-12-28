import { describe, expect, it } from 'vitest';
import { BIOME, DUNE, EARTH, ROAD, STAGE, TREE } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { letsIn } from '../src/physics/Beds';
import { paceAt } from '../src/sim/Ground';
import { calm, flat, hush, live, run, wake } from './worlds';

const at = (s: Sim, x: number, y: number): number => y * s.world.w + x;

describe('living soil', () => {
  it('is pressed by a herd, lets in less water, and loosens again', () => {
    const s = flat();
    const { earth } = s.planet;
    wake(earth);
    const i = at(s, 128, 128);
    const open = letsIn(s.world, i);
    for (let k = 0; k < 12; k++) s.animals.spawn(s, 1, 128.5, 128.5, 0);
    for (let n = 0; n < 200; n++) {
      const { pool } = s.animals;
      pool.x.fill(128.5, 0, pool.count);
      pool.y.fill(128.5, 0, pool.count);
      earth.tick(s);
    }
    const pressed = s.world.packed[i];
    expect(pressed).toBeGreaterThan(80);
    expect(pressed).toBeLessThanOrEqual(255);
    expect(letsIn(s.world, i)).toBeLessThan(open * 0.9);
    for (let k = 0; k < 12; k++) if (s.animals.pool.alive[k] !== 0) s.animals.pool.x.fill(20, k, k + 1);
    s.tick += 1200;
    for (let n = 0; n < 64; n++) earth.tick(s);
    expect(s.world.packed[i]).toBeLessThan(pressed - 15);
  });

  it('turns to mud where it is trodden and soaked, and slows everybody there', () => {
    const s = flat();
    const { world } = s;
    const [trodden, meadow] = [at(s, 128, 128), at(s, 140, 128)];
    world.packed[trodden] = 200;
    const pace = paceAt(world, trodden, 1);
    world.soak[trodden] = world.soak[meadow] = 255;
    run(s, 110);
    expect([world.mud[trodden], world.mud[meadow]]).toEqual([1, 0]);
    expect(paceAt(world, trodden, 1)).toBeCloseTo(pace * EARTH.mud.pace, 3);
    world.soak[trodden] = 40;
    run(s, 160);
    expect(world.mud[trodden]).toBe(0);
  });

  it('loses its goodness down bare slopes, and keeps it below trees', () => {
    const s = flat();
    const { world, planet: { earth } } = s;
    wake(earth);
    const [bare, wood] = [at(s, 100, 100), at(s, 110, 100)];
    for (const i of [bare, wood]) {
      world.fertility[i] = 0.8;
      world.grass[i] = 0;
      world.moisture[i] = 0.8;
      world.height[i] += 0.03;
      world.flowDir[i] = 2;
    }
    world.treeStage[wood] = STAGE.mature;
    world.treeSpecies[wood] = TREE.oak;
    for (let year = 0; year < 5; year++) {
      s.tick += 600;
      for (let n = 0; n < 64; n++) earth.tick(s);
    }
    expect(world.fertility[bare]).toBeLessThan(world.fertility[wood] - 0.1);
  });

  it('sand wanders with the wind, forms dunes, and none of it is lost', () => {
    const s = calm(hush(live('dunes', { size: 256, temperature: 1, moisture: -1 })));
    const { world, planet: { dunes } } = s;
    const tiles: number[] = [];
    for (let i = 0; i < world.size; i++) if (world.biome[i] === BIOME.desert) tiles.push(i);
    expect(tiles.length).toBeGreaterThan(500);
    const sum = (): number => world.dune.reduce((all, v) => all + v, 0);
    const before = world.dune.slice();
    const whole = sum();
    // Heights differ: it is no carpet of sand any longer.
    expect(tiles.filter((i) => world.dune[i] === 0).length).toBeGreaterThan(tiles.length * 0.15);
    expect(tiles.filter((i) => world.dune[i] >= DUNE.slab * 6).length).toBeGreaterThan(tiles.length * 0.05);
    Object.assign(s.air, { peak: 1, at: (_x: number, _y: number, out: { x: number; y: number }) => (Object.assign(out, { x: 0.8, y: 0 }), 0.8) });
    for (let n = 0; n < 3000; n++) dunes.tick(s);
    expect(sum()).toBe(whole);
    let moved = 0;
    for (const i of tiles) if (world.dune[i] !== before[i]) moved++;
    expect(moved).toBeGreaterThan(tiles.length * 0.3);
  });

  it('lowlands above high ground water turn to bog, and dry again', () => {
    const s = flat();
    const { world, planet: { earth, aquifers } } = s;
    wake(earth);
    const i = at(s, 128, 128);
    world.moisture[i] = 0.55;
    const damp = world.moisture[i];
    aquifers.fill.fill(1);
    const live = (years: number): void => {
      for (let n = 0; n < years * 64; n++) {
        s.tick += 9;
        earth.tick(s);
      }
    };
    live(22);
    expect(world.bog[i]).toBeGreaterThan(40);
    expect(world.moisture[i]).toBeGreaterThan(Math.min(0.99, damp + 0.1));
    aquifers.fill.fill(0.4);
    live(32);
    expect(world.bog[i]).toBe(0);
    expect(world.moisture[i]).toBeCloseTo(damp, 1);
    expect(world.road[i]).toBe(ROAD.none);
  });
});
