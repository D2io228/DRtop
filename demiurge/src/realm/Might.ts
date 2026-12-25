import { JOB, SOLDIER } from '../engine/config';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { forceOf } from '../civ/Supply';

/** What a grown person without training is worth in a fight, compared with a soldier. */
const PEASANT = 0.12;

/** Fighting strength of a city: its soldiers, their weapons and training, and everybody who can hold a pitchfork. */
export const strengthOf = (c: City): number =>
  c.jobs[JOB.soldier] * SOLDIER.force * (1 + forceOf(c)) * (1 + c.drill * SOLDIER.drill) + c.adults * PEASANT;

/** Of a whole kingdom. */
export function mightOf(k: Kingdom): number {
  let sum = 0;
  for (const c of k.cities) sum += strengthOf(c);
  return Math.max(0.5, sum);
}
