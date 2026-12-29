import { FIRST_RACE, RACES, SPECIES, UNDEAD_DEF, type RaceDef, type RaceKey, type SpeciesDef, type SpeciesKey } from '../engine/config';
import type { SoundId } from '../engine/Effects';

/** Species numbers as flat tables for the hot loops: animals first, then peoples, then the dead. */
export type KindKey = SpeciesKey | RaceKey | 'undead';
export const DEFS = [...SPECIES, ...RACES, UNDEAD_DEF] as ReadonlyArray<SpeciesDef & { key: KindKey }>;
export const raceOf = (kind: number): RaceDef => RACES[kind - FIRST_RACE];
export const SWIMS = Uint8Array.from(DEFS, (d) => (d.aquatic ? 1 : 0));
export const WALK = Float32Array.from(DEFS, (d) => d.walk);
export const RUN = Float32Array.from(DEFS, (d) => d.run);
export const ACCEL = Float32Array.from(DEFS, (d) => d.accel);
export const TURN = Float32Array.from(DEFS, (d) => d.turn);
export const STRIDE = Float32Array.from(DEFS, (d) => d.stride);
export const SOCIAL = Float32Array.from(DEFS, (d) => d.social);
export const MATURITY = Float32Array.from(DEFS, (d) => d.maturity);
export const MASS = Float32Array.from(DEFS, (d) => d.mass);
/** Its call. */
export const VOICE: readonly SoundId[] = ['rabbit', 'sheep', 'deer', 'wolf', 'bear', 'fish', 'horse', 'human', 'elf', 'dwarf', 'orc', 'groan'];
