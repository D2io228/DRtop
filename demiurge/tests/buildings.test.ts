import { describe, expect, it } from 'vitest';
import { BUILDING, BUILDINGS, FIRST_RACE, LOOKS_OF_BUILDINGS, RACES, STRUCTURE, yearsToTicks } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { describeBuilding } from '../src/inspect/building';
import { drawBuilding } from '../src/render/art/buildings/plans';
import { ramp } from '../src/render/Palette';
import { STATE } from '../src/sim/Creatures';
import { lineIsFree, passable } from '../src/sim/Ground';
import { clearTree } from '../src/sim/Trees';
import { PHASE, STAND, type Building } from '../src/world/Building';
import { live, meadow, run } from './worlds';

const alone = (s: Sim): void => {
  for (let k = 0; k < FIRST_RACE; k++) s.animals.eraseAll(s, k);
};

/** Puts a finished building near the meadow. */
function put(s: Sim, type: number, race = 0): Building {
  const { x, y } = meadow(s);
  for (let r = 0; r < 12; r++) {
    for (const [dx, dy] of [[r, 0], [0, r], [-r, 0], [0, -r]]) {
      if (!s.buildings.fits(s.world, type, Math.floor(x) + dx, Math.floor(y) + dy)) continue;
      const b = s.buildings.begin(s, { type, race, look: 0, color: 0, x: Math.floor(x) + dx, y: Math.floor(y) + dy, city: 0 });
      s.buildings.finish(s, b);
      return b;
    }
  }
  throw new Error('no place');
}

const tiles = (s: Sim, b: Building): number[] => {
  const list: number[] = [];
  s.buildings.eachTile(s.world, b, (i) => list.push(i));
  return list;
};

describe('buildings', () => {
  it('are drawn for every race, look and stage of life', () => {
    const seen = new Set<string>();
    for (let type = 0; type < BUILDINGS.length; type++) {
      for (let race = 0; race < RACES.length; race++) {
        for (let look = 0; look < LOOKS_OF_BUILDINGS; look++) {
          const { w, h, pixels } = drawBuilding(type, race, look, 0, ramp('linen'));
          expect(w * h).toBe(pixels.length);
          expect(pixels.filter((p) => p !== 0).length).toBeGreaterThan(60);
          if (type === BUILDING.house) seen.add(pixels.join());
        }
        for (const phase of Object.values(PHASE)) expect(drawBuilding(type, race, 0, 1, ramp('linen'), phase).pixels.some((p) => p !== 0)).toBe(true);
      }
    }
    expect(seen.size).toBe(RACES.length * LOOKS_OF_BUILDINGS);
  });

  it('rise in stages, then stand in the way of walkers', () => {
    const s = live('Demiurge');
    const { x, y } = meadow(s);
    const px = Math.floor(x);
    const py = Math.floor(y);
    expect(s.buildings.fits(s.world, BUILDING.house, px, py)).toBe(true);
    const b = s.buildings.begin(s, { type: BUILDING.house, race: 0, look: 0, color: 0, x: px, y: py, city: 0 });
    for (const i of tiles(s, b)) clearTree(s.world, i);
    expect(s.buildings.fits(s.world, BUILDING.house, px + 1, py)).toBe(false);
    expect(b.stand).toBe(STAND.site);
    expect(passable(s.world, tiles(s, b)[0], false)).toBe(true);
    let strokes = 0;
    while (!s.buildings.build(s, b, 0.125)) strokes++;
    expect(strokes).toBe(7);
    expect(tiles(s, b).every((i) => !passable(s.world, i, false))).toBe(true);
    expect(passable(s.world, b.door, false)).toBe(true);
    expect(lineIsFree(s.world, px - 2, py + 0.5, px + 4, py + 0.5, false)).toBe(false);
  });

  it('are walked around', () => {
    const s = live('Demiurge');
    alone(s);
    const b = put(s, BUILDING.hall);
    const i = s.animals.spawn(s, FIRST_RACE, b.x + 1.5, b.y - 1.5, 0);
    const { pool } = s.animals;
    pool.age[i] = 20;
    for (let k = 0; k < 400; k++) {
      s.step();
      expect(s.world.solid[s.world.at(pool.x[i], pool.y[i])]).toBe(0);
    }
  });

  it('throw off whoever lands on the roof', () => {
    const s = live('Demiurge');
    alone(s);
    const b = put(s, BUILDING.hall);
    const i = s.animals.spawn(s, FIRST_RACE, b.x + 1.5, b.y - 0.5, 0);
    s.animals.pool.age[i] = 20;
    s.animals.pool.y[i] = b.y + 1.5;
    s.bodies.launch(s, i, 0, 0, 4);
    run(s, 120);
    expect(s.animals.pool.state[i]).not.toBe(STATE.airborne);
    expect(s.world.solid[s.world.at(s.animals.pool.x[i], s.animals.pool.y[i])]).toBe(0);
  });

  it('burn down, lie in ruins and vanish', () => {
    const s = live('Demiurge');
    const b = put(s, BUILDING.house);
    const plot = tiles(s, b);
    s.world.wet.fill(0);
    // One fire in three dies down before the roof gives way, and nothing burns twice under its ash: then the next one.
    for (let k = 0; k < 1200 && b.stand !== STAND.ruin; k++) {
      if (plot.every((i) => s.world.fire[i] === 0)) for (const i of plot) {
        s.world.ash[i] = 0;
        s.fire.ignite(s, i);
      }
      s.step();
    }
    expect(b.stand).toBe(STAND.ruin);
    expect(s.buildings.list).not.toContain(b);
    expect(passable(s.world, plot[0], false)).toBe(true);
    expect(describeBuilding(s, b).subtitle).toContain('in ruins');
    s.scheduler.regionEdited({ x0: 0, y0: 0, x1: 1, y1: 1 });
    run(s, yearsToTicks(STRUCTURE.ruinYears) + 10);
    expect(plot.every((i) => s.world.building[i] === 0)).toBe(true);
    expect(s.world.buildings[b.id]).toBeNull();
  });

  it('do not survive a meteor, a flood or the eraser', () => {
    const s = live('Demiurge');
    alone(s);
    const first = put(s, BUILDING.store, 2);
    s.meteors.call(first.x + 1, first.y + 1, 3, 1);
    run(s, 80);
    expect(first.stand).toBe(STAND.ruin);
    const second = put(s, BUILDING.house, 2);
    for (const i of tiles(s, second)) s.land.shape(i, s.world.height[i] + (i === second.y * s.world.w + second.x ? 0.3 : 0));
    s.land.update(s, 16);
    expect(second.stand).toBe(STAND.ruin);
    const third = put(s, BUILDING.house, 1);
    s.buildings.erase(s, third.id);
    expect(s.world.buildings[third.id]).toBeNull();
    expect(s.world.building[third.y * s.world.w + third.x]).toBe(0);
  });
});
