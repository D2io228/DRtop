import { BULKY, CARAVAN, CITY, COMMERCE, GOOD, JOB, RAID, RIDING, ROAD, secondsToTicks, STEP, THINK_EVERY, VEHICLES } from '../engine/config';
import { radiusOf, store, type City } from '../civ/City';
import { wrong } from '../civ/Grudges';
import { worthOfLoad } from '../civ/Plunder';
import { MARCH, PART } from '../civ/Raids';
import { bagOf, type Room } from '../civ/Commerce';
import { finish, provide } from '../civ/trades/trade';
import type { Sim } from '../engine/Sim';
import { free } from '../faith/Persuasion';
import { spill } from '../physics/Remains';
import { STATE } from '../sim/Creatures';
import { MATURITY, WALK } from '../sim/Kinds';
import { go, idle, stay } from '../sim/Travel';
import { inField } from '../war/Army';
import { lineUp, newTrail, placeAt, slotOf, tread, TREK, type Caravan } from './Caravan';
import type { TradeRoute } from './Route';
import { HORSE, vehicleOf } from '../transport/Herd';

const LOADS = secondsToTicks(CARAVAN.loads);
const WAITS = secondsToTicks(CARAVAN.waits);
const FADES = Math.ceil(CARAVAN.fades / 50);
/** What one of the party is doing, kept in `strokes`; the first four are those of a trader on their own. */
export const TRIP = { pack: 0, away: 1, stall: 2, back: 3, load: 4, hand: 5 } as const;
/** Marks at the beginning of a way at which a caravan can join it. */
const JOIN = 16;
/** Seconds between two steps of somebody in the row, with a little to spare. */
const AHEAD = 0.6;
const place = { x: 0, y: 0 };
/** Work that can wait when a caravan leaves. */
const CALLED: ReadonlySet<number> = new Set([JOB.gatherer, JOB.woodcutter, JOB.miner]);

/** Everybody who travels on a standing land route: called together at the market, on the road behind their leader, robbed, or home again. */
export class Caravans {
  readonly list: Caravan[] = [];
  private count = 0;

  clear(): void {
    this.list.length = 0;
    this.count = 0;
  }

  /** What fits on all the animals a town can send along. */
  roomFor(c: City, route: TradeRoute): Room {
    const vehicle = vehicleOf(c, 2, route.fords === 0);
    return this.room(c, vehicle, this.most(c, vehicle));
  }

  /** What fits on the animals of one that is under way. */
  roomOf(c: City, { vehicle, beasts }: Caravan): Room {
    return this.room(c, vehicle, beasts);
  }

  private room(c: City, vehicle: number, n: number): Room {
    const { holds, bulk } = VEHICLES[vehicle];
    return { bag: bagOf(c) * (1 + holds * n), bulk };
  }

  /** The most animals of a kind that can go along. */
  private most(c: City, vehicle: number): number {
    const { horses, carts } = VEHICLES[vehicle];
    return Math.min(CARAVAN.size[1] - 2, horses > 0 ? Math.floor(c.stock[GOOD.horses]) : Infinity, carts > 0 ? Math.floor(c.stock[GOOD.carts]) : Infinity);
  }

  /** The caravan somebody travels with, or null. */
  of(s: Sim, i: number): Caravan | null {
    if (this.list.length === 0) return null;
    const handle = s.animals.pool.handle(i);
    return this.list.find((caravan) => caravan.stage !== TREK.over && (caravan.leader === handle || caravan.hands.includes(handle))) ?? null;
  }

  /** Is somebody on the road with a caravan right now? */
  travels(s: Sim, i: number): boolean {
    const caravan = this.of(s, i);
    return caravan !== null && (caravan.stage === TREK.away || caravan.stage === TREK.back);
  }

  /** A trader stands at the market with a load for a town they always trade with: animals are led out, and others come along. */
  form(s: Sim, i: number, c: City, o: City, route: TradeRoute): Caravan {
    const { pool } = s.animals;
    const vehicle = vehicleOf(c, 2, route.fords === 0);
    const { holds, bulk, horses, carts } = VEHICLES[vehicle];
    const beasts = Math.max(1, Math.min(this.most(c, vehicle), Math.ceil((pool.load[i] / (BULKY.has(pool.carry[i]) ? bulk : 1) / bagOf(c) - 1) / holds)));
    c.stock[GOOD.horses] -= beasts * horses;
    c.stock[GOOD.carts] -= beasts * carts;
    if (carts > 0) s.transport.carted++;
    const caravan: Caravan = {
      id: ++this.count, route: route.id, from: c.id, to: o.id, race: c.race, color: c.color, leader: pool.handle(i), hands: [], beasts, vehicle, stage: TREK.load, born: s.tick, since: s.tick,
      good: pool.load[i] > 0 ? pool.carry[i] : -1, amount: pool.load[i], purse: 0, at: 0, trail: newTrail(), head: 0, steps: 0, gone: 0, before: 0,
    };
    lineUp(s.world, caravan, pool.x[i], pool.y[i]);
    this.call(s, caravan, i, c, o);
    this.list.push(caravan);
    route.left[route.a === c.id ? 0 : 1] = s.tick;
    s.effects.sound('stow', pool.x[i], pool.y[i], 0.8, 1.1);
    return caravan;
  }

  /** Hands for the journey: other traders first, then whoever is between two pieces of work nearby. */
  private call(s: Sim, caravan: Caravan, leader: number, c: City, o: City): void {
    const { pool } = s.animals;
    const most = Math.min(CARAVAN.hands - 1, CARAVAN.size[1] - 1 - caravan.beasts);
    if (caravan.hands.length >= most || c.famine || c.members.length < CARAVAN.town) return;
    for (const own of [true, false]) {
      for (const i of c.members) {
        if (caravan.hands.length >= most) return;
        if (i === leader || (pool.job[i] === JOB.trader) !== own || pool.job[i] === JOB.ruler || pool.job[i] === JOB.soldier || pool.city[i] !== c.id || !this.fit(s, i) || Math.hypot(pool.x[i] - pool.x[leader], pool.y[i] - pool.y[leader]) > CARAVAN.calls) continue;
        caravan.hands.push(pool.handle(i));
        pool.task[i] = JOB.trader;
        pool.step[i] = STEP.labor;
        pool.strokes[i] = TRIP.hand;
        pool.spot[i] = o.id;
        pool.load[i] = 0;
        pool.barrenUntil[i] = 0;
        provide(s, i, c, s.routes.between(s, c, o) * COMMERCE.ration);
        stay(s, i);
      }
    }
  }

  /** Grown, awake, in good health, and with nothing in their hands. */
  private fit(s: Sim, i: number): boolean {
    const { pool } = s.animals;
    return pool.alive[i] === 1 && (pool.state[i] === STATE.wander || pool.state[i] === STATE.work) && pool.age[i] >= MATURITY[pool.species[i]] && pool.boat[i] === 0 && pool.ill[i] === 0 && pool.load[i] === 0
      && pool.health[i] > 0.7 && pool.hunger[i] < CITY.hungry && pool.energy[i] > 0.35 && pool.hero[i] === 0 && (pool.step[i] === STEP.none || CALLED.has(pool.task[i])) && free(s, i);
  }

  /** At the market: true when everything is tied down and the others are there. */
  loaded(s: Sim, i: number, caravan: Caravan): boolean {
    const { pool } = s.animals;
    const waited = s.tick - caravan.since;
    pool.state[i] = STATE.wander;
    if ((s.tick / THINK_EVERY + i) % 2 < 1 && waited < LOADS) {
      const n = Math.floor(waited / (THINK_EVERY * 2)) % Math.max(1, caravan.beasts);
      placeAt(caravan, slotOf(caravan, n, true), 1, place);
      s.effects.burst('dust', place.x, place.y, 0.35);
      s.effects.sound('stow', place.x, place.y, 0.4, 1.25);
    }
    if (waited < LOADS) {
      // Whoever has put down their work in the meantime may still come along.
      const [home, other] = [s.cities.get(caravan.from), s.cities.get(caravan.to)];
      if (home && other) this.call(s, caravan, i, home, other);
      return false;
    }
    if (waited < WAITS && this.behind(s, caravan) > CARAVAN.gap * 3) return false;
    return true;
  }

  enter(s: Sim, caravan: Caravan, stage: number, at = -1): void {
    caravan.stage = stage;
    caravan.since = s.tick;
    caravan.at = at;
  }

  /** Tiles between the place of a hand and where that hand is, of the last one who still counts. */
  private behind(s: Sim, caravan: Caravan): number {
    const { pool } = s.animals;
    let most = 0;
    for (let n = 0; n < caravan.hands.length; n++) {
      const j = pool.resolve(caravan.hands[n]);
      if (j < 0) continue;
      placeAt(caravan, slotOf(caravan, n, false), 1, place);
      const away = Math.hypot(pool.x[j] - place.x, pool.y[j] - place.y);
      if (away < CARAVAN.lost) most = Math.max(most, away);
    }
    return most;
  }

  /**
   * One thought of the leader on the road: from mark to mark along the way of the route. False =
   * the way is behind them, or cannot be walked; then they go on as anybody would.
   */
  lead(s: Sim, i: number, caravan: Caravan): boolean {
    const { pool } = s.animals;
    const route = s.trade.get(caravan.route);
    if (!route || caravan.at < 0 || route.way.length < 8) return false;
    // Nobody is left behind.
    if (this.behind(s, caravan) > CARAVAN.trails) {
      stay(s, i);
      pool.state[i] = STATE.wander;
      return true;
    }
    const { way } = route;
    const count = way.length / 2;
    const onward = (route.a === caravan.from) === (caravan.stage === TREK.away);
    const mark = (k: number): number => (onward ? k : count - 1 - k) * 2;
    // The market is not the plaza: they join the way where it passes, and do not walk back to its beginning.
    if (caravan.at === 0) for (let k = 1; k < JOIN && k < count; k++) if (Math.hypot(way[mark(k)] - pool.x[i], way[mark(k) + 1] - pool.y[i]) < Math.hypot(way[mark(caravan.at)] - pool.x[i], way[mark(caravan.at) + 1] - pool.y[i])) caravan.at = k;
    while (caravan.at < count && Math.hypot(way[mark(caravan.at)] - pool.x[i], way[mark(caravan.at) + 1] - pool.y[i]) < 4) caravan.at++;
    if (caravan.at >= count - 1) {
      caravan.at = -1;
      return false;
    }
    const m = mark(caravan.at);
    const d = Math.hypot(way[m] - pool.x[i], way[m + 1] - pool.y[i]);
    const pace = WALK[pool.species[i]] * this.pace(s, caravan, pool.x[i], pool.y[i]);
    if (go(s, i, way[m], way[m + 1], pace, 4 + (d * 2) / pace)) {
      pool.tries[i] = 0;
      return true;
    }
    if (++pool.tries[i] < 6) return true;
    pool.tries[i] = 0;
    caravan.at = -1;
    return false;
  }

  /** How fast they get on here, as a share of a walk: wheels like roads, and hate mud and snow. */
  private pace(s: Sim, { vehicle, beasts }: Caravan, x: number, y: number): number {
    if (beasts === 0) return CARAVAN.pace;
    const { pace, rough, soft } = VEHICLES[vehicle];
    const tile = s.world.at(x, y);
    const road = tile >= 0 && s.world.road[tile] !== ROAD.none;
    const deep = tile >= 0 && (s.world.mud[tile] !== 0 || s.world.drift[tile] > CARAVAN.snowed);
    return CARAVAN.pace * pace * (road ? 1 : rough) * (deep ? soft : 1);
  }

  /** One thought of somebody who walks along. */
  walk(s: Sim, i: number): void {
    const { pool } = s.animals;
    const caravan = this.of(s, i);
    if (!caravan) {
      pool.strokes[i] = 0;
      return finish(s, i);
    }
    pool.state[i] = STATE.wander;
    const n = caravan.hands.indexOf(pool.handle(i));
    const stands = caravan.gone === caravan.before;
    const walk = WALK[pool.species[i]] * this.pace(s, caravan, pool.x[i], pool.y[i]);
    // While they walk, everybody heads for where their place will be a thought later: so the row stays a row.
    const slot = slotOf(caravan, n, false);
    placeAt(caravan, stands ? slot : slot - Math.min(slot - 0.5, walk * AHEAD), 1, place);
    const d = Math.hypot(place.x - pool.x[i], place.y - pool.y[i]);
    if (d > CARAVAN.lost) {
      // Too far behind: home, or on alone.
      caravan.hands.splice(n, 1);
      pool.strokes[i] = 0;
      return finish(s, i);
    }
    if (d < (stands ? 0.5 : 0.15)) return stay(s, i);
    const pace = Math.min(walk * 1.35, Math.max(walk * 0.5, stands ? walk * 0.8 : d / AHEAD));
    if (!go(s, i, place.x, place.y, pace, 2 + (d * 2) / pace) && idle(s, i)) {
      const leader = pool.resolve(caravan.leader);
      if (leader >= 0) go(s, i, pool.x[leader], pool.y[leader], walk, 4);
    }
  }

  /** The caravan is back, or has fallen apart: the gold goes into the chest, everybody to their own work. */
  dissolve(s: Sim, caravan: Caravan, home: City | null): void {
    const { pool } = s.animals;
    if (home && caravan.purse > 0) store(home, GOOD.gold, caravan.purse);
    if (home) {
      const { horses, carts } = VEHICLES[caravan.vehicle];
      home.stock[GOOD.horses] += caravan.beasts * horses;
      home.stock[GOOD.carts] += caravan.beasts * carts * (1 - RIDING.wear);
    }
    caravan.purse = 0;
    for (const handle of caravan.hands) {
      const i = pool.resolve(handle);
      if (i < 0 || pool.task[i] !== JOB.trader || pool.strokes[i] !== TRIP.hand) continue;
      pool.strokes[i] = 0;
      finish(s, i);
    }
    this.enter(s, caravan, TREK.over);
  }

  tick(s: Sim): void {
    const { pool } = s.animals;
    for (let n = this.list.length - 1; n >= 0; n--) {
      const caravan = this.list[n];
      if (caravan.stage === TREK.over) {
        caravan.before = caravan.gone;
        if (s.tick - caravan.since > FADES) this.list.splice(n, 1);
        continue;
      }
      let i = pool.resolve(caravan.leader);
      if (i < 0 || pool.state[i] === STATE.dead || pool.step[i] === STEP.none || pool.task[i] !== JOB.trader || pool.strokes[i] === TRIP.pack) {
        i = this.heir(s, caravan);
        if (i < 0) {
          this.dissolve(s, caravan, null);
          continue;
        }
      }
      if (pool.state[i] !== STATE.held) tread(s.world, caravan, pool.x[i], pool.y[i]);
      if ((s.tick + caravan.id) % THINK_EVERY === 0 && (caravan.stage === TREK.away || caravan.stage === TREK.back)) this.watch(s, caravan, i);
    }
  }

  /** The leader is dead or was called away: the next one takes the reins, with everything that is in the packs. */
  private heir(s: Sim, caravan: Caravan): number {
    const { pool } = s.animals;
    if (caravan.stage === TREK.load) return -1;
    while (caravan.hands.length > 0) {
      const handle = caravan.hands.shift() ?? 0;
      const i = pool.resolve(handle);
      if (i < 0 || pool.state[i] === STATE.dead || pool.strokes[i] !== TRIP.hand) continue;
      caravan.leader = handle;
      pool.strokes[i] = caravan.stage === TREK.back ? TRIP.back : TRIP.away;
      pool.carry[i] = Math.max(0, caravan.good);
      pool.load[i] = caravan.amount;
      pool.tries[i] = 0;
      return i;
    }
    return -1;
  }

  /** Is there anybody on the road who takes what is not theirs? */
  private watch(s: Sim, caravan: Caravan, i: number): void {
    const { pool } = s.animals;
    const home = s.cities.get(caravan.from);
    if (!home || (caravan.amount <= 0 && caravan.purse <= 0)) return;
    if (Math.hypot(pool.x[i] - home.x, pool.y[i] - home.y) < radiusOf(home)) return;
    for (const raid of s.raids.list) {
      const own = s.cities.get(raid.from);
      if ((raid.stage !== MARCH.out && raid.stage !== MARCH.home) || !own || own.realm === home.realm || s.diplomacy.friends(own.realm, home.realm)) continue;
      const robber = this.nearest(s, i, CARAVAN.seen, (j) => pool.raid[j] === raid.id && pool.load[j] === 0 && pool.health[j] >= RAID.hurt);
      if (robber < 0 || s.leagues.wards(s, home.id)) continue;
      const worth = this.rob(s, caravan, i, robber);
      pool.strokes[robber] = PART.back;
      raid.loot += worth;
      raid.took = true;
      wrong(s, s.kingdoms.get(home.realm), s.kingdoms.get(own.realm), 'raid');
      return this.tell(s, caravan, own.name, own.id, worth, i);
    }
    for (const army of s.armies.list) {
      if (!inField(army) || !s.wars.between(army.kingdom, home.realm) || Math.hypot(army.x - pool.x[i], army.y - pool.y[i]) > CARAVAN.army + 6) continue;
      const robber = this.nearest(s, i, CARAVAN.army, (j) => pool.army[j] === army.id && pool.load[j] === 0);
      if (robber < 0) continue;
      return this.tell(s, caravan, army.name, 0, this.rob(s, caravan, i, robber), i);
    }
  }

  private nearest(s: Sim, i: number, reach: number, fits: (j: number) => boolean): number {
    const { pool } = s.animals;
    let best = -1;
    let least = reach;
    for (let j = 0; j < pool.count; j++) {
      if (pool.alive[j] === 0 || pool.state[j] === STATE.dead || (pool.raid[j] === 0 && pool.army[j] === 0) || !fits(j)) continue;
      const d = Math.hypot(pool.x[j] - pool.x[i], pool.y[j] - pool.y[i]);
      if (d >= least) continue;
      least = d;
      best = j;
    }
    return best;
  }

  /** Everything changes hands, the animals too. Returns what it was worth. */
  private rob(s: Sim, caravan: Caravan, i: number, robber: number): number {
    const { pool } = s.animals;
    const { good, amount, purse } = caravan;
    const [x, y] = [pool.x[i], pool.y[i]];
    // Gold is what they look for first.
    const goods = good >= 0 ? worthOfLoad(good, amount) : 0;
    const gold = worthOfLoad(GOOD.gold, purse);
    pool.carry[robber] = gold > goods ? GOOD.gold : Math.max(0, good);
    // What they cannot carry in their haste stays on the road.
    const left = gold > goods ? amount : amount * CARAVAN.spilled;
    pool.load[robber] = gold > goods ? purse : amount - left;
    spill(s, x, y, s.cities.get(caravan.from)?.name ?? '', good, left);
    pool.load[i] = 0;
    // The horses go with whoever has the reins; one tears itself loose.
    if (VEHICLES[caravan.vehicle].horses > 0 && caravan.beasts > 0) s.animals.spawn(s, HORSE, x, y);
    caravan.amount = caravan.purse = caravan.beasts = 0;
    caravan.good = -1;
    pool.strokes[i] = TRIP.back;
    pool.tries[i] = 0;
    this.enter(s, caravan, TREK.back);
    s.effects.burst('dust', x, y, 1.4);
    s.effects.burst('sweat', x, y, 1, 0.9);
    s.effects.sound('clash', x, y, 0.8);
    s.trade.get(caravan.route)?.robbed.push(s.tick);
    return goods + gold;
  }

  private tell(s: Sim, caravan: Caravan, by: string, byId: number, worth: number, i: number): void {
    const { pool } = s.animals;
    const [from, to] = [s.cities.get(caravan.from), s.cities.get(caravan.to)];
    s.events.emit('caravan.robbed', 1, { route: caravan.route, from: from?.name ?? '', fromId: caravan.from, to: to?.name ?? '', toId: caravan.to, by, byId, worth: Math.round(worth) }, pool.x[i], pool.y[i]);
  }
}
