import { AIM, ARM, FIRST_RACE, GRADES, JOB, JOBS, LEARNED, MASTER, MASTERY, PACE_OF_LEARNING, SKILL, type GradeKey } from '../engine/config';
import { hash01, hash2 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { MATURITY } from '../sim/Kinds';
import { honor } from './Deeds';
import type { Person } from './Person';

/** What somebody knows about a trade, 0..1. */
export const levelOf = (s: Sim, i: number, job: number): number => s.folk.of(s, i).skills[job];

/** The same, counted from what a common hand can do. */
export const edgeIn = (s: Sim, i: number, job: number): number => levelOf(s, i, job) - (job === JOB.ruler ? SKILL.crown : SKILL.usual);

/** Share by which practice makes the work of somebody faster, or the lack of it slower. */
export const paceOf = (s: Sim, i: number, job: number): number => (job === JOB.none ? 0 : edgeIn(s, i, job) * SKILL.work);

/** What practice adds to a blow. From common soldiers a certain skill is expected, from everybody else none. */
export function prowess(s: Sim, i: number): number {
  const { job, arm } = s.animals.pool;
  const trained = job[i] === JOB.soldier && (arm[i] & ARM.levy) === 0;
  return (levelOf(s, i, JOB.soldier) - (trained ? SKILL.usual : 0)) * SKILL.might;
}

export function gradeOf(level: number): GradeKey {
  let best: GradeKey = GRADES[0].key;
  for (const { key, from } of GRADES) if (level >= from) best = key;
  return best;
}

/** One stroke of work, or several: some of what is still unknown becomes known. Masters in town help. */
export function practise(s: Sim, i: number, job: number, strokes = 1): void {
  const { pool } = s.animals;
  const p = s.folk.of(s, i);
  const before = p.skills[job];
  const city = s.cities.get(pool.city[i]);
  const taught = city !== null && before < MASTER && city.masters[job] > 0 ? 1 + SKILL.taught : 1;
  p.skills[job] = before + (1 - before) * PACE_OF_LEARNING[p.race] * strokes * (1 + pool.wits[i]) * taught * (p.aim === AIM.mastery ? 1 + MASTERY : 1);
  if (before >= MASTER || p.skills[job] < MASTER) return;
  // The day on which nobody in town can show them anything any more.
  s.effects.burst('insight', pool.x[i], pool.y[i], 0.6, 1.2);
  s.effects.sound('mastery', pool.x[i], pool.y[i]);
  s.events.emit('person.mastered', 1, { person: p.id, job }, pool.x[i], pool.y[i]);
  honor(s, p, 'master', JOBS[job]);
}

/** What somebody knows who comes into the world grown: one trade well enough, and a little of another. */
export function pastOf(skills: Float32Array, seed: number, race: number, age: number): void {
  if (age < MATURITY[FIRST_RACE + race]) return;
  const [first, second] = [LEARNED[hash2(seed, 1, 3307) % LEARNED.length], LEARNED[hash2(seed, 2, 3307) % LEARNED.length]];
  skills[second] = hash01(seed, 3, 3307) * SKILL.past * SKILL.aside;
  skills[first] = (0.3 + 0.7 * hash01(seed, 4, 3307)) * SKILL.past;
}

/** Numbers of the trades somebody knows something about, the best first. */
export function tradesOf({ skills }: Person): number[] {
  return JOBS.map((_, job) => job).filter((job) => skills[job] >= GRADES[1].from).sort((a, b) => skills[b] - skills[a]);
}
