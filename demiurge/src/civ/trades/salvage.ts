import { FOODS, GOOD, LOOSE, THING } from '../../engine/config';
import type { Sim } from '../../engine/Sim';
import { KIND, LIE } from '../../physics/Loose';
import { passable } from '../../sim/Ground';
import { foodOf, radiusOf, type City } from '../City';
import { WAY, walkTo } from '../Walk';
import { bag, finish } from './trade';

/** What lies about around a town and is of use: trunks, planks, crates that the sea has brought. It is remembered in `spot` as a number below 0. */
const spotOf = (handle: number): number => -1 - handle;

/** Slot of the thing somebody is about to fetch, or -1. */
export const findOf = (s: Sim, i: number): number => (s.animals.pool.spot[i] < 0 ? s.things.pool.resolve(-1 - s.animals.pool.spot[i]) : -1);

/** Would the town be glad of it? 0 = no; full crates are worth a longer way. */
function worth(s: Sim, city: City, j: number): number {
  const p = s.things.pool;
  if (p.amount[j] > 0) {
    const eats = p.good[j] < FOODS;
    if (eats ? city.foodRoom === 0 || foodOf(city) < city.foodRoom : city.goodsRoom === 0 || city.stock[p.good[j]] < city.goodsRoom) return LOOSE.gather.cargo;
  }
  return city.goodsRoom === 0 || city.stock[GOOD.wood] < city.goodsRoom * LOOSE.gather.enough ? KIND.wood[p.kind[j]] : 0;
}

/** Looks around for something worth fetching. Returns true if there is, and keeps others from running after it too. */
export function seek(s: Sim, i: number, city: City): boolean {
  const p = s.things.pool;
  if (p.count === 0) return false;
  const { world } = s;
  const { pool } = s.animals;
  const { sight, beyond } = LOOSE.gather;
  const [px, py] = [pool.x[i], pool.y[i]];
  const land = world.landmass[world.at(px, py)];
  const far = radiusOf(city) + beyond;
  let best = -1;
  let least: number = sight;
  const x1 = p.col(px + sight);
  const y1 = p.row(py + sight);
  for (let cy = p.row(py - sight); cy <= y1; cy++) {
    for (let cx = p.col(px - sight); cx <= x1; cx++) {
      for (let j = p.first(cx, cy); j >= 0; j = p.next[j]) {
        if (p.turn[j] >= 0 || p.claimed[j] > s.tick || p.state[j] === LIE.air || (KIND.wood[p.kind[j]] === 0 && p.amount[j] <= 0)) continue;
        const tile = p.tile[j];
        if (world.landmass[tile] !== land || !passable(world, tile, false) || world.fire[tile] !== 0) continue;
        if (Math.hypot(p.x[j] - city.x, p.y[j] - city.y) > far) continue;
        const gain = worth(s, city, j);
        if (gain === 0) continue;
        const way = Math.abs(p.x[j] - px) + Math.abs(p.y[j] - py) - gain;
        if (way >= least) continue;
        least = way;
        best = j;
      }
    }
  }
  if (best < 0) return false;
  p.claimed[best] = s.tick + LOOSE.gather.claim;
  pool.spot[i] = spotOf(p.handle(best));
  return true;
}

/** Goes there, breaks it up or empties it, and takes along what two arms can carry. */
export function salvage(s: Sim, i: number): void {
  const { effects } = s;
  const { pool } = s.animals;
  const p = s.things.pool;
  const j = findOf(s, i);
  // Gone with the river, burnt, or in the hand of a god.
  if (j < 0 || p.turn[j] >= 0) return finish(s, i);
  const [x, y] = [p.x[j], p.y[j]];
  const way = walkTo(s, i, x, y, 0.6 + p.radius[j]);
  if (way === WAY.blocked) {
    p.claimed[j] = s.tick + LOOSE.gather.claim * 4;
    return finish(s, i);
  }
  if (way === WAY.going) return;
  const log = p.kind[j] === THING.log;
  effects.burst(log ? 'chips' : 'dust', x, y, log ? 1 : 0.4, 0.3);
  effects.sound(log ? 'chop' : 'knock', x, y, 0.6, log ? 1.05 : 1.3);
  if (++pool.strokes[i] < (log ? LOOSE.gather.strokes * 2 : LOOSE.gather.strokes)) return;
  pool.strokes[i] = 0;
  if (p.amount[j] >= 0.5) {
    const taken = Math.min(LOOSE.gather.load, p.amount[j]);
    bag(s, i, p.good[j], taken);
    p.amount[j] -= taken;
    // Whoever comes next takes the rest, and in the end the crate.
    p.claimed[j] = 0;
  } else {
    bag(s, i, GOOD.wood, KIND.wood[p.kind[j]] * p.size[j]);
    effects.burst('planks', x, y, 0.4);
    p.release(j);
  }
  finish(s, i);
}
