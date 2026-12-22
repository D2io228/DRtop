import { hash2 } from './Rng';

/** What the player sees (`label`) and what the generators use (`value`, 32-bit). */
export interface Seed {
  readonly label: string;
  readonly value: number;
}

const MAX_SEED = 0xffffffff;
const MAX_LABEL = 32;

/** Whole numbers are used as they are; anything else is a word and gets hashed (case-insensitive). */
export function parseSeed(text: string): Seed | null {
  const label = text.trim().replace(/\s+/g, ' ').slice(0, MAX_LABEL);
  if (label === '') return null;
  if (/^\d{1,10}$/.test(label) && Number(label) <= MAX_SEED) {
    const value = Number(label);
    return { label: String(value), value };
  }
  const word = label.normalize('NFC').toLowerCase();
  let value = word.length;
  for (let i = 0; i < word.length; i++) value = hash2(value, word.charCodeAt(i), i);
  return { label, value };
}

/** A fresh seed for a new session. The only place where the game reads outside entropy. */
export function freshSeed(): Seed {
  const value = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000_000;
  return { label: String(value), value };
}
