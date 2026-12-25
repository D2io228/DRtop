import { ARM, BATTLE, JOB } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { sumOf } from '../realm/Opinions';
import { lengthOf, STAGE, type Army } from '../war/Army';
import { PHASE } from '../war/Battles';
import { moraleOf } from '../war/Morale';
import { breakdown, type Breakdown } from './breakdown';
import type { InspectorModel, InspectorRow, Tone } from './model';

/** One army in the list of a kingdom. */
export interface ArmyRow {
  readonly id: number;
  readonly color: number;
  readonly title: string;
  readonly note: string;
  /** "Morale: 64 of 100", and why. */
  readonly morale: Breakdown;
}

const WORDS = { [STAGE.muster]: 'armies.muster', [STAGE.march]: 'armies.march', [STAGE.stand]: 'armies.stand', [STAGE.home]: 'armies.home', [STAGE.disband]: 'armies.home', [STAGE.rout]: 'armies.rout' } as const;
const FIGHTS = { [PHASE.deploy]: 'armies.battle.deploy', [PHASE.closing]: 'armies.battle.closing', [PHASE.melee]: 'armies.battle.melee', [PHASE.chase]: 'armies.battle.chase' } as const;

const heart = (n: number): Tone => (n >= 55 ? 'good' : n >= BATTLE.morale.breaks + 12 ? 'fair' : 'bad');
const percent = (s: Sim, army: Army): number => Math.max(0, Math.min(100, Math.round(sumOf(moraleOf(s, army)))));
/** What holds an army together. */
export function moraleView(s: Sim, army: Army): Breakdown {
  const n = percent(s, army);
  return { ...breakdown(t('armies.morale', { n }), moraleOf(s, army), (key) => `morale.${key}`, heart), tone: heart(n) };
}

/** What an army is doing, in a few words. */
export function doingOf(s: Sim, army: Army): string {
  const battle = s.battles.get(army.battle);
  if (battle) return t(FIGHTS[battle.phase as keyof typeof FIGHTS]);
  const word = army.foe !== 0 && army.stage < STAGE.stand ? 'armies.relief' : army.camps && army.stage === STAGE.march ? 'armies.camp' : WORDS[army.stage as keyof typeof WORDS];
  return t(word, { goal: army.goalName, base: army.baseName });
}

export const armyRows = (s: Sim, kingdom: number): ArmyRow[] =>
  s.armies.of(kingdom).map((army) => ({ id: army.id, color: army.color, title: t('armies.row', { n: army.people, general: army.generalName }), note: doingOf(s, army), morale: moraleView(s, army) }));

/** The army somebody belongs to; nothing for everybody else. */
export function armySection(s: Sim, i: number): InspectorModel['sections'] {
  const { pool } = s.animals;
  const army = s.armies.get(pool.army[i]);
  if (!army) return [];
  const general = pool.resolve(army.general);
  const praise = general >= 0 && pool.job[general] === JOB.ruler ? 'crown' : army.skill >= 1.05 ? 'good' : army.skill >= 0.85 ? 'fair' : 'poor';
  const morale = moraleView(s, army);
  const n = percent(s, army);
  const rows: InspectorRow[] = [
    { label: t('inspect.army.people'), value: String(army.people), bar: army.people / army.raised, tone: 'plain', why: t('inspect.army.people.why', { n: army.raised, city: army.baseName }) },
    { label: t('inspect.army.general'), value: army.generalName, why: t(`inspect.army.general.${praise}`) },
    { label: t('inspect.army.goal'), value: army.goalName, why: doingOf(s, army) },
    { label: t('inspect.army.morale'), value: t('inspect.army.morale.of', { n }), bar: n / 100, tone: morale.tone, why: morale.items.slice(0, 3).map(({ label, points }) => `${label} ${points}`).join(', ') },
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
  if (army.stage === STAGE.rout) return t('mind.march.rout');
  if (army.battle !== 0) return t('mind.march.battle', { goal, n: Math.round(army.morale) });
  if (army.stage === STAGE.muster) return t('mind.march.muster', { general, goal });
  if (army.stage >= STAGE.home) return t('mind.march.home');
  if (army.stage === STAGE.stand) return t('mind.march.stand', { goal });
  if (army.camps) return t('mind.march.camp', { goal });
  const n = Math.max(1, Math.round(lengthOf(army) - army.along));
  return pool.post[i] === 1 ? t('mind.march.lead', { people: people - 1, goal, n }) : t('mind.march.out', { general, goal, n });
}
