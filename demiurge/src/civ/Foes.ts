import { JOB, RELATION } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { ACTION } from '../sim/Creatures';
import { raves } from '../realm/Touched';
import type { City } from './City';
import { resents } from './Grudges';

/** Can there be any enemies among people at the moment? Saves looking closer in times of peace. */
export const restless = (s: Sim): boolean => s.raids.list.length > 0 || s.kingdoms.feuds || s.wars.list.length > 0 || s.fates.frenzy;

/** Do these two fight when they meet: raiders and those they march against, guards and trespassers? */
export function hostile(s: Sim, i: number, j: number): boolean {
  const { city, raid, captive, errand, job } = s.animals.pool;
  // Whoever is out of their mind knows neither friend nor foe.
  if (s.fates.frenzy && (raves(s.animals.pool, i, s.tick) || raves(s.animals.pool, j, s.tick))) return true;
  if (city[i] === city[j]) return false;
  const a = s.cities.get(city[i]);
  const b = s.cities.get(city[j]);
  if (!a || !b || a.realm === b.realm) return false;
  // Nobody lays hands on an envoy, nor on those who have laid down their weapons.
  if (errand[i] !== 0 || errand[j] !== 0 || captive[i] !== 0 || captive[j] !== 0) return false;
  // At war everybody with a weapon is an enemy.
  if (s.wars.list.length > 0 && (job[i] === JOB.soldier || job[j] === JOB.soldier) && s.diplomacy.relation(a.realm, b.realm) === RELATION.war) return true;
  if (raid[i] !== 0 && s.raids.get(raid[i])?.realm === b.realm) return true;
  if (raid[j] !== 0 && s.raids.get(raid[j])?.realm === a.realm) return true;
  return s.kingdoms.feuds && !s.diplomacy.friends(a.realm, b.realm) && (intrudes(s, i, a, j, b) || intrudes(s, j, b, i, a));
}

/** Is `i` a guard on whose land `j` has no business? */
function intrudes(s: Sim, i: number, a: City, j: number, b: City): boolean {
  const { pool } = s.animals;
  if (pool.job[i] !== JOB.soldier) return false;
  const realm = s.kingdoms.get(a.realm);
  if (!realm || !resents(s, realm, b.realm)) return false;
  return s.cities.get(s.world.owner[s.world.at(pool.x[j], pool.y[j])])?.realm === a.realm;
}

/** Would `i` see `j`, an enemy, as a danger? Nobody is afraid of a baker; only guards mind trespassers. */
export function minds(s: Sim, i: number, j: number): boolean {
  const { job, raid, army, action } = s.animals.pool;
  if (s.fates.frenzy && (raves(s.animals.pool, i, s.tick) || raves(s.animals.pool, j, s.tick))) return true;
  return raid[j] !== 0 || job[j] === JOB.soldier || action[j] === ACTION.fight || (job[i] === JOB.soldier && raid[i] === 0 && army[i] === 0);
}
