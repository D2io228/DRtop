import { CREEDS, FACTS, KINDS_OF_FAITH, LORE, NEXT_CREED, REFORM, SIGNS_OF_FAITH, TENETS, type FaithKind } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import { lifeOf } from '../culture/Customs';
import type { Person } from '../folk/Person';
import { tenetsFor, type Faith } from './Faith';

export const kindOf = (faith: Faith): FaithKind => KINDS_OF_FAITH[faith.kind];
export const creedDef = (faith: Faith): (typeof CREEDS)[FaithKind] => CREEDS[KINDS_OF_FAITH[faith.kind]];

/** What a prophet speaks of: whatever the land and the life of the town make people wonder about. */
export function kindFor(s: Sim, home: City | null, mother: Faith | null, seed: number): number {
  if (mother) {
    const next = NEXT_CREED[KINDS_OF_FAITH[mother.kind]]?.filter((kind) => CREEDS[kind].era <= (home?.ages[LORE.philosophy] ?? 0)) ?? [];
    return next.length > 0 && hash01(seed, 3, 611) < REFORM.turns ? KINDS_OF_FAITH.indexOf(next[seed % next.length]) : mother.kind;
  }
  const life = home ? lifeOf(s, [home]) : null;
  let [best, most] = [0, -Infinity];
  for (const [n, key] of KINDS_OF_FAITH.entries()) {
    const { from, era } = CREEDS[key];
    if (key === 'savior' || era > (home?.ages[LORE.philosophy] ?? 0)) continue;
    let points = hash01(n, seed, 613) * 14;
    if (life) for (const fact of FACTS) points += (from[fact] ?? 0) * life[fact];
    if (points > most) [best, most] = [n, points];
  }
  return best;
}

/** Signs that suit what people pray to. */
export const signsOf = (kind: number): readonly number[] => CREEDS[KINDS_OF_FAITH[kind]].signs.map((sign) => SIGNS_OF_FAITH.findIndex((key) => key === sign));

/** A faith looks at itself, gives up one of its tenets, and takes up another that suits the people of its holy place better. Returns [old, new], or null. */
export function reform(s: Sim, faith: Faith, by: Person): readonly [number, number] | null {
  const wanted = tenetsFor(by, s.cultures.get(by.culture), by.id, faith);
  const next = wanted.find((n) => !faith.tenets.includes(n));
  const old = faith.tenets.find((n) => !wanted.includes(n));
  if (next === undefined || old === undefined) return null;
  // Now and then it is not about how to live, but about whom to pray to.
  const holy = s.cities.get(faith.city);
  faith.kind = kindFor(s, holy, faith, by.id + s.tick);
  faith.tenets = [...faith.tenets.filter((n) => n !== old), next].sort((a, b) => a - b);
  return [old, next];
}

export const tenetKey = (n: number): string => TENETS[n];
