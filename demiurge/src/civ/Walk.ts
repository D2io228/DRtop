import type { Sim } from '../engine/Sim';
import { face, go, idle, stay } from '../sim/Travel';
import { WALK } from '../sim/Kinds';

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
  const pace = WALK[pool.species[i]] * haste;
  if (pool.tries[i]++ < TRIES && go(s, i, x, y, pace, 4 + (d * 2) / pace)) return WAY.going;
  pool.tries[i] = 0;
  stay(s, i);
  return WAY.blocked;
}
