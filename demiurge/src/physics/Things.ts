import { BIOME, LOOSE, SOURCE, THING, THINGS, TICKS_PER_SECOND, TICKS_PER_YEAR, TREE, type SourceId, type ThingId } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { World } from '../world/World';
import { burn, kindle } from './Breaking';
import { meet, strike } from './Hits';
import { calve, look } from './Keeping';
import { KIND, LIE, Loose } from './Loose';
import type { Push } from './Push';
import { tumble } from './Rolling';
import { plunge, soaks, swim } from './Swimming';

export { THINGS, type ThingId };

/** What else can be said about a body that comes into the world. */
export interface About {
  /** 1 = as big as usual. Boulders come in three sizes (LOOSE.boulder). */
  readonly size?: number;
  /** Picture: the species of a trunk (TREE), the rock of a boulder (0 grey, 1 basalt, 2 sandstone). */
  readonly look?: number;
  /** Where it comes from, and the name of the town or ship it belonged to. */
  readonly source?: SourceId | number;
  readonly from?: string;
  /** What is in it: a GOOD, and how much. */
  readonly good?: number;
  readonly amount?: number;
  /** Direction of its long axis (radians). */
  readonly angle?: number;
  readonly burning?: boolean;
}

const NOTHING: About = {};
/** Displacement in one tick that no longer counts as moving. */
const STILL = LOOSE.still / TICKS_PER_SECOND;

/** Loose bodies: what rolls, floats, flies and lies about. */
export class Things implements System {
  readonly id = 'things';
  readonly every = 1;
  readonly pool = new Loose();
  private w = 1;

  init({ world }: Sim): void {
    this.pool.reset(world.w, world.h);
    this.w = world.w;
  }

  tick(s: Sim): void {
    const p = this.pool;
    // Backwards: whoever falls asleep or breaks makes room for the last one, which has had its turn.
    for (let k = p.stirring - 1; k >= 0; k--) {
      if (k >= p.stirring) continue;
      const i = p.awake[k];
      if (p.moved[i] === s.tick || p.state[i] === LIE.held) continue;
      p.moved[i] = s.tick;
      this.step(s, i);
    }
    for (let i = s.tick % LOOSE.look; i < p.top; i += LOOSE.look) if (p.alive[i] === 1) look(s, p, i);
    if (s.tick % TICKS_PER_SECOND === 0) calve(s);
  }

  private step(s: Sim, i: number): void {
    const p = this.pool;
    p.prevX[i] = p.x[i];
    p.prevY[i] = p.y[i];
    p.prevZ[i] = p.z[i];
    if (p.burning[i] !== 0 && burn(s, p, i)) return;
    if (p.state[i] <= LIE.air) tumble(s, p, i);
    else swim(s, p, i);
    if (p.alive[i] === 0) return;
    if (p.state[i] <= LIE.air) {
      const speed = Math.sqrt(p.vx[i] * p.vx[i] + p.vy[i] * p.vy[i]);
      if (speed > LOOSE.harm.from) strike(s, p, i, speed);
    }
    // What drifts is slow: it is enough to look for others in every second tick.
    if (p.state[i] !== LIE.sink && p.turn[i] >= 0 && (p.state[i] !== LIE.afloat || ((s.tick + i) & 1) === 0)) meet(s, p, i);
    if (p.alive[i] === 0) return;
    p.place(i);
    if (p.state[i] !== LIE.land) return;
    if (Math.abs(p.x[i] - p.prevX[i]) + Math.abs(p.y[i] - p.prevY[i]) > STILL) p.quiet[i] = 0;
    else if (++p.quiet[i] > LOOSE.quiet && p.burning[i] === 0) p.rest(i);
  }

  /**
   * Puts a body into the world, with a speed in tiles per second. Returns its handle (see `pool.resolve`),
   * or -1 if there is no room for more: everything that lies about is more recent than half a year, or on the move.
   */
  drop(s: Sim, kind: ThingId, x: number, y: number, z = 0, vx = 0, vy = 0, vz = 0, about: About = NOTHING): number {
    const { world, rng } = s;
    let tile = world.at(x, y);
    if (tile < 0) return -1;
    const p = this.pool;
    let i = p.allocate();
    if (i < 0) {
      this.forget(s);
      i = p.allocate();
      if (i < 0) return -1;
    }
    if (z <= 0 && world.solid[tile] !== 0) {
      const beside = s.buildings.beside(world, tile);
      if (beside >= 0) {
        tile = beside;
        x = (tile % world.w) + 0.5;
        y = ((tile / world.w) | 0) + 0.5;
      }
    }
    const k = THING[kind];
    const size = about.size ?? 1;
    p.kind[i] = k;
    p.x[i] = p.prevX[i] = x;
    p.y[i] = p.prevY[i] = y;
    p.z[i] = p.prevZ[i] = Math.max(0, z);
    p.vx[i] = vx;
    p.vy[i] = vy;
    p.vz[i] = vz;
    p.tile[i] = tile;
    p.size[i] = size;
    p.mass[i] = KIND.mass[k] * size ** 3;
    p.radius[i] = KIND.radius[k] * size;
    p.look[i] = about.look ?? usualLook(world, k, tile);
    p.angle[i] = about.angle ?? rng.range(0, Math.PI);
    p.good[i] = about.good ?? 0;
    p.amount[i] = about.amount ?? 0;
    p.why[i] = typeof about.source === 'number' ? about.source : SOURCE[about.source ?? 'god'];
    p.from[i] = about.from ?? '';
    p.born[i] = s.tick;
    p.until[i] = s.tick + Math.round(KIND.years[k] * rng.range(0.75, 1.3) * TICKS_PER_YEAR);
    p.state[i] = z > 0 || vz > 0 ? LIE.air : LIE.land;
    p.wake(i);
    p.place(i);
    if (p.state[i] === LIE.land && soaks(world, p, i, tile)) plunge(s, p, i, 0);
    if (about.burning === true) kindle(p, i);
    return p.handle(i);
  }

  /** Makes room: what has lain about longest for its kind is gone. */
  private forget(s: Sim): void {
    const p = this.pool;
    let oldest = -1;
    let most = 0.08;
    for (let i = 0; i < p.top; i++) {
      if (p.alive[i] === 0 || p.turn[i] >= 0) continue;
      const age = (s.tick - p.born[i]) / Math.max(1, p.until[i] - p.born[i]);
      if (age <= most) continue;
      most = age;
      oldest = i;
    }
    if (oldest >= 0) p.release(oldest);
  }

  /** A blow that runs outward from a place throws all bodies within `radius`; `force` is the speed it gives to a mass of 1 in the middle. */
  shove(_s: Sim, x: number, y: number, radius: number, force: number): void {
    const p = this.pool;
    const x1 = p.col(x + radius);
    const y1 = p.row(y + radius);
    for (let cy = p.row(y - radius); cy <= y1; cy++) {
      for (let cx = p.col(x - radius); cx <= x1; cx++) {
        for (let i = p.first(cx, cy); i >= 0; i = p.next[i]) {
          const dx = p.x[i] - x;
          const dy = p.y[i] - y;
          const d = Math.hypot(dx, dy);
          if (d > radius || p.state[i] >= LIE.sink) continue;
          const push = (force * (1 - d / radius)) / Math.sqrt(Math.max(0.3, p.mass[i]));
          if (push < 0.4) continue;
          const away = Math.max(0.2, d);
          this.hurl(i, p.vx[i] + (dx / away) * push, p.vy[i] + (dy / away) * push, push * LOOSE.shove.lift);
        }
      }
    }
  }

  /** Gives a body a new speed and wakes it. */
  hurl(i: number, vx: number, vy: number, vz: number): void {
    const p = this.pool;
    const speed = Math.sqrt(vx * vx + vy * vy + vz * vz);
    const k = speed > LOOSE.most ? LOOSE.most / speed : 1;
    p.vx[i] = vx * k;
    p.vy[i] = vy * k;
    p.vz[i] = vz * k;
    p.wake(i);
    if (vz <= LOOSE.hop) return;
    p.state[i] = LIE.air;
    p.bed[i] = -1;
    if (p.z[i] <= 0) p.z[i] = 0.01;
  }

  /**
   * Water or mud that moves over a tile takes along what lies there. `vx`, `vy` is its speed, `grip` 0..1 how much of
   * it a mass of 1 takes on with this call; heavy bodies take less. Costs one look into a list if nothing is there.
   */
  carry(tile: number, vx: number, vy: number, grip: number): void {
    const p = this.pool;
    const { w } = this;
    const x = tile % w;
    const y = (tile / w) | 0;
    for (let i = p.near(x, y); i >= 0; i = p.next[i]) {
      if (p.tile[i] !== tile || p.state[i] >= LIE.sink) continue;
      const k = Math.min(1, grip / Math.cbrt(Math.max(0.2, p.mass[i])));
      p.wake(i);
      p.vx[i] += (vx - p.vx[i]) * k;
      p.vy[i] += (vy - p.vy[i]) * k;
    }
  }

  /** A whirlwind over a place for `dt` seconds: light things rise and circle, heavy ones only shudder. */
  whirl(x: number, y: number, radius: number, spin: number, force: number, dt: number): void {
    const p = this.pool;
    const reach = radius * 1.7 + 0.5;
    const { up, around, inward, top } = LOOSE.whirl;
    const x1 = p.col(x + reach);
    const y1 = p.row(y + reach);
    for (let cy = p.row(y - reach); cy <= y1; cy++) {
      for (let cx = p.col(x - reach); cx <= x1; cx++) {
        for (let i = p.first(cx, cy); i >= 0; i = p.next[i]) {
          const dx = p.x[i] - x;
          const dy = p.y[i] - y;
          const d = Math.max(0.1, Math.hypot(dx, dy));
          if (d > reach || p.state[i] >= LIE.sink) continue;
          const k = (force * dt * (1 - 0.5 * (d / reach))) / Math.sqrt(p.mass[i]);
          const lift = up * k - (p.state[i] === LIE.air ? 0 : 1.2);
          if (lift <= 0) continue;
          const high = Math.max(0, 1 - p.z[i] / top);
          this.hurl(i, p.vx[i] + (-(dy / d) * spin * around - (dx / d) * inward) * k, p.vy[i] + ((dx / d) * spin * around - (dy / d) * inward) * k, Math.min(9, p.vz[i] + lift * high));
        }
      }
    }
  }

  /** Those who walk go around what is too big to step over: adds to `push` the way out, seen from somebody who moves with `vx`, `vy`. */
  sidestep(x: number, y: number, vx: number, vy: number, push: Push): void {
    const p = this.pool;
    if (p.count === 0) return;
    const { bulk, room, force } = LOOSE.sidestep;
    const x1 = p.col(x + bulk);
    const y1 = p.row(y + bulk);
    for (let cy = p.row(y - bulk); cy <= y1; cy++) {
      for (let cx = p.col(x - bulk); cx <= x1; cx++) {
        for (let i = p.first(cx, cy); i >= 0; i = p.next[i]) {
          if (p.mass[i] < LOOSE.trail.mass || p.state[i] !== LIE.land) continue;
          const dx = x - p.x[i];
          const dy = y - p.y[i];
          const reach = p.radius[i] + room;
          const d2 = dx * dx + dy * dy;
          if (d2 >= reach * reach) continue;
          const d = Math.max(0.05, Math.sqrt(d2));
          const k = ((1 - d / reach) * force) / d;
          // Past it on the side they are already on.
          const side = dx * vy - dy * vx < 0 ? -1 : 1;
          push.x += (dx - dy * side) * k;
          push.y += (dy + dx * side) * k;
        }
      }
    }
  }

  /** The slot of the body nearest to a place, or -1. The bigger it is, the easier it is found. */
  at(x: number, y: number, reach: number): number {
    const p = this.pool;
    const far = reach + 1;
    let best = -1;
    let least = Infinity;
    const x1 = p.col(x + far);
    const y1 = p.row(y + far);
    for (let cy = p.row(y - far); cy <= y1; cy++) {
      for (let cx = p.col(x - far); cx <= x1; cx++) {
        for (let i = p.first(cx, cy); i >= 0; i = p.next[i]) {
          if (p.state[i] === LIE.sink) continue;
          const d = Math.hypot(p.x[i] - x, p.y[i] - p.z[i] - p.radius[i] * 0.4 - y) - p.radius[i];
          if (d > reach || d >= least) continue;
          least = d;
          best = i;
        }
      }
    }
    return best;
  }

  /** The eraser. Returns how many are gone. */
  erase(s: Sim, inside: (x: number, y: number) => boolean): number {
    const p = this.pool;
    let n = 0;
    for (let i = 0; i < p.top; i++) {
      if (p.alive[i] === 0 || p.state[i] === LIE.held || !inside(p.x[i], p.y[i])) continue;
      s.effects.burst('poof', p.x[i], p.y[i], 0.6 * p.size[i], 0.2);
      p.release(i);
      n++;
    }
    return n;
  }

  /** Whether another trunk or plank would still be welcome: a wood that falls does not fill the whole world with logs. */
  room({ rng }: Sim): boolean {
    const full = this.pool.count / LOOSE.room;
    return full < LOOSE.spare || rng.float() > (full - LOOSE.spare) / (1 - LOOSE.spare);
  }
}

/** Bodies look like the land they come from. */
function usualLook(world: World, kind: number, tile: number): number {
  if (kind === THING.log) return TREE.oak;
  if (kind !== THING.boulder) return 0;
  const biome = world.biome[tile];
  return biome === BIOME.basalt || biome === BIOME.ashland ? 1 : biome === BIOME.desert || biome === BIOME.beach || biome === BIOME.savanna ? 2 : 0;
}
