import type { Rng } from '../engine/Rng';

/** Syllable sets with different tempers; one set is used per name, so names sound of a piece. */
const VOICES = [
  { start: ['Vel', 'Ael', 'Lu', 'Syl', 'Ela', 'Ny', 'Fae', 'Ori', 'Ise', 'Mir'], middle: ['mo', 'li', 'the', 'ra', 'se', 'lo', 'na', 'ri'], end: ['ra', 'lis', 'wen', 'nor', 'thil', 'mir', 'sa', 'riel'] },
  { start: ['Kha', 'Dru', 'Gor', 'Tha', 'Bra', 'Mor', 'Ur', 'Zar', 'Kar'], middle: ['ru', 'ga', 'do', 'zu', 'ra', 'ko', 'mu'], end: ['n', 'dun', 'gar', 'th', 'rok', 'zad', 'mar', 'kh'] },
  { start: ['Hal', 'Bryn', 'Ash', 'Wes', 'Thorn', 'El', 'Ros', 'Fen', 'Hol'], middle: ['de', 'en', 'a', 'er', 'o'], end: ['mere', 'wick', 'vale', 'ford', 'land', 'moor', 'reach', 'stead'] },
  { start: ['Ta', 'Ka', 'Mo', 'Ha', 'Na', 'Li', 'Pa', 'Wai'], middle: ['ma', 'lu', 'ke', 'no', 'ra', 'hi', 'to'], end: ['ti', 'nui', 'loa', 'ka', 'mea', 'roa', 'hana'] },
] as const;

const EPITHETS = ['Deep', 'Reach', 'Shore', 'Rise', 'Hollow', 'Crown', 'Expanse', 'Isles'] as const;
const EPITHET_CHANCE = 0.25;
const MIDDLE_CHANCE = 0.45;

function word(rng: Rng): string {
  const voice = rng.pick(VOICES);
  const start = rng.pick<string>(voice.start);
  const middle = rng.chance(MIDDLE_CHANCE) ? rng.pick<string>(voice.middle) : '';
  const raw = start + middle + rng.pick<string>(voice.end);
  // No tripled letters and no clusters nobody can say.
  return raw.replace(/(.)\1\1/g, '$1$1').replace(/([^aeiouy])\1([^aeiouy])/g, '$1$2');
}

/** "Velmora", "Kharun Deep". */
export function worldName(rng: Rng): string {
  const name = word(rng);
  return rng.chance(EPITHET_CHANCE) ? `${name} ${rng.pick(EPITHETS)}` : name;
}

/** Bare name of a lake; the interface adds the word around it. */
export function lakeName(rng: Rng): string {
  return word(rng);
}
