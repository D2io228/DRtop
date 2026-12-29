import type { FormKey } from '../engine/config';
import type { EventData } from '../engine/EventBus';
import { t, type StrKey } from '../engine/strings';

export const formName = (key: FormKey): string => t(`form.${key}`);

/** "a hereditary monarchy", "an empire", "a union of tribes". */
export function articled(name: string): string {
  const word = name.toLowerCase();
  return `${/^[aeio]/.test(word) ? 'an' : 'a'} ${word}`;
}

/** "Land: private land". */
export const lawName = (d: EventData): string => `${t(`law.topic.${String(d.law)}` as StrKey)}: ${t(`law.${String(d.law)}.${String(d.choice)}` as StrKey).toLowerCase()}`;
