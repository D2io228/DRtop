import { CITY, COMMERCE, FOODS, GOOD, JOB, secondsToTicks, SKILL, STEP, TICKS_PER_SECOND, TICKS_PER_YEAR } from '../../engine/config';
import type { Sim } from '../../engine/Sim';
import { STATE } from '../../sim/Creatures';
import { WALK } from '../../sim/Kinds';
import { stay } from '../../sim/Travel';
import { STAND } from '../../world/Building';
import { appetite, doorX, doorY, radiusOf, storageFor, take, type City } from '../City';
import { bargain, bestDeal, dealWith } from '../Commerce';
import { travelTo, WAY, walkTo } from '../Walk';
import { bag, finish, type Trade } from './trade';
import { honorBody } from '../../folk/Deeds';
import { edgeIn } from '../../folk/Skill';

/** Stages of a journey, kept in `strokes`. */
export const TRIP = { pack: 0, away: 1, stall: 2 } as const;
const BARGAIN = secondsToTicks(COMMERCE.bargain);
const SNACK = secondsToTicks(CITY.table);
/** Tiles beyond the last houses from which somebody is under way. */
const OUTSIDE = 6;

/** Is this a trader or an envoy far from home, a ruler on the way to the throne, or a warrior on the march? Then they eat from the bag and sleep by the road. */
export function onRoad(s: Sim, i: number, city: City): boolean {
  const { pool } = s.animals;
  if (pool.raid[i] !== 0) return s.raids.marches(pool.raid[i]);
  if (pool.army[i] !== 0) return s.armies.away(pool.army[i]);
  if (pool.job[i] !== JOB.ruler && pool.errand[i] === 0 && (pool.task[i] !== JOB.trader || pool.step[i] === STEP.none)) return false;
  return Math.hypot(pool.x[i] - city.x, pool.y[i] - city.y) > radiusOf(city) + OUTSIDE;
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
    const deal = bestDeal(s, city);
    if (!deal) return false;
    pool.spot[i] = deal.city;
    return true;
  },
  labor(s, i, city) {
    const { pool } = s.animals;
    const other = s.cities.get(pool.spot[i]);
    if (!other) return home(s, i);
    switch (pool.strokes[i]) {
      case TRIP.pack:
        return pack(s, i, city, other);
      case TRIP.away: {
        const to = storageFor(other, pool.load[i] > 0 ? pool.carry[i] : GOOD.wood, pool.x[i], pool.y[i]);
        const way = travelTo(s, i, other, to ? doorX(s.world, to) : other.x, to ? doorY(s.world, to) : other.y + 0.8, 0.9, 1.1);
        if (way === WAY.blocked) return home(s, i);
        if (way === WAY.going) return;
        pool.strokes[i] = TRIP.stall;
        pool.until[i] = s.tick + BARGAIN;
        s.effects.burst('talk', pool.x[i], pool.y[i], 1, 1.1);
        return;
      }
      default: {
        if (s.tick < pool.until[i]) return;
        const back = bargain(s, city, other, pool.carry[i], pool.load[i], edgeIn(s, i, JOB.trader) * SKILL.haggle);
        honorBody(s, i, 'journey');
        pool.load[i] = 0;
        if (back) bag(s, i, back.good, back.amount);
        s.effects.sound('coin', pool.x[i], pool.y[i], 0.6);
        s.events.emit('trade.made', 0, { from: city.id, to: other.id }, pool.x[i], pool.y[i]);
        home(s, i);
      }
    }
  },
};

/** The way home begins, with or without a load. */
function home(s: Sim, i: number): void {
  const { pool } = s.animals;
  pool.strokes[i] = 0;
  if (pool.load[i] > 0) {
    pool.step[i] = STEP.haul;
    pool.tries[i] = 0;
    stay(s, i);
  } else finish(s, i);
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
  if (deal.good >= 0) bag(s, i, deal.good, take(city, deal.good, deal.amount));
  const years = (s.routes.between(s, city, other) * 2 * TICKS_PER_SECOND) / WALK[pool.species[i]] / TICKS_PER_YEAR;
  let need = years * appetite(city.race) * COMMERCE.ration - pool.rations[i];
  for (let g = 0; g < FOODS && need > 0; g++) {
    const got = take(city, g, need);
    pool.rations[i] += got;
    need -= got;
  }
  pool.strokes[i] = TRIP.away;
  pool.tries[i] = 0;
}
