import { BUILDING, LESSON, LORE, SPY, TEMPER, TICKS_PER_YEAR, type MissionKey } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { learn } from '../civ/Knowledge';
import type { Errand } from '../realm/Envoys';
import { remember } from '../realm/Memory';
import { opinionOf, sumOf, type Reason } from '../realm/Opinions';
import { rulerOf, swayOf } from '../realm/Rulers';
import { STAND } from '../world/Building';
import { sureOf } from './Interests';

export type SecretKey = 'caution' | 'trust' | 'doubt' | 'war' | 'behind' | 'hate' | 'unrest' | 'friends';

const clamp = (n: number, from: number, to: number): number => Math.max(from, Math.min(to, n));
const pairOf = (k: number, o: number): number => k * 65536 + o;

/** Everything that speaks for sending somebody to a court under another name, in points. */
export function weighMission(s: Sim, k: Kingdom, o: Kingdom, mission: MissionKey): Array<Reason<SecretKey>> {
  const opinion = opinionOf(s, k, o);
  const list: Array<Reason<SecretKey>> = [{ key: 'caution', points: -8 }, { key: 'trust', points: swayOf(k, 'trust') * -22 }];
  const add = (key: SecretKey, points: number): void => {
    if (Math.abs(points) >= 0.5) list.push({ key, points });
  };
  const war = s.wars.between(k.id, o.id) !== null;
  if (mission === 'eyes') {
    add('doubt', (1 - sureOf(s, k, o)) * 22);
    add('hate', clamp(-opinion, 0, 40) * 0.5);
  }
  if (mission === 'books') add('behind', clamp(o.knowledge / Math.max(1, k.knowledge) - 1.15, 0, 1) * 60);
  if (mission === 'bribe') {
    add('hate', clamp(-opinion - 15, 0, 60) * 0.5);
    add('unrest', soft(o) ? 14 : -40);
  }
  if (mission === 'letters') add('war', war ? 34 : -40);
  if (mission === 'lies') {
    add('hate', clamp(-opinion - 15, 0, 60) * 0.4);
    add('friends', confidant(s, k, o) ? 18 : -40);
  }
  return list;
}

/** The town of a kingdom that would take foreign gold first, or null. */
function soft(o: Kingdom): City | null {
  let best: City | null = null;
  for (const c of o.cities) if (c.id !== o.capital && c.held === 0 && c.loyalty < 55 && (!best || c.loyalty < best.loyalty)) best = c;
  return best;
}

/** A friend of `o` whom `k` would like to see as its enemy, or null. */
function confidant(s: Sim, k: Kingdom, o: Kingdom): Kingdom | null {
  for (const p of s.kingdoms.list) if (p !== k && p !== o && p.proclaimed && s.diplomacy.friends(o.id, p.id) && !s.diplomacy.friends(k.id, p.id)) return p;
  return null;
}

/** Chance that somebody is found out: guards of a court against the wit of the guest. */
export function riskOf(s: Sim, i: number, court: City): number {
  const [least, guards, wit, most] = SPY.risk;
  const watched = (court.buildings.some((b) => b.type === BUILDING.court && b.stand === STAND.whole) ? 0.5 : 0) + Math.min(0.5, (s.states.of(court.realm)?.bodies.length ?? 0) * 0.2);
  return clamp(least + watched * guards + 0.3 + s.folk.of(s, i).temper[TEMPER.intellect] * wit, least, most);
}

/** People who are sent to foreign courts, and what they are really there for. */
export class Spies implements System {
  readonly id = 'spies';
  readonly every = SPY.every;
  readonly count = { sent: 0, caught: 0, done: 0 };
  /** Tick at which one crown last had somebody count the swords of another; whose letters it reads, and until when. */
  private readonly eyes = new Map<number, number>();
  private readonly letters = new Map<number, number>();
  private readonly rest = new Map<number, number>();

  init(): void {
    this.eyes.clear();
    this.letters.clear();
    this.rest.clear();
    this.count.sent = this.count.caught = this.count.done = 0;
  }

  /** When did `k` last look into the armory of `o`? -1 = never. */
  seen(k: number, o: number): number {
    return this.eyes.get(pairOf(k, o)) ?? -1;
  }

  /** Does `k` read what `o` writes to its generals now? */
  reads(s: Sim, k: number, o: number): boolean {
    return (this.letters.get(pairOf(k, o)) ?? 0) > s.tick;
  }

  tick(s: Sim): void {
    const beat = Math.floor(s.tick / this.every) % 6;
    for (const k of s.kingdoms.list) if (k.id % 6 === beat && k.proclaimed) this.consider(s, k);
  }

  private consider(s: Sim, k: Kingdom): void {
    const st = s.states.of(k.id);
    if (!st || k.ages[LORE.government] < SPY.era || st.chest < SPY.cost * 2 || rulerOf(s, k) < 0 || s.tick < (this.rest.get(k.id) ?? 0)) return;
    let best: { o: Kingdom; mission: MissionKey } | null = null;
    let most: number = SPY.least;
    for (const id of k.met) {
      const o = s.kingdoms.get(id);
      if (!o?.proclaimed || s.diplomacy.friends(k.id, id) || s.envoys.way(s, k, o) === Infinity) continue;
      for (const mission of ['eyes', 'books', 'bribe', 'letters', 'lies'] as const) {
        const worth = sumOf(weighMission(s, k, o, mission));
        if (worth <= most) continue;
        most = worth;
        best = { o, mission };
      }
    }
    if (!best || !s.envoys.send(s, k, best.o, 'spy', null, { mission: best.mission })) return;
    st.chest -= SPY.cost;
    this.count.sent++;
    this.rest.set(k.id, s.tick + SPY.years * TICKS_PER_YEAR);
  }

  /** The time at the court is over: they were found out, or they have done what they came for. */
  act(s: Sim, i: number, errand: Errand, k: Kingdom, o: Kingdom, court: City): void {
    const mission = errand.mission;
    if (mission === '') return;
    const { pool } = s.animals;
    const p = s.folk.of(s, i);
    const facts = { mission, from: k.name, fromId: k.id, to: o.name, toId: o.id, name: p.name, person: p.id };
    if (s.rng.float() < riskOf(s, i, court)) {
      const hangs = s.rng.float() < SPY.hangs * (1 + Math.max(0, swayOf(o, 'war')) - Math.max(0, swayOf(o, 'trust')) * 0.5);
      this.count.caught++;
      remember(o, k, 'spied');
      s.effects.sound('spurn', court.x, court.y);
      s.events.emit('spy.caught', 2, { ...facts, hangs: hangs ? 1 : 0 }, pool.x[i], pool.y[i]);
      if (hangs) s.animals.kill(s, i, 'judged');
      return;
    }
    this.count.done++;
    const [what, town] = this.harvest(s, k, o, mission);
    s.events.emit('spy.done', 1, { ...facts, what, town }, pool.x[i], pool.y[i]);
  }

  /** What came of it: a word for the Chronicle, and the town or crown it was about. */
  private harvest(s: Sim, k: Kingdom, o: Kingdom, mission: MissionKey): [string, string] {
    if (mission === 'eyes') this.eyes.set(pairOf(k.id, o.id), s.tick);
    else if (mission === 'letters') this.letters.set(pairOf(k.id, o.id), s.tick + SPY.letters * TICKS_PER_YEAR);
    else if (mission === 'books') learn(s, k, LESSON.contact, SPY.books);
    else if (mission === 'bribe') {
      const c = soft(o);
      if (!c) return ['nothing', ''];
      c.loyalty = Math.max(0, c.loyalty - SPY.bribe);
      return [mission, c.name];
    } else {
      const other = confidant(s, k, o);
      if (!other) return ['nothing', ''];
      remember(o, other, 'insult');
      return [mission, other.name];
    }
    return [mission, ''];
  }
}
