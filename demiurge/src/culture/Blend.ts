import { BLEND, CUSTOMS, HOUSE, VALUES } from '../engine/config';
import { hash01, hash2 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import type { Culture } from './Culture';
import { lawFor } from './Culture';
import { shift } from './Tongues';

/** The two peoples of one town, if both are many and of the same blood; or null. */
export function pairIn(s: Sim, c: City): readonly [Culture, Culture] | null {
  let [a, b]: [Culture | null, Culture | null] = [null, null];
  let [most, next] = [0, 0];
  for (const [id, n] of c.customs) {
    const culture = s.cultures.get(id);
    if (!culture || culture.race !== c.race) continue;
    if (n > most) [a, most, b, next] = [culture, n, a, most];
    else if (n > next) [b, next] = [culture, n];
  }
  return a && b && next >= c.members.length * BLEND.share ? [a, b] : null;
}

/** Years go by in a town of two peoples: their children sing the songs of both. Returns the roots of a new people when it is time, or null. */
export function blend(s: Sim, c: City, years: number): { roots: Pick<Culture, 'race' | 'tongue' | 'shifts' | 'values' | 'law' | 'parent' | 'second' | 'x' | 'y' | 'place' | 'why' | 'because'>; seed: number; pair: readonly [Culture, Culture] } | null {
  const pair = pairIn(s, c);
  c.blend = pair ? c.blend + years : Math.max(0, c.blend - years);
  if (!pair || c.blend < BLEND.years || c.members.length < BLEND.people) return null;
  c.blend = 0;
  const [a, b] = pair;
  const seed = hash2(s.cultures.all.length, a.id * 97 + b.id, s.world.params.seed.value ^ 0x44d1);
  const { tongue, shifts } = shift({ ...a.tongue, people: b.tongue.people, town: b.tongue.town }, seed);
  const values = Float32Array.from(VALUES, (_, n) => (a.values[n] + b.values[n]) / 2 + (hash01(n, seed, 29) - 0.5) * BLEND.sway);
  const law = hash01(seed, 7, 59) < HOUSE.reform ? lawFor(a.race, values, seed) : a.law;
  return { roots: { race: a.race, tongue, shifts, values, law, parent: a.id, second: b.id, x: c.x, y: c.y, place: c.name, why: 'blend', because: '' }, seed, pair };
}

/** Of every custom the child of two peoples keeps one: the older the custom, the rather. */
export function mixCustoms(s: Sim, child: Culture, a: Culture, b: Culture, seed: number): void {
  for (let n = 0; n < CUSTOMS.length; n++) {
    const [one, two] = [s.tick - a.since[n] + 1, s.tick - b.since[n] + 1];
    const from = hash01(n, seed, 71) * (one + two) < one ? a : b;
    child.customs[n] = from.customs[n];
    child.since[n] = from.since[n];
    child.whence[n] = from.id;
  }
}
