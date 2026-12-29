import { ADOPTION } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { neighbors } from '../folk/Couples';
import { siblingsOf } from '../folk/Kin';
import { lives, slotOf, type Person } from '../folk/Person';
import { isFriend } from '../folk/Ties';
import { recall } from '../mind/Recall';
import { leansTo } from '../mind/Temper';
import type { Family } from './Families';

/** Who could take in a child, and how close they are. */
function candidates(s: Sim, child: Person): Map<number, number> {
  const found = new Map<number, number>();
  const add = (ids: readonly number[], points: number): void => {
    for (const id of ids) if (id !== 0) found.set(id, Math.max(found.get(id) ?? 0, points));
  };
  add(siblingsOf(s, child), ADOPTION.sibling);
  for (const id of [child.mother, child.father]) {
    const parent = s.folk.get(id);
    if (!parent) continue;
    if (lives(parent)) add([id], 100);
    add([parent.mother, parent.father], ADOPTION.grandparent);
    add(siblingsOf(s, parent), ADOPTION.uncle);
    add(parent.ties.filter(isFriend).map((tie) => tie.with), ADOPTION.friend);
  }
  return found;
}

/** Children are left without anybody grown: relatives take them in, friends of the parents, or a couple with an empty cradle. */
export function shelter(s: Sim, family: Family): void {
  const { pool } = s.animals;
  const [child] = family.members.map((id) => s.folk.get(id)).filter((p): p is Person => p !== null && lives(p));
  const i = slotOf(s, child ?? null);
  const home = i < 0 ? null : s.cities.get(pool.city[i]);
  if (!child || !home) return;
  const list = candidates(s, child);
  for (const j of home.members) if (pool.alive[j] === 1 && pool.city[j] === home.id && !list.has(pool.who[j])) list.set(pool.who[j], 0);
  let best: Person | null = null;
  let most: number = ADOPTION.least;
  for (const [id, close] of list) {
    const p = s.folk.get(id);
    const j = slotOf(s, p);
    if (!p || j < 0 || p.race !== child.race || !s.families.grown(s, p) || p.family === family.id) continue;
    const there = s.cities.get(pool.city[j]);
    if (!there || (there !== home && !neighbors(s, home, there, ADOPTION.reach))) continue;
    const own = s.families.of(p)?.members.length ?? 1;
    const points = close + (p.children.length === 0 && p.marriages.at(-1)?.until === -1 ? ADOPTION.childless : 0) + leansTo(p, 'empathy') * ADOPTION.heart + own * ADOPTION.full + (there === home ? 0 : ADOPTION.away);
    if (points <= most) continue;
    most = points;
    best = p;
  }
  if (best) take(s, family, best);
}

/** A new home for all children of one family, with whatever was left to them. */
function take(s: Sim, family: Family, to: Person): void {
  const home = s.families.of(to) ?? s.families.begin(s, to, null, 0);
  const { pool } = s.animals;
  home.purse += family.purse;
  family.purse = 0;
  for (const id of family.estate.splice(0)) s.families.own(home, id, s);
  const there = s.cities.get(pool.city[slotOf(s, to)]);
  for (const id of [...family.members]) {
    const child = s.folk.get(id);
    if (!child) continue;
    s.families.enter(home, child);
    child.foster = to.id;
    if (!to.children.includes(id) && !to.fosters.includes(id)) to.fosters.push(id);
    recall(s, child, 'adopted', to.name, to.id);
    s.families.count.adoptions++;
    const i = slotOf(s, child);
    if (i >= 0 && there && pool.city[i] !== there.id) s.cities.move(s, i, there);
    else if (i >= 0) pool.home[i] = 0;
  }
  family.ended = s.tick;
}
