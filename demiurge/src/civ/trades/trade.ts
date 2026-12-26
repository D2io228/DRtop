import { FOODS, STEP, TICKS_PER_SECOND, TICKS_PER_YEAR } from '../../engine/config';
import type { Sim } from '../../engine/Sim';
import { WALK } from '../../sim/Kinds';
import { appetite, take, type City } from '../City';

/** How one trade is done. A person calls it with every thought (half a second). */
export interface Trade {
  /** Looks for something to do and remembers it in `spot` or `target`. False if there is nothing. */
  begin(s: Sim, i: number, city: City): boolean;
  /** Walks there, or does one stroke of the work. */
  labor(s: Sim, i: number, city: City): void;
}

/** Puts something into the basket. */
export function bag(s: Sim, i: number, good: number, amount: number): void {
  const { pool } = s.animals;
  if (pool.carry[i] !== good) pool.load[i] = 0;
  pool.carry[i] = good;
  pool.load[i] += amount;
}

/** Packs food for a way there and back. `way` in tiles, with whatever is to be spare. */
export function provide(s: Sim, i: number, city: City, way: number, haste = 1): void {
  const { pool } = s.animals;
  const years = (way * 2 * TICKS_PER_SECOND) / (WALK[pool.species[i]] * haste) / TICKS_PER_YEAR;
  let need = years * appetite(city.race) - pool.rations[i];
  for (let g = 0; g < FOODS && need > 0; g++) {
    const got = take(city, g, need);
    pool.rations[i] += got;
    need -= got;
  }
}

/** This piece of work is finished, or cannot be done. */
export function finish(s: Sim, i: number): void {
  s.animals.pool.step[i] = STEP.none;
}

/** Middle of a tile. */
export const middleX = (s: Sim, tile: number): number => (tile % s.world.w) + 0.5;
export const middleY = (s: Sim, tile: number): number => ((tile / s.world.w) | 0) + 0.5;
