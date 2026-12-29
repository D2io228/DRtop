import { CLANS, DOMAINS, TICKS_PER_YEAR, type ClanAimKey } from '../engine/config';
import type { Reason } from '../realm/Opinions';

/** Many families of one name that act together. */
export interface Clan {
  readonly id: number;
  readonly line: number;
  readonly name: string;
  readonly race: number;
  readonly since: number;
  /** Record of the one who speaks for all of them, and who did so before: name and first tick. */
  head: number;
  readonly heads: Array<{ readonly person: number; readonly name: string; readonly since: number }>;
  /** Town where most of them live. */
  seat: number;
  living: number;
  families: number;
  noble: boolean;
  crowned: boolean;
  /** All their purses and the common chest, in worth of grain. */
  wealth: number;
  chest: number;
  /** Their share of every domain of their town, and the one they are known for (-1 = none). */
  readonly share: Float32Array;
  domain: number;
  power: number;
  aim: ClanAimKey;
  /** The clan it is about, 0 = none; what spoke for it. */
  whom: number;
  why: ReadonlyArray<Reason>;
  ended: number;
}

/** What two clans remember of each other. */
export type RootKey = keyof typeof CLANS.events;
/** What lies between two clans all the time. */
export type BondKey = 'kin' | 'faith' | 'creed' | 'culture' | 'rivals' | 'realm' | 'friend' | 'foe' | 'temper';

export interface Pact {
  readonly a: number;
  readonly b: number;
  warmth: number;
  /** From the last look: what lies between them. */
  bonds: ReadonlyArray<Reason<BondKey>>;
  readonly roots: Array<{ readonly key: RootKey; points: number; readonly tick: number }>;
  /** Tick at which blood was sworn, -1 = no feud; dead since then. */
  feud: number;
  dead: number;
}

export function newClan(id: number, line: { readonly id: number; readonly name: string; readonly race: number }, tick: number): Clan {
  return {
    id, line: line.id, name: line.name, race: line.race, since: tick, head: 0, heads: [], seat: 0, living: 0, families: 0, noble: false, crowned: false, wealth: 0, chest: 0,
    share: new Float32Array(DOMAINS.length), domain: -1, power: 0, aim: 'keep', whom: 0, why: [], ended: -1,
  };
}

export const allied = (pact: Pact | null): boolean => pact !== null && pact.feud < 0 && pact.warmth >= CLANS.allied;
export const atFeud = (pact: Pact | null): boolean => pact !== null && pact.feud >= 0;

/** Forgets a little of what was, and moves toward what should be between them. */
export function drift(pact: Pact, bonds: ReadonlyArray<Reason<BondKey>>, years: number): void {
  pact.bonds = bonds;
  let goal = 0;
  for (const { points } of bonds) goal += points;
  for (let n = pact.roots.length - 1; n >= 0; n--) {
    const root = pact.roots[n];
    root.points *= 1 - Math.min(1, CLANS.forgets * years);
    if (Math.abs(root.points) < 1.5) pact.roots.splice(n, 1);
    else goal += root.points;
  }
  pact.warmth += (Math.max(-100, Math.min(100, goal)) - pact.warmth) * Math.min(1, CLANS.pace * years * 2);
}

export const yearsOf = (since: number, tick: number): number => (tick - since) / TICKS_PER_YEAR;
