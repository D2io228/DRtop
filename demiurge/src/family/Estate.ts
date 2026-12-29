import { FAMILY, LAW, LAWS, TEMPER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { siblingsOf } from '../folk/Kin';
import { lives, type Person } from '../folk/Person';
import { warm } from '../folk/Ties';
import type { Family } from './Families';
import { heirsBy } from '../politics/Laws';

/** Does everything go to one, by the custom of these people? Whoever hands a crown to a certain child does the same with a farm. */
export function toOne(s: Sim, p: Person): boolean {
  // The law of the state comes first, if there is one.
  const law = heirsBy(s, s.cities.get(s.families.of(p)?.city ?? 0)?.realm ?? 0);
  if (law !== '') return law === 'single';
  const { blood, near } = LAW[LAWS[s.cultures.get(p.culture)?.law ?? 0]];
  return blood === 'line' && near;
}

/** Who inherits, the first in line first: the children, or whoever is closest. */
export function heirsOf(s: Sim, p: Person): Person[] {
  const alive = (ids: readonly number[]): Person[] => [...new Set(ids)].map((id) => s.folk.get(id)).filter((one): one is Person => one !== null && lives(one));
  const law = LAW[LAWS[s.cultures.get(p.culture)?.law ?? 0]];
  const order = (list: Person[]): Person[] => list.sort((a, b) =>
    (law.before === null ? 0 : Number(a.female !== (law.before === 'daughters')) - Number(b.female !== (law.before === 'daughters'))) || (a.born - b.born) * (law.youngest ? -1 : 1) || a.id - b.id);
  const children = order(alive([...p.children, ...p.fosters]));
  if (children.length > 0) return children;
  const grand = order(alive(p.children.flatMap((id) => s.folk.get(id)?.children ?? [])));
  return grand.length > 0 ? grand : order(alive([p.mother, p.father, ...siblingsOf(s, p)]));
}

/** The last of a couple has died: purse and buildings go to the heirs. Whoever gets much less than the others does not forget it. */
export function inherit(s: Sim, family: Family, p: Person): void {
  const heirs = heirsOf(s, p);
  if (heirs.length === 0) {
    s.families.onHeirless(s, p, family.purse);
    family.purse = 0;
    for (const id of family.estate.splice(0)) {
      const b = s.world.buildings[id];
      if (b) b.owner = 0;
    }
    return;
  }
  const one = toOne(s, p) && heirs.length > 1;
  const { purse } = family;
  const estate = family.estate.splice(0);
  family.purse = 0;
  if (purse + estate.length > 0) s.families.count.estates++;
  heirs.forEach((heir, n) => {
    const to = s.families.of(heir) ?? s.families.begin(s, heir, null, 0);
    if (n === 0 && family.noble >= 0 && to.noble < 0) to.noble = family.noble;
    to.purse += one ? purse * (n === 0 ? FAMILY.sole : (1 - FAMILY.sole) / (heirs.length - 1)) : purse / heirs.length;
  });
  estate.forEach((id, n) => {
    const to = s.families.of(heirs[one ? 0 : n % heirs.length]);
    if (to) s.families.own(to, id, s);
  });
  if (!one || purse < FAMILY.first[1]) return;
  for (const other of heirs.slice(1)) if (other.family !== heirs[0].family && other.temper[TEMPER.greed] + other.temper[TEMPER.ambition] > 1) warm(s, other, heirs[0], FAMILY.slighted, 'estate');
}
