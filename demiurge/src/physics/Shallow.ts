import { WATER, WATERS } from '../engine/config';
import { DX, DY, type World } from '../world/World';
import type { Beds } from './Beds';

/** Notes on a tile in the list. */
const NOTE = {
  /** Its neighbors are in the list too: there is enough water in it to hand some on. */
  core: 1,
  /** Its edges to the east and to the south are inside the map. */
  east: 2,
  south: 4,
  /** A lake, or a sea that a wave runs through: its surface moves up and down around its level. */
  open: 8,
  /** The sea as it always is: it takes what comes, and nothing in it changes. */
  sea: 16,
  /** The sea, held at another level by a storm. */
  held: 32,
} as const;

const { gravity: G, film: FILM } = WATERS;
/** 1 / h^(4/3) for the friction, by depth. */
const DRAG_STEPS = 4096;
const DRAG_DEEPEST = 0.1;
const DRAG = Float32Array.from({ length: DRAG_STEPS }, (_, k) => 1 / Math.pow(((k + 0.5) / DRAG_STEPS) * DRAG_DEEPEST, 4 / 3));
const TO_DRAG = DRAG_STEPS / DRAG_DEEPEST;

/**
 * Shallow water over a list of tiles (Bates, Horritt and Fewtrell 2010; smoothed like de Almeida et al. 2012).
 * It only knows what is there beyond the everyday: on land and in rivers `depth` lies on top of the ground or of the
 * usual water, on lakes and on the sea it is how far the surface stands above or below its level. An edge between two
 * tiles belongs to the western or northern one of them; beds that run diagonally have an edge of their own.
 */
export class Shallow {
  readonly depth: Float32Array;
  /** The list, and where in it a tile is (+1; 0 = not at all). */
  tiles = new Int32Array(1024);
  count = 0;
  private readonly place: Int32Array;
  private readonly notes: Uint8Array;
  /** Water that crosses the edge to the east, to the south, and along a diagonal bed: height units × tiles per second. */
  private east: Float32Array;
  private south: Float32Array;
  private east2: Float32Array;
  private south2: Float32Array;
  readonly slant: Float32Array;
  /** Where a diagonal bed leads, or -1. */
  private readonly to: Int32Array;
  /** Gravity × roughness², and the everyday depth that lies below. */
  private readonly rough: Float32Array;
  private readonly below: Float32Array;
  /** How much more water a wide river takes than its one tile of the map. */
  private readonly wide: Float32Array;
  private readonly drain: Float32Array;
  /** Water that came out of the held sea, and that ended in it. */
  risen = 0;
  gone = 0;
  /** The deepest edge of the last step: it decides how short the next one is. */
  private deepest = 0;

  constructor(
    private readonly world: World,
    private readonly beds: Beds,
  ) {
    const n = world.size;
    this.depth = new Float32Array(n);
    this.place = new Int32Array(n);
    this.notes = new Uint8Array(n);
    this.east = new Float32Array(n);
    this.south = new Float32Array(n);
    this.east2 = new Float32Array(n);
    this.south2 = new Float32Array(n);
    this.slant = new Float32Array(n);
    this.to = new Int32Array(n).fill(-1);
    this.rough = new Float32Array(n);
    this.below = new Float32Array(n);
    this.wide = new Float32Array(n);
    this.drain = new Float32Array(n);
  }

  has(i: number): boolean {
    return this.place[i] !== 0;
  }

  /** The surface of this lake or sea moves. */
  isOpen(i: number): boolean {
    return (this.notes[i] & NOTE.open) !== 0;
  }

  /** The sea is held above its level here. */
  isHeld(i: number): boolean {
    return (this.notes[i] & NOTE.held) !== 0;
  }

  /** Water flowing through a tile to the east and to the south: the mean of its edges. */
  flowX(i: number): number {
    const to = this.to[i];
    return ((i > 0 ? this.east[i - 1] : 0) + this.east[i]) / 2 + (to < 0 ? 0 : this.slant[i] * DX[this.world.flowDir[i]] * Math.SQRT1_2);
  }

  flowY(i: number): number {
    const { w } = this.world;
    const to = this.to[i];
    return ((i >= w ? this.south[i - w] : 0) + this.south[i]) / 2 + (to < 0 ? 0 : this.slant[i] * DY[this.world.flowDir[i]] * Math.SQRT1_2);
  }

  /** Water that passes through a tile: height units × tiles per second. */
  through(i: number): number {
    const x = this.flowX(i);
    const y = this.flowY(i);
    return Math.sqrt(x * x + y * y);
  }

  /** Adds water to a tile. */
  add(i: number, volume: number): void {
    this.wake(i);
    if ((this.notes[i] & NOTE.sea) !== 0) this.gone += volume;
    else this.depth[i] += volume;
  }

  /** Lifts or lowers the surface of the sea or a lake. */
  lift(i: number, height: number): void {
    this.wake(i);
    this.open(i);
    this.depth[i] += height;
  }

  /** The sea stands this much higher here than on other days, whatever flows out of it; 0 lets go of it. */
  hold(i: number, height: number): void {
    if (height <= 0) {
      if ((this.notes[i] & NOTE.held) === 0) return;
      this.notes[i] &= ~NOTE.held;
      this.depth[i] = 0;
      return;
    }
    this.wake(i);
    if ((this.notes[i] & NOTE.sea) === 0) return;
    this.notes[i] |= NOTE.held;
    this.depth[i] = height;
  }

  /** Puts a tile and everything around it on the list. */
  wake(i: number): void {
    this.enter(i);
    if ((this.notes[i] & NOTE.core) !== 0) return;
    this.notes[i] |= NOTE.core;
    const { w, h, flowDir } = this.world;
    const x = i % w;
    const y = (i / w) | 0;
    if (x > 0) this.enter(i - 1);
    if (x < w - 1) this.enter(i + 1);
    if (y > 0) this.enter(i - w);
    if (y < h - 1) this.enter(i + w);
    if (this.to[i] >= 0) this.enter(this.to[i]);
    for (let d = 1; d < 8; d += 2) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const n = ny * w + nx;
      if (flowDir[n] === ((d + 4) & 7) && this.beds.isBed(n)) this.enter(n);
    }
  }

  /** The land has changed: what the list knows of it is learned anew. */
  relearn(): void {
    for (let k = 0; k < this.count; k++) {
      const i = this.tiles[k];
      const was = this.notes[i];
      this.learn(i);
      // Water in a tile that has become sea is gone; a lake that ran out leaves its waves behind.
      if ((this.notes[i] & NOTE.sea) !== 0 && (was & NOTE.open) !== 0) this.open(i);
      else if ((this.notes[i] & NOTE.sea) !== 0 && (was & NOTE.held) === 0) {
        this.gone += this.depth[i];
        this.depth[i] = 0;
      } else if ((this.notes[i] & (NOTE.sea | NOTE.open)) === 0 && this.depth[i] < 0) this.depth[i] = 0;
      if ((was & NOTE.held) !== 0) this.notes[i] |= NOTE.held;
    }
    // Beds may run diagonally now where they did not.
    for (let k = 0, n = this.count; k < n; k++) {
      const i = this.tiles[k];
      if (this.depth[i] !== 0) this.wake(i);
    }
  }

  private enter(i: number): void {
    if (this.place[i] !== 0) return;
    if (this.count === this.tiles.length) {
      const longer = new Int32Array(this.count * 2);
      longer.set(this.tiles);
      this.tiles = longer;
    }
    this.tiles[this.count] = i;
    this.place[i] = ++this.count;
    this.learn(i);
  }

  private learn(i: number): void {
    const { world, beds } = this;
    const { w, h, water } = world;
    let notes = 0;
    if (i % w < w - 1) notes |= NOTE.east;
    if (i < w * (h - 1)) notes |= NOTE.south;
    if (water[i] === WATER.ocean) notes |= NOTE.sea;
    else if (water[i] === WATER.lake) notes |= NOTE.open;
    const d = world.flowDir[i];
    this.to[i] = (d & 1) === 1 && d < 8 && beds.isBed(i) ? i + DY[d] * w + DX[d] : -1;
    if (this.to[i] < 0) this.slant[i] = 0;
    const n = beds.roughnessOf(i);
    this.rough[i] = G * n * n;
    this.below[i] = beds.usualDepth(i);
    this.wide[i] = beds.widthOf(i);
    this.notes[i] = notes;
  }

  private open(i: number): void {
    if ((this.notes[i] & NOTE.sea) !== 0) this.notes[i] = (this.notes[i] & ~(NOTE.sea | NOTE.held)) | NOTE.open;
  }

  /** Steps that `seconds` have to be cut into, so that no wave crosses more than its share of a tile. */
  stepsFor(seconds: number): number {
    return Math.max(1, Math.min(WATERS.steps, Math.ceil((Math.sqrt(G * this.deepest) * seconds) / WATERS.courant)));
  }

  step(dt: number): void {
    this.push(dt);
    this.settle(dt);
    this.move(dt);
    const { east, south } = this;
    this.east = this.east2;
    this.south = this.south2;
    this.east2 = east;
    this.south2 = south;
  }

  /** What every edge lets through, from the slope of the water across it. */
  private push(dt: number): void {
    const { tiles, count, notes, depth, east, south, east2, south2, slant, to, drain } = this;
    const { w } = this.world;
    const { smooth } = WATERS;
    const side = (1 - smooth) / 2;
    const cap = (WATERS.courant / dt) ** 2 / G;
    this.deepest = 0;
    for (let k = 0; k < count; k++) {
      const i = tiles[k];
      const note = notes[i];
      drain[i] = 0;
      const wet = depth[i] > FILM || (note & NOTE.open) !== 0;
      if ((note & NOTE.east) !== 0) {
        const j = i + 1;
        east2[i] = wet || depth[j] > FILM ? this.edge(i, j, smooth * east[i] + side * ((i > 0 ? east[i - 1] : 0) + east[j]), 1, dt, cap) : 0;
      }
      if ((note & NOTE.south) !== 0) {
        const j = i + w;
        south2[i] = wet || depth[j] > FILM ? this.edge(i, j, smooth * south[i] + side * ((i >= w ? south[i - w] : 0) + south[j]), 1, dt, cap) : 0;
      }
      const j = to[i];
      if (j >= 0) slant[i] = wet || depth[j] > FILM ? this.edge(i, j, slant[i], Math.SQRT2, dt, cap) : 0;
    }
  }

  private edge(i: number, j: number, before: number, long: number, dt: number, cap: number): number {
    const { notes, depth, rough, below, wide } = this;
    const { height, level } = this.world;
    const { pool } = this.beds;
    const broad = notes[i] & (NOTE.open | NOTE.sea);
    const broadToo = notes[j] & (NOTE.open | NOTE.sea);
    if ((broad & broadToo & NOTE.sea) !== 0) return 0;
    const base = broad !== 0 ? level[i] : height[i] + pool[i];
    const baseToo = broadToo !== 0 ? level[j] : height[j] + pool[j];
    const top = base + depth[i];
    const topToo = baseToo + depth[j];
    // Between two pieces of open water the bottom counts, everywhere else only what stands above the usual surface.
    const sill = broad !== 0 && broadToo !== 0 ? Math.max(height[i], height[j]) : Math.max(base, baseToo);
    let h = Math.max(top, topToo) - sill;
    if (h <= FILM) return 0;
    // A lake that is hardly stirred does not have to be followed as closely as a wave.
    if (broad !== 0 && broadToo !== 0 && h > WATERS.ripple.cap && Math.abs(depth[i]) + Math.abs(depth[j]) < WATERS.ripple.below) h = WATERS.ripple.cap;
    const under = h + Math.min(below[i], below[j]) + 0.0004;
    h *= Math.min(wide[i], wide[j]);
    if (h > this.deepest) this.deepest = h;
    if (h > cap) h = cap;
    const at = under * TO_DRAG;
    const drag = DRAG[at < DRAG_STEPS ? at | 0 : DRAG_STEPS - 1];
    const q = (before + (G * h * dt * (top - topToo)) / long) / (1 + (dt * Math.max(rough[i], rough[j]) * Math.abs(before) * drag) / h);
    const most = WATERS.froude * h * Math.sqrt(G * h);
    return q > most ? most : q < -most ? -most : q;
  }

  /** No tile gives more than it has: `drain` becomes the share of its wishes that it can grant. */
  private settle(dt: number): void {
    const { tiles, count, notes, depth, east2, south2, slant, to, drain } = this;
    const { w, height, level } = this.world;
    for (let k = 0; k < count; k++) {
      const i = tiles[k];
      const e = east2[i];
      if (e > 0) drain[i] += e;
      else if (e < 0) drain[i + 1] -= e;
      const s = south2[i];
      if (s > 0) drain[i] += s;
      else if (s < 0) drain[i + w] -= s;
      const j = to[i];
      if (j < 0) continue;
      const d = slant[i];
      if (d > 0) drain[i] += d;
      else if (d < 0) drain[j] -= d;
    }
    for (let k = 0; k < count; k++) {
      const i = tiles[k];
      const out = drain[i] * dt;
      if (out === 0) continue;
      const note = notes[i];
      const has = (note & NOTE.sea) !== 0 ? Infinity : (note & NOTE.open) !== 0 ? level[i] - height[i] + depth[i] : depth[i];
      drain[i] = has >= out ? 1 : has <= 0 ? 0 : (has / out) * 0.999999;
    }
  }

  private move(dt: number): void {
    const { count, tiles, to, east2, south2, slant } = this;
    const { w } = this.world;
    // Tiles that wake on the way have nothing to give yet.
    for (let k = 0; k < count; k++) {
      const i = tiles[k];
      if (east2[i] !== 0) east2[i] = this.carry(i, i + 1, east2[i], dt);
      if (south2[i] !== 0) south2[i] = this.carry(i, i + w, south2[i], dt);
      if (slant[i] !== 0) slant[i] = this.carry(i, to[i], slant[i], dt);
    }
  }

  /** Hands water from one tile to the other. Returns the flow that was possible. */
  private carry(i: number, j: number, wish: number, dt: number): number {
    const from = wish > 0 ? i : j;
    const into = wish > 0 ? j : i;
    const { notes, depth, drain } = this;
    const q = wish * drain[from];
    if (q === 0) return 0;
    const volume = Math.abs(q) * dt;
    // A wave runs on through a calm sea; what rivers and floods bring just ends in it.
    if (((notes[into] | notes[from]) & NOTE.sea) !== 0 && ((notes[into] | notes[from]) & NOTE.open) !== 0 && this.world.water[from] === this.world.water[into]) {
      this.open(into);
      this.open(from);
    }
    if ((notes[from] & NOTE.sea) !== 0) this.risen += volume;
    else depth[from] -= volume;
    if ((notes[into] & NOTE.sea) !== 0) this.gone += volume;
    else {
      depth[into] += volume;
      if ((notes[into] & NOTE.core) === 0 && depth[into] > FILM) this.wake(into);
    }
    return q;
  }

  /** A dry or calm tile: does not hand anything on any longer. */
  rest(i: number): void {
    this.notes[i] &= ~NOTE.core;
  }

  /** Takes the tile at place `k` off the list if nothing around it needs it. */
  leave(k: number): boolean {
    const { notes, to, tiles, place } = this;
    const { w, h } = this.world;
    const i = tiles[k];
    if ((notes[i] & (NOTE.core | NOTE.held)) !== 0) return false;
    const x = i % w;
    const y = (i / w) | 0;
    for (let d = 0; d < 8; d++) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const n = ny * w + nx;
      if ((notes[n] & NOTE.core) !== 0 && ((d & 1) === 0 || to[n] === i || to[i] === n)) return false;
    }
    this.east[i] = this.south[i] = this.east2[i] = this.south2[i] = this.slant[i] = this.depth[i] = 0;
    notes[i] = 0;
    to[i] = -1;
    place[i] = 0;
    const last = tiles[--this.count];
    if (last !== i) {
      tiles[k] = last;
      place[last] = k + 1;
    }
    return true;
  }

  /** Neighbors on the map become neighbors in memory again: the list has grown in the order in which tiles got wet. */
  sort(): void {
    const { tiles, place, count } = this;
    tiles.subarray(0, count).sort();
    for (let k = 0; k < count; k++) place[tiles[k]] = k + 1;
  }

  /** Is there hardly any flow through the edges of this tile? */
  isCalm(i: number, least: number): boolean {
    const { east, south } = this;
    const { w } = this.world;
    return Math.abs(east[i]) + Math.abs(south[i]) + (i > 0 ? Math.abs(east[i - 1]) : 0) + (i >= w ? Math.abs(south[i - w]) : 0) < least;
  }
}
