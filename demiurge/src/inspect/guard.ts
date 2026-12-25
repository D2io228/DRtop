import { BUILDING, JOB, RAID, TICKS_PER_YEAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { wayOf, type City } from '../civ/City';
import { resents } from '../civ/Grudges';
import { guardsOf } from '../civ/Jobs';
import { MARCH, type Raid } from '../civ/Raids';
import { SIEGE_PHASE } from '../war/Siege';
import { countOf, eraFor, forceOf, knows } from '../civ/Supply';
import { eraName } from './lore';
import type { InspectorRow } from './model';
import { years } from './tile';

/** Who defends a city, who it marches against, and whom its kingdom cannot forgive. */
export function guardRows(s: Sim, c: City): InspectorRow[] {
  const rows = [soldiersRow(s, c)];
  if (s.tick < c.alarm) rows.push({ label: t('inspect.guard.alarm'), value: t('inspect.guard.alarm.value', { years: lasting(s, c.alarm) }), why: t('inspect.guard.alarm.why') });
  if (wayOf(c).marches) rows.push(raidRow(s, c));
  return [...rows, ...grudgeRows(s, c)];
}

const SIEGE_WORDS = { [SIEGE_PHASE.coming]: 'coming', [SIEGE_PHASE.works]: 'works', [SIEGE_PHASE.batter]: 'batter', [SIEGE_PHASE.storm]: 'storm', [SIEGE_PHASE.sack]: 'sack' } as const;

/** Who stands before the city, and whose banner flies over it. */
export function siegeRows(s: Sim, c: City): InspectorRow[] {
  const rows: InspectorRow[] = [];
  const siege = s.sieges.of(c.id);
  if (siege && c.held === 0) {
    const n = s.armies.get(siege.garrison)?.people ?? 0;
    rows.push({ label: t('inspect.city.siege'), value: n > 0 ? t('inspect.city.siege.guards', { n }) : t('inspect.city.siege.nobody'), tone: 'bad', why: t(`inspect.city.siege.${SIEGE_WORDS[siege.phase as keyof typeof SIEGE_WORDS]}`, { name: siege.by }) });
  }
  const holder = c.held === 0 ? null : s.kingdoms.get(c.held);
  if (holder) rows.push({ label: t('inspect.city.held'), value: holder.name, tone: 'bad', why: t('inspect.city.held.why') });
  return rows;
}

/** Time from now on, in words. */
const lasting = (s: Sim, until: number): string => years(Math.max(1, Math.ceil((until - s.tick) / TICKS_PER_YEAR)));

function soldiersRow(s: Sim, c: City): InspectorRow {
  const label = t('inspect.guard.soldiers');
  if (countOf(c, BUILDING.barracks) > 0) {
    const all = Math.max(c.jobs[JOB.soldier], Math.round(guardsOf(s, c)));
    return {
      label, value: t('inspect.city.of', { n: c.jobs[JOB.soldier], all }), bar: c.drill, tone: 'plain',
      why: t('inspect.guard.soldiers.why', { n: Math.round(c.drill * 100), force: Math.round(forceOf(c) * 100) }),
    };
  }
  const { from } = wayOf(c).barracks;
  const why = !knows(c, BUILDING.barracks) ? t('inspect.guard.soldiers.era', { era: eraName(eraFor(c.race, BUILDING.barracks)) })
    : countOf(c, BUILDING.barracks, true) > 0 ? t('inspect.guard.soldiers.site')
      : c.members.length < from ? t('inspect.guard.soldiers.young', { n: from }) : t('inspect.guard.soldiers.planned');
  return { label, value: t('inspect.guard.grudge.none.value'), why };
}

const STAGE_WORDS = { [MARCH.gather]: 'gather', [MARCH.out]: 'out', [MARCH.loot]: 'loot', [MARCH.home]: 'home' } as const;

function raidRow(s: Sim, c: City): InspectorRow {
  const label = t('inspect.guard.raid');
  const raid = s.raids.of(c.id);
  if (raid) return { label, value: t('inspect.guard.raid.band', { n: raid.people, all: raid.band }), why: raidWhy(raid) };
  return { label, value: t('inspect.guard.raid.none'), why: whyNot(s, c) };
}

const raidWhy = (raid: Raid): string => t(`inspect.guard.raid.${raid.beaten ? 'beaten' : STAGE_WORDS[raid.stage as keyof typeof STAGE_WORDS]}`, { city: raid.toName });

function whyNot(s: Sim, c: City): string {
  const least = Math.ceil(RAID.band[0] / (1 - RAID.stay));
  if (c.jobs[JOB.soldier] < least) return t('inspect.guard.raid.few', { n: least });
  if (wayOf(c).marches === 'debt') {
    const realm = s.kingdoms.get(c.realm);
    if (!realm || !s.kingdoms.list.some((k) => k !== realm && resents(s, realm, k.id))) return t('inspect.guard.raid.debt');
  }
  if (s.tick < c.nextRaid) return t('inspect.guard.raid.rest', { years: lasting(s, c.nextRaid) });
  return t('inspect.guard.raid.target');
}

function grudgeRows(s: Sim, c: City): InspectorRow[] {
  const rows: InspectorRow[] = [];
  for (const [id, grudge] of s.kingdoms.get(c.realm)?.grudges ?? []) {
    const other = s.kingdoms.get(id);
    if (!other || grudge.weight < 1) continue;
    rows.push({ label: t('inspect.guard.grudge', { name: other.name }), value: t('inspect.guard.grudge.value', { years: lasting(s, grudge.until) }), why: t(`inspect.guard.grudge.${grudge.why}`) });
  }
  if (rows.length === 0) rows.push({ label: t('inspect.guard.grudge.none'), value: t('inspect.guard.grudge.none.value'), why: t('inspect.guard.grudge.none.why') });
  return rows;
}
