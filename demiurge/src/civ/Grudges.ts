import { WAYS, WRONG_WEIGHT, yearsToTicks, type WrongKey } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Kingdom } from './Kingdoms';

/** What one kingdom holds against another. */
export interface Grudge {
  /** The last wrong, how much has added up (1 = a grudge), and when all is forgotten. */
  why: WrongKey;
  weight: number;
  until: number;
}

/** Does a kingdom bear a grudge against another right now? */
export function resents(s: Sim, k: Kingdom, other: number): Grudge | null {
  const grudge = k.grudges.get(other);
  return grudge && grudge.weight >= 1 && s.tick < grudge.until ? grudge : null;
}

/** Two kingdoms of which at least one is angry do not deal with each other. */
export function atOdds(s: Sim, a: number, b: number): boolean {
  if (a === b || !s.kingdoms.feuds) return false;
  const [one, two] = [s.kingdoms.get(a), s.kingdoms.get(b)];
  return one !== null && two !== null && (resents(s, one, b) !== null || resents(s, two, a) !== null);
}

/** `by` has done something to `k` that its people will not forget soon. */
export function wrong(s: Sim, k: Kingdom | null, by: Kingdom | null, why: WrongKey): void {
  if (!k || !by || k === by) return;
  const old = k.grudges.get(by.id);
  const before = resents(s, k, by.id) !== null;
  const weight = Math.min(3, (old && s.tick < old.until ? old.weight : 0) + WRONG_WEIGHT[why]);
  k.grudges.set(by.id, { why, weight, until: s.tick + yearsToTicks(WAYS[k.race].grudge) });
  if (weight < 1) return;
  s.kingdoms.feuds = true;
  if (before) return;
  const seat = s.cities.get(k.capital);
  s.events.emit('grudge.begun', why === 'raid' ? 0 : 1, { kingdom: k.id, name: k.name, other: by.name, otherId: by.id, why }, seat?.x, seat?.y);
}

/** The debt is paid: nobody speaks of it any more. */
export function forgive(k: Kingdom, other: number): void {
  k.grudges.delete(other);
}

/** Old wrongs fade, and fallen kingdoms are forgotten. Returns whether any grudge is left. */
export function fade(s: Sim, k: Kingdom): boolean {
  let any = false;
  for (const [id, { until, weight }] of k.grudges) {
    if (s.tick >= until || !s.kingdoms.get(id)) k.grudges.delete(id);
    else if (weight >= 1) any = true;
  }
  return any;
}
