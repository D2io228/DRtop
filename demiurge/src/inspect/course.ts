import { seasonOf, yearOf } from '../engine/Calendar';
import { CAUSES } from '../engine/config';
import type { EventData, GameEvent } from '../engine/EventBus';
import { t } from '../engine/strings';
import type { ToastTone } from '../engine/Toasts';
import type { Chapter } from '../realm/Course';
import type { War } from '../realm/Wars';

/** One thing that happened in a war. */
export interface CourseLine {
  readonly key: string;
  /** "Spring 31". */
  readonly when: string;
  readonly text: string;
  readonly tone: ToastTone;
  /** Where it happened; null when there is no such place any more. */
  readonly at: { readonly x: number; readonly y: number } | null;
}

export const dateOf = (tick: number): string => t('date', { season: t(`season.${seasonOf(tick)}`), year: yearOf(tick) });

/** How a war has ended: the key of the sentence that says it. */
function endOf(d: EventData): string {
  if (d.loser === '') return t(d.winner === '' ? 'toast.war.ended.even' : 'toast.war.ended.alone', d);
  const how = d.throne === 1 ? 'throne' : d.cities !== '' ? 'cities' : d.vassal === 1 ? 'vassal' : d.tribute === 1 ? 'tribute' : 'won';
  if (typeof d.creed === 'string' && d.creed !== '') return t('toast.war.ended.creed', d);
  return t(`toast.war.ended.${how}`, d);
}

const sunkIn = (d: EventData): number => Number(d.sunk) + Number(d.own);
/** "One ship goes down". */
const shipsLost = (d: EventData): string => (sunkIn(d) === 1 ? t('sea.battle.ships.one') : t('sea.battle.ships', { n: sunkIn(d) }));

type Teller = readonly [tone: ToastTone, tell: (d: EventData) => string];

/** What is said about each event of a war, in the news and in its story. */
const TELLERS: Record<Chapter, Teller> = {
  'war.declared': ['danger', (d) => t('toast.war.declared', { ...d, why: t(`cause.${CAUSES[Number(d.cause)]}.for`) })],
  'war.joined': ['warning', (d) => t('toast.war.joined', d)],
  'war.refused': ['info', (d) => t(d.vassal === 1 ? 'toast.war.refused.vassal' : 'toast.war.refused', d)],
  'raid.struck': ['danger', (d) => t('toast.raid.struck', d)],
  'army.marches': ['warning', (d) => t('toast.army.marches', d)],
  'army.home': ['info', (d) => t(d.people === d.raised ? 'toast.army.home.all' : 'toast.army.home', d)],
  'battle.begun': ['danger', (d) => t('toast.battle.begun', d)],
  'battle.ended': ['warning', (d) => t(d.fallen === 0 ? 'toast.battle.ended.bloodless' : 'toast.battle.ended', d)],
  'general.fell': ['warning', (d) => t('toast.general.fell', d)],
  'siege.begun': ['danger', (d) => t('toast.siege.begun', d)],
  'siege.lifted': ['success', (d) => t('toast.siege.lifted', d)],
  'wall.breached': ['danger', (d) => t('toast.wall.breached', d)],
  'city.captured': ['danger', (d) => t(d.from === d.name ? 'toast.city.captured' : 'toast.city.captured.from', d)],
  'city.razed': ['danger', (d) => t('toast.city.razed', d)],
  'city.freed': ['success', (d) => t('toast.city.freed', d)],
  'refugees.fled': ['warning', (d) => t(d.to === '' ? 'toast.refugees.nowhere' : 'toast.refugees', d)],
  'peace.refused': ['warning', (d) => t('toast.peace.refused', d)],
  'war.ended': ['success', endOf],
  'army.landed': ['danger', (d) => t('toast.army.landed', d)],
  'sea.battle': ['warning', (d) => t(sunkIn(d) === 0 ? 'toast.sea.battle.even' : 'toast.sea.battle', { ...d, ships: shipsLost(d) })],
};

export const toneOf = (type: Chapter): ToastTone => TELLERS[type][0];
export const tell = (type: Chapter, data: EventData): string => TELLERS[type][1](data);

/** Stories that have not gone on since they were last told are not told again. */
const told = new WeakMap<War, { readonly last: GameEvent; readonly n: number; readonly lines: readonly CourseLine[] }>();

/** The story of a war, the latest first. */
export function courseOf(war: War): readonly CourseLine[] {
  const { course } = war;
  const last = course.at(-1);
  if (!last) return [];
  const old = told.get(war);
  if (old && old.last === last && old.n === course.length) return old.lines;
  const lines = course.map(({ type, tick, data = {}, x, y }, n): CourseLine => ({
    key: `${tick} ${type} ${n}`, when: dateOf(tick), text: tell(type as Chapter, data), tone: toneOf(type as Chapter), at: x === undefined || y === undefined ? null : { x, y },
  })).reverse();
  told.set(war, { last, n: course.length, lines });
  return lines;
}
