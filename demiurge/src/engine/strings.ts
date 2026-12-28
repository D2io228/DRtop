import { en } from './strings/en';
import { MANY_REALMS } from './strings/names';

/** All player-facing text. English only for now; a second language would be another table. */
export type StrKey = keyof typeof en;
export type StrParams = Record<string, string | number>;

const PARTS = /\{(\w+)\}|\[([^|\]]*)\|([^\]]*)\]/g;

/** "[keeps|keep]" follows the name before it: the Kingdom of Oakford keeps, the Riders of Sukkhot keep. */
export const agree = (text: string, name: string): string => text.replace(/\[([^|\]]*)\|([^\]]*)\]/g, (_, one: string, many: string) => (MANY_REALMS.test(name) ? many : one));

/** Looks up a text, fills in its {placeholders}, and lets the verbs agree with the names. */
export function t(key: StrKey, params?: StrParams): string {
  const text: string = en[key];
  if (!params) return text;
  let last = '';
  return text.replace(PARTS, (match, name: string | undefined, one: string, many: string) => {
    if (name === undefined) return MANY_REALMS.test(last) ? many : one;
    if (!(name in params)) return match;
    const value = params[name];
    // Long numbers are read in groups; the console prints them bare.
    last = typeof value === 'number' && value >= 10_000 && Number.isInteger(value) && !key.startsWith('cmd.') ? value.toLocaleString('en') : String(value);
    return last;
  });
}
