import { RACES, RANKS, TICKS_PER_YEAR, TRAIT_DEFS, TRAITS } from '../engine/config';
import type { GameEvent } from '../engine/EventBus';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { Kingdom } from '../civ/Kingdoms';
import { rulerOf, type Ruler } from '../realm/Rulers';
import type { InspectorModel, InspectorRow } from './model';
import { nameById } from './names';
import { years } from './tile';
import { claimOf, claimRows } from './house';

/** "Queen Agwen". */
export function titled(race: number, name: string, female: boolean): string {
  return t('title.name', { title: t(`title.${RACES[race].key}.${female ? 'female' : 'male'}`), name });
}

export const nameOf = (s: Sim, k: Kingdom, { person, name, female }: Ruler): string => titled(k.race, nameById(s, person, name), female);

/** The same from the facts of an event about a ruler. */
export const rulerIn = (s: Sim, data: GameEvent['data']): string => titled(Number(data?.race), nameById(s, Number(data?.person ?? 0), String(data?.name)), data?.female === 1);

const reignOf = (s: Sim, { since }: Ruler): string => years(Math.max(1, Math.floor((s.tick - since) / TICKS_PER_YEAR)));

/** "Brave, greedy". */
export const natureOf = ({ traits }: Pick<Ruler, 'traits'>): string =>
  traits.map((trait, n) => (n === 0 ? t(`trait.${TRAITS[trait].key}`) : t(`trait.${TRAITS[trait].key}`).toLowerCase())).join(', ');

/** Who rules a kingdom, in one line. */
export function rulerRow(s: Sim, k: Kingdom): InspectorRow {
  const label = t('inspect.crown.ruler');
  if (!k.proclaimed) return { label, value: t('inspect.crown.young'), why: t('inspect.crown.young.why', { n: RANKS[1].people }) };
  const { ruler } = k;
  if (!ruler || rulerOf(s, k) < 0) {
    return { label, value: t('inspect.crown.empty'), why: ruler ? t('inspect.crown.empty.why', { name: nameOf(s, k, ruler) }) : t('inspect.crown.first.why') };
  }
  return { label, value: nameOf(s, k, ruler), why: t('inspect.crown.ruler.why', { traits: natureOf(ruler), years: reignOf(s, ruler) }) };
}

/** What kind of person rules: one row per trait. */
export const traitRows = ({ traits }: Ruler): InspectorRow[] =>
  traits.map((trait) => {
    const { key } = TRAITS[trait];
    return { label: t(`trait.${key}`), value: '', why: t(`trait.${key}.why`, { n: Math.round(Math.abs(TRAIT_DEFS[trait].wit) * 100) }) };
  });

/** Crown, claim and character of one person; nothing for everybody else. */
export function crownSection(s: Sim, i: number): InspectorModel['sections'] {
  const { pool } = s.animals;
  const k = s.kingdoms.get(s.cities.get(pool.city[i])?.realm ?? 0);
  if (!k?.ruler || rulerOf(s, k) !== i) {
    const rows = claimRows(s, i);
    return rows.length > 0 ? [{ label: t('inspect.crown'), rows }] : [];
  }
  const { ruler } = k;
  const reign = k.reigns.at(-1);
  return [{
    label: t('inspect.crown'),
    rows: [
      { label: t('inspect.crown.rules'), value: k.name, why: t('inspect.crown.rules.why', { n: ruler.number }) },
      { label: t('inspect.crown.reign'), value: reignOf(s, ruler), why: reign ? claimOf(s, reign) : undefined },
    ],
  }];
}
