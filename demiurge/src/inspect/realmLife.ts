import { BOAT, CLASS_DEFS, COMMERCE, GOODS, UNREST } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t, type StrKey } from '../engine/strings';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { weighLoyalty } from '../realm/Loyalty';
import { AFLOAT } from '../sea/Fleet';
import { worthOfLoad } from '../civ/Plunder';
import { WRONGS, wrongsIn } from '../society/Order';
import { wealthOf } from '../society/Measures';
import { amountOf, type TradeRoute } from '../trade/Route';
import { landPast } from './atlas';
import type { InspectorRow, PersonLink } from './model';
import { signed } from './stores';
import { percent } from './tile';

const LISTED = 3;
const joined = (list: readonly string[]): string => list.join(' · ');
const heads = (k: Kingdom): number => Math.max(1, k.cities.reduce((sum, c) => sum + c.members.length, 0));
const written = (n: number): string => Math.round(n).toLocaleString('en');

/** Shares of something the towns count by number, the largest first. */
function sharesOf(k: Kingdom, of: (c: City) => ReadonlyMap<number, number>, name: (id: number) => string): string {
  const sums = new Map<number, number>();
  for (const c of k.cities) for (const [id, n] of of(c)) sums.set(id, (sums.get(id) ?? 0) + n);
  const list = [...sums].filter(([, n]) => n > 0).sort(([a, n], [b, m]) => m - n || a - b).slice(0, LISTED);
  return joined(list.map(([id, n]) => t('realm.share', { name: name(id), share: percent(n / heads(k)) })));
}

/** Who lives in a kingdom: classes, customs, faiths, readers and the ill. */
export function folkRows(s: Sim, k: Kingdom): InspectorRow[] {
  const counts = new Uint32Array(CLASS_DEFS.length);
  let [all, sick, read, grown] = [0, 0, 0, 0];
  for (const c of k.cities) {
    for (const f of s.families.living(c.id)) {
      counts[f.rank] += f.members.length;
      all += f.members.length;
    }
    sick += c.sick;
    read += c.letters * c.adults;
    grown += c.adults;
  }
  const rows: InspectorRow[] = [];
  for (let n = counts.length - 1; n >= 0; n--) if (counts[n] > 0) rows.push({ label: t(`class.${CLASS_DEFS[n].key}` as StrKey), value: written(counts[n]), bar: counts[n] / all, tone: 'plain' });
  rows.push({ label: t('realm.cultures'), value: sharesOf(k, (c) => c.customs, (id) => s.cultures.get(id)?.name ?? t('realm.none')) });
  const faiths = sharesOf(k, (c) => c.creeds, (id) => s.faiths.get(id)?.name ?? t('realm.none'));
  if (faiths !== '') rows.push({ label: t('realm.faiths'), value: faiths });
  if (read > 0) rows.push({ label: t('inspect.letters'), value: percent(read / Math.max(1, grown)), bar: read / Math.max(1, grown), tone: 'plain' });
  if (sick > 0) rows.push({ label: t('realm.sick'), value: written(sick), bar: sick / heads(k), tone: 'bad' });
  return rows;
}

/** What one side of a route sells, per year. */
function sold(route: TradeRoute, town: number): number {
  const flow = route.a === town ? route.there : route.back;
  return GOODS.reduce((sum, _, g) => sum + worthOfLoad(g, amountOf(route, flow, g)), 0);
}

function tradeRow(s: Sim, k: Kingdom): InspectorRow {
  let [out, into] = [0, 0];
  const partners = new Map<number, number>();
  for (const route of s.trade.list) {
    const [a, b] = [s.cities.get(route.a), s.cities.get(route.b)];
    if (!a || !b || (a.realm === k.id) === (b.realm === k.id)) continue;
    const [home, abroad] = a.realm === k.id ? [a, b] : [b, a];
    const [sells, buys] = [sold(route, home.id), sold(route, abroad.id)];
    out += sells;
    into += buys;
    partners.set(abroad.realm, (partners.get(abroad.realm) ?? 0) + sells + buys);
  }
  const label = t('realm.trade');
  if (out + into === 0) return { label, value: t('realm.trade.none'), why: t('realm.trade.none.why') };
  const [[best]] = [...partners].sort(([a, n], [b, m]) => m - n || a - b);
  const why = t('realm.trade.why', { out: written(out), into: written(into), name: s.kingdoms.get(best)?.name ?? '' });
  return { label, value: t('realm.trade.value', { n: signed(Math.round(out - into)) }), tone: out >= into ? 'good' : 'fair', why };
}

/** By number of BOAT. */
const PARTS_OF_FLEET = ['realm.fleet.boats', 'realm.fleet.traders', 'realm.fleet.warships', 'realm.fleet.transports'] as const;

function fleetRow(s: Sim, k: Kingdom): InspectorRow[] {
  const { fleet } = s.boats;
  const counts = PARTS_OF_FLEET.map(() => 0);
  for (let b = 0; b < fleet.count; b++) {
    if (fleet.alive[b] === 0 || fleet.state[b] === AFLOAT.sink || s.cities.get(fleet.city[b])?.realm !== k.id) continue;
    counts[fleet.kind[b]]++;
  }
  const parts = PARTS_OF_FLEET.flatMap((key, kind) => (counts[kind] > 0 ? [t(key, { n: counts[kind] })] : []));
  return parts.length === 0 ? [] : [{ label: t('realm.fleet'), value: joined(parts), why: counts[BOAT.warship] > 0 ? undefined : t('realm.fleet.why') }];
}

/** What a kingdom lives on, and what it has to do with others. */
export function economyRows(s: Sim, k: Kingdom): InspectorRow[] {
  const inhabited = k.cities.filter((c) => c.members.length > 0);
  if (inhabited.length === 0) return [];
  const all = inhabited.reduce((sum, c) => sum + wealthOf(c) * c.members.length, 0);
  const [rich, ...others] = [...inhabited].sort((a, b) => wealthOf(b) - wealthOf(a) || a.id - b.id);
  const poor = others.at(-1);
  const made = GOODS.map((_, g) => ({ g, worth: inhabited.reduce((sum, c) => sum + c.won[g], 0) * COMMERCE.price[g] })).filter(({ worth }) => worth > 0).sort((a, b) => b.worth - a.worth || a.g - b.g);
  const total = made.reduce((sum, { worth }) => sum + worth, 0);
  return [
    { label: t('realm.wealth'), value: t('realm.wealth.value', { n: written(all / heads(k)) }), why: poor ? t('realm.wealth.why', { rich: rich.name, most: written(wealthOf(rich)), poor: poor.name, least: written(wealthOf(poor)) }) : undefined },
    ...(made.length === 0 ? [] : [{ label: t('realm.crafts'), value: joined(made.slice(0, LISTED).map(({ g, worth }) => t('realm.share', { name: t(`good.${GOODS[g].key}`), share: percent(worth / total) }))), why: t('realm.crafts.why') }]),
    tradeRow(s, k),
    ...fleetRow(s, k),
  ];
}

const townLink = ({ id, name }: City): PersonLink => ({ id, name, gone: false, to: 'city' });

/** How its land has grown, what people do to each other, and where a rising is near. */
export function orderRows(s: Sim, k: Kingdom): InspectorRow[] {
  const rows: InspectorRow[] = [];
  const past = landPast(s, k.id);
  if (past && past.before > 0) {
    const change = k.tiles - past.before;
    rows.push({
      label: t('realm.land'), value: t('realm.land.value', { n: written(k.tiles) }), tone: Math.abs(change) * 20 < past.before ? 'plain' : change > 0 ? 'good' : 'bad',
      why: t('realm.land.why', { change: signed(change), years: past.years === 1 ? t('realm.year') : t('realm.years', { n: past.years }), most: written(Math.max(past.most, k.tiles)), year: past.year }),
    });
  }
  const sums = WRONGS.map((key) => k.cities.reduce((sum, c) => sum + wrongsIn(s, c, key), 0));
  const rate = (sums.reduce((a, b) => a + b, 0) * 100) / heads(k);
  rows.push({
    label: t('realm.crime'), value: t(rate < 2 ? 'realm.crime.low' : rate < 8 ? 'realm.crime.some' : 'realm.crime.high'), tone: rate < 2 ? 'good' : rate < 8 ? 'fair' : 'bad',
    why: t('realm.crime.why', { fraud: written(sums[0]), blow: written(sums[1]), killing: written(sums[2]) }),
  });
  const [worst] = [...k.cities].filter((c) => c.members.length > 0).sort((a, b) => a.loyalty - b.loyalty || a.id - b.id);
  if (worst) {
    const danger = Math.max(0, Math.min(1, 1 - (worst.loyalty - UNREST.rises) / (100 - UNREST.rises)));
    const [reason] = weighLoyalty(s, k, worst).sort((a, b) => a.points - b.points);
    const near = worst.loyalty < UNREST.rises ? 'high' : worst.loyalty < UNREST.murmur ? 'some' : 'low';
    rows.push({
      label: t('realm.revolt'), value: t(`realm.revolt.${near}`), bar: danger, tone: near === 'low' ? 'good' : near === 'some' ? 'fair' : 'bad', links: near === 'low' ? undefined : [townLink(worst)],
      why: near === 'low' || reason.points >= 0 ? t('realm.revolt.quiet') : t('realm.revolt.why', { town: worst.name, reason: t(`loyalty.${reason.key}` as StrKey).toLowerCase() }),
    });
  }
  return rows;
}
