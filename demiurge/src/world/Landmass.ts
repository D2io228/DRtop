import { HYDRO, SEA, WATER } from '../engine/config';
import type { World } from './World';

/** Kinds of area that are flooded separately. */
const LAND = 1;
const LAKE = 2;
const OCEAN = 3;

const kindOf = (water: number): number =>
  water === WATER.ocean ? OCEAN : water === WATER.lake ? LAKE : LAND;

/**
 * Labels connected land (> 0) and lakes (< 0) by flood fill over the four direct neighbors:
 * walkers cannot squeeze through a diagonal gap either. Works in slices; ids change at the end.
 */
export class Landmass {
  private readonly queue: Int32Array;
  private readonly label: Int32Array;

  constructor(private readonly world: World) {
    this.queue = new Int32Array(world.size);
    this.label = new Int32Array(world.size);
  }

  *run(): Generator<number> {
    const { world, label } = this;
    const { water, w } = world;
    label.fill(0);
    const lands: number[] = [];
    const lakes: Array<{ tiles: number; x: number; y: number }> = [];
    let work = 0;
    for (let start = 0; start < world.size; start++) {
      if (label[start] !== 0 || water[start] === WATER.ocean) continue;
      const lake = water[start] === WATER.lake;
      const id = lake ? -(lakes.length + 1) : lands.length + 1;
      const tiles = this.flood(start, id);
      if (lake) {
        const middle = this.queue[tiles >> 1];
        lakes.push({ tiles, x: middle % w, y: (middle / w) | 0 });
      } else lands.push(tiles);
      work += tiles;
      if (work > 16384) {
        work = 0;
        yield start / world.size;
      }
    }
    world.landmass.set(label);
    world.landmassTiles = lands;
    this.nameLakes(lakes);
  }

  /** Lakes that still overlap their old place keep their name; new ones stay unnamed here. */
  private nameLakes(found: Array<{ tiles: number; x: number; y: number }>): void {
    const { lakes } = this.world;
    const old = lakes.splice(0, lakes.length);
    for (const lake of found) {
      let name = '';
      for (const former of old) {
        if (former.name === '' || former.used) continue;
        const i = this.world.index(former.x, former.y);
        if (this.world.landmass[i] === -(lakes.length + 1)) {
          name = former.name;
          former.used = true;
          break;
        }
      }
      lakes.push({ ...lake, name, used: false });
    }
  }

  private flood(start: number, id: number): number {
    const { world, queue, label } = this;
    const { w, water, size } = world;
    const kind = kindOf(water[start]);
    let tail = 0;
    queue[tail++] = start;
    label[start] = id;
    for (let head = 0; head < tail; head++) {
      const i = queue[head];
      const x = i % w;
      if (x > 0 && label[i - 1] === 0 && kindOf(water[i - 1]) === kind) {
        label[i - 1] = id;
        queue[tail++] = i - 1;
      }
      if (x < w - 1 && label[i + 1] === 0 && kindOf(water[i + 1]) === kind) {
        label[i + 1] = id;
        queue[tail++] = i + 1;
      }
      if (i >= w && label[i - w] === 0 && kindOf(water[i - w]) === kind) {
        label[i - w] = id;
        queue[tail++] = i - w;
      }
      if (i < size - w && label[i + w] === 0 && kindOf(water[i + w]) === kind) {
        label[i + w] = id;
        queue[tail++] = i + w;
      }
    }
    return tail;
  }

  /** Before the rivers: sinks specks of land in the sea and fills specks of sea in the land. */
  tidyCoast(): void {
    const { world, label } = this;
    const { height, water, size } = world;
    for (let i = 0; i < size; i++) water[i] = height[i] < SEA ? WATER.ocean : WATER.none;
    label.fill(0);
    for (let start = 0; start < size; start++) {
      if (label[start] !== 0) continue;
      const tiles = this.flood(start, 1);
      if (tiles >= HYDRO.minTiles) continue;
      const land = water[start] === WATER.none;
      for (let k = 0; k < tiles; k++) height[this.queue[k]] = land ? SEA - 0.004 : SEA + 0.003;
    }
    water.fill(WATER.none);
  }

  /** After the lakes: specks of land inside a lake go under. */
  drownIslets(): void {
    const { world, label, queue } = this;
    const { height, water, level, size, w } = world;
    label.fill(0);
    for (let start = 0; start < size; start++) {
      if (label[start] !== 0 || kindOf(water[start]) !== LAND) continue;
      const tiles = this.flood(start, 1);
      if (tiles >= HYDRO.minTiles) continue;
      const x = start % w;
      const side = x > 0 ? start - 1 : start + 1;
      const beside = water[side] !== WATER.none && water[side] !== WATER.river ? side : Math.max(0, start - w);
      for (let k = 0; k < tiles; k++) {
        const i = queue[k];
        water[i] = water[beside];
        level[i] = level[beside];
        height[i] = Math.min(height[i], level[beside] - HYDRO.lakeMinDepth);
        world.touch(i);
      }
    }
  }
}
