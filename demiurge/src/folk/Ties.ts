import { TIE_ROOTS, TIES, TRAIT_DEFS, type TieRoot } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import { ACTION, type Creatures } from '../sim/Creatures';
import { deal } from '../mind/Dealings';
import { siblingsOf } from './Kin';
import { slotOf, type Person, type Tie } from './Person';

export const isFriend = ({ warmth }: Tie): boolean => warmth >= TIES.friend;
export const isRival = ({ warmth }: Tie): boolean => warmth <= TIES.rival;

/** How well two people get along, about -1..1: by their very nature, by what they share, and by their manners. */
export function chemistry(a: Person, b: Person): number {
  let sum = TIES.base + (hash01(Math.min(a.id, b.id), Math.max(a.id, b.id), 4409) * 2 - 1) * TIES.nature;
  for (const trait of a.traits) {
    if (b.traits.includes(trait)) sum += TIES.alike;
    else if (b.traits.includes(trait ^ 1)) sum += TIES.unlike;
    sum += TRAIT_DEFS[trait].charm * TIES.charm;
  }
  for (const trait of b.traits) sum += TRAIT_DEFS[trait].charm * TIES.charm;
  return Math.max(-1, Math.min(1, sum));
}

export const tieOf = (a: Person, id: number): Tie | null => a.ties.find((tie) => tie.with === id) ?? null;

/** Something has brought two people closer, or driven them apart. Both remember it. */
export function warm(s: Sim, a: Person, b: Person, points: number, root: TieRoot): void {
  if (a === b || a.mother === b.id || a.father === b.id || b.mother === a.id || b.father === a.id || a.marriages.at(-1)?.to === b.id) return;
  change(s, a, b.id, points, root);
  change(s, b, a.id, points, root);
}

function change(s: Sim, p: Person, id: number, points: number, root: TieRoot): void {
  let tie = tieOf(p, id);
  if (!tie) {
    if (p.ties.length >= TIES.most) {
      // Whoever means least is forgotten; friends and rivals stay.
      let weakest = 0;
      for (let n = 1; n < p.ties.length; n++) if (Math.abs(p.ties[n].warmth) < Math.abs(p.ties[weakest].warmth)) weakest = n;
      if (Math.abs(p.ties[weakest].warmth) >= Math.max(TIES.friend, Math.abs(points) + 1)) return;
      p.ties.splice(weakest, 1);
    }
    tie = { with: id, warmth: 0, root: TIE_ROOTS.indexOf(root), since: -1 };
    p.ties.push(tie);
  }
  const before = isFriend(tie) ? 1 : isRival(tie) ? -1 : 0;
  tie.warmth = Math.max(-100, Math.min(100, tie.warmth + points));
  const now = isFriend(tie) ? 1 : isRival(tie) ? -1 : 0;
  if (now === before) return;
  tie.since = now === 0 ? -1 : s.tick;
  tie.root = TIE_ROOTS.indexOf(root);
}

/** What two people of one settlement have to do with each other. */
function rootOf({ army, home, job }: Creatures, i: number, j: number): TieRoot {
  const both = (list: Int32Array | Uint8Array): boolean => list[i] !== 0 && list[i] === list[j];
  return both(army) ? 'army' : both(home) ? 'home' : both(job) ? 'work' : 'street';
}

/** Somebody else around: from the same house or trade if there is one among the first few. */
function company(s: Sim, c: City, i: number, here: (j: number) => boolean): number {
  let found = -1;
  for (let k = 0; k < TIES.tries; k++) {
    const j = c.members[s.rng.int(0, c.members.length - 1)];
    if (j === i || !here(j)) continue;
    found = j;
    if (rootOf(s.animals.pool, i, j) !== 'street') break;
  }
  return found;
}

/** Life in a settlement brings people together: those they know already, or new ones. */
export function mingle(s: Sim, c: City): void {
  const { rng, folk } = s;
  const { pool } = s.animals;
  const { members } = c;
  if (members.length < 2) return;
  const here = (i: number): boolean => pool.alive[i] === 1 && pool.city[i] === c.id;
  for (let n = Math.ceil(members.length / TIES.people); n > 0; n--) {
    const i = members[rng.int(0, members.length - 1)];
    if (!here(i)) continue;
    const a = folk.of(s, i);
    const known = a.ties.length > 0 && rng.float() < TIES.known ? slotOf(s, folk.get(a.ties[rng.int(0, a.ties.length - 1)].with)) : -1;
    const j = known >= 0 && here(known) ? known : company(s, c, i, here);
    if (j < 0) continue;
    const b = folk.of(s, j);
    warm(s, a, b, chemistry(a, b) * TIES.meeting + rng.range(-TIES.chance, TIES.chance), rootOf(pool, i, j));
    deal(s, i, j, a, b);
  }
}

/** A word on the plaza with somebody who stands there too: a friend if there is one, or a rival. */
export function converse(s: Sim, i: number, cell: number): void {
  const { pool, hash } = s.animals;
  const { folk, effects } = s;
  const a = folk.of(s, i);
  let j = -1;
  for (let k = hash.start[cell]; k < hash.start[cell + 1]; k++) {
    const { [k]: o } = hash.items;
    if (o === i || pool.action[o] !== ACTION.talk || pool.city[o] !== pool.city[i]) continue;
    if (j < 0) j = o;
    const tie = tieOf(a, pool.who[o]);
    if (!tie) continue;
    j = o;
    if (isFriend(tie) || isRival(tie)) break;
  }
  if (j < 0) return effects.burst('talk', pool.x[i], pool.y[i], 1, 1.1);
  const b = folk.of(s, j);
  const tie = tieOf(a, b.id);
  if (tie && isRival(tie)) {
    effects.burst('anger', pool.x[i], pool.y[i], 1, 1.1);
    effects.sound('quarrel', pool.x[i], pool.y[i], 1, s.rng.range(0.85, 1.2));
    pool.lonely[i] = Math.min(1, pool.lonely[i] + TIES.comfort * 0.5);
    return;
  }
  effects.burst('talk', pool.x[i], pool.y[i], 1, 1.1);
  if (tie && isFriend(tie)) pool.lonely[i] = Math.max(0, pool.lonely[i] - TIES.comfort);
  warm(s, a, b, chemistry(a, b) * TIES.word, 'plaza');
}

/** Whoever loved somebody feels alone when they are gone. */
export function grieve(s: Sim, p: Person): void {
  const { pool } = s.animals;
  const mourners = [...p.ties.filter(isFriend).map((tie) => tie.with), p.mother, p.father, ...p.children, ...siblingsOf(s, p)];
  for (const id of new Set(mourners)) {
    const i = slotOf(s, s.folk.get(id));
    if (i >= 0) pool.lonely[i] = Math.min(1, pool.lonely[i] + TIES.grief);
  }
}

/** Living friends, or rivals, of somebody. */
export const those = (s: Sim, p: Person, test: (tie: Tie) => boolean): Person[] => p.ties.filter(test).map((tie) => s.folk.get(tie.with)).filter((o): o is Person => o !== null && o.died < 0);
