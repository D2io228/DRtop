import type { FeatKey } from './feats';

/** What somebody is remembered for. Order is the order of the buttons. */
export const CALLINGS = ['crown', 'sword', 'faith', 'craft'] as const;
export type Calling = (typeof CALLINGS)[number];

/** Which deeds belong to which calling. */
export const CALLING_OF: Record<FeatKey, Calling> = {
  crown: 'crown', throne: 'crown', reign: 'crown', peace: 'crown', war: 'crown', pact: 'crown',
  dragon: 'sword', stood: 'sword', champion: 'sword', foe: 'sword', beast: 'sword', battle: 'sword', defeat: 'sword', deserter: 'sword', discovery: 'craft', insight: 'craft', fought: 'sword', city: 'sword', freed: 'sword', raid: 'sword', escape: 'sword', undead: 'sword',
  faith: 'faith', convert: 'faith',
  settler: 'craft', master: 'craft', age: 'craft', built: 'craft', journey: 'craft',
};

export const LEGENDS = {
  /** Renown from which on somebody is one of the notable people, and is never forgotten. */
  from: 22,
  /** People in the list at once, and how many more with every click. */
  page: 40,
  /** Greatest deeds told in one breath. */
  deeds: 3,
  /** Pictures of the family in a story at most. */
  family: 24,
} as const;

/** Portraits, in art pixels. */
export const PORTRAIT = {
  /** Width and height. */
  size: 20,
  /** Row of the feet, and the first row of the ground. */
  feet: 17,
  ground: 16,
  /** Middle and radius of the sun behind a legend. */
  sun: [10, 8.5, 7.6],
  /** How far the colors of the kingdom fade into the dark behind somebody, and the light of the sun with them; one star in so many pixels. */
  shade: 0.55,
  dusk: 0.3,
  stars: 41,
  /** Pictures kept ready. */
  kept: 400,
} as const;
