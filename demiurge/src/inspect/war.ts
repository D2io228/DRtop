import { TICKS_PER_YEAR, WAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { sumOf } from '../realm/Opinions';
import { standing, weariness, weighPeace } from '../realm/Peace';
import { treatyOf } from '../realm/Treaty';
import type { Side, War } from '../realm/Wars';
import { breakdown, type Breakdown } from './breakdown';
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
  /** Per leader: how tired they are, and whether they would make peace. */
  readonly moods: readonly Breakdown[];
  /** What a peace of today would bring. */
  readonly treaty: readonly string[];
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
    id: war.id, sides, moods, treaty: termsOf(s, war),
    note: t('wars.note', { goal: t(`wars.goal.${war.goal}`, { city: war.prizeName }), cause: t(`cause.${war.cause}`), age: years(Math.max(1, Math.floor((s.tick - war.since) / TICKS_PER_YEAR))) }),
    score: Math.max(-100, Math.min(100, sumOf(points))),
    standing: breakdown(t('wars.standing', { name: sides[0][0]?.name ?? '' }), points, (key) => `standing.${key}`),
  };
}

/** All wars, or those of one kingdom; the oldest first. */
export const warViews = (s: Sim, kingdom = 0): WarView[] => (kingdom === 0 ? s.wars.list : s.wars.of(kingdom)).map((war) => warView(s, war));
