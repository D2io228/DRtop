import { CULTURE, DRIFT, RELATION, TICKS_PER_YEAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import { sumOf, type Reason } from '../realm/Opinions';
import { leanOf, type Culture } from './Culture';

export type DriftKey = 'distance' | 'crown' | 'war' | 'land' | 'sea' | 'realm' | 'trade' | 'alone' | 'time';

/** Everything that drives a city away from the heart of its culture in a year, or brings it back. */
export function weighDrift(s: Sim, c: City, heart: City): Array<Reason<DriftKey>> {
  const list: Array<Reason<DriftKey>> = [{ key: 'time', points: DRIFT.time }];
  const add = (key: DriftKey, points: number): void => {
    if (Math.abs(points) >= 0.05) list.push({ key, points });
  };
  const { world } = s;
  const [free, each, most] = DRIFT.distance;
  add('distance', Math.min(most, Math.max(0, Math.hypot(heart.x - c.x, heart.y - c.y) - free) * each));
  const [here, there] = [world.at(c.x, c.y), world.at(heart.x, heart.y)];
  if (world.landmass[here] !== world.landmass[there]) add('sea', DRIFT.sea);
  else if (world.biome[here] !== world.biome[there]) add('land', DRIFT.land);
  if (c.realm === heart.realm) add('realm', DRIFT.realm);
  else {
    add('crown', DRIFT.crown);
    const kind = s.diplomacy.relation(c.realm, heart.realm);
    if (kind === RELATION.war) add('war', DRIFT.war);
    else if (kind === RELATION.trade || kind === RELATION.alliance) add('trade', DRIFT.trade);
  }
  const culture = s.cultures.get(c.culture);
  add('alone', Math.max(leanOf(culture, 'isolationist'), leanOf(culture, 'expansionist')) * DRIFT.alone);
  return list;
}

/** Time passes: every city comes closer to the heart of its culture, or grows away from it. Returns the city that breaks with it, if there is one. */
export function driftApart(s: Sim, culture: Culture, cities: readonly City[], ticks: number): City | null {
  const heart = s.cities.get(culture.heart);
  let ripe: City | null = null;
  for (const c of cities) {
    if (!heart || c === heart) {
      c.apart = Math.max(0, c.apart - ticks / TICKS_PER_YEAR);
      continue;
    }
    c.apart = Math.max(0, Math.min(100, c.apart + (sumOf(weighDrift(s, c, heart)) * ticks) / TICKS_PER_YEAR));
    if (c.apart >= 100 && c.members.length >= DRIFT.people && (!ripe || c.members.length > ripe.members.length)) ripe = c;
  }
  return ripe && s.tick - culture.broke >= DRIFT.rest * TICKS_PER_YEAR && s.cultures.living(culture.race) < DRIFT.most ? ripe : null;
}

/** The cities that go with the one that breaks away: those that are half gone themselves, and nearer to it than to the old heart. */
export function followers(s: Sim, culture: Culture, leader: City, cities: readonly City[]): City[] {
  const heart = s.cities.get(culture.heart);
  return cities.filter((c) => c === leader || (c !== heart && c.apart >= DRIFT.along * 100 && heart !== null
    && Math.hypot(c.x - leader.x, c.y - leader.y) < Math.hypot(c.x - heart.x, c.y - heart.y)));
}

/** How strongly the life of one city speaks to the people of another. */
export function pullOf(s: Sim, from: City, on: City): number {
  const [points, reach] = CULTURE.near;
  let contact = Math.max(0, 1 - Math.hypot(from.x - on.x, from.y - on.y) / reach) * points;
  if (from.realm === on.realm) contact += s.kingdoms.isCapital(from) ? CULTURE.crown : CULTURE.realm;
  else {
    const kind = s.diplomacy.relation(from.realm, on.realm);
    if (kind === RELATION.war) contact *= 0.3;
    else if (kind === RELATION.trade || kind === RELATION.alliance) contact += CULTURE.trade;
  }
  return contact * from.members.length;
}
