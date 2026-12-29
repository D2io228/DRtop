import { CAUSES, GOALS_OF_WAR, JOB, RELATION, SCORE, SCORES, secondsToTicks, SOLDIER, TICKS_PER_SEASON, WAR, yearsToTicks, type CauseKey, type GoalKey, type ScoreKey } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import type { EventData, GameEvent } from '../engine/EventBus';
import { meet } from '../civ/Knowledge';
import { because } from './Because';
import { aimOf, comes, weighCall, weighWar } from './Causes';
import { CHAPTERS, record } from './Course';
import { remember } from './Memory';
import { sumOf, type Reason } from './Opinions';
import { settle, TRUCE, type Treaty } from './Treaty';
import { weariness, weighPeace } from './Peace';
import { rulerOf } from './Rulers';

/** Which side somebody fights on. */
export type Side = 0 | 1;
export const ATTACK: Side = 0;

/** One kingdom in a war. */
export interface Party {
  readonly kingdom: number;
  readonly name: string;
  readonly color: number;
  readonly side: Side;
  readonly since: number;
  /** Its people when it entered the war, and how many of them have been slain. */
  readonly people: number;
  fallen: number;
  /** Tick from which its ruler thinks about peace again. */
  offer: number;
}

export interface War {
  readonly id: number;
  readonly since: number;
  readonly cause: CauseKey;
  /** Everything that spoke for and against it when it was declared (`because`); empty = nobody was asked. */
  readonly because: string;
  readonly goal: GoalKey;
  /** The city that is wanted, or 0. */
  readonly prize: number;
  readonly prizeName: string;
  /** Whoever leads a side stands before those who came to help. */
  readonly parties: Party[];
  /** Points per SCORES for the side of the attacker. */
  readonly marks: Float32Array;
  /** Everybody who was slain by the enemy, also of kingdoms that are gone. */
  fallen: number;
  /** Everything of note that has happened in it, from the declaration to the peace. */
  readonly course: GameEvent[];
  /** Tick of its end, or 0 as long as it goes on. */
  ended: number;
}

const ALARM = yearsToTicks(SOLDIER.alarm);
const PAUSE = TICKS_PER_SEASON * WAR.offers;
/** How long a kingdom is at war at least before anybody speaks of peace. */
const FIRST = secondsToTicks(30);

/** All wars: who fights whom, about what, and how it stands. */
export class Wars implements System {
  readonly id = 'wars';
  readonly every = 20;
  readonly list: War[] = [];
  /** The last wars that are over, the latest first. */
  readonly past: War[] = [];
  private count = 0;

  init(s: Sim): void {
    this.list.length = 0;
    this.past.length = 0;
    this.count = 0;
    for (const type of CHAPTERS) {
      s.events.on(type, (event) => {
        const war = this.get(Number(event.data?.war)) ?? this.past.find(({ id }) => id === event.data?.war);
        if (war) record(war, event);
      });
    }
  }

  /** Whoever no longer exists fights no more. */
  tick(s: Sim): void {
    for (let n = this.list.length - 1; n >= 0; n--) {
      const war = this.list[n];
      for (let p = war.parties.length - 1; p >= 0; p--) if (!s.kingdoms.get(war.parties[p].kingdom)) war.parties.splice(p, 1);
      if (!this.leader(s, war, 0) || !this.leader(s, war, 1)) this.close(s, war);
    }
  }

  get(id: number): War | null {
    return this.list.find((war) => war.id === id) ?? null;
  }

  /** All wars a kingdom takes part in. */
  of(kingdom: number): War[] {
    return this.list.filter((war) => war.parties.some((p) => p.kingdom === kingdom));
  }

  /** The war in which two kingdoms stand against each other, or null. */
  between(a: number, b: number): War | null {
    for (const war of this.list) {
      const [one, other] = [this.party(war, a), this.party(war, b)];
      if (one && other && one.side !== other.side) return war;
    }
    return null;
  }

  party(war: War, kingdom: number): Party | null {
    return war.parties.find((p) => p.kingdom === kingdom) ?? null;
  }

  leader(s: Sim, war: War, side: Side): Kingdom | null {
    return s.kingdoms.get(war.parties.find((p) => p.side === side)?.kingdom ?? 0);
  }

  /** What a ruler does about war and peace this season. */
  consider(s: Sim, k: Kingdom): void {
    const wars = this.of(k.id);
    for (const war of wars) this.seekPeace(s, war, k);
    if (wars.length === 0) k.weary *= WAR.exhaustion.rest;
    if (!k.proclaimed || rulerOf(s, k) < 0) return;
    let victim: Kingdom | null = null;
    let reasons: ReadonlyArray<Reason> = [];
    let most = 0;
    for (const id of k.met) {
      const o = s.kingdoms.get(id);
      const bond = s.diplomacy.relation(k.id, id);
      if (!o?.proclaimed || (bond !== RELATION.peace && bond !== RELATION.embargo) || s.tidings.unaware(k.id, 'revolt', { about: id })) continue;
      const all = weighWar(s, k, o);
      const wish = sumOf(all);
      if (wish < most) continue;
      most = wish;
      victim = o;
      reasons = all;
    }
    if (victim && s.states.allows(s, k, victim)) this.declare(s, k, victim, aimOf(s, k, victim), reasons);
  }

  /** The horns are sounded. Friends of both sides are asked to come along. */
  declare(s: Sim, k: Kingdom, o: Kingdom, { cause, goal, prize } = aimOf(s, k, o), reasons: ReadonlyArray<Reason> = []): War {
    const war: War = { id: ++this.count, since: s.tick, cause, because: because(reasons), goal, prize: prize?.id ?? 0, prizeName: prize?.name ?? '', parties: [], marks: new Float32Array(SCORES.length), fallen: 0, course: [], ended: 0 };
    this.list.push(war);
    meet(k, o);
    this.join(s, war, k, 0);
    this.join(s, war, o, 1);
    remember(o, k, 'war');
    // Nobody sends a letter first: the towns at the border see them coming.
    const gate = borderTown(o, k);
    if (gate) s.tidings.tell(s, 'war', gate, o, k);
    s.leagues.outrage(s, k, o);
    const seat = s.cities.get(k.capital);
    if (seat) s.effects.sound('warhorn', seat.x, seat.y);
    s.events.emit('war.declared', 3, { war: war.id, from: k.name, fromId: k.id, to: o.name, toId: o.id, cause: CAUSES.indexOf(cause), goal: GOALS_OF_WAR.indexOf(goal), prize: war.prizeName, because: war.because }, seat?.x, seat?.y);
    this.call(s, war, o, k, 1);
    this.call(s, war, k, o, 0);
    return war;
  }

  /** Asks everybody who has sworn to stand by a kingdom. Whoever refuses is no longer called a friend. */
  private call(s: Sim, war: War, k: Kingdom, foe: Kingdom, side: Side): void {
    const asked: Array<{ friend: Kingdom | null; kind: number }> = [];
    for (const { a, b, kind, lord } of s.diplomacy.bonds.values()) if ((a === k.id || b === k.id) && comes(kind, lord, k.id, side !== ATTACK)) asked.push({ friend: s.kingdoms.get(a === k.id ? b : a), kind });
    for (const friend of s.coalitions.partners(s, k.id, foe.id)) if (!asked.some((one) => one.friend === friend)) asked.push({ friend, kind: RELATION.peace });
    for (const { friend, kind } of asked) {
      // A friend of both sides stays out of it, and nobody blames them.
      if (!friend || this.party(war, friend.id) || s.diplomacy.friends(friend.id, foe.id)) continue;
      const seat = s.cities.get(friend.capital);
      const reasons = weighCall(s, friend, k, foe, side === ATTACK);
      const why = because(reasons);
      if (sumOf(reasons) >= 0) {
        this.join(s, war, friend, side);
        remember(k, friend, 'rescued');
        s.events.emit('war.joined', 2, { war: war.id, name: friend.name, nameId: friend.id, side: k.name, sideId: k.id, foe: foe.name, foeId: foe.id, because: why }, seat?.x, seat?.y);
        continue;
      }
      remember(k, friend, 'deserted');
      s.events.emit('war.refused', 1, { war: war.id, name: friend.name, nameId: friend.id, side: k.name, sideId: k.id, vassal: kind === RELATION.vassal ? 1 : 0, because: why }, seat?.x, seat?.y);
      if (kind === RELATION.alliance || kind === RELATION.defense || kind === RELATION.guarantee) s.diplomacy.loosen(k.id, friend.id);
    }
  }

  /** A kingdom enters a war: from now on it is an enemy of the whole other side. */
  join(s: Sim, war: War, k: Kingdom, side: Side): void {
    war.parties.push({ kingdom: k.id, name: k.name, color: k.color, side, since: s.tick, people: Math.max(1, k.people), fallen: 0, offer: s.tick + FIRST });
    for (const party of war.parties) {
      const foe = party.side === side ? null : s.kingdoms.get(party.kingdom);
      if (!foe) continue;
      meet(k, foe);
      s.diplomacy.bind(s, k, foe, RELATION.war);
    }
    for (const c of k.cities) c.alarm = Math.max(c.alarm, s.tick + ALARM);
  }

  /** Points for the side of `kingdom` in every war it fights against `foe`. */
  mark(kingdom: number, foe: number, key: ScoreKey, share = 1): void {
    const war = this.list.length === 0 ? null : this.between(kingdom, foe);
    const party = war && this.party(war, kingdom);
    if (!war || !party) return;
    const most = WAR.score.most[key];
    const n = SCORE[key];
    war.marks[n] = Math.max(-most, Math.min(most, war.marks[n] + WAR.score[key] * share * (party.side === ATTACK ? 1 : -1)));
  }

  /** Slot `i` has slain slot `foe`. */
  slain(s: Sim, i: number, foe: number): void {
    if (this.list.length === 0) return;
    const { city, job } = s.animals.pool;
    const [own, other] = [s.cities.get(city[i])?.realm ?? 0, s.cities.get(city[foe])?.realm ?? 0];
    const war = own === other ? null : this.between(own, other);
    const party = war && this.party(war, other);
    if (!party) return;
    party.fallen++;
    war.fallen++;
    if (job[foe] === JOB.soldier) this.mark(own, other, 'fallen');
  }

  /** Whose banner flies over a city: that of its kingdom, or that of an enemy who holds it. */
  hold(s: Sim, c: City, by: number): void {
    c.held = by === c.realm ? 0 : by;
    s.territory.touched();
  }

  /** The one who leads a side sends for peace once more speaks for it than against it. */
  private seekPeace(s: Sim, war: War, k: Kingdom): void {
    const party = this.party(war, k.id);
    if (!party || this.leader(s, war, party.side) !== k || s.tick < party.offer) return;
    const foe = this.leader(s, war, party.side === 0 ? 1 : 0);
    if (!foe || sumOf(weighPeace(s, war, k)) < 0) return;
    party.offer = s.tick + PAUSE;
    if (s.envoys.send(s, k, foe, 'peace', null)) return;
    // Nobody can be sent: if both have had enough, the swords are simply put away.
    if (!s.envoys.busy(k.id)) this.agree(s, war, foe);
  }

  /** An envoy of `k` asks for peace. Returns the answer. */
  answer(s: Sim, k: Kingdom, foe: Kingdom): boolean {
    const war = this.between(k.id, foe.id);
    if (!war) return true;
    if (!this.agree(s, war, foe)) {
      const seat = s.cities.get(foe.capital);
      s.events.emit('peace.refused', 1, { war: war.id, from: k.name, fromId: k.id, to: foe.name, toId: foe.id }, seat?.x, seat?.y);
      return false;
    }
    return true;
  }

  /** Does the one who was asked for peace want it as well? Then there is peace, and everybody knows why. */
  private agree(s: Sim, war: War, k: Kingdom): boolean {
    const reasons = weighPeace(s, war, k);
    if (sumOf(reasons) < 0) return false;
    this.end(s, war, undefined, { by: k.name, because: because(reasons) });
    return true;
  }

  /** Peace, on the terms the war has earned, or on others. */
  end(s: Sim, war: War, treaty?: Treaty, why?: EventData): void {
    this.over(s, war);
    settle(s, war, treaty, why);
  }

  /** A god has seen enough: all wars of a kingdom are over, and nobody has won anything. Returns how many. */
  still(s: Sim, k: Kingdom): number {
    const wars = this.of(k.id);
    for (const war of wars) this.end(s, war, TRUCE);
    return wars.length;
  }

  /** There is nobody left to fight against. */
  private close(s: Sim, war: War): void {
    this.over(s, war);
    for (const c of s.cities.list) if (c.held !== 0 && this.party(war, c.held)) this.hold(s, c, 0);
    const left = war.parties[0];
    if (left) s.events.emit('war.ended', 2, { war: war.id, winner: left.name, winnerId: left.kingdom, loser: '', cities: '', tribute: 0, vassal: 0 });
  }

  /** Nobody fights any more, and everybody remembers what it has cost. */
  private over(s: Sim, war: War): void {
    this.list.splice(this.list.indexOf(war), 1);
    war.ended = s.tick;
    this.past.unshift(war);
    this.past.length = Math.min(this.past.length, WAR.remembered);
    for (const { kingdom } of war.parties) {
      const k = s.kingdoms.get(kingdom);
      if (k) k.weary = Math.min(100, sumOf(weariness(s, war, k)));
    }
  }
}

/** The town of a kingdom that lies nearest to an enemy. */
function borderTown(k: Kingdom, foe: Kingdom): City | null {
  let best: City | null = null;
  let least = Infinity;
  for (const c of k.cities) {
    for (const o of foe.cities) {
      const d = Math.hypot(c.x - o.x, c.y - o.y);
      if (d >= least) continue;
      least = d;
      best = c;
    }
  }
  return best;
}
