import { FIRST_RACE, RULER, TRAIT_DEFS, TRAIT_ODDS, TRAITS, type TraitEffect } from '../engine/config';
import { hash01, hash2 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';

/** The traits of a person, made from who they are: the same person always has the same ones. */
export function traitsOf(s: Sim, i: number): number[] {
  const { pool } = s.animals;
  const handle = pool.handle(i);
  const odds = TRAIT_ODDS[pool.species[i] - FIRST_RACE];
  const seed = hash2(handle & 0xffff, handle >>> 16, s.world.params.seed.value ^ 0x2c9b);
  const wanted = RULER.traits + (hash01(seed, 1, 3301) < RULER.third ? 1 : 0);
  // One side of every pair, and the pairs in which somebody is most unlike the others.
  const sides: Array<{ trait: number; weight: number }> = [];
  for (let k = 0; k < TRAITS.length; k += 2) {
    const [a, b] = [odds[k], odds[k + 1]];
    const trait = hash01(seed, k, 3307) * (a + b) < a ? k : k + 1;
    sides.push({ trait, weight: hash01(seed, k, 3313) * odds[trait] });
  }
  return sides.sort((a, b) => b.weight - a.weight).slice(0, wanted).map(({ trait }) => trait).sort((a, b) => a - b);
}

/** What all traits together add to one side of a character. */
export function leaning(traits: readonly number[], effect: TraitEffect): number {
  let sum = 0;
  for (const trait of traits) sum += TRAIT_DEFS[trait][effect];
  return sum;
}
