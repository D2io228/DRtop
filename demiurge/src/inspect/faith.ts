import { kindRows } from './customs';
import { RACES, SCHISM, SERMON, TENET, TENETS, type TenetKey } from '../engine/config';
import { yearOf } from '../engine/Calendar';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import type { Faith } from '../faith/Faith';
import type { CallKey } from '../faith/Faiths';
import { weighSchism, yearsToSchism, type SchismKey, type SermonKey } from '../faith/Persuasion';
import { slotOf, type Person } from '../folk/Person';
import { reasonsIn } from '../realm/Because';
import { sumOf } from '../realm/Opinions';
import { listOf } from './grounds';
import type { InspectorModel, InspectorRow, PersonLink } from './model';
import { nameById } from './names';
import { signed, signedFine } from './stores';
import { percent, years } from './tile';

/** Cities, crowns and daughters named at most. */
const NAMED = 6;

export const faithLink = ({ id, name, lost }: Faith): PersonLink => ({ id, name, gone: lost >= 0, to: 'faith' });
/** The sign of a faith in its color; the ring of a branch is of silver. */
export const sealOf = ({ id, race, sign, parent }: Faith): NonNullable<InspectorRow['arms']> => ({ seed: id, race, sign, branch: parent !== 0 });

/** What a tenet does, in numbers. */
export function tenetEffect(key: TenetKey): string {
  const share = (n: number): number => Math.round(Math.abs(n) * 100);
  const say = (a: string | number, b: string | number = '', c: string | number = ''): string => t(`tenet.${key}.why`, { a, b, c });
  const { word, sword, mercy, alms, crown, books, plow, hammer, scales, horizon, purity, groves } = TENET;
  switch (key) {
    case 'word': return say(word.sermon);
    case 'sword': return say(share(sword.arms), share(sword.guards));
    case 'mercy': return say(signed(mercy.war), mercy.opinion, mercy.loyalty);
    case 'alms': return say(alms.loyalty, share(alms.famine));
    case 'crown': return say(crown.loyal, signed(crown.apart));
    case 'books': return say(share(books.wit), share(books.study));
    case 'plow': return say(share(plow.farming));
    case 'hammer': return say(share(hammer.smithing), share(hammer.mining));
    case 'scales': return say(share(scales.trading));
    case 'horizon': return say(share(horizon.rest), share(horizon.crowd));
    case 'purity': return say(signed(purity.stays), share(purity.opinion - 1));
    case 'groves': return say(share(groves.hunting), share(groves.gathering));
  }
}

const more = (list: readonly unknown[]): string => (list.length > NAMED ? t('family.more', { n: list.length - NAMED }) : '');

function believerRows(s: Sim, faith: Faith): InspectorRow[] {
  const label = t('faith.count');
  if (faith.lost >= 0) return [{ label, value: t('faith.count.none'), why: t('faith.count.lost', { n: yearOf(faith.lost) }) }, { label: t('faith.won'), value: faith.won.toLocaleString('en') }];
  const cities = s.cities.list.filter((c) => c.faith === faith.id).sort((a, b) => b.members.length - a.members.length || a.id - b.id);
  const rows: InspectorRow[] = [{ label, value: faith.people.toLocaleString('en'), why: cities.length === 0 ? t('faith.count.few') : cities.length === 1 ? t('faith.count.one') : t('faith.count.why', { n: cities.length }) }];
  const peoples = RACES.map(() => 0);
  for (const c of s.cities.list) if (c.creeds.has(faith.id)) for (const i of c.members) if (s.folk.of(s, i).faith === faith.id) peoples[s.folk.of(s, i).race]++;
  if (peoples.filter((n) => n > 0).length > 1) {
    const list = peoples.map((n, race) => ({ n, race })).filter(({ n }) => n > 0).sort((a, b) => b.n - a.n);
    rows.push({ label: t('faith.peoples'), value: '', why: list.map(({ n, race }) => `${t(`species.${RACES[race].key}.many`)} ${n}`).join(', ') });
  }
  const crowns = s.kingdoms.list.filter((k) => k.proclaimed && s.faiths.of(s, k.id) === faith);
  if (crowns.length > 0) rows.push({ label: t('faith.crowns'), value: more(crowns), links: crowns.slice(0, NAMED).map(({ id, name }) => ({ id, name, gone: false, to: 'realm' as const })) });
  if (cities.length > 0) rows.push({ label: t('faith.cities'), value: more(cities), links: cities.slice(0, NAMED).map(({ id, name }) => ({ id, name, gone: false, to: 'city' as const })) });
  rows.push({ label: t('faith.won'), value: faith.won.toLocaleString('en') });
  return rows;
}

function rootRows(s: Sim, faith: Faith): InspectorRow[] {
  const prophet = s.folk.get(faith.prophet);
  const parent = s.faiths.get(faith.parent);
  const why = parent ? (faith.why === 'revelation' ? t('faith.call.revelation') : t(`schism.${faith.why as Exclude<SchismKey, 'priest' | 'realm' | 'prophet'>}.why`)) : t(`faith.call.${faith.why as CallKey}`);
  const rows: InspectorRow[] = [{ label: t('faith.prophet'), value: '', links: [{ id: faith.prophet, name: nameById(s, faith.prophet, ''), gone: slotOf(s, prophet) < 0 }], why }];
  const holy = s.cities.get(faith.city);
  rows.push(holy ? { label: t('faith.holy'), value: '', links: [{ id: holy.id, name: holy.name, gone: false, to: 'city' }], why: holy.faith === faith.id ? undefined : t('faith.holy.fallen') }
    : { label: t('faith.holy'), value: faith.city === 0 ? t('faith.holy.wild') : '', why: faith.city === 0 ? undefined : t('faith.holy.lost', { name: faith.place }) });
  if (parent) rows.push({ label: t('faith.parent'), value: '', links: [faithLink(parent)], arms: sealOf(parent), why: faith.because === '' ? undefined : t('faith.parent.why', { place: faith.place, list: listOf(faith.because, 'schism.', true) }) });
  const daughters = s.faiths.all.filter((other): other is Faith => other !== null && other.parent === faith.id);
  if (daughters.length > 0) rows.push({ label: t('faith.daughters'), value: more(daughters), links: daughters.slice(0, NAMED).map(faithLink) });
  return rows;
}

/** Everything about a faith: who holds it, where it comes from, what it teaches. */
export function describeFaith(s: Sim, faith: Faith): InspectorModel {
  const parent = s.faiths.get(faith.parent);
  return {
    key: `faith ${faith.id}`,
    title: faith.name,
    subtitle: faith.lost >= 0 ? t('faith.subtitle.lost', { n: yearOf(faith.lost) }) : parent ? t('faith.subtitle.branch', { n: yearOf(faith.born), from: parent.name }) : t('faith.subtitle', { n: yearOf(faith.born) }),
    arms: sealOf(faith),
    sections: [
      { label: t('faith.believers'), rows: believerRows(s, faith) },
      { label: t('faith.tenets'), rows: [...kindRows(faith), ...faith.tenets.map((n) => ({ label: t(`tenet.${TENETS[n]}`), value: '', why: tenetEffect(TENETS[n]) }))] },
      { label: t('faith.roots'), rows: rootRows(s, faith) },
    ],
    actions: [{ id: 'flyTo', labelKey: 'inspect.flyTo', descKey: 'inspect.flyTo.desc' }],
  };
}

/** "The chance was 23 %: the word itself +6, …" */
function odds(because: string): string {
  const list = listOf(because, 'plea.');
  const chance = Math.max(SERMON.least, Math.min(SERMON.top, sumOf(reasonsIn(because))));
  return list === '' ? '' : t('belief.odds', { n: Math.round(chance), list: list.charAt(0).toLowerCase() + list.slice(1) });
}

/** How somebody came to believe what they do. */
function beliefOf(s: Sim, { belief }: Person): string {
  if (!belief) return '';
  const { how, by, why, since } = belief;
  const [name, n] = [nameById(s, by, ''), yearOf(since)];
  if (how === 'sermon') return [t('belief.sermon', { name, n, why: t(`sermon.${why as SermonKey}`) }), odds(belief.because)].filter((text) => text !== '').join(' ');
  return how === 'born' && name === '' ? t('belief.born.home') : t(`belief.${how}`, { name, n });
}

/** What somebody believes in; nothing as long as nobody has spoken of any faith. */
export function faithRow(s: Sim, p: Person): InspectorRow[] {
  const faith = s.faiths.get(p.faith);
  if (faith) return [{ label: t('inspect.faith'), value: '', links: [faithLink(faith)], arms: sealOf(faith), why: beliefOf(s, p) }];
  return s.faiths.all.length > 1 ? [{ label: t('inspect.faith'), value: t('inspect.faith.none'), why: t('inspect.faith.none.why') }] : [];
}

/** What a crown kneels before. */
export function crownFaithRow(s: Sim, k: Kingdom): InspectorRow[] {
  const faith = s.faiths.of(s, k.id);
  return faith ? [{ label: t('inspect.faith'), value: '', links: [faithLink(faith)], arms: sealOf(faith), why: t('inspect.faith.realm') }] : [];
}

/** The faith of a city, the others in town, and whether it goes its own way. */
export function creedRows(s: Sim, c: City): InspectorRow[] {
  if (s.faiths.all.length <= 1) return [];
  const label = t('inspect.faith');
  const faith = s.faiths.get(c.faith);
  const people = Math.max(1, c.members.length);
  const share = (n: number): number => Math.max(1, Math.round((n / people) * 100));
  const rows: InspectorRow[] = [faith
    ? { label, value: '', links: [faithLink(faith)], arms: sealOf(faith), why: t(faith.city === c.id ? 'inspect.faith.city.holy' : 'inspect.faith.city.why', { n: share(c.creeds.get(faith.id) ?? 0) }) }
    : { label, value: t('inspect.faith.none'), why: t('inspect.faith.city.none') }];
  const others: Array<{ other: Faith; n: number }> = [];
  let believers = c.creeds.get(c.faith) ?? 0;
  for (const [id, n] of c.creeds) {
    const other = s.faiths.get(id);
    if (!other || other === faith) continue;
    others.push({ other, n });
    believers += n;
  }
  if (others.length > 0) {
    others.sort((a, b) => b.n - a.n);
    const list = `${others.map(({ other, n }) => t('inspect.faith.share', { name: other.name, n: share(n) })).join(', ')}.`;
    rows.push({ label: t('inspect.faith.others'), value: '', links: others.slice(0, NAMED).map(({ other }) => faithLink(other)), why: believers < people ? `${list} ${t('inspect.faith.others.none', { n: share(people - believers) })}` : list });
  }
  if (faith && faith.city !== c.id) {
    const reasons = weighSchism(s, faith, c);
    const left = yearsToSchism(sumOf(reasons), c.strain);
    const items = reasons.sort((a, b) => Math.abs(b.points) - Math.abs(a.points)).map(({ key, points }) => `${t(`schism.${key}`)} ${signedFine(points)}`).join(', ');
    const then = left === Infinity ? t('inspect.faith.strain.never') : people < SCHISM.least ? t('inspect.faith.strain.small', { n: SCHISM.least }) : t('inspect.faith.strain.years', { years: years(Math.max(1, left)) });
    rows.push({ label: t('inspect.faith.strain'), value: percent(c.strain / 100), bar: c.strain / 100, tone: 'plain', why: t('inspect.faith.strain.why', { items, then }) });
  }
  return rows;
}
