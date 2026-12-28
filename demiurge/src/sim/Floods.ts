import { CROP, FLOOD, FOODS, WATER } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { storyOf, valleyOf, type Valley, type WaterSource } from '../physics/Origin';
import { STAND } from '../world/Building';
import { DX, DY, type World } from '../world/World';

/** Land that is under water for a while: a river has left its bed, or the sea has come over the coast. */
export interface Flood {
  readonly id: number;
  /** Where it began. */
  readonly x: number;
  readonly y: number;
  readonly from: number;
  /** Tiles it has taken so far. */
  readonly tiles: number[];
  /** What has brought it. */
  readonly source: WaterSource;
  /** The valley above on the day it came. */
  readonly valley: Valley;
  /** Tiles under water now, and when most of them were. */
  covers: number;
  most: number;
  /** Looks since it has last grown. */
  calm: number;
  /** It has reached its height, and people have heard of it. */
  crested: boolean;
  /** What it has cost so far. */
  fields: number;
  readonly houses: Set<number>;
  readonly towns: Set<number>;
}

/** Water that a river brings down from somewhere above the world: depth above the bed that is held on a tile until a tick. */
interface Spring {
  readonly tile: number;
  readonly depth: number;
  readonly until: number;
}

/**
 * Floods are what the water really does (`physics/Waters`): tiles that are dry on other days stand under water, close to each
 * other. This system finds them, counts what they cost, and tells of them; what makes the water rise is none of its business.
 */
export class Floods implements System {
  readonly id = 'floods';
  readonly every = 2;
  readonly list: Flood[] = [];
  private count = 0;
  private cols = 0;
  private rows = 0;
  /** Per cell: the number of its flood, 0 = none, and tiles under water. */
  private owner = new Int32Array(0);
  private wet = new Uint8Array(0);
  /** Cells with water in them, and a mark for tiles that belong to a flood. */
  private readonly cells: number[] = [];
  private readonly queue: number[] = [];
  private mine = new Uint8Array(0);
  private readonly springs: Spring[] = [];

  init({ world }: Sim): void {
    this.list.length = this.springs.length = this.cells.length = 0;
    this.count = 0;
    this.cols = Math.ceil(world.w / FLOOD.cell);
    this.rows = Math.ceil(world.h / FLOOD.cell);
    this.owner = new Int32Array(this.cols * this.rows);
    this.wet = new Uint8Array(this.cols * this.rows);
    this.mine = new Uint8Array(world.size);
  }

  /** The flood that covers a tile now, or null. */
  at(world: World, i: number): Flood | null {
    if (world.flood[i] < FLOOD.wet) return null;
    const id = this.owner[this.cellOf(world, i)];
    return id === 0 ? null : (this.list.find((flood) => flood.id === id) ?? null);
  }

  tick(s: Sim): void {
    if (this.springs.length > 0) this.swell(s);
    if (s.tick % FLOOD.every >= this.every || (this.list.length === 0 && s.waters.flow.count === 0)) return;
    this.survey(s);
    for (let k = this.list.length - 1; k >= 0; k--) {
      const flood = this.list[k];
      this.follow(s, flood);
      if (flood.covers >= FLOOD.least * FLOOD.over || this.springs.length > 0) continue;
      if (!flood.crested) this.crest(s, flood);
      this.drain(s, flood);
      this.list.splice(k, 1);
    }
  }

  private cellOf(world: World, i: number): number {
    return Math.floor(((i / world.w) | 0) / FLOOD.cell) * this.cols + Math.floor((i % world.w) / FLOOD.cell);
  }

  /** A flood wave comes down the river on tile `at`: for a while it stands `crest` height units above its banks there. Null where no river runs. */
  rise(s: Sim, at: number, crest: number): Flood | null {
    const { world } = s;
    if (world.water[at] !== WATER.river) return null;
    let i = at;
    for (let k = 0; k < FLOOD.along && i >= 0; k++) {
      this.springs.push({ tile: i, depth: bankAbove(world, i) + crest, until: s.tick + FLOOD.rise });
      i = s.waters.beds.above(i);
    }
    return this.begin(s, at, 'rain');
  }

  private swell(s: Sim): void {
    const { waters } = s;
    for (let k = this.springs.length - 1; k >= 0; k--) {
      const { tile, depth, until } = this.springs[k];
      const lacks = depth - waters.depthAt(tile);
      if (lacks > 0) waters.pour(s, tile, lacks);
      if (s.tick >= until) this.springs.splice(k, 1);
    }
  }

  private begin(s: Sim, i: number, source: WaterSource): Flood {
    const flood: Flood = {
      id: ++this.count, x: i % s.world.w, y: (i / s.world.w) | 0, from: s.tick, source, valley: valleyOf(s, i),
      tiles: [], covers: 0, most: 0, calm: 0, crested: false, fields: 0, houses: new Set(), towns: new Set(),
    };
    this.list.push(flood);
    this.owner[this.cellOf(s.world, i)] = flood.id;
    return flood;
  }

  /** Which cells stand under water, and which of them belong together. */
  private survey(s: Sim): void {
    const { cells, wet, owner, queue, cols, rows } = this;
    const { world, waters } = s;
    const { tiles, count } = waters.flow;
    for (const c of cells) wet[c] = 0;
    cells.length = 0;
    for (let k = 0; k < count; k++) {
      const i = tiles[k];
      if (world.flood[i] < FLOOD.wet || world.water[i] !== WATER.none || waters.beds.isBed(i)) continue;
      const c = this.cellOf(world, i);
      if (wet[c]++ === 0) cells.push(c);
    }
    // First those that are known grow, then new ones begin.
    queue.length = 0;
    for (const c of cells) if (owner[c] !== 0) queue.push(c);
    this.spread(cols, rows, 0);
    for (const start of cells) {
      if (owner[start] !== 0) continue;
      queue.length = 0;
      queue.push(start);
      owner[start] = -1;
      const n = this.spread(cols, rows, 0) + wet[start];
      const deepest = this.deepestIn(s, start);
      const source = n < FLOOD.least ? 'rain' : s.waters.sourceOf(s, deepest);
      const id = n < FLOOD.least || (source === 'sea' && this.isTide(s, deepest)) ? 0 : this.begin(s, deepest, source).id;
      for (const c of queue) owner[c] = id;
    }
  }

  /** High water that runs over a beach twice a day is no flood. */
  private isTide({ world, seas }: Sim, i: number): boolean {
    return seas.surgeAt((i % world.w) + 0.5, Math.floor(i / world.w) + 0.5) < FLOOD.surge;
  }

  /** From the cells in the queue to their wet neighbors. Returns the tiles found there. */
  private spread(cols: number, rows: number, found: number): number {
    const { queue, wet, owner } = this;
    for (let head = 0; head < queue.length; head++) {
      const c = queue[head];
      const x = c % cols;
      const y = (c / cols) | 0;
      for (let d = 0; d < 8; d++) {
        const nx = x + DX[d];
        const ny = y + DY[d];
        const n = ny * cols + nx;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows || wet[n] === 0 || owner[n] !== 0) continue;
        owner[n] = owner[c];
        found += wet[n];
        queue.push(n);
      }
    }
    return found;
  }

  private deepestIn({ world }: Sim, cell: number): number {
    const x0 = (cell % this.cols) * FLOOD.cell;
    const y0 = ((cell / this.cols) | 0) * FLOOD.cell;
    let best = y0 * world.w + x0;
    for (let y = y0; y < Math.min(world.h, y0 + FLOOD.cell); y++) {
      for (let x = x0; x < Math.min(world.w, x0 + FLOOD.cell); x++) if (world.flood[y * world.w + x] > world.flood[best]) best = y * world.w + x;
    }
    return best;
  }

  /** Counts its tiles, takes new ones, and tells of it when it has reached its height. */
  private follow(s: Sim, flood: Flood): void {
    const { world, waters } = s;
    const { mine, owner } = this;
    const { tiles, count } = waters.flow;
    const before = flood.covers;
    flood.covers = 0;
    for (let k = 0; k < count; k++) {
      const i = tiles[k];
      if (world.flood[i] < FLOOD.wet || world.isDeep(i) || owner[this.cellOf(world, i)] !== flood.id) continue;
      if (world.water[i] === WATER.none && !waters.beds.isBed(i)) flood.covers++;
      if (mine[i] !== 0) continue;
      mine[i] = 1;
      flood.tiles.push(i);
      this.cover(s, flood, i);
    }
    flood.most = Math.max(flood.most, flood.covers);
    flood.calm = flood.covers > before * (1 + FLOOD.grows) ? 0 : flood.calm + 1;
    if (!flood.crested && flood.covers >= FLOOD.least && (flood.calm >= FLOOD.calm || s.tick - flood.from >= FLOOD.told)) this.crest(s, flood);
  }

  /** Water stands on one more tile. */
  private cover(s: Sim, flood: Flood, i: number): void {
    const { world } = s;
    if (world.crop[i] >= CROP.sown) {
      world.crop[i] = CROP.tilled;
      world.touchGrass(i);
      flood.fields++;
    }
    const b = world.buildings[world.building[i]];
    if (!b || b.stand !== STAND.whole || flood.houses.has(b.id)) return;
    flood.houses.add(b.id);
    // Water in the houses of a town gets into its stores.
    const c = flood.towns.has(b.city) ? null : s.cities.get(b.city);
    flood.towns.add(b.city);
    if (c) for (let g = 0; g < FOODS; g++) c.stock[g] *= 1 - FLOOD.spoils;
  }

  /** The water is as high as it gets: time to tell of it. */
  private crest(s: Sim, flood: Flood): void {
    flood.crested = true;
    if (flood.most < FLOOD.least) return;
    const { world, cities } = s;
    const towns = new Map<number, number>();
    for (const i of flood.tiles) if (world.owner[i] !== 0) towns.set(world.owner[i], (towns.get(world.owner[i]) ?? 0) + 1);
    const most = [...towns].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
    const city = cities.get(most);
    const { x, y, fields } = flood;
    const houses = flood.houses.size;
    s.effects.sound('surge', x + 0.5, y + 0.5);
    s.events.emit('river.flood', city && fields + houses > 0 ? 2 : 1, { name: city?.name ?? '', city: city?.id ?? 0, fields, houses, source: flood.source, story: storyOf(flood.valley, flood.source), year: flood.valley.year + 1 }, city?.x ?? x + 0.5, city?.y ?? y + 0.5);
  }

  /** The water is gone. What it carried stays: good mud. */
  private drain({ world }: Sim, flood: Flood): void {
    const { mine, owner } = this;
    for (const i of flood.tiles) {
      mine[i] = 0;
      if (world.water[i] !== WATER.none) continue;
      world.fertility[i] = Math.min(1, world.fertility[i] + FLOOD.silt * (1 - world.fertility[i]));
    }
    for (let c = 0; c < owner.length; c++) if (owner[c] === flood.id) owner[c] = 0;
  }
}

/** How high the lower of the banks beside a river tile stands above the bed. */
function bankAbove(world: World, i: number): number {
  let low = Infinity;
  for (let d = 0; d < 8; d++) {
    const x = (i % world.w) + DX[d];
    const y = ((i / world.w) | 0) + DY[d];
    if (world.inside(x, y) && world.water[y * world.w + x] === WATER.none) low = Math.min(low, world.height[y * world.w + x] - world.height[i]);
  }
  return low === Infinity ? 0 : Math.max(0, low);
}
