import { ADULT, MEMORY, MEMORY_DEFS, MIND_OF, REMEMBER, TICKS_PER_YEAR, type MemoryKey } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import { siblingsOf, spouseOf } from '../folk/Kin';
import { slotOf, type Person } from '../folk/Person';
import { warm } from '../folk/Ties';
import { bend } from './Temper';

/** Something somebody has lived through and will not forget so soon. */
export interface Memory {
  /** Number of MEMORIES. */
  readonly key: number;
  /** Whom, or what place, it is about; and the record of the person behind it, 0 = nobody. */
  readonly about: string;
  readonly who: number;
  tick: number;
  /** -100..100 */
  feeling: number;
}

/** Somebody lives through something. `share` = how much of it; what is like something old makes that stronger. */
export function recall(s: Sim, p: Person, key: MemoryKey, about = '', who = 0, share = 1): void {
  const age = (s.tick - p.born) / TICKS_PER_YEAR;
  if (age < ADULT[p.race] * REMEMBER.from) return;
  const number = MEMORY[key];
  const def = MEMORY_DEFS[number];
  bend(p.temper, def.shapes, share * (age < ADULT[p.race] ? MIND_OF.young : 1));
  const known = p.memories.find((one) => one.key === number && one.about === about && one.who === who);
  if (known) {
    known.tick = s.tick;
    known.feeling = Math.max(-100, Math.min(100, known.feeling * 0.6 + def.feels * share));
    return;
  }
  const feeling = def.feels * share;
  if (p.memories.length >= REMEMBER.most) {
    let least = 0;
    for (let n = 1; n < p.memories.length; n++) if (Math.abs(p.memories[n].feeling) < Math.abs(p.memories[least].feeling)) least = n;
    if (Math.abs(p.memories[least].feeling) > Math.abs(feeling)) return;
    p.memories.splice(least, 1);
  }
  p.memories.push({ key: number, about, who, tick: s.tick, feeling });
}

/** A whole town lives through it. */
export function recallAll(s: Sim, c: City, key: MemoryKey, about = c.name, who = 0, share = 1): void {
  const { pool } = s.animals;
  for (const i of c.members) if (pool.alive[i] === 1 && pool.city[i] === c.id) recall(s, s.folk.of(s, i), key, about, who, share);
}

/** Time takes the edge off everything. `years` since the last time. */
export function fade(p: Person, years: number): void {
  for (let n = p.memories.length - 1; n >= 0; n--) {
    const one = p.memories[n];
    one.feeling *= MEMORY_DEFS[one.key].keeps ** years;
    if (Math.abs(one.feeling) < REMEMBER.least) p.memories.splice(n, 1);
  }
}

/** How afraid somebody still is of what has happened, 0..1; what happened where they no longer live counts half. */
export function fearOf(s: Sim, p: Person, place: string): number {
  let most = 0;
  for (const { key, about, tick, feeling } of p.memories) {
    const { fear, feels } = MEMORY_DEFS[key];
    if (fear === 0) continue;
    const left = 1 - (s.tick - tick) / (TICKS_PER_YEAR * REMEMBER.fear);
    if (left > 0) most = Math.max(most, fear * left * Math.min(1, feeling / feels) * (about === place ? 1 : 0.5));
  }
  return most;
}

/** All somebody feels about another one because of what they have lived through. */
export function feelingFor(p: Person, who: number): number {
  let sum = 0;
  for (const one of p.memories) if (one.who === who) sum += one.feeling;
  return sum;
}

/** The one who killed somebody of the family, if they are still alive; 0 = nobody. */
export function murderer(s: Sim, p: Person): number {
  for (const { key, who } of p.memories) if (key === MEMORY.slain && who !== 0 && slotOf(s, s.folk.get(who)) >= 0) return who;
  return 0;
}

/** Whoever killed one of ours is dead: there is nothing left to wait for. */
export function settle(s: Sim, p: Person): void {
  for (let n = p.memories.length - 1; n >= 0; n--) {
    const { key, who } = p.memories[n];
    if (key !== MEMORY.slain || who === 0) continue;
    const by = s.folk.get(who);
    if (by && by.died < 0) continue;
    p.memories.splice(n, 1);
    recall(s, p, 'avenged', by?.name ?? '', who);
  }
}

/** Everybody close to somebody by blood or marriage, by number. */
export function kinOf(s: Sim, p: Person): number[] {
  const mate = spouseOf(s, p);
  return [...new Set([...(mate ? [mate.id] : []), p.mother, p.father, ...p.children, ...siblingsOf(s, p)])].filter((id) => id !== 0 && id !== p.id);
}

/** Somebody has died: their family keeps it in mind. */
export function lose(s: Sim, p: Person): void {
  for (const id of kinOf(s, p)) {
    const one = s.folk.get(id);
    if (one && one.died < 0) recall(s, one, 'loss', p.name, p.id);
  }
}

/** Somebody was killed by somebody else: the family knows by whom. */
export function blame(s: Sim, victim: Person, by: Person): void {
  for (const id of kinOf(s, victim)) {
    const one = s.folk.get(id);
    if (!one || one.died >= 0 || one === by) continue;
    const at = one.memories.findIndex(({ key, who }) => key === MEMORY.loss && who === victim.id);
    if (at >= 0) one.memories.splice(at, 1);
    recall(s, one, 'slain', victim.name, by.id);
    warm(s, one, by, REMEMBER.slain, 'blood');
  }
}

/** Somebody owes another one their life. */
export function owe(s: Sim, p: Person, to: Person): void {
  recall(s, p, 'saved', to.name, to.id);
  warm(s, p, to, REMEMBER.saved, 'rescue');
}
