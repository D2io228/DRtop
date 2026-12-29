import { ADULT, BEARS, FIRST_RACE, NEED, WEDLOCK, yearsToTicks } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { leanOf } from '../culture/Culture';
import { related, spouseOf } from '../folk/Kin';
import { slotOf, type Marriage, type Person } from '../folk/Person';
import { chemistry, isFriend, warm } from '../folk/Ties';
import { recall } from '../mind/Recall';
import { leansTo } from '../mind/Temper';
import { NONE } from '../sim/Creatures';
import type { Family } from './Families';

/** The marriage that lasts, from the side of one of the two. */
export const bondOf = (p: Person): Marriage | null => (p.marriages.at(-1)?.until === -1 ? p.marriages[p.marriages.length - 1] : null);

/** From which warmth on a marriage is over for these people. */
export const breaksAt = (s: Sim, p: Person): number =>
  WEDLOCK.breaks - WEDLOCK.sacred * Math.max(0, leanOf(s.cultures.get(p.culture), 'spiritual') + leansTo(p, 'tradition') + leansTo(p, 'loyalty') * 0.5);

/** Life together: what the two of one family feel for each other, and what comes of it. */
export function live(s: Sim, f: Family, years: number): void {
  const a = s.folk.get(f.head);
  const b = a ? spouseOf(s, a) : null;
  if (!a || !b) return;
  for (const [p, o] of [[a, b], [b, a]] as const) {
    const bond = bondOf(p);
    if (!bond) continue;
    const need = Math.max(0, 0.6 - p.needs[NEED.body]) + Math.max(0, 0.6 - p.needs[NEED.safety]);
    const goal = WEDLOCK.base + (chemistry(p, o) + leansTo(p, 'loyalty') * 0.4) * WEDLOCK.nature + (p.children.length > 0 ? WEDLOCK.children : 0) + need * WEDLOCK.need + (p.affair ? WEDLOCK.affair : 0);
    bond.warmth += (Math.max(-100, Math.min(100, goal)) - bond.warmth) * WEDLOCK.pace * years;
    stray(s, p, o, bond, years);
  }
  const [hers, his] = [bondOf(a), bondOf(b)];
  if (!hers || !his) return;
  const [cold, one] = hers.warmth < his.warmth ? [hers.warmth, a] : [his.warmth, b];
  if (cold < breaksAt(s, one) && s.rng.float() < WEDLOCK.parting * years) divorce(s, one, one === a ? b : a);
}

/** Whoever finds no warmth at home may look for it elsewhere; most of it comes out. */
function stray(s: Sim, p: Person, mate: Person, bond: Marriage, years: number): void {
  if (p.affair) {
    const other = s.folk.get(p.affair.with);
    if (!other || other.died >= 0) p.affair = null;
    else if (s.rng.float() < WEDLOCK.found * years) discover(s, p, mate, other);
    return;
  }
  if (bond.warmth > WEDLOCK.strays || s.rng.float() > WEDLOCK.straying * years * Math.max(0, 0.6 - leansTo(p, 'loyalty') - leansTo(p, 'piety') * 0.5)) return;
  const { pool } = s.animals;
  const i = slotOf(s, p);
  if (i < 0) return;
  for (const tie of p.ties) {
    const other = s.folk.get(tie.with);
    const j = slotOf(s, other);
    if (!other || !isFriend(tie) || j < 0 || other.female === p.female || other.race !== p.race || pool.city[j] !== pool.city[i]) continue;
    if (pool.age[j] < ADULT[p.race] || pool.age[j] > BEARS[p.race] * 1.4 || related(s, p, other)) continue;
    p.affair = { with: other.id, since: s.tick };
    if (!other.affair && spouseOf(s, other)) other.affair = { with: p.id, since: s.tick };
    s.families.count.affairs++;
    return;
  }
}

/** It comes out. */
export function discover(s: Sim, p: Person, mate: Person, other: Person): void {
  p.affair = null;
  if (other.affair?.with === p.id) other.affair = null;
  const bond = bondOf(mate);
  if (bond) bond.warmth = Math.max(-100, bond.warmth + WEDLOCK.betrayed);
  recall(s, mate, 'betrayed', p.name, p.id);
  warm(s, mate, other, WEDLOCK.betrayed, 'love');
}

/** Two go different ways. The purse is halved; the children stay with the one who has more heart for them. */
export function divorce(s: Sim, p: Person, mate: Person): void {
  const { pool } = s.animals;
  const family = s.families.of(p);
  const children = [...p.children].filter((id) => family?.members.includes(id) && !s.families.grown(s, s.folk.get(id)));
  for (const one of [p, mate]) {
    const bond = bondOf(one);
    if (bond) {
      bond.until = s.tick;
      bond.end = 'divorce';
    }
    one.mourns = s.tick + yearsToTicks(WEDLOCK.alone);
    one.affair = null;
    const i = slotOf(s, one);
    if (i >= 0) pool.mate[i] = NONE;
  }
  recall(s, p, 'divorced', mate.name, mate.id);
  recall(s, mate, 'divorced', p.name, p.id);
  s.families.count.divorces++;
  if (!family) return;
  const goes = leansTo(p, 'empathy') + (p.female ? 0.15 : 0) > leansTo(mate, 'empathy') + (mate.female ? 0.15 : 0) ? mate : p;
  const stays = goes === p ? mate : p;
  const half = family.purse / 2;
  family.purse -= half;
  s.families.begin(s, goes, null, half);
  if (family.head === goes.id) family.head = stays.id;
  const [i, j] = [slotOf(s, goes), slotOf(s, stays)];
  if (i >= 0 && j >= 0 && pool.home[i] === pool.home[j]) pool.home[i] = 0;
  // Only houses whose name others know are talked about in other towns.
  s.clans.between(s, p, mate, 'divorce');
  if (p.house !== 0 || mate.house !== 0) s.events.emit('person.divorced', 1, { person: p.id, name: p.name, other: mate.id, spouse: mate.name, race: p.race, n: children.length }, i < 0 ? 0 : pool.x[i], i < 0 ? 0 : pool.y[i]);
}

/** Old enough to marry, and not too old. */
export const inAge = (s: Sim, i: number): boolean => s.animals.pool.age[i] >= ADULT[s.animals.pool.species[i] - FIRST_RACE];
