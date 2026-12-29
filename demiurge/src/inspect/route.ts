import { GOOD, GOODS } from '../engine/config';
import { yearOf } from '../engine/Calendar';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { City } from '../civ/City';
import { sumOf } from '../realm/Opinions';
import { TREK } from '../trade/Caravan';
import { ageOf, amountOf, gainOf, goodsOn, richFrom, worthOf, type Flow, type TradeRoute } from '../trade/Route';
import type { InspectorModel, InspectorRow, PersonLink } from './model';
import { signedFine } from './stores';
import { percent, years } from './tile';

/** Goods named for each direction. */
const NAMED = 4;

const cityLink = (id: number, name: string): PersonLink => ({ id, name, to: 'city', gone: false });
const whole = (n: number): string => Math.round(n).toLocaleString('en');

/** "Grain 34, wood 12". */
function cargo(route: TradeRoute, flow: Flow): string {
  return goodsOn(route, flow).slice(0, NAMED).map((g) => t('route.good', { good: t(`good.${GOODS[g].key}`), n: whole(amountOf(route, flow, g)) })).join(', ');
}

/** How many caravans or ships are on their way right now. */
function underWay(s: Sim, route: TradeRoute): number {
  if (!route.sea) return s.trade.caravans.list.filter((caravan) => caravan.route === route.id && caravan.stage !== TREK.over).length;
  let n = 0;
  for (const { from, to } of s.trade.merchants.voyages.values()) if ((from === route.a && to === route.b) || (from === route.b && to === route.a)) n++;
  return n;
}

function stateRow(s: Sim, route: TradeRoute): InspectorRow {
  const label = t('route.state');
  if (route.halt !== null) return { label, value: t('route.state.closed'), why: `${t(`route.halt.${route.halt}`)} ${t('route.halt.since', { age: years(ageOf({ since: route.haltedAt }, s.tick)) })}` };
  const n = underWay(s, route);
  const kind = route.sea ? 'ship' : 'caravan';
  return { label, value: t('route.state.open'), why: n === 0 ? t(`route.waits.${kind}`) : n === 1 ? t(`route.under.${kind}`) : t(`route.under.${kind}s`, { n }) };
}

function wayRows(s: Sim, route: TradeRoute): InspectorRow[] {
  return [
    { label: t('route.way'), value: route.length === 0 ? t('route.way.unknown') : t('route.tiles', { n: Math.round(route.length) }), why: route.sea ? t('route.way.sea') : t('route.way.land', { n: percent(route.paved) }) },
    ...(route.fords > 0 ? [{ label: t('route.fords'), value: String(route.fords), tone: 'bad' as const, why: t('route.fords.why') }] : []),
    { label: t('route.age'), value: years(ageOf(route, s.tick)), why: t('route.age.why', { n: yearOf(route.since) }) },
    { label: t('route.trips'), value: whole(route.trips), why: t('route.trips.why', { ago: years(ageOf({ since: route.last }, s.tick)) }) },
    ...(route.robbed.length > 0 ? [{ label: t('route.robbed'), value: String(route.robbed.length), why: t('route.robbed.why') }] : []),
  ];
}

/** What a journey earns, item by item, and why a rich town earns less. */
function goldRows(s: Sim, route: TradeRoute, a: City, b: City): InspectorRow[] {
  const gains = gainOf(s, route, a, b);
  const list = gains.map(({ key, points }) => `${t(`gain.${key}`)} ${signedFine(points)}`).join(', ');
  const full = [a, b].find((c) => c.stock[GOOD.gold] > richFrom(c) * 0.8);
  return [
    { label: t('route.worth'), value: t('route.worth.year', { n: whole(worthOf(route)) }), why: t(route.years === 0 ? 'route.worth.first' : 'route.worth.why') },
    { label: t('route.gold'), value: t('route.gold.each', { n: signedFine(sumOf(gains)) }), why: [t('route.gold.why', { list }), ...(full ? [t('route.gold.full', { city: full.name })] : [])].join(' ') },
    { label: t('route.earned'), value: whole(route.gold), why: t('route.earned.why') },
  ];
}

/** What came along with the goods. */
function broughtRows(s: Sim, route: TradeRoute, a: City, b: City): InspectorRow[] {
  const rows: InspectorRow[] = [];
  const [one, two] = [s.kingdoms.get(a.realm), s.kingdoms.get(b.realm)];
  if (a.realm === b.realm) rows.push({ label: t('route.bond'), value: t('route.bond.kin'), why: t('route.bond.kin.why') });
  else {
    rows.push({ label: t('route.bond'), value: signedFine(s.trade.bond(a.realm, b.realm)), why: t('route.bond.why', { one: one?.name ?? '', two: two?.name ?? '' }) });
    rows.push({ label: t('route.lore'), value: signedFine(route.lessons), why: t('route.lore.why') });
  }
  rows.push({ label: t('route.faith'), value: route.souls === 0 ? t('route.faith.none') : whole(route.souls), why: t(route.souls === 0 ? 'route.faith.none.why' : 'route.faith.why') });
  const { ills } = route;
  rows.push(ills.length === 0 ? { label: t('route.ills'), value: t('route.ills.none') }
    : { label: t('route.ills'), value: '', links: ills.map(({ plague, name }) => ({ id: plague, name, to: 'plague' as const, gone: (s.plagues.get(plague)?.over ?? 0) >= 0 })), why: t('route.ills.why', { n: yearOf(ills[ills.length - 1].tick) }) });
  return rows;
}

/** Everything about a standing trade route: who trades, what goes where, what it is worth and what it has brought. */
export function describeRoute(s: Sim, route: TradeRoute): InspectorModel | null {
  const [a, b] = [s.cities.get(route.a), s.cities.get(route.b)];
  if (!a || !b) return null;
  const goods: InspectorRow[] = [[a, route.there] as const, [b, route.back] as const].map(([c, flow]) => ({ label: t('route.from'), value: '', links: [cityLink(c.id, c.name)], why: cargo(route, flow) || t('route.nothing') }));
  return {
    key: `route ${route.id}`,
    title: t('route.title', { a: a.name, b: b.name }),
    subtitle: t(route.sea ? 'route.subtitle.sea' : 'route.subtitle.land'),
    icon: route.sea ? 'boat' : 'caravan',
    sections: [
      { label: t('route.goods'), rows: goods },
      { label: t('route.wealth'), rows: goldRows(s, route, a, b) },
      { label: t('route.brought'), rows: broughtRows(s, route, a, b) },
      { label: t('route.itself'), rows: [stateRow(s, route), ...wayRows(s, route)] },
    ],
    actions: [
      { id: 'flyTo', labelKey: 'inspect.flyTo', descKey: 'inspect.flyTo.desc' },
      { id: 'tradeMap', labelKey: 'route.map', descKey: 'route.map.desc' },
    ],
  };
}

/** The routes of a city, the richest first, each a door to its own card. */
export function routeSection(s: Sim, c: City): InspectorModel['sections'] {
  const routes = [...s.trade.of(c.id)].sort((x, y) => worthOf(y) - worthOf(x));
  if (routes.length === 0) return [];
  return [{
    label: t('city.routes'),
    rows: routes.map((route) => {
      const own = route.a === c.id;
      const [out, back] = own ? [route.there, route.back] : [route.back, route.there];
      const name = s.cities.get(own ? route.b : route.a)?.name ?? route.names[own ? 1 : 0];
      const [goes, comes] = [cargo(route, out), cargo(route, back)];
      const why = route.halt !== null ? t(`route.halt.${route.halt}`) : [goes && t('city.routes.out', { list: goes }), comes && t('city.routes.back', { list: comes })].filter((text) => text !== '').join(' ') || t('city.routes.young');
      return { label: t(route.sea ? 'city.routes.sea' : 'city.routes.land'), value: t('route.worth.year', { n: whole(worthOf(route)) }), links: [{ id: route.id, name, to: 'route' as const, gone: false }], why };
    }),
  }];
}
