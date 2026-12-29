import { ADULT, ORGAN, ESTATE, HOUSE, LAW, OFFICE, PLOTS, TICKS_PER_YEAR } from '../engine/config';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import type { Sim } from '../engine/Sim';
import { ageOf, lives, slotOf, type Person } from '../folk/Person';
import { tieOf } from '../folk/Ties';
import { leansTo } from '../mind/Temper';
import { traitsOf } from '../realm/Character';
import { because } from '../realm/Because';
import { sumOf, type Reason } from '../realm/Opinions';
import { crown, rulerOf } from '../realm/Rulers';
import { split } from '../realm/Secession';
import { claimants, lawOf, type Claimant } from '../realm/Succession';
import { handOf } from './Bodies';
import { estateOf } from './Estates';
import { heirsBy } from './Laws';
import { authorityOf, loveOf, rightOf } from './Standing';
import { bodyOf, formOf, type State } from './State';

export type PlotKey = 'will' | 'clan' | 'anger' | 'weak' | 'right' | 'love' | 'tie' | 'loyal' | 'child';

/** What drives somebody to reach for a throne, and what holds them back. */
export function weighPlot(s: Sim, k: Kingdom, st: State, p: Person): Array<Reason<PlotKey>> {
  const ruler = s.folk.get(k.ruler?.person ?? 0);
  const clan = s.clans.ofPerson(p);
  const tie = ruler ? tieOf(p, ruler.id) : null;
  return ([
    { key: 'will', points: leansTo(p, 'ambition') * 40 + leansTo(p, 'courage') * 14 },
    { key: 'clan', points: clan ? clan.power * 0.18 + (clan.aim === 'throne' ? 12 : 0) : 0 },
    { key: 'anger', points: -st.mood[estateOf(s, p.id)] * 0.35 },
    { key: 'weak', points: (0.45 - authorityOf(s, k, st)) * 50 },
    { key: 'right', points: -rightOf(s, k, st) * 18 },
    { key: 'love', points: -loveOf(s, k, st) * 12 },
    { key: 'tie', points: tie ? -tie.warmth * 0.2 : 0 },
    { key: 'loyal', points: -leansTo(p, 'loyalty') * 30 },
    { key: 'child', points: st.regent !== 0 ? 10 : 0 },
  ] as const).filter(({ points }) => Math.abs(points) >= 0.5);
}

/** Those who could try it: heads of clans, nobles and governors, but nobody of the ruler's own blood line. */
function schemers(s: Sim, k: Kingdom, st: State): Person[] {
  const ruler = s.folk.get(k.ruler?.person ?? 0);
  const list = new Set<Person>();
  const add = (p: Person | null): void => {
    if (p && lives(p) && p !== ruler && p.line !== ruler?.line && s.cities.get(s.animals.pool.city[slotOf(s, p)] ?? 0)?.realm === k.id) list.add(p);
  };
  for (const clan of s.clans.living()) add(s.folk.get(clan.head));
  for (const b of st.bodies) for (const id of b.seats) add(s.folk.get(id));
  return [...list];
}

const drop = (st: State): void => {
  st.plot = null;
};

function say(s: Sim, k: Kingdom, type: 'plot.found' | 'plot.failed', p: Person, fate: string, importance: 1 | 2 | 3): void {
  const seat = s.cities.get(k.capital);
  s.events.emit(type, importance, { person: p.id, name: p.name, line: p.line, kingdom: k.id, realm: k.name, ruler: k.ruler?.name ?? '', rulerId: k.ruler?.person ?? 0, race: p.race, female: p.female ? 1 : 0, fate, why: s.states.of(k.id)?.plot?.why ?? '' }, seat?.x, seat?.y);
}

/** They have been caught. A mild ruler takes the name and the house, a hard one more than that. */
function judge(s: Sim, k: Kingdom, st: State, p: Person, type: 'plot.found' | 'plot.failed'): void {
  const ruler = s.folk.get(k.ruler?.person ?? 0);
  const mild = ruler ? leansTo(ruler, 'empathy') - leansTo(ruler, 'aggression') : 0;
  const dies = s.rng.float() < 0.5 - mild + (type === 'plot.failed' ? 0.2 : 0);
  const f = s.families.of(p);
  say(s, k, type, p, dies ? 'death' : 'mercy', type === 'plot.failed' ? 3 : 2);
  if (f) {
    f.noble = -1;
    st.chest += f.purse * 0.6;
    f.purse *= 0.4;
    f.honor *= 0.5;
  }
  st.mood[ESTATE.nobles] -= dies ? 10 : 3;
  const i = slotOf(s, p);
  if (dies && i >= 0) s.animals.kill(s, i, 'judged');
  drop(st);
}

/** They strike: either somebody else sits on the throne tomorrow, or they stand before a judge. */
function strikeAt(s: Sim, k: Kingdom, st: State, p: Person): void {
  const i = slotOf(s, p);
  const last = rulerOf(s, k);
  const chance = 0.25 + st.plot!.strength * 0.5 - authorityOf(s, k, st) * 0.4 - st.mood[ESTATE.army] * 0.003;
  if (i < 0 || last < 0 || s.rng.float() >= chance) return judge(s, k, st, p, 'plot.failed');
  s.states.count.coups++;
  const old = s.folk.of(s, last);
  const reasons = weighPlot(s, k, st, p);
  crown(s, k, i, 'plot', { reasons });
  for (const c of k.cities) c.loyalty = Math.max(0, c.loyalty + PLOTS.shock);
  drop(st);
  st.regent = 0;
  if (s.rng.float() < 0.35 + leansTo(p, 'aggression')) s.animals.kill(s, last, 'judged');
  else if (old.house !== 0) old.renown = Math.max(0, old.renown - 5);
}

/** Half a year of whispering. */
export function scheme(s: Sim, k: Kingdom, st: State): void {
  if (rulerOf(s, k) < 0) return drop(st);
  const { plot } = st;
  if (!plot) {
    let best: { p: Person; points: number; reasons: Array<Reason<PlotKey>> } | null = null;
    for (const p of schemers(s, k, st)) {
      const reasons = weighPlot(s, k, st, p);
      const points = sumOf(reasons);
      if (points >= PLOTS.starts && (!best || points > best.points)) best = { p, points, reasons };
    }
    if (best && s.rng.chance(PLOTS.chance)) st.plot = { head: best.p.id, line: best.p.line, since: s.tick, estate: estateOf(s, best.p.id), strength: 0.1, why: because(best.reasons) };
    return;
  }
  const p = s.folk.get(plot.head);
  if (!p || !lives(p) || s.cities.get(s.animals.pool.city[slotOf(s, p)] ?? 0)?.realm !== k.id) return drop(st);
  const points = sumOf(weighPlot(s, k, st, p));
  // Times have become better: they let it be.
  if (points < PLOTS.starts * 0.5) return drop(st);
  plot.strength += PLOTS.grows * Math.min(1.8, points / PLOTS.starts) * (0.6 + st.power[plot.estate]);
  const courts = bodyOf(st, ORGAN.courts);
  const eyes = courts ? courts.seats.reduce((n, id) => n + 1 + handOf(s.folk.get(id) ?? p), 0) / OFFICE.seats.courts : 0;
  if (s.rng.float() < PLOTS.found + eyes * PLOTS.court) return judge(s, k, st, p, 'plot.found');
  if (plot.strength >= PLOTS.ready) strikeAt(s, k, st, p);
}

/** Where people are chosen for some years, they are chosen again, or somebody else is. */
export function endTerm(s: Sim, k: Kingdom, st: State): void {
  const { term } = formOf(st);
  if (term === 0 || rulerOf(s, k) < 0 || s.tick - st.term < term * TICKS_PER_YEAR || s.diplomacy.wars(k.id) > 0) return;
  st.term = s.tick;
  const [first, second] = claimants(s, k);
  if (!first || s.folk.of(s, first.i).id === k.ruler?.person) return;
  crown(s, k, first.i, 'elected', { reasons: first.reasons, second });
}

/** Somebody old and tired gives the crown away while they still can. */
export function abdicate(s: Sim, k: Kingdom, st: State): void {
  const i = rulerOf(s, k);
  const p = s.folk.get(k.ruler?.person ?? 0);
  if (i < 0 || !p || formOf(st).term > 0) return;
  const { pool } = s.animals;
  const [from, chance] = PLOTS.tired;
  if (pool.age[i] < pool.life[i] * from || !s.rng.chance(chance * (1 + leansTo(p, 'piety') - leansTo(p, 'ambition')))) return;
  const list = claimants(s, k).filter((one) => one.i !== i);
  const [first, second] = list;
  if (!first || (LAW[lawOf(s, k)].blood !== 'none' && first.blood === null)) return;
  const seat = s.cities.get(k.capital);
  s.events.emit('crown.laid', 2, { person: p.id, name: p.name, kingdom: k.id, realm: k.name, heir: s.folk.of(s, first.i).name, heirId: s.folk.of(s, first.i).id, race: p.race, female: p.female ? 1 : 0 }, seat?.x, seat?.y);
  crown(s, k, first.i, first.blood === 'child' ? 'child' : first.blood ? 'house' : 'council', { reasons: first.reasons, second });
}

/** A child wears the crown: somebody else rules until they are grown. */
export function regency(s: Sim, k: Kingdom, st: State): void {
  const i = rulerOf(s, k);
  const p = i < 0 ? null : s.folk.of(s, i);
  if (!p || !k.ruler) {
    st.regent = 0;
    return;
  }
  const child = ageOf(s, p) < ADULT[p.race];
  const now = s.folk.get(st.regent);
  if (!child) {
    if (st.regent === 0) return;
    st.regent = 0;
    k.ruler.traits = traitsOf(s, i);
    return;
  }
  if (now && lives(now) && slotOf(s, now) >= 0) return;
  const mother = [p.mother, p.father].map((id) => s.folk.get(id)).find((one) => one && lives(one) && slotOf(s, one) >= 0);
  const other = claimants(s, k, 'council').find((one) => one.i !== i && ageOf(s, s.folk.of(s, one.i)) >= ADULT[p.race]);
  const regent = mother ?? (other ? s.folk.of(s, other.i) : null);
  if (!regent) return;
  // The next one after a regent who died is no news.
  const first = st.regent === 0 ? 1 : 0;
  st.regent = regent.id;
  k.ruler.traits = traitsOf(s, slotOf(s, regent));
  const seat = s.cities.get(k.capital);
  s.events.emit('regent.named', first === 1 ? 2 : 1, { first, person: regent.id, name: regent.name, kingdom: k.id, realm: k.name, ruler: p.name, rulerId: p.id, race: p.race, female: regent.female ? 1 : 0 }, seat?.x, seat?.y);
}

/** Where all children inherit alike, a land can be divided like a farm. Returns the new kingdom. */
export function divide(s: Sim, k: Kingdom, list: readonly Claimant[]): Kingdom | null {
  const st = s.states.of(k.id);
  const [first, second] = list;
  if (!st || !first?.heir || !second?.heir || heirsBy(s, k.id) !== 'equal' || !formOf(st).blood || k.cities.length < HOUSE.shares || !s.rng.chance(HOUSE.divides)) return null;
  const seat = s.cities.get(k.capital);
  if (!seat) return null;
  const others = k.cities.filter((c) => c !== seat && c.held === 0 && !s.sieges.of(c.id));
  others.sort((a, b) => Math.hypot(b.x - seat.x, b.y - seat.y) - Math.hypot(a.x - seat.x, a.y - seat.y));
  const count = Math.floor(k.cities.length / 2);
  // Their own town, or the largest of those far away.
  const mine = others.slice(0, count);
  if (mine.length === 0) return null;
  const base = mine.reduce((best: City, c) => (c.members.length > best.members.length ? c : best), mine[0]);
  const o = split(s, k, base, mine.filter((c) => c !== base));
  crown(s, o, second.i, 'share', { after: k.ruler?.name ?? '', reasons: second.reasons });
  s.events.emit('realm.divided', 3, { kingdom: k.id, realm: k.name, other: o.name, otherId: o.id, name: s.folk.of(s, first.i).name, person: s.folk.of(s, first.i).id, heir: s.folk.of(s, second.i).name, heirId: s.folk.of(s, second.i).id, race: k.race }, base.x, base.y);
  return o;
}

/** Years that are left of a term, or -1. */
export const termLeft = (s: Sim, st: State): number => (formOf(st).term === 0 ? -1 : Math.max(0, formOf(st).term - (s.tick - st.term) / TICKS_PER_YEAR));
