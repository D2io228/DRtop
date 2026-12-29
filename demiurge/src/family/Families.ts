import { mannerOf } from '../culture/Customs';
import { ADULT, BUILDING, CLASS, FAMILY, isPerson, JOB, JOBS, LAWS, TICKS_PER_YEAR } from '../engine/config';
import { hash01, hash2 } from '../engine/Rng';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { lineName } from '../civ/Naming';
import { MATURITY } from '../sim/Kinds';
import { STAND } from '../world/Building';
import { lives, slotOf, type Person } from '../folk/Person';
import { repay } from '../economy/Credit';
import { spend } from '../economy/Household';
import { live } from './Bonds';
import { inherit } from './Estate';
import { place } from '../society/Honor';
import { keepPeer } from '../society/Peerage';
import { shelter } from './Orphans';

/** People who live from one purse: a couple with the children who still need them, or somebody alone. */
export interface Family {
  readonly id: number;
  /** Number of the line whose name it bears; of the family its head grew up in, 0 = nobody knows. */
  line: number;
  readonly from: number;
  readonly since: number;
  /** Record of the one who decides, and all who belong to it, by number. */
  head: number;
  readonly members: number[];
  /** All they have beside their buildings, in worth of grain. */
  purse: number;
  /** The trade they are known for: number of JOBS. */
  trade: number;
  /** Numbers of the buildings they own. */
  readonly estate: number[];
  /** Number of the town where they live, counted once per season. */
  city: number;
  /** Money that came in since the last look, and in a usual year; share of their bread they could not pay for; share of their wishes they could. */
  earned: number;
  income: number;
  poor: number;
  comfort: number;
  /** Number of CLASS_DEFS; what people think of them, 0..1; tick at which they became noble, or -1; since when a noble family has had nothing, or -1. */
  rank: number;
  honor: number;
  noble: number;
  lean: number;
  /** Every class they belonged to, and since when. */
  readonly past: Array<{ readonly tick: number; readonly rank: number }>;
  /** Tick at which nobody was left, or -1. */
  ended: number;
}

/** Everybody who descends from one ancestor and bears the same name. */
export interface Line {
  readonly id: number;
  readonly name: string;
  readonly race: number;
  readonly culture: number;
  readonly arms: number;
  readonly founder: number;
  readonly since: number;
  readonly place: string;
  readonly x: number;
  readonly y: number;
  /** Everybody who ever bore the name and is remembered, in the order in which they came. */
  readonly members: number[];
  /** From the last look: how many are alive, in how many families, and all they own. */
  living: number;
  families: number;
  wealth: number;
  ended: number;
}

const PAUSE = (FAMILY.every * FAMILY.turns) / TICKS_PER_YEAR;

/** Families and lines: who lives with whom, what they own, whose name they bear. */
export class Families implements System {
  readonly id = 'families';
  readonly every = FAMILY.every;
  /** By number; 0 is never used, null = long gone. */
  readonly all: Array<Family | null> = [null];
  readonly lines: Array<Line | null> = [null];
  /** Counted since the world began. */
  readonly count = { divorces: 0, affairs: 0, adoptions: 0, estates: 0, arranged: 0, love: 0 };
  /** What nobody inherited, by town. */
  onHeirless: (s: Sim, p: Person, purse: number) => void = () => {};
  private readonly names = new Set<string>();

  init(): void {
    this.all.length = this.lines.length = 1;
    this.names.clear();
    for (const key of Object.keys(this.count) as Array<keyof typeof this.count>) this.count[key] = 0;
  }

  get(id: number): Family | null {
    return this.all[id] ?? null;
  }

  of(p: Person): Family | null {
    return this.all[p.family] ?? null;
  }

  /** All families that live in a town. */
  *living(city: number): Generator<Family> {
    for (const f of this.all) if (f && f.ended < 0 && f.city === city) yield f;
  }

  line(id: number): Line | null {
    return this.lines[id] ?? null;
  }

  tick(s: Sim): void {
    const round = Math.floor(s.tick / FAMILY.every);
    if (round % (FAMILY.turns * 2) === 0) this.countLines(s);
    for (let id = round % FAMILY.turns; id < this.all.length; id += FAMILY.turns) {
      const { [id]: f } = this.all;
      if (!f || f.ended >= 0) continue;
      this.look(s, f);
      if (f.ended >= 0) continue;
      live(s, f, PAUSE);
      spend(s, f, PAUSE);
      repay(s, f, PAUSE);
    }
  }

  /** Somebody new: a child of a family, or the first of a line. */
  greet(s: Sim, p: Person, mother: Person | null, father: Person | null, seed: number): void {
    const parent = this.heirOf(s, p, mother, father, seed);
    const line = parent && this.line(parent.line) ? this.line(parent.line) : this.found(s, p, seed);
    if (!line) return;
    p.line = line.id;
    p.surname = line.name;
    line.members.push(p.id);
    line.living++;
    const home = (mother && this.of(mother)) ?? (father && this.of(father));
    if (home && home.ended < 0) this.enter(home, p);
    else this.begin(s, p, null, FAMILY.first[0] + (FAMILY.first[1] - FAMILY.first[0]) * hash01(seed, 5, 8101) ** 2);
  }

  /** The parent whose name a child bears, by the custom of their people. */
  private heirOf(s: Sim, p: Person, mother: Person | null, father: Person | null, seed: number): Person | null {
    const law = LAWS[s.cultures.get(p.culture)?.law ?? 0];
    const mothers = law === 'daughters' || (law !== 'sons' && law !== 'might' && (seed & 7) === 0);
    return mothers ? mother ?? father : father ?? mother;
  }

  private found(s: Sim, p: Person, seed: number): Line {
    const id = this.lines.length;
    const { pool } = s.animals;
    const i = pool.resolve(p.body);
    const line: Line = {
      id, name: lineName(s.cultures.get(p.culture), p.race, seed, this.names), race: p.race, culture: p.culture, arms: hash2(id, p.race, s.world.params.seed.value ^ 0x77) & 0xffffff,
      founder: p.id, since: s.tick, place: p.home, x: i < 0 ? 0 : pool.x[i], y: i < 0 ? 0 : pool.y[i], members: [], living: 0, families: 0, wealth: 0, ended: -1,
    };
    this.names.add(line.name);
    this.lines.push(line);
    return line;
  }

  /** A new family around one, or two. */
  begin(s: Sim, head: Person, mate: Person | null, purse: number): Family {
    const from = this.of(head)?.id ?? 0;
    const family: Family = { id: this.all.length, line: head.line, from, since: s.tick, head: head.id, members: [], purse, trade: tradeOf(head), estate: [], city: this.of(head)?.city ?? 0, earned: 0, income: 0, poor: 0, comfort: 0.5, rank: CLASS.peasants, honor: 0, noble: -1, lean: -1, past: [], ended: -1 };
    this.all.push(family);
    this.enter(family, head);
    if (mate) this.enter(family, mate);
    return family;
  }

  /** Somebody belongs to a family from now on, and to no other. */
  enter(f: Family, p: Person): void {
    if (p.family === f.id) return;
    this.leave(p);
    p.family = f.id;
    f.members.push(p.id);
  }

  leave(p: Person): void {
    const old = this.of(p);
    const at = old ? old.members.indexOf(p.id) : -1;
    if (old && at >= 0) old.members.splice(at, 1);
    p.family = 0;
  }

  /** Two marry: they take along what they own, or what their parents can spare, and the children they already have. */
  wed(s: Sim, a: Person, b: Person, arranged: boolean): Family {
    const [man, woman] = a.female ? [b, a] : [a, b];
    const law = LAWS[s.cultures.get(man.culture)?.law ?? 0];
    const [head, mate] = law === 'daughters' ? [woman, man] : [man, woman];
    const old = [head, mate].map((p) => {
      const family = this.of(p);
      const grown = family?.members.some((id) => id !== p.id && this.grown(s, s.folk.get(id))) ?? false;
      return { p, family, grown };
    });
    const gift = Math.min(0.6, FAMILY.dowry[arranged ? 1 : 0] * mannerOf(s, woman, 'dowry'));
    const purse = old.reduce((sum, { family, grown }) => sum + (!family ? 0 : grown ? family.purse * gift : family.purse), 0);
    for (const { family, grown } of old) if (family) family.purse = grown ? family.purse * (1 - gift) : 0;
    const next = this.begin(s, head, mate, purse);
    for (const { p, family, grown } of old) {
      if (!family) continue;
      if (!grown) {
        next.estate.push(...family.estate.splice(0));
        for (const id of [...family.members]) {
          const child = s.folk.get(id);
          if (child) this.enter(next, child);
        }
        family.ended = s.tick;
      } else if (family.head === p.id) this.succeed(s, family);
    }
    this.count[arranged ? 'arranged' : 'love']++;
    const from = old.find(({ p }) => p.id === next.head)?.family ?? old.find(({ family }) => family !== null)?.family;
    if (from) {
      next.past.push(...from.past.slice(-6));
      [next.rank, next.honor] = [from.rank, from.honor];
      if (this.titled(from, next)) next.noble = from.noble;
    }
    s.clans.wedding(s, a, b);
    return next;
  }

  /** A noble name goes to one child: to the first who begins a family. */
  private titled(from: Family, next: Family): boolean {
    return from.noble >= 0 && (from.ended >= 0 || !this.all.some((f) => f !== null && f !== next && f.from === from.id && f.noble >= 0 && f.ended < 0));
  }

  /** One of them has died. */
  bury(s: Sim, p: Person): void {
    const line = this.line(p.line);
    if (line) line.living--;
    const family = this.of(p);
    if (!family) return;
    this.leave(p);
    const heir = family.members.some((id) => this.grown(s, s.folk.get(id)));
    if (family.head === p.id && !this.widowed(s, family, p)) inherit(s, family, p);
    if (family.members.length === 0) family.ended = s.tick;
    else if (heir) this.succeed(s, family);
    else shelter(s, family);
  }

  /** Is husband or wife still there? Then nothing is divided yet. */
  private widowed(s: Sim, family: Family, p: Person): boolean {
    const mate = p.marriages.at(-1)?.to ?? 0;
    return family.members.includes(mate) && lives(s.folk.get(mate) ?? p);
  }

  /** Who decides from now on: the one who is left of a couple, or the eldest. */
  succeed(s: Sim, f: Family): void {
    const grown = f.members.map((id) => s.folk.get(id)).filter((p): p is Person => p !== null && this.grown(s, p));
    const mate = s.folk.get(f.head)?.marriages.at(-1)?.to ?? 0;
    const next = grown.find(({ id }) => id === mate) ?? grown.sort((a, b) => a.born - b.born || a.id - b.id)[0];
    if (next) f.head = next.id;
  }

  grown(s: Sim, p: Person | null): boolean {
    return p !== null && lives(p) && (s.tick - p.born) / TICKS_PER_YEAR >= ADULT[p.race];
  }

  /** Twice a year: is everybody still there, what are they known for, and which house is theirs? */
  private look(s: Sim, f: Family): void {
    for (let n = f.members.length - 1; n >= 0; n--) if (!lives(s.folk.get(f.members[n]) ?? DEAD)) f.members.splice(n, 1);
    if (f.members.length === 0) {
      f.ended = s.tick;
      return;
    }
    const head = s.folk.get(f.head);
    if (!head || !f.members.includes(f.head)) this.succeed(s, f);
    if (!f.members.some((id) => this.grown(s, s.folk.get(id)))) return shelter(s, f);
    if (head) f.trade = tradeOf(head);
    const { buildings } = s.world;
    for (let n = f.estate.length - 1; n >= 0; n--) {
      const b = buildings[f.estate[n]];
      if (!b || b.owner !== f.id || b.stand === STAND.ruin) f.estate.splice(n, 1);
    }
    const i = head ? slotOf(s, head) : -1;
    const { pool } = s.animals;
    const home = i < 0 ? null : buildings[pool.home[i]];
    // Whoever keeps house in a building nobody else calls theirs owns it one day.
    if (home && home.owner === 0 && home.type === BUILDING.house && f.members.length > 1) this.own(f, home.id, s);
    this.teach(s, f);
    place(s, f, PAUSE);
    keepPeer(s, f, PAUSE);
  }

  own(f: Family, id: number, s: Sim): void {
    const b = s.world.buildings[id];
    if (!b) return;
    const old = this.get(b.owner);
    const at = old ? old.estate.indexOf(id) : -1;
    if (old && at >= 0) old.estate.splice(at, 1);
    b.owner = f.id;
    f.estate.push(id);
  }

  /** Children look over the shoulder of whoever knows the trade of the family. */
  private teach(s: Sim, f: Family): void {
    if (f.trade === JOB.none) return;
    let best = 0;
    for (const id of f.members) best = Math.max(best, s.folk.get(id)?.skills[f.trade] ?? 0);
    const { pool } = s.animals;
    for (const id of f.members) {
      const p = s.folk.get(id);
      const i = slotOf(s, p);
      if (!p || i < 0 || pool.age[i] < MATURITY[pool.species[i]] * 0.5 || pool.age[i] > ADULT[p.race]) continue;
      p.skills[f.trade] += Math.max(0, best * 0.7 - p.skills[f.trade]) * FAMILY.taught * PAUSE * 4;
    }
  }

  private countLines(s: Sim): void {
    for (const line of this.lines) if (line) line.families = line.wealth = 0;
    for (const f of this.all) {
      if (!f || f.ended >= 0) continue;
      const line = this.line(f.line);
      if (!line) continue;
      line.families++;
      line.wealth += f.purse;
    }
    for (let id = 1; id < this.lines.length; id++) {
      const { [id]: line } = this.lines;
      if (!line || line.living > 0) continue;
      if (line.ended < 0) line.ended = s.tick;
      // A name nobody bears, and nobody tells stories about, is forgotten.
      if (s.tick - line.ended > TICKS_PER_YEAR * 30 && line.members.every((one) => s.folk.get(one) === null)) {
        this.names.delete(line.name);
        this.lines[id] = null;
      }
    }
    for (let id = 1; id < this.all.length; id++) {
      const { [id]: f } = this.all;
      if (f && f.ended >= 0 && s.tick - f.ended > TICKS_PER_YEAR * 30) this.all[id] = null;
    }
  }
}

const DEAD = { died: 0 } as Person;

/** What somebody knows best. */
function tradeOf({ skills }: Person): number {
  let best: number = JOB.none;
  for (let job = 1; job < JOBS.length; job++) if (job !== JOB.ruler && skills[job] > (best === JOB.none ? 0.1 : skills[best])) best = job;
  return best;
}

/** Slot of a grown member who is around, for whoever needs a place; -1 = nobody. */
export function bodyOf(s: Sim, f: Family): number {
  const i = slotOf(s, s.folk.get(f.head));
  if (i >= 0) return i;
  for (const id of f.members) {
    const j = slotOf(s, s.folk.get(id));
    if (j >= 0 && isPerson(s.animals.pool.species[j])) return j;
  }
  return -1;
}
