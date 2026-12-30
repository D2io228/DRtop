import { ESTATE, LEAGUE, LEAGUE_NAMES, LORE, RELATION, TICKS_PER_YEAR } from '../engine/config';
import { hash2 } from '../engine/Rng';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { authorityOf } from '../politics/Standing';
import { sumOf, type Reason } from '../realm/Opinions';
import { because } from '../realm/Because';

export type UnionKey = 'caution' | 'routes' | 'merchants' | 'crown' | 'war';

/** Trading towns of several crowns that trade without tolls, guard their roads together and help each other. */
export interface League {
  readonly id: number;
  readonly name: string;
  /** The town where they meet. */
  head: number;
  readonly towns: number[];
  readonly since: number;
  ended: number;
  /** The common chest, what it earned and what it gave away since the beginning. */
  chest: number;
  given: number;
  /** Are the guards paid? Share of the pay, 0..1. */
  guard: number;
  /** Robbers its guards drove away. */
  warded: number;
  /** Crowns nobody trades with, and until when. */
  readonly shunned: Map<number, number>;
  /** By number of the town: tick at which it last traded with another member. */
  readonly traded: Map<number, number>;
}

export class Leagues implements System {
  readonly id = 'leagues';
  readonly every = LEAGUE.every;
  readonly all: League[] = [];
  /** By number of the town. */
  private readonly byTown = new Map<number, League>();

  init(): void {
    this.all.length = 0;
    this.byTown.clear();
  }

  of(town: number): League | null {
    return this.byTown.size === 0 ? null : (this.byTown.get(town) ?? null);
  }

  /** Are two towns members of the same league? */
  together(a: number, b: number): boolean {
    const league = this.of(a);
    return league !== null && league === this.of(b);
  }

  /** Does the league of a town refuse to trade with a crown? */
  shuns(s: Sim, town: number, crown: number): boolean {
    return (this.of(town)?.shunned.get(crown) ?? 0) > s.tick;
  }

  /** Do the guards of a league drive robbers away from the people of this town? */
  wards(s: Sim, town: number): boolean {
    const league = this.of(town);
    if (!league || s.rng.float() >= league.guard * LEAGUE.wards) return false;
    league.warded++;
    return true;
  }

  /** `by` has drawn the sword against `foe`: leagues with a town there close their markets to it. */
  outrage(s: Sim, by: Kingdom, foe: Kingdom): void {
    for (const league of this.all) {
      if (league.ended >= 0 || league.shunned.has(by.id)) continue;
      const hit = league.towns.map((id) => s.cities.get(id)).find((c) => c?.realm === foe.id);
      // Not against the crown most of them live under.
      const own = league.towns.filter((id) => s.cities.get(id)?.realm === by.id).length;
      if (!hit || own * 2 >= league.towns.length) continue;
      league.shunned.set(by.id, s.tick + LEAGUE.boycott * TICKS_PER_YEAR);
      s.events.emit('league.shuns', 2, { league: league.name, realm: by.name, realmId: by.id, city: hit.id, name: hit.name }, hit.x, hit.y);
    }
  }

  tick(s: Sim): void {
    const turn = Math.floor(s.tick / this.every) % 4;
    for (const league of this.all) if (league.ended < 0) this.keep(s, league, league.id % 4 === turn);
    for (const c of s.cities.list) if (c.id % 4 === turn && !this.byTown.has(c.id)) this.consider(s, c);
  }

  /** A town without a league looks around among those it trades with. */
  private consider(s: Sim, c: City): void {
    if (c.ages[LORE.economy] < LEAGUE.era || c.members.length < LEAGUE.people || c.held !== 0) return;
    const partners: City[] = [];
    for (const route of s.trade.of(c.id)) {
      const o = s.cities.get(route.a === c.id ? route.b : route.a);
      if (o && route.halt === null) partners.push(o);
    }
    for (const o of partners) {
      const league = this.of(o.id);
      if (!league || league.towns.length >= LEAGUE.most || (league.shunned.get(c.realm) ?? 0) > s.tick) continue;
      const reasons = weighLeague(s, c, league.towns);
      if (sumOf(reasons) < 0) continue;
      this.enter(league, c);
      s.events.emit('league.joined', 1, { league: league.name, city: c.id, name: c.name, count: league.towns.length, because: because(reasons) }, c.x, c.y);
      return;
    }
    const free = partners.filter((o) => !this.byTown.has(o.id) && o.members.length >= LEAGUE.people && o.held === 0);
    if (partners.length < LEAGUE.routes || !free.some((o) => o.realm !== c.realm)) return;
    const reasons = weighLeague(s, c, free.map(({ id }) => id));
    const others = free.filter((o) => sumOf(weighLeague(s, o, [c.id, ...free.map(({ id }) => id)])) >= 0);
    if (sumOf(reasons) < 0 || !others.some((o) => o.realm !== c.realm)) return;
    const form = LEAGUE_NAMES.forms[hash2(c.id, this.all.length, 7331) % LEAGUE_NAMES.forms.length];
    const league: League = { id: this.all.length + 1, name: form.replace('{name}', c.name), head: c.id, towns: [], since: s.tick, ended: -1, chest: 0, given: 0, guard: 0, warded: 0, shunned: new Map(), traded: new Map() };
    this.all.push(league);
    for (const o of [c, ...others]) this.enter(league, o);
    s.effects.sound('accord', c.x, c.y);
    s.events.emit('league.founded', 3, { league: league.name, city: c.id, name: c.name, others: others.map(({ name }) => name).join(', '), count: league.towns.length, because: because(reasons) }, c.x, c.y);
  }

  private enter(league: League, c: City): void {
    league.towns.push(c.id);
    league.traded.delete(c.id);
    this.byTown.set(c.id, league);
  }

  private leave(league: League, town: number): void {
    league.towns.splice(league.towns.indexOf(town), 1);
    this.byTown.delete(town);
  }

  /** Dues, pay for the guards, help for whoever is in need; and who is no longer there. */
  private keep(s: Sim, league: League, yearly: boolean): void {
    for (const id of [...league.towns]) {
      const c = s.cities.get(id);
      if (!c || c.members.length === 0) this.leave(league, id);
      else if (this.trades(s, league, id)) league.traded.set(id, s.tick);
      else if (yearly && s.tick - (league.traded.get(id) ?? league.since) > LEAGUE.apart * TICKS_PER_YEAR) this.leave(league, id);
    }
    if (!league.towns.includes(league.head)) league.head = league.towns[0] ?? 0;
    if (league.towns.length < LEAGUE.least) {
      for (const id of [...league.towns]) this.leave(league, id);
      league.ended = s.tick;
      s.events.emit('league.ended', 1, { league: league.name });
      return;
    }
    if (yearly) {
      for (const id of league.towns) {
        const c = s.cities.get(id);
        if (!c) continue;
        const dues = c.coffer * LEAGUE.dues;
        c.coffer -= dues;
        league.chest += dues;
      }
      const pay = LEAGUE.guard * league.towns.length;
      league.guard = Math.min(1, league.chest / pay);
      league.chest -= pay * league.guard;
    }
    // Whoever starves or stands behind walls gets help first.
    for (const id of league.towns) {
      const c = s.cities.get(id);
      if (!c || league.chest < LEAGUE.spare || (!c.famine && !s.sieges.of(c.id))) continue;
      const sum = league.chest * LEAGUE.help;
      league.chest -= sum;
      league.given += sum;
      c.coffer += sum;
    }
  }

  /** Does a member still have a standing route to another one? */
  private trades(s: Sim, league: League, id: number): boolean {
    for (const route of s.trade.of(id)) if (league.towns.includes(route.a === id ? route.b : route.a)) return true;
    return false;
  }
}

/** Everything that speaks for and against joining, in points; `towns` = those who are in it, or would be. */
export function weighLeague(s: Sim, c: City, towns: readonly number[]): Array<Reason<UnionKey>> {
  let [routes, war] = [0, false];
  for (const route of s.trade.of(c.id)) if (towns.includes(route.a === c.id ? route.b : route.a)) routes++;
  for (const id of towns) if (s.diplomacy.relation(c.realm, s.cities.get(id)?.realm ?? 0) === RELATION.war) war = true;
  const k = s.kingdoms.get(c.realm);
  const st = s.states.of(c.realm);
  return [
    { key: 'caution' as const, points: LEAGUE.caution },
    { key: 'routes' as const, points: Math.min(3, routes) * LEAGUE.route },
    { key: 'merchants' as const, points: (st?.power[ESTATE.merchants] ?? 0) * LEAGUE.merchants },
    { key: 'crown' as const, points: k && st && k.capital !== c.id ? authorityOf(s, k, st) * LEAGUE.crown : 0 },
    { key: 'war' as const, points: war ? -30 : 0 },
  ].filter(({ points }) => Math.abs(points) >= 0.5);
}
