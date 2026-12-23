import { BUILDING_DEFS, BUILDINGS, CITY, EXPAND, FOODS, GOOD, GOODS, JOBS, RACES, RANKS, TICKS_PER_YEAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { foodOf, hungerOf, usedFood, wonFood, type City } from '../civ/City';
import { crowdOf, outlook } from '../civ/Treks';
import { BLOCKER, blockersOf } from '../civ/Growth';
import { STAND, type Building } from '../world/Building';
import type { InspectorModel, InspectorRow, Tone } from './model';
import { percent, tone } from './tile';

/** Buildings shown while they are being built. */
const SITES = 3;
const round = (n: number): number => Math.round(n);
/** "+12" or "−3": a real minus sign, so that the numbers line up. */
const signed = (n: number): string => (n < 0 ? `\u2212${round(-n)}` : `+${round(n)}`);

/** A settlement as its people see it: who lives here, what they eat, what they lack. */
export function describeCity(s: Sim, c: City): InspectorModel {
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
      { label: t('inspect.city.stores'), rows: storeRows(c) },
      { label: t('inspect.city.work'), rows: workRows(c) },
    ],
    actions: [{ id: 'flyTo', labelKey: 'inspect.flyTo', descKey: 'inspect.flyTo.desc' }],
  };
}

function peopleRows(s: Sim, c: City): InspectorRow[] {
  const people = c.members.length;
  const crowded = c.beds === 0 ? 0 : 1 - people / c.beds;
  return [
    ...realmRow(s, c),
    { label: t('inspect.city.count'), value: String(people), why: t('inspect.city.count.why', { adults: c.adults, children: people - c.adults, births: c.births, deaths: c.deaths }) },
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
  const why = seat === c || !seat ? t('inspect.realm.capital', { name: realm.name }) : t('inspect.realm.seat', { city: seat.name });
  return [{ label: t('inspect.realm'), value: realm.name, why }];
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

function storeRows(c: City): InspectorRow[] {
  const food = foodOf(c);
  const hunger = hungerOf(c);
  const months = round((food / Math.max(0.1, hunger)) * 12);
  const lasts: Tone = tone(food / Math.max(0.1, hunger * CITY.reserve));
  const rows: InspectorRow[] = [
    {
      label: t('inspect.city.food'), value: t('inspect.city.of', { n: round(food), all: c.foodRoom }),
      bar: Math.min(1, food / c.foodRoom), tone: lasts, why: t('inspect.city.food.why', { n: months }),
    },
  ];
  if (c.seasons >= 4) {
    rows.push({ label: t('inspect.city.balance'), value: t('inspect.city.perYear', { n: signed(wonFood(c) - usedFood(c)) }), why: ledger(c) });
  }
  for (let g = 0; g < GOODS.length; g++) {
    if (c.stock[g] < 0.5) continue;
    const row: InspectorRow = { label: t(`good.${GOODS[g].key}`), value: String(round(c.stock[g])) };
    if (g >= FOODS && c.won[g] + c.used[g] >= 1) row.why = t('inspect.city.flow', { won: round(c.won[g]), used: round(c.used[g]) });
    rows.push(row);
  }
  return rows;
}

/** Last year's food, item by item. */
function ledger(c: City): string {
  const parts: string[] = [];
  for (let g = 0; g < FOODS; g++) if (c.won[g] >= 0.5) parts.push(t('inspect.city.item', { good: t(`good.${GOODS[g].key}`), n: signed(c.won[g]) }));
  parts.push(t('inspect.city.item', { good: t('inspect.city.eaten'), n: signed(-usedFood(c)) }));
  return parts.join(' · ');
}

function workRows(c: City): InspectorRow[] {
  const rows: InspectorRow[] = [];
  for (let job = 1; job < JOBS.length; job++) {
    if (c.jobs[job] === 0 && c.wanted[job] === 0) continue;
    rows.push({ label: t(`jobs.${JOBS[job]}`), value: String(c.jobs[job]), why: c.jobs[job] < c.wanted[job] ? t('inspect.city.short', { n: c.wanted[job] - c.jobs[job] }) : undefined });
  }
  const idle = c.adults - c.jobs.reduce((sum, n) => sum + n, 0) + c.helpers;
  if (idle > 0) rows.push({ label: t('jobs.none'), value: String(idle) });
  let shown = 0;
  for (const b of c.buildings) {
    if (b.stand !== STAND.site || shown++ >= SITES) continue;
    rows.push({ label: t('inspect.city.site', { building: t(`building.${BUILDINGS[b.type].key}`) }), value: percent(b.progress), bar: b.progress, tone: 'plain', why: shortage(c, b) });
  }
  return rows;
}

/** What a building site is waiting for. */
export function shortage(c: City, b: Building): string | undefined {
  const { wood, stone } = BUILDING_DEFS[b.type];
  const lacks: string[] = [];
  if (b.wood + c.stock[GOOD.wood] < wood) lacks.push(t('inspect.city.needs', { n: Math.ceil(wood - b.wood), good: t('good.wood').toLowerCase() }));
  if (b.stone + c.stock[GOOD.stone] < stone) lacks.push(t('inspect.city.needs', { n: Math.ceil(stone - b.stone), good: t('good.stone').toLowerCase() }));
  return lacks.length > 0 ? lacks.join(' ') : undefined;
}
