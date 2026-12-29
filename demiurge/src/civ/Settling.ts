import { BUILDING, FIRST_RACE, RELATION, SETTLE, secondsToTicks, WATER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { MATURITY, WALK } from '../sim/Kinds';
import { goToward, idle } from '../sim/Travel';
import { honorBody } from '../folk/Deeds';
import { worthOf } from '../town/Sites';

/** A free, level spot for the first fire, as good as can be found around a point. Null if there is none. */
export function findSite(s: Sim, race: number, x: number, y: number, reach: number, realm = 0): { x: number; y: number; worth: number } | null {
  const { world, rng } = s;
  const from = world.at(x, y);
  if (from < 0) return null;
  let best: { x: number; y: number; worth: number } | null = null;
  for (let n = 0; n < SETTLE.tries; n++) {
    const angle = rng.range(0, Math.PI * 2);
    const away = reach * Math.sqrt(rng.float());
    const tx = Math.floor(x + Math.cos(angle) * away);
    const ty = Math.floor(y + Math.sin(angle) * away);
    if (!world.inside(tx, ty) || world.landmass[ty * world.w + tx] !== world.landmass[from]) continue;
    if (world.water[ty * world.w + tx] !== WATER.none || s.cities.tooClose(tx, ty, SETTLE.apart) || !s.buildings.fits(world, BUILDING.hearth, tx, ty)) continue;
    if (realm !== 0 && trespasses(s, realm, tx, ty)) continue;
    // Nobody walks past a good place to a slightly better one.
    const worth = worthOf(world, race, tx + 1, ty + 1, s);
    const appeal = worth - (away / reach) * 0.12;
    if (worth <= 0 || (best && appeal <= best.worth)) continue;
    best = { x: tx, y: ty, worth: appeal };
  }
  return best;
}

/** Whoever has sworn a pact with a neighbor leaves the land that is closer to their towns alone. */
export function trespasses(s: Sim, realm: number, x: number, y: number): boolean {
  let [own, other] = [Infinity, Infinity];
  for (const c of s.cities.list) {
    const away = Math.hypot(c.x - x, c.y - y);
    if (c.realm === realm) own = Math.min(own, away);
    else if (away < other && s.diplomacy.relation(realm, c.realm) === RELATION.pact) other = away;
  }
  return other < own;
}

/** People without a home look for one: with their own kind nearby, or they light a fire themselves. */
export function settle(s: Sim, i: number): void {
  const { pool } = s.animals;
  if (!idle(s, i)) return;
  const race = pool.species[i] - FIRST_RACE;
  const near = s.cities.nearest(race, pool.x[i], pool.y[i], SETTLE.join);
  if (near) return s.cities.join(s, i, near);
  if (pool.age[i] < MATURITY[pool.species[i]]) return;
  const site = findSite(s, race, pool.x[i], pool.y[i], SETTLE.reach);
  if (site) {
    const city = s.cities.found(s, race, site.x + 1, site.y + 1, null, s.folk.of(s, i).culture);
    honorBody(s, i, 'settler', city.name);
    return s.cities.join(s, i, city);
  }
  // Nothing here: on to other lands.
  goToward(s, i, s.rng.range(-1, 1), s.rng.range(-1, 1), SETTLE.reach, WALK[pool.species[i]], 20);
}

/** People look around a little before they settle. */
export const RESTLESS = secondsToTicks(SETTLE.after);
