import { isPerson, SALARY, WAGE } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import type { Family } from '../family/Families';
import { costOfGood } from './Market';

/** Share of full wages the chest can pay. */
export const rateOf = (c: City): number => Math.max(0, Math.min(WAGE.most, c.coffer / Math.max(1, c.members.length * WAGE.full * c.level)));

const familyOf = (s: Sim, i: number): Family | null => {
  const p = s.folk.get(s.animals.pool.who[i]);
  return p ? s.families.of(p) : null;
};

/** The town pays a family, as far as there is something in the chest. */
function pay(c: City, f: Family, sum: number): void {
  const got = Math.min(c.coffer, sum);
  c.coffer -= got;
  f.purse += got;
  f.earned += got;
}

/** Somebody has brought something to the stores: the town buys it. In the workshop of somebody else a part goes to the owner. */
export function earn(s: Sim, i: number, c: City, good: number, amount: number): void {
  const { pool } = s.animals;
  if (amount <= 0 || !isPerson(pool.species[i])) return;
  const f = familyOf(s, i);
  if (!f) return;
  const worth = amount * costOfGood(c, good) * rateOf(c);
  const b = s.world.buildings[pool.work[i]];
  const owner = b && b.owner !== 0 && b.city === c.id ? s.families.get(b.owner) : null;
  if (owner && owner !== f) {
    pay(c, f, worth * WAGE.hired);
    pay(c, owner, worth * WAGE.owner);
  } else pay(c, f, worth * (owner ? WAGE.own : WAGE.free));
}

/** A trip is worth what goods cost more where they are sold: a part of that belongs to the one who made it. */
export function profit(s: Sim, i: number, home: City, there: City, sold: number, amount: number, bought: number, back: number): void {
  const f = isPerson(s.animals.pool.species[i]) ? familyOf(s, i) : null;
  if (!f) return;
  const margin = (from: City, to: City, good: number, n: number): number => (good < 0 || n <= 0 ? 0 : n * Math.max(0, costOfGood(to, good) - costOfGood(from, good)));
  pay(home, f, (margin(home, there, sold, amount) + margin(there, home, bought, back)) * WAGE.margin);
}

/** Those who bring nothing to the stores are paid from the chest, once per season. */
export function payday(s: Sim, c: City): void {
  const { pool } = s.animals;
  const rate = (rateOf(c) * c.level) / 4;
  for (const i of c.members) {
    const { [pool.job[i]]: salary } = SALARY;
    if (salary === 0 || pool.alive[i] === 0 || pool.city[i] !== c.id) continue;
    const f = familyOf(s, i);
    if (f) pay(c, f, salary * rate);
  }
}
