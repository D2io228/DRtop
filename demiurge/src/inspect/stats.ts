import { CHART, RACES, TICKS_PER_YEAR, yearsToTicks, type SplitKey } from '../engine/config';
import { tickOf, yearOf } from '../engine/Calendar';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { Subject } from '../chronicle/Subjects';
import { countOf, take, type Count, type Foe, type WarRecord } from '../chronicle/Tally';
import { CAUSES } from '../sim/Creatures';
import type { Item } from './breakdown';
import { dateOf } from './course';
import { realmName } from './names';
import { goneOf, type Span } from './tales';

/** What does not belong to any of the groups with a name. */
export const NONE = 0;
export const REST = -1;

/** One group of people, and how many there were in every column of the chart. */
export interface Band {
  /** Its number, NONE or REST. */
  readonly id: number;
  readonly name: string;
  /** Number of its banner color; 0 for whoever has none. */
  readonly color: number;
  /** Where its story is told. */
  readonly to: Subject | null;
  readonly gone: boolean;
  readonly values: readonly number[];
}

/** One column of the chart. */
export interface Moment {
  readonly when: string;
  readonly age: string;
  readonly people: number;
}

/** A line across the chart, or a year below it; `at` = 0..1. */
export interface Mark {
  readonly at: number;
  readonly label: string;
}

export interface WarBar {
  readonly id: number;
  readonly title: string;
  readonly note: string;
  readonly colors: readonly [number, number];
  readonly fallen: number;
  /** First and last column, and the line it stands in. */
  readonly from: number;
  readonly to: number;
  readonly lane: number;
}

export interface WarRow {
  readonly id: number;
  readonly colors: readonly [number, number];
  readonly spans: readonly Span[];
  readonly note: string;
}

export interface Tile {
  readonly key: 'people' | 'born' | 'came' | 'died' | 'wars' | 'fallen' | 'routes' | 'trade' | 'ships';
  readonly value: number;
  readonly desc: string;
  /** What the number consists of. */
  readonly items?: readonly Item[];
}

export interface Toll {
  readonly key: string;
  readonly label: string;
  readonly n: number;
  /** Of the most frequent cause, 0..1. */
  readonly part: number;
  readonly why: string;
}

export interface StatsView {
  readonly split: SplitKey;
  readonly span: number;
  /** Highest number of people that fits into the chart. */
  readonly top: number;
  readonly moments: readonly Moment[];
  /** From the bottom to the top. */
  readonly bands: readonly Band[];
  readonly lines: readonly Mark[];
  readonly years: readonly Mark[];
  readonly tiles: readonly Tile[];
  readonly wars: readonly WarBar[];
  readonly deadliest: readonly WarRow[];
  readonly deaths: readonly Toll[];
}

const LAST = CHART.columns - 1;
const written = (n: number): string => n.toLocaleString('en');
const sum = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0);

/** Percent as people say it. */
export const shareOf = (n: number, all: number): string => (n > 0 && n * 100 < all ? t('stats.share.tiny') : t('stats.share', { n: all === 0 ? 0 : Math.round((n / all) * 100) }));

/** 1, 2, 5, 10, 20, 50 …: the smallest step that needs no more than `most` marks. */
export function stepOf(range: number, most: number): number {
  for (let ten = 1; ; ten *= 10) for (const n of [1, 2, 5]) if (range / (n * ten) <= most) return n * ten;
}

/** The counts the chart shows: the last one before every column, today at the end. */
function columnsOf(counts: readonly Count[]): Count[] {
  const [first, now] = [counts[0].tick, counts[counts.length - 1].tick];
  let k = 0;
  return Array.from({ length: CHART.columns }, (_, column) => {
    const tick = first + ((now - first) * column) / LAST;
    while (k + 1 < counts.length && counts[k + 1].tick <= tick) k++;
    return column === LAST ? counts[counts.length - 1] : counts[k];
  });
}

/** Name, color and story of a group. */
export function groupOf(s: Sim, split: SplitKey, id: number): Pick<Band, 'name' | 'color' | 'to'> | null {
  switch (split) {
    case 'realms': {
      const realm = s.chronicle.annals.realms.get(id)?.of ?? s.kingdoms.get(id);
      return realm?.proclaimed ? { name: realm.name, color: realm.color, to: { to: 'realm', id } } : null;
    }
    case 'peoples': return RACES[id - 1] ? { name: t(`species.${RACES[id - 1].key}.many`), color: CHART.peoples[id - 1] + 1, to: null } : null;
    case 'faiths': { const faith = s.faiths.get(id); return faith && { name: faith.name, color: id, to: { to: 'faith', id } }; }
    case 'cultures': { const culture = s.cultures.get(id); return culture && { name: culture.name, color: id, to: { to: 'culture', id } }; }
  }
}

/** The groups from the oldest to the youngest; small ones are put together, and whoever belongs to none comes last. */
export function bandsOf(s: Sim, split: SplitKey, columns: readonly Count[]): Band[] {
  const values = new Map<number, number[]>();
  const put = (id: number, column: number, n: number): void => {
    let list = values.get(id);
    if (!list) values.set(id, (list = new Array<number>(columns.length).fill(0)));
    list[column] += n;
  };
  const names = new Map<number, ReturnType<typeof groupOf>>();
  for (const [column, { parts }] of columns.entries()) {
    const list = parts[split];
    for (let k = 0; k < list.length; k += 2) {
      const [id, n] = [list[k], list[k + 1]];
      if (!names.has(id)) names.set(id, id === NONE ? null : groupOf(s, split, id));
      put(names.get(id) ? id : NONE, column, n);
    }
  }
  const largest = [...values.keys()].filter((id) => id !== NONE).sort((a, b) => sum(values.get(b) ?? []) - sum(values.get(a) ?? []) || a - b);
  // One that would be alone among the others can just as well be shown.
  const small = largest.slice(largest.length === CHART.bands + 1 ? CHART.bands + 1 : CHART.bands);
  for (const id of small) {
    for (const [column, n] of (values.get(id) ?? []).entries()) put(REST, column, n);
    values.delete(id);
  }
  const named = [...values.keys()].filter((id) => id > 0).sort((a, b) => a - b);
  const others: Band[] = [REST, NONE].filter((id) => values.has(id)).map((id) => ({
    id, color: 0, to: null, gone: false, values: values.get(id) ?? [], name: id === REST ? t('stats.rest', { n: small.length }) : t(`stats.none.${split}`),
  }));
  return [
    ...named.flatMap((id) => {
      const one = names.get(id);
      return one ? [{ id, ...one, gone: one.to !== null && goneOf(s, one.to.to, id), values: values.get(id) ?? [] }] : [];
    }),
    ...others,
  ];
}

function linesOf(top: number): Mark[] {
  const step = stepOf(top, CHART.lines);
  return Array.from({ length: Math.floor(top / step) + 1 }, (_, k) => ({ at: (k * step) / top, label: written(k * step) }));
}

function yearsOf(first: number, now: number): Mark[] {
  const range = Math.max(1, now - first);
  const step = stepOf(range / TICKS_PER_YEAR, CHART.dates);
  const marks: Mark[] = [];
  for (let year = Math.ceil(yearOf(first) / step) * step; year <= yearOf(now); year += step) {
    const at = (tickOf(year) - first) / range;
    if (at >= 0) marks.push({ at, label: written(year) });
  }
  return marks;
}

const against = ({ sides: [a, b] }: WarRecord): string => t('stats.war', { a: a.name, b: realmName(b.name) });
const lasted = ({ since, until }: WarRecord): string => (until < 0 ? t('stats.war.now', { from: dateOf(since) }) : t('stats.war.span', { from: dateOf(since), to: dateOf(until) }));
const slain = ({ fallen }: WarRecord): string => (fallen === 0 ? t('stats.war.fallen.none') : t('stats.war.fallen', { n: written(fallen) }));

/** Every war as a bar under the years it lasted, in as few lines as possible. */
export function barsOf(wars: readonly WarRecord[], first: number, now: number): WarBar[] {
  const ends: number[] = [];
  const column = (tick: number): number => Math.max(0, Math.round(((tick - first) / Math.max(1, now - first)) * LAST));
  return wars.map((war) => {
    const { id, since, until, sides: [a, b], fallen } = war;
    const to = Math.max(CHART.brief - 1, column(until < 0 ? now : until));
    const from = Math.min(column(since), to - CHART.brief + 1);
    let lane = ends.findIndex((end) => end < from - 1);
    if (lane < 0) lane = ends.length;
    ends[lane] = to;
    return { id, title: against(war), note: `${lasted(war)} ${slain(war)}`, colors: [a.color, b.color], fallen, from, to, lane };
  });
}

function rowOf(s: Sim, war: WarRecord): WarRow {
  const { id, sides: [a, b] } = war;
  const link = ({ id: realm, name }: Foe, first: boolean): Span => ({ text: first ? name : realmName(name), to: 'realm', id: realm, gone: goneOf(s, 'realm', realm) });
  const [before, between] = t('stats.war', { a: '|', b: '' }).split('|');
  return { id, colors: [a.color, b.color], spans: [before, link(a, true), between, link(b, false)].filter((span) => span !== ''), note: `${lasted(war)} ${slain(war)}` };
}

/** What is traded today, however far one looks back. */
function tradeOf(s: Sim): Tile[] {
  const { land, sea, landWorth, seaWorth, ships } = s.trade.totals(s);
  return [
    { key: 'routes', value: land + sea, desc: t('stats.tile.routes.desc', { land, sea }) },
    { key: 'trade', value: Math.round(landWorth + seaWorth), desc: t('stats.tile.trade.desc', { land: written(Math.round(landWorth)), sea: written(Math.round(seaWorth)) }) },
    { key: 'ships', value: ships, desc: t('stats.tile.ships.desc') },
  ];
}

/** People then and now, and everything that made the difference. */
function tilesOf(s: Sim, base: Count, now: Count, wars: readonly WarRecord[]): Tile[] {
  const born = now.born - base.born;
  const died = sum(now.died) - sum(base.died);
  // Nobody comes or goes in any other way.
  const came = now.people - base.people - born + died;
  const items: Item[] = [
    { label: t('stats.tile.start', { when: dateOf(base.tick) }), points: written(base.people), good: true },
    { label: t('stats.tile.born'), points: `+${written(born)}`, good: true },
    { label: t('stats.tile.came'), points: `+${written(came)}`, good: true },
    { label: t('stats.tile.died'), points: `−${written(died)}`, good: false },
  ];
  return [
    { key: 'people', value: now.people, desc: t('stats.tile.people.desc'), items },
    { key: 'born', value: born, desc: t('stats.tile.born.desc') },
    { key: 'came', value: came, desc: t('stats.tile.came.desc') },
    { key: 'died', value: died, desc: t('stats.tile.died.desc') },
    { key: 'wars', value: wars.length, desc: t('stats.tile.wars.desc', { n: wars.filter(({ until }) => until < 0).length }) },
    { key: 'fallen', value: wars.reduce((all, { fallen }) => all + fallen, 0), desc: t('stats.tile.fallen.desc') },
    ...tradeOf(s),
  ];
}

function deathsOf(base: Count, now: Count): Toll[] {
  const tolls = CAUSES.map((key, c) => ({ key, n: now.died[c] - base.died[c] })).filter(({ n }) => n > 0).sort((a, b) => b.n - a.n);
  const all = sum(tolls.map(({ n }) => n));
  return tolls.map(({ key, n }) => ({ key, n, label: t(`death.${key}`), part: n / tolls[0].n, why: t('stats.deaths.of', { n: written(n), all: written(all), share: shareOf(n, all) }) }));
}

/** All numbers of the last `span` years (0 = of all time), up to this very moment. */
export function statsOf(s: Sim, split: SplitKey, span: number): StatsView {
  const { tally, ages } = s.chronicle;
  tally.refresh(s);
  const now = take(s);
  const earliest = span === 0 ? 0 : s.tick - yearsToTicks(span);
  const past = tally.counts.filter(({ tick }) => tick < s.tick);
  const start = Math.max(0, past.findLastIndex(({ tick }) => tick <= earliest));
  const counts = [...past.slice(start), now];
  const base = counts[0];
  const columns = columnsOf(counts);
  const wars = tally.wars.filter(({ until }) => until < 0 || until >= base.tick);
  const top = Math.max(4, ...columns.map(({ people }) => people)) * 1.04;
  return {
    split, span, top,
    moments: columns.map(({ tick, people }) => ({ when: dateOf(tick), age: ages.at(tick).name, people })),
    bands: bandsOf(s, split, columns), lines: linesOf(top), years: yearsOf(base.tick, now.tick),
    tiles: tilesOf(s, base, now, wars), wars: barsOf(wars, base.tick, now.tick),
    deadliest: wars.filter(({ fallen }) => fallen > 0).sort((a, b) => b.fallen - a.fallen || a.id - b.id).slice(0, CHART.wars).map((war) => rowOf(s, war)),
    deaths: deathsOf(base, now),
  };
}

/** How many of a group there were from its beginning to its end, or to this day. */
export function curveOf(s: Sim, split: SplitKey, id: number): number[] {
  const counts = [...s.chronicle.tally.counts, take(s)].map(({ parts }) => countOf(parts[split], id));
  const [first, last] = [counts.findIndex((n) => n > 0), counts.findLastIndex((n) => n > 0)];
  return first < 0 ? [] : counts.slice(Math.max(0, first - 1), last + 2);
}
