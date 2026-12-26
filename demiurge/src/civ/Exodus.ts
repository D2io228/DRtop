import { EXODUS, yearsToTicks } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { City } from './City';
import type { Hardship } from './Supply';

/** What `starving` says of a city that has been left for good. */
export const GONE = -1;

/** People leave a land that no longer feeds them, all of them at once. Returns true when they have gone. */
export function exodus(s: Sim, c: City, why: Hardship): boolean {
  if (!c.famine || c.held !== 0 || c.climate >= EXODUS.harvest || s.tick - c.starving < yearsToTicks(EXODUS.years)) return false;
  if (s.sieges.of(c.id)) return false;
  // Nobody leaves without those who are away with an army.
  const { raid, army } = s.animals.pool;
  for (const i of c.members) if (raid[i] !== 0 || army[i] !== 0) return false;
  const to = refuge(s, c);
  const people = c.members.length;
  s.events.emit('city.left', 2, { name: c.name, city: c.id, to: to?.name ?? '', toId: to?.id ?? 0, people, why }, c.x, c.y);
  s.treks.flee(s, c, [...c.members], to);
  c.starving = GONE;
  return true;
}

/** The nearest city that has more to eat and would let them in. */
function refuge(s: Sim, c: City): City | null {
  const { world } = s;
  const land = world.landmass[world.at(c.x, c.y)];
  let best: City | null = null;
  let least: number = EXODUS.reach;
  for (const o of s.cities.list) {
    if (o === c || o.famine || o.locked !== 0 || o.members.length === 0 || o.climate < c.climate * EXODUS.better) continue;
    if (world.landmass[world.at(o.x, o.y)] !== land || !s.diplomacy.friends(c.realm, o.realm)) continue;
    const far = Math.hypot(o.x - c.x, o.y - c.y);
    if (far >= least) continue;
    least = far;
    best = o;
  }
  return best;
}
