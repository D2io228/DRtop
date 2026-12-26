import { CLAIMS, FATES, JOB, RACES, RENOWN, RULER, TICKS_PER_YEAR, TIES, yearsToTicks, type ClaimKey } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { personName } from '../civ/Naming';
import { follow } from '../folk/Couples';
import { isFriend, those, warm } from '../folk/Ties';
import { dropWork } from '../civ/Work';
import { FLAG, STATE, type Cause } from '../sim/Creatures';
import { MATURITY } from '../sim/Kinds';
import { leaning, traitsOf } from './Character';
import { dispute } from './Secession';
import { honor, honorBody } from '../folk/Deeds';
import { countOf } from '../folk/Person';

/** Who wears a crown. Outlives the person: the last ruler is remembered until the next one is crowned. */
export interface Ruler {
  readonly handle: number;
  /** Number of the record. */
  readonly person: number;
  readonly name: string;
  readonly female: boolean;
  /** Numbers of TRAITS. */
  traits: readonly number[];
  readonly since: number;
  /** The first ruler of the kingdom is number 1. */
  readonly number: number;
  /** Index into CLAIMS, and the name of the one before. */
  readonly claim: number;
  readonly after: string;
}

/** Somebody who could wear the crown. */
export interface Claimant {
  readonly i: number;
  readonly points: number;
  /** A child of the last ruler. */
  readonly heir: boolean;
}

const MOURNING = yearsToTicks(RULER.mourning);
const DECADE = yearsToTicks(RENOWN.reign);
const HONORED = RACES.map(({ key }) => JOB[RULER.honors[key]]);

/** Slot of the one who rules a kingdom now, or -1 while the throne is empty. */
export function rulerOf(s: Sim, k: Kingdom): number {
  if (!k.ruler || k.vacant > 0) return -1;
  const { pool } = s.animals;
  const i = pool.resolve(k.ruler.handle);
  return i >= 0 && pool.state[i] !== STATE.dead ? i : -1;
}

/** Everybody who could follow, the strongest claim first. */
export function claimants(s: Sim, k: Kingdom): Claimant[] {
  const { pool } = s.animals;
  const { claim } = RULER;
  const seat = s.cities.get(k.capital);
  const land = seat ? s.world.landmass[s.world.at(seat.x, seat.y)] : -1;
  const list: Array<Claimant & { age: number }> = [];
  for (const c of k.cities) {
    if (s.world.landmass[s.world.at(c.x, c.y)] !== land) continue;
    for (const i of c.members) {
      if (pool.alive[i] === 0 || pool.state[i] === STATE.dead || pool.city[i] !== c.id) continue;
      const age = pool.age[i];
      const adult = MATURITY[pool.species[i]];
      const heir = k.ruler !== null && (pool.mother[i] === k.ruler.handle || pool.father[i] === k.ruler.handle);
      if (age < adult * (heir ? RULER.heirFrom : 1) || age > pool.life[i] * RULER.oldest) continue;
      const p = s.folk.of(s, i);
      const points = (heir ? claim.child : 0) + Math.min(age, 50) * claim.year + Math.min(RENOWN.claim[1], p.renown * RENOWN.claim[0]) + (pool.job[i] === HONORED[k.race] ? claim.honored : 0) + leaning(traitsOf(s, i), 'charm') * claim.charm + those(s, p, isFriend).length * claim.friend + (pool.hero[i] !== 0 ? FATES.hero.claim : 0);
      list.push({ i, points, heir, age });
    }
  }
  // The oldest child comes first.
  const heirs = list.filter(({ heir }) => heir).sort((a, b) => b.age - a.age);
  const ranked = list.map((one) => (one.heir ? { ...one, points: one.points - heirs.indexOf(one) * claim.younger } : one));
  return ranked.sort((a, b) => b.points - a.points || a.i - b.i);
}

/** With every census: is there still a ruler, and do they live where they rule from? */
export function reign(s: Sim, k: Kingdom): void {
  const seat = s.cities.get(k.capital);
  if (!k.proclaimed || !seat) return;
  const i = rulerOf(s, k);
  if (s.diplomacy.wars(k.id) > 0) k.calm = s.tick;
  if (i >= 0) {
    applaud(s, k, i);
    return attend(s, i, seat);
  }
  // Taken away without a trace.
  if (k.ruler && k.vacant === 0) k.vacant = s.tick + MOURNING;
  if (s.tick < k.vacant) return;
  const list = claimants(s, k);
  const [first] = list;
  if (!first) return;
  const { ruler } = k;
  crown(s, k, first.i, ruler === null ? 'founder' : first.heir ? 'child' : 'council');
  if (ruler) dispute(s, k, list);
  // Proud brothers and sisters who were passed over do not forget it.
  for (const { i: other, heir } of list) if (heir && other !== first.i && leaning(traitsOf(s, other), 'pride') >= RULER.hurt) warm(s, s.folk.of(s, first.i), s.folk.of(s, other), TIES.passed, 'crown');
}

/** Years on the throne, and years of peace, are deeds as well. */
function applaud(s: Sim, k: Kingdom, i: number): void {
  if (!k.ruler) return;
  const p = s.folk.of(s, i);
  if (s.tick - k.ruler.since >= (countOf(p, 'reign', k.name) + 1) * DECADE) honor(s, p, 'reign', k.name);
  if (s.tick - Math.max(k.ruler.since, k.calm) < DECADE) return;
  k.calm = s.tick;
  honor(s, p, 'peace', k.name);
}

/** The ruler belongs to the capital, and does nothing but rule. */
function attend(s: Sim, i: number, seat: City): void {
  const { pool } = s.animals;
  if (pool.city[i] !== seat.id) {
    follow(s, i, seat);
  }
  if (pool.job[i] !== JOB.ruler) {
    dropWork(s, i);
    pool.job[i] = JOB.ruler;
  }
}

/** A new ruler takes the throne. `after` = whom, or what, they follow. */
export function crown(s: Sim, k: Kingdom, i: number, claim: ClaimKey, after = k.ruler?.name ?? ''): void {
  const { pool } = s.animals;
  const seat = s.cities.get(k.capital);
  if (!seat) return;
  retire(s, k);
  const last = k.ruler;
  k.ruler = {
    handle: pool.handle(i), person: s.folk.of(s, i).id, name: personName(s, i), female: (pool.flags[i] & FLAG.female) !== 0, traits: traitsOf(s, i),
    since: s.tick, number: (last?.number ?? 0) + 1, claim: CLAIMS.indexOf(claim), after,
  };
  k.vacant = 0;
  pool.errand[i] = 0;
  attend(s, i, seat);
  const { x, y } = pool;
  s.effects.beam(x[i], y[i], -1);
  s.effects.burst('insight', x[i], y[i], 1.6, 1.2);
  s.effects.sound('fanfare', x[i], y[i]);
  honorBody(s, i, 'crown', k.name);
  if (claim === 'founder') honorBody(s, i, 'throne', k.name);
  s.events.emit('ruler.crowned', last ? 2 : 1, { person: k.ruler.person, kingdom: k.id, realm: k.name, name: k.ruler.name, race: k.race, female: k.ruler.female ? 1 : 0, claim }, x[i], y[i]);
}

/** The one who wore the crown goes back to being anybody. */
export function retire(s: Sim, k: Kingdom): void {
  const i = rulerOf(s, k);
  if (i >= 0) dropWork(s, i);
}

/** Somebody with a crown has died: the bells ring, and the throne stays empty for a while. */
export function mourn(s: Sim, i: number, cause: Cause): void {
  const { pool } = s.animals;
  const k = s.kingdoms.get(s.cities.get(pool.city[i])?.realm ?? 0);
  if (!k?.ruler || k.ruler.handle !== pool.handle(i)) return;
  k.vacant = s.tick + MOURNING;
  s.effects.sound('knell', pool.x[i], pool.y[i]);
  s.events.emit('ruler.died', 2, {
    person: k.ruler.person, kingdom: k.id, realm: k.name, name: k.ruler.name, race: k.race, female: k.ruler.female ? 1 : 0, age: Math.floor(pool.age[i]), cause, years: Math.floor((s.tick - k.ruler.since) / TICKS_PER_YEAR),
  }, pool.x[i], pool.y[i]);
}

/** What the ruler of a kingdom adds to something, 0 while the throne is empty. */
export const swayOf = (k: Kingdom, effect: Parameters<typeof leaning>[1]): number => (k.ruler && k.vacant === 0 ? leaning(k.ruler.traits, effect) : 0);
