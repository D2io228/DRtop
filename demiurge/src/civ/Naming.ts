import { FIRST_RACE, RACES } from '../engine/config';
import { hash2 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { DRAGON_NAMES } from '../engine/strings/dragon';
import { TONGUES } from '../engine/strings/names';
import type { City } from './City';
import { FLAG } from '../sim/Creatures';

const pick = <T>(list: readonly T[], hash: number): T => list[(hash >>> 0) % list.length];

/** Name of a person, made from the id: the same person always has the same name. */
export function personName(s: Sim, i: number): string {
  const { pool } = s.animals;
  const handle = pool.handle(i);
  const { start, female, male } = TONGUES[RACES[pool.species[i] - FIRST_RACE].key];
  const h = hash2(handle & 0xffff, handle >>> 16, s.world.params.seed.value ^ 0x51ed);
  return pick(start, h) + pick((pool.flags[i] & FLAG.female) !== 0 ? female : male, h >>> 9);
}

/** "Kingdom of Oakford": a people's own way to speak of its land. */
export function realmName(s: Sim, race: number, place: string): string {
  const { realm } = TONGUES[RACES[race].key];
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
export function cityName(s: Sim, race: number, others: readonly City[]): string {
  const { place, town } = TONGUES[RACES[race].key];
  let name = '';
  for (let n = 0; n < 12; n++) {
    name = place[s.rng.int(0, place.length - 1)] + town[s.rng.int(0, town.length - 1)];
    if (!others.some((c) => c.name === name)) break;
  }
  return name;
}
