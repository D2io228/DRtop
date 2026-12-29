import { CREEDS, FAITH, KINDS_OF_FAITH, QUARREL, TENETS, TENET_OF_TRAIT, TENET_OF_VALUE, TENET, TRAITS, VALUES, type TenetKey, type Way } from '../engine/config';
import { hash01 } from '../engine/Rng';
import { leanOf, type Culture } from '../culture/Culture';
import type { Person } from '../folk/Person';

/** What people pray to, and what it asks of them. */
export interface Faith {
  readonly id: number;
  readonly name: string;
  /** Number of SIGNS_OF_FAITH: a daughter keeps the sign of her mother. */
  readonly sign: number;
  /** What it prays to: number of KINDS_OF_FAITH. */
  kind: number;
  /** Numbers of TENETS, and the tick at which it last thought them over (-1 = never). */
  tenets: readonly number[];
  reformed: number;
  /** The faith it broke away from; 0 = none. */
  readonly parent: number;
  /** Record and people of whoever preached it first. */
  readonly prophet: number;
  readonly race: number;
  readonly culture: number;
  /** Tick and place of the first sermon, the city it was held in, and the weightiest reason. */
  readonly born: number;
  readonly x: number;
  readonly y: number;
  readonly place: string;
  readonly city: number;
  readonly why: string;
  /** What drove its first city away from the old faith, in points per year (`because`). */
  readonly because: string;
  /** Tick of the last time it broke in two. */
  broke: number;
  /** Believers and cities, from the last look, and people who were won over by a sermon. */
  people: number;
  cities: number;
  won: number;
  /** Tick at which nobody believed in it any more, or -1. */
  lost: number;
}

/** How somebody has come to believe what they do. */
export interface Belief {
  readonly since: number;
  /** `born`, `first`, `sermon`, `neighbors`, `court`, `sword`, `schism`, `prophet`. */
  readonly how: Turn;
  /** Record of whoever won them over, or 0; and what spoke for it most. */
  readonly by: number;
  readonly why: string;
  /** Everything that opened their heart to a sermon, or closed it, in percent (`because`). */
  readonly because: string;
}
export type Turn = 'born' | 'first' | 'sermon' | 'neighbors' | 'court' | 'sword' | 'schism' | 'prophet' | 'trader';

/** Does a faith teach something? */
export const teaches = (faith: Faith | null, key: TenetKey): boolean => faith !== null && faith.tenets.includes(TENETS.indexOf(key));

/** Has one of the two broken away from the other, or both from the same? */
export const akin = (a: Faith, b: Faith): boolean => a.parent === b.id || b.parent === a.id || (a.parent !== 0 && a.parent === b.parent);

/** What a prophet teaches: their nature speaks loudest, then the customs of their people. A daughter faith keeps all but one of the tenets of `mother`. */
export function tenetsFor(p: Person, culture: Culture | null, seed: number, mother: Faith | null): number[] {
  const odds = TENETS.map((_, n) => 0.6 + hash01(n, seed, 401) * 1.4);
  for (const value of VALUES) for (const key of TENET_OF_VALUE[value]) odds[TENETS.indexOf(key)] += Math.max(0, leanOf(culture, value)) * 2.4;
  for (const trait of p.traits) {
    const key = TENET_OF_TRAIT[TRAITS[trait].key];
    if (key) odds[TENETS.indexOf(key)] += 1.5;
  }
  const list: number[] = [];
  if (mother) {
    // Whatever suits them least is what they quarrel about.
    const gone = [...mother.tenets].sort((a, b) => odds[a] - odds[b])[0];
    list.push(...mother.tenets.filter((n) => n !== gone));
    odds[gone] = 0;
  }
  const clash = (n: number): boolean => QUARREL.some(([a, b]) => (TENETS[n] === a && list.includes(TENETS.indexOf(b))) || (TENETS[n] === b && list.includes(TENETS.indexOf(a))));
  const order = TENETS.map((_, n) => n).sort((a, b) => odds[b] - odds[a] || a - b);
  for (const n of order) if (list.length < FAITH.tenets && !list.includes(n) && odds[n] > 0 && !clash(n)) list.push(n);
  return list.sort((a, b) => a - b);
}

/** A way of life as a faith asks for it. */
export function wayOfFaith(way: Way, faith: Faith | null): Way {
  if (!faith) return way;
  const next = { ...way, wit: way.wit * (1 + CREEDS[KINDS_OF_FAITH[faith.kind]].wit) };
  const { sword, books, plow, hammer, scales, horizon, groves } = TENET;
  if (teaches(faith, 'sword')) [next.arms, next.guards] = [way.arms * (1 + sword.arms), way.guards * (1 + sword.guards)];
  if (teaches(faith, 'books')) [next.wit, next.study] = [next.wit * (1 + books.wit), way.study * (1 + books.study)];
  if (teaches(faith, 'plow')) [next.farming, next.gathering] = [way.farming * (1 + plow.farming), way.gathering * (1 + plow.gathering)];
  if (teaches(faith, 'hammer')) [next.smithing, next.mining] = [way.smithing * (1 + hammer.smithing), way.mining * (1 + hammer.mining)];
  if (teaches(faith, 'scales')) next.trading = way.trading * (1 + scales.trading);
  if (teaches(faith, 'horizon')) [next.crowd, next.rest] = [way.crowd * (1 + horizon.crowd), way.rest * (1 + horizon.rest)];
  if (teaches(faith, 'groves')) [next.replant, next.forest, next.hunting, next.gathering] = [way.replant + groves.replant, true, way.hunting * (1 + groves.hunting), next.gathering * (1 + groves.gathering)];
  return next;
}

/** Two altars side by side: the same, two branches of one tree, two trees, or one of them empty. Null = both are. */
export function standOf(a: Faith | null, b: Faith | null): 'same' | 'heresy' | 'other' | 'none' | null {
  if (!a || !b) return a === b ? null : 'none';
  return a === b ? 'same' : akin(a, b) ? 'heresy' : 'other';
}
