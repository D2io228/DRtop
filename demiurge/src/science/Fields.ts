import { ERAS, LORE, LORES, LORE_DEFS, JOBS, LEAN_LORES, LESSONS, LESSON_TILT, RACES, RACE_LEAN, RACE_LORES, SCIENCE, VALUES, type LoreKey, type JobKey } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { leanOf } from '../culture/Culture';
import type { Kingdom } from '../civ/Kingdoms';
import { pressing } from './Needs';

/** One discovery as a people remembers it. */
export interface Find {
  readonly field: number;
  readonly level: number;
  readonly tick: number;
  /** Number of the person who found it and what they were called, or the people it was learned from. */
  readonly who: number;
  readonly name: string;
  readonly from: string;
}

const MOST = ERAS.length - 1;
const JOB_WEIGHT = LORES.map((key) => JOBS.map((job: JobKey) => LORE_DEFS[key].jobs[job] ?? 0));
const TILT = LESSONS.map((lesson) => LORES.map((key) => 1 + (LESSON_TILT[lesson][key] ?? 0)));

/** What the discovery is called that opens a level of a field. */
export const findName = (field: number, level: number): string => LORE_DEFS[LORES[field]].finds[level - 1];

/** What has to be known in one field before its next level is within reach. */
export const costOf = (level: number): number => (level > MOST ? Infinity : ERAS[level].knowledge * SCIENCE.cost);

/** The age a people lives in: the latest one that enough of its fields have reached. */
export function eraOf(ages: Uint8Array): number {
  for (let era = MOST; era > 0; era--) {
    let n = 0;
    for (const level of ages) if (level >= era) n++;
    if (n >= SCIENCE.fields) return era;
  }
  return 0;
}

/** What a level in a field gives, as a factor above one. */
export const boon = (ages: Uint8Array, key: Exclude<keyof typeof SCIENCE.gives, 'medicine'>): number => 1 + ages[LORE[key]] * SCIENCE.gives[key];

/** What is left of an illness where people know something about medicine. */
export const relief = (ages: Uint8Array): number => 1 - ages[LORE.medicine] * SCIENCE.gives.medicine;

/** What the people of a kingdom think about, by field: a matter of their work, of what they care about, and of what presses. One on average. */
export function ponder(s: Sim, k: Kingdom): void {
  const out = k.mindful;
  let hands = 0;
  for (const c of k.cities) hands += c.adults;
  let sum = 0;
  for (let f = 0; f < LORES.length; f++) {
    let work = 0;
    for (const c of k.cities) for (let job = 1; job < JOBS.length; job++) if (JOB_WEIGHT[f][job] > 0) work += c.jobs[job] * JOB_WEIGHT[f][job];
    out[f] = LORE_DEFS[LORES[f]].base + (hands === 0 ? 0 : (work / hands) * SCIENCE.work);
    if (pressing(s, k, f)) out[f] *= SCIENCE.presses;
  }
  const culture = s.cultures.get(s.cities.get(k.capital)?.culture ?? 0);
  for (const value of VALUES) {
    const lean = leanOf(culture, value) * SCIENCE.lean;
    if (lean > 0) for (const key of LEAN_LORES[value]) out[LORE[key]] *= 1 + lean;
  }
  for (const key of RACE_LORES[RACES[k.race].key]) out[LORE[key]] *= RACE_LEAN;
  for (let f = 0; f < out.length; f++) sum += out[f] **= SCIENCE.focus;
  for (let f = 0; f < out.length; f++) out[f] *= LORES.length / sum;
}

/** What is learned goes where the thoughts of the people are. */
export function spread(k: Kingdom, lesson: number, amount: number): void {
  const tilt = TILT[lesson];
  let sum = 0;
  for (let f = 0; f < tilt.length; f++) sum += tilt[f] * k.mindful[f];
  const each = (amount * tilt.length) / sum;
  for (let f = 0; f < tilt.length; f++) k.fields[f] += each * tilt[f] * k.mindful[f];
}

/** Everything up to an age is known, whoever found it. */
export function lift(ages: Uint8Array, fields: Float32Array, era: number): void {
  for (let f = 0; f < ages.length; f++) {
    ages[f] = Math.max(ages[f], era);
    fields[f] = Math.max(fields[f], era === 0 ? 0 : costOf(era));
  }
}

export const fieldKey = (field: number): LoreKey => LORES[field];
