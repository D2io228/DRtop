import { splitMouths } from './Arms';
import { AQUIFER, HYDRO, REFERENCE_AREA, SEA, WATER } from '../engine/config';
import { Heap } from './Heap';
import { DX, DY, NO_FLOW, type World } from './World';

/** Mask: tiles worked on between two chances to pause. */
const SLICE = 32767;

/**
 * Drainage of the whole map: which water is sea, where lakes stand and how rivers run.
 * Priority-flood depression filling with epsilon (Barnes, Lehman and Mulla, 2014). The tile that
 * floods a neighbor first is its lowest way out, so those links form a tree in which every tile
 * reaches the sea: rivers cannot end anywhere else.
 */
export class Hydrology {
  /** Surface with every depression filled up to its spill point. */
  readonly fill: Float32Array;
  private readonly heap: Heap;
  private readonly order: Int32Array;
  private readonly pit: Int32Array;
  private readonly closed: Uint8Array;
  private readonly flow: Float32Array;
  /** Results are built here and committed at once: a live edit never shows half-drawn rivers. */
  private readonly water: Uint8Array;
  private readonly level: Float32Array;
  private readonly flowDir: Uint8Array;
  /** Tiles that have just become rivers. */
  private readonly fresh = new Set<number>();
  /** The land as rivers see it. */
  private ground: Float32Array;

  constructor(private readonly world: World) {
    const n = world.size;
    this.water = new Uint8Array(n);
    this.level = new Float32Array(n);
    this.flowDir = new Uint8Array(n);
    this.fill = new Float32Array(n);
    this.heap = new Heap(n);
    this.order = new Int32Array(n);
    this.pit = new Int32Array(n);
    this.closed = new Uint8Array(n);
    this.flow = new Float32Array(n);
    this.ground = world.height;
  }

  /**
   * `shape` levels puddles and carves beds, `check` runs again over the finished terrain, `live`
   * follows an edit: heights stay, only new streams dig themselves in.
   */
  *run(mode: 'shape' | 'check' | 'live'): Generator<number> {
    const reshape = mode === 'shape';
    const { world, fill, heap, order, pit, closed, flow, water, level, flowDir } = this;
    const { w, h } = world;
    const n = world.size;
    this.ground = this.bare();
    const height = this.ground;

    this.floodSea();
    yield 0.1;

    heap.clear();
    closed.fill(0);
    let done = 0;
    for (let i = 0; i < n; i++) {
      if (water[i] !== WATER.ocean) continue;
      closed[i] = 1;
      fill[i] = SEA;
      flowDir[i] = NO_FLOW;
      order[done++] = i;
    }
    // Seeds: the shore of the sea, or the edge of the map in a world without any.
    const hasSea = done > 0;
    for (let i = 0; i < n; i++) {
      const x = i % w;
      const y = (i / w) | 0;
      const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
      if (hasSea ? closed[i] === 1 && this.touchesOpen(x, y) : edge) {
        if (!hasSea) {
          closed[i] = 1;
          fill[i] = height[i];
          flowDir[i] = NO_FLOW;
          order[done++] = i;
        }
        heap.push(fill[i], i);
      }
    }
    yield 0.2;

    let pitHead = 0;
    let pitTail = 0;
    let steps = 0;
    while (heap.size > 0 || pitHead < pitTail) {
      const i = pitHead < pitTail ? pit[pitHead++] : heap.pop();
      if (pitHead === pitTail) pitHead = pitTail = 0;
      const x = i % w;
      const y = (i / w) | 0;
      const spill = fill[i] + HYDRO.epsilon;
      for (let d = 0; d < 8; d++) {
        const nx = x + DX[d];
        const ny = y + DY[d];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (closed[j] !== 0) continue;
        closed[j] = 1;
        flowDir[j] = (d + 4) & 7;
        order[done++] = j;
        if (height[j] <= spill) {
          fill[j] = spill;
          pit[pitTail++] = j;
        } else {
          fill[j] = height[j];
          heap.push(fill[j], j);
        }
      }
      if ((++steps & 2047) === 0) yield 0.2 + (0.5 * done) / n;
    }

    // Children come after their parents in `order`, so walking it backwards adds up catchments.
    const { moisture, spring } = world;
    const riverFlow = this.riverThreshold();
    // Without natural rivers rain seeps away, and only springs feed streams.
    const rain = this.hasRivers() ? 1 : 0;
    for (let i = 0; i < n; i++) {
      flow[i] = rain * (0.35 + moisture[i] * 1.3) * (height[i] < SEA ? 0.4 : 1) * (AQUIFER.feeds[0] + AQUIFER.feeds[1] * world.groundAt(i)) + (spring[i] ? riverFlow * HYDRO.springFlow : 0);
      if ((i & SLICE) === SLICE) yield 0.7;
    }
    for (let k = n - 1; k >= 0; k--) {
      const i = order[k];
      const d = flowDir[i];
      if (d !== NO_FLOW) flow[i + DY[d] * w + DX[d]] += flow[i];
      if ((k & SLICE) === 0) yield 0.75;
    }

    yield* this.findLakes(reshape, riverFlow);

    // From the springs down: whatever is downstream of a river is water too, so none can break off.
    // On live edits an existing river survives a slightly smaller flow and does not flicker.
    let rivers = 0;
    for (let k = n - 1; k >= 0; k--) {
      const i = order[k];
      if (water[i] === WATER.none) {
        const keep = !reshape && world.water[i] === WATER.river ? HYDRO.riverKeep : 1;
        level[i] = height[i];
        if (flow[i] < riverFlow * keep) continue;
        water[i] = WATER.river;
      }
      if (water[i] !== WATER.river) continue;
      rivers++;
      if (reshape) {
        const cut = HYDRO.riverCarve * Math.min(2, Math.sqrt(flow[i] / riverFlow));
        height[i] = Math.max(SEA + 0.0005, height[i] - cut);
      }
      level[i] = world.height[i];
      const d = flowDir[i];
      if (d === NO_FLOW) continue;
      const next = i + DY[d] * w + DX[d];
      if (water[next] === WATER.none) water[next] = WATER.river;
      if ((k & SLICE) === 0) yield 0.95;
    }
    if (rivers > 0) rivers += splitMouths(world, { water, level, flowDir, flow }, riverFlow);
    this.commit(mode === 'live');
    if (mode === 'live') this.grade();
    world.riverTiles = rivers;
  }

  /** Heaps of loose earth in a river are gone sooner or later: until then the water behind them is no lake (`physics/Dams`). */
  private bare(): Float32Array {
    const { height, heaps } = this.world;
    if (heaps.size === 0) return height;
    const ground = height.slice();
    for (const [i, bed] of heaps) ground[i] = Math.min(ground[i], bed);
    return ground;
  }

  /** Hands the result over and marks the tiles that look different now. */
  private commit(live: boolean): void {
    const { world, water, level, flowDir, flow } = this;
    for (let i = 0; i < world.size; i++) {
      if (world.water[i] !== water[i]) {
        // A new stream digs its bed into the land it now crosses.
        if (live && water[i] === WATER.river) {
          world.height[i] = level[i] = Math.max(SEA + 0.0005, world.height[i] - Math.max(0, HYDRO.riverCarve - this.dug(i)));
        }
        if (live && water[i] === WATER.river) this.fresh.add(i);
        world.water[i] = water[i];
        world.touch(i);
      } else if (water[i] === WATER.river && world.flowDir[i] !== flowDir[i]) world.touch(i);
    }
    world.level.set(level);
    world.flowDir.set(flowDir);
    world.flow.set(flow);
  }

  /** A new bed that lies lower than what it runs into fills up again: no string of ponds. */
  private grade(): void {
    const { world, order, fresh } = this;
    const { w, height, level, water, flowDir } = world;
    if (fresh.size === 0) return;
    for (let k = 0; k < order.length; k++) {
      const i = order[k];
      if (!fresh.has(i) || flowDir[i] === NO_FLOW) continue;
      const next = i + DY[flowDir[i]] * w + DX[flowDir[i]];
      if (water[next] === WATER.river && height[i] <= height[next]) height[i] = level[i] = height[next] + HYDRO.epsilon;
    }
    fresh.clear();
  }

  /** How far a tile lies below the land around it already: a bed that is there needs no digging. */
  private dug(i: number): number {
    const { world, water } = this;
    const { w, height } = world;
    let low = Infinity;
    for (let d = 0; d < 8; d++) {
      const j = i + DY[d] * w + DX[d];
      if (j >= 0 && j < world.size && water[j] === WATER.none) low = Math.min(low, height[j]);
    }
    return low === Infinity ? 0 : Math.max(0, low - height[i]);
  }

  /** Worlds made without rivers have only those the player lets spring up. */
  private hasRivers(): boolean {
    const { rivers, kind } = this.world.params;
    return rivers > 0 && kind === 'generated';
  }

  /** Flow that makes a river. */
  riverThreshold(): number {
    const base = (HYDRO.riverFlow * this.world.size) / REFERENCE_AREA;
    return this.hasRivers() ? base * Math.pow(this.world.params.rivers, -1.4) : base;
  }

  /** Sea = below sea level and connected to the edge of the map, or else the largest basin. */
  private floodSea(): void {
    const { world, pit: queue, water, level, ground: height } = this;
    const { w, h } = world;
    water.fill(WATER.none);
    let tail = 0;
    const add = (i: number): void => {
      if (water[i] !== WATER.none || height[i] >= SEA) return;
      water[i] = WATER.ocean;
      level[i] = SEA;
      queue[tail++] = i;
    };
    for (let x = 0; x < w; x++) {
      add(x);
      add((h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
      add(y * w);
      add(y * w + w - 1);
    }
    for (let head = 0; head < tail; head++) {
      const i = queue[head];
      const x = i % w;
      if (x > 0) add(i - 1);
      if (x < w - 1) add(i + 1);
      if (i >= w) add(i - w);
      if (i < w * (h - 1)) add(i + w);
    }
  }

  /** Is there water within reach of the first `n` tiles in the queue? Ground water fills deep holes. */
  private nearWater(n: number): boolean {
    const { world, pit: queue } = this;
    const { w, h } = world;
    const r = HYDRO.seepage;
    for (let k = 0; k < n; k++) {
      const x = queue[k] % w;
      const y = (queue[k] / w) | 0;
      for (let d = 0; d < 8; d++) {
        const nx = x + DX[d] * r;
        const ny = y + DY[d] * r;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        if (this.water[ny * w + nx] === WATER.ocean || world.water[ny * w + nx] !== WATER.none) return true;
      }
    }
    return false;
  }

  private touchesOpen(x: number, y: number): boolean {
    const { w, h } = this.world;
    for (let d = 0; d < 8; d++) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (nx >= 0 && ny >= 0 && nx < w && ny < h && this.closed[ny * w + nx] === 0) return true;
    }
    return false;
  }

  /** Filled depressions that are large and deep enough stay as lakes. */
  private *findLakes(reshape: boolean, riverFlow: number): Generator<number> {
    const { world, fill, pit: queue, closed: seen, water, level, ground: height } = this;
    const { w, h } = world;
    seen.fill(0);
    for (let start = 0; start < world.size; start++) {
      if ((start & SLICE) === SLICE) yield 0.85;
      if (seen[start] !== 0 || water[start] !== WATER.none) continue;
      if (fill[start] - height[start] < HYDRO.lakeMinDepth) continue;
      let tail = 0;
      let deepest = 0;
      let surface = Infinity;
      let inflow = 0;
      let bottom = 1;
      let fed = reshape;
      queue[tail++] = start;
      seen[start] = 1;
      for (let head = 0; head < tail; head++) {
        const i = queue[head];
        deepest = Math.max(deepest, fill[i] - height[i]);
        surface = Math.min(surface, fill[i]);
        inflow = Math.max(inflow, this.flow[i]);
        bottom = Math.min(bottom, height[i]);
        fed ||= world.water[i] === WATER.lake;
        const x = i % w;
        for (let d = 0; d < 8; d += 2) {
          const nx = x + DX[d];
          const j = i + DY[d] * w + DX[d];
          if (nx < 0 || nx >= w || j < 0 || j >= w * h || seen[j] !== 0 || water[j] !== WATER.none) continue;
          if (fill[j] - height[j] < HYDRO.lakeMinDepth) continue;
          seen[j] = 1;
          queue[tail++] = j;
        }
      }
      // In a living world a new hollow needs water: a stream, a large valley, or a shore nearby.
      fed ||= inflow > Math.min(riverFlow * HYDRO.riverKeep, tail * HYDRO.lakeFeed) || (bottom < SEA && this.nearWater(tail));
      const isLake = fed && tail >= HYDRO.minTiles && deepest >= HYDRO.lakePeakDepth;
      for (let k = 0; k < tail; k++) {
        const i = queue[k];
        if (isLake) {
          water[i] = WATER.lake;
          level[i] = surface;
        } else if (reshape) height[i] = fill[i];
      }
    }
    if (!reshape) return;
    // Shallow rims and puddles: level them, so the next run sees clean slopes.
    for (let i = 0; i < world.size; i++) {
      if (water[i] === WATER.none && fill[i] > height[i]) height[i] = fill[i];
    }
  }
}
