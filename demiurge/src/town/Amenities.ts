import { AMENITY_OF, BUILDING, BUILDING_DEFS, GOOD, TOWN } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { demandOf } from '../civ/Supply';
import { wildNear } from '../transport/Herd';
import { STAND } from '../world/Building';

const clamp = (n: number): number => Math.max(0, Math.min(1, n));
/** What a town puts up for everybody, in the order in which people miss it. */
const PUBLIC = ['well', 'tavern', 'granary', 'shop', 'warehouse', 'bath', 'hospital', 'sewer', 'theatre', 'aqueduct'] as const;

/** Counts what public buildings do for the people of a town. */
export function tend(c: City): void {
  const people = Math.max(1, c.members.length);
  let [clean, care, joy, pride] = [0, 0, 0, 0];
  for (const b of c.buildings) {
    const { [b.type]: does } = AMENITY_OF;
    if (!does || b.stand !== STAND.whole) continue;
    const share = Math.min(1, does.serves / people);
    clean += (does.clean ?? 0) * share;
    care += (does.care ?? 0) * share;
    joy += (does.joy ?? 0) * share;
    pride += (does.pride ?? 0) * share;
  }
  c.clean = clamp(1 - (people / 100) * TOWN.dirt + clean);
  c.care = clamp(care);
  c.joy = clamp(joy);
  c.pride = clamp(pride);
}

/** What makes the ways shorter: horses, and a harbor worth its name. Or -1. */
export function wayWork(s: Sim, c: City, counts: Uint16Array): number {
  if (counts[BUILDING.stable] < demandOf(c, 'stable') && (c.stock[GOOD.horses] + c.foals >= 1 || wildNear(s, c) || counts[BUILDING.market] > 0)) return BUILDING.stable;
  if (counts[BUILDING.dock] === 0) return -1;
  if (counts[BUILDING.shipyard] < demandOf(c, 'shipyard')) return BUILDING.shipyard;
  return counts[BUILDING.lighthouse] < demandOf(c, 'lighthouse') ? BUILDING.lighthouse : -1;
}

/** Houses of rule: a court and a treasury where the ruler lives, and somebody who speaks for them in towns far away. */
function ruleWork(s: Sim, k: Kingdom, c: City, counts: Uint16Array): number {
  const { court, treasury, governor } = TOWN.rule;
  const may = (type: number): boolean => counts[type] === 0 && c.era >= BUILDING_DEFS[type].era;
  if (k.capital === c.id) {
    if (k.people >= treasury && may(BUILDING.treasury)) return BUILDING.treasury;
    return k.people >= court && may(BUILDING.court) ? BUILDING.court : -1;
  }
  const seat = s.cities.get(k.capital);
  const far = seat ? Math.hypot(seat.x - c.x, seat.y - c.y) : 0;
  return far >= governor.far && c.members.length >= governor.people && may(BUILDING.governor) ? BUILDING.governor : -1;
}

/** The next public building, or -1. */
export function publicWork(s: Sim, c: City, counts: Uint16Array): number {
  for (const key of PUBLIC) if (counts[BUILDING[key]] < demandOf(c, key)) return BUILDING[key];
  const k = s.kingdoms.get(c.realm);
  const rule = k && k.proclaimed ? ruleWork(s, k, c, counts) : -1;
  if (rule >= 0) return rule;
  // Only the capital of a realm that is worth it gets a palace.
  if (k && k.proclaimed && k.capital === c.id && k.people >= TOWN.palace && c.era >= BUILDING_DEFS[BUILDING.palace].era && counts[BUILDING.palace] === 0) return BUILDING.palace;
  return -1;
}

/** Families whose shops and taverns people spend their money in: the owner of one of them, or 0. */
export function keeperOf(s: Sim, c: City): number {
  let owner = 0;
  let n = 0;
  for (const b of c.buildings) if (b.type === BUILDING.shop && b.owner !== 0 && b.stand === STAND.whole && s.rng.float() < 1 / ++n) owner = b.owner;
  return owner;
}
