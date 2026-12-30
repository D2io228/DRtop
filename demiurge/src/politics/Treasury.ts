import { ORGANS, ORGAN, ESTATE, JOB, KNOB, MARKET, OFFICE, TREASURY } from '../engine/config';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import type { Sim } from '../engine/Sim';
import type { Family } from '../family/Families';
import { slotOf } from '../folk/Person';
import { leansTo } from '../mind/Temper';
import { handOf } from './Bodies';
import { borrowFor, owedBy, settleCrown } from './CrownDebts';
import { bodyOf, lawIn, type State } from './State';

const clamp = (n: number, low: number, high: number): number => Math.max(low, Math.min(high, n));

/** Share of what is owed that people hide from the state: the heavier the taxes, the more. */
export function hides(st: State): number {
  const [from, each] = TREASURY.smuggle;
  const watch = (bodyOf(st, ORGAN.taxmen)?.seats.length ?? 0) * OFFICE.taxmen;
  return clamp((st.rate - from) * each, 0, 0.6) * (1 - watch) * (lawIn(st, 'tax') === 'kind' ? 0.4 : 1);
}

/** What a family owes for a time: by heads, by money, or by houses, as the law says. */
export function owes(s: Sim, f: Family, c: City, mouths: number, years: number): number {
  const spare = Math.max(0, f.purse - mouths * MARKET.norm * c.level * 0.5);
  const st = s.states.of(c.realm);
  if (!st) return spare * MARKET.dues * years;
  const law = lawIn(st, 'tax');
  const rate = st.rate * c.level * years;
  const sum = law === 'kind' ? mouths * TREASURY.kind * rate
    : law === 'land' ? f.estate.length * TREASURY.land * rate + spare * TREASURY.purse * 0.3 * st.rate * years
    : spare * TREASURY.purse * (law === 'trade' ? 0.5 : 1) * st.rate * years;
  return Math.min(f.purse * 0.4, sum * (1 - hides(st)));
}

/** What a trader brings home is worth something to the state as well. Those who can go around the toll do. */
export function toll(s: Sim, c: City, worth: number): void {
  const st = s.states.of(c.realm);
  if (!st || worth <= 0) return;
  const sum = Math.min(c.coffer * 0.5, worth * c.knobs[KNOB.toll] * st.rate * (1 - hides(st)));
  c.coffer -= sum;
  st.chest += sum;
  st.got += sum;
}

/** The part of all taxes that belongs to the state travels to the capital. */
function collect(s: Sim, k: Kingdom, st: State): void {
  const seat = s.cities.get(k.capital);
  const keeper = s.folk.get(bodyOf(st, ORGAN.treasury)?.seats[0] ?? 0);
  const skill = keeper ? 1 + OFFICE.treasurer * (0.5 + leansTo(keeper, 'intellect') - Math.max(0, leansTo(keeper, 'greed'))) : 1;
  for (const c of k.cities) {
    const far = seat ? Math.hypot(c.x - seat.x, c.y - seat.y) * TREASURY.lost : 0;
    const share = c.held === 0 ? Math.min(0.9, TREASURY.share * st.knobs[KNOB.reach] * skill) * Math.max(0.2, 1 - far) : 0;
    const sum = Math.min(c.coffer, c.taxed * share);
    c.coffer -= sum;
    c.taxed = 0;
    st.chest += sum;
    st.got += sum;
  }
}

/** What the state owes in a year: soldiers, offices, the court, schools. */
export function billOf(k: Kingdom, st: State): { soldiers: number; offices: number; court: number; schools: number } {
  let [soldiers, scholars] = [0, 0];
  for (const c of k.cities) {
    soldiers += c.jobs[JOB.soldier] * c.level;
    scholars += c.jobs[JOB.scholar] * c.level;
  }
  const seats = st.bodies.reduce((n, b) => n + (b.kind >= ORGANS.indexOf('treasury') ? b.seats.length : 0), 0);
  const level = k.cities[0]?.level ?? 1;
  const schooling = lawIn(st, 'schooling');
  return {
    soldiers: soldiers * TREASURY.soldier * (lawIn(st, 'service') === 'professionals' ? 1 : 0.3),
    offices: seats * TREASURY.official * level,
    court: TREASURY.court * level * Math.min(1, k.people / 120),
    schools: scholars * TREASURY.scholar * (schooling === 'state' ? 1 : schooling === 'town' ? 0.3 : 0),
  };
}

const familyOf = (s: Sim, id: number): Family | null => {
  const p = s.folk.get(id);
  return p && slotOf(s, p) >= 0 ? s.families.of(p) : null;
};

/** Money goes back to the towns and to those who serve; nothing is lost. */
function pay(s: Sim, k: Kingdom, st: State, years: number): void {
  const bill = billOf(k, st);
  const sum = (bill.soldiers + bill.offices + bill.court + bill.schools) * years;
  if (st.chest < sum) borrowFor(s, k, st, sum - st.chest);
  const share = sum <= 0 ? 1 : clamp(st.chest / sum, 0, 1);
  st.unpaid += (1 - share - st.unpaid) * 0.5;
  st.chest -= sum * share;
  st.gave += sum * share;
  const men = k.cities.reduce((n, c) => n + c.jobs[JOB.soldier], 0);
  const minds = k.cities.reduce((n, c) => n + c.jobs[JOB.scholar], 0);
  const seat = s.cities.get(k.capital);
  for (const c of k.cities) {
    if (men > 0) c.coffer += (c.jobs[JOB.soldier] / men) * bill.soldiers * years * share;
    if (minds > 0) c.coffer += (c.jobs[JOB.scholar] / minds) * bill.schools * years * share;
  }
  if (men === 0 && seat) seat.coffer += bill.soldiers * years * share;
  const offices = st.bodies.filter((b) => b.kind >= ORGAN.treasury).flatMap((b) => b.seats);
  for (const id of offices) give(familyOf(s, id), seat, (bill.offices / offices.length) * years * share);
  // Half of what a court costs is the ruler's own; the rest feeds the town around it.
  give(familyOf(s, k.ruler?.person ?? 0), seat, bill.court * years * share * 0.5);
  if (seat) seat.coffer += bill.court * years * share * 0.5;
}

function give(f: Family | null, seat: City | null, sum: number): void {
  if (f) f.purse += sum;
  else if (seat) seat.coffer += sum;
}

/** A chest that is more than full opens for the town that has least. */
function aid(k: Kingdom, st: State): City | null {
  const spare = st.chest - st.spent * TREASURY.reserve * 2;
  if (spare <= 30 || k.cities.length === 0) return null;
  let poorest = k.cities[0];
  const has = (c: City): number => (c.coffer + c.wealth) / Math.max(1, c.members.length * c.level);
  for (const c of k.cities) if (c.held === 0 && has(c) < has(poorest)) poorest = c;
  const sum = spare * TREASURY.aid;
  st.chest -= sum;
  st.gave += sum;
  poorest.coffer += sum;
  return poorest;
}

/** What drives the rate up or down, as a wish per year. */
export function weighRate(s: Sim, k: Kingdom, st: State): ReadonlyArray<{ key: 'chest' | 'debts' | 'greed' | 'mercy' | 'war' | 'anger' | 'habit'; points: number }> {
  const p = s.folk.get(k.ruler?.person ?? 0);
  const years = st.spent > 0 ? st.chest / st.spent : 1;
  return ([
    { key: 'chest', points: clamp(1 - years / TREASURY.reserve, -0.8, 1) * 0.6 },
    { key: 'debts', points: Math.min(0.5, (owedBy(st) / Math.max(1, st.spent)) * 0.4) },
    { key: 'greed', points: p ? leansTo(p, 'greed') * 0.8 : 0 },
    { key: 'mercy', points: p ? -leansTo(p, 'empathy') * 0.6 : 0 },
    { key: 'war', points: s.diplomacy.wars(k.id) > 0 ? 0.3 : 0 },
    { key: 'anger', points: Math.min(0, st.mood[ESTATE.commons] + 10) * 0.012 },
    { key: 'habit', points: (1 - st.rate) * 0.5 },
  ] as const).filter(({ points }) => Math.abs(points) >= 0.02);
}

/** Taxes in, pay out, and a look at whether that is enough. Returns the town that was helped. */
export function keepBooks(s: Sim, k: Kingdom, st: State, years: number): City | null {
  collect(s, k, st);
  settleCrown(s, k, st, years);
  pay(s, k, st, years);
  const helped = aid(k, st);
  st.income += (st.got / years - st.income) * 0.5;
  st.spent += (st.gave / years - st.spent) * 0.5;
  st.hidden = hides(st);
  st.got = 0;
  st.gave = 0;
  const wish = weighRate(s, k, st).reduce((sum, { points }) => sum + points, 0);
  st.rate = clamp(st.rate + clamp(wish, -1, 1) * TREASURY.pace * years, TREASURY.rate[0], TREASURY.rate[1]);
  return helped;
}

/** What officials add to the laws: a good treasurer, tax men, judges. */
export function adjust(s: Sim, st: State): void {
  const courts = bodyOf(st, ORGAN.courts);
  if (!courts) return;
  const skill = courts.seats.reduce((sum, id) => sum + skillOf(s, id), 0) / Math.max(1, courts.seats.length);
  st.knobs[KNOB.crime] *= 1 - OFFICE.judge * (0.6 + skill * 0.4);
}

const skillOf = (s: Sim, id: number): number => {
  const p = s.folk.get(id);
  return p ? handOf(p) : 0;
};
