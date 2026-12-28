import { PATHS, secondsToTicks } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { FLAG } from './Creatures';
import { lineIsFree, passable } from './Ground';
import { SWIMS } from './Kinds';

/** Stop where you are. */
export function stay(s: Sim, i: number): void {
  const { pool } = s.animals;
  pool.flags[i] = (pool.flags[i] | FLAG.still) & ~(FLAG.searching | FLAG.arrived);
  pool.pathLength[i] = 0;
  pool.pace[i] = 0;
}

/** Nothing left to do at this moment: has arrived, stands, or took too long. */
export function idle(s: Sim, i: number): boolean {
  const { pool } = s.animals;
  return (pool.flags[i] & (FLAG.still | FLAG.arrived)) !== 0 || s.tick >= pool.until[i];
}

export function face(s: Sim, i: number, x: number): void {
  const { pool } = s.animals;
  if (x < pool.x[i] - 0.1) pool.flags[i] |= FLAG.left;
  else if (x > pool.x[i] + 0.1) pool.flags[i] &= ~FLAG.left;
}

/**
 * Sets a goal and a speed. Straight if the way is clear, otherwise by a searched path.
 * Returns false when the place cannot be reached.
 */
export function go(s: Sim, i: number, x: number, y: number, pace: number, patience: number): boolean {
  const { world, animals } = s;
  const { pool, paths } = animals;
  const swims = SWIMS[pool.species[i]] === 1;
  pool.pace[i] = pace;
  const moving = (pool.flags[i] & FLAG.still) === 0;
  // Already on the way there: a moving target shifts the goal without a new search.
  if (moving && (pool.pathLength[i] > 0 || (pool.flags[i] & FLAG.searching) !== 0)) {
    if (Math.abs(pool.goalX[i] - x) + Math.abs(pool.goalY[i] - y) < 3 && (pool.flags[i] & FLAG.arrived) === 0) return true;
  }
  const px = pool.x[i];
  const py = pool.y[i];
  const near = Math.abs(x - px) + Math.abs(y - py) <= PATHS.direct;
  if (near && lineIsFree(world, px, py, x, y, swims)) {
    pool.goalX[i] = x;
    pool.goalY[i] = y;
    pool.pathLength[i] = 0;
    pool.flags[i] &= ~(FLAG.still | FLAG.arrived | FLAG.searching);
  } else {
    if (!paths.request(pool, i, x, y)) return false;
    pool.flags[i] &= ~(FLAG.still | FLAG.arrived);
    if ((pool.flags[i] & FLAG.searching) !== 0) {
      // Remembered so that repeated wishes for the same place do not start a second search.
      pool.goalX[i] = x;
      pool.goalY[i] = y;
      pool.pathLength[i] = 0;
    }
  }
  pool.until[i] = s.tick + secondsToTicks(patience);
  return true;
}

/** Runs or walks in a direction as far as the ground allows, turning aside at the water's edge. */
export function goToward(s: Sim, i: number, dx: number, dy: number, far: number, pace: number, patience: number): boolean {
  const { world, animals } = s;
  const { pool } = animals;
  const swims = SWIMS[pool.species[i]] === 1;
  const angle = Math.atan2(dy, dx);
  const px = pool.x[i];
  const py = pool.y[i];
  for (let k = 0; k < TURNS.length; k++) {
    const a = angle + TURNS[k];
    for (let reach = far; reach > 1; reach *= 0.5) {
      const x = px + Math.cos(a) * reach;
      const y = py + Math.sin(a) * reach;
      if (!passable(world, world.at(x, y), swims) || (!swims && world.landmass[world.at(x, y)] <= 0) || !lineIsFree(world, px, py, x, y, swims)) continue;
      return go(s, i, x, y, pace, patience);
    }
  }
  return false;
}
/** Straight ahead first, then more and more to the sides. */
const TURNS = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4];
