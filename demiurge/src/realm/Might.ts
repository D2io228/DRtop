import { JOB, SOLDIER } from '../engine/config';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { forceOf } from '../civ/Supply';
import type { Reason } from './Opinions';
import { zestOf } from './Touched';

/** What a grown person without training is worth in a fight, compared with a soldier. */
const PEASANT = 0.12;

/** Fighting strength of a city: its soldiers, their weapons and training, and everybody who can hold a pitchfork. */
export const strengthOf = (c: City): number =>
  c.jobs[JOB.soldier] * SOLDIER.force * (1 + forceOf(c)) * (1 + c.drill * SOLDIER.drill) + c.adults * PEASANT;

/** Of a whole kingdom. */
export function mightOf(k: Kingdom): number {
  let sum = 0;
  for (const c of k.cities) sum += strengthOf(c);
  return Math.max(0.5, sum * zestOf(k, 'might'));
}

export type MightKey = 'soldiers' | 'weapons' | 'training' | 'people' | 'inspired';

/** What the fighting strength of a kingdom consists of. */
export function mightReasons(k: Kingdom): Array<Reason<MightKey>> {
  let [soldiers, weapons, training, people] = [0, 0, 0, 0];
  for (const c of k.cities) {
    const bare = c.jobs[JOB.soldier] * SOLDIER.force;
    const armed = bare * (1 + forceOf(c));
    soldiers += bare;
    weapons += armed - bare;
    training += armed * c.drill * SOLDIER.drill;
    people += c.adults * PEASANT;
  }
  const inspired = (soldiers + weapons + training + people) * (zestOf(k, 'might') - 1);
  return [{ key: 'soldiers', points: soldiers }, { key: 'weapons', points: weapons }, { key: 'training', points: training }, { key: 'people', points: people }, { key: 'inspired', points: inspired }];
}
