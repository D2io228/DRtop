import { COALITION, LEAGUE } from '../engine/config';
import { yearOf } from '../engine/Calendar';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { guessOf, sureOf } from '../court/Interests';
import type { Tiding } from '../court/Tidings';
import type { Family } from '../family/Families';
import { mightOf } from '../realm/Might';
import { captiveRows } from './campaign';
import type { InspectorRow } from './model';
import { timeOf } from './teller';
import { percent } from './tile';

/** Lines of news on the card of a kingdom at once. */
const LINES = 4;

const newsLine = (one: Tiding): string => t('news.of', { news: t(`news.${one.kind}`), name: one.name });

/** What a crown has heard, what it cannot know yet, whom it watches, and who stands together against whom. */
export function courtRows(s: Sim, k: Kingdom): InspectorRow[] {
  const rows: InspectorRow[] = [];
  const own = s.tidings.list.filter(({ realm }) => realm === k.id);
  for (const one of own.filter(({ heard }) => heard < 0).slice(-LINES)) {
    const more = one.lost ? ` ${t('inspect.court.lost')}` : one.rider === 0 ? ` ${t('inspect.court.nobody')}` : '';
    rows.push({ label: t('inspect.court.way'), value: newsLine(one), why: t('inspect.court.way.why', { ago: timeOf(s.tick - one.since) }) + more, tone: 'fair' });
  }
  for (const one of own.filter(({ heard, by }) => heard >= 0 && by !== 'sight').slice(-LINES).reverse()) {
    rows.push({ label: t('inspect.court.heard'), value: newsLine(one), why: `${t('inspect.court.heard.why', { late: timeOf(one.heard - one.since) })} ${one.by === '' ? '' : t(`news.by.${one.by}`)}` });
  }
  if (rows.length === 0) rows.push({ label: t('inspect.court.none'), value: '', why: t('inspect.court.none.why') });
  const posts = s.tidings.posts.filter(({ city }) => s.cities.get(city)?.realm === k.id).length;
  if (posts > 0) rows.push({ label: t('inspect.court.posts'), value: String(posts), why: t('inspect.court.posts.why') });
  for (const id of k.met) {
    const o = s.kingdoms.get(id);
    if (!o?.proclaimed || (!s.wars.between(k.id, id) && s.spies.seen(k.id, id) === 0)) continue;
    const sure = sureOf(s, k, o);
    rows.push({ label: t('inspect.court.sure', { name: o.name }), value: String(Math.round(mightOf(o) * guessOf(s, k, o))), bar: sure, tone: sure > 0.7 ? 'good' : sure > 0.4 ? 'fair' : 'bad', why: t('inspect.court.sure.why') });
  }
  for (const errand of s.envoys.list) {
    if (errand.kind !== 'spy' || !errand.mission || errand.from !== k.id) continue;
    rows.push({ label: t('inspect.court.spies'), value: s.kingdoms.get(errand.to)?.name ?? '', why: t('inspect.court.spies.why', { name: s.kingdoms.get(errand.to)?.name ?? '', what: t(`mission.${errand.mission}`) }) });
  }
  rows.push(...captiveRows(s, k));
  const [menace, bar] = [s.coalitions.menaceOf(s, k), s.coalitions.barOf(s)];
  if (menace >= bar * COALITION.over && s.kingdoms.list.filter(({ proclaimed }) => proclaimed).length >= COALITION.realms) rows.push({ label: t('inspect.court.menace'), value: percent(Math.min(1, menace)), bar: Math.min(1, menace), tone: menace >= bar ? 'bad' : 'fair', why: t('inspect.court.menace.why', { n: percent(bar) }) });
  const names = (ids: readonly number[]): string => ids.map((id) => s.kingdoms.get(id)?.name ?? '').filter((name) => name !== '').join(', ');
  for (const one of s.coalitions.all) {
    if (one.ended >= 0) continue;
    if (one.foe === k.id) rows.push({ label: t('inspect.court.feared'), value: names(one.members), why: t('inspect.court.feared.why'), tone: 'bad' });
    else if (one.members.includes(k.id)) rows.push({ label: t('inspect.court.coalition'), value: one.name, why: t('inspect.court.coalition.why', { name: one.name, year: yearOf(one.since), names: names(one.members.filter((id) => id !== k.id)) }) });
  }
  return rows;
}

/** The league a town belongs to, and the company its merchants founded. */
export function unionRows(s: Sim, c: City): InspectorRow[] {
  const rows: InspectorRow[] = [];
  const league = s.leagues.of(c.id);
  if (league) {
    const names = league.towns.flatMap((id) => (id === c.id ? [] : (s.cities.get(id)?.name ?? [])));
    rows.push({ label: t('inspect.league'), value: league.name, why: t('inspect.league.why', { names: names.join(', '), head: s.cities.get(league.head)?.name ?? '' }) });
    const richest = s.kingdoms.list.every((k) => (s.states.of(k.id)?.chest ?? 0) < league.chest);
    rows.push({ label: t('inspect.league.chest'), value: String(Math.round(league.chest)), why: t('inspect.league.chest.why', { guard: percent(league.guard), n: league.warded, given: Math.round(league.given) }) + (richest && league.chest > LEAGUE.spare ? ` ${t('inspect.league.richer')}` : '') });
    const shunned = [...league.shunned].flatMap(([id, until]) => (until > s.tick ? (s.kingdoms.get(id)?.name ?? []) : []));
    if (shunned.length > 0) rows.push({ label: t('inspect.league.shuns'), value: shunned.join(', '), why: t('inspect.league.shuns.why') });
  }
  const company = s.companies.of(c.id);
  if (company) {
    rows.push({ label: t('inspect.company'), value: company.name, why: t('inspect.company.why', { n: company.shares.size }) });
    rows.push({
      label: t('inspect.company.books'), value: String(Math.round(company.capital)), tone: company.profit < 0 ? 'bad' : 'good', bar: Math.min(1, company.capital / Math.max(1, company.founded * 2)),
      why: t('inspect.company.books.why', { profit: Math.round(company.profit), paid: Math.round(company.paid), lost: Math.round(company.lost) }),
    });
    const houses = company.posts.flatMap((id) => s.cities.get(id)?.name ?? []);
    if (houses.length > 0) rows.push({ label: t('inspect.company.posts'), value: houses.join(', ') });
  }
  return rows;
}

/** A share in a company, on the card of a family. */
export function shareRows(s: Sim, f: Family): InspectorRow[] {
  return s.companies.all.flatMap((one) => {
    const part = one.shares.get(f.id);
    return part === undefined || one.ended >= 0 ? [] : [{ label: t('inspect.company.shares'), value: String(Math.round((part / one.founded) * one.capital)), why: t('inspect.company.shares.why', { name: one.name }) }];
  });
}
