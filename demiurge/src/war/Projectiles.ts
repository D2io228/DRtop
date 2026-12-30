import { BODY, FLYING, secondsToTicks, SHOT, SHOTS, TICKS_PER_SECOND } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { pierce } from '../civ/Combat';
import type { Dragon } from '../dragon/Dragon';
import { pierced } from '../dragon/Wounds';
import { hostile } from '../civ/Foes';
import { NONE, STATE, type Cause } from '../sim/Creatures';
import { DEAD } from '../sim/SpatialHash';
import { hitDeck, holed } from '../sea/Gunnery';
import { crash } from './Engines';

const DT = 1 / TICKS_PER_SECOND;
const floats = (): Float32Array => new Float32Array(FLYING.most);
const ints = (): Int32Array => new Int32Array(FLYING.most);

/** Everything that has been shot: bodies in the gravity of the world, then shafts in the ground. */
export class Projectiles implements System {
  readonly id = 'projectiles';
  readonly every = 1;
  /** Slots in use, without gaps. */
  count = 0;
  readonly kind = new Uint8Array(FLYING.most);
  readonly x = floats();
  readonly y = floats();
  readonly z = floats();
  /** Where it was at the start of the tick, for smooth drawing. */
  readonly prevX = floats();
  readonly prevY = floats();
  readonly prevZ = floats();
  readonly vx = floats();
  readonly vy = floats();
  readonly vz = floats();
  /** Ticks until it comes down; from then on, ticks until it is gone, as a negative number. */
  readonly left = ints();
  private readonly force = floats();
  /** Handles of the one who shot and the one who is meant. */
  private readonly owner = ints();
  private readonly target = ints();
  /** The dragon it is meant for, or 0. */
  private readonly prey = ints();
  private readonly causes: Cause[] = [];

  init(): void {
    this.count = 0;
  }

  /** Lets something fly from slot `i`, or from a tower or an engine they serve, so that it comes down at x, y, or meets a dragon above that place. */
  fire(s: Sim, kind: number, i: number, x: number, y: number, target: number, force: number, cause: Cause, from?: { readonly x: number; readonly y: number; readonly z?: number }, prey?: Dragon): void {
    const { pool } = s.animals;
    const shot = SHOTS[kind];
    if (this.count >= FLYING.most) this.remove(0);
    const n = this.count++;
    const [fx, fy, fz] = [from?.x ?? pool.x[i], from?.y ?? pool.y[i], from?.z ?? shot.from];
    const dx = x - fx;
    const dy = y - fy;
    const ticks = Math.max(3, Math.round((Math.hypot(dx, dy) / shot.speed) * TICKS_PER_SECOND));
    const time = ticks * DT;
    this.kind[n] = kind;
    this.x[n] = this.prevX[n] = fx;
    this.y[n] = this.prevY[n] = fy;
    this.z[n] = this.prevZ[n] = fz;
    this.vx[n] = dx / time;
    this.vy[n] = dy / time;
    // As much upward as gravity takes back on the way.
    this.vz[n] = ((prey ? prey.z + 0.6 : shot.to) - fz) / time + (BODY.gravity * (time + DT)) / 2;
    this.left[n] = ticks;
    this.force[n] = force;
    this.owner[n] = pool.handle(i);
    this.target[n] = target < 0 ? NONE : pool.handle(target);
    this.prey[n] = prey?.id ?? 0;
    this.causes[n] = cause;
  }

  tick(s: Sim): void {
    const { x, y, z, prevX, prevY, prevZ, vx, vy, vz, left } = this;
    for (let n = this.count - 1; n >= 0; n--) {
      if (left[n] <= 0) {
        if (++left[n] >= 0) this.remove(n);
        continue;
      }
      prevX[n] = x[n];
      prevY[n] = y[n];
      prevZ[n] = z[n];
      vz[n] -= BODY.gravity * DT;
      x[n] += vx[n] * DT;
      y[n] += vy[n] * DT;
      z[n] += vz[n] * DT;
      if (--left[n] === 0) this.land(s, n);
    }
  }

  private land(s: Sim, n: number): void {
    const { pool } = s.animals;
    const { x, y, z } = this;
    const shot = SHOTS[this.kind[n]];
    const owner = pool.resolve(this.owner[n]);
    if (this.kind[n] === SHOT.iron && s.world.water[s.world.at(x[n], y[n])] !== 0) {
      if (!holed(s, owner, x[n], y[n], this.force[n])) s.effects.burst('splash', x[n], y[n], 0.7);
      return this.remove(n);
    }
    if (this.kind[n] === SHOT.stone || this.kind[n] === SHOT.iron) {
      crash(s, owner, x[n], y[n], this.force[n]);
      return this.remove(n);
    }
    if (this.prey[n] !== 0) {
      if (pierced(s, this.prey[n], x[n], y[n], z[n], this.force[n], owner)) return this.remove(n);
      // Past the dragon, and down again somewhere behind it.
      this.prey[n] = 0;
      if (z[n] > 0.5) {
        const v = this.vz[n];
        this.left[n] = Math.max(1, Math.round(((v + Math.sqrt(v * v + 2 * BODY.gravity * z[n])) / BODY.gravity) * TICKS_PER_SECOND));
        return;
      }
    }
    const hit = this.struck(s, n, owner);
    if (hit >= 0) {
      pierce(s, owner, hit, this.force[n], this.causes[n]);
      return this.remove(n);
    }
    const tile = s.world.at(x[n], y[n]);
    if (s.world.water[tile] !== 0) {
      if (hitDeck(s, owner, x[n], y[n], this.force[n], this.causes[n])) return this.remove(n);
      s.effects.burst('droplets', x[n], y[n], 0.6);
      return this.remove(n);
    }
    z[n] = this.prevZ[n] = 0;
    this.prevX[n] = x[n];
    this.prevY[n] = y[n];
    this.left[n] = -secondsToTicks(shot.sticks);
  }

  /** Whom it hits: the one it was meant for, or an enemy who stands where it comes down. */
  private struck(s: Sim, n: number, owner: number): number {
    const { pool, hash } = s.animals;
    const { meant, reach } = SHOTS[this.kind[n]];
    const x = this.x[n];
    const y = this.y[n];
    const target = pool.resolve(this.target[n]);
    if (target >= 0 && open(pool.state[target]) && Math.hypot(pool.x[target] - x, pool.y[target] - y) <= meant) return target;
    if (owner < 0) return NONE;
    let best = NONE;
    let least = reach * reach;
    const cx1 = hash.highX(x, reach);
    const cy1 = hash.highY(y, reach);
    for (let cy = hash.low(y, reach); cy <= cy1; cy++) {
      const row = cy * hash.cols;
      const end = hash.start[row + cx1 + 1];
      for (let k = hash.start[row + hash.low(x, reach)]; k < end; k++) {
        if (hash.kind[k] >= DEAD) continue;
        const d2 = (hash.x[k] - x) ** 2 + (hash.y[k] - y) ** 2;
        if (d2 >= least || !open(pool.state[hash.items[k]]) || !hostile(s, owner, hash.items[k])) continue;
        least = d2;
        best = hash.items[k];
      }
    }
    return best;
  }

  private remove(n: number): void {
    const last = --this.count;
    if (n === last) return;
    const { kind, x, y, z, prevX, prevY, prevZ, vx, vy, vz, left, force, owner, target, prey, causes } = this;
    kind[n] = kind[last];
    x[n] = x[last];
    y[n] = y[last];
    z[n] = z[last];
    prevX[n] = prevX[last];
    prevY[n] = prevY[last];
    prevZ[n] = prevZ[last];
    vx[n] = vx[last];
    vy[n] = vy[last];
    vz[n] = vz[last];
    left[n] = left[last];
    force[n] = force[last];
    owner[n] = owner[last];
    target[n] = target[last];
    prey[n] = prey[last];
    causes[n] = causes[last];
  }
}

/** Can somebody in this state be hit? */
const open = (state: number): boolean => state !== STATE.indoors && state !== STATE.held && state !== STATE.dead;
