import { BODY, FIRST_RACE, GALE, HERD, isPerson, PATHS, RIDING, ROADS, TICKS_PER_SECOND, WAYS } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { System } from '../engine/Scheduler';
import { invites } from '../civ/Traffic';
import type { World } from '../world/World';
import { FLAG, STATE, type Creatures } from './Creatures';
import { paceAt, passable } from './Ground';
import { chase } from './Hunting';
import { ACCEL, RUN, SOCIAL, STRIDE, SWIMS, TURN } from './Kinds';
import { DEAD } from './SpatialHash';

const DT = 1 / TICKS_PER_SECOND;
const COS = Math.cos(ROADS.turn);
const SIN = Math.sin(ROADS.turn);
/** Arrival: starts to slow down here, and counts as there. */
const SLOW_AT = 0.9;
const THERE = 0.22;
/** A waypoint is passed when this near (lookahead). */
const CORNER = 0.7;
/** Slower than this along a wall (tiles per second) means running into it, not sliding past. */
const PUSH = 0.12;

/** Steering (Reynolds): every walking animal wishes for a velocity; its body follows as fast as it can. */
export class Movement implements System {
  readonly id = 'movement';
  readonly every = 1;

  init(): void {}

  tick(s: Sim): void {
    const { pool } = s.animals;
    const { alive, state, flags, vx, vy, count } = pool;
    for (let i = 0; i < count; i++) {
      if (alive[i] === 0) continue;
      const doing = state[i];
      if (doing >= STATE.airborne || doing === STATE.indoors) continue;
      if (doing === STATE.hunt) chase(s, i);
      const still = (flags[i] & (FLAG.still | FLAG.arrived)) !== 0;
      if (still && vx[i] === 0 && vy[i] === 0) {
        // Even standing animals make room for each other, but nobody needs that every tick.
        if (((s.tick + i) & 7) === 0) this.makeRoom(s, i);
        continue;
      }
      if (still) pool.wishX[i] = pool.wishY[i] = 0;
      else if (((s.tick + i) & (doing === STATE.flee || doing === STATE.hunt ? 1 : SWIMS[pool.species[i]] === 1 ? 7 : 3)) === 0) this.steer(s, i);
      this.advance(s, i);
    }
  }

  /** Blends path following, arrival, separation and the pull of the herd into one wish. */
  private steer(s: Sim, i: number): void {
    const { pool } = s.animals;
    const { x, y, flags, pathLength, pathAt } = pool;
    if ((flags[i] & FLAG.searching) !== 0) {
      pool.wishX[i] = pool.wishY[i] = 0;
      return;
    }
    const base = i * PATHS.waypoints;
    let toX = pool.goalX[i];
    let toY = pool.goalY[i];
    let last = true;
    while (pathAt[i] < pathLength[i] - 1) {
      toX = pool.pathX[base + pathAt[i]] + 0.5;
      toY = pool.pathY[base + pathAt[i]] + 0.5;
      last = false;
      if (Math.abs(toX - x[i]) + Math.abs(toY - y[i]) > CORNER) break;
      pathAt[i]++;
      toX = pool.goalX[i];
      toY = pool.goalY[i];
      last = pathAt[i] >= pathLength[i] - 1;
    }
    let dx = toX - x[i];
    let dy = toY - y[i];
    const d = Math.max(0.01, Math.sqrt(dx * dx + dy * dy));
    // A hunter does not slow down in front of its prey.
    const chasing = pool.state[i] === STATE.hunt && pool.target[i] >= 0;
    if (last && !chasing && d < THERE) {
      flags[i] |= FLAG.arrived;
      pool.wishX[i] = pool.wishY[i] = 0;
      return;
    }
    const kind = pool.species[i];
    const wet = pool.state[i] === STATE.swim;
    let speed = pool.pace[i] * (wet ? BODY.swimSpeed : paceAt(s.world, s.world.at(x[i], y[i]), kind) * (pool.mount[i] !== 0 ? RIDING.pace : 1));
    if (last && !chasing && d < SLOW_AT) speed *= Math.max(0.35, d / SLOW_AT);
    dx /= d;
    dy /= d;
    if (!wet) {
      if (s.blizzards.list.length > 0) speed *= s.blizzards.pace(s, x[i], y[i]);
      else if (s.planet.dust.covers > 0) speed *= s.planet.dust.pace(x[i], y[i]);
      else if (s.air.peak > GALE.calmly) speed *= s.gales.pace(s, x[i], y[i], dx, dy);
    }
    if (kind >= FIRST_RACE && d > ROADS.free && !wet && pool.state[i] !== STATE.flee) {
      const side = this.trail(s.world, x[i], y[i], dx, dy);
      if (side !== 0) {
        const along = dx;
        dx = along * COS - dy * SIN * side;
        dy = along * SIN * side + dy * COS;
      }
    }
    dx *= speed;
    dy *= speed;
    const push = this.crowd(s, i, SOCIAL[kind] > 0);
    pool.wishX[i] = dx + push.x + (SOCIAL[kind] > 0 ? (push.vx - dx) * HERD.align * push.share : 0);
    pool.wishY[i] = dy + push.y + (SOCIAL[kind] > 0 ? (push.vy - dy) * HERD.align * push.share : 0);
  }

  /** Walkers bend their way toward worn ground (Helbing's trail model): -1 to one side, 1 to the other, 0 straight on. */
  private trail(world: World, x: number, y: number, dx: number, dy: number): number {
    const { ahead, tempt } = ROADS;
    const front = world.at(x + dx * ahead, y + dy * ahead);
    let most = (front < 0 ? 0 : invites(world, front)) + tempt;
    let side = 0;
    for (let k = -1; k <= 1; k += 2) {
      const tile = world.at(x + (dx * COS - dy * SIN * k) * ahead, y + (dx * SIN * k + dy * COS) * ahead);
      if (!passable(world, tile, false)) continue;
      const lure = invites(world, tile);
      if (lure <= most) continue;
      most = lure;
      side = k;
    }
    return side;
  }

  private readonly push = { x: 0, y: 0, vx: 0, vy: 0, share: 0 };

  /** Separation from everybody close, and the mean velocity of herd mates who are under way. */
  private crowd(s: Sim, i: number, herd: boolean): { x: number; y: number; vx: number; vy: number; share: number } {
    const { pool, hash } = s.animals;
    const { x, y, vx, vy, group } = pool;
    const { push } = this;
    push.x = push.y = push.vx = push.vy = push.share = 0;
    const px = x[i];
    const py = y[i];
    const reach = herd ? 1.8 : HERD.separation;
    const mine = group[i];
    let mates = 0;
    const cx1 = hash.highX(px, reach);
    const cy1 = hash.highY(py, reach);
    for (let cy = hash.low(py, reach); cy <= cy1; cy++) {
      const row = cy * hash.cols;
      const end = hash.start[row + cx1 + 1];
      for (let k = hash.start[row + hash.low(px, reach)]; k < end; k++) {
        const dx = px - hash.x[k];
        const dy = py - hash.y[k];
        const d2 = dx * dx + dy * dy;
        if (d2 > reach * reach || hash.kind[k] >= DEAD) continue;
        const j = hash.items[k];
        if (j === i) continue;
        if (d2 < HERD.separation * HERD.separation) {
          // Two on the same spot: the numbers decide who goes where.
          const d = Math.sqrt(d2);
          const force = (1 - d / HERD.separation) * HERD.push;
          push.x += d > 0.01 ? (dx / d) * force : i > j ? force : -force;
          push.y += d > 0.01 ? (dy / d) * force : 0;
        }
        if (herd && mine !== 0 && group[j] === mine && vx[j] * vx[j] + vy[j] * vy[j] > 0.1) {
          push.vx += vx[j];
          push.vy += vy[j];
          mates++;
        }
      }
    }
    s.things.sidestep(px, py, vx[i], vy[i], push);
    if (mates > 0) {
      push.vx /= mates;
      push.vy /= mates;
      push.share = Math.min(1, mates / 3);
    }
    return push;
  }

  private makeRoom(s: Sim, i: number): void {
    const push = this.crowd(s, i, false);
    if (push.x === 0 && push.y === 0) return;
    const { pool } = s.animals;
    const nx = pool.x[i] + push.x * 0.05;
    const ny = pool.y[i] + push.y * 0.05;
    if (!passable(s.world, s.world.at(nx, ny), SWIMS[pool.species[i]] === 1)) return;
    pool.x[i] = nx;
    pool.y[i] = ny;
  }

  /** Has run into the corner of something: walks along it toward its nearer end. False in front of a long wall. */
  private stepAside(world: World, { x, y, vx, vy }: Creatures, i: number, nx: number, ny: number, swims: boolean): boolean {
    const across = Math.abs(vx[i]) > Math.abs(vy[i]);
    const tile = across ? world.at(nx, y[i]) : world.at(x[i], ny);
    if (tile < 0) return false;
    const step = across ? world.w : 1;
    const at = across ? y[i] : x[i];
    const low = passable(world, tile - step, swims);
    const high = passable(world, tile + step, swims);
    if (!low && !high) return false;
    const side = low && (!high || at - Math.floor(at) <= 0.5) ? -1 : 1;
    const pace = side * Math.max(0.6, Math.abs(across ? vx[i] : vy[i]));
    const to = at + pace * DT;
    if (!passable(world, across ? world.at(x[i], to) : world.at(to, y[i]), swims)) return false;
    vx[i] = across ? 0 : pace;
    vy[i] = across ? pace : 0;
    if (across) y[i] = to;
    else x[i] = to;
    return true;
  }

  /** Limited acceleration and turning, then one step; slides along what it cannot enter. */
  private advance(s: Sim, i: number): void {
    const { world, animals } = s;
    const { pool } = animals;
    const { x, y, vx, vy, flags } = pool;
    const kind = pool.species[i];
    let ax = pool.wishX[i] - vx[i];
    let ay = pool.wishY[i] - vy[i];
    const a = Math.sqrt(ax * ax + ay * ay);
    const most = ACCEL[kind] * DT;
    if (a > most) {
      ax *= most / a;
      ay *= most / a;
    }
    const speed = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]);
    if (speed > 0.3 && a > 0) {
      // Sideways acceleration is what turns; at speed it is limited by the turn rate.
      const sx = -vy[i] / speed;
      const sy = vx[i] / speed;
      const side = ax * sx + ay * sy;
      const limit = TURN[kind] * DT * speed;
      if (side > limit || side < -limit) {
        const cut = side - (side > 0 ? limit : -limit);
        ax -= sx * cut;
        ay -= sy * cut;
      }
    }
    vx[i] += ax;
    vy[i] += ay;
    const now = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]);
    if (now < 0.04 && (flags[i] & (FLAG.still | FLAG.arrived)) !== 0) {
      vx[i] = vy[i] = 0;
      return;
    }
    const swims = SWIMS[kind] === 1;
    const wet = pool.state[i] === STATE.swim;
    const before = !isPerson(kind) ? -1 : world.at(x[i], y[i]);
    const nx = x[i] + vx[i] * DT;
    const ny = y[i] + vy[i] * DT;
    if (wet ? world.at(nx, ny) >= 0 : passable(world, world.at(nx, ny), swims)) {
      x[i] = nx;
      y[i] = ny;
    } else if (Math.abs(vx[i]) > PUSH && passable(world, world.at(nx, y[i]), swims)) {
      x[i] = nx;
      vy[i] = 0;
    } else if (Math.abs(vy[i]) > PUSH && passable(world, world.at(x[i], ny), swims)) {
      y[i] = ny;
      vx[i] = 0;
    } else if (!this.stepAside(world, pool, i, nx, ny, swims)) {
      // Head-on into something, such as a house that was not there before: the way must be found anew.
      vx[i] = vy[i] = 0;
      flags[i] |= FLAG.arrived;
      pool.pathLength[i] = 0;
    }
    if (before >= 0) {
      const tile = world.at(x[i], y[i]);
      if (tile !== before) s.traffic.tread(s, tile, (pool.load[i] > 0 ? ROADS.loaded : ROADS.step) * WAYS[kind - FIRST_RACE].tread);
    }
    pool.animPhase[i] += (now * DT) / STRIDE[kind];
    if (pool.animPhase[i] > 1024) pool.animPhase[i] -= 1024;
    if (vx[i] > 0.15) flags[i] &= ~FLAG.left;
    else if (vx[i] < -0.15) flags[i] |= FLAG.left;
    // Running empties the breath, walking refills it.
    if (now > RUN[kind] * 0.65) pool.stamina[i] -= DT;
  }
}
