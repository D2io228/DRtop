import { ADULT, BUILDING, JOB, LEARNING, LORE, PRINT, TICKS_PER_YEAR } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { lawIn } from '../politics/State';
import { STAND } from '../world/Building';

const PART = LEARNING.every / TICKS_PER_YEAR;
/** Trades in which nobody gets far without letters. */
const WRITERS: ReadonlySet<number> = new Set([JOB.scholar, JOB.priest, JOB.official, JOB.banker, JOB.trader, JOB.ruler]);

/** How many children a town can teach, beside those who learn at home. */
export function desksOf(s: Sim, c: City): number {
  const state = s.states.of(c.realm);
  const law = state ? lawIn(state, 'schooling') : 'family';
  let desks = 0;
  for (const b of c.buildings) {
    if (b.stand !== STAND.whole) continue;
    if (b.type === BUILDING.school) desks += b.people * LEARNING.desks;
    else if (b.type === BUILDING.monastery) desks += b.people > 0 ? LEARNING.abbey : 0;
    else if (law === 'religious' && b.type === BUILDING.temple) desks += b.people > 0 ? LEARNING.temple : 0;
  }
  return desks;
}

/** Share of the grown people of a realm who can read. */
export function lettersOf(k: Kingdom): number {
  let [sum, people] = [0, 0];
  for (const c of k.cities) {
    sum += c.letters * c.members.length;
    people += c.members.length;
  }
  return people > 0 ? sum / people : 0;
}

/** What reading makes of the way a realm learns. */
export const readingOf = (k: Kingdom): number => LEARNING.wit[0] + LEARNING.wit[1] * lettersOf(k);

/** What an hour of study is worth in a house of a kind, with the books of the town at hand. */
export function studyAt(c: City, type: number): number {
  const { study, library } = LEARNING;
  const worth = type === BUILDING.school ? study.school : type === BUILDING.academy ? study.academy : type === BUILDING.university ? study.university : type === BUILDING.monastery ? study.monastery : study.temple;
  return worth * (c.buildings.some((b) => b.type === BUILDING.library && b.stand === STAND.whole) ? 1 + library : 1);
}

/** Who learns to read: at home, at school, or because their work asks for it. */
export class Schools implements System {
  readonly id = 'schools';
  readonly every = LEARNING.every;

  init(): void {}

  tick(s: Sim): void {
    for (const c of s.cities.list) this.teach(s, c);
  }

  private teach(s: Sim, c: City): void {
    if (c.ages[LORE.philosophy] < LEARNING.era) return;
    const { pool } = s.animals;
    const { rng } = s;
    const adult = ADULT[c.race];
    const [from, to] = [LEARNING.ages[0], adult * LEARNING.ages[1]];
    let [kids, grown, readers] = [0, 0, 0];
    for (const i of c.members) if (pool.age[i] >= from && pool.age[i] < to && !s.folk.of(s, i).letters) kids++;
    const seat = kids > 0 ? Math.min(1, desksOf(s, c) / kids) * LEARNING.class * (s.science.printing.has(c.realm) ? PRINT.letters : 1) : 0;
    const state = s.states.of(c.realm);
    const home = !state || lawIn(state, 'schooling') === 'family' ? LEARNING.family : LEARNING.home;
    for (const i of c.members) {
      const p = s.folk.of(s, i);
      const age = pool.age[i];
      if (!p.letters && age >= from) {
        const child = age < to;
        const parent = child && ((s.folk.get(p.mother)?.letters ?? false) || (s.folk.get(p.father)?.letters ?? false));
        const chance = child ? seat + (parent ? home : 0) : WRITERS.has(pool.job[i]) ? LEARNING.trade : 0;
        if (chance > 0 && rng.float() < chance * PART * (0.6 + p.temper[0] * 0.8)) p.letters = true;
      }
      if (age < adult) continue;
      grown++;
      if (p.letters) readers++;
    }
    c.letters = grown > 0 ? readers / grown : 0;
  }
}
