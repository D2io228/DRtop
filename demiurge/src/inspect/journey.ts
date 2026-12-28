import { BOAT_HARM, GOODS, JOB } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { AFLOAT, ORDER } from '../sea/Fleet';
import { threatAt } from '../sea/Harm';
import { TREK } from '../trade/Caravan';
import { TRIP } from '../trade/Caravans';
import { LEG } from '../trade/Merchants';

const goodName = (good: number): string => t(`good.${GOODS[good].key}`).toLowerCase();

/** Where somebody who travels with a caravan stands. */
function inTrain(s: Sim, i: number): string | null {
  const { pool } = s.animals;
  const caravan = s.trade.caravans.of(s, i);
  if (!caravan) return null;
  const [home, other] = [s.cities.get(caravan.from)?.name ?? '', s.cities.get(caravan.to)?.name ?? ''];
  const leads = pool.resolve(caravan.leader) === i;
  switch (caravan.stage) {
    case TREK.load:
      return t(leads ? 'mind.caravan.load' : 'mind.caravan.join', { city: other });
    case TREK.away:
      return caravan.good < 0 ? t('mind.caravan.bare', { city: other }) : t(leads ? 'mind.caravan.lead' : 'mind.caravan.walk', { city: other, good: goodName(caravan.good) });
    case TREK.stall:
      return t(leads ? 'mind.work.trader.stall' : 'mind.caravan.stall', { city: other });
    default:
      return caravan.beasts === 0 ? t('mind.caravan.robbed', { city: home }) : caravan.good < 0 ? t('mind.caravan.light', { city: home }) : t('mind.caravan.home', { city: home, good: goodName(caravan.good) });
  }
}

/** Where a trader stands on a journey. */
export function journey(s: Sim, i: number): string {
  const { pool } = s.animals;
  const train = inTrain(s, i);
  if (train !== null) return train;
  const other = s.cities.get(pool.spot[i]);
  if (!other) return t('mind.work.none');
  const { name } = other;
  if (pool.strokes[i] === TRIP.pack) return t('mind.work.trader.pack', { city: name });
  if (pool.strokes[i] === TRIP.stall) return t('mind.work.trader.stall', { city: name });
  if (pool.strokes[i] === TRIP.back) return t(pool.load[i] > 0 ? 'mind.trader.home' : 'mind.trader.home.bare', { city: name });
  if (pool.load[i] === 0) return t('mind.work.trader.bare', { city: name });
  return t('mind.work.trader', { city: name, n: Math.round(Math.hypot(other.x - pool.x[i], other.y - pool.y[i])) });
}

/** What a trade ship is doing, and why; null for what every boat does. */
export function voyageDoing(s: Sim, b: number): { value: string; why: string } | null {
  const { fleet } = s.boats;
  const voyage = s.trade.merchants.of(s, b);
  const rough = threatAt(s, fleet.x[b], fleet.y[b]) > BOAT_HARM.rough;
  if ((fleet.state[b] === AFLOAT.moored || fleet.state[b] === AFLOAT.boarding) && rough) return { value: t('boat.doing.moored'), why: t('boat.moored.storm') };
  if (fleet.state[b] === AFLOAT.moored) return { value: t('boat.doing.moored'), why: t(s.trade.merchants.hasOffer(fleet.city[b]) ? 'ship.moored.crew' : 'ship.moored.idle') };
  if (!voyage) return null;
  const words = { city: voyage.name, good: goodName(voyage.good), n: Math.round(voyage.amount) };
  const bare = voyage.amount < 1;
  if (fleet.state[b] === AFLOAT.boarding) return { value: t('ship.loads'), why: t(bare ? 'ship.loads.bare' : 'ship.loads.why', words) };
  if (fleet.order[b] === ORDER.home) return { value: t('boat.doing.home'), why: t(voyage.leg < LEG.stow ? 'ship.home.turned' : bare ? 'ship.home.bare' : 'ship.home.why', words) };
  if (fleet.state[b] === AFLOAT.sail) return { value: t('ship.out'), why: t(bare ? 'ship.out.bare' : 'ship.out.why', words) };
  if (fleet.state[b] !== AFLOAT.work) return null;
  return { value: t('ship.trades'), why: t(voyage.leg === LEG.unload ? 'ship.unload' : voyage.leg === LEG.haggle ? 'ship.haggle' : rough ? 'ship.stow.storm' : 'ship.stow', words) };
}

/** What somebody on a trade ship thinks. */
export function shipmateThought(s: Sim, i: number, b: number): string | null {
  const { fleet } = s.boats;
  const voyage = s.trade.merchants.of(s, b);
  if (!voyage || fleet.state[b] === AFLOAT.boarding) return null;
  const words = { city: voyage.name };
  if (fleet.state[b] === AFLOAT.work) return t(s.animals.pool.job[i] === JOB.trader ? 'mind.ship.haggle' : 'mind.ship.quay', words);
  return fleet.order[b] === ORDER.trade ? t('mind.ship.out', words) : null;
}
