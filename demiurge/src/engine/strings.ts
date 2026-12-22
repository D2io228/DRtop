import { en } from './strings/en';

/** All player-facing text. English only for now; a second language would be another table. */
export type StrKey = keyof typeof en;
export type StrParams = Record<string, string | number>;

/** Looks up a text and fills in its {placeholders}. */
export function t(key: StrKey, params?: StrParams): string {
  const text: string = en[key];
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}
