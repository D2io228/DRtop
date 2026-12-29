import { GIFTS, MIND_OF, TEMPER, TEMPER_GIFTS, TEMPERS, TRAIT_TEMPERS, VALUE_TEMPERS, VALUES, type GiftKey, type TemperKey } from '../engine/config';
import { hash01 } from '../engine/Rng';
import { leanOf, type Culture } from '../culture/Culture';
import type { Person } from '../folk/Person';

export type Bent = Partial<Record<TemperKey, number>>;

const clamp = (v: number): number => (v < 0.02 ? 0.02 : v > 0.98 ? 0.98 : v);

/** What somebody is like at birth: something of both parents, of their people, of chance, and what every trait says about them. `seed` belongs to this one person. */
export function temperOf(seed: number, traits: readonly number[], culture: Culture | null, mother: Person | null, father: Person | null): Float32Array {
  const temper = new Float32Array(TEMPERS.length);
  for (let n = 0; n < temper.length; n++) {
    const chance = hash01(seed, n, 7103) + hash01(seed, n, 7109) + hash01(seed, n, 7121) - 1.5;
    temper[n] = 0.5 + chance * 1.6 * MIND_OF.chance;
    const [hers, his] = [mother?.temper[n] ?? 0.5, father?.temper[n] ?? 0.5];
    temper[n] += ((hers + his) / 2 - 0.5) * MIND_OF.descent;
  }
  for (const value of VALUES) bend(temper, VALUE_TEMPERS[value], leanOf(culture, value));
  for (const trait of traits) bend(temper, TRAIT_TEMPERS[trait], 1);
  return temper;
}

/** Life pushes somebody a little into one direction. */
export function bend(temper: Float32Array, bent: Bent, share: number): void {
  for (const key in bent) {
    const n = TEMPER[key as TemperKey];
    temper[n] = clamp(temper[n] + (bent[key as TemperKey] ?? 0) * share);
  }
}

/** Children become a little like those who raise them. `share` = part of the way. */
export function raise(child: Person, by: ReadonlyArray<Person | null>, share: number): void {
  for (const one of by) if (one) for (let n = 0; n < child.temper.length; n++) child.temper[n] += (one.temper[n] - child.temper[n]) * share;
}

/** More, or less, of something than most people have, -0.5..0.5. */
export const leansTo = (p: Person, key: TemperKey): number => p.temper[TEMPER[key]] - 0.5;

const edges = Object.fromEntries(GIFTS.map((gift) => [gift, 0])) as Record<GiftKey, number>;

/** What it adds to the gifts the body feels. Reused by the next call. */
export function edgesOf(temper: Float32Array): Readonly<Record<GiftKey, number>> {
  for (const gift of GIFTS) edges[gift] = 0;
  for (const [gift, key, share] of TEMPER_GIFTS) edges[gift] += (temper[TEMPER[key]] - 0.5) * share;
  return edges;
}
