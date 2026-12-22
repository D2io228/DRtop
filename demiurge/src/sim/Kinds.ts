import { SPECIES, type SpeciesDef } from '../engine/config';
import type { SoundId } from '../engine/Effects';

/** Species numbers as flat tables for the hot loops. */
export const DEFS: readonly SpeciesDef[] = SPECIES;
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
export const VOICE: readonly SoundId[] = ['rabbit', 'sheep', 'deer', 'wolf', 'bear', 'fish'];
