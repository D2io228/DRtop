import { CELL, FIRST_RACE, GOOD, KIND_COUNT, TRADE } from '../../engine/config';
import type { Sim } from '../../engine/Sim';
import { NONE, STATE } from '../../sim/Creatures';
import { DEFS } from '../../sim/Kinds';
import { HUNTS } from '../../sim/Senses';
import { DEAD } from '../../sim/SpatialHash';
import { face, stay } from '../../sim/Travel';
import { foodOf, radiusOf, type City } from '../City';
import { forceOf } from '../Supply';
import { WAY, walkTo } from '../Walk';
import { bag, finish, type Trade } from './trade';

/** Slots looked at before one is chosen: the nearest game, never the last ones of its kind. */
export function findGame(s: Sim, i: number, x: number, y: number, reach: number): number {
  const { pool, hash } = s.animals;
  const own = pool.species[i];
  const land = s.world.landmass[s.world.at(pool.x[i], pool.y[i])];
  let best = -1;
  let least = reach * reach;
  const x1 = hash.highX(x, reach);
  const y1 = hash.highY(y, reach);
  for (let cy = hash.low(y, reach); cy <= y1; cy++) {
    for (let cx = hash.low(x, reach); cx <= x1; cx++) {
      const c = cy * hash.cols + cx;
      for (let k = hash.start[c]; k < hash.start[c + 1]; k++) {
        const kind = hash.kind[k] & ~DEAD;
        if (kind >= FIRST_RACE || HUNTS[own * KIND_COUNT + kind] === 0) continue;
        const j = hash.items[k];
        const fresh = hash.kind[k] >= DEAD;
        if (fresh ? pool.food[j] <= 0.2 : s.ecology.counts[kind] < TRADE.hunt.spare) continue;
        const d = (hash.x[k] - x) ** 2 + (hash.y[k] - y) ** 2 * (fresh ? 0.5 : 1);
        if (d >= least || s.world.landmass[s.world.at(hash.x[k], hash.y[k])] !== land) continue;
        least = d;
        best = j;
      }
    }
  }
  return best;
}

/** One arrow. */
export function shoot(s: Sim, i: number, prey: number, harm: number): void {
  const { rng, effects } = s;
  const { pool } = s.animals;
  const dx = pool.x[prey] - pool.x[i];
  const dy = pool.y[prey] - pool.y[i];
  effects.burst('arrow', pool.x[i], pool.y[i], 1, 0.7, dx / FLIGHT, dy / FLIGHT);
  effects.sound('bow', pool.x[i], pool.y[i], 0.7, rng.range(0.94, 1.06));
  if (rng.float() < TRADE.hunt.hit) s.animals.hurt(s, prey, harm / DEFS[pool.species[prey]].health, 'hunted');
}
/** Seconds an arrow is in the air. */
const FLIGHT = 0.18;

export const hunter: Trade = {
  begin(s, i, city: City) {
    if (city.foodRoom > 0 && foodOf(city) >= city.foodRoom * 0.95) return false;
    const { pool } = s.animals;
    const game = findGame(s, i, (pool.x[i] + city.x) / 2, (pool.y[i] + city.y) / 2, Math.min(TRADE.hunt.reach, radiusOf(city) + CELL));
    if (game < 0) return false;
    pool.target[i] = pool.handle(game);
    return true;
  },
  labor(s, i, city) {
    const { pool } = s.animals;
    const game = pool.resolve(pool.target[i]);
    if (game < 0 || pool.strokes[i] > TRADE.hunt.giveUp * 2) {
      pool.target[i] = NONE;
      return finish(s, i);
    }
    const x = pool.x[game];
    const y = pool.y[game];
    if (pool.state[game] === STATE.dead) {
      const way = walkTo(s, i, x, y, 0.7);
      if (way === WAY.going) return;
      if (way === WAY.there) {
        bag(s, i, GOOD.meat, pool.food[game] * TRADE.hunt.meat);
        pool.food[game] = 0;
      }
      pool.target[i] = NONE;
      return finish(s, i);
    }
    pool.strokes[i]++;
    if (Math.hypot(x - pool.x[i], y - pool.y[i]) > TRADE.hunt.range) {
      // Closer, but no farther from home than makes sense.
      if (walkTo(s, i, x, y, TRADE.hunt.range * 0.8, 1.35) === WAY.blocked) finish(s, i);
      return;
    }
    stay(s, i);
    face(s, i, x);
    shoot(s, i, game, TRADE.hunt.harm * (1 + forceOf(city)));
  },
};
