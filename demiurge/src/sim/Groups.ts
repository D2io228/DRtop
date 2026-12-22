import { HERD, SPECIES, SPECIES_COUNT } from '../engine/config';
import type { Rng } from '../engine/Rng';
import { NONE, STATE, type Creatures } from './Creatures';

/** Herds, packs and shoals. Rebuilt a few times per second from the members themselves. */
export class Groups {
  size = new Int32Array(0);
  /** Center of the group. */
  x = new Float32Array(0);
  y = new Float32Array(0);
  /** Slot of the oldest member, who chooses where to go. */
  leader = new Int32Array(0);
  /** Common prey of a pack, as a handle. */
  prey = new Int32Array(0);
  private next = 1;

  /** Number of a new, still empty group. */
  create(): number {
    const limit = this.size.length;
    for (let n = 1; n < limit; n++) {
      const g = ((this.next + n) % (limit - 1)) + 1;
      if (this.size[g] !== 0) continue;
      this.next = g;
      // Reserved until the next count.
      this.size[g] = 1;
      this.prey[g] = NONE;
      return g;
    }
    this.resize(Math.max(256, limit * 2));
    return this.create();
  }

  private resize(n: number): void {
    const grow = <A extends Int32Array | Float32Array>(next: A, old: A): A => {
      next.set(old);
      return next;
    };
    this.size = grow(new Int32Array(n), this.size);
    this.x = grow(new Float32Array(n), this.x);
    this.y = grow(new Float32Array(n), this.y);
    this.leader = grow(new Int32Array(n), this.leader);
    this.prey = grow(new Int32Array(n), this.prey);
  }

  /** Makes room for a number that comes from the world generator. */
  reserve(group: number): void {
    if (group >= this.size.length) this.resize(Math.max(256, group * 2));
    this.size[group] = Math.max(1, this.size[group]);
    this.prey[group] = NONE;
  }

  recount(pool: Creatures, rng: Rng): void {
    const { size, x, y, leader } = this;
    size.fill(0);
    x.fill(0);
    y.fill(0);
    const { count, alive, state, group, age } = pool;
    for (let i = 0; i < count; i++) {
      const g = group[i];
      if (g === 0 || alive[i] === 0 || state[i] === STATE.dead) continue;
      if (size[g] === 0 || age[i] > age[leader[g]]) leader[g] = i;
      size[g]++;
      x[g] += pool.x[i];
      y[g] += pool.y[i];
    }
    for (let g = 1; g < size.length; g++) {
      if (size[g] === 0) continue;
      x[g] /= size[g];
      y[g] /= size[g];
    }
    this.split(pool, rng);
  }

  /** A herd that has grown too large parts along a line through its center. */
  private split(pool: Creatures, rng: Rng): void {
    const { count, alive, state, group, species } = pool;
    for (let i = 0; i < count; i++) {
      const g = group[i];
      if (g === 0 || alive[i] === 0 || state[i] === STATE.dead || this.leader[g] !== i) continue;
      if (this.size[g] <= MAX_SIZE[species[i]] * HERD.split) continue;
      const angle = rng.range(0, Math.PI * 2);
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const child = this.create();
      const cx = this.x[g];
      const cy = this.y[g];
      for (let k = 0; k < count; k++) {
        if (group[k] !== g || alive[k] === 0) continue;
        if ((pool.x[k] - cx) * cos + (pool.y[k] - cy) * sin > 0) group[k] = child;
      }
    }
  }
}

export const MAX_SIZE = Int32Array.from({ length: SPECIES_COUNT }, (_, s) => SPECIES[s].group[1]);
