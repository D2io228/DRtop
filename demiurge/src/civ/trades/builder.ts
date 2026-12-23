import { BUILDING_DEFS, GOOD, STEP, TRADE } from '../../engine/config';
import type { Sim } from '../../engine/Sim';
import { passable } from '../../sim/Ground';
import { face } from '../../sim/Travel';
import { STAND, type Building } from '../../world/Building';
import { treeInTheWay } from '../Buildings';
import { doorX, doorY, storageFor, supplied, take, type City } from '../City';
import { WAY, walkTo } from '../Walk';
import { bag, finish, type Trade } from './trade';
import { chop } from './woodcutter';

/** Material a site still waits for, or -1. */
function missing(b: Building): number {
  const { wood, stone } = BUILDING_DEFS[b.type];
  return b.wood < wood ? GOOD.wood : b.stone < stone ? GOOD.stone : -1;
}

/** Is there anything to do here right now? */
function ready(s: Sim, city: City, b: Building): boolean {
  if (b.stand !== STAND.site) return b.stand === STAND.whole && b.health < TRADE.mend.below;
  if (treeInTheWay(s.world, b) >= 0 || b.progress < supplied(b) - 1e-3) return true;
  const good = missing(b);
  return good < 0 || city.stock[good] >= 1;
}

const place = { x: 0, y: 0 };
/** Everybody has an own place along the walls, so that they do not stand in one heap. */
function placeAt(s: Sim, b: Building, i: number): typeof place {
  const turn = i % 5;
  place.x = turn < 3 ? b.x + (b.w * (turn + 0.5)) / 3 : turn === 3 ? b.x - 0.35 : b.x + b.w + 0.35;
  place.y = turn < 3 ? b.y + b.h + 0.3 : b.y + b.h * 0.6;
  if (!passable(s.world, s.world.at(place.x, place.y), false)) {
    place.x = doorX(s.world, b);
    place.y = doorY(s.world, b);
  }
  return place;
}

/** Brings wood and stone, then swings the hammer; mends what is broken. */
export const builder: Trade = {
  begin(s, i, city) {
    for (const b of city.buildings) {
      if (!ready(s, city, b)) continue;
      s.animals.pool.spot[i] = b.id;
      return true;
    }
    return false;
  },
  labor(s, i, city) {
    const { pool } = s.animals;
    const b = s.world.buildings[pool.spot[i]];
    if (!b || b.city !== city.id || b.stand === STAND.ruin) return finish(s, i);
    if (b.stand === STAND.whole) return b.health >= 1 ? finish(s, i) : mend(s, i, b);
    if (pool.load[i] > 0) return bring(s, i, b);
    const tree = treeInTheWay(s.world, b);
    if (tree >= 0) return void chop(s, i, tree);
    if (b.progress < supplied(b) - 1e-3) return hammer(s, i, b);
    const good = missing(b);
    if (good < 0 || city.stock[good] < 1) return finish(s, i);
    fetch(s, i, city, b, good);
  },
};

function fetch(s: Sim, i: number, city: City, b: Building, good: number): void {
  const from = storageFor(city, good, b.x, b.y);
  const x = from ? doorX(s.world, from) : city.x;
  const y = from ? doorY(s.world, from) : city.y + 0.8;
  const way = walkTo(s, i, x, y, 0.7);
  if (way === WAY.blocked) return finish(s, i);
  if (way === WAY.going) return;
  const need = good === GOOD.wood ? BUILDING_DEFS[b.type].wood - b.wood : BUILDING_DEFS[b.type].stone - b.stone;
  bag(s, i, good, take(city, good, Math.min(TRADE.bags.builder, need)));
}

function bring(s: Sim, i: number, b: Building): void {
  const { pool } = s.animals;
  const def = BUILDING_DEFS[b.type];
  const good = pool.carry[i];
  const need = good === GOOD.wood ? def.wood - b.wood : good === GOOD.stone ? def.stone - b.stone : 0;
  if (need <= 0) {
    pool.step[i] = STEP.haul;
    pool.spot[i] = 0;
    return;
  }
  const { x, y } = placeAt(s, b, i);
  const way = walkTo(s, i, x, y, 0.6);
  if (way === WAY.blocked) return finish(s, i);
  if (way === WAY.going) return;
  const part = Math.min(need, pool.load[i]);
  if (good === GOOD.wood) b.wood += part;
  else b.stone += part;
  pool.load[i] -= part;
  s.effects.sound('thud', x, y, 0.35, 1.5);
}

function hammer(s: Sim, i: number, b: Building): void {
  if (!swing(s, i, b)) return;
  const part = Math.min(1 / BUILDING_DEFS[b.type].work, supplied(b) - b.progress);
  if (s.buildings.build(s, b, part)) finish(s, i);
}

function mend(s: Sim, i: number, b: Building): void {
  if (!swing(s, i, b)) return;
  s.buildings.repair(s, b, TRADE.mend.share / BUILDING_DEFS[b.type].health);
}

/** One blow of the hammer, once there. */
function swing(s: Sim, i: number, b: Building): boolean {
  const { x, y } = placeAt(s, b, i);
  const way = walkTo(s, i, x, y, 0.4);
  if (way === WAY.blocked) finish(s, i);
  if (way !== WAY.there) return false;
  const { pool } = s.animals;
  face(s, i, b.x + b.w / 2);
  s.effects.burst('hammer', pool.x[i] + (b.x + b.w / 2 > pool.x[i] ? 0.3 : -0.3), pool.y[i], 1, 0.6);
  s.effects.sound('hammer', x, y, 0.7, s.rng.range(0.94, 1.08));
  return true;
}
