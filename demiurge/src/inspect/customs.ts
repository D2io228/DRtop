import { CREEDS, CUSTOMS, FEASTS, KINDS_OF_FAITH, LEARNING, MANY, RESCUE, SEASONS, TICKS_PER_SEASON, TICKS_PER_YEAR, type CustomKey } from '../engine/config';
import { yearOf } from '../engine/Calendar';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { City } from '../civ/City';
import type { Culture } from '../culture/Culture';
import { lifeOf, othersOf, weighCustom } from '../culture/Customs';
import { desksOf } from '../culture/Schools';
import type { Faith } from '../faith/Faith';
import type { Person } from '../folk/Person';
import { feastDay } from '../town/Feasts';
import type { InspectorRow } from './model';
import { percent } from './tile';

/** Reasons named at most, and the points from which one is worth a word. */
const NAMED = 3;
const LEAST = 4;

const choiceText = (topic: CustomKey, choice: string): string => t(`custom.${topic}.${choice}` as 'custom.house.wood');

/** How a people does what everybody does, since when, from whom, and what speaks for it. */
export function customsOf(s: Sim, culture: Culture): InspectorRow[] {
  if (culture.since[0] < 0) return [];
  const cities = s.cities.list.filter((c) => c.culture === culture.id);
  const life = lifeOf(s, cities);
  const others = cities.length > 0 ? othersOf(s, culture, cities) : new Map<number, number>();
  return CUSTOMS.map(({ key }, topic) => {
    const choice = culture.customs[topic];
    const name = MANY[topic][choice].key;
    const words = [t(`custom.${key}.${name}.why` as 'custom.house.wood.why')];
    const teacher = s.cultures.get(culture.whence[topic]);
    if (culture.since[topic] > culture.born || teacher) words.push(t('custom.since', { n: yearOf(culture.since[topic]) }));
    if (teacher) words.push(t('custom.from', { name: teacher.name }));
    if (cities.length > 0) {
      const reasons = weighCustom(s, culture, life, others, topic, choice).filter((reason) => reason.points >= LEAST && reason.key !== 'whim').sort((a, b) => b.points - a.points);
      if (reasons.length > 0) words.push(t('custom.because', { list: reasons.slice(0, NAMED).map((reason) => t(`custom.reason.${reason.key}`)).join(', ') }));
    }
    return { label: t(`custom.${key}`), value: choiceText(key, name), why: words.join(' ') };
  });
}

/** "Houses", "under turf", "of wood" for the story of a change. */
export const customWords = (custom: string, choice: string, was: string): { topic: string; choice: string; was: string } => ({
  topic: t(`custom.${custom as CustomKey}`), choice: choiceText(custom as CustomKey, choice), was: choiceText(custom as CustomKey, was),
});

/** The yearly feast of a town, how many can read, and what it was saved from. */
export function mannerRows(s: Sim, c: City): InspectorRow[] {
  const rows: InspectorRow[] = [];
  const culture = s.cultures.get(c.culture);
  if (culture && culture.since[0] >= 0) {
    const kind = c.feast >= 0 ? c.feast : culture.customs[CUSTOMS.findIndex(({ key }) => key === 'feast')];
    const name = t(`feast.${FEASTS[kind]}`);
    const season = t(`season.${SEASONS[Math.floor(feastDay(s, c) / TICKS_PER_SEASON)]}`);
    const lately = s.tick - c.feasted <= TICKS_PER_YEAR * 2;
    const why = [lately ? t('inspect.feast.why', { name: name.charAt(0).toUpperCase() + name.slice(1) }) : t('inspect.feast.never')];
    if (c.rescueDay >= 0) why.push(t('inspect.feast.rescue'));
    rows.push({ label: t('inspect.feast'), value: c.feast >= 0 ? t('inspect.feast.now') : t('inspect.feast.day', { season }), tone: c.feast >= 0 ? 'good' : 'plain', why: why.join(' ') });
  }
  if (c.era >= LEARNING.era) rows.push({ label: t('inspect.letters'), value: percent(c.letters), bar: c.letters, tone: 'plain', why: t('inspect.letters.why', { n: desksOf(s, c) }) });
  const saved = s.rescues.of(c.id);
  const last = saved.at(-1);
  if (last) {
    const words = { danger: t(`danger.${last.danger}`), year: yearOf(last.tick), most: RESCUE.cult };
    rows.push({ label: t('inspect.rescues'), value: saved.length === 1 ? t('inspect.rescues.one') : t('inspect.rescues.value', { n: saved.length }), tone: 'good', why: t(c.rescueDay >= 0 ? 'inspect.rescues.cult' : 'inspect.rescues.why', words) });
  }
  return rows;
}

export const lettersRow = (p: Person): InspectorRow => ({ label: t('inspect.person.letters'), value: t(p.letters ? 'inspect.person.letters.yes' : 'inspect.person.letters.no') });

/** What people pray to, and what follows from it. */
export function kindRows(faith: Faith): InspectorRow[] {
  const key = KINDS_OF_FAITH[faith.kind];
  const rows: InspectorRow[] = [{ label: t('faith.kind'), value: t(`creed.${key}`), why: t(`creed.${key}.why`), tone: CREEDS[key].loyalty > 2 ? 'good' : 'plain' }];
  if (faith.reformed >= 0) rows.push({ label: t('faith.reformed'), value: t('inspect.born.year', { n: yearOf(faith.reformed) }) });
  return rows;
}

