import type { Sim } from '../engine/Sim';
import type { Person } from './Person';

/** Husband or wife who is still alive, or null. */
export function spouseOf(s: Sim, p: Person): Person | null {
  const last = p.marriages.at(-1);
  return last && last.until < 0 ? s.folk.get(last.to) : null;
}

/** Brothers and sisters, half ones too, by number; the oldest first. */
export function siblingsOf(s: Sim, p: Person): number[] {
  const all = [...(s.folk.get(p.mother)?.children ?? []), ...(s.folk.get(p.father)?.children ?? [])];
  return [...new Set(all)].filter((id) => id !== p.id).sort((a, b) => a - b);
}

const share = (a: number, b: number): boolean => a !== 0 && a === b;
const born = (a: Person, b: Person): boolean => b.mother === a.id || b.father === a.id;
const siblings = (a: Person, b: Person): boolean => share(a.mother, b.mother) || share(a.father, b.father);

/** Too close to marry: parents, grandparents, brothers and sisters, uncles and aunts, on either side. */
export function related(s: Sim, a: Person, b: Person): boolean {
  if (born(a, b) || born(b, a) || siblings(a, b)) return true;
  const over = (one: Person, other: Person): boolean =>
    [one.mother, one.father].some((id) => {
      const parent = s.folk.get(id);
      return parent !== null && (born(other, parent) || siblings(parent, other));
    });
  return over(a, b) || over(b, a);
}
