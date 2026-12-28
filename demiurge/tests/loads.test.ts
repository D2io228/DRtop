import { describe, expect, it } from 'vitest';
import { ROAD, SPECIES, STAGE, TREE, WATER } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { bearing } from '../src/physics/Loads';
import { bringDown, holdOf } from '../src/physics/Windthrow';
import { flat, run } from './worlds';

const BEAR = SPECIES.findIndex(({ key }) => key === 'bear');

/** A river that runs south through the meadow, with a bridge of this kind in the middle. */
function bridge(level: number): { s: Sim; at: number } {
  const s = flat();
  const { world } = s;
  for (let y = 100; y < 156; y++) world.water[y * world.w + 128] = WATER.river;
  const at = 128 * world.w + 128;
  s.traffic.lay(s, at, level);
  return { s, at };
}

/** So many bears on one tile. */
function crowd(s: Sim, n: number, x: number, y: number): number[] {
  const out: number[] = [];
  for (let k = 0; k < n; k++) {
    const i = s.animals.spawn(s, BEAR, x, y, 0);
    if (i >= 0) out.push(i);
  }
  return out;
}

describe('loads', () => {
  it('a bridge carries a few, creaks, and breaks under a crowd', () => {
    const { s, at } = bridge(ROAD.road);
    let fell = 0;
    s.events.on('bridge.fell', ({ data }) => (fell = Number(data?.n)));
    crowd(s, 2, 128.5, 128.5);
    s.loads.tick(s);
    expect(s.loads.on(at)).toBeCloseTo(6, 1);
    expect(s.world.road[at]).toBe(ROAD.road);
    crowd(s, 3, 128.5, 128.5);
    s.loads.tick(s);
    expect(s.world.road[at]).toBe(ROAD.none);
    expect(s.loads.bridges).toBe(1);
    run(s, 1);
    expect(fell).toBe(5);
  });

  it('stone carries what planks do not, and high water weakens both', () => {
    const [wood, stone] = [bridge(ROAD.road), bridge(ROAD.stone)];
    crowd(stone.s, 5, 128.5, 128.5);
    stone.s.loads.tick(stone.s);
    expect(stone.s.world.road[stone.at]).toBe(ROAD.stone);
    const dry = bearing(wood.s.world, wood.at);
    wood.s.world.flood[wood.at] = 120;
    expect(bearing(wood.s.world, wood.at)).toBeLessThan(dry * 0.8);
  });

  it('ice breaks under a herd where it carries one, and twice the thickness carries four times as much', () => {
    const s = flat();
    const { world } = s;
    for (let y = 110; y < 146; y++) for (let x = 110; x < 146; x++) Object.assign(world.water, { [y * world.w + x]: WATER.lake });
    const i = 128 * world.w + 128;
    const lay = (thick: number): void => {
      for (let y = 110; y < 146; y++) for (let x = 110; x < 146; x++) world.ice[y * world.w + x] = thick;
    };
    lay(100);
    const thin = bearing(world, i);
    lay(200);
    expect(bearing(world, i) / thin).toBeCloseTo(4, 1);
    crowd(s, 4, 128.5, 128.5);
    s.loads.tick(s);
    expect(world.ice[i]).toBe(200);
    lay(100);
    s.loads.tick(s);
    expect(world.ice[i]).toBe(0);
    expect(s.loads.holes).toBe(1);
  });

  it('trunks fall with the wind and the way the ground falls, and soft slopes hold them badly', () => {
    const s = flat();
    const { world } = s;
    const i = 128 * world.w + 128;
    const sides: number[] = [];
    Object.assign(s.effects, { fell: (_x: number, _y: number, _k: number, _g: number, side: number) => sides.push(side) });
    const plant = (rise: number): void => {
      for (let x = 120; x < 137; x++) for (let y = 126; y < 131; y++) world.height[y * world.w + x] = 0.55 + (x - 128) * rise;
      world.treeSpecies[i] = TREE.oak;
      world.treeStage[i] = STAGE.mature;
      world.treeAge[i] = 255;
    };
    plant(0);
    bringDown(s, i, { x: 1, y: 0 }, 1);
    // Up in the east: a weak wind from the west does not get it to fall uphill.
    plant(0.09);
    world.soak[i] = 255;
    const steep = holdOf(world, i);
    bringDown(s, i, { x: 0.3, y: 0 }, 0.3);
    expect(sides).toEqual([1, -1]);
    plant(0);
    expect(steep).toBeLessThan(holdOf(world, i));
  });
});
