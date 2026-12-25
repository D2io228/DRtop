import { CITY } from '../engine/config';
import { foodOf, hungerOf, wonFood, type City } from './City';

/** What keeps a settlement from growing. Children are only born when nothing does. */
export const BLOCKER = { beds: 1, larder: 2, harvest: 4, parents: 8 } as const;

/** All reasons together, as bits. */
export function blockersOf(c: City): number {
  const hunger = hungerOf(c);
  const food = foodOf(c);
  let found = 0;
  if (c.members.length >= c.beds) found |= BLOCKER.beds;
  if (food < hunger * CITY.birthFood) found |= BLOCKER.larder;
  // Small camps live from hand to mouth; larger places must win what they eat.
  if (c.members.length > CITY.careful && wonFood(c) < hunger * CITY.surplus && food < hunger * CITY.reserve) found |= BLOCKER.harvest;
  if (c.couples < 1) found |= BLOCKER.parents;
  return found;
}
