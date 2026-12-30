import type { EventData } from '../engine/EventBus';
import type { Sim } from '../engine/Sim';
import type { ToastTone } from '../engine/Toasts';
import type { Entry } from '../chronicle/Chronicle';
import type { IconId } from '../render/icons';
import type { Bearers, TopicId } from './tales';
import { years } from './tile';
import { t, type StrKey, type StrParams } from '../engine/strings';
import { TICKS_PER_YEAR } from '../engine/config';

export type Said = readonly [key: StrKey, words?: StrParams, bearers?: Bearers];
/** What is said about one kind of event, and how it is shown. */
export interface Teller {
  readonly icon: IconId | ((d: EventData) => IconId);
  readonly tone: ToastTone;
  readonly topic: TopicId;
  readonly say: (d: EventData, s: Sim, e: Entry) => Said;
}
export const teller = (icon: Teller['icon'], tone: ToastTone, topic: TopicId, say: Teller['say']): Teller => ({ icon, tone, topic, say });
/** "nobody", "1 person", "12 people". */
export const people = (n: number): string => (n === 0 ? t('tale.nobody') : n === 1 ? t('legend.political.person') : t('legend.political.people', { n: n.toLocaleString('en') }));
export const lasted = (n: number): string => (n < 1 ? t('tale.months') : years(n));

/** "some days", "a month", "7 months", "2 years": how long something took. */
export function timeOf(ticks: number): string {
  const months = Math.round((ticks / TICKS_PER_YEAR) * 12);
  return months < 1 ? t('time.days') : months === 1 ? t('time.month') : months < 24 ? t('time.months', { n: months }) : years(Math.floor(months / 12));
}
