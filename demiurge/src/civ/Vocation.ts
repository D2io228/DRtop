import { AIM_TRADES, ARTISANS, BENT, CALLING, FAMILY, FIRST_RACE, JOB, MIND_OF, PEERAGE, SKILL } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { beneath } from '../society/Peerage';
import { MATURITY } from '../sim/Kinds';
import type { City } from './City';
import { takesPlace } from './Places';
import { dropWork } from './Work';

/** The most urgent trades first. */
const ORDER = [JOB.builder, JOB.woodcutter, JOB.farmer, JOB.smith, JOB.miner, JOB.miller, JOB.baker, JOB.potter, JOB.weaver, JOB.shepherd, JOB.carpenter, JOB.tanner, JOB.vintner, JOB.groom, JOB.banker, JOB.official, JOB.trader, JOB.soldier, JOB.priest, JOB.scholar, JOB.fisher, JOB.hunter, JOB.gatherer];

/** How urgent each of them is: 0 first. All workshops are one step after the smithy. */
const LINE = ORDER.map((job, n) => ORDER.slice(0, n).filter((one) => !ARTISANS.includes(one) && one !== JOB.banker).length - (ARTISANS.includes(job) ? 1 : 0));

/** What draws somebody to a trade: how urgent it is, what they know about it, and what they are like. */
function pull(s: Sim, i: number, skills: Float32Array, line: number): number {
  const job = ORDER[line];
  let sum = skills[job] * SKILL.known - LINE[line] * SKILL.line;
  for (const [gift, share] of BENT[job]) sum += s.animals.pool[gift][i] * share * SKILL.bent;
  const p = s.folk.get(s.animals.pool.who[i]);
  if (!p) return sum;
  for (const [n, share] of CALLING[job]) sum += (p.temper[n] - 0.5) * share * MIND_OF.calling;
  const family = s.families.of(p);
  // What the family has always done, and what is below it.
  if (family?.trade === job) sum += FAMILY.trade;
  if (family && family.noble >= 0 && beneath(job)) sum -= PEERAGE.pride;
  return sum + (AIM_TRADES[p.aim].get(job) ?? 0) * MIND_OF.wish;
}

const tried = new Uint8Array(ORDER.length);

/** Somebody without a trade takes the one that suits them best among those that still need hands. `left` = hands wanted by trade. */
export function choose(s: Sim, c: City, i: number, left: Int16Array): number {
  const { skills } = s.folk.of(s, i);
  tried.fill(0);
  for (;;) {
    let best = -1;
    let most = -Infinity;
    for (let n = 0; n < ORDER.length; n++) {
      if (tried[n] !== 0 || left[ORDER[n]] <= 0) continue;
      const points = pull(s, i, skills, n);
      if (points <= most) continue;
      most = points;
      best = n;
    }
    if (best < 0) return JOB.none;
    tried[best] = 1;
    if (takesPlace(s, c, i, ORDER[best])) return ORDER[best];
  }
}

/** A smith who picks berries because the forge was cold goes back to it as soon as it needs a hand. */
export function callBack(s: Sim, c: City, left: Int16Array): void {
  const { pool } = s.animals;
  for (const i of c.members) {
    if (pool.job[i] !== JOB.gatherer || pool.raid[i] !== 0 || pool.army[i] !== 0 || pool.age[i] < MATURITY[FIRST_RACE + c.race]) continue;
    const { skills } = s.folk.of(s, i);
    for (const job of ORDER) {
      if (left[job] <= 0 || job === JOB.gatherer || skills[job] - skills[JOB.gatherer] < SKILL.calls) continue;
      dropWork(s, i);
      left[JOB.gatherer]++;
      c.jobs[JOB.gatherer]--;
      break;
    }
  }
}
