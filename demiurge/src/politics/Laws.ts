import { CHOICES, ESTATE, ESTATES, LORE, ORGAN, POLITICS, RELATION, STATUTE, STATUTES, TEMPERS, TICKS_PER_YEAR, VALUES, type EstateKey } from '../engine/config';
import type { Kingdom } from '../civ/Kingdoms';
import type { Sim } from '../engine/Sim';
import { leansTo } from '../mind/Temper';
import { sumOf, type Reason } from '../realm/Opinions';
import { bodyOf, formOf, remember, tune, type State, type Vote } from './State';
import type { Facts } from './Forms';
import { estateOf } from './Estates';

export type LawReason = EstateKey | 'chest' | 'war' | 'peace' | 'strangers' | 'custom' | 'trust' | 'ruler';

/** How much the voice of an estate counts: half by the form of rule, half by its real weight. Those who are angry are louder. */
export const weightOf = (st: State, e: number): number => (formOf(st).say[e] * 0.5 + st.power[e] * 0.5) * (e === ESTATE.crown ? 1 : Math.max(0.6, Math.min(2, 1 - st.mood[e] / 45)));

/** Everything that speaks for and against a choice of a law. */
export function weighLaw(s: Sim, k: Kingdom, st: State, f: Facts, topic: number, choice: number): Array<Reason<LawReason>> {
  const list: Array<Reason<LawReason>> = [];
  const add = (key: LawReason, points: number): void => {
    if (Math.abs(points) >= 0.04) list.push({ key, points });
  };
  const { key, likes, does, suits, calls } = CHOICES[topic][choice];
  const ruler = s.folk.get(k.ruler?.person ?? 0);
  const { law } = POLITICS;
  for (let e = 0; e < likes.length; e++) add(ESTATES[e], likes[e] * weightOf(st, e) * 1.6);
  const poor = st.chest < Math.max(20, st.spent) ? 1 : 0;
  add('chest', poor * (((does?.reach ?? 1) - 1) * 2.4 + (does?.toll ?? 0) * Math.min(3, f.routes) * 3));
  const wars = s.diplomacy.wars(k.id);
  if (STATUTES[topic].key === 'service') add(wars > 0 ? 'war' : 'peace', key === 'draft' ? (wars > 0 ? 1.2 : -0.3) : 0);
  if (STATUTES[topic].key === 'faith') add('strangers', f.strangers * (key === 'free' ? 2 : -1.5));
  if (STATUTES[topic].key === 'power') add('trust', key === 'central' ? (f.hand - 0.45) * 3 : key === 'autonomous' && f.far > 30 ? 0.7 : 0);
  let [custom, call] = [0, 0];
  for (const value of VALUES) custom += (suits?.[value] ?? 0) * f.lean(value);
  for (const trait of TEMPERS) if (calls?.[trait] !== undefined && ruler) call += calls[trait] * leansTo(ruler, trait);
  add('custom', custom * law.suits);
  // The more a ruler has to say, the more it matters who they are.
  add('ruler', call * law.calls * (0.3 + formOf(st).say[ESTATE.crown]));
  return list;
}

/** The change of law that is wanted most, or null. */
export function wanted(s: Sim, k: Kingdom, st: State, f: Facts): { topic: number; choice: number; lead: number } | null {
  let best: { topic: number; choice: number; lead: number } | null = null;
  for (let topic = 0; topic < CHOICES.length; topic++) {
    const now = sumOf(weighLaw(s, k, st, f, topic, st.laws[topic]));
    for (let choice = 0; choice < CHOICES[topic].length; choice++) {
      if (choice === st.laws[topic] || (CHOICES[topic][choice].era ?? 0) > k.ages[LORE.government]) continue;
      // A law that has only just been made is left alone for a while.
      const fresh = Math.max(0, 1 - (s.tick - st.passed[topic]) / (POLITICS.settled * 2 * TICKS_PER_YEAR)) * 1.5;
      const lead = sumOf(weighLaw(s, k, st, f, topic, choice)) - now - fresh;
      if (lead >= POLITICS.law.lead && (!best || lead > best.lead)) best = { topic, choice, lead };
    }
  }
  return best;
}

/** Lets those who sit together vote. `likes` = what each estate thinks of it; `wish` = what the ruler wants, -1..1. */
export function poll(s: Sim, st: State, likes: ArrayLike<number>, wish: number): { yes: number; no: number } {
  const seats = bodyOf(st, ORGAN[formOf(st).body])?.seats ?? [];
  let [yes, no] = [0, 0];
  const ruler = s.folk.get(s.kingdoms.get(st.id)?.ruler?.person ?? 0);
  for (const id of seats) {
    const p = s.folk.get(id);
    if (!p || p === ruler) continue;
    const tie = ruler ? p.ties.find((one) => one.with === ruler.id) : undefined;
    const bond = tie ? tie.warmth / 100 : 0;
    const view = likes[estateOf(s, id)] + wish * (0.4 + leansTo(p, 'loyalty') * 1.5 + bond * 1.5) - leansTo(p, 'tradition') * 0.6;
    if (view > 0) yes++;
    else no++;
  }
  return { yes, no };
}

/** Brings a law before those who have a say. Returns how it went. */
export function propose(s: Sim, st: State, f: Facts, topic: number, choice: number): Vote {
  const { likes } = CHOICES[topic][choice];
  const old = CHOICES[topic][st.laws[topic]].likes;
  const gain = likes.map((n, e) => n - old[e]);
  const wish = Math.max(-1, Math.min(1, gain[ESTATE.crown] / 2));
  const { yes, no } = poll(s, st, gain, wish);
  const alone = yes + no === 0;
  const agreed = !alone && yes > no;
  const decree = !agreed && (alone || (gain[ESTATE.crown] > 0 && f.hand >= POLITICS.law.decree));
  const vote: Vote = { tick: s.tick, topic, choice, war: '', yes, no, passed: agreed || decree, decree };
  st.asked = s.tick;
  remember(st, vote);
  if (vote.passed) enact(s, st, topic, choice);
  // Those who were not listened to do not forget it.
  if (decree && !alone) for (let e = 1; e < gain.length; e++) if (gain[e] < 0) st.mood[e] += gain[e] * 4;
  return vote;
}

export function enact(s: Sim, st: State, topic: number, choice: number): void {
  st.laws[topic] = choice;
  st.passed[topic] = s.tick;
  tune(st);
}

/** What each estate thinks of a war against somebody. */
export function warLikes(s: Sim, k: Kingdom, o: Kingdom, st: State): Float32Array {
  const likes = new Float32Array(ESTATES.length);
  const trades = k.cities.some((c) => s.trade.list.some((r) => (r.a === c.id && o.cities.some((t) => t.id === r.b)) || (r.b === c.id && o.cities.some((t) => t.id === r.a))));
  const other = s.faiths.of(s, k.id) !== s.faiths.of(s, o.id);
  const tired = k.weary / 30;
  likes[ESTATE.crown] = 1;
  likes[ESTATE.nobles] = 0.5 + st.mood[ESTATE.nobles] / 40 - tired;
  likes[ESTATE.army] = 1.4 + st.mood[ESTATE.army] / 60 - st.unpaid * 2;
  likes[ESTATE.clergy] = (other ? 0.6 : -0.6) - tired * 0.5;
  likes[ESTATE.merchants] = (trades ? -2 : -0.2) - (st.chest < st.spent ? 1 : 0) + st.mood[ESTATE.merchants] / 80;
  likes[ESTATE.commons] = st.mood[ESTATE.commons] / 50 - tired * 1.5;
  return likes;
}

/** Points for and against a war from everybody whose voice counts, beside the ruler. */
export function warVoice(s: Sim, k: Kingdom, o: Kingdom): number {
  const st = s.states.of(k.id);
  if (!st) return 0;
  const likes = warLikes(s, k, o, st);
  let sum = 0;
  for (let e = 1; e < likes.length; e++) sum += likes[e] * weightOf(st, e);
  return sum * 10;
}

/** A ruler asks for a war: nobles for their men, merchants for their money. Without them only a firm hand gets it. */
export function askForWar(s: Sim, k: Kingdom, o: Kingdom, hand: number): Vote | null {
  const st = s.states.of(k.id);
  if (!st || s.diplomacy.relation(k.id, o.id) === RELATION.war) return null;
  const likes = warLikes(s, k, o, st);
  const { yes, no } = poll(s, st, likes, 0.8);
  const agreed = yes + no === 0 || yes > no;
  const decree = !agreed && hand >= POLITICS.law.decree;
  const vote: Vote = { tick: s.tick, topic: -1, choice: 0, war: o.name, yes, no, passed: agreed || decree, decree };
  remember(st, vote);
  if (decree) for (let e = 1; e < likes.length; e++) if (likes[e] < 0) st.mood[e] += Math.max(-2, likes[e]) * 5;
  return vote;
}

/** Does the law of a state name one heir, or all of them? '' = as the people are used to. */
export function heirsBy(s: Sim, realm: number): 'equal' | 'single' | '' {
  const st = s.states.of(realm);
  const key = st ? CHOICES[STATUTE.heirs][st.laws[STATUTE.heirs]].key : 'custom';
  return key === 'equal' || key === 'single' ? key : '';
}

