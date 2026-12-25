import { TICKS_PER_YEAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { STATE, type Cause } from '../sim/Creatures';

/** Where a trait comes from. */
export const ROOT = { own: 0, mother: 1, father: 2 } as const;

/** Who somebody is. Begins with the body and outlives it. Others are named by the numbers of their records; 0 = nobody knows. */
export interface Person {
  readonly id: number;
  /** Handle of the body. */
  readonly body: number;
  readonly name: string;
  /** Counted from 0. */
  readonly race: number;
  readonly female: boolean;
  /** Skin and hair: `variant` of the body. */
  readonly looks: number;
  /** Tick of birth; below 0 for those who were grown when the world began. */
  readonly born: number;
  /** Settlement of birth; empty = out in the wild. */
  readonly birthplace: string;
  readonly mother: number;
  readonly father: number;
  readonly children: number[];
  /** Numbers of TRAITS they were born with, and the ROOT of each. */
  readonly traits: readonly number[];
  readonly roots: readonly number[];
  /** Tick of death, or -1; how it came, and where they lived last. */
  died: number;
  cause: Cause | null;
  home: string;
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
