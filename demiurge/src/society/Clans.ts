import { manner } from '../culture/Customs';
import { CLANS, DOMAIN_OF, TICKS_PER_YEAR } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { Family } from '../family/Families';
import { lives, type Person } from '../folk/Person';
import { atFeud, drift, newClan, type BondKey, type Clan, type Pact, type RootKey } from './Clan';
import { act, hunt } from './ClanAims';
import { royal } from './Honor';
import { raisePeer } from './Peerage';
import type { Reason } from '../realm/Opinions';
import { leansTo } from '../mind/Temper';

const PAUSE = (CLANS.every * CLANS.turns) / TICKS_PER_YEAR;
const keyOf = (a: number, b: number): number => Math.min(a, b) * 65536 + Math.max(a, b);

/** Great families: who belongs to them, who leads them, what they own, and what lies between them. */
export class Clans implements System {
  readonly id = 'clans';
  readonly every = CLANS.every;
  /** By number; 0 is never used. */
  readonly all: Array<Clan | null> = [null];
  readonly pacts = new Map<number, Pact>();
  /** Who is out for whom right now. */
  readonly hunts: Array<{ readonly by: number; readonly prey: number; readonly until: number }> = [];
  readonly count = { risen: 0, fallen: 0, ennobled: 0, disgraced: 0, feuds: 0, peaces: 0, matches: 0, slain: 0 };
  private readonly byLine = new Map<number, Clan>();
  private readonly homes = new Map<number, Family[]>();

  init(): void {
    this.all.length = 1;
    this.pacts.clear();
    this.hunts.length = 0;
    this.byLine.clear();
    this.homes.clear();
    for (const key of Object.keys(this.count) as Array<keyof typeof this.count>) this.count[key] = 0;
  }

  get(id: number): Clan | null {
    return this.all[id] ?? null;
  }

  /** The clan of a line, or null. */
  of(line: number): Clan | null {
    return this.byLine.get(line) ?? null;
  }

  ofPerson(p: Person): Clan | null {
    return this.byLine.get(p.line) ?? null;
  }

  *living(): Generator<Clan> {
    for (const clan of this.all) if (clan && clan.ended < 0) yield clan;
  }

  pact(a: number, b: number): Pact | null {
    return this.pacts.get(keyOf(a, b)) ?? null;
  }

  /** Something has happened between two people that their names will not forget. */
  between(s: Sim, a: Person, b: Person, key: RootKey, share = 1): void {
    const [one, two] = [this.ofPerson(a), this.ofPerson(b)];
    if (one && two && one !== two) this.root(s, one, two, key, share);
  }

  /** A wedding between two names; if there was blood between them, it ends here. */
  wedding(s: Sim, a: Person, b: Person): void {
    const [one, two] = [this.ofPerson(a), this.ofPerson(b)];
    if (!one || !two || one === two) return;
    const pact = this.root(s, one, two, 'wedding');
    if (pact.feud >= 0) this.settle(s, one, two, pact, 'wedding');
  }

  root(s: Sim, a: Clan, b: Clan, key: RootKey, share = 1): Pact {
    const pact = this.known(a, b);
    pact.roots.push({ key, points: CLANS.events[key] * share, tick: s.tick });
    pact.warmth = Math.max(-100, Math.min(100, pact.warmth + CLANS.events[key] * share));
    if (key === 'blood') {
      this.count.slain++;
      if (pact.feud >= 0) pact.dead++;
    }
    return pact;
  }

  /** Families of a clan that live. */
  homesOf(clan: Clan): readonly Family[] {
    return this.homes.get(clan.line) ?? [];
  }

  tick(s: Sim): void {
    const turn = Math.floor(s.tick / CLANS.every) % CLANS.turns;
    if (this.hunts.length > 0) hunt(s);
    if (turn === 0) this.gather(s);
    for (let id = 1; id < this.all.length; id++) {
      const { [id]: clan } = this.all;
      if (!clan || clan.ended >= 0 || id % CLANS.turns !== turn) continue;
      this.look(s, clan);
      if (clan.ended >= 0) continue;
      this.compare(s, clan);
      act(s, clan, PAUSE);
    }
    for (const k of s.kingdoms.list) if (k.id % CLANS.turns === turn) raisePeer(s, k);
  }

  /** Which families bear which name, and which of them have become many? */
  private gather(s: Sim): void {
    for (const list of this.homes.values()) list.length = 0;
    for (const f of s.families.all) {
      if (!f || f.ended >= 0 || f.members.length === 0) continue;
      const list = this.homes.get(f.line);
      if (list) list.push(f);
      else this.homes.set(f.line, [f]);
    }
    for (const [id, list] of this.homes) {
      if (list.length === 0) {
        if (!this.byLine.has(id)) this.homes.delete(id);
        continue;
      }
      if (this.byLine.has(id)) continue;
      const line = s.families.line(id);
      if (!line) continue;
      let [people, noble] = [0, false];
      for (const f of list) {
        people += f.members.length;
        noble ||= f.noble >= 0;
      }
      if (noble ? people < CLANS.noble : list.length < CLANS.families || people < CLANS.living) continue;
      const clan = newClan(this.all.length, line, s.tick);
      this.all.push(clan);
      this.byLine.set(id, clan);
      this.look(s, clan);
    }
  }

  private look(s: Sim, clan: Clan): void {
    const homes = this.homesOf(clan);
    const { power } = CLANS;
    const towns = new Map<number, number>();
    clan.living = clan.families = clan.wealth = 0;
    clan.noble = clan.crowned = false;
    for (const f of homes) {
      if (f.ended >= 0) continue;
      clan.families++;
      clan.living += f.members.length;
      clan.wealth += f.purse;
      clan.noble ||= f.noble >= 0;
      clan.crowned ||= f.members.some((id) => {
        const p = s.folk.get(id);
        return p !== null && royal(s, p);
      });
      towns.set(f.city, (towns.get(f.city) ?? 0) + f.members.length);
    }
    clan.wealth += clan.chest;
    if (clan.living < CLANS.ends) return this.end(s, clan);
    let most = 0;
    for (const [city, n] of towns) if (n > most || (n === most && city === clan.seat)) [most, clan.seat] = [n, city];
    this.lead(s, clan, homes);
    this.weighDomains(s, clan);
    const best = clan.domain < 0 ? 0 : clan.share[clan.domain];
    clan.power = Math.min(100, Math.min(power.members, clan.living * power.member) + Math.max(0, Math.log2(1 + clan.wealth / 40)) * power.wealth
      + (clan.noble ? power.noble : 0) + (clan.crowned ? power.crown : 0) + best * power.domain);
  }

  /** The name is still borne by one or two, but nobody speaks for it any more. */
  private end(s: Sim, clan: Clan): void {
    clan.ended = s.tick;
    this.byLine.delete(clan.line);
    for (const [key, pact] of this.pacts) if (pact.a === clan.id || pact.b === clan.id) this.pacts.delete(key);
    const [heir] = this.homesOf(clan);
    if (heir) heir.purse += clan.chest;
    clan.chest = 0;
    const c = s.cities.get(clan.seat);
    if (clan.heads.length > 1 && c) s.events.emit('clan.ended', 1, { line: clan.line, name: clan.name, city: c.name, at: c.id }, c.x, c.y);
  }

  /** The most honored of the elders speaks for all of them. */
  private lead(s: Sim, clan: Clan, homes: readonly Family[]): void {
    const now = s.folk.get(clan.head);
    if (now && lives(now)) return;
    let best: Person | null = null;
    let most = -1;
    for (const f of homes) {
      const p = s.folk.get(f.head);
      if (!p || !lives(p) || p.line !== clan.line || !s.families.grown(s, p)) continue;
      const points = f.honor + Math.min(0.6, (s.tick - p.born) / TICKS_PER_YEAR / 100) + leansTo(p, 'charisma') * 0.4;
      if (points <= most) continue;
      most = points;
      best = p;
    }
    if (!best) return;
    clan.head = best.id;
    clan.heads.push({ person: best.id, name: best.name, since: s.tick });
    if (clan.heads.length > 12) clan.heads.splice(1, 1);
    const c = s.cities.get(clan.seat);
    if (clan.heads.length > 1 && clan.power >= CLANS.notable && c) {
      s.events.emit('clan.head', 0, { line: clan.line, name: clan.name, person: best.id, head: best.name, city: c.name, at: c.id }, c.x, c.y);
    }
  }

  /** How much of every part of life in their town belongs to them. */
  private weighDomains(s: Sim, clan: Clan): void {
    const { share } = clan;
    share.fill(0);
    const all = new Float32Array(share.length);
    for (const f of s.families.living(clan.seat)) {
      const { [f.trade]: domain } = DOMAIN_OF;
      if (domain < 0) continue;
      const weight = 1 + f.estate.length * 1.5 + (f.noble >= 0 ? 1 : 0);
      all[domain] += weight;
      if (f.line === clan.line) share[domain] += weight;
    }
    clan.domain = -1;
    for (let n = 0; n < share.length; n++) {
      share[n] = all[n] < 2 ? 0 : share[n] / all[n];
      if (share[n] > (clan.domain < 0 ? 0.12 : share[clan.domain])) clan.domain = n;
    }
  }

  private known(a: Clan, b: Clan): Pact {
    const key = keyOf(a.id, b.id);
    let pact = this.pacts.get(key);
    if (!pact) {
      const [one, two] = a.id < b.id ? [a, b] : [b, a];
      pact = { a: one.id, b: two.id, warmth: 0, bonds: [], roots: [], feud: -1, dead: 0 };
      this.pacts.set(key, pact);
    }
    return pact;
  }

  /** What lies between a clan and all it has to do with. Every pair is looked at once per round, on the turn of the older one. */
  private compare(s: Sim, clan: Clan): void {
    for (const other of this.living()) {
      if (other.id <= clan.id) continue;
      const near = other.seat === clan.seat;
      const [c, d] = [s.cities.get(clan.seat), s.cities.get(other.seat)];
      if (!c || !d || (!near && c.realm !== d.realm && !this.pact(clan.id, other.id))) continue;
      const pact = this.known(clan, other);
      drift(pact, this.weigh(s, clan, other, near, c.realm === d.realm), PAUSE);
      this.judge(s, clan, other, pact);
    }
  }

  private weigh(s: Sim, a: Clan, b: Clan, near: boolean, oneRealm: boolean): Array<Reason<BondKey>> {
    const { relations: r } = CLANS;
    const [one, two] = [s.folk.get(a.head), s.folk.get(b.head)];
    let couples = 0;
    for (const [one, two] of [[a, b], [b, a]] as const) {
      for (const f of this.homesOf(one)) {
        const bond = s.folk.get(f.head)?.marriages.at(-1);
        if (bond?.until === -1 && s.folk.get(bond.to)?.line === two.line) couples++;
      }
    }
    let [friends, foes] = [0, 0];
    for (const clan of this.living()) {
      if (clan === a || clan === b) continue;
      const [x, y] = [this.pact(a.id, clan.id), this.pact(b.id, clan.id)];
      if (!x || !y) continue;
      if (atFeud(x) && atFeud(y)) friends++;
      else if ((atFeud(x) && y.warmth >= CLANS.allied) || (atFeud(y) && x.warmth >= CLANS.allied)) foes++;
    }
    const same = near && a.domain >= 0 && a.domain === b.domain;
    return ([
      { key: 'kin', points: Math.min(r.kins, couples * r.kin) },
      { key: 'faith', points: one && two && one.faith === two.faith && one.faith !== 0 ? r.faith : 0 },
      { key: 'creed', points: one && two && one.faith !== two.faith ? r.creed * (1 + leansTo(one, 'piety') + leansTo(two, 'piety')) : 0 },
      { key: 'culture', points: one && two && one.culture === two.culture ? r.culture : 0 },
      { key: 'rivals', points: same ? r.rivals * (0.5 + a.share[a.domain] + b.share[b.domain]) : 0 },
      { key: 'realm', points: oneRealm ? 0 : r.realm },
      { key: 'friend', points: Math.min(2, friends) * r.friend },
      { key: 'foe', points: Math.min(2, foes) * r.foe },
      { key: 'temper', points: one && two ? (leansTo(one, 'empathy') + leansTo(two, 'empathy') - leansTo(one, 'aggression') - leansTo(two, 'aggression')) * r.temper : 0 },
    ] as const).filter(({ points }) => Math.abs(points) >= 0.5);
  }

  /** Has it come to blood, or is it over? */
  private judge(s: Sim, a: Clan, b: Clan, pact: Pact): void {
    const c = s.cities.get(a.seat);
    if (!c) return;
    const blood = pact.roots.some(({ key }) => key === 'blood');
    if (pact.feud < 0 && pact.warmth <= CLANS.feud / manner(s, c, 'feud') && blood) {
      pact.feud = s.tick;
      pact.dead = 0;
      this.count.feuds++;
      s.events.emit('clan.feud', 2, { line: a.line, name: a.name, other: b.name, otherLine: b.line, city: c.name, at: c.id }, c.x, c.y);
    } else if (pact.feud >= 0 && pact.warmth > CLANS.calm) this.settle(s, a, b, pact, 'time');
  }

  /** They shake hands. */
  settle(s: Sim, a: Clan, b: Clan, pact: Pact, how: 'time' | 'gold' | 'wedding'): void {
    const years = Math.max(1, Math.round((s.tick - pact.feud) / TICKS_PER_YEAR));
    pact.feud = -1;
    this.count.peaces++;
    const c = s.cities.get(a.seat);
    if (c) s.events.emit('clan.peace', 2, { line: a.line, name: a.name, other: b.name, otherLine: b.line, city: c.name, at: c.id, how, years, dead: pact.dead }, c.x, c.y);
    pact.dead = 0;
  }
}
