import { CROSSING, FIRST_RACE } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { FLAG } from './Creatures';
import { MASS, RUN, SWIMS, WALK } from './Kinds';
import { go, goToward } from './Travel';

/** Where a swim would begin, and how much water lies between. */
const way = { angle: 0, shore: 0, water: 0 };

/**
 * No island is a prison: animals that find neither food nor company on their land walk to the
 * nearest coast and swim toward the place (tx, ty) across the water. The hungry take any land on the
 * way that feeds them better. Returns false when there is no way.
 */
export function cross(s: Sim, i: number, tx: number, ty: number, hungry: boolean): boolean {
  const { world, animals, rng } = s;
  const { pool } = animals;
  const kind = pool.species[i];
  if (kind >= FIRST_RACE || SWIMS[kind] === 1 || MASS[kind] < CROSSING.mass) return false;
  const x = pool.x[i];
  const y = pool.y[i];
  const home = world.landmass[world.at(x, y)];
  const land = world.landmass[world.at(tx, ty)];
  if (home <= 0 || land <= 0 || land === home) return false;
  const angle = Math.atan2(ty - y, tx - x);
  const turn = hungry ? Math.PI : CROSSING.turn;
  let best = Infinity;
  let shore = 0;
  let toward = 0;
  let wide = 0;
  for (let k = 0; k < CROSSING.looks; k++) {
    if (!look(s, x, y, angle + (k === 0 ? 0 : rng.range(-turn, turn)), home, land, hungry ? kind : -1)) continue;
    const cost = way.water + way.shore * 0.3;
    if (cost >= best) continue;
    best = cost;
    shore = way.shore;
    toward = way.angle;
    wide = way.water;
  }
  const pace = WALK[kind] * CROSSING.trot;
  // Too far away to see the other side: closer to it first.
  if (best === Infinity) return goToward(s, i, Math.cos(angle), Math.sin(angle), CROSSING.stage, pace, CROSSING.patience);
  const dx = Math.cos(toward);
  const dy = Math.sin(toward);
  if (shore > 1.2) return go(s, i, x + dx * shore, y + dy * shore, pace, CROSSING.patience);
  s.bodies.launch(s, i, dx * CROSSING.leap, dy * CROSSING.leap, CROSSING.leap);
  const far = shore + wide + 2;
  pool.goalX[i] = x + dx * far;
  pool.goalY[i] = y + dy * far;
  pool.flags[i] |= FLAG.bound;
  return true;
}

/** Follows one line of sight: over the own land, then over water, up to the wanted shore, or to any that feeds a `hunter` better. */
function look({ world, ecology }: Sim, x: number, y: number, angle: number, home: number, land: number, hunter: number): boolean {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  way.angle = angle;
  way.shore = way.water = 0;
  for (let far = 1; far <= CROSSING.sight; far++) {
    const tile = world.at(x + dx * far, y + dy * far);
    if (tile < 0) return false;
    const here = world.landmass[tile];
    if (here === land || (hunter >= 0 && here > 0 && here !== home && ecology.scent.better(hunter, home, here))) return true;
    if (here === home) {
      way.shore = far;
      way.water = 0;
    } else if (here > 0 || ++way.water > CROSSING.width) return false;
  }
  return false;
}

/** A swimmer on its way to the other side goes on; false once it has got there or has no such plan. */
export function swimOn(s: Sim, i: number): boolean {
  const { pool } = s.animals;
  if ((pool.flags[i] & FLAG.bound) === 0) return false;
  if (Math.hypot(pool.goalX[i] - pool.x[i], pool.goalY[i] - pool.y[i]) < 1) {
    pool.flags[i] &= ~FLAG.bound;
    return false;
  }
  pool.pathLength[i] = 0;
  pool.pace[i] = RUN[pool.species[i]];
  pool.flags[i] &= ~(FLAG.still | FLAG.arrived | FLAG.searching);
  return true;
}
