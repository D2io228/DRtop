import { TRAIT_DEFS, TRAITS, type TraitEffect } from '../engine/config';
import type { Sim } from '../engine/Sim';

const [MAD, HEROIC] = (['mad', 'heroic'] as const).map((key) => TRAITS.findIndex((trait) => trait.key === key));

/** The traits of a person: those they were born with, and what a god has made of them. */
export function traitsOf(s: Sim, i: number): number[] {
  const { pool } = s.animals;
  const traits = [...s.folk.of(s, i).traits];
  if (pool.mad[i] > s.tick) traits.push(MAD);
  if (pool.hero[i] !== 0) traits.push(HEROIC);
  return traits;
}

/** What all traits together add to one side of a character. */
export function leaning(traits: readonly number[], effect: TraitEffect): number {
  let sum = 0;
  for (const trait of traits) sum += TRAIT_DEFS[trait][effect];
  return sum;
}
