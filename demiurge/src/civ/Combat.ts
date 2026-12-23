import { COURAGE, MIND, secondsToTicks } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { NONE, STATE } from '../sim/Creatures';
import { DEFS, RUN } from '../sim/Kinds';
import { face, go, stay } from '../sim/Travel';
import { forceOf } from './Supply';

const BLOW_TICKS = secondsToTicks(COURAGE.blowEvery);

/** Goes for the danger and strikes it. Thoughts come every half second, blows a little slower. */
export function fight(s: Sim, i: number, foe: number): void {
  const { pool } = s.animals;
  pool.state[i] = STATE.fight;
  if (foe < 0) return stay(s, i);
  pool.target[i] = pool.handle(foe);
  const d = Math.hypot(pool.x[foe] - pool.x[i], pool.y[foe] - pool.y[i]);
  if (d > COURAGE.reach * 1.4) {
    go(s, i, pool.x[foe], pool.y[foe], RUN[pool.species[i]], MIND.panic);
    return;
  }
  stay(s, i);
  face(s, i, pool.x[foe]);
  if (s.tick < pool.breathAt[i]) return;
  pool.breathAt[i] = s.tick + BLOW_TICKS;
  const city = s.cities.get(pool.city[i]);
  strike(s, i, foe, DEFS[pool.species[i]].bite * (1 + (city ? forceOf(city) : 0)));
}

/** One blow: harm, a push, and a mark in the record if it was the last. */
export function strike(s: Sim, i: number, foe: number, force: number): void {
  const { rng, animals, effects } = s;
  const { pool } = animals;
  const dx = pool.x[foe] - pool.x[i];
  const dy = pool.y[foe] - pool.y[i];
  const d = Math.max(0.2, Math.hypot(dx, dy));
  animals.hurt(s, foe, (force * rng.range(0.7, 1.3)) / DEFS[pool.species[foe]].health, 'slain');
  effects.sound('hit', pool.x[foe], pool.y[foe], 0.8, rng.range(0.9, 1.1));
  if (pool.state[foe] === STATE.dead) {
    pool.kills[i]++;
    pool.target[i] = NONE;
    return;
  }
  const push = COURAGE.knock / Math.max(0.5, DEFS[pool.species[foe]].mass);
  pool.vx[foe] += (dx / d) * push;
  pool.vy[foe] += (dy / d) * push;
}
