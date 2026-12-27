import { BUILDING, RELATION } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { STAND } from '../world/Building';
import { AFLOAT } from './Fleet';

/** The kingdom a boat sails for; 0 = nobody's. */
export const realmOf = (s: Sim, b: number): number => s.cities.get(s.boats.fleet.city[b])?.realm ?? 0;

export const atWar = (s: Sim, a: number, b: number): boolean => a !== 0 && b !== 0 && a !== b && s.diplomacy.relation(a, b) === RELATION.war;

/** Is this boat out on the water, and not made fast somewhere? */
export const underWay = (s: Sim, b: number): boolean => {
  const { state, alive } = s.boats.fleet;
  return alive[b] === 1 && (state[b] === AFLOAT.sail || state[b] === AFLOAT.work);
};

/** Water a boat floats on, by number of the sea; 0 = right at the rocks. */
export function bodyAt(s: Sim, b: number): number {
  const { fleet, ways } = s.boats;
  return ways.bodyOf(ways.nearest(fleet.x[b], fleet.y[b], 6));
}

/** Docks of the enemies of a kingdom on the same sea, by number of the building. */
export function enemyDocks(s: Sim, realm: number, body: number): number[] {
  const { harbors, ways } = s.boats;
  const docks: number[] = [];
  for (const { kind, a, b } of s.diplomacy.bonds.values()) {
    if (kind !== RELATION.war || (a !== realm && b !== realm)) continue;
    for (const c of s.kingdoms.get(a === realm ? b : a)?.cities ?? []) {
      for (const dock of c.buildings) {
        if (dock.type !== BUILDING.dock || dock.stand !== STAND.whole) continue;
        const harbor = harbors.of(s, dock.id);
        if (harbor && ways.bodyOf(harbor.gate) === body) docks.push(dock.id);
      }
    }
  }
  return docks;
}

/** Could an enemy of this kingdom come over this water, or be met on it? */
export function threatened(s: Sim, realm: number, body: number): boolean {
  if (body === 0) return false;
  if (enemyDocks(s, realm, body).length > 0) return true;
  const { fleet } = s.boats;
  for (let b = 0; b < fleet.count; b++) if (underWay(s, b) && atWar(s, realm, realmOf(s, b)) && bodyAt(s, b) === body) return true;
  return false;
}
