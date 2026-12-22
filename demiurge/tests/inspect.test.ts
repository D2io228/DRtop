import { describe, expect, it } from 'vitest';
import { PRESS, SEA, SPECIE, STAGE, WATER } from '../src/engine/config';
import { Gesture } from '../src/engine/Gesture';
import type { Sim } from '../src/engine/Sim';
import { describeCreature } from '../src/inspect/creature';
import type { InspectorModel, InspectorRow } from '../src/inspect/model';
import { describeTile } from '../src/inspect/tile';
import { STATE } from '../src/sim/Creatures';
import { toMeters } from '../src/world/World';
import { clearing, god } from './god';
import { live, run } from './worlds';

const row = (model: InspectorModel, label: string): InspectorRow => {
  const found = model.sections.flatMap(({ rows }) => rows).find((r) => r.label === label);
  if (!found) throw new Error(`no row ${label} in ${model.title}`);
  return found;
};
/** Every word a model shows. */
const words = ({ title, subtitle, sections }: InspectorModel): string =>
  [title, subtitle, ...sections.flatMap(({ label, rows }) => [label, ...rows.flatMap((r) => [r.label, r.value, r.why ?? ''])])].join(' | ');

describe('inspector', () => {
  const sim: Sim = live('gazette');
  run(sim, 300);

  it('describes every tile completely', () => {
    const { world } = sim;
    const titles = new Set<string>();
    for (let i = 0; i < world.size; i += 37) {
      const model = describeTile(sim, i);
      titles.add(model.title);
      expect(words(model)).not.toMatch(/undefined|NaN|Infinity|\{|\}/);
      for (const { bar } of model.sections.flatMap(({ rows }) => rows)) {
        if (bar === undefined) continue;
        expect(bar).toBeGreaterThanOrEqual(0);
        expect(bar).toBeLessThanOrEqual(1);
      }
    }
    expect(titles.size).toBeGreaterThan(8);
  });

  it('tells the numbers of the world', () => {
    const { world } = sim;
    let i = 0;
    while (world.water[i] !== WATER.none || world.treeStage[i] !== STAGE.mature) i++;
    const model = describeTile(sim, i);
    expect(row(model, 'Elevation').value).toBe(`${Math.round(toMeters(world.height[i])).toLocaleString('en')} m`);
    expect(row(model, 'Temperature').value).toBe(`${Math.round(world.temperature[i])} °C`.replace('-', '−'));
    expect(row(model, 'Moisture').value).toBe(`${Math.round(world.moistureAt(i) * 100)} %`);
    expect(row(model, 'Fertility').value).toBe(`${Math.round(world.fertilityAt(i) * 100)} %`);
    expect(row(model, 'Tree').value).not.toBe('None');
  });

  it('describes every animal, and only looks', () => {
    const { pool } = sim.animals;
    const dice = sim.rng.getState();
    const before = [pool.x, pool.hunger, pool.state, pool.action, pool.until].map((a) => a.slice());
    let seen = 0;
    for (let i = 0; i < pool.count; i++) {
      if (pool.alive[i] === 0) continue;
      const model = describeCreature(sim, i, false);
      expect(words(model)).not.toMatch(/undefined|NaN|Infinity|\{|\}/);
      if (pool.state[i] !== STATE.dead) {
        expect(row(model, 'Hunger').value).toBe(`${Math.round(pool.hunger[i] * 100)} %`);
        expect(row(model, 'Health').value).toBe(`${Math.round(Math.max(0, pool.health[i]) * 100)} %`);
      }
      seen++;
    }
    expect(seen).toBeGreaterThan(100);
    expect(sim.rng.getState()).toEqual(dice);
    expect([pool.x, pool.hunger, pool.state, pool.action, pool.until].map((a) => a.slice())).toEqual(before);
  });

  it('selects animals before ground, follows, and lets go of the dead', () => {
    const { pool } = sim.animals;
    const hand = god(sim);
    const [x, y] = clearing(sim, 6, (i) => sim.world.water[i] === WATER.none);
    const deer = sim.animals.spawn(sim, SPECIE.deer, x, y);
    hand.use('inspect');
    hand.stroke([[pool.x[deer], pool.y[deer] - 0.45]]);
    expect(hand.selection.slot(sim)).toBe(deer);
    expect(hand.shell.settingsOpen).toBe(false);
    hand.selection.toggleFollow();
    expect(hand.camera.following).toBe(true);
    expect(hand.selection.model(sim)?.actions[0].active).toBe(true);
    pool.release(deer);
    expect(hand.selection.model(sim)).toBeNull();
    expect(hand.selection.empty).toBe(true);
    expect(hand.camera.following).toBe(false);
    hand.stroke([[x + 4.5, y + 4.5]]);
    expect(hand.selection.empty).toBe(false);
  });
});

describe('gesture', () => {
  it('sees a click that begins and ends between two frames', () => {
    const g = new Gesture();
    g.move(1, 5, 6, 0);
    g.down(1, 5, 6, 1);
    g.up(1, 0);
    expect([g.pressed, g.released, g.buttons, g.pressX, g.pressY]).toEqual([1, 1, 0, 5, 6]);
    g.consume(16);
    expect([g.pressed, g.released]).toEqual([0, 0]);
  });

  it('knows a second finger, a long press and a drag', () => {
    const g = new Gesture();
    g.down(1, 10, 10, 1, true);
    g.consume(300);
    g.consume(300);
    expect(g.heldMs).toBeGreaterThan(PRESS.longMs);
    expect(g.travel).toBe(0);
    g.move(1, 30, 10, 1);
    expect(g.travel).toBe(20);
    g.down(2, 60, 10, 1, true);
    expect(g.shared).toBe(true);
    g.up(2, 1);
    expect(g.shared).toBe(true);
    g.up(1, 0);
    g.down(3, 1, 1, 1, true);
    expect(g.shared).toBe(false);
  });

  it('touch: a tap dabs once, a second finger stops the stroke, a long press inspects', () => {
    const sim = live('fingers', { kind: 'grassland' });
    const hand = god(sim);
    const { biomeOverride, w } = sim.world;
    const painted = (): number => biomeOverride.reduce((n, b) => n + (b !== 0 ? 1 : 0), 0);
    hand.use('sand', 1);
    hand.gesture.down(1, 100, 100, 1, true);
    hand.frames(3);
    expect(painted()).toBe(0);
    hand.gesture.up(1, 0);
    hand.frames(1);
    expect(painted()).toBe(1);
    expect(biomeOverride[100 * w + 100]).not.toBe(0);
    hand.gesture.down(1, 120, 100, 1, true);
    hand.gesture.down(2, 140, 100, 1, true);
    hand.gesture.move(1, 125, 110, 1);
    hand.frames(5);
    hand.gesture.up(2, 1);
    hand.gesture.up(1, 0);
    hand.frames(2);
    expect(painted()).toBe(1);
    hand.gesture.down(1, 130, 130, 1, true);
    hand.frames(40);
    hand.gesture.up(1, 0);
    hand.frames(2);
    expect(painted()).toBe(1);
    expect(hand.selection.empty).toBe(false);
  });
});

describe('dams', () => {
  it('a valley closed with earth fills up behind the wall', () => {
    const sim = live('reservoir');
    const { world } = sim;
    const { w } = world;
    const hand = god(sim);
    // The mightiest river tile some way above the sea.
    let best = -1;
    for (let i = 0; i < world.size; i++) {
      if (world.water[i] !== WATER.river || world.height[i] < SEA + 0.04) continue;
      if (best < 0 || world.flow[i] > world.flow[best]) best = i;
    }
    const x = (best % w) + 0.5;
    const y = ((best / w) | 0) + 0.5;
    const lakes = (): number => world.water.reduce((n, kind) => n + (kind === WATER.lake ? 1 : 0), 0);
    const before = lakes();
    hand.use('raise', 9);
    hand.powers.setStrength(4);
    for (let pass = 0; pass < 4; pass++) hand.stroke([[x - 14, y - 6], [x, y], [x + 14, y - 6]], 3);
    sim.land.finish(sim);
    // Either a lake grows behind it, or the river has found another way around.
    expect(world.water[best] === WATER.none || lakes() > before + 8).toBe(true);
  });
});
