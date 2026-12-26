import { t, type StrKey } from '../engine/strings';
import { sumOf, type Reason } from '../realm/Opinions';
import type { Tone } from './model';
import { signedFine } from './stores';

/** One thing that went into a sum. */
export interface Item {
  readonly label: string;
  readonly points: string;
  readonly good: boolean;
}

/** A sum and everything that went into it, the weightiest first. */
export interface Breakdown {
  readonly label: string;
  /** "+12" or "−3". */
  readonly sum: string;
  readonly tone: Tone;
  readonly items: readonly Item[];
}

/** From this on something counts as impossible, whatever else speaks for it. */
const NEVER = -500;

/** "+12" or "−3". */
export const points = (n: number): string => (n < NEVER ? t('why.never') : `${n < 0 ? '−' : '+'}${Math.abs(Math.round(n))}`);

/** Whole numbers that add up to the rounded sum, so that nobody finds a point missing. */
function wholes(parts: readonly number[]): number[] {
  const whole = parts.map(Math.floor);
  let rest = Math.round(parts.reduce((a, b) => a + b, 0)) - whole.reduce((a, b) => a + b, 0);
  const order = parts.map((p, n) => ({ n, part: p - whole[n] })).sort((a, b) => b.part - a.part);
  for (const { n } of order) if (rest-- > 0) whole[n]++;
  return whole;
}

/** How good an opinion is. */
export const feeling = (n: number): Tone => (n >= 12 ? 'good' : n > -18 ? 'fair' : 'bad');

/** `fine`: a tenth of a point counts, for what happens slowly. */
export function breakdown<K extends string>(label: string, reasons: ReadonlyArray<Reason<K>>, word: (key: K) => StrKey, tone: (sum: number) => Tone = feeling, fine = false): Breakdown {
  const sum = sumOf(reasons);
  const unit = fine ? 10 : 1;
  const shown = wholes(reasons.map((r) => r.points * unit)).map((n) => n / unit);
  const say = fine ? signedFine : points;
  return {
    label, sum: say(sum), tone: tone(sum),
    items: reasons
      .map((r, n) => ({ label: t(word(r.key)), worth: shown[n] }))
      .filter(({ worth }) => worth !== 0)
      .sort((a, b) => Math.abs(b.worth) - Math.abs(a.worth))
      .map(({ label: text, worth }) => ({ label: text, points: say(worth), good: worth > 0 })),
  };
}
