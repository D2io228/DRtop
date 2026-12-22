import { HYDRO, SEA, WATER } from '../engine/config';
import type { World } from './World';

/** Kinds of area that are flooded separately. */
const LAND = 1;
const LAKE = 2;
const OCEAN = 3;

const kindOf = (water: number): number =>
  water === WATER.ocean ? OCEAN : water === WATER.lake ? LAKE : LAND;

interface FoundLake {
  tiles: number;
  /** A tile in its middle. */
  x: number;
  y: number;
  /** Id of the lake that was here before. */
  former: number;
}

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
    const lakes: FoundLake[] = [];
    let work = 0;
    for (let start = 0; start < world.size; start++) {
      if (label[start] !== 0 || water[start] === WATER.ocean) continue;
      const lake = water[start] === WATER.lake;
      const id = lake ? -(lakes.length + 1) : lands.length + 1;
      const tiles = this.flood(start, id);
      if (lake) {
        const middle = this.queue[tiles >> 1];
        lakes.push({ tiles, x: middle % w, y: (middle / w) | 0, former: this.formerLake(tiles) });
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

  /** The old lake that covers most of the first `n` tiles in the queue; 0 = none. */
  private formerLake(n: number): number {
    const { world, queue } = this;
    const votes = new Map<number, number>();
    let best = 0;
    for (let k = 0; k < n; k++) {
      const id = world.landmass[queue[k]];
      if (id >= 0) continue;
      const count = (votes.get(id) ?? 0) + 1;
      votes.set(id, count);
      if (best === 0 || count > (votes.get(best) ?? 0)) best = id;
    }
    return best;
  }

  /** A lake that lies where an old one was keeps its name; new ones stay unnamed here. */
  private nameLakes(found: FoundLake[]): void {
    const { lakes } = this.world;
    const old = lakes.splice(0, lakes.length);
    // Of the parts of a divided lake the largest one keeps the name.
    const bySize = [...found].sort((a, b) => b.tiles - a.tiles);
    const names = new Map<FoundLake, string>();
    for (const lake of bySize) {
      const former = old[-lake.former - 1];
      if (!former || former.name === '') continue;
      names.set(lake, former.name);
      former.name = '';
    }
    for (const lake of found) lakes.push({ name: names.get(lake) ?? '', tiles: lake.tiles, x: lake.x, y: lake.y });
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
