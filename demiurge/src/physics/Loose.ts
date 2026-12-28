import { LOOSE, THING_DEFS, THINGS, type ThingId } from '../engine/config';

/** What carries a body right now. */
export const LIE = {
  /** On the ground, or in water too shallow for it. */
  land: 0,
  air: 1,
  afloat: 2,
  /** On its way to the bottom. */
  sink: 3,
  /** In the hand of a god. */
  held: 4,
} as const;

const N = LOOSE.room;
/** Side of a cell of the neighbor lists, as a power of two. */
const CELL = 2;

const of = (pick: (key: ThingId) => number): Float32Array => Float32Array.from(THINGS, pick);
/** The numbers of each kind, ready for the loops. */
export const KIND = {
  mass: of((k) => THING_DEFS[k].mass),
  radius: of((k) => THING_DEFS[k].radius),
  density: of((k) => THING_DEFS[k].density),
  roll: of((k) => THING_DEFS[k].roll),
  slide: of((k) => THING_DEFS[k].slide),
  wind: of((k) => THING_DEFS[k].wind),
  bounce: of((k) => THING_DEFS[k].bounce),
  breaks: of((k) => THING_DEFS[k].breaks),
  years: of((k) => THING_DEFS[k].years),
  burns: of((k) => THING_DEFS[k].burns),
  wood: of((k) => THING_DEFS[k].wood),
} as const;

/**
 * All loose bodies as a struct of arrays of fixed length: nothing is allocated while the world runs.
 * Only those in `awake` cost time; the others lie in the neighbor lists and wait to be hit.
 */
export class Loose {
  /** Bodies in the world, and slots ever used; loops over all run from 0 to `top`. */
  count = 0;
  top = 0;
  readonly alive = new Uint8Array(N);
  readonly kind = new Uint8Array(N);
  /** Which picture: the species of a trunk, the rock of a boulder. */
  readonly look = new Uint8Array(N);
  readonly state = new Uint8Array(N);
  /** Position in tiles; z is the height above the ground. */
  readonly x = new Float32Array(N);
  readonly y = new Float32Array(N);
  readonly z = new Float32Array(N);
  /** Where it was at the start of the tick, for smooth drawing. */
  readonly prevX = new Float32Array(N);
  readonly prevY = new Float32Array(N);
  readonly prevZ = new Float32Array(N);
  readonly vx = new Float32Array(N);
  readonly vy = new Float32Array(N);
  readonly vz = new Float32Array(N);
  /** Direction of the long axis, and how far it has rolled around it (radians). */
  readonly angle = new Float32Array(N);
  readonly spin = new Float32Array(N);
  readonly size = new Float32Array(N);
  readonly mass = new Float32Array(N);
  readonly radius = new Float32Array(N);
  /** What is in it: GOOD and how much; 0 = nothing. */
  readonly good = new Uint8Array(N);
  readonly amount = new Float32Array(N);
  /** Where it came from: SOURCE, the tick, and the name of the town or ship. */
  readonly why = new Uint8Array(N);
  readonly born = new Int32Array(N);
  readonly from: string[] = new Array<string>(N).fill('');
  /** Tick from which it is rotten through. */
  readonly until = new Int32Array(N);
  /** Ticks it goes on burning. */
  readonly burning = new Uint16Array(N);
  /** Ticks in a row without moving, or on the way down. */
  readonly quiet = new Uint8Array(N);
  /** The tile it is on, and the tile of the river that carries it, or -1. */
  readonly tile = new Int32Array(N);
  readonly bed = new Int32Array(N);
  /** Last tick it was moved. */
  readonly moved = new Int32Array(N);
  /** Tick until which somebody is on the way to fetch it. */
  readonly claimed = new Int32Array(N);
  readonly generation = new Uint16Array(N);

  /** Slots of all that move, without gaps, and where each of them stands in that list; -1 = asleep. */
  readonly awake = new Int16Array(N);
  readonly turn = new Int16Array(N);
  stirring = 0;

  private cols = 1;
  private rows = 1;
  /** First body of every cell, and the lists through the cells. */
  head = new Int16Array(1);
  readonly next = new Int16Array(N);
  private readonly prev = new Int16Array(N);
  private readonly cell = new Int32Array(N);
  private readonly free = new Int16Array(N);
  private spare = 0;

  /** An empty world of this size. */
  reset(w: number, h: number): void {
    this.cols = (w >> CELL) + 1;
    this.rows = (h >> CELL) + 1;
    this.head = new Int16Array(this.cols * this.rows).fill(-1);
    this.alive.fill(0);
    this.turn.fill(-1);
    this.from.fill('');
    this.count = this.top = this.stirring = this.spare = 0;
  }

  /** A free slot, or -1. */
  allocate(): number {
    const i = this.spare > 0 ? this.free[--this.spare] : this.top < N ? this.top++ : -1;
    if (i < 0) return -1;
    this.alive[i] = 1;
    this.count++;
    this.z[i] = this.vx[i] = this.vy[i] = this.vz[i] = this.angle[i] = this.spin[i] = this.amount[i] = 0;
    this.state[i] = this.good[i] = this.burning[i] = this.quiet[i] = this.look[i] = 0;
    this.from[i] = '';
    this.bed[i] = this.turn[i] = this.cell[i] = -1;
    this.moved[i] = -1;
    this.claimed[i] = 0;
    return i;
  }

  release(i: number): void {
    if (this.alive[i] === 0) return;
    this.rest(i);
    this.unlink(i);
    this.alive[i] = 0;
    // 15 bits keep handles positive.
    this.generation[i] = (this.generation[i] + 1) & 0x7fff;
    this.free[this.spare++] = i;
    this.count--;
  }

  handle(i: number): number {
    return (this.generation[i] << 16) | i;
  }

  /** Slot of a handle, or -1 when that body is gone. */
  resolve(handle: number): number {
    if (handle < 0) return -1;
    const i = handle & 0xffff;
    return i < N && this.alive[i] === 1 && this.generation[i] === handle >>> 16 ? i : -1;
  }

  wake(i: number): void {
    this.quiet[i] = 0;
    if (this.turn[i] >= 0) return;
    this.turn[i] = this.stirring;
    this.awake[this.stirring++] = i;
  }

  /** Lies still from now on. The last of the list takes its place in it. */
  rest(i: number): void {
    const k = this.turn[i];
    if (k < 0) return;
    const last = this.awake[--this.stirring];
    this.awake[k] = last;
    this.turn[last] = k;
    this.turn[i] = -1;
    this.vx[i] = this.vy[i] = this.vz[i] = 0;
    this.prevX[i] = this.x[i];
    this.prevY[i] = this.y[i];
    this.prevZ[i] = this.z[i];
  }

  /** Enters it into the list of the cell it is in now. */
  place(i: number): void {
    const c = this.cellOf(this.x[i], this.y[i]);
    if (c === this.cell[i]) return;
    this.unlink(i);
    const first = this.head[c];
    this.cell[i] = c;
    this.prev[i] = -1;
    this.next[i] = first;
    if (first >= 0) this.prev[first] = i;
    this.head[c] = i;
  }

  private unlink(i: number): void {
    const c = this.cell[i];
    if (c < 0) return;
    const before = this.prev[i];
    const after = this.next[i];
    if (before >= 0) this.next[before] = after;
    else this.head[c] = after;
    if (after >= 0) this.prev[after] = before;
    this.cell[i] = -1;
  }

  private cellOf(x: number, y: number): number {
    return this.row(y) * this.cols + this.col(x);
  }

  /** Column and row of the cell of a place; `cellAt` leads from there to the list. */
  col(x: number): number {
    const c = Math.floor(x) >> CELL;
    return c < 0 ? 0 : c >= this.cols ? this.cols - 1 : c;
  }

  row(y: number): number {
    const c = Math.floor(y) >> CELL;
    return c < 0 ? 0 : c >= this.rows ? this.rows - 1 : c;
  }

  /** The first body of a cell, or -1; `next` leads on. */
  first(col: number, row: number): number {
    return this.head[row * this.cols + col];
  }

  /** Is anything at all in the cell of a place? One look, for those who walk by. */
  near(x: number, y: number): number {
    return this.head[this.cellOf(x, y)];
  }
}
