import { CELL } from '../engine/config';
import { STATE, type Creatures } from './Creatures';

export const DEAD = 0x80;

/** Who is near? 8×8-tile cells, rebuilt every tick by counting sort. Includes carcasses, but nobody who is indoors. */
export class SpatialHash {
  readonly cols: number;
  readonly rows: number;
  /** Members of cell c: items[start[c]] … items[start[c + 1] - 1]. */
  readonly start: Int32Array;
  items = new Int32Array(0);
  /** Copies in the order of the cells, so a search reads memory front to back. */
  x = new Float32Array(0);
  y = new Float32Array(0);
  /** Species, plus DEAD for carcasses. */
  kind = new Uint8Array(0);

  constructor(w: number, h: number) {
    this.cols = Math.ceil(w / CELL);
    this.rows = Math.ceil(h / CELL);
    this.start = new Int32Array(this.cols * this.rows + 1);
  }

  rebuild(pool: Creatures): void {
    const { start, cols } = this;
    const { count, alive, x, y, species, state } = pool;
    if (this.items.length < pool.capacity) {
      this.items = new Int32Array(pool.capacity);
      this.x = new Float32Array(pool.capacity);
      this.y = new Float32Array(pool.capacity);
      this.kind = new Uint8Array(pool.capacity);
    }
    const { items } = this;
    start.fill(0);
    for (let i = 0; i < count; i++) {
      if (alive[i] === 1 && state[i] !== STATE.indoors) start[((y[i] / CELL) | 0) * cols + ((x[i] / CELL) | 0) + 1]++;
    }
    for (let c = 1; c < start.length; c++) start[c] += start[c - 1];
    // Filling moves every start to the start of the next cell; shifting back restores them.
    for (let i = 0; i < count; i++) {
      if (alive[i] === 0 || state[i] === STATE.indoors) continue;
      const k = start[((y[i] / CELL) | 0) * cols + ((x[i] / CELL) | 0)]++;
      items[k] = i;
      this.x[k] = x[i];
      this.y[k] = y[i];
      this.kind[k] = state[i] === STATE.dead ? species[i] | DEAD : species[i];
    }
    for (let c = start.length - 1; c > 0; c--) start[c] = start[c - 1];
    start[0] = 0;
  }

  /** First and last cell column or row a radius touches. */
  low(v: number, radius: number): number {
    return Math.max(0, ((v - radius) / CELL) | 0);
  }
  highX(v: number, radius: number): number {
    return Math.min(this.cols - 1, ((v + radius) / CELL) | 0);
  }
  highY(v: number, radius: number): number {
    return Math.min(this.rows - 1, ((v + radius) / CELL) | 0);
  }
}
