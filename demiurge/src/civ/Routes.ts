import { ROUTES, yearsToTicks } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { passable } from '../sim/Ground';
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
}

const HOME = 9;
const LONG = Math.SQRT2;
/** Straight steps before diagonal ones, so that ways do not zigzag. */
const TURNS = [0, 2, 4, 6, 1, 3, 5, 7];

/** The nearest dry tile to a place, or -1. */
function footing(world: World, x: number, y: number): number {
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

  init(s: Sim): void {
    this.fields.length = 0;
    this.queue = new Int32Array(s.world.size);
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
      if (k >= ROUTES.stride && passable(world, tile, false)) return tile;
      tile = this.next(world, field, tile);
    }
    return -1;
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
    const field: Field = { city: c.id, until: s.tick + yearsToTicks(ROUTES.years), toward: new Uint8Array(world.size), far: new Map() };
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
          if (toward[j] !== 0 || !passable(world, j, false)) continue;
          if (k >= 4 && !(passable(world, y * w + nx, false) && passable(world, ny * w + x, false))) continue;
          toward[j] = ((d + 4) & 7) + 1;
          queue[tail++] = j;
        }
      }
      ring = tail;
    }
  }
}
