import { GOALS, GOOD, INDUSTRY } from '../../engine/config';
import type { Sim } from '../../engine/Sim';
import { manner } from '../../culture/Customs';
import { face } from '../../sim/Travel';
import { STAND } from '../../world/Building';
import { doorX, doorY, storageFor, take, wayOf, type City } from '../City';
import { goalOf } from '../Supply';
import { WAY, walkTo } from '../Walk';
import { bag, finish, type Trade } from './trade';

const { smith: WORK } = INDUSTRY;

/** Tools or weapons, whatever is farther from its goal; -1 = the racks are full. */
function wanted(c: City): number {
  const tools = c.stock[GOOD.tools] / Math.max(1, goalOf(c, GOOD.tools));
  const weapons = c.stock[GOOD.weapons] / Math.max(1, goalOf(c, GOOD.weapons));
  if (Math.min(tools, weapons) >= GOALS.export) return -1;
  return tools <= weapons ? GOOD.tools : GOOD.weapons;
}

/** Metal if there is any, otherwise stone; -1 = nothing to work with. */
function material(c: City): number {
  if (c.stock[GOOD.wood] < WORK.wood) return -1;
  return c.stock[GOOD.ore] >= WORK.ore ? GOOD.ore : c.stock[GOOD.stone] >= WORK.stone ? GOOD.stone : -1;
}

/** Fetches ore or stone, works it on the anvil, and carries the finished pieces to the store. */
export const smith: Trade = {
  begin(s, i, city) {
    const { pool } = s.animals;
    const b = s.world.buildings[pool.work[i]];
    if (!b || b.stand !== STAND.whole || wanted(city) < 0 || material(city) < 0) return false;
    pool.spot[i] = b.id;
    return true;
  },
  labor(s, i, city) {
    const { pool } = s.animals;
    const b = s.world.buildings[pool.spot[i]];
    if (!b || b.city !== city.id || b.stand !== STAND.whole) return finish(s, i);
    if (pool.load[i] === 0 && pool.strokes[i] === 0) return fetch(s, i, city);
    // The anvil stands before the house.
    const way = walkTo(s, i, b.x + 1, b.y + b.h + 0.25, 0.4);
    if (way === WAY.blocked) return finish(s, i);
    if (way === WAY.going) return;
    pool.load[i] = 0;
    face(s, i, b.x + b.w);
    s.effects.burst('forge', pool.x[i] + 0.45, pool.y[i], 1, 0.6);
    s.effects.sound('anvil', pool.x[i], pool.y[i], 0.7, s.rng.range(0.94, 1.06));
    if (++pool.strokes[i] < WORK.strokes) return;
    pool.strokes[i] = 0;
    const made = pool.carry[i] === GOOD.ore ? WORK.fromOre : WORK.fromStone;
    const good = wanted(city);
    bag(s, i, good < 0 ? GOOD.tools : good, made * wayOf(city).smithing * manner(s, city, 'tools'));
    finish(s, i);
  },
};

function fetch(s: Sim, i: number, city: City): void {
  const good = material(city);
  if (good < 0) return finish(s, i);
  const { pool } = s.animals;
  const from = storageFor(city, good, pool.x[i], pool.y[i]);
  const way = walkTo(s, i, from ? doorX(s.world, from) : city.x, from ? doorY(s.world, from) : city.y + 0.8, 0.7);
  if (way === WAY.blocked) return finish(s, i);
  if (way === WAY.going) return;
  take(city, GOOD.wood, WORK.wood);
  bag(s, i, good, take(city, good, good === GOOD.ore ? WORK.ore : WORK.stone));
}
