import { COMPANY, COMPANY_NAMES, LORE, TICKS_PER_YEAR } from '../engine/config';
import { hash2 } from '../engine/Rng';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import type { Family } from '../family/Families';

/** Merchants who put their coins together, share gains and losses, and keep houses in foreign towns. */
export interface Company {
  readonly id: number;
  readonly name: string;
  readonly city: number;
  readonly town: string;
  readonly since: number;
  ended: number;
  /** By number of the family: coins it put in. */
  readonly shares: Map<number, number>;
  /** What they began with, and what is in the chest now. */
  readonly founded: number;
  capital: number;
  /** Foreign towns with a trading house. */
  readonly posts: number[];
  /** Profit of the last year, everything that was ever paid out, and what was lost to robbers and closed gates. */
  profit: number;
  paid: number;
  lost: number;
}

const YEARLY = Math.round(TICKS_PER_YEAR / COMPANY.every);

export class Companies implements System {
  readonly id = 'companies';
  readonly every = COMPANY.every;
  readonly all: Company[] = [];
  private readonly byTown = new Map<number, Company>();

  init(): void {
    this.all.length = 0;
    this.byTown.clear();
  }

  of(town: number): Company | null {
    return this.byTown.size === 0 ? null : (this.byTown.get(town) ?? null);
  }

  /** How much more the traders of a town carry. */
  bag(town: number): number {
    return this.of(town) ? COMPANY.bag : 1;
  }

  /** Has the company of one town a house in the other one? Then its goods are never strange there. */
  housed(town: number, other: number): boolean {
    return this.of(town)?.posts.includes(other) ?? false;
  }

  tick(s: Sim): void {
    const turn = Math.floor(s.tick / this.every) % YEARLY;
    for (const one of this.all) if (one.ended < 0 && one.id % YEARLY === turn) this.year(s, one);
    for (const c of s.cities.list) if (c.id % YEARLY === turn && !this.byTown.has(c.id)) this.consider(s, c);
  }

  private consider(s: Sim, c: City): void {
    if (c.ages[LORE.economy] < COMPANY.era || c.held !== 0 || this.all.filter(({ ended }) => ended < 0).length >= COMPANY.most) return;
    let routes = 0;
    for (const route of s.trade.of(c.id)) if (route.halt === null) routes++;
    if (routes < COMPANY.routes) return;
    const rich = s.families.all.filter((f): f is Family => f !== null && f.ended < 0 && f.city === c.id && f.purse * COMPANY.share >= COMPANY.least).sort((a, b) => b.purse - a.purse || a.id - b.id);
    const [least, most] = COMPANY.holders;
    const holders = rich.slice(0, most);
    const capital = holders.reduce((sum, f) => sum + f.purse * COMPANY.share, 0);
    if (holders.length < least || capital < COMPANY.capital) return;
    const { forms, seas } = COMPANY_NAMES;
    const seed = hash2(c.id, this.all.length, 9151);
    const name = forms[seed % forms.length].replace('{name}', c.name).replace('{sea}', seas[(seed >>> 8) % seas.length]);
    const shares = new Map<number, number>();
    for (const f of holders) {
      const part = f.purse * COMPANY.share;
      f.purse -= part;
      shares.set(f.id, part);
    }
    const one: Company = { id: this.all.length + 1, name, city: c.id, town: c.name, since: s.tick, ended: -1, shares, founded: capital, capital, posts: [], profit: 0, paid: 0, lost: 0 };
    this.all.push(one);
    this.byTown.set(c.id, one);
    s.effects.sound('coin', c.x, c.y);
    s.events.emit('company.founded', 2, { company: name, city: c.id, name: c.name, count: holders.length, capital: Math.round(capital) }, c.x, c.y);
  }

  /** The books of a year: gains of the routes, losses on the way, a new house abroad, and what everybody gets. */
  private year(s: Sim, one: Company): void {
    const c = s.cities.get(one.city);
    if (!c || c.members.length === 0) return this.fold(s, one, 'gone');
    let [won, lost] = [0, 0];
    for (const route of s.trade.of(c.id)) {
      const other = route.a === c.id ? route.b : route.a;
      won += route.pace * COMPANY.profit * (1 + (one.posts.includes(other) ? COMPANY.post * 4 : 0));
      if (route.halt !== null) lost += COMPANY.halted;
      for (const tick of route.robbed) if (s.tick - tick < TICKS_PER_YEAR) lost += COMPANY.robbed;
    }
    for (let n = one.posts.length - 1; n >= 0; n--) if (!s.cities.get(one.posts[n])) one.posts.splice(n, 1);
    one.lost += lost;
    one.profit = won - lost;
    one.capital += one.profit;
    if (one.capital < one.founded * COMPANY.broke) return this.fold(s, one, 'broke');
    if (one.posts.length < COMPANY.posts && one.capital > one.founded + COMPANY.costs) {
      for (const route of s.trade.of(c.id)) {
        const other = s.cities.get(route.a === c.id ? route.b : route.a);
        if (!other || other.realm === c.realm || one.posts.includes(other.id)) continue;
        one.posts.push(other.id);
        one.capital -= COMPANY.costs;
        s.events.emit('company.post', 1, { company: one.name, city: other.id, name: other.name, home: c.name }, other.x, other.y);
        break;
      }
    }
    const spare = Math.max(0, one.capital - one.founded) * COMPANY.dividend;
    if (spare > 0) this.pay(s, one, spare);
  }

  /** Coins for everybody who holds a share; those of families that are gone fall to the others. */
  private pay(s: Sim, one: Company, sum: number): number {
    const holders = [...one.shares].flatMap(([id, part]) => {
      const f = s.families.get(id);
      return f && f.ended < 0 ? [{ f, part }] : [];
    });
    const all = holders.reduce((n, { part }) => n + part, 0);
    if (all <= 0) return 0;
    for (const { f, part } of holders) f.purse += (sum * part) / all;
    one.capital -= sum;
    one.paid += sum;
    return sum;
  }

  private fold(s: Sim, one: Company, why: 'gone' | 'broke'): void {
    if (one.capital > 0) this.pay(s, one, one.capital);
    one.ended = s.tick;
    this.byTown.delete(one.city);
    const c = s.cities.get(one.city);
    s.events.emit('company.ended', 2, { company: one.name, city: one.city, name: one.town, why, years: Math.floor((s.tick - one.since) / TICKS_PER_YEAR) }, c?.x, c?.y);
  }
}
