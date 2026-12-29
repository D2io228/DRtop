import { FEAT, TICKS_PER_YEAR, type FeatKey } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Belief } from '../faith/Faith';
import type { Afterlife, Ill } from '../plague/Plague';
import type { Memory } from '../mind/Recall';
import type { Guise } from './Guise';
import { STATE, type Cause } from '../sim/Creatures';

/** Where a trait comes from: chance, a parent, or a parent who is the very opposite. Part of the save format: only append. */
export const ROOT = { own: 0, mother: 1, father: 2, notMother: 3, notFather: 4 } as const;

/** How somebody came into this world: with the first people, by birth, or from beyond the horizon. */
export const ORIGIN = { first: 0, born: 1, afar: 2 } as const;

/** Husband or wife. */
export interface Marriage {
  readonly to: number;
  readonly since: number;
  /** Tick at which death ended it; -1 = it lasts. */
  until: number;
  /** Why the two found each other: the strongest reason (MatchKey), who of them looked around, and everything they saw (`because`). */
  readonly why: string;
  readonly by: number;
  readonly because: string;
  /** The parents have chosen, not the two. What this one feels for the other, -100..100; and how it ended. */
  readonly arranged: boolean;
  warmth: number;
  end: '' | 'death' | 'divorce';
}

/** Somebody else, and since when. */
export interface Affair {
  readonly with: number;
  readonly since: number;
}

/** Friend, rival, or on the way there: -100..100. */
export interface Tie {
  readonly with: number;
  warmth: number;
  /** Number of TIE_ROOTS, and the tick since which they are friends or rivals (-1 = neither). */
  root: number;
  since: number;
}

/** Something others talk about. `key` = number of FEATS, `about` = who, what or where. */
export interface Deed {
  readonly key: number;
  readonly about: string;
  /** How often, and the ticks of the first and the last time. */
  n: number;
  readonly first: number;
  last: number;
}

/** Who somebody is. Begins with the body and outlives it. Others are named by the numbers of their records; 0 = nobody knows. */
export interface Person {
  readonly id: number;
  /** Handle of the body. */
  readonly body: number;
  readonly name: string;
  /** Counted from 0. */
  readonly race: number;
  readonly female: boolean;
  /** Number of the culture whose customs they live by; their name keeps the sound of the one they were born into. */
  culture: number;
  /** Skin and hair: `variant` of the body. */
  readonly looks: number;
  /** Tick of birth; below 0 for those who were grown when the world began. */
  readonly born: number;
  /** Settlement of birth; empty = out in the wild. */
  readonly birthplace: string;
  readonly mother: number;
  readonly father: number;
  readonly children: number[];
  /** Who took them in when nobody was left, 0 = nobody had to; and children they have taken in. */
  foster: number;
  readonly fosters: number[];
  /** The family they live with, the line whose name they bear, and that name. */
  family: number;
  line: number;
  surname: string;
  affair: Affair | null;
  /** Number of the ruling house they belong to, 0 = none; and how many generations they are away from a crown. */
  house: number;
  branch: number;
  /** Number of the faith they hold, 0 = none, and how they came to it. */
  faith: number;
  belief: Belief | null;
  /** Can they read? */
  letters: boolean;
  origin: number;
  /** In order; only the last one can still last. */
  readonly marriages: Marriage[];
  readonly ties: Tie[];
  /** Tick until which somebody who has lost husband or wife stays alone. */
  mourns: number;
  /** Numbers of TRAITS they were born with, and the ROOT of each. */
  readonly traits: readonly number[];
  readonly roots: readonly number[];
  /** What they know about each of JOBS, 0..1. */
  readonly skills: Float32Array;
  /** What they are like by now, by TEMPERS, 0..1: born with it, raised to it, and changed by what they live through. */
  readonly temper: Float32Array;
  /** How much of what they need they have, by NEEDS, 0..1; number of AIMS they follow, and since when. */
  readonly needs: Float32Array;
  aim: number;
  aimSince: number;
  /** What they have lived through and not forgotten. */
  readonly memories: Memory[];
  /** What they have done, in order, and what others make of it; number of TITLES they are known by, or -1. */
  readonly deeds: Deed[];
  renown: number;
  title: number;
  /** Sicknesses in order; only the last one can still last. */
  ills: readonly Ill[];
  /** How they looked in the end; null while they live: then the body says it. */
  guise: Guise | null;
  /** What became of them after their death, if they did not stay in the grave. */
  after: Afterlife | null;
  /** Tick of death, or -1; how it came, and where they lived last. */
  died: number;
  cause: Cause | null;
  home: string;
}

/** Nobody is born with an illness: one empty list for all. */
export const HEALTHY: readonly Ill[] = [];

/** How often somebody has done something; `about` = only this. */
export function countOf({ deeds }: Person, key: FeatKey, about?: string): number {
  let sum = 0;
  for (const deed of deeds) if (deed.key === FEAT[key] && (about === undefined || deed.about === about)) sum += deed.n;
  return sum;
}

export const lives = (p: Person): boolean => p.died < 0;

/** Years somebody has lived, or did live. */
export const ageOf = (s: Sim, p: Person): number => ((p.died < 0 ? s.tick : p.died) - p.born) / TICKS_PER_YEAR;

/** Slot of the body of somebody who is alive, or -1. */
export function slotOf(s: Sim, p: Person | null): number {
  if (!p || p.died >= 0) return -1;
  const { pool } = s.animals;
  const i = pool.resolve(p.body);
  return i >= 0 && pool.state[i] !== STATE.dead ? i : -1;
}
