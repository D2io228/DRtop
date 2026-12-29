import { ADULT, BUILDING, BUILDING_DEFS, FIRST_RACE } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { STAND, type Building } from '../world/Building';
import type { City } from './City';

/** Beds taken per building, reused by every census. */
let taken = new Uint8Array(0);

/** A house of one's own, if there is a bed left in it. */
function owned(s: Sim, c: City, i: number, free: (b: Building) => number): Building | null {
  const p = s.folk.get(s.animals.pool.who[i]);
  for (const id of (p && s.families.of(p)?.estate) ?? []) {
    const b = s.world.buildings[id];
    if (b && b.city === c.id && free(b) > 0) return b;
  }
  return null;
}

/** Gives everybody a bed: couples live together and their children with them, the rest where there is room. */
export function house(s: Sim, c: City): void {
  const { pool } = s.animals;
  const { buildings } = s.world;
  if (taken.length < buildings.length) taken = new Uint8Array(buildings.length * 2);
  for (const b of c.buildings) taken[b.id] = 0;
  const free = (b: Building): number => (b.city === c.id && b.stand === STAND.whole && b.type !== BUILDING.hearth ? BUILDING_DEFS[b.type].beds - taken[b.id] : 0);
  /** The house of somebody of this city, if there is a bed left in it. */
  const roomAt = (handle: number): Building | null => {
    const j = pool.resolve(handle);
    const b = j < 0 || pool.city[j] !== c.id || pool.home[j] === 0 ? null : buildings[pool.home[j]];
    return b && free(b) > 0 ? b : null;
  };
  for (const i of c.members) {
    const b = buildings[pool.home[i]];
    if (b && free(b) > 0) taken[b.id]++;
    else pool.home[i] = 0;
  }
  for (const i of c.members) {
    const mate = pool.resolve(pool.mate[i]);
    const beside = mate < 0 ? null : roomAt(pool.mate[i]);
    if (pool.home[i] !== 0) {
      // A bed next to husband or wife is better than any other.
      if (!beside || beside.id === pool.home[i]) continue;
      taken[pool.home[i]]--;
    }
    const mine = mate < 0 ? null : owned(s, c, i, free);
    let home = beside ?? mine ?? (mate < 0 || pool.age[i] < ADULT[pool.species[i] - FIRST_RACE] ? roomAt(pool.mother[i]) ?? roomAt(pool.father[i]) : null);
    // Couples want a house to fill, everybody else moves in with others.
    if (!home) for (const b of c.buildings) if (free(b) > 0 && (!home || (mate < 0 ? free(b) < free(home) : free(b) > free(home)))) home = b;
    if (!home) break;
    pool.home[i] = home.id;
    taken[home.id]++;
  }
}
