import { COALITION, TICKS_PER_YEAR } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { Kingdom } from '../civ/Kingdoms';
import { mightOf } from '../realm/Might';
import { opinionOf, sumOf, type Reason } from '../realm/Opinions';
import { rulerOf } from '../realm/Rulers';
import { because } from '../realm/Because';

export type FearKey = 'caution' | 'menace' | 'opinion' | 'near' | 'friend' | 'others';

/** Crowns that stand together against one that has grown too fast. */
export interface Coalition {
  readonly id: number;
  readonly foe: number;
  readonly name: string;
  readonly since: number;
  readonly members: number[];
  /** Tick at which it fell apart, -1 = it holds. */
  ended: number;
}

export class Coalitions implements System {
  readonly id = 'coalitions';
  readonly every = COALITION.every;
  /** Every one there has ever been, the oldest first. */
  readonly all: Coalition[] = [];

  init(): void {
    this.all.length = 0;
  }

  /** The one that holds against a crown, or null. */
  of(foe: number): Coalition | null {
    return this.all.find((one) => one.foe === foe && one.ended < 0) ?? null;
  }

  /** Does `k` stand with others against `o`? */
  against(k: number, o: number): boolean {
    return this.of(o)?.members.includes(k) ?? false;
  }

  /** Those who stand with `k` against `foe`. */
  partners(s: Sim, k: number, foe: number): Kingdom[] {
    const one = this.of(foe);
    if (!one?.members.includes(k)) return [];
    return one.members.flatMap((id) => (id === k ? [] : (s.kingdoms.get(id) ?? [])));
  }

  /** How much of all strength a crown has, and how much more it seems for every town it took by force lately. */
  menaceOf(s: Sim, k: Kingdom, all = this.strength(s)): number {
    let taken = 0;
    for (const c of k.cities) if (c.taken > 0 && s.tick - c.taken < COALITION.years * TICKS_PER_YEAR) taken++;
    return mightOf(k) / Math.max(1, all) + taken * COALITION.taken;
  }

  /** Share of all strength from which a crown is a menace: the fewer there are, the more it takes. */
  barOf(s: Sim): number {
    let count = 0;
    for (const k of s.kingdoms.list) if (k.proclaimed) count++;
    return Math.max(COALITION.share, COALITION.times / Math.max(1, count));
  }

  private strength(s: Sim): number {
    let sum = 0;
    for (const k of s.kingdoms.list) if (k.proclaimed) sum += mightOf(k);
    return sum;
  }

  tick(s: Sim): void {
    const realms = s.kingdoms.list.filter(({ proclaimed }) => proclaimed);
    const all = this.strength(s);
    const bar = this.barOf(s);
    for (const one of this.all) if (one.ended < 0) this.keep(s, one, all, bar);
    if (realms.length < COALITION.realms) return;
    let foe: Kingdom | null = null;
    let most = bar;
    for (const k of realms) {
      const menace = this.menaceOf(s, k, all);
      if (menace > most && !this.all.some((one) => one.foe === k.id && s.tick - one.ended < COALITION.rest * TICKS_PER_YEAR)) [foe, most] = [k, menace];
    }
    if (!foe || this.of(foe.id)) return;
    const members: Kingdom[] = [];
    let why = '';
    for (const k of realms) {
      if (k === foe || rulerOf(s, k) < 0) continue;
      const reasons = weighFear(s, k, foe, most, members);
      if (sumOf(reasons) < 0) continue;
      if (members.length === 0) why = because(reasons);
      members.push(k);
    }
    if (members.length < 2) return;
    this.all.push({ id: this.all.length + 1, foe: foe.id, name: foe.name, since: s.tick, members: members.map(({ id }) => id), ended: -1 });
    const seat = s.cities.get(members[0].capital);
    if (seat) s.effects.sound('accord', seat.x, seat.y);
    s.events.emit('coalition.formed', 3, { foe: foe.name, foeId: foe.id, names: members.map(({ name }) => name).join(', '), firstId: members[0].id, first: members[0].name, count: members.length, because: why }, seat?.x, seat?.y);
  }

  /** Fear passes, and with it the reason to stand together. */
  private keep(s: Sim, one: Coalition, all: number, bar: number): void {
    const foe = s.kingdoms.get(one.foe);
    for (let n = one.members.length - 1; n >= 0; n--) {
      const k = s.kingdoms.get(one.members[n]);
      if (!k || (foe && s.diplomacy.friends(k.id, foe.id) && !s.wars.between(k.id, foe.id))) one.members.splice(n, 1);
    }
    const age = (s.tick - one.since) / TICKS_PER_YEAR;
    const old = age > COALITION.lasts;
    if (foe && one.members.length >= 2 && !old && (age < COALITION.least || this.menaceOf(s, foe, all) >= bar * COALITION.over)) return;
    one.ended = s.tick;
    const seat = foe && s.cities.get(foe.capital);
    s.events.emit('coalition.ended', 1, { foe: one.name, foeId: one.foe, why: !foe ? 'gone' : one.members.length < 2 ? 'few' : old ? 'old' : 'calm' }, seat?.x, seat?.y);
  }
}

/** What speaks for standing with the others against `foe`, in points; `menace` = its share of all strength. */
export function weighFear(s: Sim, k: Kingdom, foe: Kingdom, menace: number, others: readonly Kingdom[]): Array<Reason<FearKey>> {
  let near = false;
  for (const c of k.cities) if (foe.cities.some((o) => Math.hypot(c.x - o.x, c.y - o.y) < 80)) near = true;
  let bond = 0;
  for (const o of others) bond += opinionOf(s, k, o) * COALITION.others;
  return [
    { key: 'caution' as const, points: COALITION.caution },
    { key: 'menace' as const, points: menace * COALITION.menace },
    { key: 'opinion' as const, points: opinionOf(s, k, foe) * COALITION.opinion },
    { key: 'near' as const, points: near ? COALITION.near : 0 },
    { key: 'friend' as const, points: s.diplomacy.friends(k.id, foe.id) ? -999 : 0 },
    { key: 'others' as const, points: others.length === 0 ? 0 : bond / others.length },
  ].filter(({ points }) => Math.abs(points) >= 0.5);
}
