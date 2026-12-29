import { COALITION, GUESS, PACTS, RELATION, TICKS_PER_YEAR } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { landlocked } from '../realm/Crowns';

/** The town of `o` nearest to the land of `k` among those that fit, within `most` tiles; or null. */
function nearest(k: Kingdom, o: Kingdom, most: number, fits: (c: City) => boolean): City | null {
  let best: City | null = null;
  let least = most;
  for (const c of o.cities) {
    if (!fits(c)) continue;
    for (const own of k.cities) {
      const d = Math.hypot(own.x - c.x, own.y - c.y);
      if (d >= least) continue;
      least = d;
      best = c;
    }
  }
  return best;
}

/** People of one's own culture who live under a crown of another one, and are not happy there. */
export function kindredTown(s: Sim, k: Kingdom, o: Kingdom): City | null {
  const own = s.cultures.of(s, k.id);
  if (!own || own === s.cultures.of(s, o.id)) return null;
  return nearest(k, o, PACTS.hearsay, (c) => c.culture === own.id && c.loyalty < 60);
}

/** A harbor for those who have none. */
export const portTown = (k: Kingdom, o: Kingdom): City | null => (landlocked(k) ? nearest(k, o, PACTS.buy.near, (c) => c.shore >= 0 && (c.id !== o.capital || o.cities.length === 1)) : null);

/** How sure a crown can be of what it hears about the strength of another one, 0..1. */
export function sureOf(s: Sim, k: Kingdom, o: Kingdom): number {
  const kind = s.diplomacy.relation(k.id, o.id);
  const friend = kind === RELATION.alliance || kind === RELATION.vassal || kind === RELATION.defense || kind === RELATION.crowns;
  const spied = s.spies.seen(k.id, o.id);
  const fresh = spied < 0 ? 0 : Math.max(0, 1 - (s.tick - spied) / (GUESS.fresh * TICKS_PER_YEAR));
  return Math.min(1, (friend ? GUESS.friend : 0) + (kind === RELATION.trade || s.trade.bond(k.id, o.id) > 0 ? GUESS.trade : 0) + (s.territory.border(k.id, o.id) > 0 ? GUESS.near : 0) + fresh * GUESS.spy);
}

/** By how much a crown is mistaken: 1 = it knows exactly how strong the other one is. The mistake lasts for some years. */
export function guessOf(s: Sim, k: Kingdom, o: Kingdom): number {
  const wrong = GUESS.most * (1 - sureOf(s, k, o));
  const years = Math.floor(s.tick / (GUESS.years * TICKS_PER_YEAR));
  return 1 + wrong * (hash01(k.id * 97 + o.id, years, 6151) * 2 - 1);
}

/** Points for standing together against somebody who grew too fast. */
export const boldness = (s: Sim, k: Kingdom, o: Kingdom): number => (s.coalitions.against(k.id, o.id) ? COALITION.bold : 0);
