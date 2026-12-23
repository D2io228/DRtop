import type { Sim } from '../engine/Sim';
import { STATE } from './Creatures';

/** Out of the building, if they were in one. They stand before its door. */
export function leave(s: Sim, i: number): void {
  const { pool } = s.animals;
  if (pool.inside[i] === 0) return;
  const b = s.world.buildings[pool.inside[i]];
  if (b && b.inside > 0) b.inside--;
  if (b) s.effects.sound('door', pool.x[i], pool.y[i], 0.7, 1.12);
  pool.inside[i] = 0;
  if (pool.state[i] === STATE.indoors) pool.state[i] = STATE.wander;
}
