import { describe, expect, it } from 'vitest';
import { CROP, FIRE, SMOG, STAGE, TREE } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { REACH } from '../src/sim/Heat';
import { flat, run, wake } from './worlds';

function blow(s: Sim, x: number, y: number, strength: number): void {
  Object.assign(s.wind, { tick: () => undefined, x, y, strength });
}

/** A strip of dry grass with fire at its western end. How far east is it after a while? */
function reach(tune: (s: Sim, i: number, x: number) => void): number {
  const s = flat();
  const { world } = s;
  blow(s, 1, 0, 0);
  for (let y = 118; y < 138; y++) {
    for (let x = 90; x < 170; x++) {
      const i = y * world.w + x;
      world.crop[i] = CROP.none;
      world.grass[i] = 255;
      world.moisture[i] = 0.1;
      tune(s, i, x - 90);
    }
  }
  for (let y = 118; y < 138; y++) s.fire.ignite(s, y * world.w + 92);
  run(s, 200);
  let far = 0;
  for (let y = 118; y < 138; y++) for (let x = 90; x < 170; x++) if (world.fire[y * world.w + x] !== 0 || world.ash[y * world.w + x] !== 0) far = Math.max(far, x - 92);
  return far;
}

describe('great fires', () => {
  it('climb slopes faster the steeper they are', () => {
    const slope = (rise: number): number => reach((s, i, x) => (s.world.height[i] = 0.55 + rise * x));
    const [down, even, up] = [slope(-0.0015), slope(0), slope(0.004)];
    expect(up).toBeGreaterThan(even);
    expect(down).toBeLessThan(up * 0.8);
  });

  it('burn as bright as there is fuel', () => {
    const s = flat();
    const { world } = s;
    Object.assign(s.fire, { spread: () => undefined });
    const [meadow, wood] = [128 * world.w + 100, 128 * world.w + 120];
    world.grass[meadow] = 255;
    world.treeStage[wood] = STAGE.old;
    world.treeSpecies[wood] = TREE.pine;
    s.fire.ignite(s, meadow);
    s.fire.ignite(s, wood);
    world.fuel[wood] = Math.max(world.fuel[wood], 80);
    run(s, 24);
    expect(world.fire[wood]).toBeGreaterThan(world.fire[meadow] + 40);
  });

  it('send their smoke down the wind, where everybody leaves before the flames come', () => {
    const s = flat();
    const { world, planet: { smoke } } = s;
    wake(smoke);
    world.grass.fill(255);
    blow(s, 1, 0, 0.5);
    Object.assign(s.fire, { spread: () => undefined });
    for (let y = 112; y < 144; y++) {
      for (let x = 60; x < 76; x++) {
        const i = y * world.w + x;
        s.fire.ignite(s, i);
        world.fire[i] = 255;
        world.fuel[i] = 255;
      }
    }
    run(s, 400);
    expect(smoke.at(100, 128)).toBeGreaterThan(0.1);
    expect(smoke.at(100, 128)).toBeGreaterThan(smoke.at(40, 128) + 0.1);
    const heat = { fireAt: Infinity, fireX: 0, fireY: 0, dragon: 0 };
    let x = 80;
    while (x < 130 && smoke.at(x, 128) > SMOG.dread + 0.02) x += 2;
    smoke.scare(x - 3, 128, heat);
    expect(heat.fireAt).toBeLessThan(REACH);
    // The fire is to the west, so the smoke comes from there.
    expect(heat.fireX).toBeLessThan(x - 3);
    for (const i of [...s.fire.tiles]) s.fire.extinguish(s, i);
    run(s, 900);
    expect(smoke.any).toBe(false);
  });

  it('begin to turn when they are very large, and the whirl sets on fire what it touches', () => {
    const s = flat();
    const { world } = s;
    const told: string[] = [];
    s.events.on('firewhirl', () => told.push('whirl'));
    s.events.on('tornado.began', () => told.push('tornado'));
    world.grass.fill(255);
    const blaze = s.fire.open();
    for (let y = 100; y < 116; y++) for (let x = 100; x < 116; x++) s.fire.ignite(s, y * world.w + x, blaze);
    expect(blaze.burning).toBeGreaterThan(FIRE.whirl.from);
    s.fire['turn'](s, blaze);
    s.fire['turn'](s, blaze);
    run(s, 1);
    expect(told).toEqual(['whirl']);
    const [whirl] = s.tornadoes.list;
    expect(whirl.hot).toBe(true);
    Object.assign(whirl, { x: 180, y: 180, prevX: 180, prevY: 180 });
    for (let y = 150; y < 210; y++) for (let x = 150; x < 210; x++) world.grass[y * world.w + x] = 255;
    run(s, 100);
    let lit = 0;
    for (let y = 150; y < 210; y++) for (let x = 150; x < 210; x++) lit += world.fire[y * world.w + x] !== 0 || world.ash[y * world.w + x] !== 0 ? 1 : 0;
    expect(lit).toBeGreaterThan(3);
  });
});
