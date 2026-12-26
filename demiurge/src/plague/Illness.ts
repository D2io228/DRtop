import { AURA_KIND, JOB, PLAGUES, SICKNESS } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { teaches } from '../faith/Faith';
import type { Person } from '../folk/Person';
import type { Reason } from '../realm/Opinions';
import type { Creatures } from '../sim/Creatures';
import { MATURITY } from '../sim/Kinds';
import type { Ill, Plague } from './Plague';

/** What makes a sickness worse or easier to bear. */
export type TollKey = 'plague' | 'strain' | 'luck' | 'frail' | 'tough' | 'child' | 'old' | 'hungry' | 'tired' | 'care' | 'mercy' | 'blessed' | 'cursed';

/** Does somebody feel it by now, and do the others hear them cough? */
export const suffers = ({ ill, coughs }: Creatures, i: number, tick: number): boolean => ill[i] !== 0 && tick >= coughs[i];

/** The sickness somebody has at the moment, or null. */
export function illOf(p: Person): Ill | null {
  const last = p.ills.at(-1);
  return last && last.end < 0 ? last : null;
}

/** Whoever has been through a sickness never gets it again. */
export function proof(p: Person, plague: number): boolean {
  for (let n = 0; n < p.ills.length; n++) if (p.ills[n].plague === plague) return true;
  return false;
}

function note(list: Array<Reason<TollKey>> | null, key: TollKey, points: number): number {
  if (list && Math.abs(points) >= 0.5) list.push({ key, points });
  return points;
}

/** The health a sickness takes from somebody from the first cough to the last, in points of 100. With `list` it says why. */
export function tollOf(s: Sim, i: number, plague: Plague, ill: Ill, list: Array<Reason<TollKey>> | null = null): number {
  const { pool } = s.animals;
  const def = PLAGUES[plague.kind];
  let sum = note(list, 'plague', def.toll) + note(list, 'strain', plague.strain) + note(list, 'luck', ill.luck * def.luck);
  const { [i]: frail } = pool.frail;
  sum += note(list, frail > 0 ? 'frail' : 'tough', frail * SICKNESS.frail);
  if (pool.age[i] < MATURITY[pool.species[i]]) sum += note(list, 'child', SICKNESS.child);
  else if (pool.age[i] > pool.life[i] * SICKNESS.oldFrom) sum += note(list, 'old', SICKNESS.old);
  if (pool.hunger[i] > SICKNESS.hungryFrom) sum += note(list, 'hungry', SICKNESS.hungry);
  if (pool.energy[i] < 0.25) sum += note(list, 'tired', SICKNESS.tired);
  const c = s.cities.get(pool.city[i]);
  if (c && c.jobs[JOB.priest] > 0) {
    sum += note(list, 'care', SICKNESS.care);
    if (teaches(s.faiths.get(c.faith), 'mercy')) sum += note(list, 'mercy', SICKNESS.mercy);
  }
  const over = s.auras.list.length === 0 ? 0 : s.auras.at(s.world, pool.x[i], pool.y[i]);
  if (over & (1 << AURA_KIND.bless)) sum += note(list, 'blessed', SICKNESS.blessed);
  if (over & (1 << AURA_KIND.curse)) sum += note(list, 'cursed', SICKNESS.cursed);
  return Math.max(0, sum);
}

/** Share of the time with a cough that is over, 0..1. */
export const progressOf = ({ from, until }: Ill, tick: number): number => Math.max(0, Math.min(1, (tick - from) / Math.max(1, until - from)));
