import { GOOD, HORSES, SPECIE, VEHICLE, VEHICLES } from '../engine/config';
import { seasonIndexOf } from '../engine/Calendar';
import type { Sim } from '../engine/Sim';
import { foodOf, hungerOf, store, take, type City } from '../civ/City';
import { stallsOf } from '../civ/Supply';
import { STATE } from '../sim/Creatures';

export const HORSE = SPECIE.horse;
/** Every horse of a town that has a place in its stables. */
export const herdOf = (c: City): number => c.stock[GOOD.horses] + c.foals;

/** The nearest wild horse that could be caught, or -1. The last ones are left alone. */
export function findWild(s: Sim, c: City, x: number, y: number): number {
  if (s.ecology.counts[HORSE] < HORSES.spare) return -1;
  const { pool } = s.animals;
  const land = s.world.landmass[s.world.at(c.x, c.y)];
  let best = -1;
  let least: number = HORSES.reach;
  for (let i = 0; i < pool.count; i++) {
    if (pool.alive[i] === 0 || pool.species[i] !== HORSE || pool.state[i] === STATE.dead) continue;
    if (Math.hypot(pool.x[i] - c.x, pool.y[i] - c.y) > HORSES.reach || s.world.landmass[s.world.at(pool.x[i], pool.y[i])] !== land) continue;
    const d = Math.hypot(pool.x[i] - x, pool.y[i] - y);
    if (d >= least) continue;
    least = d;
    best = i;
  }
  return best;
}
export const wildNear = (s: Sim, c: City): boolean => findWild(s, c, c.x, c.y) >= 0;

/** Is there work for a groom: a young horse to break in, or a free stall and a wild one to fill it? */
export const groomed = (s: Sim, c: City): boolean => c.foals >= 1 || (herdOf(c) < stallsOf(c) && wildNear(s, c));

/** Horses die one by one: nobody rides nine tenths of a horse. */
function dead(s: Sim, herd: number, share: number): number {
  const n = herd * share;
  return Math.min(Math.floor(herd), Math.floor(n) + (s.rng.chance(n % 1) ? 1 : 0));
}

/** A quarter of a year in the stables: fodder, foals in spring, and those that do not live. */
export function keep(s: Sim, c: City): void {
  const herd = herdOf(c);
  if (herd <= 0) {
    c.foals = 0;
    c.mettle = 1;
    return;
  }
  const season = seasonIndexOf(s.tick);
  const need = (herd * HORSES.eats * HORSES.fodder[season]) / 4;
  // People eat first.
  const spare = Math.max(0, foodOf(c) - (hungerOf(c) / 4) * 0.6);
  const got = need <= 0 ? 1 : take(c, GOOD.grain, Math.min(need, spare)) / need;
  c.used[GOOD.grain] += got * need;
  c.mettle += (Math.min(1, got + 0.15) - c.mettle) * 0.5;
  if (c.famine) {
    const eaten = take(c, GOOD.horses, Math.min(c.stock[GOOD.horses], 1));
    if (eaten > 0) store(c, GOOD.meat, eaten * HORSES.meat);
  }
  const lost = (HORSES.dies + Math.max(0, 0.5 - c.mettle) * 2 * HORSES.starves) / 4;
  take(c, GOOD.horses, dead(s, c.stock[GOOD.horses], lost));
  c.foals -= dead(s, c.foals, lost);
  const room = stallsOf(c) - herdOf(c);
  if (season === 0 && room > 0) c.foals += Math.min(room, (c.stock[GOOD.horses] / 2) * HORSES.foals * c.mettle);
}

/** The best way a town can send goods over land now, for so many of them. No cart gets through a river. */
export function vehicleOf(c: City, most: number, dry = true): number {
  for (let v = dry ? VEHICLE.cart : VEHICLE.horse; v > VEHICLE.mule; v--) {
    const { horses, carts } = VEHICLES[v];
    // Two are the least that make a train of them.
    const need = Math.min(2, most);
    if (c.stock[GOOD.horses] >= need * horses && c.stock[GOOD.carts] >= need * carts) return v;
  }
  return VEHICLE.mule;
}
