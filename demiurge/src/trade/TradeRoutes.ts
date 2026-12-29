import { BOAT, COMMERCE, GOOD, LESSON, RELATION, secondsToTicks, TICKS_PER_YEAR, TRADE_BRINGS, TRADE_GAIN, TRADE_ROUTE, yearsToTicks } from '../engine/config';
import { store, type City } from '../civ/City';
import { atOdds } from '../civ/Grudges';
import { learn, witOf } from '../civ/Knowledge';
import { worthOfLoad } from '../civ/Plunder';
import { barred, deals, type Carrier } from '../civ/Commerce';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { sumOf } from '../realm/Opinions';
import { AFLOAT } from '../sea/Fleet';
import { Caravans } from './Caravans';
import { haltOf, harborOf, survey } from './Survey';
import { ageOf, closeBooks, fordsOf, gainOf, newRoute, richFrom, worthOf, type EndKey, type TradeRoute } from './Route';
import { Merchants } from './Merchants';
import { whisper } from './Whispers';

const LOOK = secondsToTicks(TRADE_ROUTE.look);
const FORGETS = yearsToTicks(TRADE_ROUTE.opens.forgets);
const IDLE = yearsToTicks(TRADE_ROUTE.idle);
const SHUT = yearsToTicks(TRADE_ROUTE.shut);
const REST = yearsToTicks(TRADE_ROUTE.rest);
const COIN = COMMERCE.price[GOOD.gold];

/** Two towns, or two kingdoms, as one number. */
const keyOf = (a: number, b: number): number => (a < b ? a * 65536 + b : b * 65536 + a);

export interface Load {
  readonly good: number;
  readonly amount: number;
}

/**
 * Standing trade routes. Two towns that have dealt with each other often enough begin to count on it:
 * caravans or ships leave regularly, both earn more than the goods are worth, and ideas, prayers and
 * sicknesses travel along. What a single trader does is decided in `civ/Commerce`.
 */
export class TradeRoutes implements System {
  readonly id = 'trade';
  readonly every = 1;
  /** Oldest first. */
  readonly list: TradeRoute[] = [];
  readonly caravans = new Caravans();
  readonly merchants = new Merchants();
  /** Routes opened and closed since the beginning. */
  opened = 0;
  closed = 0;
  /** Changes whenever a route is opened or closed. */
  version = 0;
  private readonly byPair = new Map<number, TradeRoute>();
  /** Ticks of the journeys between two towns that have no route yet. */
  private readonly ties = new Map<number, number[]>();
  /** What two kingdoms owe to the routes between them, in points. */
  private readonly bonds = new Map<number, number>();
  /** Pairs whose route has just ended, and until when nobody opens it again. */
  private readonly cold = new Map<number, number>();

  init(): void {
    this.list.length = 0;
    this.byPair.clear();
    this.ties.clear();
    this.bonds.clear();
    this.cold.clear();
    this.caravans.clear();
    this.merchants.clear();
    this.opened = this.closed = 0;
    this.version++;
  }

  tick(s: Sim): void {
    this.caravans.tick(s);
    this.merchants.tick(s);
    for (let n = this.list.length - 1; n >= 0; n--) if ((s.tick + this.list[n].id * 7) % LOOK === 0) this.look(s, this.list[n]);
    if (s.tick % LOOK === 0) this.reckon(s);
  }

  get(id: number): TradeRoute | null {
    return this.list.find((route) => route.id === id) ?? null;
  }

  between(a: number, b: number): TradeRoute | null {
    return this.byPair.get(keyOf(a, b)) ?? null;
  }

  *of(city: number): Generator<TradeRoute> {
    for (const route of this.list) if (route.a === city || route.b === city) yield route;
  }

  /** Points of opinion two kingdoms owe to the routes between them. */
  bond(a: number, b: number): number {
    return this.bonds.size === 0 ? 0 : (this.bonds.get(keyOf(a, b)) ?? 0);
  }

  /** Traders a town needs for its routes and its ships, beyond those it has anyway. */
  hands(s: Sim, c: City): number {
    let n = s.boats.countOf(c.id, BOAT.trader, true) > 0 ? 1 : 0;
    if (this.list.length > 0) for (const route of this.of(c.id)) if (route.halt === null) n++;
    return n;
  }

  /** Is it time for the next caravan, or ship, from this town? */
  due(s: Sim, route: TradeRoute, from: number): boolean {
    return route.halt === null && s.tick - route.left[route.a === from ? 0 : 1] >= yearsToTicks(TRADE_ROUTE.every[route.sea ? 'sea' : 'land']);
  }

  /** How a caravan would travel from one town to another right now; null = there is none. */
  caravan(s: Sim, c: City, o: City): Carrier | null {
    const route = this.list.length === 0 ? null : this.between(c.id, o.id);
    if (!route || route.sea || !this.due(s, route, c.id)) return null;
    return { ...this.caravans.roomFor(c, route), toll: s.routes.between(s, c, o) * COMMERCE.perTile, keen: true, habit: this.habit(s, route, c, o) };
  }

  /** What draws a trader to a partner of old, in points of worth. */
  habit(s: Sim, route: TradeRoute, c: City, o: City): number {
    return TRADE_ROUTE.habit + sumOf(gainOf(s, route, c, o)) * COIN;
  }

  /** What draws a trader back to a town where somebody has been, in points of worth. */
  known(s: Sim, c: City, o: City): number {
    const ticks = this.ties.get(keyOf(c.id, o.id));
    return ticks && s.tick - ticks[ticks.length - 1] < FORGETS ? TRADE_ROUTE.known : 0;
  }

  /**
   * Somebody from `c` has dealt with `o`. Writes it down, opens a route when it has become a habit,
   * and gives what a standing route gives: gold, knowledge, and words of faith. Returns the gold
   * that goes home with them.
   */
  journey(s: Sim, i: number, c: City, o: City, out: Load | null, back: Load | null, sea: boolean): number {
    const route = this.between(c.id, o.id) ?? this.habitually(s, c, o, sea);
    if (!route || route.sea !== sea) return 0;
    const [there, home] = route.a === c.id ? [route.there, route.back] : [route.back, route.there];
    let worth = 0;
    for (const [flow, load] of [[there, out], [home, back]] as const) {
      if (!load || load.amount <= 0) continue;
      flow.now[load.good] += load.amount;
      worth += worthOfLoad(load.good, load.amount);
    }
    route.now += worth;
    route.trips++;
    route.last = s.tick;
    this.teach(s, route, c, o);
    route.souls += whisper(s, i, c, o);
    const gain = sumOf(gainOf(s, route, c, o)) * Math.max(TRADE_GAIN.least, Math.min(1, worth / TRADE_GAIN.full));
    const earns = (t: City): number => gain * Math.max(0, 1 - t.stock[GOOD.gold] / richFrom(t));
    const [ours, theirs] = [earns(c), earns(o)];
    store(o, GOOD.gold, theirs);
    route.gold += ours + theirs;
    return ours;
  }

  /** A sickness has come with the goods. */
  sicken(s: Sim, c: City, o: City): void {
    const route = this.between(c.id, o.id);
    const plague = s.plagues.get(c.plague || o.plague);
    if (route && plague && !route.ills.some((ill) => ill.plague === plague.id)) route.ills.push({ plague: plague.id, name: plague.name, tick: s.tick });
  }

  /** Has this journey made a habit of it? Then the route is opened. */
  private habitually(s: Sim, c: City, o: City, sea: boolean): TradeRoute | null {
    const key = keyOf(c.id, o.id);
    const ticks = (this.ties.get(key) ?? []).filter((tick) => s.tick - tick < FORGETS);
    ticks.push(s.tick);
    this.ties.set(key, ticks);
    if (ticks.length < TRADE_ROUTE.opens[sea ? 'sea' : 'land'] || !this.hasRoom(c) || !this.hasRoom(o) || (this.cold.get(key) ?? 0) > s.tick) return null;
    this.ties.delete(key);
    return this.open(s, c, o, sea);
  }

  /** Nobody can look after more than a few partners. */
  private hasRoom(c: City): boolean {
    const { base, per, top } = TRADE_ROUTE.most;
    let n = 0;
    for (const _ of this.of(c.id)) n++;
    return n < Math.min(top, base + Math.floor(c.members.length / per));
  }

  open(s: Sim, c: City, o: City, sea: boolean): TradeRoute | null {
    const [a, b] = c.id < o.id ? [c, o] : [o, c];
    const route = newRoute(++this.opened, a, b, sea, s.tick);
    if (!survey(s, route, a, b)) {
      this.opened--;
      return null;
    }
    const kin = a.realm === b.realm;
    // The first one that ties two kingdoms together, or the first of a kingdom over the sea.
    const first = !kin && !this.list.some((r) => {
      const [x, y] = [s.cities.get(r.a)?.realm, s.cities.get(r.b)?.realm];
      return (x === a.realm && y === b.realm) || (x === b.realm && y === a.realm);
    });
    this.list.push(route);
    this.byPair.set(keyOf(a.id, b.id), route);
    this.version++;
    s.events.emit('route.opened', sea && first ? 2 : 1, { route: route.id, from: c.name, fromId: c.id, to: o.name, toId: o.id, sea: sea ? 1 : 0, kin: kin ? 1 : 0, first: first ? 1 : 0 }, (a.x + b.x) / 2, (a.y + b.y) / 2);
    return route;
  }

  /** Nobody travels here any more. */
  close(s: Sim, route: TradeRoute, why: EndKey): void {
    const n = this.list.indexOf(route);
    if (n < 0) return;
    this.list.splice(n, 1);
    this.byPair.delete(keyOf(route.a, route.b));
    this.cold.set(keyOf(route.a, route.b), s.tick + REST);
    this.closed++;
    this.version++;
    const [a, b] = [s.cities.get(route.a), s.cities.get(route.b)];
    const years = Math.floor(ageOf(route, s.tick));
    const mid = a && b ? [(a.x + b.x) / 2, (a.y + b.y) / 2] : [(a ?? b)?.x ?? -1, (a ?? b)?.y ?? -1];
    s.events.emit('route.closed', years >= TRADE_ROUTE.tale[1] ? 2 : 1, {
      route: route.id, from: a?.name ?? route.names[0], fromId: route.a, to: b?.name ?? route.names[1], toId: route.b, sea: route.sea ? 1 : 0, kin: a && b && a.realm === b.realm ? 1 : 0, why, gone: a && a.members.length > 0 ? route.names[1] : route.names[0], years, worth: Math.round(worthOf(route)),
    }, mid[0], mid[1]);
  }

  /** Is everything as it should be? */
  private look(s: Sim, route: TradeRoute): void {
    if (s.tick - route.since >= (route.years + 1) * TICKS_PER_YEAR) closeBooks(route);
    const [a, b] = [s.cities.get(route.a), s.cities.get(route.b)];
    if (!a || !b || a.members.length === 0 || b.members.length === 0) return this.close(s, route, 'gone');
    if (s.diplomacy.relation(a.realm, b.realm) === RELATION.war) return this.close(s, route, 'war');
    if (atOdds(s, a.realm, b.realm)) return this.close(s, route, 'grudge');
    if (!deals(s, a.realm, b.realm) || barred(s, a, b)) return this.close(s, route, 'embargo');
    while (route.robbed.length > 0 && s.tick - route.robbed[0] > yearsToTicks(TRADE_ROUTE.robbed.years)) route.robbed.shift();
    if (route.robbed.length >= TRADE_ROUTE.robbed.times) return this.close(s, route, 'robbed');
    const halt = haltOf(s, route, a, b);
    if (halt !== route.halt) {
      if (route.halt === null || halt === null) route.haltedAt = s.tick;
      route.halt = halt;
    }
    if (halt !== null) return s.tick - route.haltedAt > SHUT ? this.close(s, route, halt) : undefined;
    if (s.tick - Math.max(route.last, route.left[0], route.left[1]) > IDLE) return this.close(s, route, route.sea && !(harborOf(s, a) && harborOf(s, b)) ? 'harbor' : 'idle');
    if (!route.sea) {
      const fords = fordsOf(s, route.way);
      // A bridge is gone: is there another one?
      if (fords > route.fords) route.surveyed = -Infinity;
      route.fords = fords;
    }
    if (!survey(s, route, a, b)) this.close(s, route, 'way');
  }

  /** Adds up what every pair of kingdoms owes to its routes. */
  private reckon(s: Sim): void {
    this.bonds.clear();
    const { route: each, year, years, most } = TRADE_BRINGS.opinion;
    for (const route of this.list) {
      const [a, b] = [s.cities.get(route.a)?.realm ?? 0, s.cities.get(route.b)?.realm ?? 0];
      if (a === b || route.halt !== null) continue;
      const key = keyOf(a, b);
      this.bonds.set(key, Math.min(most, (this.bonds.get(key) ?? 0) + each + Math.min(years, ageOf(route, s.tick)) * year));
    }
    for (const [key, until] of this.cold) if (s.tick >= until) this.cold.delete(key);
    if (s.tick % (LOOK * 60) === 0) for (const [key, ticks] of this.ties) if (s.tick - ticks[ticks.length - 1] >= FORGETS) this.ties.delete(key);
  }

  /** People who meet again and again tell each other more. Whoever is behind learns most. */
  private teach(s: Sim, route: TradeRoute, c: City, o: City): void {
    if (c.realm === o.realm) return;
    const [here, there] = [s.kingdoms.get(c.realm), s.kingdoms.get(o.realm)];
    if (!here || !there) return;
    for (const [k, other] of [[here, there], [there, here]]) {
      const lesson = (TRADE_BRINGS.lesson + TRADE_BRINGS.ahead * Math.max(0, other.era - k.era)) * witOf(k);
      learn(s, k, LESSON.trade, lesson);
      route.lessons += lesson;
    }
  }

  /** Everything that is traded on standing routes in a year, on foot and by ship, and the ships that do it. */
  totals(s: Sim): { land: number; sea: number; landWorth: number; seaWorth: number; ships: number } {
    const { alive, kind, state, count } = s.boats.fleet;
    const sum = { land: 0, sea: 0, landWorth: 0, seaWorth: 0, ships: 0 };
    for (let b = 0; b < count; b++) if (alive[b] === 1 && kind[b] === BOAT.trader && state[b] > AFLOAT.launch && state[b] !== AFLOAT.sink) sum.ships++;
    for (const route of this.list) {
      sum[route.sea ? 'sea' : 'land']++;
      sum[route.sea ? 'seaWorth' : 'landWorth'] += worthOf(route);
    }
    return sum;
  }
}
