import { ARM, BATTLE, ENGINE, ENGINES, JOB } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { sumOf } from '../realm/Opinions';
import { lengthOf, STAGE, type Army } from '../war/Army';
import { PHASE } from '../war/Battles';
import { moraleOf } from '../war/Morale';
import { seatOf, SIEGE_PHASE, type Siege } from '../war/Siege';
import { fateOf } from '../war/Spoils';
import { breakdown, type Breakdown } from './breakdown';
import { campaignRows, weaponOf } from './campaign';
import type { InspectorModel, InspectorRow, Tone } from './model';
import { nameById } from './names';
import { boatsRow, crossing, seaward } from './voyage';

/** One army in the list of a kingdom. */
export interface ArmyRow {
  readonly id: number;
  readonly color: number;
  readonly title: string;
  readonly note: string;
  /** "Morale: 64 of 100", and why. */
  readonly morale: Breakdown;
}

const WORDS = { [STAGE.muster]: 'armies.muster', [STAGE.march]: 'armies.march', [STAGE.stand]: 'armies.stand', [STAGE.storm]: 'armies.storm', [STAGE.guard]: 'armies.guard', [STAGE.home]: 'armies.home', [STAGE.disband]: 'armies.home', [STAGE.rout]: 'armies.rout' } as const;
const FIGHTS = { [PHASE.deploy]: 'armies.battle.deploy', [PHASE.closing]: 'armies.battle.closing', [PHASE.melee]: 'armies.battle.melee', [PHASE.chase]: 'armies.battle.chase' } as const;

const heart = (n: number): Tone => (n >= 55 ? 'good' : n >= BATTLE.morale.breaks + 12 ? 'fair' : 'bad');
const percent = (s: Sim, army: Army): number => Math.max(0, Math.min(100, Math.round(sumOf(moraleOf(s, army)))));
/** What holds an army together. */
export function moraleView(s: Sim, army: Army): Breakdown {
  const n = percent(s, army);
  return { ...breakdown(t('armies.morale', { n }), moraleOf(s, army), (key) => `morale.${key}`, heart), tone: heart(n) };
}

const LAYS = { [SIEGE_PHASE.works]: 'armies.works', [SIEGE_PHASE.batter]: 'armies.batter', [SIEGE_PHASE.storm]: 'armies.storm', [SIEGE_PHASE.sack]: 'armies.sack' } as const;

/** What an army is doing, in a few words. */
export function doingOf(s: Sim, army: Army): string {
  const battle = s.battles.get(army.battle);
  if (battle) return t(FIGHTS[battle.phase as keyof typeof FIGHTS]);
  const sea = crossing(s, army);
  if (sea) return sea;
  if (army.prey !== 0 && !army.camps && (army.stage === STAGE.march || army.stage === STAGE.stand)) return t(army.stage === STAGE.march ? 'armies.hunt' : 'armies.lair', { goal: army.goalName });
  const siege = s.sieges.laidBy(army);
  if (siege && army.stage < STAGE.guard) return t(siege.razed ? 'armies.raze' : LAYS[siege.phase as keyof typeof LAYS], { goal: army.goalName });
  if (army.stage === STAGE.stand && s.cities.get(army.goal)?.held === army.kingdom) return t('armies.holds', { goal: army.goalName });
  const word = army.foe !== 0 && army.stage < STAGE.stand ? 'armies.relief' : army.camps && army.stage === STAGE.march ? 'armies.camp' : WORDS[army.stage as keyof typeof WORDS];
  return t(word, { goal: army.goalName, base: army.baseName });
}

/** Who leads an army, by the name others know. */
function generalOf(s: Sim, { general, generalName }: Army): string {
  const { pool } = s.animals;
  const i = pool.resolve(general);
  return i < 0 ? generalName : nameById(s, pool.who[i], generalName);
}

export const armyRows = (s: Sim, kingdom: number): ArmyRow[] =>
  s.armies.of(kingdom).map((army) => ({ id: army.id, color: army.color, title: t('armies.row', { n: army.people, general: generalOf(s, army) }), note: doingOf(s, army), morale: moraleView(s, army) }));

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
    { label: t('inspect.army.general'), value: general < 0 ? army.generalName : '', links: general < 0 ? undefined : [{ id: pool.who[general], name: generalOf(s, army), gone: false }], why: t(`inspect.army.general.${praise}`) },
    { label: t('inspect.army.goal'), value: army.goalName, why: doingOf(s, army) },
    ...boatsRow(s, army),
    { label: t('inspect.army.morale'), value: t('inspect.army.morale.of', { n }), bar: n / 100, tone: morale.tone, why: morale.items.slice(0, 3).map(({ label, points }) => `${label} ${points}`).join(', ') },
  ];
  const siege = s.sieges.laidBy(army);
  if (siege && siege.phase < SIEGE_PHASE.sack) {
    const count = (kind: number): number => siege.engines.filter((engine) => engine.kind === kind && engine.built >= 1).length;
    const [rams, catapults, trebuchets, cannons] = [count(ENGINE.ram), count(ENGINE.catapult), count(ENGINE.trebuchet), count(ENGINE.cannon)];
    const all = rams + catapults + trebuchets + cannons;
    const more = trebuchets + cannons > 0 ? ` ${t('inspect.siege.engines.more', { trebuchets, cannons })}` : '';
    rows.push({ label: t('inspect.siege.engines'), value: String(all), why: all === 0 ? t('inspect.siege.engines.none') : t('inspect.siege.engines.why', { rams, catapults }) + more });
    const c = s.cities.get(siege.city);
    if (c && c.realm !== army.kingdom) {
      const fate = breakdown('', fateOf(s, army, c), (key) => `fate.${key}`);
      const burns = sumOf(fateOf(s, army, c)) >= 0;
      rows.push({ label: t('inspect.siege.fate'), value: t(burns ? 'inspect.siege.fate.burn' : 'inspect.siege.fate.keep'), tone: burns ? 'bad' : 'plain', why: fate.items.slice(0, 4).map(({ label, points }) => `${label} ${points}`).join(', ') });
    }
  }
  if (pool.job[i] !== JOB.ruler) {
    rows.push({ label: t('inspect.army.rank'), value: t(weaponOf(s, i)), why: t((pool.arm[i] & ARM.levy) !== 0 ? 'inspect.army.levy' : 'inspect.army.drilled') });
  }
  rows.push({ label: t('inspect.army.food'), value: pool.rations[i].toFixed(1) });
  const supplies = campaignRows(s, army);
  return [{ label: t('inspect.army'), rows }, ...(supplies.length > 0 ? [{ label: t('inspect.campaign'), rows: supplies }] : [])];
}

/** The reason to follow the banner, in the words of the one who does. */
export function marching(s: Sim, i: number): string {
  const { pool } = s.animals;
  const army = s.armies.get(pool.army[i]);
  if (!army) return t('mind.wander');
  const { goalName: goal, people } = army;
  const general = generalOf(s, army);
  if (s.castaways.stranded(s, i)) return t('mind.castaway');
  if (pool.post[i] === 0) return t('mind.march.alone');
  if (army.stage === STAGE.rout) return t('mind.march.rout');
  if (army.battle !== 0) return t('mind.march.battle', { goal, n: Math.round(army.morale) });
  const sea = seaward(s, i, army, general);
  if (sea) return sea;
  if (army.stage === STAGE.guard) return t((pool.arm[i] & ARM.bow) !== 0 ? 'mind.guard.bow' : 'mind.guard', { city: goal });
  const siege = s.sieges.laidBy(army);
  if (siege && army.stage < STAGE.guard && !army.camps) return besieging(s, i, siege);
  if (army.stage === STAGE.muster) return t('mind.march.muster', { general, goal });
  if (army.stage >= STAGE.home) return t('mind.march.home');
  if (army.stage === STAGE.stand && army.prey !== 0) return t('mind.march.lair', { goal });
  if (army.stage === STAGE.stand) return s.cities.get(army.goal)?.held === army.kingdom ? t('mind.siege.rest', { city: goal }) : t('mind.march.stand', { goal });
  if (army.camps) return t('mind.march.camp', { goal });
  const n = Math.max(1, Math.round(lengthOf(army) - army.along));
  return pool.post[i] === 1 ? t('mind.march.lead', { people: people - 1, goal, n }) : t('mind.march.out', { general, goal, n });
}

/** What somebody does before the wall of a city. */
function besieging(s: Sim, i: number, siege: Siege): string {
  const { pool } = s.animals;
  const city = siege.name;
  if (siege.phase === SIEGE_PHASE.sack) return t(siege.razed ? 'mind.siege.raze' : 'mind.siege.sack', { city });
  if (siege.phase === SIEGE_PHASE.storm) return t('mind.siege.storm', { city });
  const { engine } = seatOf(siege, pool.post[i]);
  if (engine) return t(`mind.siege.${engine.built < 1 ? 'build' : 'serve'}.${ENGINES[engine.kind].key}` as const, { city });
  return t(siege.phase === SIEGE_PHASE.batter && (pool.arm[i] & ARM.bow) !== 0 ? 'mind.siege.shoot' : 'mind.siege.wait', { city });
}
