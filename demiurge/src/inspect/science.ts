import { yearOf } from '../engine/Calendar';
import { LORES, PRINT, TICKS_PER_YEAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { costOf, type Find } from '../science/Fields';
import { lacking } from '../science/Needs';
import { ALL_LEVELS, findTitle, loreGives, loreText } from './finds';
import type { InspectorRow } from './model';
import { plain, tellEntry } from './tales';

/** What a people knows, field by field, and where it learned it. */
export function scienceRows(s: Sim, k: Kingdom): InspectorRow[] {
  const rows = [lastFind(k)];
  for (let f = 0; f < LORES.length; f++) rows.push(fieldRow(s, k, f));
  return rows;
}

const originOf = (one: Find): string => {
  const find = findTitle(one.field, one.level);
  const year = yearOf(one.tick);
  return one.from !== '' ? t('inspect.science.taught', { find, from: one.from, year }) : one.name === '' ? t('inspect.science.has', { find }) : t('inspect.science.found', { find, who: one.name, year });
};

function lastFind(k: Kingdom): InspectorRow {
  const label = t('inspect.science.found.last');
  let own: Find | null = null;
  let mine = 0;
  for (const one of k.finds) if (one.from === '') [own, mine] = [one, mine + 1];
  if (!own) return { label, value: t('inspect.science.last.none') };
  return { label, value: findTitle(own.field, own.level), why: t('inspect.science.last', { who: own.name || k.name, year: yearOf(own.tick), own: mine, taught: k.finds.length - mine }) };
}

function fieldRow(s: Sim, k: Kingdom, f: number): InspectorRow {
  const level = k.ages[f];
  const last = level > 0;
  const from = last ? costOf(level) : 0;
  const way = level >= ALL_LEVELS ? 0 : Math.max(0, Math.min(1, (k.fields[f] - from) / (costOf(level + 1) - from)));
  const found = k.finds.findLast((one) => one.field === f && one.level === level);
  const parts = [loreGives(f), found ? originOf(found) : last ? t('inspect.science.has', { find: findTitle(f, level) }) : t('inspect.science.none')];
  if (level < ALL_LEVELS) {
    parts.push(t('inspect.science.next', { find: findTitle(f, level + 1).toLowerCase() }));
    const lack = lacking(s, k, f);
    if (lack) parts.push(t('inspect.science.lacks', { what: t(`lack.of.${lack}`) }));
  }
  let most = 0;
  for (const o of s.kingdoms.list) if (o !== k) most = Math.max(most, o.ages[f]);
  if (last && level > most && s.kingdoms.list.length > 1) parts.push(t('inspect.science.world'));
  else if (most > level) parts.push(most - level === 1 ? t('inspect.science.behind.one') : t('inspect.science.behind', { n: most - level }));
  return { label: loreText(f), value: t('inspect.science.level', { n: level, all: ALL_LEVELS }), bar: (level + way) / ALL_LEVELS, tone: level > k.era ? 'good' : level < k.era ? 'bad' : 'plain', why: parts.join(' ') };
}

/** The paper that a printing house brings out: what the world talks about this year. */
export function pressRows(s: Sim, c: City): InspectorRow[] {
  const lines: string[] = [];
  const { entries } = s.chronicle;
  for (let n = entries.length - 1; n >= 0 && lines.length < PRINT.lines; n--) {
    const { tick, data, weight } = entries[n];
    if (s.tick - tick > TICKS_PER_YEAR * 2) break;
    if (weight > 1 || data.realm === c.realm || data.kingdom === c.realm) lines.push(plain(tellEntry(s, entries[n]).spans));
  }
  const name = `${c.name} ${t(`press.name.${1 + ((c.id * 7) % 6)}` as 'press.name.1')}`;
  return [{ label: t('inspect.press'), value: t('inspect.press.title', { name }), why: lines.length === 0 ? t('inspect.press.none') : lines.join(' ') }];
}
