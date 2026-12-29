import type { Culture } from '../culture/Culture';
import { join } from '../culture/Tongues';
import { LINE_ENDS } from '../engine/config';
import { hash2 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { DRAGON_NAMES } from '../engine/strings/dragon';
import { SPARE_REALMS } from '../engine/strings/names';
import type { City } from './City';

const pick = <T>(list: readonly T[], hash: number): T => list[(hash >>> 0) % list.length];

/** A name for somebody new, made from a number of their own. */
export function givenName({ tongue }: Culture, woman: boolean, seed: number): string {
  const h = hash2(seed, 0, 0x51ed);
  return join(pick(tongue.start, h), pick(woman ? tongue.female : tongue.male, h >>> 9));
}

/** A name for everybody who descends from one ancestor. Nobody else bears it. */
export function lineName(culture: Culture | null, race: number, seed: number, known: ReadonlySet<string>): string {
  const start = culture?.tongue.start ?? ['Al', 'Mar', 'Or'];
  const one = (n: number): string => join(pick(start, hash2(seed, n, 0x6b1f)), pick(LINE_ENDS[race], hash2(seed, n, 0x71c3)));
  for (let n = 0; n < 40; n++) {
    // When all short names are taken, two of them are joined.
    const name = n < 25 ? one(n) : `${one(n)}-${one(n + 100)}`;
    if (!known.has(name)) return name;
  }
  let n = 2;
  while (known.has(`${one(0)} ${n}`)) n++;
  return `${one(0)} ${n}`;
}

/** Name of a person. */
export const personName = (s: Sim, i: number): string => s.folk.of(s, i).name;

/** "Kingdom of Oakford": a culture's own way to speak of its land. No name is given twice while there is another one. */
export function realmName(s: Sim, { tongue }: Culture, place: string, known: ReadonlySet<string>): string {
  const { realm } = tongue;
  const first = s.rng.int(0, realm.length - 1);
  const names = [...realm.map((_, n) => realm[(first + n) % realm.length]), ...SPARE_REALMS].map((form) => form.replace('{name}', place));
  return names.find((name) => !known.has(name)) ?? names.find((name) => !s.kingdoms.list.some((k) => k.name === name)) ?? names[0];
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
