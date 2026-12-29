import { BUILDING, PACTS, RELATION, TICKS_PER_YEAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { follow, single, wed, weighMatch } from '../folk/Couples';
import type { Person } from '../folk/Person';
import { slotOf } from '../folk/Person';
import { leanOf } from '../culture/Culture';
import { stabilityOf } from './Loyalty';
import { opinionOf, sumOf, type Reason } from './Opinions';
import { rulerOf, swayOf } from './Rulers';
import { unite } from './Secession';
import { because } from './Because';

export type SaleKey = 'caution' | 'opinion' | 'loyalty' | 'foreign' | 'far' | 'poor' | 'pride' | 'capital';

/** What a town is worth in coins to whoever buys it. */
export const priceOfTown = (c: City): number => Math.round(c.members.length * PACTS.buy.head + c.buildings.length * PACTS.buy.house);

/** Does a crown want to be rid of a town? Everything for and against it, in points; from 0 on it is for sale. */
export function weighSale(s: Sim, k: Kingdom, c: City, to: Kingdom): Array<Reason<SaleKey>> {
  const { buy } = PACTS;
  const seat = s.cities.get(k.capital);
  const st = s.states.of(k.id);
  return [
    { key: 'caution' as const, points: buy.caution },
    { key: 'capital' as const, points: c === seat || k.cities.length < 2 ? -999 : 0 },
    { key: 'opinion' as const, points: opinionOf(s, k, to) * buy.opinion },
    { key: 'loyalty' as const, points: (60 - c.loyalty) * buy.loyal },
    { key: 'foreign' as const, points: c.culture !== seat?.culture ? buy.foreign : 0 },
    { key: 'far' as const, points: seat ? Math.max(0, Math.hypot(c.x - seat.x, c.y - seat.y) - 30) * buy.far : 0 },
    { key: 'poor' as const, points: st && st.spent > 0 ? Math.max(0, 1 - st.chest / st.spent) * buy.poor : 0 },
    { key: 'pride' as const, points: swayOf(k, 'pride') * buy.pride },
  ].filter(({ points }) => Math.abs(points) >= 0.5);
}

/** A town of a neighbor that is nearer to `k`, that is not loved where it is, and that can be paid for; or null. */
export function wantedTown(s: Sim, k: Kingdom, o: Kingdom): City | null {
  const st = s.states.of(k.id);
  if (!st) return null;
  const { buy } = PACTS;
  let best: City | null = null;
  let most = 0;
  for (const c of o.cities) {
    if (c.id === o.capital || c.held !== 0 || c.members.length < 6 || priceOfTown(c) > st.chest) continue;
    let near = Infinity;
    for (const own of k.cities) near = Math.min(near, Math.hypot(own.x - c.x, own.y - c.y));
    if (near > buy.near) continue;
    const worth = 70 - near + (c.culture === (s.cities.get(k.capital)?.culture ?? 0) ? buy.foreign * 2 : 0) + leanOf(s.cultures.of(s, k.id), 'expansionist') * 20 + sumOf(weighSale(s, o, c, k));
    if (worth <= most) continue;
    most = worth;
    best = c;
  }
  return best && sumOf(weighSale(s, o, best, k)) > -20 ? best : null;
}

/** The seal is set: coins go one way, a town the other. */
export function sell(s: Sim, o: Kingdom, c: City, to: Kingdom): boolean {
  const [pays, gets] = [s.states.of(to.id), s.states.of(o.id)];
  const price = priceOfTown(c);
  if (!pays || !gets || pays.chest < price || c.realm !== o.id) return false;
  const why = because(weighSale(s, o, c, to));
  pays.chest -= price;
  gets.chest += price;
  s.kingdoms.cede(s, c, to);
  s.events.emit('city.bought', 2, { city: c.id, name: c.name, from: o.name, fromId: o.id, to: to.name, toId: to.id, price, because: why }, c.x, c.y);
  return true;
}

/** Everybody of the blood of a throne who could be married: children and siblings first, and then whoever rules. */
function offspring(s: Sim, k: Kingdom): Person[] {
  const house = s.houses.on(k);
  const seat = s.cities.get(k.capital);
  if (!house || !seat) return [];
  const list: Person[] = [];
  for (const id of house.members) {
    const p = s.folk.get(id);
    const i = p ? slotOf(s, p) : -1;
    const home = i < 0 ? null : s.cities.get(s.animals.pool.city[i]);
    if (p && home?.realm === k.id && single(s, home, i)) list.push(p);
  }
  return list;
}

/** Two who could join two thrones, `k`'s first; or null. */
export function matchFor(s: Sim, k: Kingdom, o: Kingdom): [Person, Person] | null {
  if (k.race !== o.race) return null;
  const [ours, theirs] = [offspring(s, k), offspring(s, o)];
  let best: [Person, Person] | null = null;
  let least: number = PACTS.match.gap * TICKS_PER_YEAR;
  for (const a of ours) {
    for (const b of theirs) {
      const gap = Math.abs(a.born - b.born);
      if (a.female === b.female || a.house === b.house || gap >= least) continue;
      if (rulerOf(s, k) === slotOf(s, a) && rulerOf(s, o) === slotOf(s, b)) continue;
      least = gap;
      best = [a, b];
    }
  }
  return best;
}

/** A wedding for two crowns. Whoever is farther from a throne moves to the other court, and brings a dowry. */
export function joinHouses(s: Sim, k: Kingdom, o: Kingdom): boolean {
  const pair = matchFor(s, k, o);
  if (!pair) return false;
  const [i, j] = [slotOf(s, pair[0]), slotOf(s, pair[1])];
  if (i < 0 || j < 0) return false;
  const stays = rulerOf(s, o) === j ? j : i;
  const goes = stays === i ? j : i;
  const [host, from] = stays === i ? [k, o] : [o, k];
  const court = s.cities.get(host.capital);
  const [gives, gets] = [s.states.of(from.id), s.states.of(host.id)];
  if (!court) return false;
  wed(s, i, j, 'crown', weighMatch(s, i, j, true), true);
  follow(s, goes, court);
  if (gives && gets) {
    const dowry = Math.min(PACTS.match.dowry, gives.chest * 0.3);
    gives.chest -= dowry;
    gets.chest += dowry;
  }
  return true;
}

/** Whoever wears another crown and is nearer to the last ruler by blood than anybody at home; the kingdom they rule, or null. */
export function foreignHeir(s: Sim, k: Kingdom): Kingdom | null {
  const last = s.folk.get(k.ruler?.person ?? 0);
  if (!last || !k.proclaimed) return null;
  for (const o of s.kingdoms.list) {
    if (o === k || !o.proclaimed || o.race !== k.race || !k.met.has(o.id) || s.wars.between(k.id, o.id)) continue;
    const i = rulerOf(s, o);
    const p = i < 0 ? null : s.folk.of(s, i);
    if (p && p !== last && isKin(s, p, last)) return o;
  }
  return null;
}

/** Child, grandchild, brother or sister. */
function isKin(s: Sim, p: Person, of: Person): boolean {
  const parents = [p.mother, p.father].filter((id) => id !== 0);
  if (parents.includes(of.id)) return true;
  if ((of.mother !== 0 && of.mother === p.mother) || (of.father !== 0 && of.father === p.father)) return true;
  return parents.some((id) => {
    const parent = s.folk.get(id);
    return parent !== null && (parent.mother === of.id || parent.father === of.id);
  });
}

/** One head wears two crowns from now on. At home somebody governs in their name. */
export function share(s: Sim, k: Kingdom, lord: Kingdom): void {
  s.diplomacy.bind(s, lord, k, RELATION.crowns, { lord: lord.id });
  const seat = s.cities.get(k.capital);
  if (seat) s.effects.sound('fanfare', seat.x, seat.y, 0.8, 1.1);
  s.events.emit('crown.inherited', 3, { from: k.name, fromId: k.id, to: lord.name, toId: lord.id, ruler: lord.ruler?.name ?? '', person: lord.ruler?.person ?? 0, female: lord.ruler?.female ? 1 : 0 }, seat?.x, seat?.y);
}

/** Once a season: is the head that wore both crowns gone? Then they become one land, or go their own ways again. */
export function passOn(s: Sim): void {
  for (const bond of [...s.diplomacy.bonds.values()]) {
    if (bond.kind !== RELATION.crowns) continue;
    const lord = s.kingdoms.get(bond.lord);
    const k = s.kingdoms.get(bond.a === bond.lord ? bond.b : bond.a);
    if (!lord || !k || !lord.ruler || rulerOf(s, lord) < 0 || lord.ruler.since <= bond.since) continue;
    const [one, two] = [s.cities.get(lord.capital), s.cities.get(k.capital)];
    const firm = stabilityOf(lord) + (one?.culture === two?.culture ? PACTS.crowns.kin : -PACTS.crowns.kin) + opinionOf(s, k, lord) * 0.2;
    if (firm >= PACTS.crowns.firm) unite(s, k, lord, true);
    else {
      s.diplomacy.loosen(k.id, lord.id);
      s.events.emit('pact.ended', 2, { from: k.name, fromId: k.id, to: lord.name, toId: lord.id, relation: 'crowns', because: '' }, two?.x, two?.y);
    }
  }
}

/** Has a crown no town by the sea? */
export const landlocked = (k: Kingdom): boolean => k.cities.every((c) => c.shore < 0 && !c.buildings.some((b) => b.type === BUILDING.dock));
