import { BUILDING, GOOD, HORSES, TRADE } from '../../engine/config';
import { NONE } from '../../sim/Creatures';
import { face, stay } from '../../sim/Travel';
import { findWild, herdOf } from '../../transport/Herd';
import { STAND } from '../../world/Building';
import { stallsOf } from '../Supply';
import { WAY, walkTo } from '../Walk';
import { finish, type Trade } from './trade';

/** Horses: caught with a rope where they run wild, led home, and broken in until somebody can ride them. */
export const groom: Trade = {
  begin(s, i, city) {
    const { pool } = s.animals;
    pool.target[i] = NONE;
    const b = s.world.buildings[pool.work[i]];
    if (!b || b.type !== BUILDING.stable || b.stand !== STAND.whole) return false;
    pool.spot[i] = b.id;
    if (city.foals >= 1) return true;
    if (herdOf(city) + 1 > stallsOf(city)) return false;
    const wild = findWild(s, city, pool.x[i], pool.y[i]);
    if (wild < 0) return false;
    pool.target[i] = pool.handle(wild);
    return true;
  },
  labor(s, i, city) {
    const { pool } = s.animals;
    const b = s.world.buildings[pool.spot[i]];
    if (!b || b.city !== city.id || b.stand !== STAND.whole) return finish(s, i);
    if (pool.target[i] === NONE) {
      // In the yard: round and round on a long rope.
      const way = walkTo(s, i, b.x + b.w * 0.7, b.y + b.h + 0.3, 0.5);
      if (way === WAY.blocked) return finish(s, i);
      if (way === WAY.going) return;
      if (pool.mount[i] !== 0) {
        pool.mount[i] = 0;
        city.foals += 1;
        s.effects.sound('horse', pool.x[i], pool.y[i], 0.6);
        return finish(s, i);
      }
      if (city.foals < 1) return finish(s, i);
      face(s, i, b.x);
      if (pool.strokes[i] % 3 === 0) s.effects.burst('dust', pool.x[i] - 0.6, pool.y[i], 0.5);
      if (++pool.strokes[i] < HORSES.breaks) return;
      pool.strokes[i] = 0;
      city.foals -= 1;
      city.stock[GOOD.horses] += 1;
      city.winning[GOOD.horses] += 1;
      return finish(s, i);
    }
    const wild = pool.resolve(pool.target[i]);
    if (wild < 0 || pool.strokes[i] >= HORSES.throws) {
      pool.target[i] = NONE;
      return finish(s, i);
    }
    const [x, y] = [pool.x[wild], pool.y[wild]];
    if (Math.hypot(x - pool.x[i], y - pool.y[i]) > TRADE.hunt.range) {
      if (walkTo(s, i, x, y, TRADE.hunt.range * 0.7, 1.35) === WAY.blocked) finish(s, i);
      return;
    }
    stay(s, i);
    face(s, i, x);
    pool.strokes[i]++;
    s.effects.burst('dust', x, y, 0.5);
    if (!s.rng.chance(HORSES.luck)) return;
    // Caught: they ride it home as well as they can.
    s.effects.sound('horse', x, y, 0.9);
    pool.mount[i] = 1 + (pool.variant[wild] % 3);
    s.animals.tame(s, wild);
    pool.target[i] = NONE;
    pool.strokes[i] = 0;
  },
};
