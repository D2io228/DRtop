import { ARM, JOB } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { lengthOf, STAGE, type Army } from '../war/Army';
import type { InspectorModel, InspectorRow } from './model';

/** One army in the list of a kingdom. */
export interface ArmyRow {
  readonly id: number;
  readonly color: number;
  readonly title: string;
  readonly note: string;
}

const WORDS = { [STAGE.muster]: 'armies.muster', [STAGE.march]: 'armies.march', [STAGE.stand]: 'armies.stand', [STAGE.home]: 'armies.home', [STAGE.disband]: 'armies.home' } as const;

/** What an army is doing, in a few words. */
export const doingOf = (army: Army): string =>
  t(army.camps && army.stage === STAGE.march ? 'armies.camp' : WORDS[army.stage as keyof typeof WORDS], { goal: army.goalName, base: army.baseName });

export const armyRows = (s: Sim, kingdom: number): ArmyRow[] =>
  s.armies.of(kingdom).map((army) => ({ id: army.id, color: army.color, title: t('armies.row', { n: army.people, general: army.generalName }), note: doingOf(army) }));

/** The army somebody belongs to; nothing for everybody else. */
export function armySection(s: Sim, i: number): InspectorModel['sections'] {
  const { pool } = s.animals;
  const army = s.armies.get(pool.army[i]);
  if (!army) return [];
  const general = pool.resolve(army.general);
  const praise = general >= 0 && pool.job[general] === JOB.ruler ? 'crown' : army.skill >= 1.05 ? 'good' : army.skill >= 0.85 ? 'fair' : 'poor';
  const rows: InspectorRow[] = [
    { label: t('inspect.army.people'), value: String(army.people), bar: army.people / army.raised, tone: 'plain', why: t('inspect.army.people.why', { n: army.raised, city: army.baseName }) },
    { label: t('inspect.army.general'), value: army.generalName, why: t(`inspect.army.general.${praise}`) },
    { label: t('inspect.army.goal'), value: army.goalName, why: doingOf(army) },
  ];
  if (pool.job[i] !== JOB.ruler) {
    rows.push({ label: t('inspect.army.rank'), value: t((pool.arm[i] & ARM.bow) !== 0 ? 'inspect.army.bow' : 'inspect.army.blade'), why: t((pool.arm[i] & ARM.levy) !== 0 ? 'inspect.army.levy' : 'inspect.army.drilled') });
  }
  rows.push({ label: t('inspect.army.food'), value: pool.rations[i].toFixed(1) });
  return [{ label: t('inspect.army'), rows }];
}

/** The reason to follow the banner, in the words of the one who does. */
export function marching(s: Sim, i: number): string {
  const { pool } = s.animals;
  const army = s.armies.get(pool.army[i]);
  if (!army) return t('mind.wander');
  const { generalName: general, goalName: goal, people } = army;
  if (pool.post[i] === 0) return t('mind.march.alone');
  if (army.stage === STAGE.muster) return t('mind.march.muster', { general, goal });
  if (army.stage >= STAGE.home) return t('mind.march.home');
  if (army.stage === STAGE.stand) return t('mind.march.stand', { goal });
  if (army.camps) return t('mind.march.camp', { goal });
  const n = Math.max(1, Math.round(lengthOf(army) - army.along));
  return pool.post[i] === 1 ? t('mind.march.lead', { people: people - 1, goal, n }) : t('mind.march.out', { general, goal, n });
}
