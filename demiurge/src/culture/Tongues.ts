import { DRIFT, RACES } from '../engine/config';
import { hash01, hash2 } from '../engine/Rng';
import { SHIFTS, TONGUES, type Tongue } from '../engine/strings/names';

/** Parts of a language that are made of syllables. */
const LISTS = ['start', 'female', 'male', 'place', 'town', 'people'] as const;
/** So many of each a single culture uses; the rest of the family belongs to its cousins. */
const PART = { start: 13, female: 7, male: 7, place: 12, town: 7, people: 2 } as const;
/** Beginnings of names a culture makes up from its own sounds. */
const COINED = 5;

/** `n` of a list, drawn by a number of their own, in the order of the list. */
function some(list: readonly string[], n: number, seed: number): string[] {
  const rank = list.map((_, k) => hash01(k, seed, 911));
  const last = [...rank].sort((a, b) => a - b)[Math.min(n, list.length) - 1];
  return list.filter((_, k) => rank[k] <= last);
}

/** The sound with which a syllable begins, and the rest of it. */
const cut = (syllable: string): [string, string] => {
  const [head] = /^(qu|[^aeiouy]*)/i.exec(syllable) ?? [''];
  return [head, syllable.slice(head.length).toLowerCase()];
};
const capital = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

/** New syllables out of the sounds of old ones: Bal and Dor make Bor and Dal. */
function coin(list: readonly string[], n: number, seed: number): string[] {
  const made = new Set<string>();
  for (let k = 0; k < n * 4 && made.size < n; k++) {
    const [head] = cut(list[hash2(k, 1, seed) % list.length]);
    const [, tail] = cut(list[hash2(k, 2, seed) % list.length]);
    const word = capital(head.toLowerCase() + tail);
    if (word.length > 1 && head !== '' && tail !== '' && !list.includes(word)) made.add(word);
  }
  return [...made];
}

/** How many families of languages a people has. */
export const familiesOf = (race: number): number => TONGUES[RACES[race].key].length;

/** The language of a culture that begins with the world: its part of a family, and names nobody else has. */
export function forge(race: number, family: number, seed: number): Tongue {
  const root = TONGUES[RACES[race].key][family];
  const part = Object.fromEntries(LISTS.map((key, k) => [key, some(root[key], PART[key], hash2(seed, k, 401))])) as Record<(typeof LISTS)[number], string[]>;
  const [title] = some(root.realm.filter((form) => form !== '{name}'), 1, hash2(seed, 9, 401));
  return { ...part, start: [...part.start, ...coin(part.start, COINED, seed)], realm: [title, title, '{name}'] };
}

/** One sound for another. A t is no t in front of an h, and an h of its own stands at the beginning or after a vowel. */
const swap = (word: string, from: string, to: string): string =>
  from === 'h' ? word.replace(/(^|[aeiouy])h/g, `$1${to}`) : from.length === 1 ? word.replace(new RegExp(`${from}(?!h)`, 'g'), to) : word.split(from).join(to);

const change = (word: string, from: string, to: string): string => {
  const next = swap(word.toLowerCase(), from, to);
  // A syllable nobody could say any more stays as it was.
  if (next.length < 1 || !/[aeiouy]/.test(next) || /[^aeiouy]{4}/.test(next)) return word;
  return word.charAt(0) === word.charAt(0).toUpperCase() ? capital(next) : next;
};

export interface Daughter {
  readonly tongue: Tongue;
  /** What has changed, in pairs from and to. */
  readonly shifts: ReadonlyArray<readonly [string, string]>;
}

/** The language of people who have lived apart: some sounds have changed everywhere, some names have come up. */
export function shift(mother: Tongue, seed: number): Daughter {
  const shifts: Array<readonly [string, string]> = [];
  let tongue = mother;
  for (let k = 0; k < SHIFTS.length * 3 && shifts.length < DRIFT.shifts; k++) {
    const next = SHIFTS[hash2(k, 5, seed) % SHIFTS.length];
    const [from, to] = next;
    // No sound changes twice, and none comes back.
    if (shifts.some(([a, b]) => a === from || b === from || a === to || (to !== '' && a.includes(to)) || a.includes(from) || from.includes(a) || b.includes(from))) continue;
    const words = LISTS.flatMap((key) => tongue[key]);
    const share = words.filter((word) => change(word, from, to) !== word).length / words.length;
    if (share < 0.07 || share > 0.45) continue;
    shifts.push(next);
    tongue = { ...tongue, ...Object.fromEntries(LISTS.map((key) => [key, [...new Set(tongue[key].map((word) => change(word, from, to)))]])) };
  }
  return { tongue: { ...tongue, start: [...new Set([...tongue.start, ...coin(tongue.start, 2, seed)])] }, shifts };
}

/** Two syllables as one word: no sound three times in a row, no vowel twice where they meet. */
export function join(a: string, b: string): string {
  const [x, y] = [a.slice(-1).toLowerCase(), b.charAt(0)];
  if (x === y && (/[aeiouy]/.test(x) || a.slice(-2, -1).toLowerCase() === x || b.charAt(1) === y)) return a + b.slice(1);
  return a + b;
}

/** "Oakfolk": where a vowel meets a vowel, the first one goes. */
export const nameOfPeople = (root: string, end: string): string => (/[aeiou]$/i.test(root) && /^[aeiou]/.test(end) && root.length > 2 ? root.slice(0, -1) + end : join(root, end));
