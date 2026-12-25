import { FATES, JOB } from '../engine/config';
import type { Kingdom } from '../civ/Kingdoms';
import type { Creatures } from '../sim/Creatures';

const { discord, inspire } = FATES;

/** Is somebody out of their mind, so that they fight whoever is near? A mad ruler sends others. */
export const raves = ({ mad, job }: Creatures, i: number, tick: number): boolean => mad[i] > tick && job[i] !== JOB.ruler;

/** What is left of something that grows weaker in its last years. */
const left = (years: number, wanes: number): number => Math.min(1, years / wanes);

/** Points of loyalty that quarrels take from the cities of a kingdom, and that a god's fire gives them. */
export const quarrelOf = (k: Kingdom): number => discord.loyalty * left(k.discord, discord.wanes);
export const fervorOf = (k: Kingdom): number => inspire.loyalty * left(k.inspired, inspire.wanes);

/** Factor for what the people of a kingdom do with a sword, or with their hands. */
export const zestOf = (k: Kingdom | null, of: 'might' | 'toil'): number => (k && k.inspired > 0 ? inspire[of] : 1);
