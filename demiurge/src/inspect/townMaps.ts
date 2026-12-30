import { SOCIETY_MAP, type SocietyMode } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { City } from '../civ/City';
import { densityOf, houseOver, larderOf, loreOf, tongueOf, wealthOf } from '../society/Measures';
import { people } from './teller';
import { percent } from './tile';

/** One line below the scale of a map of society: a town, or a family of languages or rulers. */
export interface SocietyRow {
  readonly key: string;
  readonly label: string;
  readonly value: string;
  /** Number of the family, whose color it wears on the map; 0 for towns, whose color is on the scale. */
  readonly family: number;
  /** The town to show, or 0. */
  readonly city: number;
}

type Measured = Exclude<SocietyMode, 'tongues' | 'houses'>;
const fine = (n: number): string => (n < 10 ? n.toFixed(1) : String(Math.round(n)));
const VALUES: Readonly<Record<Measured, readonly [(c: City) => number, (n: number) => string]>> = {
  wealth: [wealthOf, fine], density: [densityOf, fine], loyalty: [(c) => c.loyalty, (n) => String(Math.round(n))], sickness: [(c) => c.sick / Math.max(1, c.members.length), percent],
  letters: [(c) => c.letters, percent], hunger: [larderOf, fine], lore: [loreOf, fine],
};
const ENDS = 3;

/** The first and the last towns of a map, or the families that share the land. */
export function townMapRows(s: Sim, mode: SocietyMode): SocietyRow[] {
  if (mode === 'tongues') return families(s, (c) => {
    const culture = s.cultures.get(c.culture);
    const root = culture && tongueOf(s, culture).root;
    return root ? { id: root.id, part: culture.id, name: t('legend.tongue.name', { name: root.name }) } : null;
  }, 'legend.tongue.row');
  if (mode === 'houses') return families(s, (c) => {
    const id = houseOver(s, c);
    const house = s.houses.get(id);
    return house ? { id, part: c.id, name: t('house.name', { name: house.name }) } : null;
  }, 'legend.house.row');
  const [of, say] = VALUES[mode];
  const list = s.cities.list.filter((c) => c.members.length > 0).sort((a, b) => of(b) - of(a) || a.id - b.id);
  const shown = list.length <= ENDS * 2 ? list : [...list.slice(0, ENDS), ...list.slice(-ENDS)];
  return shown.map((c) => ({ key: `c${c.id}`, label: c.name, value: say(of(c)), family: 0, city: c.id }));
}

interface Family { readonly id: number; readonly part: number; readonly name: string }

function families(s: Sim, of: (c: City) => Family | null, row: 'legend.tongue.row' | 'legend.house.row'): SocietyRow[] {
  const found = new Map<number, { readonly it: Family; readonly parts: Set<number>; heads: number; city: City }>();
  for (const c of s.cities.list) {
    const it = of(c);
    if (!it || c.members.length === 0) continue;
    const one = found.get(it.id);
    if (!one) found.set(it.id, { it, parts: new Set([it.part]), heads: c.members.length, city: c });
    else {
      one.parts.add(it.part);
      one.heads += c.members.length;
      if (c.members.length > one.city.members.length) one.city = c;
    }
  }
  return [...found.values()].sort((a, b) => b.heads - a.heads || a.it.id - b.it.id).slice(0, SOCIETY_MAP.named).map(({ it, parts, heads, city }) => ({
    key: `f${it.id}`, label: it.name, family: it.id, city: city.id, value: parts.size === 1 ? t(`${row}.one`, { people: people(heads) }) : t(row, { n: parts.size, people: people(heads) }),
  }));
}
