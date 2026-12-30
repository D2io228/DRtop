import { BUILDINGS, ERAS, LORE_DEFS, LORES } from '../engine/config';
import { t } from '../engine/strings';
import { eraFor, fieldOf } from '../civ/Supply';
import { findName } from '../science/Fields';

type FindText = 'find.sowing';

/** A discovery as it stands inside a sentence. */
export const findText = (key: unknown): string => t(`find.${String(key)}` as FindText);

/** At the head of a line. */
export function findTitle(field: number, level: number): string {
  const text = findText(findName(field, level));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** What has to be found before a people can build something. */
export const wantedFor = (race: number, type: number): string => findText(findName(fieldOf(type), Math.max(1, eraFor(race, type))));

/** What a level of a field allows to build, by name. */
export function opens(race: number, field: number, level: number): string[] {
  const list: string[] = [];
  for (const [type, { key }] of BUILDINGS.entries()) if (fieldOf(type) === field && level > 0 && eraFor(race, type) === level) list.push(t(`building.${key}`));
  return list;
}

export const ALL_LEVELS = ERAS.length - 1;
export const loreText = (field: number): string => t(`lore.${LORES[field]}`);
export const loreGives = (field: number): string => t(`lore.${LORES[field]}.gives`);
export const ladderOf = (field: number): readonly string[] => LORE_DEFS[LORES[field]].finds;
