import { VOYAGE } from '../engine/config';
import type { City } from '../civ/City';
import { type Deal, barred, dealWith, deals, reachOf } from '../civ/Commerce';
import type { Sim } from '../engine/Sim';
import { shunned } from '../plague/Quarantine';
import type { Harbor } from '../sea/Harbors';
import { harborOf } from './Survey';

/** Another town as a ship sees it: its harbor, and the tiles to sail there. */
export interface Port {
  readonly city: City;
  readonly harbor: Harbor;
  readonly far: number;
}

/** Ports a ship of `c` can call at from this harbor; null = the ways are still being worked out. */
export function ports(s: Sim, c: City, harbor: Harbor): Port[] | null {
  const { world, boats } = s;
  const { ways } = boats;
  const course = ways.toward(harbor.gate);
  if (!course) return null;
  const list: Port[] = [];
  const reach = reachOf(c);
  const land = world.landmass[world.at(c.x, c.y)];
  for (const o of s.cities.list) {
    if (o === c || o.members.length === 0 || shunned(c, o) || !deals(s, c.realm, o.realm) || barred(s, c, o)) continue;
    const other = harborOf(s, o);
    if (!other || ways.bodyOf(other.gate) !== ways.bodyOf(harbor.gate)) continue;
    const far = ways.length(course, other.x, other.y);
    if (far > VOYAGE.reach) continue;
    // Whoever can walk there with dry feet does not need a ship, unless the way around is much longer.
    if (world.landmass[world.at(o.x, o.y)] === land && Math.hypot(o.x - c.x, o.y - c.y) <= reach) {
      const walk = s.routes.between(s, c, o);
      if (walk <= reach && far > walk * VOYAGE.detour) continue;
    }
    list.push({ city: o, harbor: other, far });
  }
  return list;
}

export interface Bargain {
  readonly port: Port;
  readonly deal: Deal;
}

/** The best trip for a ship with this much room right now: null = nobody has anything the others want; undefined = ask again. */
export function bestVoyage(s: Sim, c: City, harbor: Harbor, room: number): Bargain | null | undefined {
  const list = ports(s, c, harbor);
  if (!list) return undefined;
  let best: Bargain | null = null;
  for (const port of list) {
    const o = port.city;
    const route = s.trade.between(c.id, o.id);
    // Caravans go there, or a ship has just left.
    if (route && (!route.sea || !s.trade.due(s, route, c.id))) continue;
    const deal = dealWith(s, c, o, { bag: room, toll: port.far * VOYAGE.perTile, keen: true, habit: route ? s.trade.habit(s, route, c, o) : s.trade.known(s, c, o) });
    if (deal && (!best || deal.worth > best.deal.worth)) best = { port, deal };
  }
  return best;
}
