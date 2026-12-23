import { FIRST_RACE, RACES } from '../engine/config';
import { hash2 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { TONGUES } from '../engine/strings/names';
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
