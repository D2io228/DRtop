import { describe, expect, it } from 'vitest';
import { STAGE, TICKS_PER_SEASON, TICKS_PER_YEAR, TREE, WATER } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { setTree } from '../src/sim/Trees';
import { calm, live, run } from './worlds';

const countTrees = ({ world }: Sim): number =>
  world.treeStage.reduce((n, stage) => n + (stage >= STAGE.sapling && stage <= STAGE.old ? 1 : 0), 0);

describe('wild nature', () => {
  it('spreads forests, burns some of them and keeps the tree count right', () => {
    const sim = live('forest');
    const before = sim.world.treeCount;
    expect(before).toBe(countTrees(sim));
    run(sim, TICKS_PER_YEAR * 15);
    expect(sim.vegetation.sown).toBeGreaterThan(200);
    expect(sim.world.treeCount).toBe(countTrees(sim));
    expect(sim.world.treeCount).toBeGreaterThan(before);
    expect(sim.storms.strikes).toBeGreaterThan(0);
    expect(sim.world.treeStage.filter((stage, i) => stage !== STAGE.none && sim.world.water[i] !== WATER.none)).toHaveLength(0);
  }, 90_000);

  it('tells growing grass apart from changed ground', () => {
    const { world } = live('meadow', { kind: 'grassland' });
    const i = 40 * world.w + 40;
    const chunk = world.chunksX + 1;
    const [ground, grass, version] = [world.groundVersion[chunk], world.grassVersion[chunk], world.version];
    world.touchGrass(i);
    expect([world.groundVersion[chunk], world.grassVersion[chunk], world.version]).toEqual([ground, grass + 1, version + 1]);
    world.touch(i);
    expect([world.groundVersion[chunk], world.grassVersion[chunk], world.version]).toEqual([ground + 1, grass + 1, version + 2]);
  });

  it('repeats exactly with the same seed', () => {
    const [a, b] = [live('twin'), live('twin')];
    run(a, TICKS_PER_YEAR * 3);
    run(b, TICKS_PER_YEAR * 3);
    expect(a.world.treeStage).toEqual(b.world.treeStage);
    expect(a.world.grass).toEqual(b.world.grass);
    expect(a.animals.pool.x).toEqual(b.animals.pool.x);
    expect(a.ecology.counts).toEqual(b.ecology.counts);
    expect(a.rng.getState()).toEqual(b.rng.getState());
  }, 30_000);
});

describe('fire', () => {
  const prairie = (): Sim => {
    const sim = calm(live('prairie', { kind: 'grassland' }));
    run(sim, TICKS_PER_SEASON + 10);
    return sim;
  };
  const middle = (sim: Sim): number => (sim.world.h / 2) * sim.world.w + sim.world.w / 2;

  it('runs through summer grass, reports itself, and leaves ash that does not burn again', () => {
    const sim = prairie();
    const news: string[] = [];
    sim.events.on('fire.started', () => news.push('started'));
    sim.events.on('fire.ended', () => news.push('ended'));
    const i = middle(sim);
    setTree(sim.world, i, TREE.oak, STAGE.mature);
    for (const near of [i, i + 1, i - 1, i + sim.world.w]) sim.fire.ignite(sim, near);
    run(sim, 240);
    expect(sim.world.fire[i]).toBe(0);
    expect(sim.world.treeStage[i]).toBe(STAGE.charred);
    expect(sim.world.ash[i]).toBeGreaterThan(200);
    expect(sim.world.grass[i]).toBeLessThan(40);
    expect(sim.fire.ignite(sim, i)).toBe(false);
    for (let guard = 0; sim.fire.tiles.length > 0 && guard < 40; guard++) run(sim, 200);
    expect(sim.fire.tiles).toHaveLength(0);
    if (sim.fire.largest > 60) expect(news).toEqual(['started', 'ended']);
  });

  it('becomes one fire where many meet, and all of them end', () => {
    const sim = prairie();
    const started: number[] = [];
    let ended = 0;
    sim.events.on('fire.started', ({ data }) => started.push(Number(data?.tiles)));
    sim.events.on('fire.ended', () => ended++);
    const i = middle(sim);
    const { w } = sim.world;
    // Every one of them is a fire of its own at first.
    for (let y = -6; y <= 6; y += 2) for (let x = -6; x <= 6; x += 2) sim.fire.ignite(sim, i + y * w + x);
    for (let guard = 0; sim.fire.tiles.length > 0 && guard < 40; guard++) run(sim, 200);
    expect(sim.fire.tiles).toHaveLength(0);
    run(sim, 1);
    expect(ended).toBe(started.length);
    expect(sim.fire.largest).toBeGreaterThan(20);
    expect(sim.fire.largest).toBeLessThanOrEqual(sim.fire.burnt);
  });

  it('is put out by rain, which then keeps the ground from burning', () => {
    const sim = prairie();
    const i = middle(sim);
    expect(sim.fire.ignite(sim, i)).toBe(true);
    Object.assign(sim.rain, { x: sim.world.w / 2, y: sim.world.h / 2, radius: 6, falling: 1 });
    run(sim, 60);
    sim.rain.falling = 0;
    expect(sim.fire.tiles).toHaveLength(0);
    expect(sim.fire.ignite(sim, i + 2)).toBe(false);
    // The puddles have to go first.
    run(sim, TICKS_PER_SEASON * 4);
    expect(sim.world.wet[i + 2]).toBe(0);
  });

  it('does not touch water', () => {
    const sim = live('coast');
    for (let i = 0; i < sim.world.size; i += 97) {
      if (sim.world.water[i] !== WATER.none) expect(sim.fire.ignite(sim, i)).toBe(false);
    }
  });
});
