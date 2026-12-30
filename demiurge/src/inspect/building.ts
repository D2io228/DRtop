import { BUILDING, BUILDINGS, BUILDING_DEFS, CROP, ERAS, LORE, RACES, RESOURCES, STRUCTURE, TICKS_PER_YEAR, QUARTERS, TRADE, WORKSHOPS, isRampart } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { billOf } from '../civ/Bill';
import type { City } from '../civ/City';
import { quarryYield, veinsOf } from '../civ/Supply';
import { PHASE, phaseOf, STAND, type Building } from '../world/Building';
import { dockRows } from './boat';
import { shortage } from './city';
import { faithLink, sealOf } from './faith';
import { eraName } from './lore';
import type { InspectorModel, InspectorRow } from './model';
import { pressRows } from './science';
import { ownerRows } from './money';
import { percent, tone, years } from './tile';

/** One building: what it is for, how it stands, who is inside. */
export function describeBuilding(s: Sim, b: Building): InspectorModel {
  const { key } = BUILDINGS[b.type];
  const phase = phaseOf(b);
  const state = b.stand === STAND.site ? 'site' : phase === PHASE.ruin ? 'ruin' : b.shut ? 'shut' : phase === PHASE.worn ? 'worn' : phase === PHASE.renewed ? 'renewed' : 'whole';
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
  const def = BUILDING_DEFS[b.type];
  const city = s.cities.get(b.city);
  if (b.stand === STAND.ruin) {
    const left = (b.until - s.tick) / TICKS_PER_YEAR;
    const fell = Math.floor(b.until / TICKS_PER_YEAR - STRUCTURE.ruinYears) + 1;
    return [{ label: t('inspect.building.condition'), value: percent(0), bar: 0, tone: 'bad', why: `${b.harm === '' ? '' : `${t(`harm.${b.harm}`, { year: fell })} `}${t('inspect.building.ruin.why', { years: years(left) })}` }];
  }
  if (b.stand === STAND.site) {
    list.push({ label: t('inspect.building.progress'), value: percent(b.progress), bar: b.progress, tone: 'plain', why: (city && shortage(city, b)) || t('inspect.building.progress.why') }, materials(b));
    return belongs(list, city);
  }
  let burning = false;
  s.buildings.eachTile(s.world, b, (i) => (burning ||= s.world.fire[i] !== 0));
  list.push({
    label: t('inspect.building.condition'), value: percent(b.health), bar: b.health, tone: tone(b.health),
    why: burning ? t('inspect.building.burning') : b.health < TRADE.mend.below && b.harm !== '' ? t(`harmed.${b.harm}`) : undefined,
  });
  if (b.next >= 0) {
    const era = eraName(city ? city.ages[LORE.building] : ERAS.findIndex(({ look }) => look >= b.next));
    list.push({ label: t('inspect.building.look'), value: percent(b.progress), bar: b.progress, tone: 'plain', why: (city && shortage(city, b)) || t('inspect.building.look.why', { era }) }, materials(b));
  }
  if (isRampart(b.type)) return belongs(list, city);
  const people = b.inside === 0 ? t('inspect.building.empty') : b.inside === 1 ? t('inspect.building.person') : t('inspect.building.people', { n: b.inside });
  list.push({ label: t('inspect.building.inside'), value: people });
  if (def.beds > 0 && city) {
    let residents = 0;
    for (const i of city.members) if (s.animals.pool.home[i] === b.id) residents++;
    if (residents > 0) list.push({ label: t('inspect.building.residents'), value: t('inspect.city.of', { n: residents, all: def.beds }) });
  }
  if (def.staff > 0 && STAFFED.has(b.type)) list.push({ label: t('inspect.building.workers'), value: t('inspect.city.of', { n: b.people, all: def.staff }) });
  const faith = HOLY.has(b.type) ? s.faiths.get(city?.faith ?? 0) : null;
  if (faith) list.push({ label: t('inspect.building.faith'), value: '', links: [faithLink(faith)], arms: sealOf(faith) });
  if (b.land.length > 0) list.push(fields(s, b));
  if (city && !isRampart(b.type)) list.push({ label: t('inspect.quarter'), value: t(`quarter.${QUARTERS[b.quarter]}`) });
  list.push(...ownerRows(s, b, city));
  if (b.type === BUILDING.dock) list.push(...dockRows(s, b, city));
  if (b.type === BUILDING.press && city) list.push(...pressRows(s, city));
  if (b.type === BUILDING.mine) list.push(veins(s, b));
  if (b.type === BUILDING.quarry) {
    const rock = quarryYield(s.world, b);
    list.push({ label: t('inspect.building.rock'), value: percent(rock), bar: rock, tone: tone(rock), why: t('inspect.building.rock.why') });
  }
  return belongs(list, city);
}

/** What has been brought to a site so far. */
function materials(b: Building): InspectorRow {
  const { wood, stone } = billOf(b);
  const all = wood + stone;
  return { label: t('inspect.building.materials'), value: t('inspect.building.materials.value', { n: Math.round(b.wood + b.stone), all }), bar: all === 0 ? 1 : (b.wood + b.stone) / all, tone: 'plain' };
}

/** Buildings whose workers are counted. */
const STAFFED: ReadonlySet<number> = new Set([BUILDING.farm, BUILDING.quarry, BUILDING.mine, BUILDING.smithy, BUILDING.market, BUILDING.dock, BUILDING.temple, BUILDING.bank, BUILDING.school, BUILDING.academy, BUILDING.university, BUILDING.monastery, BUILDING.cathedral, ...WORKSHOPS]);
const HOLY: ReadonlySet<number> = new Set([BUILDING.temple, BUILDING.shrine, BUILDING.monastery, BUILDING.cathedral]);
const left = new Float32Array(RESOURCES.length);

/** What is left to dig for, by kind. */
function veins(s: Sim, b: Building): InspectorRow {
  veinsOf(s.world, b, left);
  const parts: string[] = [];
  for (let r = 1; r < left.length; r++) if (left[r] > 0) parts.push(t('inspect.building.vein', { name: t(`resource.${RESOURCES[r].key}`), n: Math.round(left[r]) }));
  return { label: t('inspect.building.veins'), value: parts.length === 0 ? t('inspect.building.veins.none') : parts.join(' · ') };
}

function belongs(list: InspectorRow[], city: City | null): InspectorRow[] {
  if (city) list.push({ label: t('inspect.building.city'), value: city.name });
  return list;
}

function fields(s: Sim, b: Building): InspectorRow {
  const { crop } = s.world;
  let ripe = 0;
  let sown = 0;
  for (const i of b.land) {
    if (crop[i] >= CROP.ripe) ripe++;
    else if (crop[i] >= CROP.sown) sown++;
  }
  const n = b.land.length;
  return {
    label: t('inspect.building.fields'), value: t('inspect.building.fields.value', { ripe, n }), bar: ripe / n, tone: 'plain',
    why: t('inspect.building.fields.why', { sown, bare: n - ripe - sown }),
  };
}
