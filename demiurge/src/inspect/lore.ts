import { BUILDING, ERAS, LESSON, LESSONS, RANKS, WALLS } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { walllessOf, wallState } from '../civ/Walls';
import type { InspectorRow } from './model';
import { signed } from './stores';
import { percent, years } from './tile';

export const eraName = (era: number): string => t(`era.${ERAS[era].key}`);

/** What a kingdom knows, how it learns, and what stands around its city. */
export function loreRows(s: Sim, c: City): InspectorRow[] {
  const realm = s.kingdoms.get(c.realm);
  if (!realm) return [];
  return [
    { label: t('inspect.lore.era'), value: eraName(realm.era), why: t(`era.${ERAS[realm.era].key}.brings`) },
    nextRow(realm),
    rateRow(s, realm),
    wallRow(s, c),
  ];
}

/** What it learns in a year on its own. */
const paceOf = ({ yearly }: Kingdom): number => yearly.reduce((sum, n, lesson) => (lesson === LESSON.gift ? sum : sum + n), 0);

function nextRow(k: Kingdom): InspectorRow {
  const label = t('inspect.lore.next');
  if (k.era + 1 >= ERAS.length) return { label, value: '', why: t('inspect.lore.last') };
  const from = ERAS[k.era].knowledge;
  const goal = ERAS[k.era + 1].knowledge;
  const rate = paceOf(k);
  const n = Math.floor(k.knowledge);
  return {
    label, value: eraName(k.era + 1), bar: Math.min(1, (k.knowledge - from) / (goal - from)), tone: 'plain',
    why: rate > 0.1 ? t('inspect.lore.progress', { n, goal, years: years(Math.ceil((goal - k.knowledge) / rate)) }) : t('inspect.lore.progress.never', { n, goal }),
  };
}

function rateRow(s: Sim, k: Kingdom): InspectorRow {
  const parts: string[] = [];
  for (const [n, key] of LESSONS.entries()) if (n !== LESSON.gift && k.yearly[n] >= 0.05) parts.push(t('inspect.lore.part', { lesson: t(`lesson.${key}`), n: signed(k.yearly[n]) }));
  let known = 0;
  for (const id of k.met) if (s.kingdoms.get(id)) known++;
  const met = known === 0 ? t('inspect.lore.known.none') : known === 1 ? t('inspect.lore.known.one') : t('inspect.lore.known', { n: known });
  const given = Math.round(k.yearly[LESSON.gift] + k.learned[LESSON.gift]);
  const why = [...(parts.length === 0 ? [] : [`${parts.join(' · ')}.`]), met, ...(given === 0 ? [] : [t('inspect.lore.gift', { n: given })])];
  return { label: t('inspect.lore.rate'), value: t('inspect.city.perYear', { n: signed(paceOf(k)) }), why: why.join(' ') };
}

function wallRow(s: Sim, c: City): InspectorRow {
  const label = t('inspect.lore.wall');
  const missing = walllessOf(c);
  if (missing) {
    const era = eraName(ERAS.findIndex(({ wall }) => wall >= 0));
    return { label, value: t('inspect.lore.wall.none'), why: t(`inspect.lore.wall.${missing}`, { era, rank: t(`rank.${RANKS[WALLS.rank].key}`) }) };
  }
  const { whole, done, all } = wallState(s, c);
  const share = all === 0 ? 0 : whole / all;
  let gates = 0;
  let towers = 0;
  for (const b of c.walls) {
    // Every gate once: at its first piece.
    if (b.type === BUILDING.gate && (b.variant & 9) === 0) gates++;
    else if (b.type === BUILDING.tower) towers++;
  }
  return { label, value: percent(share), bar: share, tone: 'plain', why: t(whole < all ? 'inspect.lore.wall.work' : done < all ? 'inspect.lore.wall.renew' : 'inspect.lore.wall.whole', { gates, towers, era: eraName(c.era) }) };
}
