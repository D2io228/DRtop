import { BUILDING, CULTURE, JOB, LEANS_OF, TICKS_PER_YEAR, TRAITS, VALUES, type ValueKey } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import { STAND } from '../world/Building';
import type { Culture } from './Culture';

const PIOUS = TRAITS.findIndex(({ key }) => key === 'pious');
const YOUNG = 25 * TICKS_PER_YEAR;

/** What people care about shows in what they do all day: points on top of what is usual for their race. */
export function habitsOf(s: Sim, cities: readonly City[]): Record<ValueKey, number> {
  const { habits } = CULTURE;
  let [people, hands, soldiers, traders, scholars, visits, pious, temples, young, wars, alone] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (const c of cities) {
    people += c.members.length;
    hands += c.hands;
    soldiers += c.jobs[JOB.soldier];
    traders += c.jobs[JOB.trader];
    scholars += c.jobs[JOB.scholar];
    visits += c.visits / Math.max(4, (s.tick - c.founded) / TICKS_PER_YEAR);
    for (const i of c.members) if (s.folk.of(s, i).traits.includes(PIOUS)) pious++;
    for (const b of c.buildings) if (b.type === BUILDING.temple && b.stand === STAND.whole) temples++;
    if (s.tick - c.founded < YOUNG) young++;
    const realm = s.kingdoms.get(c.realm);
    wars += s.diplomacy.wars(c.realm) > 0 ? 1 : 0;
    alone += realm && realm.met.size === 0 ? 1 : 0;
  }
  const n = Math.max(1, cities.length);
  const share = (count: number, of: number): number => count / Math.max(1, of);
  return {
    martial: (share(soldiers, hands) - 0.05) * habits.soldiers + share(wars, n) * habits.war,
    mercantile: (share(traders, hands) - 0.03) * habits.traders + Math.min(1.5, share(visits, n) / 4) * habits.visits,
    scholarly: (share(scholars, hands) - 0.02) * habits.scholars,
    spiritual: (share(pious, people) - 0.12) * habits.pious + share(temples, n) * habits.temples * 0.2,
    expansionist: (share(young, n) - 0.4) * habits.young,
    isolationist: share(alone, n) * habits.alone - Math.min(1, share(visits, n) / 6) * habits.alone * 0.5,
  };
}

/** Values follow the way people live, slowly. */
export function followHabits(s: Sim, culture: Culture, cities: readonly City[], ticks: number): void {
  const habits = habitsOf(s, cities);
  const usual = LEANS_OF[culture.race];
  const step = (CULTURE.follow * ticks) / TICKS_PER_YEAR;
  for (const [n, key] of VALUES.entries()) {
    const aim = Math.max(0, Math.min(100, usual[key] + Math.max(-30, Math.min(40, habits[key]))));
    culture.values[n] += (aim - culture.values[n]) * step;
  }
}
