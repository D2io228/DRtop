import { CAUSES, TICKS_PER_YEAR, WAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { sumOf } from '../realm/Opinions';
import { standing, weariness, weighPeace } from '../realm/Peace';
import { treatyOf } from '../realm/Treaty';
import type { Side, War } from '../realm/Wars';
import { breakdown, type Breakdown } from './breakdown';
import { courseOf, dateOf, tell, type CourseLine } from './course';
import { groundsOf, type Grounds } from './grounds';
import { years } from './tile';

export interface Fighter {
  readonly id: number;
  readonly name: string;
  readonly color: number;
}

/** One war, and everything behind it. */
export interface WarView {
  readonly id: number;
  /** Goal, cause and age in one line. */
  readonly note: string;
  /** Both sides, those who lead them first: attackers, defenders. */
  readonly sides: readonly [readonly Fighter[], readonly Fighter[]];
  readonly score: number;
  readonly standing: Breakdown;
  /** What spoke for it on the day it was declared; null = nobody was asked. */
  readonly why: Grounds | null;
  /** Per leader: how tired they are, and whether they would make peace. */
  readonly moods: readonly Breakdown[];
  /** What a peace of today would bring. */
  readonly treaty: readonly string[];
  /** What has happened so far, the latest first. */
  readonly course: readonly CourseLine[];
}

/** A war that is over. */
export interface PastWarView {
  readonly id: number;
  readonly names: readonly [string, string];
  readonly colors: readonly [number, number];
  /** "Spring 31 to Winter 33". */
  readonly span: string;
  /** How it ended, in a sentence. */
  readonly end: string;
  readonly course: readonly CourseLine[];
}

function termsOf(s: Sim, war: War): string[] {
  const { winner, terms } = treatyOf(s, war);
  if (winner === null || terms.length === 0) return [t('wars.treaty.none', { years: WAR.truce })];
  const [to, from] = [s.wars.leader(s, war, winner)?.name ?? '', s.wars.leader(s, war, winner === 0 ? 1 : 0)?.name ?? ''];
  return terms.map((term) =>
    term.kind === 'city' ? t('wars.treaty.city', { city: term.name, to: s.kingdoms.get(term.to)?.name ?? to }) : t(`wars.treaty.${term.kind}`, { from, to, years: WAR.tribute }));
}

export function warView(s: Sim, war: War): WarView {
  const side = (n: Side): Fighter[] => war.parties.filter((p) => p.side === n).map(({ kingdom, name, color }) => ({ id: kingdom, name, color }));
  const points = standing(s, war);
  const sides = [side(0), side(1)] as const;
  const moods = ([0, 1] as const).flatMap((n) => {
    const k = s.wars.leader(s, war, n);
    if (!k) return [];
    const { name } = k;
    const tired = weariness(s, war, k);
    return [
      { ...breakdown(t('wars.weary', { name }), tired, (key) => `weary.${key}`, (sum) => (sum < 25 ? 'good' : sum < 60 ? 'fair' : 'bad')), sum: t('wars.weary.of', { n: Math.round(sumOf(tired)) }) },
      breakdown(t('wars.peace', { name }), weighPeace(s, war, k), (key) => `peace.${key}`, (sum) => (sum >= 0 ? 'good' : 'bad')),
    ];
  });
  return {
    id: war.id, sides, moods, why: groundsOf(s, 'war.declared', { cause: CAUSES.indexOf(war.cause), because: war.because }), treaty: termsOf(s, war), course: courseOf(war),
    note: t('wars.note', { goal: t(`wars.goal.${war.goal}`, { city: war.prizeName }), cause: t(`cause.${war.cause}`), age: years(Math.max(1, Math.floor((s.tick - war.since) / TICKS_PER_YEAR))) }),
    score: Math.max(-100, Math.min(100, sumOf(points))),
    standing: breakdown(t('wars.standing', { name: sides[0][0]?.name ?? '' }), points, (key) => `standing.${key}`),
  };
}

/** All wars, or those of one kingdom; the oldest first. */
export const warViews = (s: Sim, kingdom = 0): WarView[] => (kingdom === 0 ? s.wars.list : s.wars.of(kingdom)).map((war) => warView(s, war));

/** The wars that are remembered, or those of one kingdom; the latest first. */
export function pastWars(s: Sim, kingdom = 0): PastWarView[] {
  const views: PastWarView[] = [];
  for (const war of s.wars.past) {
    const course = courseOf(war);
    // Who has died out is no longer among the parties, but the declaration names both.
    const { from, to } = war.course[0]?.data ?? {};
    const end = war.course.findLast(({ type }) => type === 'war.ended')?.data;
    if (!end || (kingdom !== 0 && !war.parties.some((p) => p.kingdom === kingdom))) continue;
    const [first, last] = [dateOf(war.since), dateOf(war.ended)];
    const colorOf = (side: Side): number => war.parties.find((p) => p.side === side)?.color ?? 0;
    views.push({
      id: war.id, names: [String(from), String(to)], colors: [colorOf(0), colorOf(1)], course,
      span: t(first === last ? 'wars.past.on' : 'wars.past.span', { from: first, to: last }), end: tell('war.ended', end),
    });
  }
  return views;
}
