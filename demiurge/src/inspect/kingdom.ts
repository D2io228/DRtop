import { ERAS, GOOD, RACES, RANKS, TICKS_PER_YEAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { mightOf, mightReasons } from '../realm/Might';
import { rulerOf } from '../realm/Rulers';
import { armyRows, type ArmyRow } from './army';
import { breakdown, type Breakdown } from './breakdown';
import { nameOf, rulerRow, traitRows } from './crown';
import type { InspectorRow } from './model';
import { mission, relationsOf, type RelationView } from './relations';
import { years } from './tile';
import { warViews, type WarView } from './war';

/** One line in the list of kingdoms. */
export interface KingdomRow {
  readonly id: number;
  readonly name: string;
  readonly race: number;
  readonly color: number;
  readonly ruler: string;
  readonly cities: number;
  readonly people: number;
  readonly might: Breakdown;
  /** How many kingdoms it is at war with. */
  readonly wars: number;
}

export interface CityRow {
  readonly id: number;
  readonly name: string;
  readonly rank: string;
  readonly people: number;
  /** An enemy before its walls, or in its streets. */
  readonly trouble: string | null;
}

/** Everything about one kingdom. */
export interface KingdomView {
  readonly id: number;
  readonly name: string;
  readonly race: number;
  readonly color: number;
  readonly subtitle: string;
  /** Somebody sits on the throne. */
  readonly crowned: boolean;
  readonly state: readonly InspectorRow[];
  readonly might: Breakdown;
  readonly ruler: readonly InspectorRow[];
  readonly wars: readonly WarView[];
  readonly armies: readonly ArmyRow[];
  readonly relations: readonly RelationView[];
  readonly cities: readonly CityRow[];
}

function mightView(k: Kingdom): Breakdown {
  const view = breakdown(t('kingdoms.might'), mightReasons(k), (key) => `might.${key}`, () => 'fair');
  return { ...view, sum: String(Math.round(mightOf(k))) };
}

/** All kingdoms, the largest first. */
export function kingdomRows(s: Sim): KingdomRow[] {
  return s.kingdoms.list
    .filter(({ proclaimed }) => proclaimed)
    .map((k) => ({
      id: k.id, name: k.name, race: k.race, color: k.color, ruler: k.ruler && rulerOf(s, k) >= 0 ? nameOf(k, k.ruler) : t('kingdoms.throne.empty'),
      cities: k.cities.length, people: k.people, might: mightView(k), wars: s.diplomacy.wars(k.id),
    }))
    .sort((a, b) => b.people - a.people || a.id - b.id);
}

/** One kingdom in detail. */
export function kingdomView(s: Sim, k: Kingdom): KingdomView {
  const errand = s.envoys.of(k.id);
  const { ruler } = k;
  const crowned = ruler !== null && rulerOf(s, k) >= 0;
  let gold = 0;
  for (const c of k.cities) gold += c.stock[GOOD.gold];
  const land = k.tiles.toLocaleString('en');
  const cities = [...k.cities].sort((a, b) => Number(b.id === k.capital) - Number(a.id === k.capital) || b.members.length - a.members.length || a.id - b.id);
  return {
    id: k.id, name: k.name, race: k.race, color: k.color, crowned, might: mightView(k),
    subtitle: t('kingdoms.subtitle', { race: t(`adjective.${RACES[k.race].key}`), age: years(Math.max(1, Math.floor((s.tick - k.founded) / TICKS_PER_YEAR))) }),
    state: [
      { label: t('kingdoms.people'), value: k.people.toLocaleString('en'), why: k.cities.length === 1 ? t('kingdoms.people.one', { land }) : t('kingdoms.people.why', { n: k.cities.length, land }) },
      { label: t('kingdoms.era'), value: t(`era.${ERAS[k.era].key}`) },
      { label: t('kingdoms.gold'), value: String(Math.round(gold)) },
      ...(errand ? [{ label: t('kingdoms.envoy'), value: '', why: mission(errand) }] : []),
    ],
    ruler: [rulerRow(s, k), ...(crowned ? traitRows(ruler) : [])],
    wars: warViews(s, k.id),
    armies: armyRows(s, k.id),
    relations: relationsOf(s, k),
    cities: cities.map((c) => ({
      id: c.id, name: c.name, people: c.members.length, trouble: troubleOf(s, c),
      rank: c.id === k.capital ? t('kingdoms.city.capital', { rank: t(`rank.${RANKS[c.rank].key}`) }) : t(`rank.${RANKS[c.rank].key}`),
    })),
  };
}

function troubleOf(s: Sim, c: City): string | null {
  const holder = c.held === 0 ? null : s.kingdoms.get(c.held);
  if (holder) return t('kingdoms.city.held', { name: holder.name });
  return (s.sieges.of(c.id)?.begun ?? 0) > 0 ? t('kingdoms.city.siege') : null;
}
