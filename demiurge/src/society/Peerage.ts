import { BUILDING, CLASS, JOB, PEERAGE, TICKS_PER_YEAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Kingdom } from '../civ/Kingdoms';
import { rateOf } from '../economy/Wages';
import type { Family } from '../family/Families';
import type { Person } from '../folk/Person';
import { isFriend, tieOf } from '../folk/Ties';
import { leansTo } from '../mind/Temper';
import { sumOf, type Reason } from '../realm/Opinions';
import { alive } from './Honor';

export type PeerKey = 'worth' | 'land' | 'deeds' | 'friend' | 'bought' | 'crowded' | 'custom';

const priceOf = (s: Sim, f: Family): number => {
  const c = s.cities.get(f.city);
  return c ? c.members.length * PEERAGE.price * c.level : Infinity;
};

/** Everything that speaks for and against letters of nobility for a family, from the side of the ruler. `share` = part of all families that is noble already. */
export function weighPeer(s: Sim, ruler: Person, f: Family, share: number): Array<Reason<PeerKey>> {
  const people = alive(s, f);
  const renown = people.reduce((sum, p) => sum + p.renown, 0);
  const friend = people.some((p) => {
    const tie = tieOf(ruler, p.id);
    return tie !== null && isFriend(tie);
  });
  const pays = f.purse > priceOf(s, f) * 1.5;
  return ([
    { key: 'worth', points: (f.honor - PEERAGE.honor) * PEERAGE.worth },
    { key: 'land', points: Math.min(4, f.estate.length) * PEERAGE.land },
    { key: 'deeds', points: Math.min(80, renown) * PEERAGE.deeds },
    { key: 'friend', points: friend ? PEERAGE.friend : 0 },
    { key: 'bought', points: pays ? PEERAGE.bought * (1 + leansTo(ruler, 'greed') * 2) : 0 },
    { key: 'crowded', points: -Math.max(0, share - PEERAGE.few) * PEERAGE.crowded },
    { key: 'custom', points: -Math.max(0, leansTo(ruler, 'tradition')) * PEERAGE.custom },
  ] as const).filter(({ points }) => Math.abs(points) >= 0.02);
}

/** A ruler raises the family that deserves it most, or pays best. */
export function raisePeer(s: Sim, k: Kingdom): Family | null {
  const ruler = s.folk.get(k.ruler?.person ?? 0);
  if (!ruler || s.tick - k.patent < PEERAGE.every * TICKS_PER_YEAR) return null;
  let [all, noble] = [0, 0];
  const list: Family[] = [];
  for (const c of k.cities) {
    for (const f of s.families.living(c.id)) {
      all++;
      if (f.rank >= CLASS.nobles) noble++;
      else if (f.honor >= PEERAGE.honor && f.estate.length > 0) list.push(f);
    }
  }
  let best: { f: Family; points: number; reasons: Array<Reason<PeerKey>> } | null = null;
  for (const f of list) {
    const reasons = weighPeer(s, ruler, f, noble / Math.max(1, all));
    const points = sumOf(reasons);
    if (points >= PEERAGE.least && (!best || points > best.points)) best = { f, points, reasons };
  }
  if (!best) return null;
  const { f, reasons } = best;
  k.patent = s.tick;
  const c = s.cities.get(f.city);
  if (reasons.some(({ key }) => key === 'bought') && c) {
    const price = Math.min(f.purse, priceOf(s, f));
    f.purse -= price;
    c.coffer += price;
  }
  const why = [...reasons].sort((a, b) => b.points - a.points)[0].key;
  ennoble(s, f, why, ruler);
  return f;
}

/** From now on they are noble, and their children after them. */
export function ennoble(s: Sim, f: Family, why: PeerKey, ruler: Person): void {
  f.noble = s.tick;
  f.lean = -1;
  s.clans.count.ennobled++;
  const [line, c, head] = [s.families.line(f.line), s.cities.get(f.city), s.folk.get(f.head)];
  if (!line || !c || !head) return;
  const { rank: from } = f.past.find(({ rank }) => rank < CLASS.nobles) ?? f;
  s.events.emit('family.ennobled', 2, { line: line.id, name: line.name, person: head.id, head: head.name, city: c.name, at: c.id, ruler: ruler.name, crown: ruler.id, why, from }, c.x, c.y);
}

/** Half a year in a noble house: rents, and what becomes of those who have lost everything else. */
export function keepPeer(s: Sim, f: Family, years: number): void {
  if (f.noble < 0) return;
  const c = s.cities.get(f.city);
  if (c) {
    const rent = Math.min(c.coffer, PEERAGE.rent * years * c.level * rateOf(c));
    c.coffer -= rent;
    f.purse += rent;
    f.earned += rent;
  }
  if (f.rank === CLASS.royal || f.estate.length > 0 || f.poor < 0.2) {
    f.lean = -1;
    return;
  }
  if (f.lean < 0) f.lean = s.tick;
  if (s.tick - f.lean < PEERAGE.years * TICKS_PER_YEAR) return;
  f.noble = f.lean = -1;
  s.clans.count.disgraced++;
  const line = s.families.line(f.line);
  if (line && c) s.events.emit('family.disgraced', 1, { line: line.id, name: line.name, city: c.name, at: c.id }, c.x, c.y);
}

/** Trades nobles would never take up, however much hands are needed. */
export const beneath = (job: number): boolean => job !== JOB.ruler && job !== JOB.soldier && job !== JOB.priest && job !== JOB.scholar && job !== JOB.trader && job !== JOB.banker;
export const hasManor = (s: Sim, f: Family): boolean => f.estate.some((id) => s.world.buildings[id]?.type === BUILDING.manor);
