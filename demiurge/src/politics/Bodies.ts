import { ADULT, ORGANS, ORGAN, BUILDING, CLASS, ESTATE, JOB, OFFICE, type OrganKey } from '../engine/config';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import type { Sim } from '../engine/Sim';
import { ageOf, lives, slotOf, type Person } from '../folk/Person';
import { isFriend, tieOf } from '../folk/Ties';
import { leansTo } from '../mind/Temper';
import { STAND } from '../world/Building';
import { bodyOf, formOf, lawIn, type Body, type State } from './State';

const grown = (s: Sim, p: Person | null): p is Person => p !== null && lives(p) && ageOf(s, p) >= ADULT[p.race];

/** Everybody of a state who could sit somewhere, once per look. */
function people(s: Sim, k: Kingdom): Person[] {
  const list: Person[] = [];
  for (const c of k.cities) {
    for (const i of c.members) {
      const p = s.folk.of(s, i);
      if (grown(s, p) && p.id !== k.ruler?.person) list.push(p);
    }
  }
  return list;
}

const has = (k: Kingdom, type: number): boolean => k.cities.some((c) => c.buildings.some((b) => b.type === type && b.stand === STAND.whole));
const housed = (c: City, type: number): boolean => c.buildings.some((b) => b.type === type && b.stand === STAND.whole);

/** Which bodies a state has: the one its form asks for, and offices as soon as there is a house for them. */
export function bodiesOf(k: Kingdom, st: State): OrganKey[] {
  const list: OrganKey[] = [];
  if (k.people >= 20) list.push(formOf(st).body);
  if (has(k, BUILDING.treasury)) list.push('treasury');
  if (has(k, BUILDING.court)) list.push('courts');
  if (k.cities.some((c) => c.id !== k.capital && housed(c, BUILDING.governor))) list.push('governors');
  if (has(k, BUILDING.treasury) && k.cities.length >= 3 && lawIn(st, 'tax') !== 'kind') list.push('taxmen');
  return list;
}

const rankOf = (s: Sim, p: Person): number => s.families.of(p)?.rank ?? CLASS.peasants;
const honorOf = (s: Sim, p: Person): number => (s.families.of(p)?.honor ?? 0) + p.renown * 0.004;

/** On which side of a parliament somebody sits. */
function benchOf(s: Sim, p: Person): number {
  const rank = rankOf(s, p);
  if (rank === CLASS.nobles) return ESTATE.nobles;
  if (rank === CLASS.merchants) return ESTATE.merchants;
  return rank === CLASS.clergy || rank === CLASS.scholars ? ESTATE.clergy : ESTATE.commons;
}

/** What makes somebody the right one for a seat; below zero they cannot have it. */
function fits(s: Sim, k: Kingdom, kind: OrganKey, p: Person): number {
  const rank = rankOf(s, p);
  const ruler = s.folk.get(k.ruler?.person ?? 0);
  const tie = ruler ? tieOf(ruler, p.id) : null;
  const near = tie ? (isFriend(tie) ? 0.5 : tie.warmth / 300) : 0;
  const clan = s.clans.ofPerson(p);
  // Those who sit over the books all day know them best.
  const clerk = s.animals.pool.job[slotOf(s, p)] === JOB.official ? 0.5 : 0;
  switch (kind) {
    case 'elders': return ageOf(s, p) * 0.03 + honorOf(s, p);
    case 'council': return honorOf(s, p) + near + (clan && clan.head === p.id ? 0.4 + clan.power / 200 : 0);
    case 'senate': return rank === CLASS.nobles || rank === CLASS.merchants ? honorOf(s, p) + leansTo(p, 'ambition') * 0.5 : -1;
    case 'assembly': return rank === CLASS.royal ? -1 : 0.2 + p.renown * 0.01 + leansTo(p, 'charisma');
    case 'parliament': return rank === CLASS.royal ? -1 : honorOf(s, p) + leansTo(p, 'charisma') * 0.5;
    case 'treasury': return 0.3 + leansTo(p, 'intellect') + p.skills[JOB.trader] + p.skills[JOB.banker] + near + clerk - leansTo(p, 'greed') * 0.4;
    case 'courts': return 0.3 + leansTo(p, 'intellect') + leansTo(p, 'empathy') + clerk + honorOf(s, p) * 0.6;
    case 'governors': return 0.3 + honorOf(s, p) * 0.5 + leansTo(p, 'loyalty') + leansTo(p, 'charisma') + near;
    case 'taxmen': return 0.3 + leansTo(p, 'intellect') + clerk - leansTo(p, 'empathy') * 0.4;
  }
}

/** Nobody sits in the same kind of seats twice, and estates of a parliament have so many seats each. */
function fill(s: Sim, k: Kingdom, body: Body, all: readonly Person[], taken: Set<number>): boolean {
  const kind = ORGANS[body.kind];
  const towns = kind === 'governors' ? k.cities.filter((c) => c.id !== k.capital && housed(c, BUILDING.governor)) : [];
  const most = kind === 'governors' ? towns.length : Math.min(OFFICE.seats[kind], Math.max(1, Math.floor(all.length / 6)));
  let changed = false;
  for (let n = body.seats.length - 1; n >= 0; n--) {
    const p = s.folk.get(body.seats[n]);
    const home = s.cities.get(s.animals.pool.city[slotOf(s, p)] ?? 0);
    const gone = !grown(s, p) || home?.realm !== k.id || p.id === k.ruler?.person || (kind === 'governors' && !towns.some((c) => c.id === body.towns[n])) || n >= most;
    if (!gone && !taken.has(body.seats[n])) {
      taken.add(body.seats[n]);
      continue;
    }
    body.seats.splice(n, 1);
    if (kind === 'governors') body.towns.splice(n, 1);
    changed = true;
  }
  const estates = new Map<number, number>();
  const lines = new Map<number, number>();
  const note = (p: Person): void => {
    const e = benchOf(s, p);
    estates.set(e, (estates.get(e) ?? 0) + 1);
    lines.set(p.line, (lines.get(p.line) ?? 0) + 1);
  };
  for (const id of body.seats) note(s.folk.get(id) as Person);
  while (body.seats.length < most) {
    const town = kind === 'governors' ? towns.find((c) => !body.towns.includes(c.id)) : undefined;
    let [best, points]: [Person | null, number] = [null, 0];
    for (const p of all) {
      if (taken.has(p.id)) continue;
      let sum = fits(s, k, kind, p);
      // One name after the other, and the estates of a parliament side by side.
      sum -= (lines.get(p.line) ?? 0) * 0.3;
      if (kind === 'parliament') {
        sum += 3 - (estates.get(benchOf(s, p)) ?? 0);
      }
      if (town && s.animals.pool.city[slotOf(s, p)] === town.id) sum += 0.4;
      if (sum > points) [best, points] = [p, sum];
    }
    if (!best) break;
    body.seats.push(best.id);
    if (town) body.towns.push(town.id);
    taken.add(best.id);
    note(best);
    changed = true;
  }
  return changed;
}

/** Seats those who are missing. Offices are taken first: nobody has two. */
export function convene(s: Sim, k: Kingdom, st: State): void {
  const kinds = bodiesOf(k, st).map((key) => ORGAN[key]);
  for (let n = st.bodies.length - 1; n >= 0; n--) if (!kinds.includes(st.bodies[n].kind)) st.bodies.splice(n, 1);
  for (const kind of kinds) if (!bodyOf(st, kind)) st.bodies.push({ kind, since: s.tick, seats: [], towns: [] });
  st.bodies.sort((a, b) => a.kind - b.kind);
  const all = people(s, k);
  const taken = new Set<number>();
  for (const body of st.bodies) fill(s, k, body, all, taken);
}

/** The office somebody holds: number of a body, or -1. */
export function officeOf(s: Sim, p: Person): { state: State; body: Body } | null {
  const home = s.cities.get(s.animals.pool.city[slotOf(s, p)] ?? 0);
  const state = home ? s.states.of(home.realm) : null;
  const body = state?.bodies.find((b) => b.seats.includes(p.id));
  return state && body ? { state, body } : null;
}

/** Who looks after a town for the crown, or null. */
export function governorOf(s: Sim, c: City): Person | null {
  const body = s.states.of(c.realm) ? bodyOf(s.states.of(c.realm) as State, ORGAN.governors) : null;
  const n = body ? body.towns.indexOf(c.id) : -1;
  return body && n >= 0 ? s.folk.get(body.seats[n]) : null;
}

/** How good somebody is at looking after others, -1..1. */
export const handOf = (p: Person): number => Math.max(-1, Math.min(1, leansTo(p, 'charisma') + leansTo(p, 'empathy') + leansTo(p, 'intellect') - Math.max(0, leansTo(p, 'greed')) * 1.2));
