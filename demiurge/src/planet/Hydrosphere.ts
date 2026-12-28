import { CHUNK, HYDROSPHERE as H, SEA, TICKS_PER_YEAR, TIDE, WATER } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { World } from '../world/World';

/** Where the water of the world is, in height units × tiles. */
export interface Books { sea: number; lakes: number; ice: number; ground: number; soil: number; snow: number }

export const totalOf = (b: Books): number => b.sea + b.lakes + b.ice + b.ground + b.soil + b.snow;

/** Where the highest water of an ordinary year ends: nobody who lives by the sea builds or sows below it. */
export const HIGH_TIDE = SEA + TIDE.height * (1 + TIDE.bay / 2);

/** The tide at a tick on an open coast: high water twice a day, most of all around the equinoxes. */
export function tideAt(tick: number): number {
  const year = Math.cos((tick / TICKS_PER_YEAR) * Math.PI * 4 - Math.PI / 2 - 0.3);
  return TIDE.height * (TIDE.neap + (1 - TIDE.neap) * Math.max(0, year)) * Math.cos((tick / TIDE.ticks) * Math.PI * 2);
}

/**
 * All the water there is. What is not bound in ice, lakes, snow and ground lies in the sea, and that gives its level.
 * Heights are measured from the surface of the sea: when it rises, everything else goes down by as much.
 */
export class Hydrosphere implements System {
  readonly id = 'hydrosphere';
  readonly every = H.every;
  /** All of it, as counted when the world began. */
  total = 0;
  books: Books = blank();
  /** How far the sea has risen since then. */
  level = 0;
  /** Level that was in the news last. */
  private told = 0;
  private next: Books = blank();
  private part = 0;
  /** Tiles of the sea counted so far, and those of its deep; the same of the last full count. */
  private tiles = 0;
  private deep = 0;
  private wide = 0;
  private low = 0;
  /** Volume of the sea as it should be, had nobody put land into it. */
  private expected = 0;
  /** What the next step still has to do, and the chunk whose shores follow the last one; -1 = none. */
  private due = 0;
  private sink = 0;
  private shore = -1;
  private stepped = 0;
  private warm = 0;
  /** Earth that has been put into the sea since the last run, and where. */
  private put = 0;
  private putX = 0;
  private putY = 0;

  init(s: Sim): void {
    this.level = this.told = this.due = this.sink = this.stepped = this.put = this.part = this.total = 0;
    this.shore = -1;
    this.next = blank();
    this.warm = s.climes.offset;
  }

  tick(s: Sim): void {
    if (this.total === 0) this.begin(s);
    this.splash(s);
    if (this.shore >= 0) this.follow(s);
    this.count(s, this.part);
    if (++this.part < H.parts) return;
    this.part = 0;
    this.close(s);
    this.move(s);
  }

  /** The first full count, once everything else in the world is in its place. */
  private begin(s: Sim): void {
    for (let k = 0; k < H.parts; k++) this.count(s, k);
    this.expected = this.next.sea;
    this.close(s);
    this.total = totalOf(this.books);
    this.due = 0;
  }

  /** Do the shores still follow the last step? */
  get moving(): boolean {
    return this.shore >= 0;
  }

  /** Earth goes into the water, or out of it. The sea has to go somewhere. */
  displace(world: World, i: number, by: number): void {
    if (by <= 0) return;
    this.put += by;
    this.putX += by * ((i % world.w) + 0.5);
    this.putY += by * (Math.floor(i / world.w) + 0.5);
  }

  private splash(s: Sim): void {
    const { put, putX, putY } = this;
    this.put = this.putX = this.putY = 0;
    const { from, high, most, radius } = H.heave;
    if (put < from) return;
    s.waters.heave(s, putX / put, putY / put, Math.min(radius[1], radius[0] + Math.sqrt(put) * 5), Math.min(most, high * Math.sqrt(put / from)));
  }

  /** One part of the tiles goes into the books. */
  private count({ world, seasons }: Sim, part: number): void {
    const { size, water, height, level, soak } = world;
    const { next } = this;
    const { line } = seasons;
    const from = Math.floor((size * part) / H.parts);
    const to = Math.floor((size * (part + 1)) / H.parts);
    for (let i = from; i < to; i++) {
      if (water[i] === WATER.ocean) {
        const depth = SEA - height[i];
        next.sea += depth;
        this.tiles++;
        if (depth > H.deep) this.deep++;
        continue;
      }
      if (water[i] === WATER.lake) next.lakes += Math.max(0, level[i] - height[i]);
      else next.soil += (soak[i] / 255) * H.soil;
      const cover = line - world.temperature[i];
      if (cover > 0) next.snow += Math.min(1, cover / 3) * H.snow;
      next.ground += world.groundAt(i) * H.aquifer;
    }
  }

  /** The count is complete: what is missing is what the sea still has to give, or to take. */
  private close(s: Sim): void {
    const { next, tiles, deep } = this;
    this.next = blank();
    this.wide = tiles;
    this.low = deep;
    this.tiles = this.deep = 0;
    // Warm water takes more room: there is less of it in the same sea.
    const swells = 1 + H.swells * (s.climes.offset - this.warm);
    const volume = next.sea;
    next.sea = volume / swells;
    next.ice = s.planet.glaciers.volume;
    this.books = next;
    this.due = this.sink = 0;
    if (tiles < s.world.size * H.sea) return;
    const missing = this.total - totalOf(next);
    // The floor of the deep sea gives way to new land. What it takes in is not left for the shores.
    const room = deep > 0 ? Math.min(Math.max(0, this.expected - volume) * H.yields, Math.max(0, missing)) : 0;
    this.expected = volume;
    this.sink = deep > 0 ? room / deep : 0;
    this.due = ((missing - room) * swells) / tiles;
  }

  private move(s: Sim): void {
    const { world, land, planet } = s;
    const year = s.tick / TICKS_PER_YEAR;
    const most = Math.min(H.step * 1.6, (year - this.stepped) * H.perYear);
    if (this.shore >= 0 || land.busy || most < H.step || (Math.abs(this.due) < H.step && this.sink < H.step / 4)) return;
    const by = Math.abs(this.due) < H.step ? 0 : Math.max(-most, Math.min(most, this.due));
    this.stepped = year;
    const { size, height, level, water, heaps } = world;
    for (let i = 0; i < size; i++) {
      if (water[i] === WATER.ocean) height[i] -= SEA - height[i] > H.deep ? by + this.sink : by;
      else {
        height[i] -= by;
        level[i] -= by;
      }
    }
    for (const [i, bed] of heaps) heaps.set(i, bed - by);
    planet.relief.shifted(by);
    s.waterWatch.shifted(s, by);
    this.expected += by * this.wide + this.sink * this.low;
    this.level += by;
    this.shore = 0;
    this.report(s);
  }

  /** The shores follow, chunk by chunk. */
  private follow(s: Sim): void {
    const { world, land } = s;
    const chunks = world.chunksX * world.chunksY;
    for (let n = Math.ceil(chunks / 48); n > 0 && this.shore < chunks; n--, this.shore++) {
      const x0 = (this.shore % world.chunksX) * CHUNK;
      const y0 = Math.floor(this.shore / world.chunksX) * CHUNK;
      const x1 = Math.min(world.w, x0 + CHUNK);
      const y1 = Math.min(world.h, y0 + CHUNK);
      for (let y = y0; y < y1; y++) for (let i = y * world.w + x0, end = y * world.w + x1; i < end; i++) land.settle(i, world.height[i]);
      land.refresh(s);
    }
    if (this.shore < chunks) return;
    this.shore = -1;
    land.owe();
  }

  private report(s: Sim): void {
    if (Math.abs(this.level - this.told) < H.news) return;
    const up = this.level > this.told;
    this.told = this.level;
    s.events.emit(up ? 'sea.risen' : 'sea.fallen', 2, { level: Math.round(this.level * 1e4) / 1e4 });
  }
}

function blank(): Books {
  return { sea: 0, lakes: 0, ice: 0, ground: 0, soil: 0, snow: 0 };
}
