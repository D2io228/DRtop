import { FATES, JOB, TICKS_PER_SEASON } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { Kingdom } from '../civ/Kingdoms';
import { heroesOf } from '../realm/Heroes';
import type { InspectorModel, InspectorRow } from './model';
import { fullName } from './names';
import { years } from './tile';

/** One hero in the panel of a kingdom. */
export interface HeroRow {
  readonly handle: number;
  readonly name: string;
  readonly note: string;
}

const seasons = (ticks: number): string => {
  const n = Math.max(1, Math.ceil(ticks / TICKS_PER_SEASON));
  return t(n === 1 ? 'inspect.seasons.one' : 'inspect.seasons', { n });
};

const felled = (n: number): string => (n === 0 ? '' : t(n === 1 ? 'kingdoms.heroes.one' : 'kingdoms.heroes.many', { n }));

/** All heroes of a kingdom, and what they are doing. */
export function heroRows(s: Sim, k: Kingdom): HeroRow[] {
  const { pool } = s.animals;
  return heroesOf(s, k).map((i) => {
    const army = s.armies.get(pool.army[i]);
    const done = { felled: felled(pool.kills[i]) };
    const note = pool.job[i] === JOB.ruler ? t('kingdoms.heroes.rules', done)
      : army && army.general === pool.handle(i) ? t('kingdoms.heroes.leads', { ...done, goal: army.goalName })
        : t('kingdoms.heroes.guards', { ...done, city: s.cities.get(pool.city[i])?.name ?? k.name });
    return { handle: pool.handle(i), name: fullName(s.folk.of(s, i)), note };
  });
}

/** What makes a hero of one person; nothing for everybody else. */
export function heroSection(s: Sim, i: number): InspectorModel['sections'] {
  const { pool } = s.animals;
  if (pool.hero[i] === 0) return [];
  const n = Math.round(FATES.hero.force);
  return [{
    label: t('hero.section'),
    rows: [
      { label: t('hero.serves'), value: s.kingdoms.get(s.cities.get(pool.city[i])?.realm ?? 0)?.name ?? '' },
      { label: t('hero.deeds'), value: t('hero.deeds.of', { n }), why: t('hero.deeds.why', { n }) },
      { label: t('hero.felled'), value: String(pool.kills[i]), why: t('hero.felled.why') },
    ],
  }];
}

/** Somebody who is not themselves at the moment. */
export function madnessRows(s: Sim, i: number): InspectorRow[] {
  const { pool } = s.animals;
  if (pool.mad[i] <= s.tick) return [];
  return [{ label: t('inspect.madness'), value: t('inspect.fate.years', { years: seasons(pool.mad[i] - s.tick) }), tone: 'bad', why: t(pool.job[i] === JOB.ruler ? 'inspect.madness.ruler.why' : 'inspect.madness.why') }];
}

/** What a god has done to a whole kingdom, and for how long. */
export function realmFates(k: Kingdom): InspectorRow[] {
  const rows: InspectorRow[] = [];
  for (const [key, time, tone] of [['inspired', k.inspired, 'good'], ['discord', k.discord, 'bad']] as const) {
    if (time > 0) rows.push({ label: t(`kingdoms.${key}`), value: t('inspect.fate.years', { years: years(Math.max(1, Math.ceil(time))) }), tone, why: t(`kingdoms.${key}.why`) });
  }
  return rows;
}
