import { ARM, ARMY, FATES, HOSTS, JOB, RENOWN, SIEGE, WEAPONS } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { leaning, traitsOf } from '../realm/Character';
import { rulerOf, swayOf } from '../realm/Rulers';
import { arsenalIn } from './Arms';
import { STATE } from '../sim/Creatures';
import { MATURITY } from '../sim/Kinds';
import { edgeIn } from '../folk/Skill';
import { knob } from '../politics/State';

/** Somebody who answers the call, and what they bring along. */
export interface Fighter {
  readonly i: number;
  readonly city: City;
  arm: number;
}

/** Can this person take up arms now? At home, before the own door, many more can. */
function free(s: Sim, i: number, home: boolean): boolean {
  const { pool } = s.animals;
  return pool.alive[i] === 1 && pool.state[i] <= STATE.indoors && pool.army[i] === 0 && pool.captive[i] === 0 && pool.raid[i] === 0 && pool.errand[i] === 0 && pool.trek[i] === 0 && pool.boat[i] === 0
    && pool.mad[i] <= s.tick && pool.health[i] > (home ? 0.4 : 0.7) && pool.hunger[i] < (home ? 0.9 : 0.7) && pool.job[i] !== JOB.ruler;
}

/** Everybody who would come from one city: most of its soldiers, and people from the fields as their race has it. To its own wall come all of them, and more. */
export function callUp(s: Sim, c: City, home = false): Fighter[] {
  if (c.famine && !home) return [];
  const { pool } = s.animals;
  const host = HOSTS[c.race];
  const soldiers: Fighter[] = [];
  const others: Fighter[] = [];
  for (const i of c.members) {
    if (!free(s, i, home)) continue;
    if (pool.job[i] === JOB.soldier) soldiers.push({ i, city: c, arm: 0 });
    else if (pool.age[i] >= MATURITY[pool.species[i]] && pool.age[i] < pool.life[i] * ARMY.oldest) others.push({ i, city: c, arm: ARM.levy });
  }
  // Heroes are never the ones who stay behind.
  soldiers.sort((a, b) => pool.hero[b.i] - pool.hero[a.i]);
  if (!home) soldiers.length = Math.ceil(soldiers.length * (1 - ARMY.stay));
  // The young ones go first; traders and scholars, smiths and masons are the last to be sent.
  const worth = ({ i }: Fighter): number => pool.age[i] / pool.life[i] + (pool.job[i] >= JOB.smith ? 1 : 0);
  others.sort((a, b) => worth(a) - worth(b) || a.i - b.i);
  others.length = Math.min(others.length, Math.floor(c.adults * host.levy * (home ? SIEGE.arms : knob(c, 'levy')) * (arsenalIn(c) ? 1 + WEAPONS.arsenal.levy : 1)));
  return [...soldiers, ...others];
}

/** Hands out bows: first to those who hunt for a living. */
export function arm(s: Sim, race: number, band: readonly Fighter[]): void {
  const { pool } = s.animals;
  let left = Math.round(band.length * HOSTS[race].bows);
  for (const job of [JOB.hunter, -1]) {
    for (const one of band) {
      if (left <= 0) return;
      if ((one.arm & ARM.bow) !== 0 || (job >= 0 ? pool.job[one.i] !== job : pool.job[one.i] === JOB.soldier && HOSTS[race].bows < 1)) continue;
      one.arm |= ARM.bow;
      left--;
    }
  }
}

/** Would the ruler lead the army in person? Returns the slot, or -1. */
export function warlord(s: Sim, k: Kingdom): number {
  const i = rulerOf(s, k);
  const { pool } = s.animals;
  return i >= 0 && swayOf(k, 'war') >= ARMY.leads && pool.age[i] < pool.life[i] * ARMY.oldest && pool.health[i] > 0.7 && pool.boat[i] === 0 && pool.state[i] <= STATE.indoors ? i : -1;
}

/** How well somebody leads others: what they are known for, years with a weapon in hand, a temper for war, a crown. */
export function skillOf(s: Sim, i: number): number {
  const { skill } = ARMY;
  const { pool } = s.animals;
  const ruler = pool.job[i] === JOB.ruler ? s.kingdoms.get(s.cities.get(pool.city[i])?.realm ?? 0)?.ruler : null;
  return skill.base + Math.min(RENOWN.lead[1], s.folk.of(s, i).renown * RENOWN.lead[0]) + edgeIn(s, i, JOB.soldier) * RENOWN.drilled + Math.max(-0.1, leaning(ruler ? ruler.traits : traitsOf(s, i), 'war') * skill.war) + (ruler ? skill.crown : 0) + (pool.hero[i] !== 0 ? FATES.hero.lead : 0);
}

/** The best leader among these, by number in the list. A hero comes before everybody else. */
export function bestLeader(s: Sim, band: readonly number[]): number {
  const { pool } = s.animals;
  let best = 0;
  let most = -1;
  for (const [n, i] of band.entries()) {
    const worth = skillOf(s, i) + (pool.job[i] === JOB.soldier && (pool.arm[i] & ARM.levy) === 0 ? 0.3 : 0) + (pool.age[i] / pool.life[i]) * 0.2 + pool.hero[i] * 4;
    if (worth <= most) continue;
    most = worth;
    best = n;
  }
  return best;
}

