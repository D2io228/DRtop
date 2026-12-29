import { HOUSE, LAWS, LOYALTY, UNREST } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { because } from './Because';
import { meet } from '../civ/Knowledge';
import { MATURITY } from '../sim/Kinds';
import { griefOf, stabilityOf } from './Loyalty';
import { remember } from './Memory';
import { sumOf, type Reason } from './Opinions';
import { crown, rulerOf } from './Rulers';
import { BLOOD, claimants, lawOf, type Claimant } from './Succession';
import { leaning, traitsOf } from './Character';

export type RivalKey = 'peace' | 'gap' | 'unrest' | 'pride' | 'war' | 'blood' | 'older' | 'custom';

/** Can this city decide anything for itself today? */
const free = (s: Sim, c: City): boolean => c.held === 0 && !s.sieges.of(c.id) && c.adults >= UNREST.least;

/** One kingdom becomes two: `seat` and those who follow it get a crown of their own. */
export function split(s: Sim, k: Kingdom, seat: City, followers: readonly City[], quiet = false): Kingdom {
  const o = s.kingdoms.found(s, seat, k);
  for (const c of followers) s.kingdoms.move(s, c, o);
  for (const c of o.cities) {
    c.loyalty = UNREST.fresh;
    c.taken = c.before = 0;
  }
  if (!quiet) meet(k, o);
  for (const id of k.met) {
    const other = id === o.id ? null : s.kingdoms.get(id);
    if (other) meet(o, other);
  }
  // Whoever is not there does not know of it yet.
  if (!quiet) remember(k, o, 'seceded');
  return o;
}

/** A city has had enough of its crown. It goes back to where it came from, or it goes its own way with others who feel the same. */
export function rebel(s: Sim, k: Kingdom, c: City): void {
  const old = s.kingdoms.get(c.before);
  const [reasons, loyalty] = [griefOf(s, k, c), Math.round(c.loyalty)];
  const [worst] = reasons.filter(({ points }) => points < 0).sort((a, b) => a.points - b.points);
  const [why, all] = [worst?.key ?? 'habit', because(reasons)];
  s.effects.burst('embers', c.x, c.y, 4, 2);
  s.effects.sound('warhorn', c.x, c.y, 0.8, 1.25);
  if (old && old !== k && old.race === c.race && !s.diplomacy.friends(old.id, k.id)) {
    s.kingdoms.move(s, c, old);
    c.loyalty = UNREST.fresh;
    c.taken = c.before = 0;
    s.tidings.tell(s, 'returned', c, k, old);
    s.events.emit('city.returned', 3, { city: c.id, name: c.name, from: k.name, fromId: k.id, to: old.name, toId: old.id, why, loyalty, because: all }, c.x, c.y);
    return;
  }
  const seat = s.cities.get(k.capital);
  const near = (o: City): boolean => !seat || Math.hypot(o.x - c.x, o.y - c.y) < Math.hypot(o.x - seat.x, o.y - seat.y);
  const followers = k.cities.filter((o) => o !== c && o !== seat && o.race === c.race && free(s, o) && (o.loyalty < UNREST.rises || (o.loyalty < UNREST.follows && near(o))));
  const o = split(s, k, c, followers, true);
  s.tidings.tell(s, 'revolt', c, k, o);
  const [first] = claimants(s, o);
  if (first) crown(s, o, first.i, 'rebel', { after: k.name, reasons: first.reasons });
  s.events.emit('city.revolted', 3, { city: c.id, name: c.name, from: k.name, fromId: k.id, to: o.name, toId: o.id, cities: o.cities.length, why, loyalty, because: all }, c.x, c.y);
}

/** The people of the capital throw their ruler out and choose another one. */
export function depose(s: Sim, k: Kingdom, seat: City): void {
  const last = rulerOf(s, k);
  const next = claimants(s, k).find(({ i, blood }) => i !== last && blood === null);
  if (last < 0 || !next || !k.ruler) return;
  const { name, female, person } = k.ruler;
  const [why, loyalty] = [because(griefOf(s, k, seat)), Math.round(seat.loyalty)];
  const house = s.houses.on(k)?.id ?? 0;
  const { x, y } = s.animals.pool;
  s.effects.burst('dust', x[last], y[last], 1.5, 1);
  s.effects.sound('spurn', x[last], y[last]);
  crown(s, k, next.i, 'revolt', { reasons: next.reasons });
  for (const c of k.cities) c.loyalty = Math.min(100, c.loyalty + UNREST.relief);
  s.events.emit('ruler.deposed', 3, { kingdom: k.id, realm: k.name, person, name, house, race: k.race, female: female ? 1 : 0, city: seat.id, seat: seat.name, loyalty, because: why }, seat.x, seat.y);
}

/** Is one of them closer to the last ruler? */
const closer = (a: Claimant, b: Claimant): boolean => a.blood !== null && (b.blood === null || BLOOD.indexOf(a.blood) < BLOOD.indexOf(b.blood));

/** Would the crown be theirs by the law of the people they live among? */
function byOwnLaw(s: Sim, k: Kingdom, first: Claimant, rival: Claimant): boolean {
  const home = s.cities.get(s.animals.pool.city[rival.i]);
  const law = LAWS[s.cultures.get(home?.culture ?? 0)?.law ?? 0];
  return law !== lawOf(s, k) && claimants(s, k, law).find(({ i }) => i === rival.i || i === first.i)?.i === rival.i;
}

/** Does the one who was passed over accept it? Everything for and against a fight, in points; from 0 on there will be one. */
export function weighRival(s: Sim, k: Kingdom, first: Claimant, rival: Claimant): Array<Reason<RivalKey>> {
  const { peace, gap, stable, unrest, pride, war } = UNREST.rival;
  const traits = traitsOf(s, rival.i);
  return [
    { key: 'peace' as const, points: peace },
    { key: 'gap' as const, points: Math.max(0, first.points - rival.points) * gap },
    { key: 'unrest' as const, points: (stable - stabilityOf(k)) * unrest },
    { key: 'pride' as const, points: leaning(traits, 'pride') * pride },
    { key: 'war' as const, points: leaning(traits, 'war') * war },
    { key: 'blood' as const, points: closer(rival, first) ? HOUSE.rival.blood : 0 },
    { key: 'older' as const, points: rival.heir && first.heir && s.animals.pool.age[rival.i] > s.animals.pool.age[first.i] ? HOUSE.rival.older : 0 },
    { key: 'custom' as const, points: byOwnLaw(s, k, first, rival) ? HOUSE.rival.custom : 0 },
  ].filter(({ points }) => Math.abs(points) >= 0.5);
}

/** A new ruler is about to be crowned: is there somebody in another city who says the crown is theirs? */
export function dispute(s: Sim, k: Kingdom, list: readonly Claimant[]): void {
  const seat = s.cities.get(k.capital);
  const { pool } = s.animals;
  if (!seat || k.cities.length < 2 || list.length < 2) return;
  const [first] = list;
  // Whoever is of the blood does not wait in the capital: the most discontent city takes them in.
  const [refuge] = k.cities.filter((c) => c !== seat && c.race === k.race && free(s, c)).sort((a, b) => a.loyalty - b.loyalty || a.id - b.id);
  let [rival, home]: [Claimant | null, City | null] = [null, null];
  let reasons: ReadonlyArray<Reason> = [];
  let [most, heard] = [0, 0];
  for (const one of list) {
    const lives = s.cities.get(pool.city[one.i]);
    const from: City | null = lives === seat && one.blood !== null ? refuge : lives;
    if (one === first || !from || from === seat || from.race !== k.race || !free(s, from) || pool.age[one.i] < MATURITY[pool.species[one.i]]) continue;
    const all = weighRival(s, k, first, one);
    const worth = sumOf(all);
    if (worth >= most) [rival, home, most, reasons] = [one, from, worth, all];
    if (++heard >= UNREST.rival.heard) break;
  }
  if (!rival || !home) return;
  const stronghold = home;
  const near = (c: City): boolean => Math.hypot(c.x - stronghold.x, c.y - stronghold.y) < Math.hypot(c.x - seat.x, c.y - seat.y);
  const o = split(s, k, home, k.cities.filter((c) => c !== seat && c !== home && free(s, c) && (near(c) || c.loyalty < UNREST.follows)));
  for (const c of o.cities) c.loyalty = Math.max(c.loyalty, UNREST.fresh);
  crown(s, o, rival.i, 'rival', { after: k.ruler?.name, reasons: rival.reasons });
  s.events.emit('kingdom.split', 3, { from: k.name, fromId: k.id, to: o.name, toId: o.id, cities: o.cities.length, rival: o.ruler?.name ?? '', rivalId: o.ruler?.person ?? 0, because: because(reasons) }, home.x, home.y);
  s.wars.declare(s, k, o, { cause: 'throne', goal: 'throne', prize: null }, reasons);
}

/** Two kingdoms become one: all cities of `from` belong to `to` from now on. `why` = what spoke for it (`because`). */
export function unite(s: Sim, from: Kingdom, to: Kingdom, sworn: boolean, why = ''): void {
  for (const c of [...from.cities]) {
    s.kingdoms.cede(s, c, to);
    c.taken = c.before = 0;
    c.loyalty = Math.max(c.loyalty, sworn ? LOYALTY.start : LOYALTY.taken);
  }
  s.kingdoms.dissolve(s, from);
  const seat = s.cities.get(to.capital);
  s.events.emit('kingdom.united', 3, { from: from.name, fromId: from.id, to: to.name, toId: to.id, sworn: sworn ? 1 : 0, because: why }, seat?.x, seat?.y);
}
