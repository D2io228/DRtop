import { BRIGADE } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { STATE } from '../sim/Creatures';
import { feelHeat, type Heat } from '../sim/Heat';
import { WALK } from '../sim/Kinds';
import { face, goToward, stay } from '../sim/Travel';
import { radiusOf, type City } from './City';

/** Notes the flames that come close to a settlement; the nearest ones are enough. */
export function spotFlames(s: Sim, c: City): void {
  const { flames } = c;
  flames.length = 0;
  const { w } = s.world;
  const reach = radiusOf(c) * BRIGADE.reach;
  for (const tile of s.fire.tiles) {
    const dx = (tile % w) + 0.5 - c.x;
    const dy = ((tile / w) | 0) + 0.5 - c.y;
    if (dx * dx + dy * dy > reach * reach) continue;
    flames.push(tile);
    if (flames.length >= BRIGADE.most) return;
  }
}

/** The flame a person would run to, or -1. Neighbors rarely choose the same one. */
export function nearestFlame(s: Sim, i: number, c: City): number {
  const { pool } = s.animals;
  const { w, fire } = s.world;
  let best = -1;
  let least: number = BRIGADE.run;
  for (let k = 0; k < c.flames.length; k++) {
    const tile = c.flames[k];
    if (fire[tile] === 0) continue;
    const d = Math.hypot((tile % w) + 0.5 - pool.x[i], ((tile / w) | 0) + 0.5 - pool.y[i]) + ((tile ^ i) & 3) * 0.6;
    if (d >= least) continue;
    least = d;
    best = tile;
  }
  return best;
}

const heat: Heat = { fireAt: 0, fireX: 0, fireY: 0, dragon: 0 };

/** Runs toward the nearest flame with a bucket, pours from a safe distance and steps back from the heat. */
export function quench(s: Sim, i: number, c: City): void {
  const { pool } = s.animals;
  pool.state[i] = STATE.work;
  heat.fireAt = BRIGADE.run;
  feelHeat(s, pool.x[i], pool.y[i], heat);
  if (heat.fireAt === BRIGADE.run) {
    const tile = nearestFlame(s, i, c);
    if (tile < 0) return;
    heat.fireX = (tile % s.world.w) + 0.5;
    heat.fireY = ((tile / s.world.w) | 0) + 0.5;
    heat.fireAt = Math.hypot(heat.fireX - pool.x[i], heat.fireY - pool.y[i]);
  }
  const { fireAt, fireX, fireY } = heat;
  const dx = fireX - pool.x[i];
  const dy = fireY - pool.y[i];
  const pace = WALK[pool.species[i]] * BRIGADE.haste;
  if (fireAt > BRIGADE.pour) {
    const far = Math.max(1.05, fireAt - BRIGADE.pour + 0.3);
    goToward(s, i, dx, dy, far, pace, 1 + (far * 2) / pace);
    return;
  }
  if (fireAt < BRIGADE.pour * 0.6) goToward(s, i, -dx, -dy, 1.5, pace, 1);
  else stay(s, i);
  face(s, i, fireX);
  if (s.rng.float() > BRIGADE.hit) return;
  s.fire.extinguish(s, s.world.at(fireX, fireY));
  s.effects.burst('droplets', fireX, fireY, 1, 0.4);
  s.effects.sound('hiss', fireX, fireY, 0.5);
}
