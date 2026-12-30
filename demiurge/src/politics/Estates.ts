import { CHOICES, CLASS_DEFS, CROWN_DEBT, ESTATE, ESTATES, ESTATE_OF, FORM_DEFS, JOB, POLITICS, STATUTES, TICKS_PER_YEAR, type EstateKey } from '../engine/config';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import type { Sim } from '../engine/Sim';
import { lives } from '../folk/Person';
import { leaning } from '../realm/Character';
import { sumOf, type Reason } from '../realm/Opinions';
import { shameOf } from './CrownDebts';
import type { State } from './State';

export type MoodKey = `law.${string}` | 'tax' | 'voice' | 'heard' | 'hunger' | 'poor' | 'weary' | 'faith' | 'ruler' | 'plenty' | 'unpaid' | 'broke';

const ESTATE_AT: readonly number[] = CLASS_DEFS.map(({ key }) => ESTATE[ESTATE_OF[key]]);
const heads = new Float32Array(ESTATES.length);
const poor = new Float32Array(ESTATES.length);

/** Whose will weighs how much: by their number and honor, by what they own, by the swords, and by the crown itself. */
export function weighPower(s: Sim, k: Kingdom, st: State): void {
  const { power: by } = POLITICS;
  heads.fill(0);
  poor.fill(0);
  let [wealth, people] = [0, 0];
  const purse = new Float32Array(ESTATES.length);
  for (const c of k.cities) {
    for (const f of s.families.living(c.id)) {
      const e = ESTATE_AT[f.rank];
      heads[e] += f.members.length * (0.15 + f.honor) * by.honor;
      poor[e] += f.poor * f.members.length;
      purse[e] += f.purse;
      wealth += f.purse;
      people += f.members.length;
    }
  }
  const { power } = st;
  let all = 0;
  const lead = k.ruler && k.vacant === 0 ? by.crown + Math.min(20, (s.tick - k.ruler.since) / TICKS_PER_YEAR) * by.reign : 0;
  for (let e = 0; e < power.length; e++) {
    const swords = e === ESTATE.army ? k.cities.reduce((n, c) => n + c.jobs[JOB.soldier], 0) * by.soldier : 0;
    // A crown weighs the more the larger the land is that obeys it.
    const crown = e === ESTATE.crown ? lead * Math.sqrt(Math.max(1, people) / 100) : 0;
    power[e] = heads[e] + (wealth > 0 ? (purse[e] / wealth) * Math.min(by.wealth, people * 0.5) : 0) + swords + crown;
    all += power[e];
  }
  for (let e = 0; e < power.length; e++) power[e] = all > 0 ? power[e] / all : e === 0 ? 1 : 0;
}

/** How many of them go hungry, by the town that is worst off. */
const hungry = (k: Kingdom): number => k.cities.reduce((n, c) => n + (c.famine ? c.members.length : 0), 0) / Math.max(1, k.people);

/** What an estate thinks of the way it is ruled. */
export function weighMood(s: Sim, k: Kingdom, st: State, e: number): Array<Reason<MoodKey>> {
  const { mood } = POLITICS;
  const list: Array<Reason<MoodKey>> = [];
  const add = (key: MoodKey, points: number): void => {
    if (Math.abs(points) >= 0.5) list.push({ key, points });
  };
  for (let topic = 0; topic < CHOICES.length; topic++) add(`law.${STATUTES[topic].key}.${CHOICES[topic][st.laws[topic]].key}`, CHOICES[topic][st.laws[topic]].likes[e] * mood.law);
  const key: EstateKey = ESTATES[e];
  const pays = key === 'commons' || key === 'merchants' ? 1 : key === 'nobles' ? 0.6 : key === 'crown' ? 0 : 0.3;
  add('tax', (st.rate - 1) * mood.tax * pays);
  // Whoever is stronger than their voice wants to be heard; whoever has more to say than that is content.
  const lacks = st.power[e] - FORM_DEFS[st.form].say[e];
  if (key !== 'crown') add(lacks > 0 ? 'voice' : 'heard', -lacks * mood.voice * (lacks > 0 ? 1 : 0.4));
  if (key === 'commons' || key === 'army') add('hunger', hungry(k) * mood.hunger);
  if (key === 'commons') add('poor', (heads[e] > 0 ? Math.min(1, poor[e] / Math.max(1, k.people)) : 0) * mood.poor);
  if (key !== 'army') add('weary', k.weary * mood.weary);
  if (key === 'army' || key === 'crown') add('unpaid', st.unpaid * mood.unpaid);
  if (key === 'merchants' || key === 'nobles') add('broke', -shameOf(s, st) * CROWN_DEBT.anger[key]);
  if (key === 'clergy') {
    const [altar, seat] = [s.faiths.of(s, k.id), s.cities.get(k.capital)];
    if (altar && seat) add('faith', seat.faith === altar.id ? mood.faith : -mood.faith);
  }
  if (k.ruler && k.vacant === 0) add('ruler', leaning(k.ruler.traits, 'rule') * mood.charm + leaning(k.ruler.traits, 'charm') * mood.charm * 0.5);
  if (key === 'merchants') add('plenty', Math.min(1, k.cities.reduce((n, c) => n + (s.trade.hands(s, c) > 0 ? 1 : 0), 0) / Math.max(1, k.cities.length)) * mood.plenty);
  return list;
}

export function settleMoods(s: Sim, k: Kingdom, st: State, years: number): void {
  for (let e = 0; e < ESTATES.length; e++) {
    const aim = Math.max(-100, Math.min(100, sumOf(weighMood(s, k, st, e))));
    st.mood[e] += (aim - st.mood[e]) * Math.min(1, POLITICS.mood.pace * years);
  }
}

/** What the people of one town think of their state: every family by its estate. */
export function moodIn(s: Sim, c: City, st: State): number {
  let [sum, n] = [0, 0];
  for (const f of s.families.living(c.id)) {
    sum += st.mood[ESTATE_AT[f.rank]] * f.members.length;
    n += f.members.length;
  }
  return n === 0 ? 0 : sum / n;
}

/** The estate somebody speaks for. */
export function estateOf(s: Sim, id: number): number {
  const p = s.folk.get(id);
  const f = p && lives(p) ? s.families.of(p) : null;
  return f ? ESTATE_AT[f.rank] : ESTATE_AT[CLASS_DEFS.findIndex(({ key }) => key === 'peasants')];
}

