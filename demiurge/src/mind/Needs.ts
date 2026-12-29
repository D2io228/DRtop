import { ADULT, AIM, AIM_ZEAL, BEARS, JOB, MARKET, NEED, NEED_DEFS, NEED_KEYS, TEMPER, TOWN, WED, WISH, type AimKey, type NeedKey, type TemperKey } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { foodOf, hungerOf, type City } from '../civ/City';
import { spouseOf } from '../folk/Kin';
import type { Person } from '../folk/Person';
import { isFriend } from '../folk/Ties';
import { MATURITY } from '../sim/Kinds';
import { fearOf, murderer } from './Recall';
import { leansTo } from './Temper';

const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** How much of each need is met, 0..1, into `p.needs`. */
export function feel(s: Sim, i: number, p: Person, c: City | null): void {
  const { pool } = s.animals;
  const { needs } = p;
  const table = c ? (c.famine ? 0 : clamp(foodOf(c) / Math.max(1, hungerOf(c) * 0.25))) : clamp(1.2 - pool.hunger[i] * 1.5);
  needs[NEED.body] = clamp(0.35 * (1 - pool.hunger[i]) + 0.15 * pool.energy[i] + 0.2 * pool.health[i] + 0.3 * table);
  const war = c ? (s.sieges.of(c.id) ? 0.7 : s.tick < c.alarm ? 0.35 : 0) : 0.1;
  needs[NEED.safety] = clamp(1 - Math.max(fearOf(s, p, c?.name ?? ''), war) - (pool.home[i] === 0 ? 0.35 : 0));
  const mate = spouseOf(s, p);
  const friends = p.ties.reduce((sum, tie) => sum + (isFriend(tie) ? 1 : 0), 0);
  needs[NEED.company] = clamp(0.5 * (1 - pool.lonely[i]) + (mate ? 0.3 : 0) + Math.min(0.3, friends * 0.1));
  // Respect is measured against what somebody thinks they deserve.
  needs[NEED.esteem] = clamp(standing(s, i, p) / (0.25 + p.temper[TEMPER.ambition] * 0.6));
  needs[NEED.wealth] = clamp(meansOf(s, i, p, c) / (0.25 + p.temper[TEMPER.greed] * 0.6));
  needs[NEED.purpose] = clamp((pool.job[i] === JOB.none ? 0.1 : 0.3 + p.skills[pool.job[i]] * 0.7) + (p.children.length > 0 ? 0.15 : 0) - p.temper[TEMPER.intellect] * 0.2);
  const altar = p.faith === 0 ? 0.5 : c && c.faith === p.faith ? 1 : 0.1;
  const custom = c && c.culture !== p.culture ? 0 : 1;
  needs[NEED.belonging] = c ? clamp(0.4 * altar + 0.35 * custom + 0.25 * (c.name === p.birthplace || p.birthplace === '' ? 1 : 0.4) + c.joy * TOWN.cheer) : 0.3;
}

/** What others think of somebody, 0..1. */
export function standing(s: Sim, i: number, p: Person): number {
  const { pool } = s.animals;
  const office = pool.job[i] === JOB.ruler ? 1 : pool.hero[i] !== 0 ? 0.8 : p.house !== 0 ? 0.35 : pool.job[i] === JOB.priest || pool.job[i] === JOB.scholar ? 0.2 : 0.1;
  return clamp(office + Math.min(0.5, p.renown / 120) + p.skills[pool.job[i]] * 0.2);
}

/** What somebody has, 0..1: their share of the purse compared with what people here have, a house of their own, and the comforts they can buy. */
export function meansOf(s: Sim, i: number, p: Person, c: City | null): number {
  const f = s.families.of(p);
  if (!c || !f) return 0.05;
  const heads = Math.max(1, f.members.length);
  const usual = Math.max(MARKET.norm * c.level * 0.5, c.wealth / Math.max(1, c.members.length));
  return clamp((s.animals.pool.home[i] === 0 ? 0 : 0.1) + Math.min(0.1, f.estate.length * 0.05) + 0.35 * f.comfort + Math.min(0.55, (f.purse / heads / usual) * 0.22) - f.poor * 0.2);
}

/** How much a need counts for somebody. */
export function weightOf(p: Person, key: NeedKey): number {
  const { weight, bent } = NEED_DEFS[key];
  let sum = weight;
  for (const one in bent) sum += leansTo(p, one as TemperKey) * (bent[one as TemperKey] ?? 0);
  return Math.max(0.1, sum);
}

/** What is missing, by need: how much counts for them, less for whatever has to wait for something more basic. */
export function lacks(p: Person): number[] {
  let room = 1;
  return NEED_KEYS.map((key, n) => {
    const missing = 1 - p.needs[n];
    const lack = missing * weightOf(p, key) * room;
    room *= 1 - NEED_DEFS[key].first * missing;
    return lack;
  });
}

/** Where a need leads somebody like this, or `content` if there is nothing to be done. */
function leadsTo(s: Sim, i: number, p: Person, key: NeedKey): AimKey {
  const { pool } = s.animals;
  const age = pool.age[i];
  switch (key) {
    case 'body':
      return 'food';
    case 'safety':
      return pool.home[i] === 0 && pool.city[i] !== 0 ? 'home' : 'haven';
    case 'company':
      return !spouseOf(s, p) && p.mourns <= s.tick && age >= ADULT[p.race] && age < BEARS[p.race] * WED.until ? 'love' : 'friends';
    case 'esteem':
      return leansTo(p, 'courage') + leansTo(p, 'aggression') > leansTo(p, 'intellect') + leansTo(p, 'piety') ? 'glory' : 'fame';
    case 'wealth':
      return 'riches';
    case 'purpose':
      return 'mastery';
    case 'belonging':
      return leansTo(p, 'piety') > 0 ? 'faith' : 'roots';
  }
}

/** Decides what somebody wants most. A wish that has begun gives way only to one that is clearly stronger. */
export function choose(s: Sim, i: number, p: Person): void {
  const { pool } = s.animals;
  const lack = lacks(p);
  let best: AimKey = 'content';
  let most: number = WISH.from;
  if (pool.age[i] >= MATURITY[pool.species[i]]) {
    if (leansTo(p, 'aggression') + leansTo(p, 'courage') * 0.5 > 0.1 && p.needs[NEED.body] > 0.4 && murderer(s, p) !== 0) best = 'vengeance';
    else for (const [n, key] of NEED_KEYS.entries()) {
      const aim = leadsTo(s, i, p, key);
      const points = lack[n] * (AIM[aim] === p.aim ? WISH.holds : 1);
      if (points <= most) continue;
      most = points;
      best = aim;
    }
  }
  if (AIM[best] === p.aim) return;
  p.aim = AIM[best];
  p.aimSince = s.tick;
}

/** What a wish adds to the love of work. */
export const ZEAL_BY_AIM: ReadonlyArray<number> = Object.keys(AIM).map((key) => AIM_ZEAL[key as AimKey] ?? 0);
