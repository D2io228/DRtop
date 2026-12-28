import { GOOD, NOMADS, TRADE } from '../../engine/config';
import { foodOf, radiusOf, wayOf } from '../City';
import { findWildFood, pickWildFood } from '../Nomads';
import { WAY, walkTo } from '../Walk';
import { salvage } from './salvage';
import { bag, finish, middleX, middleY, type Trade } from './trade';

/** Berries and roots, wherever the land offers them. */
export const gatherer: Trade = {
  begin(s, i, city) {
    const { pool } = s.animals;
    if (city.foodRoom > 0 && foodOf(city) >= city.foodRoom * 0.95) return false;
    // Around the person first, but never far from home.
    const strayed = Math.hypot(pool.x[i] - city.x, pool.y[i] - city.y) > radiusOf(city);
    const tile = strayed ? findWildFood(s, i, radiusOf(city), city.x, city.y) : findWildFood(s, i, NOMADS.search, pool.x[i], pool.y[i]);
    if (tile < 0) return false;
    pool.spot[i] = tile;
    return true;
  },
  labor(s, i, city) {
    const { pool } = s.animals;
    const tile = pool.spot[i];
    // Not a bush: something that lies about.
    if (tile < 0) return salvage(s, i);
    const way = walkTo(s, i, middleX(s, tile), middleY(s, tile), 0.6);
    if (way === WAY.blocked) return finish(s, i);
    if (way === WAY.going || ++pool.strokes[i] < TRADE.gather.strokes) return;
    pool.strokes[i] = 0;
    const meal = pickWildFood(s, i, tile);
    if (meal > 0) {
      bag(s, i, GOOD.berries, (meal === NOMADS.berries ? TRADE.gather.berries : TRADE.gather.roots) * wayOf(city).gathering);
      s.effects.burst('leaves', pool.x[i], pool.y[i], 0.4, 0.3);
      s.effects.sound('rustle', pool.x[i], pool.y[i], 0.5);
    }
    finish(s, i);
  },
};
