import { manner } from '../../culture/Customs';
import { BUILDING, CITY, CRAFT, GOALS, GOOD, RECIPES_OF, secondsToTicks, type BurstId, type MannerKey, type Recipe } from '../../engine/config';
import { seasonIndexOf } from '../../engine/Calendar';
import type { SoundId } from '../../engine/Effects';
import type { Sim } from '../../engine/Sim';
import { STATE } from '../../sim/Creatures';
import { face, stay } from '../../sim/Travel';
import { STAND, type Building } from '../../world/Building';
import { doorX, doorY, foodOf, goodsOf, hungerOf, isFood, radiusOf, storageFor, store, take, wayOf, type City } from '../City';
import { goalOf } from '../Supply';
import { enter } from '../Home';
import { leave } from '../../sim/Shelter';
import { WAY, walkTo } from '../Walk';
import { findShore } from './fisher';
import { bag, finish, middleX, middleY, type Trade } from './trade';

/** Can this piece of work be done now: is it needed, is it in season, and is everything there? */
function ready(s: Sim, c: City, one: Recipe): boolean {
  if (one.season && one.season[seasonIndexOf(s.tick)] === 0) return false;
  const [good] = one.makes[0];
  if (isFood(good)) {
    if (foodOf(c) >= c.foodRoom * 0.95) return false;
  } else if (goodsOf(c) >= c.goodsRoom * 0.95 || c.stock[good] >= Math.max(4, goalOf(c, good)) * GOALS.export) return false;
  // Seed corn and the bread of next month are not for the mill.
  if (good === GOOD.flour && foodOf(c) < hungerOf(c) * CRAFT.millFrom) return false;
  for (const [g, n] of one.takes) if (c.stock[g] < n) return false;
  return true;
}

/** What somebody of this trade makes next: whatever is missing most; null = nothing to do. */
export function craftFor(s: Sim, c: City, job: number, at = -1): Recipe | null {
  let best: Recipe | null = null;
  let least = Infinity;
  for (const one of RECIPES_OF[job]) {
    if ((at >= 0 && one.at !== at) || !ready(s, c, one)) continue;
    const [good] = one.makes[0];
    const fill = isFood(good) ? foodOf(c) / Math.max(1, hungerOf(c) * CITY.reserve) : c.stock[good] / Math.max(1, goalOf(c, good));
    if (fill >= least) continue;
    least = fill;
    best = one;
  }
  return best;
}

/** Where in its list a recipe is: remembered in `target` while somebody works at it. */
const find = (job: number, number: number): Recipe | null => RECIPES_OF[job][number] ?? null;

/** All crafts: fetch what it takes, work it before the house or at the water's edge, carry home what came of it. */
export const artisan: Trade = {
  begin(s, i, city) {
    const { pool } = s.animals;
    const b = s.world.buildings[pool.work[i]];
    if (!b || b.stand !== STAND.whole) return false;
    const one = craftFor(s, city, pool.job[i], b.type);
    if (!one) return false;
    pool.craft[i] = RECIPES_OF[pool.job[i]].indexOf(one);
    pool.spot[i] = b.id;
    if (!one.shore) return true;
    const spot = findShore(s, b.x, b.y, radiusOf(city), s.world.landmass[s.world.at(city.x, city.y)]);
    if (spot < 0) return false;
    pool.spot[i] = spot;
    return true;
  },
  labor(s, i, city) {
    const { pool } = s.animals;
    const one = find(pool.task[i], pool.craft[i]);
    if (!one) return finish(s, i);
    const b = one.shore ? null : s.world.buildings[pool.spot[i]];
    if (!one.shore && (!b || b.city !== city.id || b.stand !== STAND.whole)) return finish(s, i);
    if (one.takes.length > 0 && pool.load[i] === 0 && pool.strokes[i] === 0) return fetch(s, i, city, one);
    const way = b ? walkTo(s, i, b.x + b.w * 0.55, b.y + b.h + 0.25, 0.4) : walkTo(s, i, middleX(s, pool.spot[i]), middleY(s, pool.spot[i]), 0.6);
    if (way === WAY.blocked) return finish(s, i);
    if (way === WAY.going) return;
    pool.load[i] = 0;
    if (b) face(s, i, b.x + b.w);
    perform(s, i, one);
    if (++pool.strokes[i] < one.strokes) return;
    pool.strokes[i] = 0;
    deliver(s, i, city, one);
    finish(s, i);
  },
};

const LOOKS: Record<Recipe['key'], readonly [SoundId | '', BurstId]> = {
  flour: ['', 'dust'], bread: ['', 'steam'], boards: ['chop', 'chips'], furniture: ['hammer', 'chips'], wool: ['', 'fur'], cloth: ['', 'fur'],
  broadcloth: ['', 'fur'], wares: ['', 'dust'], chairs: ['hammer', 'chips'],
  clay: ['dig', 'clods'], pottery: ['', 'dust'], grapes: ['rustle', 'leaves'], wine: ['', 'droplets'], leather: ['', 'dust'], carts: ['hammer', 'chips'],
};

/** What a stroke looks and sounds like. */
function perform(s: Sim, i: number, one: Recipe): void {
  const { pool } = s.animals;
  const { key } = one;
  if (pool.strokes[i] % 2 === 1) return;
  const [sound, burst] = LOOKS[key];
  if (sound !== '') s.effects.sound(sound, pool.x[i], pool.y[i], 0.45, s.rng.range(0.94, 1.06));
  s.effects.burst(burst, pool.x[i] + 0.4, pool.y[i], 0.5, 0.5);
}

/** Crafts a people may be proud of. */
const ART: Readonly<Record<number, MannerKey>> = { [GOOD.cloth]: 'cloth', [GOOD.pottery]: 'pottery', [GOOD.boards]: 'boards' };

/** The first good goes on the shoulder; what falls off besides goes straight to the stores. */
function deliver(s: Sim, i: number, city: City, one: Recipe): void {
  const share = (one.season ? one.season[seasonIndexOf(s.tick)] : 1) * (one.at === BUILDING.pasture || one.at === BUILDING.vineyard ? Math.max(0.3, Math.min(1.2, city.climate)) : wayOf(city).smithing ** 0.5);
  const skilled = ART[one.makes[0][0]];
  const fine = skilled ? share * manner(s, city, skilled) : share;
  one.makes.forEach(([good, n], k) => {
    if (k === 0) bag(s, i, good, n * fine);
    else store(city, good, n * share);
  });
}

function fetch(s: Sim, i: number, city: City, one: Recipe): void {
  const { pool } = s.animals;
  const [[good, n]] = one.takes;
  for (const [g, need] of one.takes) if (city.stock[g] < need) return finish(s, i);
  const from = storageFor(city, good, pool.x[i], pool.y[i]);
  const way = walkTo(s, i, from ? doorX(s.world, from) : city.x, from ? doorY(s.world, from) : city.y + 0.8, 0.7);
  if (way === WAY.blocked) return finish(s, i);
  if (way === WAY.going) return;
  for (const [g, need] of one.takes) if (g !== good) take(city, g, need);
  bag(s, i, good, take(city, good, n));
}

const DESK = secondsToTicks(6);
/** Sits over the books, and lets people in who need money. */
export const banker: Trade = {
  begin(s, i) {
    const b: Building | null = s.world.buildings[s.animals.pool.work[i]];
    if (!b || b.stand !== STAND.whole) return false;
    s.animals.pool.spot[i] = b.id;
    return true;
  },
  labor(s, i, city) {
    const { pool } = s.animals;
    const b = s.world.buildings[pool.spot[i]];
    if (!b || b.city !== city.id || b.stand !== STAND.whole) return finish(s, i);
    if (pool.inside[i] === b.id) {
      leave(s, i);
      pool.state[i] = STATE.work;
      return finish(s, i);
    }
    const way = walkTo(s, i, doorX(s.world, b), doorY(s.world, b), 0.45);
    if (way === WAY.going) return;
    if (way === WAY.blocked) return finish(s, i);
    stay(s, i);
    enter(s, i, b);
    pool.until[i] = s.tick + DESK;
  },
};
