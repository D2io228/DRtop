import { BUILDINGS, RACES, TICKS_PER_YEAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { PHASE, phaseOf, STAND, type Building } from '../world/Building';
import type { InspectorModel, InspectorRow } from './model';
import { percent, tone, years } from './tile';

/** One building: what it is for, how it stands, who is inside. */
export function describeBuilding(s: Sim, b: Building): InspectorModel {
  const { key } = BUILDINGS[b.type];
  const phase = phaseOf(b);
  const state = b.stand === STAND.site ? 'site' : phase === PHASE.ruin ? 'ruin' : phase === PHASE.worn ? 'worn' : 'whole';
  return {
    key: `building ${b.id} ${b.type} ${b.x} ${b.y}`,
    title: t(`building.${key}`),
    subtitle: t('inspect.building.subtitle', { race: t(`adjective.${RACES[b.race].key}`), state: t(`inspect.building.state.${state}`) }),
    icon: 'house',
    sections: [{ label: t('inspect.building'), rows: rows(s, b) }],
    actions: [{ id: 'flyTo', labelKey: 'inspect.flyTo', descKey: 'inspect.flyTo.desc' }],
  };
}

function rows(s: Sim, b: Building): InspectorRow[] {
  const list: InspectorRow[] = [{ label: t('inspect.building.purpose'), value: '', why: t(`building.for.${BUILDINGS[b.type].key}`) }];
  if (b.stand === STAND.ruin) {
    const left = (b.until - s.tick) / TICKS_PER_YEAR;
    return [{ label: t('inspect.building.condition'), value: percent(0), bar: 0, tone: 'bad', why: t('inspect.building.ruin.why', { years: years(left) }) }];
  }
  if (b.stand === STAND.site) {
    list.push({ label: t('inspect.building.progress'), value: percent(b.progress), bar: b.progress, tone: 'plain', why: t('inspect.building.progress.why') });
    return list;
  }
  let burning = false;
  s.buildings.eachTile(s.world, b, (i) => (burning ||= s.world.fire[i] !== 0));
  list.push({
    label: t('inspect.building.condition'), value: percent(b.health), bar: b.health, tone: tone(b.health),
    why: burning ? t('inspect.building.burning') : undefined,
  });
  const people = b.inside === 0 ? t('inspect.building.empty') : b.inside === 1 ? t('inspect.building.person') : t('inspect.building.people', { n: b.inside });
  list.push({ label: t('inspect.building.inside'), value: people });
  return list;
}
