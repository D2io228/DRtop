import { customsOf } from './customs';
import { CREED, CULTURE, DRIFT, RACES, VALUES, type ValueKey } from '../engine/config';
import { yearOf } from '../engine/Calendar';
import { hash2 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { City } from '../civ/City';
import { givenName } from '../civ/Naming';
import { creedOf, leanOf, type Culture } from '../culture/Culture';
import { driftOf, yearsLeft } from '../culture/Cultures';
import { join } from '../culture/Tongues';
import { listOf } from './grounds';
import type { InspectorModel, InspectorRow, PersonLink } from './model';
import { signed, signedFine } from './stores';
import { percent, years } from './tile';
import { lawAt, lawText } from './house';

/** Cities, and daughters, named at most; examples of names. */
const NAMED = 6;
const EXAMPLES = 6;
/** From here on a value changes what people do in a way worth telling. */
const PLAIN = 0.08;

export const cultureLink = ({ id, name, lost }: Culture): PersonLink => ({ id, name, gone: lost >= 0, to: 'culture' });

/** "They care about war and trade." */
export function caresOf(culture: Culture): string {
  const [a, b] = creedOf(culture).filter((key) => culture.values[VALUES.indexOf(key)] >= CULTURE.tells);
  return a === undefined ? t('culture.cares.none') : b === undefined ? t('culture.cares.one', { a: t(`value.${a}.of`) }) : t('culture.cares', { a: t(`value.${a}.of`), b: t(`value.${b}.of`) });
}

/** What a value does, in numbers. */
function effect(culture: Culture, value: ValueKey): string {
  const lean = leanOf(culture, value);
  if (Math.abs(lean) < PLAIN) return t('value.usual.why');
  const share = (n: number): string => signed(Math.round(lean * n * 100));
  const points = (n: number): string => signed(Math.round(lean * n));
  const { martial, mercantile, scholarly, spiritual, expansionist, isolationist } = CREED;
  switch (value) {
    case 'martial': return t('value.martial.why', { a: share(martial.guards), b: share(martial.arms), c: points(martial.war) });
    case 'mercantile': return t('value.mercantile.why', { a: share(mercantile.trading), b: share(mercantile.gold), c: points(mercantile.pact) });
    case 'scholarly': return t('value.scholarly.why', { a: share(scholarly.wit), b: share(scholarly.scholars) });
    case 'spiritual': return t('value.spiritual.why', { a: points(spiritual.loyalty), b: share(spiritual.weary) });
    case 'expansionist': return t('value.expansionist.why', { a: Math.round((1 + lean * expansionist.crowd) * 100), b: Math.round((1 + lean * expansionist.border) * 100) });
    case 'isolationist': return t('value.isolationist.why', { a: points(isolationist.opinion), b: points(isolationist.pact), c: share(isolationist.spread) });
  }
}

function valueRows(culture: Culture): InspectorRow[] {
  return creedOf(culture).map((key) => {
    const n = culture.values[VALUES.indexOf(key)];
    const word = n >= 75 ? 'most' : n >= CULTURE.tells ? 'much' : n >= 40 ? 'usual' : 'little';
    return { label: t(`value.${key}`), value: t(`value.${word}`), bar: n / 100, tone: 'plain', why: effect(culture, key) };
  });
}

/** Names as they would give them. */
function speechRows(culture: Culture): InspectorRow[] {
  const { tongue, shifts } = culture;
  const list = (make: (seed: number) => string): string => [...new Set(Array.from({ length: EXAMPLES }, (_, n) => make(hash2(culture.id, n, 77))))].join(', ');
  const rows: InspectorRow[] = [
    { label: t('culture.speech.women'), value: '', why: list((seed) => givenName(culture, true, seed)) },
    { label: t('culture.speech.men'), value: '', why: list((seed) => givenName(culture, false, seed)) },
    { label: t('culture.speech.towns'), value: '', why: list((seed) => join(tongue.place[seed % tongue.place.length], tongue.town[(seed >>> 7) % tongue.town.length])) },
  ];
  if (shifts.length > 0) {
    const words = shifts.map(([from, to]) => (to === '' ? t('culture.speech.dropped', { from }) : t('culture.speech.shift', { from, to })));
    rows.push({ label: t('culture.speech.shifts'), value: '', why: `${words.join(', ')}.` });
  }
  return rows;
}

/** Everything about a culture: who lives by it, where it comes from, what it cares about, how it sounds. */
export function describeCulture(s: Sim, culture: Culture): InspectorModel {
  const race = t(`adjective.${RACES[culture.race].key}`);
  const cities = s.cities.list.filter((c) => c.culture === culture.id).sort((a, b) => b.members.length - a.members.length || a.id - b.id);
  const parent = s.cultures.get(culture.parent);
  const daughters = s.cultures.all.filter((other): other is Culture => other !== null && other.parent === culture.id);
  const more = (list: readonly unknown[]): string => (list.length > NAMED ? t('family.more', { n: list.length - NAMED }) : '');
  const people: InspectorRow[] = [
    culture.lost >= 0
      ? { label: t('culture.count'), value: t('culture.count.none'), why: t('culture.count.lost', { n: yearOf(culture.lost) }) }
      : { label: t('culture.count'), value: culture.people.toLocaleString('en'), why: cities.length === 0 ? t('culture.count.wild') : cities.length === 1 ? t('culture.count.one') : t('culture.count.why', { n: cities.length }) },
  ];
  if (cities.length > 0) people.push({ label: t('culture.cities'), value: more(cities), links: cities.slice(0, NAMED).map(({ id, name }) => ({ id, name, gone: false, to: 'city' as const })) });
  people.push({ label: t('culture.began'), value: culture.place || t('culture.began.wild') });
  const law = lawText(lawAt(culture.law));
  people.push({ label: t('law'), value: law.value, why: law.why });
  if (parent) people.push({ label: t('culture.parent'), value: '', links: [cultureLink(parent)], why: `${t(`drift.${culture.why as 'time'}.why`)}${culture.because === '' ? '' : ` ${t('culture.parent.why', { place: culture.place, list: listOf(culture.because, 'drift.', true) })}`}` });
  if (daughters.length > 0) people.push({ label: t('culture.daughters'), value: more(daughters), links: daughters.slice(0, NAMED).map(cultureLink) });
  const second = s.cultures.get(culture.second);
  if (second) people.push({ label: t('culture.second'), value: '', links: [cultureLink(second)] });
  const ways = customsOf(s, culture);
  return {
    key: `culture ${culture.id}`,
    title: t('culture.name', { name: culture.name }),
    subtitle: culture.parent === 0 ? t('culture.subtitle.first', { race }) : t('culture.subtitle', { race, n: yearOf(culture.born) }),
    icon: 'culture',
    sections: [
      { label: t('culture.people'), rows: people },
      ...(ways.length > 0 ? [{ label: t('custom.title'), rows: ways }] : []),
      { label: t('culture.values'), rows: valueRows(culture) },
      { label: t('culture.speech'), rows: speechRows(culture) },
    ],
    actions: [{ id: 'flyTo', labelKey: 'inspect.flyTo', descKey: 'inspect.flyTo.desc' }],
  };
}

/** The customs somebody, or a kingdom, lives by. */
export function cultureRow(s: Sim, id: number, why?: string): InspectorRow[] {
  const culture = s.cultures.get(id);
  return culture ? [{ label: t('inspect.culture'), value: '', links: [cultureLink(culture)], why: why ?? caresOf(culture) }] : [];
}

/** The customs of a city: whose they are, who else lives there, and whether it grows away from its kin. */
export function customRows(s: Sim, c: City): InspectorRow[] {
  const culture = s.cultures.get(c.culture);
  if (!culture) return [];
  const rows = cultureRow(s, c.culture);
  const others = [...c.customs].filter(([id, n]) => id !== c.culture && n > 0).sort((a, b) => b[1] - a[1]);
  if (others.length > 0) {
    const people = Math.max(1, c.members.length);
    const list = others.map(([id, n]) => ({ other: s.cultures.get(id), n })).filter((row): row is { other: Culture; n: number } => row.other !== null);
    rows.push({
      label: t('inspect.culture.others'), value: '', links: list.slice(0, NAMED).map(({ other }) => cultureLink(other)),
      why: t('inspect.culture.others.why', { list: list.map(({ other, n }) => t('inspect.culture.share', { name: other.name, n: Math.max(1, Math.round((n / people) * 100)) })).join(', ') }),
    });
  }
  const heart = s.cities.get(culture.heart);
  if (!heart) return rows;
  if (heart === c) {
    if (culture.cities > 1) rows.push({ label: t('inspect.culture.apart'), value: percent(0), why: t('inspect.culture.apart.heart') });
    return rows;
  }
  const items = driftOf(s, c).map(({ key, points }) => `${t(`drift.${key}`)} ${signedFine(points)}`).join(', ');
  const left = yearsLeft(s, c);
  const then = left === Infinity ? t('inspect.culture.apart.never') : c.members.length < DRIFT.people ? t('inspect.culture.apart.small', { n: DRIFT.people }) : t('inspect.culture.apart.years', { years: years(Math.max(1, left)) });
  rows.push({ label: t('inspect.culture.apart'), value: percent(c.apart / 100), bar: c.apart / 100, tone: 'plain', why: t('inspect.culture.apart.why', { heart: heart.name, items, then }) });
  return rows;
}
