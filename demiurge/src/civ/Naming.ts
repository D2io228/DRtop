import type { Culture } from '../culture/Culture';
import { join } from '../culture/Tongues';
import { hash2 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { DRAGON_NAMES } from '../engine/strings/dragon';
import type { City } from './City';

const pick = <T>(list: readonly T[], hash: number): T => list[(hash >>> 0) % list.length];

/** A name for somebody new, made from a number of their own. */
export function givenName({ tongue }: Culture, woman: boolean, seed: number): string {
  const h = hash2(seed, 0, 0x51ed);
  return join(pick(tongue.start, h), pick(woman ? tongue.female : tongue.male, h >>> 9));
}

/** Name of a person. */
export const personName = (s: Sim, i: number): string => s.folk.of(s, i).name;

/** "Kingdom of Oakford": a culture's own way to speak of its land. */
export function realmName(s: Sim, { tongue }: Culture, place: string): string {
  const { realm } = tongue;
  return realm[s.rng.int(0, realm.length - 1)].replace('{name}', place);
}

/** A name no other dragon has. */
export function dragonName({ rng }: Sim, others: ReadonlyArray<{ readonly name: string }>): string {
  const { start, end } = DRAGON_NAMES;
  let name = '';
  for (let n = 0; n < 12; n++) {
    name = start[rng.int(0, start.length - 1)] + end[rng.int(0, end.length - 1)];
    if (!others.some((d) => d.name === name)) break;
  }
  return name;
}

/** A name no other settlement has. */
export function cityName(s: Sim, { tongue }: Culture, others: readonly City[]): string {
  const { place, town } = tongue;
  let name = '';
  for (let n = 0; n < 12; n++) {
    name = join(place[s.rng.int(0, place.length - 1)], town[s.rng.int(0, town.length - 1)]);
    if (!others.some((c) => c.name === name)) break;
  }
  return name;
}
