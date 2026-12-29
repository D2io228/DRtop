import { BURIAL, isPerson, TICKS_PER_SECOND } from '../engine/config';
import { owe } from '../mind/Recall';
import type { Sim } from '../engine/Sim';
import { ACTION, STATE } from '../sim/Creatures';
import { WALK } from '../sim/Kinds';
import { leave } from '../sim/Shelter';
import { face, goToward, stay } from '../sim/Travel';
import { isSnow, type Slide } from './Slide';

/** Somebody under the earth or the snow. */
export interface Buried {
  /** Handle in the pool of creatures. */
  readonly who: number;
  readonly x: number;
  readonly y: number;
  /** How deep, 0..1.6, and the tick at which the air is used up. */
  readonly deep: number;
  readonly until: number;
  readonly slide: Slide;
  /** People who dig at this moment. */
  diggers: number;
}

const between = ([low, high]: readonly [number, number], t: number): number => low + (high - low) * t;

/** Those who went under: some work their way out, some are dug out by whoever is near, and for the others the air runs out. */
export class Burials {
  readonly list: Buried[] = [];
  /** Dug out or got out alive, in all slides so far. */
  saved = 0;

  init(): void {
    this.list.length = this.saved = 0;
  }

  bury(s: Sim, i: number, slide: Slide, deep: number): void {
    const { pool } = s.animals;
    // Water takes the weight off: whoever is swept into the sea swims.
    if (s.world.isDeep(s.world.at(pool.x[i], pool.y[i]))) return;
    leave(s, i);
    stay(s, i);
    pool.vx[i] = pool.vy[i] = pool.vz[i] = pool.z[i] = 0;
    pool.state[i] = STATE.buried;
    const air = between(isSnow(slide.kind) ? BURIAL.snow : BURIAL.air, s.rng.float());
    this.list.push({ who: pool.handle(i), x: pool.x[i], y: pool.y[i], deep, until: s.tick + Math.round(air * TICKS_PER_SECOND), slide, diggers: 0 });
    s.effects.burst(isSnow(slide.kind) ? 'snow' : 'clods', pool.x[i], pool.y[i], 1);
  }

  /** Once a second. */
  tick(s: Sim): void {
    const { pool } = s.animals;
    const { list } = this;
    for (let k = list.length - 1; k >= 0; k--) {
      const b = list[k];
      const i = pool.resolve(b.who);
      const gone = i < 0 || pool.state[i] !== STATE.buried;
      if (!gone) {
        const chance = (BURIAL.alone * (0.4 + pool.health[i])) / (0.5 + b.deep) + BURIAL.digger * Math.min(BURIAL.most, b.diggers);
        if (s.rng.float() < chance) this.free(s, i, b);
        else if (s.tick >= b.until) {
          // The mind of a sleeper wakes no more.
          pool.state[i] = STATE.dizzy;
              b.slide.toll.hurt(s, i, 9, 'buried');
        } else {
          b.diggers = 0;
          if (s.rng.float() < 0.3) s.effects.burst(isSnow(b.slide.kind) ? 'snow' : 'clods', b.x, b.y, 0.5);
          continue;
        }
      }
      list.splice(k, 1);
    }
  }

  private free(s: Sim, i: number, b: Buried): void {
    const { pool } = s.animals;
    pool.state[i] = STATE.dizzy;
    pool.until[i] = s.tick + TICKS_PER_SECOND;
    pool.health[i] = Math.max(0.08, pool.health[i] - BURIAL.toll);
    this.saved++;
    s.effects.burst(isSnow(b.slide.kind) ? 'snow' : 'clods', b.x, b.y, 1.6);
    s.effects.sound('dig', b.x, b.y, 0.8, 1.2);
    this.thank(s, i, b);
  }

  /** Whoever was dug out knows by whom. */
  private thank(s: Sim, i: number, b: Buried): void {
    const { pool } = s.animals;
    if (b.diggers === 0 || !isPerson(pool.species[i])) return;
    for (let j = 0; j < pool.count; j++) {
      if (j === i || pool.alive[j] === 0 || pool.action[j] !== ACTION.dig || Math.hypot(pool.x[j] - b.x, pool.y[j] - b.y) > BURIAL.near + 1) continue;
      return owe(s, s.folk.of(s, i), s.folk.of(s, j));
    }
  }

  /** Still somebody of this slide under the ground? */
  holds(slide: Slide): boolean {
    for (const b of this.list) if (b.slide === slide) return true;
    return false;
  }

  /** The nearest person who needs help, for one who could give it; null if nobody is near. */
  nearest(s: Sim, px: number, py: number): Buried | null {
    const { pool } = s.animals;
    let best: Buried | null = null;
    let least: number = BURIAL.call;
    for (const b of this.list) {
      // Nobody runs in under a slope that is still coming down.
      if (b.slide.moving > 0) continue;
      const i = pool.resolve(b.who);
      if (i < 0 || !isPerson(pool.species[i])) continue;
      const d = Math.hypot(b.x - px, b.y - py) + b.diggers * 1.5;
      if (d >= least) continue;
      least = d;
      best = b;
    }
    return best;
  }
}

/** Half a second of a person who runs to dig somebody out. */
export function digOut(s: Sim, i: number): void {
  const { pool } = s.animals;
  const b = s.slopes.burials.nearest(s, pool.x[i], pool.y[i]);
  pool.state[i] = STATE.work;
  if (!b) {
    pool.action[i] = ACTION.wander;
    return;
  }
  const dx = b.x - pool.x[i];
  const dy = b.y - pool.y[i];
  const d = Math.hypot(dx, dy);
  if (d > BURIAL.near) {
    const pace = WALK[pool.species[i]] * BURIAL.haste;
    goToward(s, i, dx, dy, d - BURIAL.near * 0.6, pace, 1 + (d * 2) / pace);
    return;
  }
  stay(s, i);
  face(s, i, b.x);
  b.diggers++;
  if (s.rng.float() < 0.5) s.effects.burst(isSnow(b.slide.kind) ? 'snow' : 'clods', b.x, b.y, 0.6);
  if (s.rng.float() < 0.35) s.effects.sound('dig', b.x, b.y, 0.6);
}
