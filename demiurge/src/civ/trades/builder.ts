import { BUILDING_DEFS, BUILDINGS, GOOD, isRampart, STEP, TICKS_PER_SECOND, TRADE } from '../../engine/config';
import type { Sim } from '../../engine/Sim';
import { passable } from '../../sim/Ground';
import { face } from '../../sim/Travel';
import { STAND, type Building } from '../../world/Building';
import { treeInTheWay } from '../Buildings';
import { billOf, dueOf, inWork, supplied } from '../Bill';
import { doorX, doorY, storageFor, take, type City } from '../City';
import { beginDike, dikePlaceOf, heapUp } from '../Dikes';
import { spares } from '../Walls';
import { WAY, walkTo } from '../Walk';
import { bag, finish, type Trade } from './trade';
import { chop } from './woodcutter';
import { honorBody } from '../../folk/Deeds';
import { knob } from '../../politics/State';
import { ditchPlaceOf } from '../../town/Waterworks';

/** Houses whose builder is remembered. */
const PROUD = new Set<string>(['hall', 'temple', 'barracks']);

/** How far a load is carried on to the next piece of a wall, in tiles. */
const PASS = 7;
const MASONS = 3;

/** Material a site still waits for, or -1. */
const missing = (b: Building): number => (dueOf(b, GOOD.wood) > 0 ? GOOD.wood : dueOf(b, GOOD.stone) > 0 ? GOOD.stone : -1);

/** Is there anything to do here right now? */
function ready(s: Sim, city: City, b: Building): boolean {
  if (!inWork(b)) return b.stand === STAND.whole && b.health < TRADE.mend.below;
  if (treeInTheWay(s.world, b) >= 0 || b.progress < supplied(b) - 1e-3) return true;
  const good = missing(b);
  return good < 0 || (isRampart(b.type) || b.next >= 0 ? spares(city, good) : city.stock[good] >= 1);
}

const place = { x: 0, y: 0 };
/** Everybody has an own place along the walls, so that they do not stand in one heap. */
function placeAt(s: Sim, b: Building, i: number): typeof place {
  if (isRampart(b.type)) return besideWall(s, b, i);
  const turn = i % 5;
  place.x = turn < 3 ? b.x + (b.w * (turn + 0.5)) / 3 : turn === 3 ? b.x - 0.35 : b.x + b.w + 0.35;
  place.y = turn < 3 ? b.y + b.h + 0.3 : b.y + b.h * 0.6;
  if (!passable(s.world, s.world.at(place.x, place.y), false)) {
    place.x = doorX(s.world, b);
    place.y = doorY(s.world, b);
  }
  return place;
}

const SIDES = [[0.5, 1.3], [-0.35, 0.6], [1.35, 0.6], [0.5, -0.3]] as const;
/** The pieces next to it leave only some sides of a wall free. Whoever stands close takes the side they come from. */
function besideWall(s: Sim, b: Building, i: number): typeof place {
  const { world, animals: { pool } } = s;
  const land = world.landmass[world.at(pool.x[i], pool.y[i])];
  let least = Infinity;
  place.x = doorX(world, b);
  place.y = doorY(world, b);
  for (const [dx, dy] of SIDES) {
    const [x, y] = [b.x + dx, b.y + dy];
    const tile = world.at(x, y);
    const far = Math.abs(x - pool.x[i]) + Math.abs(y - pool.y[i]);
    if (far >= least || !passable(world, tile, false) || world.landmass[tile] !== land) continue;
    least = far;
    place.x = x;
    place.y = y;
  }
  return place;
}

/** The first site of a list with something to do. Houses come before scaffolds, and those before walls. */
function pick(s: Sim, city: City, list: readonly Building[], fresh: boolean): Building | null {
  for (const b of list) if ((b.next < 0) === fresh && ready(s, city, b)) return b;
  return null;
}

/** Where along a wall somebody begins: not all at the same piece, nor always at one that cannot be reached. */
function pickWall(s: Sim, i: number, city: City): Building | null {
  const { walls } = city;
  const from = walls.length === 0 ? 0 : (i * 7 + Math.floor(s.tick / TICKS_PER_SECOND)) % walls.length;
  let first: Building | null = null;
  for (let k = 0; k < walls.length; k++) {
    const b = walls[k];
    if (!ready(s, city, b)) continue;
    if (k >= from) return b;
    first ??= b;
  }
  return first;
}

/** Brings wood and stone, then swings the hammer; mends what is broken. */
export const builder: Trade = {
  begin(s, i, city) {
    const { buildings } = city;
    // Whoever has seen the water come cares for the dike first, but for one in a few.
    if (i % MASONS !== 0 && beginDike(s, i, city)) return true;
    // Every second one digs while there is a ditch to dig.
    if (i % 2 === 0 && s.waterworks.begin(s, i, city)) return true;
    // One in a few is a mason, for whom new houses come last.
    const b = i % MASONS === 0
      ? (pickWall(s, i, city) ?? pick(s, city, buildings, false) ?? pick(s, city, buildings, true))
      : (pick(s, city, buildings, true) ?? pick(s, city, buildings, false) ?? pickWall(s, i, city));
    if (!b) return beginDike(s, i, city) || s.waterworks.begin(s, i, city);
    s.animals.pool.spot[i] = b.id;
    return true;
  },
  labor(s, i, city) {
    const { pool } = s.animals;
    const ditch = ditchPlaceOf(s, i);
    if (ditch >= 0) return pool.load[i] > 0 ? void (pool.step[i] = STEP.haul) : s.waterworks.dig(s, i, city, ditch);
    const dike = dikePlaceOf(s, i);
    if (dike >= 0) return pool.load[i] > 0 ? void (pool.step[i] = STEP.haul) : heapUp(s, i, city, dike);
    const b = s.world.buildings[pool.spot[i]];
    if (!b || b.city !== city.id || b.stand === STAND.ruin) return finish(s, i);
    if (pool.load[i] > 0) return bring(s, i, city, b);
    if (!inWork(b)) return b.health >= 1 ? finish(s, i) : mend(s, i, b);
    const tree = treeInTheWay(s.world, b);
    if (tree >= 0) return void chop(s, i, tree);
    pool.strokes[i] = 0;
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
  // Along a wall one load is enough for a few pieces.
  const need = isRampart(b.type) ? TRADE.bags.builder : dueOf(b, good);
  bag(s, i, good, take(city, good, Math.min(TRADE.bags.builder, need)));
}

/** Another piece of the wall close by that needs what is left of a load, or null. */
function beside(city: City, b: Building, good: number): Building | null {
  let best: Building | null = null;
  let least = PASS;
  for (const o of city.walls) {
    const d = Math.hypot(o.x - b.x, o.y - b.y);
    if (d >= least || dueOf(o, good) <= 0) continue;
    best = o;
    least = d;
  }
  return best;
}

function bring(s: Sim, i: number, city: City, b: Building): void {
  const { pool } = s.animals;
  const good = pool.carry[i];
  const need = dueOf(b, good);
  if (need <= 0) {
    const next = isRampart(b.type) ? beside(city, b, good) : null;
    if (!next) pool.step[i] = STEP.haul;
    pool.spot[i] = next?.id ?? 0;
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
  const home = s.cities.get(b.city);
  const part = Math.min((home ? knob(home, 'build') : 1) / billOf(b).work, supplied(b) - b.progress);
  if (!s.buildings.build(s, b, part)) return;
  if (PROUD.has(BUILDINGS[b.type].key)) honorBody(s, i, 'built', BUILDINGS[b.type].key);
  finish(s, i);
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
  // A real stroke: good tools and quick hands may add another one.
  pool.strokes[i] = 1;
  face(s, i, b.x + b.w / 2);
  s.effects.burst('hammer', pool.x[i] + (b.x + b.w / 2 > pool.x[i] ? 0.3 : -0.3), pool.y[i], 1, 0.6);
  s.effects.sound(isRampart(b.type) ? 'pick' : 'hammer', x, y, 0.7, s.rng.range(0.94, 1.08));
  return true;
}
