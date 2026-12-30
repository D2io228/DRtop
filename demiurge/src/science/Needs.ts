import { BUILDING, LORE, LORES, LORE_DEFS, GOOD, type LackKey } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { countOf } from '../civ/Supply';

/** People who can read, as a share from which there is somebody to write for. */
const READERS = 0.08;

const HAS: Readonly<Record<LackKey, (s: Sim, c: City, k: Kingdom) => boolean>> = {
  fields: (_s, c) => countOf(c, BUILDING.farm) > 0,
  ore: (_s, c) => c.ore > 0 || c.stock[GOOD.ore] > 2,
  stone: (_s, c) => countOf(c, BUILDING.quarry) > 0 || c.stock[GOOD.stone] > 8,
  shore: (_s, c) => c.shore > 0,
  horses: (_s, c) => c.stock[GOOD.horses] > 0,
  market: (_s, c) => countOf(c, BUILDING.market) > 0,
  temple: (_s, c) => countOf(c, BUILDING.temple) + countOf(c, BUILDING.monastery) > 0,
  readers: (_s, c) => c.letters >= READERS,
  school: (_s, c) => countOf(c, BUILDING.school) + countOf(c, BUILDING.academy) + countOf(c, BUILDING.university) > 0,
  towns: (_s, _c, k) => k.cities.length > 1,
  ships: (s, c) => s.boats.countOf(c.id) > 0,
};

/** What a people lacks for the next level of a field, or null. */
export function lacking(s: Sim, k: Kingdom, field: number): LackKey | null {
  const need = LORE_DEFS[LORES[field]].needs[k.ages[field] + 1];
  return need === undefined || k.cities.some((c) => HAS[need](s, c, k)) ? null : need;
}

/** Is this what everybody talks about at the moment? */
export function pressing(s: Sim, k: Kingdom, field: number): boolean {
  if (field === LORE.war) return s.wars.of(k.id).length > 0;
  if (field === LORE.farming) return k.cities.some((c) => c.famine);
  if (field === LORE.medicine) return k.cities.some((c) => c.sick * 12 > c.members.length);
  if (field === LORE.government) return k.discord > 0 || k.cities.some((c) => c.loyalty < 40);
  return false;
}
