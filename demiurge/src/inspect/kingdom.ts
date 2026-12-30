import { ERAS, GOOD, RACES, RANKS, TICKS_PER_YEAR, UNREST } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { stabilityOf, weighLoyalty, weighStability } from '../realm/Loyalty';
import { mightOf, mightReasons } from '../realm/Might';
import { sumOf } from '../realm/Opinions';
import { rulerOf } from '../realm/Rulers';
import { armyRows, type ArmyRow } from './army';
import { cultureRow } from './culture';
import { crownFaithRow } from './faith';
import { breakdown, type Breakdown } from './breakdown';
import { nameOf, rulerRow, traitRows } from './crown';
import type { InspectorRow } from './model';
import { heroRows, realmFates, type HeroRow } from './hero';
import { mission, relationsOf, type RelationView } from './relations';
import { years } from './tile';
import { pastWars, warViews, type PastWarView, type WarView } from './war';
import { governmentView, type GovernmentView } from './politics';
import { scienceRows } from './science';
import { economyRows, folkRows, orderRows } from './realmLife';
import { clansOf } from './society';
import { reignRows, throneRows } from './house';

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
  /** Loyalty, 0..100, and what moves it. */
  readonly loyalty: string;
  readonly mood: Breakdown;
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
  readonly stability: Breakdown;
  readonly government: GovernmentView | null;
  /** Classes, customs and faiths; property, crafts and trade; land, crime and unrest. */
  readonly folk: readonly InspectorRow[];
  readonly economy: readonly InspectorRow[];
  readonly order: readonly InspectorRow[];
  /** What its people know, by field. */
  readonly science: readonly InspectorRow[];
  readonly ruler: readonly InspectorRow[];
  /** Everybody who has worn the crown, the last one first; empty while there was only one. */
  readonly reigns: readonly InspectorRow[];
  readonly heroes: readonly HeroRow[];
  readonly wars: readonly WarView[];
  readonly past: readonly PastWarView[];
  readonly armies: readonly ArmyRow[];
  readonly relations: readonly RelationView[];
  readonly cities: readonly CityRow[];
}

function mightView(k: Kingdom): Breakdown {
  const view = breakdown(t('kingdoms.might'), mightReasons(k), (key) => `might.${key}`, () => 'fair');
  return { ...view, sum: String(Math.round(mightOf(k))) };
}

/** Tone of loyalty, or of stability. */
const firmness = (points: number): 'good' | 'fair' | 'bad' => (points >= 55 ? 'good' : points >= UNREST.murmur ? 'fair' : 'bad');
const FIRMNESS = { good: 'firm', fair: 'uneasy', bad: 'shaky' } as const;
const clamped = (list: Breakdown, aim: number): Breakdown => ({ ...list, sum: String(Math.round(Math.max(0, Math.min(100, aim)))) });

/** Where loyalty or stability is heading, and why. */
function moodView(label: string, reasons: ReturnType<typeof weighLoyalty>): Breakdown {
  return clamped(breakdown(label, reasons, (key) => `loyalty.${key}`, firmness), sumOf(reasons));
}

/** How a city feels about its crown. */
export function loyaltyRow(s: Sim, k: Kingdom, c: City): InspectorRow {
  const { sum, items } = moodView('', weighLoyalty(s, k, c));
  const why = t('inspect.city.loyalty.why', { n: sum, items: items.slice(0, 4).map(({ label, points }) => t('inspect.city.item', { good: label, n: points })).join(', ') });
  return { label: t('inspect.city.loyalty'), value: t('inspect.city.loyalty.of', { n: Math.round(c.loyalty) }), bar: c.loyalty / 100, tone: firmness(c.loyalty), why: s.unrest.gathers(s, c) ? `${t('inspect.city.crowd')} ${why}` : why };
}

/** All kingdoms, the largest first. */
export function kingdomRows(s: Sim): KingdomRow[] {
  return s.kingdoms.list
    .filter(({ proclaimed }) => proclaimed)
    .map((k) => ({
      id: k.id, name: k.name, race: k.race, color: k.color, ruler: k.ruler && rulerOf(s, k) >= 0 ? nameOf(s, k, k.ruler) : t('kingdoms.throne.empty'),
      cities: k.cities.length, people: k.people, might: mightView(k), wars: s.diplomacy.wars(k.id),
    }))
    .sort((a, b) => b.people - a.people || a.id - b.id);
}

/** One kingdom in detail. */
export function kingdomView(s: Sim, k: Kingdom): KingdomView {
  const errand = s.envoys.of(k.id);
  const { ruler } = k;
  const crowned = ruler !== null && rulerOf(s, k) >= 0;
  const firm = stabilityOf(k);
  let gold = 0;
  for (const c of k.cities) gold += c.stock[GOOD.gold];
  const land = k.tiles.toLocaleString('en');
  const cities = [...k.cities].sort((a, b) => Number(b.id === k.capital) - Number(a.id === k.capital) || b.members.length - a.members.length || a.id - b.id);
  return {
    id: k.id, name: k.name, race: k.race, color: k.color, crowned, might: mightView(k), stability: moodView(t('kingdoms.stability.aim'), weighStability(s, k)),
    subtitle: t('kingdoms.subtitle', { race: t(`adjective.${RACES[k.race].key}`), age: years(Math.max(1, Math.floor((s.tick - k.founded) / TICKS_PER_YEAR))) }),
    state: [
      { label: t('kingdoms.people'), value: k.people.toLocaleString('en'), why: k.cities.length === 1 ? t('kingdoms.people.one', { land }) : t('kingdoms.people.why', { n: k.cities.length, land }) },
      { label: t('kingdoms.era'), value: t(`era.${ERAS[k.era].key}`) },
      ...cultureRow(s, s.cities.get(k.capital)?.culture ?? 0, t('inspect.culture.realm')),
      ...crownFaithRow(s, k),
      ...clansOf(s, k),
      { label: t('kingdoms.gold'), value: String(Math.round(gold)) },
      { label: t('kingdoms.stability'), value: t('inspect.city.loyalty.of', { n: Math.round(firm) }), bar: firm / 100, tone: firmness(firm), why: t(`kingdoms.stability.${FIRMNESS[firmness(firm)]}`) },
      ...realmFates(k),
      ...(errand ? [{ label: t('kingdoms.envoy'), value: '', why: mission(errand) }] : []),
    ],
    government: governmentView(s, k),
    folk: folkRows(s, k),
    economy: economyRows(s, k),
    order: orderRows(s, k),
    science: scienceRows(s, k),
    ruler: [rulerRow(s, k), ...(k.proclaimed ? throneRows(s, k) : []), ...(crowned ? traitRows(ruler) : [])],
    reigns: reignRows(s, k),
    heroes: heroRows(s, k),
    wars: warViews(s, k.id),
    past: pastWars(s, k.id),
    armies: armyRows(s, k.id),
    relations: relationsOf(s, k),
    cities: cities.map((c) => ({
      id: c.id, name: c.name, people: c.members.length, trouble: troubleOf(s, c), loyalty: String(Math.round(c.loyalty)), mood: { ...moodView('', weighLoyalty(s, k, c)), tone: firmness(c.loyalty) },
      rank: c.id === k.capital ? t('kingdoms.city.capital', { rank: t(`rank.${RANKS[c.rank].key}`) }) : t(`rank.${RANKS[c.rank].key}`),
    })),
  };
}

function troubleOf(s: Sim, c: City): string | null {
  const holder = c.held === 0 ? null : s.kingdoms.get(c.held);
  if (holder) return t('kingdoms.city.held', { name: holder.name });
  if ((s.sieges.of(c.id)?.begun ?? 0) > 0) return t('kingdoms.city.siege');
  return c.loyalty < UNREST.rises ? t('kingdoms.city.unrest') : null;
}
