import { FIRST_RACE, RACES } from '../engine/config';
import { creaturePower } from './life';
import type { PowerDef } from './types';

/** The four peoples, and what a god can do for them and to them. */
export const PEOPLES: readonly PowerDef[] = RACES.map((_, k) => creaturePower(FIRST_RACE + k, 'peoples'));
