import type { City } from '../civ/City';
import { PLAGUE_KINDS, PLAGUES, type PlagueKind } from '../engine/config';
import { FEVER_NAMES, RISING_NAMES } from '../engine/strings/names';
import { hash01, hash2 } from '../engine/Rng';

/** Why a plague began. */
export type OriginKey = 'crowd' | 'famine' | 'war' | 'beasts' | 'god' | 'grave' | 'field';

/** A place it has come to. */
export interface Town {
  readonly city: number;
  readonly name: string;
  readonly since: number;
  /** Record of whoever brought it, 0 = nobody knows. */
  readonly by: number;
  dead: number;
}

/** One sickness on its way through the world, from the first patient to the last. */
export interface Plague {
  readonly id: number;
  /** Number of PLAGUE_KINDS. */
  readonly kind: number;
  readonly name: string;
  readonly since: number;
  /** Where it began: city (0 = in the wild), its name, and the reason. */
  readonly x: number;
  readonly y: number;
  readonly city: number;
  readonly place: string;
  readonly why: OriginKey;
  /** Record of the first patient, 0 = there was none. */
  readonly patient: number;
  /** How much worse than others of its kind, in points of health. */
  readonly strain: number;
  readonly towns: Town[];
  /** Sick right now, and all in all: caught it, died of it, got well again. */
  sick: number;
  caught: number;
  dead: number;
  well: number;
  /** The dead: risen, struck down, and still walking. */
  risen: number;
  felled: number;
  walking: number;
  /** Tick at which it was over, or -1. */
  over: number;
}

/** What somebody has been through, or is. */
export interface Ill {
  readonly plague: number;
  readonly since: number;
  /** Record of whoever they have it from, 0 = nobody. */
  readonly by: number;
  /** -1 = a light case … 1 = a bad one. */
  readonly luck: number;
  /** Ticks of the first cough and of the last. */
  readonly from: number;
  readonly until: number;
  /** Tick at which it was over, one way or the other; -1 = not yet. */
  end: number;
}

/** Somebody who did not stay in the grave. */
export interface Afterlife {
  readonly plague: number;
  readonly since: number;
  /** Tick at which they found peace, -1 = they still walk; and who saw to it. */
  until: number;
  by: number;
}

export const kindOf = ({ kind }: Plague): PlagueKind => PLAGUE_KINDS[kind];

/** People have a name for everything that frightens them. No two are alike in one world. */
export function nameFor(all: ReadonlyArray<Plague | null>, kind: number, seed: number): string {
  const names = kind === 0 ? FEVER_NAMES : RISING_NAMES;
  for (let n = 0; n < 40; n++) {
    const name = names[0][hash2(n, 1, seed) % names[0].length].replace('{}', names[1][hash2(n, 2, seed) % names[1].length]);
    if (!all.some((other) => other?.name === name)) return name;
  }
  return names[1][seed % names[1].length];
}

export function makePlague(all: ReadonlyArray<Plague | null>, kind: number, tick: number, x: number, y: number, home: City | null, why: OriginKey, patient: number, world: number): Plague {
  const id = all.length;
  const seed = hash2(id, tick, world ^ 0x51c7);
  return {
    id, kind, name: nameFor(all, kind, seed), since: tick, x, y, city: home?.id ?? 0, place: home?.name ?? '', why, patient,
    strain: Math.round((hash01(id, 3, seed) * 2 - 1) * PLAGUES[kind].strain), towns: [], sick: 0, caught: 0, dead: 0, well: 0, risen: 0, felled: 0, walking: 0, over: -1,
  };
}
