import { mannerRows } from './customs';
import { waterSection } from './water';
import { canalRows } from './canals';
import { BUILDINGS, CITY, EXPAND, GOOD, JOBS, RACES, RANKS, TICKS_PER_YEAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { billOf, inWork } from '../civ/Bill';
import { hungerOf, wonFood, type City } from '../civ/City';
import { crowdOf, outlook } from '../civ/Treks';
import { BLOCKER, blockersOf } from '../civ/Growth';
import { rulerOf } from '../realm/Rulers';
import type { Building } from '../world/Building';
import { rulerRow } from './crown';
import { cityFate } from './fate';
import { healthSection } from './plague';
import { guardRows, siegeRows } from './guard';
import { loyaltyRow } from './kingdom';
import { loreRows } from './lore';
import { fleetRow } from './boat';
import type { InspectorModel, InspectorRow } from './model';
import { marketRows } from './money';
import { governorRows } from './politics';
import { societyRows } from './society';
import { transportSection } from './transport';
import { lifeRows, placeRows } from './town';
import { craftRows, signed, storeRows } from './stores';
import { percent } from './tile';
import { customRows } from './culture';
import { creedRows } from './faith';
import { masterRow } from './deeds';
import { unionRows } from './court';
import { routeSection } from './route';

/** Buildings shown while they are being built. */
const SITES = 3;
/** A settlement as its people see it: who lives here, what they eat, what they lack. */
export function describeCity(s: Sim, c: City): InspectorModel {
  const realm = s.kingdoms.get(c.realm);
  const crowned = realm !== null && rulerOf(s, realm) >= 0;
  return {
    key: `city ${c.id}`,
    title: c.name,
    subtitle: t('inspect.city.subtitle', {
      race: t(`adjective.${RACES[c.race].key}`),
      rank: t(`rank.${RANKS[c.rank].key}`),
      year: Math.floor(c.founded / TICKS_PER_YEAR) + 1,
    }),
    icon: 'house',
    sections: [
      { label: t('inspect.city.people'), rows: peopleRows(s, c) },
      { label: t('inspect.society'), rows: societyRows(s, c) },
      ...healthSection(s, c),
      ...waterSection(s, c),
      ...cityFate(s, c),
      { label: t('inspect.city.stores'), rows: storeRows(s, c) },
      { label: t('inspect.city.craft'), rows: craftRows(s, c) },
      { label: t('inspect.market'), rows: marketRows(s, c) },
      { label: t('inspect.town.life'), rows: lifeRows(c) },
      ...transportSection(s, c),
      ...routeSection(s, c),
      { label: t('inspect.culture'), rows: [...customRows(s, c), ...mannerRows(s, c)] },
      ...(s.faiths.all.length > 1 ? [{ label: t('inspect.faith'), rows: creedRows(s, c) }] : []),
      ...(s.leagues.of(c.id) || s.companies.of(c.id) ? [{ label: t('inspect.unions'), rows: unionRows(s, c) }] : []),
      { label: t('inspect.lore'), rows: loreRows(s, c) },
      { label: t('inspect.guard'), rows: guardRows(s, c) },
      { label: t('inspect.city.work'), rows: [...workRows(c), ...fleetRow(s, c), ...masterRow(s, c)] },
      { label: t('inspect.site'), rows: [...placeRows(c), ...canalRows(s, c)] },
    ],
    actions: [
      { id: 'flyTo', labelKey: 'inspect.flyTo', descKey: 'inspect.flyTo.desc' },
      ...(crowned ? [{ id: 'ruler', labelKey: 'inspect.crown.visit', descKey: 'inspect.crown.visit.desc' } as const] : []),
      ...(realm?.proclaimed ? [{ id: 'realm', labelKey: 'inspect.realm.open', descKey: 'inspect.realm.open.desc' } as const] : []),
    ],
  };
}

function peopleRows(s: Sim, c: City): InspectorRow[] {
  const people = c.members.length;
  const crowded = c.beds === 0 ? 0 : 1 - people / c.beds;
  return [
    ...realmRow(s, c),
    ...siegeRows(s, c),
    { label: t('inspect.city.count'), value: String(people), why: t('inspect.city.count.why', { adults: c.adults, children: people - c.adults, births: c.births, deaths: c.deaths }) },
    { label: t('inspect.city.moves'), value: `${c.come} / ${c.gone}`, why: t('inspect.city.moves.why') },
    {
      label: t('inspect.city.beds'), value: t('inspect.city.of', { n: Math.min(people, c.beds), all: c.beds }),
      bar: c.beds === 0 ? 0 : Math.min(1, people / c.beds), tone: crowded > 0.12 ? 'good' : crowded > 0 ? 'fair' : 'bad',
      why: people > c.beds ? t('inspect.city.homeless', { n: people - c.beds }) : undefined,
    },
    growthRow(c),
    settlersRow(s, c),
  ];
}

function realmRow(s: Sim, c: City): InspectorRow[] {
  const realm = s.kingdoms.get(c.realm);
  if (!realm) return [];
  const seat = s.cities.get(realm.capital);
  const why = seat === c || !seat ? t('inspect.realm.capital') : t('inspect.realm.seat', { city: seat.name });
  return [{ label: t('inspect.realm'), value: realm.name, why }, rulerRow(s, realm), ...governorRows(s, c), loyaltyRow(s, realm, c)];
}

/** Whether people leave to found new settlements, and why not. */
function settlersRow(s: Sim, c: City): InspectorRow {
  const label = t('inspect.settlers');
  const state = outlook(s, c);
  if (state === 'soon') return { label, value: t('inspect.settlers.soon'), why: t('inspect.settlers.soon.why') };
  return { label, value: t('inspect.settlers.none'), why: t(`inspect.settlers.${state}`, { n: state === 'small' ? crowdOf(c) : EXPAND.to }) };
}

/** Whether children are born, and everything that stands in the way. */
function growthRow(c: City): InspectorRow {
  const found = blockersOf(c);
  if (found === 0) return { label: t('inspect.city.growth'), value: t('inspect.city.growing'), why: t('inspect.city.growing.why') };
  const reasons: string[] = [];
  if (found & BLOCKER.parents) reasons.push(t('blocker.parents'));
  if (found & BLOCKER.beds) reasons.push(t('blocker.beds'));
  if (found & BLOCKER.harvest) reasons.push(t('blocker.harvest', { n: signed(wonFood(c) - hungerOf(c)) }));
  if (found & BLOCKER.larder) reasons.push(t('blocker.larder', { n: Math.ceil(hungerOf(c) * CITY.birthFood) }));
  return { label: t('inspect.city.growth'), value: t('inspect.city.stalled'), why: reasons.join(' ') };
}

function workRows(c: City): InspectorRow[] {
  const rows: InspectorRow[] = [];
  for (let job = 1; job < JOBS.length; job++) {
    if (c.jobs[job] === 0 && c.wanted[job] === 0) continue;
    rows.push({ label: t(`jobs.${JOBS[job]}`), value: String(c.jobs[job]), why: c.jobs[job] < c.wanted[job] ? t('inspect.city.short', { n: c.wanted[job] - c.jobs[job] }) : undefined });
  }
  const idle = c.hands - c.jobs.reduce((sum, n) => sum + n, 0) + c.helpers;
  if (idle > 0) rows.push({ label: t('jobs.none'), value: String(idle) });
  let shown = 0;
  for (const b of c.buildings) {
    if (!inWork(b) || shown++ >= SITES) continue;
    rows.push({ label: t('inspect.city.site', { building: t(`building.${BUILDINGS[b.type].key}`) }), value: percent(b.progress), bar: b.progress, tone: 'plain', why: shortage(c, b) });
  }
  return rows;
}

/** What a building site is waiting for. */
export function shortage(c: City, b: Building): string | undefined {
  const { wood, stone } = billOf(b);
  const lacks: string[] = [];
  if (b.wood + c.stock[GOOD.wood] < wood) lacks.push(t('inspect.city.needs', { n: Math.ceil(wood - b.wood), good: t('good.wood').toLowerCase() }));
  if (b.stone + c.stock[GOOD.stone] < stone) lacks.push(t('inspect.city.needs', { n: Math.ceil(stone - b.stone), good: t('good.stone').toLowerCase() }));
  return lacks.length > 0 ? lacks.join(' ') : undefined;
}
