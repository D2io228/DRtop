import { CLAIMS, JOB, RENOWN, RULER, TICKS_PER_YEAR, TIES, yearsToTicks, type ClaimKey } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { personName } from '../civ/Naming';
import { follow } from '../folk/Couples';
import { warm } from '../folk/Ties';
import { dropWork } from '../civ/Work';
import { FLAG, STATE, type Cause } from '../sim/Creatures';
import { leaning, traitsOf } from './Character';
import { foreignHeir, share } from './Crowns';
import { dispute } from './Secession';
import { because } from './Because';
import type { Reason } from './Opinions';
import { claimants, claimBy, lawOf, type Claimant } from './Succession';
import { honor, honorBody } from '../folk/Deeds';
import { countOf } from '../folk/Person';
import { divide } from '../politics/Thrones';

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

const MOURNING = yearsToTicks(RULER.mourning);
const DECADE = yearsToTicks(RENOWN.reign);

/** Slot of the one who rules a kingdom now, or -1 while the throne is empty. */
export function rulerOf(s: Sim, k: Kingdom): number {
  if (!k.ruler || k.vacant > 0) return -1;
  const { pool } = s.animals;
  const i = pool.resolve(k.ruler.handle);
  return i >= 0 && pool.state[i] !== STATE.dead ? i : -1;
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
  if (k.ruler && k.vacant === 0) {
    k.vacant = s.tick + MOURNING;
    endReign(s, k);
  }
  if (s.tick < k.vacant) return;
  const list = claimants(s, k);
  const [first, second] = list;
  if (!first) return;
  const { ruler } = k;
  // Nobody of the blood at home, but somebody who already wears a crown.
  const lord = ruler && !list.some(({ heir }) => heir) ? foreignHeir(s, k) : null;
  crown(s, k, first.i, ruler === null ? 'founder' : claimBy(lawOf(s, k), first), { reasons: first.reasons, second });
  if (lord) share(s, k, lord);
  else if (ruler && !divide(s, k, list)) dispute(s, k, list);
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

/** Whom, or what, a new ruler follows; everything that spoke for them; and who came close. */
interface Way {
  readonly after?: string;
  readonly reasons?: ReadonlyArray<Reason>;
  readonly second?: Claimant;
}

/** A new ruler takes the throne. */
export function crown(s: Sim, k: Kingdom, i: number, claim: ClaimKey, { after = k.ruler?.name ?? '', reasons = [], second }: Way = {}): void {
  const { pool } = s.animals;
  const seat = s.cities.get(k.capital);
  if (!seat) return;
  retire(s, k);
  const last = k.ruler;
  const p = s.folk.of(s, i);
  const old = k.reigns.at(-1);
  if (old && old.until < 0) old.until = s.tick;
  const other = second ? s.folk.of(s, second.i) : null;
  const why = { because: because(reasons), second: other?.name ?? '', secondId: other?.id ?? 0, lead: Math.round(second?.points ?? 0) };
  const { house } = s.houses.enthrone(s, k, p, { claim: CLAIMS.indexOf(claim), after, ...why });
  k.ruler = {
    handle: pool.handle(i), person: p.id, name: personName(s, i), female: (pool.flags[i] & FLAG.female) !== 0, traits: traitsOf(s, i),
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
  s.events.emit('ruler.crowned', last ? 2 : 1, { person: k.ruler.person, kingdom: k.id, realm: k.name, name: k.ruler.name, race: k.race, female: k.ruler.female ? 1 : 0, claim, after, house, line: old && old.house === house ? 1 : 0, first: s.houses.get(house)?.reigns.length === 1 ? 1 : 0, ...why }, x[i], y[i]);
}

/** Nobody sits on the throne from now on. */
export function endReign(s: Sim, k: Kingdom): void {
  const last = k.reigns.at(-1);
  if (last && last.until < 0) last.until = s.tick;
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
  endReign(s, k);
  s.effects.sound('knell', pool.x[i], pool.y[i]);
  s.events.emit('ruler.died', 2, {
    person: k.ruler.person, kingdom: k.id, realm: k.name, name: k.ruler.name, race: k.race, female: k.ruler.female ? 1 : 0, age: Math.floor(pool.age[i]), cause, years: Math.floor((s.tick - k.ruler.since) / TICKS_PER_YEAR), house: s.houses.on(k)?.id ?? 0,
  }, pool.x[i], pool.y[i]);
}

/** What the ruler of a kingdom adds to something, 0 while the throne is empty. */
export const swayOf = (k: Kingdom, effect: Parameters<typeof leaning>[1]): number => (k.ruler && k.vacant === 0 ? leaning(k.ruler.traits, effect) : 0);
