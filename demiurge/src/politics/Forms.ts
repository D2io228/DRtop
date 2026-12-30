import { ESTATE, FORM_DEFS, FORMS, LAW, LORE, POLITICS, TICKS_PER_YEAR, type FormKey, type ValueKey } from '../engine/config';
import type { Kingdom } from '../civ/Kingdoms';
import type { Sim } from '../engine/Sim';
import { leanOf } from '../culture/Culture';
import { sumOf, type Reason } from '../realm/Opinions';
import { customOf } from '../realm/Succession';
import { authorityOf, settled } from './Standing';
import { formOf, lawIn, type State } from './State';

export type FormReason =
  | 'small' | 'large' | 'towns' | 'oneTown' | 'far' | 'era' | 'hand' | 'weak' | 'nobles' | 'merchants' | 'clergy' | 'army' | 'commons' | 'crown' | 'blood' | 'choice'
  | 'martial' | 'mercantile' | 'spiritual' | 'alone' | 'strangers' | 'free' | 'middle' | 'reach' | 'routes' | 'land' | 'habit' | 'late';

/** What is looked at to tell which form suits a state. */
export interface Facts {
  readonly people: number;
  readonly towns: number;
  readonly era: number;
  /** Mean distance of its people from the capital, in tiles; share of them that belongs to another people or culture. */
  readonly far: number;
  readonly strangers: number;
  readonly hand: number;
  readonly routes: number;
  readonly blood: boolean;
  readonly power: Float32Array;
  readonly lean: (value: ValueKey) => number;
  readonly law: (topic: Parameters<typeof lawIn>[1]) => string;
}

export function factsOf(s: Sim, k: Kingdom, st: State): Facts {
  const seat = s.cities.get(k.capital);
  const customs = s.cultures.of(s, k.id);
  let [far, strangers, routes] = [0, 0, 0];
  for (const c of k.cities) {
    if (seat) far += Math.hypot(c.x - seat.x, c.y - seat.y) * c.members.length;
    if (c.race !== k.race || s.cultures.get(c.culture) !== customs) strangers += c.members.length;
    if (s.trade.hands(s, c) > 0) routes++;
  }
  const people = Math.max(1, k.people);
  return {
    people: k.people, towns: k.cities.length, era: k.ages[LORE.government], far: far / people, strangers: strangers / people, hand: authorityOf(s, k, st), routes,
    blood: LAW[customOf(s, k)].blood !== 'none', power: st.power, lean: (value) => leanOf(customs, value), law: (topic) => lawIn(st, topic),
  };
}

/** 0 below `from`, 1 above `to`. */
const ramp = (n: number, from: number, to: number): number => Math.max(0, Math.min(1, (n - from) / (to - from)));

type Fit = (f: Facts, share: (key: keyof typeof ESTATE) => number) => ReadonlyArray<readonly [FormReason, number]>;

/** Why each form would suit a state, in points. */
const FITS: Record<FormKey, Fit> = {
  clans: (f) => [['small', 34 - ramp(f.people, 25, 80) * 40], ['towns', -Math.max(0, f.towns - 1) * 12], ['era', -f.era * 8], ['alone', f.lean('isolationist') * 8]],
  tribes: (f, share) => [['towns', f.towns > 1 ? 24 - Math.max(0, f.towns - 4) * 6 : -20], ['small', 10 - ramp(f.people, 70, 220) * 26], ['era', 6 - f.era * 8], ['weak', (0.5 - f.hand) * 20], ['nobles', share('nobles') * 12]],
  chiefdom: (f) => [['hand', (f.hand - 0.35) * 50], ['small', 14 - ramp(f.people, 100, 260) * 26], ['martial', f.lean('martial') * 14], ['era', 8 - f.era * 8], ['choice', f.blood ? 0 : 5]],
  cityState: (f, share) => [['oneTown', f.towns === 1 ? 24 : 6 - f.towns * 9], ['large', ramp(f.people, 60, 160) * 16], ['merchants', share('merchants') * 50], ['commons', share('commons') * 14], ['routes', Math.min(2, f.routes) * 5], ['hand', (0.4 - f.hand) * 24], ['mercantile', f.lean('mercantile') * 10]],
  hereditary: (f, share) => [['blood', f.blood ? 16 : -24], ['towns', Math.min(3, f.towns - 1) * 5], ['crown', share('crown') * 24], ['hand', (f.hand - 0.3) * 16], ['era', f.era >= 1 ? 6 : -20], ['small', -(1 - ramp(f.people, 30, 110)) * 24], ['late', -Math.max(0, f.era - 2) * 5]],
  elective: (f, share) => [['choice', f.blood ? -16 : 20], ['towns', Math.min(3, f.towns - 1) * 4], ['nobles', Math.min(0.3, share('nobles')) * 44], ['weak', (0.5 - f.hand) * 26], ['era', f.era >= 1 ? 3 : -20]],
  feudal: (f, share) => [['nobles', (share('nobles') - 0.12) * 80], ['towns', Math.min(5, f.towns - 2) * 5], ['far', ramp(f.far, 14, 45) * 12], ['land', f.law('land') === 'common' ? -8 : 6], ['free', f.law('labor') === 'serfdom' ? 10 : 0], ['reach', f.law('power') === 'regional' ? 10 : f.law('power') === 'central' ? -12 : 2], ['weak', (0.5 - f.hand) * 18], ['late', -Math.max(0, f.era - 3) * 12]],
  aristocracy: (f, share) => [['nobles', (share('nobles') - 0.2) * 90], ['crown', -share('crown') * 40], ['weak', (0.45 - f.hand) * 60], ['choice', f.blood ? -4 : 10], ['large', ramp(f.people, 80, 200) * 6]],
  merchantRepublic: (f, share) => [['merchants', (share('merchants') - 0.12) * 130], ['routes', Math.min(4, f.routes) * 5], ['mercantile', f.lean('mercantile') * 18], ['crown', -share('crown') * 30], ['weak', (0.45 - f.hand) * 34], ['towns', -Math.max(0, f.towns - 5) * 4]],
  theocracy: (f, share) => [['clergy', (share('clergy') - 0.1) * 130], ['spiritual', f.lean('spiritual') * 30], ['weak', (0.45 - f.hand) * 16], ['free', f.law('faith') === 'free' ? -10 : 8]],
  empire: (f) => [['towns', Math.min(8, f.towns - 6) * 6], ['large', ramp(f.people, 220, 600) * 20], ['strangers', ramp(f.strangers, 0.05, 0.4) * 22], ['hand', (f.hand - 0.3) * 30], ['martial', f.lean('martial') * 10]],
  estates: (f, share) => [['middle', (share('merchants') + share('commons') - 0.3) * 60], ['towns', Math.min(4, f.towns - 2) * 5], ['blood', f.blood ? 6 : -4], ['reach', f.law('justice') === 'written' ? 8 : 0], ['large', ramp(f.people, 150, 400) * 10], ['hand', (0.55 - f.hand) * 14]],
  absolute: (f, share) => [['hand', (f.hand - 0.5) * 80], ['crown', (share('crown') - 0.2) * 60], ['reach', f.law('power') === 'central' ? 14 : -10], ['army', f.law('service') === 'professionals' ? 12 : -4], ['nobles', -share('nobles') * 26], ['large', ramp(f.people, 200, 500) * 8], ['small', -(1 - ramp(f.people, 60, 220)) * 22], ['blood', f.blood ? 6 : -10]],
  confederation: (f, share) => [['reach', f.law('power') === 'autonomous' ? 12 : -12], ['weak', (0.4 - f.hand) * 50], ['towns', f.towns >= 3 ? Math.min(6, f.towns) * 3 : -30], ['strangers', ramp(f.strangers, 0.05, 0.5) * 12], ['far', ramp(f.far, 20, 60) * 10], ['alone', f.lean('isolationist') * 10], ['crown', -share('crown') * 20]],
};

/** Everything that speaks for and against a form. */
export function weighForm(f: Facts, form: number, now: number): Array<Reason<FormReason>> {
  const list = FITS[FORMS[form].key](f, (key) => f.power[ESTATE[key]]).map(([key, points]) => ({ key, points }));
  if (form === now) list.push({ key: 'habit', points: POLITICS.lead });
  const lacks = FORM_DEFS[form].era - f.era;
  if (lacks > 0) list.push({ key: 'era', points: -lacks * 40 });
  return list.filter(({ points }) => Math.abs(points) >= 0.5);
}

/** The form that suits a state best, and by how much it leads. */
export function bestForm(f: Facts, now: number): { form: number; lead: number } {
  let [form, most] = [now, -Infinity];
  const here = sumOf(weighForm(f, now, now));
  for (let n = 0; n < FORMS.length; n++) {
    const points = n === now ? here : sumOf(weighForm(f, n, now));
    if (points > most) [form, most] = [n, points];
  }
  return { form, lead: most - here };
}

/** What the first people of a kingdom take for granted. */
export const firstForm = (f: Facts): number => bestForm(f, 0).form;

/** Lets a better form grow until its time has come. Returns the new one, or -1. */
export function ripen(s: Sim, f: Facts, st: State, years: number): number {
  const { form, lead } = bestForm(f, st.form);
  if (form === st.form || !settled(s, st)) {
    st.next = form === st.form ? -1 : form;
    st.ripe = Math.max(0, st.ripe - years);
    return -1;
  }
  st.next = form;
  // The clearer it is, the sooner it comes; and a ruler with a firm hand holds up what takes power from them.
  const against = FORM_DEFS[form].say[0] < formOf(st).say[0] ? f.hand : 0;
  st.ripe += years * Math.min(2, 0.6 + lead / 25) * (1 - against);
  return st.ripe >= POLITICS.ripe ? form : -1;
}

/** How it came: given by a ruler, taken by them, or wrung from them. */
export function howOf(st: State, form: number, hand: number): 'seized' | 'granted' | 'forced' | 'grown' {
  const more = FORM_DEFS[form].say[0] - formOf(st).say[0];
  if (more > 0.12) return 'seized';
  if (more < -0.12) return hand > 0.45 ? 'granted' : 'forced';
  return 'grown';
}

export function changeForm(s: Sim, st: State, form: number, how: string): void {
  st.past.push({ form: st.form, from: st.since, to: s.tick, how });
  st.form = form;
  st.since = s.tick;
  st.term = s.tick;
  st.next = -1;
  st.ripe = 0;
}

export const yearsIn = (s: Sim, st: State): number => (s.tick - st.since) / TICKS_PER_YEAR;
