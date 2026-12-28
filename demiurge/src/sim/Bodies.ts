import { BODY, CROSSING, FLOOD, ICE, KIND_COUNT, SPATE, TICKS_PER_SECOND, isPerson } from '../engine/config';
import { bears } from '../physics/Ice';
import type { Sim } from '../engine/Sim';
import type { System } from '../engine/Scheduler';
import { FLAG, STATE } from './Creatures';
import { swimOn } from './Crossing';
import { MASS, RUN, SWIMS } from './Kinds';
import { leave } from './Shelter';
import { stay } from './Travel';

const DT = 1 / TICKS_PER_SECOND;
/** Tiles a swimmer can see the shore from. */
const SHORE_SEARCH = 60;
/** Pitch of a thud: heavy animals sound deep. */
const THUD = Float32Array.from({ length: KIND_COUNT }, (_, k) => 1.6 / (0.6 + Math.sqrt(MASS[k])));

/** Everything that flies, tumbles, slides or burns. Also opens the tick: old positions, neighbor lists. */
export class Bodies implements System {
  readonly id = 'bodies';
  readonly every = 1;

  init(s: Sim): void {
    s.animals.hash.rebuild(s.animals.pool);
  }

  tick(s: Sim): void {
    const { pool, hash } = s.animals;
    pool.prevX.set(pool.x);
    pool.prevY.set(pool.y);
    pool.prevZ.set(pool.z);
    hash.rebuild(pool);
    const { alive, state, flags, count } = pool;
    for (let i = 0; i < count; i++) {
      if (alive[i] === 0) continue;
      const doing = state[i];
      if (doing === STATE.airborne) this.fly(s, i);
      else if (doing === STATE.dizzy) this.slide(s, i);
      else if (doing === STATE.dead) this.settle(s, i);
      else if (doing !== STATE.held && doing !== STATE.buried && ((s.tick + i) & 3) === 0) this.checkGround(s, i);
      if ((flags[i] & FLAG.burning) !== 0 && doing !== STATE.dead) this.blaze(s, i);
    }
  }

  /** Sends a body into the air. */
  launch(s: Sim, i: number, vx: number, vy: number, vz: number): void {
    const { pool } = s.animals;
    const speed = Math.sqrt(vx * vx + vy * vy + vz * vz);
    const k = speed > BODY.maxSpeed ? BODY.maxSpeed / speed : 1;
    pool.vx[i] = vx * k;
    pool.vy[i] = vy * k;
    pool.vz[i] = vz * k;
    if (pool.state[i] === STATE.dead) {
      if (pool.z[i] <= 0) pool.z[i] = 0.01;
      return;
    }
    leave(s, i);
    stay(s, i);
    pool.flags[i] &= ~FLAG.bound;
    pool.state[i] = STATE.airborne;
    if (pool.z[i] <= 0) pool.z[i] = 0.01;
  }

  private fly(s: Sim, i: number): void {
    const { pool } = s.animals;
    const { vx, vy, vz, z } = pool;
    vz[i] -= BODY.gravity * DT;
    const drag = 1 - BODY.drag * DT;
    vx[i] *= drag;
    vy[i] *= drag;
    this.shift(s, i);
    z[i] += vz[i] * DT;
    if (z[i] < 0.9 && vx[i] * vx[i] + vy[i] * vy[i] > BODY.knock * BODY.knock) this.collide(s, i);
    if (z[i] <= 0) this.land(s, i);
  }

  /** Moves without asking the ground, but never off the map. */
  private shift(s: Sim, i: number): void {
    const { pool } = s.animals;
    const { world } = s;
    const { x, y, vx, vy } = pool;
    x[i] += vx[i] * DT;
    y[i] += vy[i] * DT;
    if (x[i] < 0.5 || x[i] > world.w - 0.5) {
      x[i] = Math.min(world.w - 0.5, Math.max(0.5, x[i]));
      vx[i] *= -0.4;
    }
    if (y[i] < 0.5 || y[i] > world.h - 0.5) {
      y[i] = Math.min(world.h - 0.5, Math.max(0.5, y[i]));
      vy[i] *= -0.4;
    }
  }

  private land(s: Sim, i: number): void {
    const { animals, world, effects } = s;
    const { pool } = animals;
    const { x, y, z, vz, state } = pool;
    const impact = -vz[i];
    const kind = pool.species[i];
    z[i] = 0;
    const tile = world.at(x[i], y[i]);
    if (world.isDeep(tile)) {
      effects.burst('splash', x[i], y[i], Math.min(2, 0.5 + impact / 10));
      effects.sound('splash', x[i], y[i], Math.min(1.4, 0.4 + impact / 14), THUD[kind]);
      vz[i] = 0;
      pool.vx[i] *= 0.2;
      pool.vy[i] *= 0.2;
      if (state[i] === STATE.dead) return;
      pool.state[i] = SWIMS[kind] === 1 ? STATE.wander : STATE.swim;
      pool.until[i] = s.tick;
      stay(s, i);
      return;
    }
    pool.flags[i] &= ~FLAG.bound;
    if (impact > 3) {
      effects.burst('dust', x[i], y[i], Math.min(2, impact / 9));
      effects.sound('thud', x[i], y[i], Math.min(1.5, impact / 12), THUD[kind]);
    }
    if (world.fire[tile] !== 0) pool.flags[i] |= FLAG.burning;
    const harm = (impact - BODY.safeLanding) * BODY.fallDamage;
    if (harm > 0 && state[i] !== STATE.dead) animals.hurt(s, i, harm, 'fall');
    if (impact * BODY.bounce > BODY.restBelow) {
      vz[i] = impact * BODY.bounce;
      z[i] = 0.01;
      pool.vx[i] *= 0.7;
      pool.vy[i] *= 0.7;
      return;
    }
    vz[i] = 0;
    if (state[i] === STATE.dead) return;
    pool.state[i] = STATE.dizzy;
    pool.until[i] = s.tick + Math.round(BODY.dizzySeconds / DT);
  }

  /** On the ground but not yet in control: friction, then stars, then up again. */
  private slide(s: Sim, i: number): void {
    const { pool } = s.animals;
    const { vx, vy } = pool;
    const speed = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]);
    if (speed > 0.05) {
      const k = Math.max(0, 1 - (BODY.friction * DT) / Math.max(speed, 0.6));
      vx[i] *= k;
      vy[i] *= k;
      this.shift(s, i);
      if (s.world.isDeep(s.world.at(pool.x[i], pool.y[i]))) return this.land(s, i);
    }
    if (s.tick < pool.until[i]) return;
    pool.state[i] = STATE.wander;
    stay(s, i);
  }

  /** Carcasses are bodies too. */
  private settle(s: Sim, i: number): void {
    const { pool } = s.animals;
    if (pool.z[i] > 0 || pool.vz[i] !== 0) return this.fly(s, i);
    if (pool.vx[i] === 0 && pool.vy[i] === 0) return;
    pool.vx[i] *= 0.75;
    pool.vy[i] *= 0.75;
    if (Math.abs(pool.vx[i]) + Math.abs(pool.vy[i]) < 0.1) pool.vx[i] = pool.vy[i] = 0;
    this.shift(s, i);
  }

  /** Hits somebody hard enough: both tumble. */
  private collide(s: Sim, i: number): void {
    const { animals, effects } = s;
    const { pool, hash } = animals;
    const { x, y, vx, vy, vz } = pool;
    const r = BODY.knockRadius;
    const cx1 = hash.highX(x[i], r);
    const cy1 = hash.highY(y[i], r);
    for (let cy = hash.low(y[i], r); cy <= cy1; cy++) {
      const row = cy * hash.cols;
      const end = hash.start[row + cx1 + 1];
      for (let k = hash.start[row + hash.low(x[i], r)]; k < end; k++) {
        const j = hash.items[k];
        if (j === i || pool.alive[j] === 0 || pool.state[j] >= STATE.airborne) continue;
        const dx = x[j] - x[i];
        const dy = y[j] - y[i];
        if (dx * dx + dy * dy > r * r) continue;
        const share = (BODY.knockShare * MASS[pool.species[i]]) / Math.max(0.3, MASS[pool.species[j]]);
        const give = Math.min(1.2, share);
        this.launch(s, j, vx[i] * give, vy[i] * give, 3 + Math.abs(vz[i]) * 0.3);
        vx[i] *= 1 - BODY.knockShare;
        vy[i] *= 1 - BODY.knockShare;
        effects.sound('thud', x[i], y[i], 0.8, THUD[pool.species[j]]);
        effects.burst('fur', x[j], y[j], 1, 0.5);
        return;
      }
    }
  }

  /** The ground may have turned to water, or caught fire, under anybody's feet. */
  private checkGround(s: Sim, i: number): void {
    const { animals, world, rng, effects } = s;
    const { pool } = animals;
    const tile = world.at(pool.x[i], pool.y[i]);
    const kind = pool.species[i];
    const deep = world.landmass[tile] <= 0 || (world.flood[tile] >= SPATE.soaks && pool.state[i] !== STATE.indoors && s.waters.spate.takes(s, i, tile));
    // The blow of the water may have been the end.
    if (pool.state[i] === STATE.dead) return;
    if (pool.state[i] === STATE.indoors) {
      if (!deep || pool.boat[i] !== 0) return;
      leave(s, i);
    }
    if (world.fire[tile] !== 0) pool.flags[i] |= FLAG.burning;
    if (world.lava[tile] !== 0) s.lava.burn(s, i, tile, 4 * DT);
    if (world.solid[tile] !== 0) this.stepOut(s, i);
    if (SWIMS[kind] === 1) {
      // Stranded fish have little time.
      if (!deep) animals.hurt(s, i, 0.12, 'drowned');
      return;
    }
    const onIce = deep && bears(world, tile);
    const asks = ((s.tick >> 2) + i) % ICE.asks === 0;
    if (!deep || onIce) {
      if (pool.state[i] === STATE.swim) {
        pool.state[i] = STATE.wander;
        pool.flags[i] &= ~FLAG.bound;
        stay(s, i);
        effects.burst('droplets', pool.x[i], pool.y[i]);
      }
      // Nobody has any business out there: back to the shore, unless they are on their way over it.
      if (onIce && asks && (pool.flags[i] & (FLAG.still | FLAG.arrived)) !== 0 && pool.state[i] === STATE.wander) this.swimHome(s, i);
      return;
    }
    const fresh = pool.state[i] !== STATE.swim;
    if (fresh) {
      pool.state[i] = STATE.swim;
      pool.food[i] = 0;
      stay(s, i);
    }
    // While alive, `food` counts the seconds in the water.
    pool.food[i] += 4 * DT * s.seas.shore.tow(s, i, 4 * DT) * (world.ice[tile] > 0 ? ICE.bitter : 1);
    const strength = (pool.flags[i] & FLAG.bound) !== 0 ? CROSSING.seconds : BODY.swimSeconds;
    if (pool.food[i] > strength) animals.hurt(s, i, BODY.drown * 4 * DT, 'drowned');
    if (rng.chance(0.1)) effects.burst('droplets', pool.x[i], pool.y[i], 0.5);
    if ((pool.flags[i] & (FLAG.still | FLAG.arrived)) !== 0 && !swimOn(s, i) && (fresh || asks)) this.swimHome(s, i);
  }

  /** Fell on a roof, or a house was finished around them: down to the nearest free ground. */
  private stepOut(s: Sim, i: number): void {
    const { pool } = s.animals;
    const tile = s.buildings.beside(s.world, s.world.at(pool.x[i], pool.y[i]));
    if (tile < 0) return;
    pool.x[i] = (tile % s.world.w) + 0.5;
    pool.y[i] = Math.floor(tile / s.world.w) + 0.4;
    stay(s, i);
  }

  /** Nearest shore, searched in growing rings. */
  private swimHome(s: Sim, i: number): void {
    const { world, animals } = s;
    const { pool } = animals;
    const cx = Math.floor(pool.x[i]);
    const cy = Math.floor(pool.y[i]);
    for (let r = 1; r < SHORE_SEARCH; r++) {
      let best = -1;
      let bestD = Infinity;
      for (let dy = -r; dy <= r; dy++) {
        // Whole top and bottom rows, only the two ends in between.
        const step = Math.abs(dy) === r ? 1 : r * 2;
        for (let dx = -r; dx <= r; dx += step) {
          const d = dx * dx + dy * dy;
          if (d >= bestD || !world.inside(cx + dx, cy + dy)) continue;
          const tile = (cy + dy) * world.w + cx + dx;
          if (world.landmass[tile] <= 0 || world.flood[tile] >= FLOOD.wet) continue;
          bestD = d;
          best = tile;
        }
      }
      if (best < 0) continue;
      pool.goalX[i] = (best % world.w) + 0.5;
      pool.goalY[i] = ((best / world.w) | 0) + 0.5;
      pool.pathLength[i] = 0;
      pool.pace[i] = RUN[pool.species[i]];
      pool.flags[i] &= ~(FLAG.still | FLAG.arrived | FLAG.searching);
      return;
    }
  }

  /** Burning fur: pain, and a chance to go out as soon as the flames are behind. */
  private blaze(s: Sim, i: number): void {
    const { animals, world, rng, effects } = s;
    const { pool } = animals;
    const tile = world.at(pool.x[i], pool.y[i]);
    if (((s.tick + i) & 3) !== 0) return;
    if (world.landmass[tile] <= 0 || world.wet[tile] > 60) {
      pool.flags[i] &= ~FLAG.burning;
      effects.burst('steam', pool.x[i], pool.y[i], 1, 0.4);
      return;
    }
    animals.hurt(s, i, BODY.burn * 4 * DT, 'fire');
    effects.burst('embers', pool.x[i], pool.y[i], 0.5, 0.4);
    if (world.fire[tile] === 0 && rng.float() < (4 * DT) / (isPerson(pool.species[i]) ? BODY.rollSeconds : BODY.burnSeconds)) pool.flags[i] &= ~FLAG.burning;
  }
}
