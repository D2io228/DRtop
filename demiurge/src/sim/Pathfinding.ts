import { FIRST_RACE, PATHS, ROAD, ROADS } from '../engine/config';
import { Heap } from '../world/Heap';
import { DX, DY, type World } from '../world/World';
import { FLAG, type Creatures } from './Creatures';
import { lineIsFree, paceAt, passable } from './Ground';
import { SWIMS } from './Kinds';

const STEP = [1, Math.SQRT2, 1, Math.SQRT2, 1, Math.SQRT2, 1, Math.SQRT2];
const START = 8;
const QUEUE = 512;

/** A finished path others may share: smoothed corner points in tiles. */
interface Trail {
  length: number;
  swims: boolean;
  x: Int16Array;
  y: Int16Array;
}

/**
 * A* over tiles with terrain costs. All searches share a fixed number of expansions per tick
 * (a count, not a clock, so the same seed always finds the same paths); a long one simply
 * continues in the next tick.
 */
export class Pathfinder {
  /** Since the world began, for `stats`. */
  found = 0;
  failed = 0;
  shared = 0;
  private readonly cost: Float32Array;
  private readonly from: Uint8Array;
  private readonly stamp: Uint32Array;
  private readonly open: Heap;
  private round = 0;
  private expanded = 0;
  /** The examined tile closest to the goal, for ways too long to search to the end. */
  private nearest = -1;
  private nearestLeft = Infinity;
  private busy = false;
  // Ring of waiting requests.
  private readonly who = new Int32Array(QUEUE);
  private readonly toX = new Float32Array(QUEUE);
  private readonly toY = new Float32Array(QUEUE);
  private readonly kinds = new Uint8Array(QUEUE);
  private head = 0;
  private tail = 0;
  private readonly trails: Trail[] = [];
  private nextTrail = 0;
  private readonly tiles = new Int32Array(4096);

  constructor(private readonly world: World) {
    this.cost = new Float32Array(world.size);
    this.from = new Uint8Array(world.size);
    this.stamp = new Uint32Array(world.size);
    this.open = new Heap(PATHS.perPath * 8 + 16);
  }

  get waiting(): number {
    return this.tail - this.head;
  }

  /** The ground has changed: remembered paths may lead through water now. */
  forget(): void {
    this.trails.length = 0;
    this.nextTrail = 0;
  }

  /**
   * Asks for a way to (x, y). Returns false when there is none for sure. The path appears in
   * the creature's waypoints within a few ticks; until then it is flagged as searching.
   */
  request(pool: Creatures, i: number, x: number, y: number): boolean {
    const { world } = this;
    const kind = pool.species[i];
    const swims = SWIMS[kind] === 1;
    const goal = world.at(x, y);
    const start = world.at(pool.x[i], pool.y[i]);
    if (goal < 0 || start < 0 || !passable(world, goal, swims)) return false;
    // Ways lead over ice, but never end there. Whoever stands on it may go to any shore.
    if (!swims && world.landmass[goal] <= 0) return false;
    if ((world.landmass[goal] !== world.landmass[start] && (swims || world.landmass[start] > 0)) || this.waiting >= QUEUE) return false;
    if (this.reuse(pool, i, x, y, swims)) return true;
    const slot = this.tail++ % QUEUE;
    this.who[slot] = pool.handle(i);
    this.toX[slot] = x;
    this.toY[slot] = y;
    this.kinds[slot] = kind;
    pool.flags[i] |= FLAG.searching;
    return true;
  }

  tick(pool: Creatures): void {
    let budget = PATHS.perTick;
    while (budget > 0 && this.head < this.tail) {
      const slot = this.head % QUEUE;
      const i = pool.resolve(this.who[slot]);
      if (i < 0 || (pool.flags[i] & FLAG.searching) === 0) {
        this.close();
        continue;
      }
      if (!this.busy) this.begin(pool, i);
      const used = this.expand(slot, budget);
      budget -= used.spent;
      if (used.end === -2) return;
      pool.flags[i] &= ~FLAG.searching;
      if (used.end >= 0) {
        this.write(pool, i, used.end, slot);
        this.found++;
      } else {
        // No way there: the creature notices and thinks of something else.
        pool.until[i] = 0;
        this.failed++;
      }
      this.close();
    }
  }

  private close(): void {
    this.head++;
    this.busy = false;
  }

  private begin(pool: Creatures, i: number): void {
    this.busy = true;
    this.round++;
    this.expanded = 0;
    this.nearest = -1;
    this.nearestLeft = Infinity;
    this.open.clear();
    const start = this.world.at(pool.x[i], pool.y[i]);
    this.cost[start] = 0;
    this.from[start] = START;
    this.stamp[start] = this.round;
    this.open.push(0, start);
  }

  private readonly result = { end: -2, spent: 0 };

  /** `end`: the goal tile, -1 = there is no way, -2 = budget used up, continue next tick. */
  private expand(slot: number, budget: number): { end: number; spent: number } {
    const { world, cost, from, stamp, open, round, result } = this;
    const { w } = world;
    const kind = this.kinds[slot];
    const swims = SWIMS[kind] === 1;
    const gx = Math.floor(this.toX[slot]);
    const gy = Math.floor(this.toY[slot]);
    const goal = gy * w + gx;
    result.spent = 0;
    result.end = -1;
    while (open.size > 0) {
      if (result.spent >= budget) {
        result.end = -2;
        return result;
      }
      if (this.expanded >= PATHS.perPath) {
        result.end = this.nearest;
        return result;
      }
      const i = open.pop();
      const x = i % w;
      const y = (i / w) | 0;
      const g = cost[i];
      // An outdated entry: a cheaper way here was found after it was queued.
      const left = octile(x - gx, y - gy);
      if (open.key > g + left * PATHS.greed + 1e-3) continue;
      if (left < this.nearestLeft) {
        this.nearestLeft = left;
        this.nearest = i;
      }
      result.spent++;
      this.expanded++;
      if (i === goal) {
        result.end = goal;
        return result;
      }
      for (let d = 0; d < 8; d++) {
        const nx = x + DX[d];
        const ny = y + DY[d];
        if (!world.inside(nx, ny)) continue;
        const j = ny * w + nx;
        if (!passable(world, j, swims)) continue;
        // No squeezing diagonally between two corners.
        if ((d & 1) === 1 && !(passable(world, y * w + nx, swims) && passable(world, ny * w + x, swims))) continue;
        const next = g + STEP[d] / paceAt(world, j, kind);
        if (stamp[j] === round && cost[j] <= next) continue;
        stamp[j] = round;
        cost[j] = next;
        from[j] = d;
        open.push(next + octile(nx - gx, ny - gy) * PATHS.greed, j);
      }
    }
    return result;
  }

  /** Walks back from the goal, then keeps only the corners a straight walk cannot skip. */
  private write(pool: Creatures, i: number, goal: number, slot: number): void {
    const { world, from, tiles } = this;
    const { w } = world;
    const swims = SWIMS[this.kinds[slot]] === 1;
    const walker = this.kinds[slot] >= FIRST_RACE;
    const whole = goal === world.at(this.toX[slot], this.toY[slot]);
    let n = 0;
    for (let j = goal; from[j] !== START && n < tiles.length; ) {
      tiles[n++] = j;
      const d = from[j];
      j -= DY[d] * w + DX[d];
    }
    const base = i * PATHS.waypoints;
    let x = pool.x[i];
    let y = pool.y[i];
    let length = 0;
    let k = n - 1;
    while (k >= 0 && length < PATHS.waypoints) {
      let far = k;
      // Doubling steps, then the last tile that still can be seen from here.
      const least = walker && this.onRoad(k) ? Math.max(0, k - ROADS.stride) : 0;
      for (let step = 1; far - step >= least; step *= 2) {
        const j = tiles[far - step];
        if (!lineIsFree(world, x, y, (j % w) + 0.5, ((j / w) | 0) + 0.5, swims)) break;
        far -= step;
      }
      const j = tiles[far];
      x = (j % w) + 0.5;
      y = ((j / w) | 0) + 0.5;
      pool.pathX[base + length] = j % w;
      pool.pathY[base + length] = (j / w) | 0;
      length++;
      k = far - 1;
    }
    pool.pathLength[i] = length;
    pool.pathAt[i] = 0;
    // A very long way is walked in parts; the creature asks again when it gets there.
    const complete = whole && k < 0;
    pool.goalX[i] = complete ? this.toX[slot] : x;
    pool.goalY[i] = complete ? this.toY[slot] : y;
    this.remember(pool, i, length, swims);
  }

  /** Does the found way run along a road just ahead? Then its bends matter. */
  private onRoad(k: number): boolean {
    const { road } = this.world;
    for (let n = k; n >= 0 && n > k - ROADS.stride; n--) if (road[this.tiles[n]] !== ROAD.none) return true;
    return false;
  }

  private remember(pool: Creatures, i: number, length: number, swims: boolean): void {
    if (length < 2) return;
    const base = i * PATHS.waypoints;
    let trail = this.trails[this.nextTrail];
    if (!trail) {
      trail = { length: 0, swims, x: new Int16Array(PATHS.waypoints), y: new Int16Array(PATHS.waypoints) };
      this.trails[this.nextTrail] = trail;
    }
    trail.length = length;
    trail.swims = swims;
    for (let k = 0; k < length; k++) {
      trail.x[k] = pool.pathX[base + k];
      trail.y[k] = pool.pathY[base + k];
    }
    this.nextTrail = (this.nextTrail + 1) % PATHS.memory;
  }

  /** Another one of the herd has just found the way: join it where it can be reached directly. */
  private reuse(pool: Creatures, i: number, toX: number, toY: number, swims: boolean): boolean {
    for (const trail of this.trails) {
      const last = trail.length - 1;
      if (trail.swims !== swims || Math.abs(trail.x[last] + 0.5 - toX) > 1.6 || Math.abs(trail.y[last] + 0.5 - toY) > 1.6) continue;
      if (!lineIsFree(this.world, trail.x[last] + 0.5, trail.y[last] + 0.5, toX, toY, swims)) continue;
      for (let k = last - 1; k >= 0; k--) {
        const x = trail.x[k] + 0.5;
        const y = trail.y[k] + 0.5;
        if (Math.abs(x - pool.x[i]) > 9 || Math.abs(y - pool.y[i]) > 9) continue;
        if (!lineIsFree(this.world, pool.x[i], pool.y[i], x, y, swims)) continue;
        const base = i * PATHS.waypoints;
        for (let n = k; n <= last; n++) {
          pool.pathX[base + n - k] = trail.x[n];
          pool.pathY[base + n - k] = trail.y[n];
        }
        pool.pathLength[i] = last - k + 1;
        pool.pathAt[i] = 0;
        pool.goalX[i] = toX;
        pool.goalY[i] = toY;
        this.shared++;
        return true;
      }
    }
    return false;
  }
}

function octile(dx: number, dy: number): number {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  return ax > ay ? ax + 0.41421 * ay : ay + 0.41421 * ax;
}
