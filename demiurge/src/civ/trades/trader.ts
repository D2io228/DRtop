import { CITY, COMMERCE, GOOD, JOB, secondsToTicks, STEP } from '../../engine/config';
import type { Sim } from '../../engine/Sim';
import { STATE } from '../../sim/Creatures';
import { stay } from '../../sim/Travel';
import { STAND } from '../../world/Building';
import { tendBoat } from '../../sea/Shipyard';
import { harborCall, slipCall } from '../../trade/Merchants';
import { TREK } from '../../trade/Caravan';
import { TRIP } from '../../trade/Caravans';
import { haggle } from '../../trade/Stall';
import { doorX, doorY, radiusOf, storageFor, store, take, type City } from '../City';
import { bestDeal, dealWith } from '../Commerce';
import { travelTo, WAY, walkTo } from '../Walk';
import { bag, finish, provide, type Trade } from './trade';
import { turnedAway } from '../../plague/Quarantine';
import { toll } from '../../politics/Treasury';
import { costOfGood } from '../../economy/Market';

const BARGAIN = secondsToTicks(COMMERCE.bargain);
const SNACK = secondsToTicks(CITY.table);
/** Tiles beyond the last houses from which somebody is under way. */
const OUTSIDE = 6;

/** Is this a trader, a missionary or an envoy far from home, a ruler on the way to the throne, or a warrior on the march? Then they eat from the bag and sleep by the road. */
export function onRoad(s: Sim, i: number, city: City): boolean {
  const { pool } = s.animals;
  if (pool.raid[i] !== 0) return s.raids.marches(pool.raid[i]);
  if (pool.army[i] !== 0) return s.armies.away(pool.army[i]);
  if (pool.job[i] !== JOB.ruler && pool.errand[i] === 0 && ((pool.task[i] !== JOB.trader && pool.task[i] !== JOB.priest) || pool.step[i] === STEP.none)) return false;
  // A caravan has tents and pots with it: nobody turns back for a bed once it has left.
  const near = pool.task[i] === JOB.trader && s.trade.caravans.travels(s, i) ? OUTSIDE : radiusOf(city) + OUTSIDE;
  return Math.hypot(pool.x[i] - city.x, pool.y[i] - city.y) > near;
}

/** A rest by the wayside. */
export function snack(s: Sim, i: number): void {
  const { pool } = s.animals;
  if (pool.state[i] !== STATE.dine) {
    stay(s, i);
    pool.state[i] = STATE.dine;
    pool.until[i] = s.tick + SNACK;
    return;
  }
  if (s.tick < pool.until[i]) return;
  const meal = Math.min(pool.rations[i], pool.hunger[i] / CITY.meal);
  pool.rations[i] -= meal;
  pool.hunger[i] = Math.max(0, pool.hunger[i] - meal * CITY.meal);
  pool.state[i] = STATE.wander;
}

/** Packs what another city needs, walks there, and brings back what is missing at home. */
export const trader: Trade = {
  begin(s, i, city) {
    const { pool } = s.animals;
    const market = s.world.buildings[pool.work[i]];
    if (!market || market.stand !== STAND.whole) return false;
    pool.strokes[i] = TRIP.pack;
    // A ship that waits for its merchant goes first.
    if (harborCall(s, i, city)) return true;
    const deal = bestDeal(s, city);
    if (!deal) return slipCall(s, i, city);
    pool.spot[i] = deal.city;
    return true;
  },
  labor(s, i, city) {
    const { pool } = s.animals;
    if (pool.spot[i] < 0) return tendBoat(s, i, city);
    const { caravans } = s.trade;
    if (pool.strokes[i] === TRIP.hand) return caravans.walk(s, i);
    if (pool.strokes[i] === TRIP.back) return goBack(s, i, city);
    const other = s.cities.get(pool.spot[i]);
    if (!other) return home(s, i);
    switch (pool.strokes[i]) {
      case TRIP.pack:
        return pack(s, i, city, other);
      case TRIP.load: {
        const caravan = caravans.of(s, i);
        if (caravan && !caravans.loaded(s, i, caravan)) return;
        if (caravan) caravans.enter(s, caravan, TREK.away, 0);
        pool.strokes[i] = TRIP.away;
        return;
      }
      case TRIP.away: {
        if (turnedAway(s, i, other)) return refused(s, i);
        const caravan = caravans.of(s, i);
        if (caravan && caravans.lead(s, i, caravan)) return;
        const to = storageFor(other, pool.load[i] > 0 ? pool.carry[i] : GOOD.wood, pool.x[i], pool.y[i]);
        const way = travelTo(s, i, other, to ? doorX(s.world, to) : other.x, to ? doorY(s.world, to) : other.y + 0.8, 0.9, 1.1);
        if (way === WAY.blocked) return home(s, i);
        if (way === WAY.going) return;
        pool.strokes[i] = TRIP.stall;
        if (caravan) caravans.enter(s, caravan, TREK.stall);
        pool.until[i] = s.tick + BARGAIN;
        s.effects.burst('talk', pool.x[i], pool.y[i], 1, 1.1);
        return;
      }
      default: {
        if (s.tick < pool.until[i]) return;
        const caravan = caravans.of(s, i);
        const { back, gold } = haggle(s, i, city, other, pool.carry[i], pool.load[i], caravan ? caravans.roomOf(city, caravan) : undefined, caravan !== null);
        toll(s, city, gold * COMMERCE.price[GOOD.gold] + (back ? back.amount * costOfGood(city, back.good) : 0));
        pool.load[i] = 0;
        if (back) bag(s, i, back.good, back.amount);
        if (caravan) {
          caravan.good = back?.good ?? -1;
          caravan.amount = back?.amount ?? 0;
          caravan.purse += gold;
        } else store(city, GOOD.gold, gold);
        home(s, i);
      }
    }
  },
};

/** The gates are locked: nobody wants what comes from there now. */
function refused(s: Sim, i: number): void {
  const { pool } = s.animals;
  s.effects.burst('talk', pool.x[i], pool.y[i], 1, 1.1);
  s.events.emit('trader.refused', 0, { city: pool.spot[i] }, pool.x[i], pool.y[i]);
  home(s, i);
}

/** The way home begins, with or without a load. */
function home(s: Sim, i: number): void {
  const { pool } = s.animals;
  const caravan = s.trade.caravans.of(s, i);
  if (caravan) s.trade.caravans.enter(s, caravan, TREK.back, 0);
  pool.strokes[i] = TRIP.back;
  pool.tries[i] = 0;
  stay(s, i);
}

/** Around every lake, and to the store at home. A caravan goes back the way it came, all together. */
function goBack(s: Sim, i: number, city: City): void {
  const { pool } = s.animals;
  const { caravans } = s.trade;
  const caravan = caravans.of(s, i);
  if (!caravan && pool.load[i] <= 0) return arrive(s, i);
  if (caravan && caravans.lead(s, i, caravan)) return;
  const to = storageFor(city, pool.load[i] > 0 ? pool.carry[i] : GOOD.wood, pool.x[i], pool.y[i]);
  if (travelTo(s, i, city, to ? doorX(s.world, to) : city.x, to ? doorY(s.world, to) : city.y + 0.8, 0.9) === WAY.going) return;
  if (caravan) caravans.dissolve(s, caravan, city);
  arrive(s, i);
}

/** Whatever was brought goes into the store. */
function arrive(s: Sim, i: number): void {
  const { pool } = s.animals;
  pool.strokes[i] = 0;
  if (pool.load[i] <= 0) return finish(s, i);
  pool.step[i] = STEP.haul;
  pool.tries[i] = 0;
  stay(s, i);
}

function pack(s: Sim, i: number, city: City, other: City): void {
  const { pool } = s.animals;
  const market = s.world.buildings[pool.work[i]];
  if (!market || market.city !== city.id) return finish(s, i);
  const way = walkTo(s, i, doorX(s.world, market), doorY(s.world, market), 0.7);
  if (way === WAY.blocked) return finish(s, i);
  if (way === WAY.going) return;
  // Things may have changed since the plan was made.
  const deal = dealWith(s, city, other);
  if (!deal) return finish(s, i);
  const route = s.trade.caravan(s, city, other) ? s.trade.between(city.id, other.id) : null;
  if (deal.good >= 0) bag(s, i, deal.good, take(city, deal.good, deal.amount));
  provide(s, i, city, s.routes.between(s, city, other) * COMMERCE.ration);
  if (route) s.trade.caravans.form(s, i, city, other, route);
  pool.strokes[i] = route ? TRIP.load : TRIP.away;
  pool.tries[i] = 0;
}
