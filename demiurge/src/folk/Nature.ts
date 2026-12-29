import { GIFTS, INBORN, PERSON, RACES, TRAIT_GIFTS, TRAIT_ODDS, type GiftKey } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { edgesOf } from '../mind/Temper';
import { ROOT, type Person } from './Person';
import { honorBody } from './Deeds';

/** Number of a trait, and where it comes from. */
interface Seed {
  readonly trait: number;
  readonly root: number;
  readonly weight: number;
}

/**
 * What somebody is born with: now and then a trait of the mother or the father, sometimes turned into its opposite,
 * and for the rest whatever chance and the ways of the people give. `seed` belongs to this one person.
 */
export function natureOf(seed: number, race: number, mother: Person | null, father: Person | null): { traits: number[]; roots: number[] } {
  const odds = TRAIT_ODDS[race];
  const taken = new Set<number>();
  const kept: Seed[] = [];
  const parents = [[mother, ROOT.mother], [father, ROOT.father]] as const;
  for (const [parent, root] of parents) {
    for (const trait of parent?.traits ?? []) {
      if (hash01(seed, trait, 3361 + root) >= PERSON.inherit || taken.has(trait >> 1)) continue;
      const turned = hash01(seed, trait, 3371 + root) < PERSON.mutate;
      taken.add(trait >> 1);
      kept.push({ trait: turned ? trait ^ 1 : trait, root: turned ? root + (ROOT.notMother - ROOT.mother) : root, weight: hash01(seed, trait, 3389) });
    }
  }
  kept.sort((a, b) => b.weight - a.weight).splice(PERSON.most);

  const wanted = PERSON.traits + (hash01(seed, 1, 3301) < PERSON.third ? 1 : 0) + (hash01(seed, 2, 3301) < PERSON.fourth ? 1 : 0);
  // One side of every other pair; what is twice as common among a people is drawn twice as often.
  const sides: Seed[] = [];
  for (let k = 0; k < INBORN; k += 2) {
    if (taken.has(k >> 1)) continue;
    const [a, b] = [odds[k], odds[k + 1]];
    const trait = hash01(seed, k, 3307) * (a + b) < a ? k : k + 1;
    sides.push({ trait, root: ROOT.own, weight: hash01(seed, k, 3313) ** (1 / odds[trait]) });
  }
  sides.sort((a, b) => b.weight - a.weight);
  const all = [...kept, ...sides.slice(0, Math.max(0, wanted - kept.length))].sort((a, b) => a.trait - b.trait);
  return { traits: all.map(({ trait }) => trait), roots: all.map(({ root }) => root) };
}

/** What all traits together add to one gift. */
export function giftOf(traits: readonly number[], gift: GiftKey): number {
  let sum = 0;
  for (const trait of traits) sum += TRAIT_GIFTS[trait][gift];
  return sum;
}

/** What the average person of a people has of every gift. It is part of the numbers of the race already. */
const COMMON = RACES.map((_, race) => {
  const all = Array.from({ length: PERSON.census }, (__, seed) => natureOf(seed * 7919 + 1, race, null, null).traits);
  return Object.fromEntries(GIFTS.map((gift) => [gift, all.reduce((sum, traits) => sum + giftOf(traits, gift), 0) / all.length])) as Record<GiftKey, number>;
});

/** What sets somebody apart from the average of their people. Luck is not shared out: whoever has none has none. */
export const edgeOf = (race: number, traits: readonly number[], gift: GiftKey): number => giftOf(traits, gift) - (gift === 'luck' ? 0 : COMMON[race][gift]);

/** The body feels what somebody is like: all rules that run every tick read these numbers, not the traits, and not the character. */
export function bestow(s: Sim, i: number, { race, traits, temper }: Person): void {
  const { pool } = s.animals;
  const more = edgesOf(temper);
  for (const gift of GIFTS) if (gift !== 'life') pool[gift][i] = edgeOf(race, traits, gift) + more[gift];
}

/** What should have been the end was not: a lucky one gets away, badly hurt. */
export function escape(s: Sim, i: number): void {
  const { pool } = s.animals;
  pool.health[i] = PERSON.escape;
  s.effects.burst('insight', pool.x[i], pool.y[i], 0.5, 1);
  honorBody(s, i, 'escape');
}
