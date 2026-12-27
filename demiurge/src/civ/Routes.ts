import { FIRST_RACE, ROUTES, yearsToTicks } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { paceAt, passable, walkable } from '../sim/Ground';
import { DX, DY, type World } from '../world/World';
import type { City } from './City';

/** The way to one city from everywhere around it. */
interface Field {
  readonly city: number;
  readonly until: number;
  /** Per tile the direction of the next step toward the city + 1; 0 = no way within reach. */
  readonly toward: Uint8Array;
  /** Tiles to walk from other cities, by their number. */
  readonly far: Map<number, number>;
  /** The same for armies: the way that takes least time, which is a road wherever there is one. */
  roads: Uint8Array | null;
}

const HOME = 9;
const LONG = Math.SQRT2;
/** Straight steps before diagonal ones, so that ways do not zigzag. */
const TURNS = [0, 2, 4, 6, 1, 3, 5, 7];
/** Buckets of the search for the fastest way: more than the slowest step costs. */
const BUCKETS = 64;
/** Tiles before and after a mark that round off the corners of a way. */
const SMOOTH = 2;

/** The nearest dry tile to a place, or -1. */
export function footing(world: World, x: number, y: number): number {
  let best = -1;
  let least = Infinity;
  for (let ty = Math.floor(y) - 3; ty <= y + 3; ty++) {
    for (let tx = Math.floor(x) - 3; tx <= x + 3; tx++) {
      const d = (tx + 0.5 - x) ** 2 + (ty + 0.5 - y) ** 2;
      if (d >= least || !world.inside(tx, ty) || !passable(world, ty * world.w + tx, false)) continue;
      least = d;
      best = ty * world.w + tx;
    }
  }
  return best;
}

/** Long ways between cities: around lakes and along coasts, where a search for a single path would give up. */
export class Routes implements System {
  readonly id = 'routes';
  readonly every = 200;
  private readonly fields: Array<Field | null> = [];
  private queue = new Int32Array(0);
  private readonly costs: { least: Int32Array; buckets: number[][] } = { least: new Int32Array(0), buckets: Array.from({ length: BUCKETS }, () => []) };

  init(s: Sim): void {
    this.fields.length = 0;
    this.queue = new Int32Array(s.world.size);
    this.costs.least = new Int32Array(s.world.size);
  }

  /** Forgets what is old: the land and the towns change. */
  tick(s: Sim): void {
    for (const [id, field] of this.fields.entries()) if (field && (s.tick > field.until || !s.cities.get(id))) this.fields[id] = null;
  }

  /** The land itself has changed. */
  forget(): void {
    this.fields.length = 0;
  }

  /** Tiles to walk between two cities; Infinity = too far, or no way at all. */
  between(s: Sim, a: City, b: City): number {
    // One field serves both directions: that of the older city.
    const [to, from] = a.id < b.id ? [a, b] : [b, a];
    const field = this.field(s, to);
    let far = field.far.get(from.id);
    if (far === undefined) {
      far = this.length(s.world, field, footing(s.world, from.x, from.y));
      field.far.set(from.id, far);
    }
    return far;
  }

  /** Tiles to walk from a point to a city; Infinity = too far, or no way at all. */
  walk(s: Sim, x: number, y: number, to: City): number {
    return this.length(s.world, this.field(s, to), footing(s.world, x, y));
  }

  /** Where to go next on the way to a city: the city itself as long as nothing lies between, otherwise a tile on the way around. -1 = straight on. */
  ahead(s: Sim, x: number, y: number, to: City): number {
    const { world } = s;
    const start = world.at(x, y);
    const straight = Math.hypot(to.x - x, to.y - y);
    if (start < 0 || straight < ROUTES.stride) return -1;
    const field = this.field(s, to);
    if (this.length(world, field, start) < straight * ROUTES.detour) return -1;
    let tile = start;
    for (let k = 0; field.toward[tile] !== 0 && field.toward[tile] !== HOME; k++) {
      if (k >= ROUTES.stride && walkable(world, tile)) return tile;
      tile = this.next(world, field, tile);
    }
    return -1;
  }

  /**
   * The way of an army from a point toward a city, along roads, up to `stop` tiles from it: x and y
   * of one mark per tile of the way, with rounded corners. Null = there is none.
   */
  march(s: Sim, x: number, y: number, to: City, stop: number): Float32Array | null {
    const { world } = s;
    const field = this.field(s, to);
    if (!field.roads) {
      field.roads = new Uint8Array(world.size);
      this.pave(world, field.roads, footing(world, to.x, to.y));
    }
    const { roads } = field;
    let tile = footing(world, x, y);
    if (tile < 0 || roads[tile] === 0) return null;
    const marks: number[] = [];
    for (;;) {
      const [mx, my] = [(tile % world.w) + 0.5, ((tile / world.w) | 0) + 0.5];
      marks.push(mx, my);
      if (roads[tile] === HOME || Math.hypot(mx - to.x, my - to.y) <= stop) break;
      const d = roads[tile] - 1;
      tile += DY[d] * world.w + DX[d];
    }
    return stride(world, marks);
  }

  /** Spreads from the city in the order of time spent (Dial's buckets): roads carry an army farther than forests. */
  private pave(world: World, toward: Uint8Array, start: number): void {
    const { least, buckets } = this.costs;
    const { w } = world;
    if (start < 0) return;
    least.fill(0x7fffffff);
    for (const bucket of buckets) bucket.length = 0;
    least[start] = 0;
    toward[start] = HOME;
    buckets[0].push(start);
    let waiting = 1;
    for (let cost = 0; waiting > 0 && cost < ROUTES.reach * ROUTES.slow; cost++) {
      const bucket = buckets[cost % BUCKETS];
      waiting -= bucket.length;
      for (let n = 0; n < bucket.length; n++) {
        const i = bucket[n];
        if (least[i] !== cost) continue;
        const x = i % w;
        const y = (i / w) | 0;
        const step = ROUTES.step / paceAt(world, i, FIRST_RACE);
        for (let d = 0; d < 8; d++) {
          const nx = x + DX[d];
          const ny = y + DY[d];
          if (!world.inside(nx, ny)) continue;
          const j = ny * w + nx;
          // Most neighbors have been reached before: no need to look at the ground there.
          if (least[j] <= cost || !walkable(world, j)) continue;
          if ((d & 1) === 1 && !(walkable(world, y * w + nx) && walkable(world, ny * w + x))) continue;
          const sum = cost + Math.max(1, Math.min(BUCKETS - 1, Math.round((d & 1) === 1 ? step * LONG : step)));
          if (sum >= least[j]) continue;
          least[j] = sum;
          toward[j] = ((d + 4) & 7) + 1;
          buckets[sum % BUCKETS].push(j);
          waiting++;
        }
      }
      bucket.length = 0;
    }
  }

  private next(world: World, field: Field, tile: number): number {
    const d = field.toward[tile] - 1;
    return tile + DY[d] * world.w + DX[d];
  }

  private length(world: World, field: Field, start: number): number {
    if (start < 0 || field.toward[start] === 0) return Infinity;
    let sum = 0;
    for (let tile = start; field.toward[tile] !== HOME; tile = this.next(world, field, tile)) sum += (field.toward[tile] & 1) === 0 ? LONG : 1;
    return sum;
  }

  private field(s: Sim, c: City): Field {
    const known = this.fields[c.id];
    if (known) return known;
    const { world } = s;
    const field: Field = { city: c.id, until: s.tick + yearsToTicks(ROUTES.years), toward: new Uint8Array(world.size), far: new Map(), roads: null };
    this.fields[c.id] = field;
    const start = footing(world, c.x, c.y);
    if (start >= 0) this.flood(world, field.toward, start);
    return field;
  }

  /** Spreads from the city over dry land, ring by ring. */
  private flood(world: World, toward: Uint8Array, start: number): void {
    const { queue } = this;
    const { w } = world;
    let head = 0;
    let tail = 0;
    let ring = 1;
    queue[tail++] = start;
    toward[start] = HOME;
    for (let steps = 0; steps < ROUTES.reach && head < tail; steps++) {
      for (; head < ring; head++) {
        const i = queue[head];
        const x = i % w;
        const y = (i / w) | 0;
        for (let k = 0; k < 8; k++) {
          const d = TURNS[k];
          const nx = x + DX[d];
          const ny = y + DY[d];
          if (!world.inside(nx, ny)) continue;
          const j = ny * w + nx;
          if (toward[j] !== 0 || !walkable(world, j)) continue;
          if (k >= 4 && !(walkable(world, y * w + nx) && walkable(world, ny * w + x))) continue;
          toward[j] = ((d + 4) & 7) + 1;
          queue[tail++] = j;
        }
      }
      ring = tail;
    }
  }
}

/** Rounds off the corners of a way, and puts its marks exactly one tile apart. */
export function stride(world: World, marks: readonly number[]): Float32Array {
  const count = marks.length / 2;
  const round = (n: number, axis: 0 | 1): number => {
    let sum = 0;
    const reach = Math.min(SMOOTH, n, count - 1 - n);
    for (let k = n - reach; k <= n + reach; k++) sum += marks[k * 2 + axis];
    return sum / (reach * 2 + 1);
  };
  let [x, y] = marks;
  const out = [x, y];
  for (let n = 1; n < count; n++) {
    let [tx, ty] = [round(n, 0), round(n, 1)];
    if (!walkable(world, world.at(tx, ty))) [tx, ty] = [marks[n * 2], marks[n * 2 + 1]];
    for (let left = Math.hypot(tx - x, ty - y); left >= 1; left--) {
      x += (tx - x) / left;
      y += (ty - y) / left;
      out.push(x, y);
    }
  }
  return Float32Array.from(out);
}
