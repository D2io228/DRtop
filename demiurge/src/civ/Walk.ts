import { SICKNESS } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { suffers } from '../plague/Illness';
import { face, go, idle, stay } from '../sim/Travel';
import { WALK } from '../sim/Kinds';
import type { City } from './City';

/** What has come of a walk. */
export const WAY = { going: 0, there: 1, blocked: 2 } as const;
/** Fruitless attempts before a place counts as out of reach. */
const TRIES = 8;

/** Goes to a place and stops `close` to it, facing it. Call again with every thought. */
export function walkTo(s: Sim, i: number, x: number, y: number, close: number, haste = 1): number {
  const { pool } = s.animals;
  const dx = x - pool.x[i];
  const dy = y - pool.y[i];
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d <= close) {
    stay(s, i);
    face(s, i, x);
    pool.tries[i] = 0;
    return WAY.there;
  }
  if (!idle(s, i)) return WAY.going;
  const pace = WALK[pool.species[i]] * haste * (suffers(pool, i, s.tick) ? SICKNESS.pace : 1);
  if (pool.tries[i]++ < TRIES && go(s, i, x, y, pace, 4 + (d * 2) / pace)) return WAY.going;
  pool.tries[i] = 0;
  stay(s, i);
  return WAY.blocked;
}

/** Like `walkTo` for a place in a city that may be far away: around lakes from mark to mark. */
export function travelTo(s: Sim, i: number, city: City, x: number, y: number, close: number, haste = 1): number {
  const { pool } = s.animals;
  if (!idle(s, i)) return WAY.going;
  const mark = s.routes.ahead(s, pool.x[i], pool.y[i], city);
  if (mark < 0) return walkTo(s, i, x, y, close, haste);
  // Every mark that has been reached is a fresh start.
  const way = walkTo(s, i, (mark % s.world.w) + 0.5, ((mark / s.world.w) | 0) + 0.5, 1, haste);
  if (way !== WAY.there) return way;
  pool.tries[i] = 0;
  return WAY.going;
}
