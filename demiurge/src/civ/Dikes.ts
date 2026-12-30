import { BUILDING, DIKES, ROAD, WATER } from '../engine/config';
import { yearOf } from '../engine/Calendar';
import type { Sim } from '../engine/Sim';
import { face } from '../sim/Travel';
import { clearTree, isTall, uproot } from '../sim/Trees';
import { passable } from '../sim/Ground';
import { STAND } from '../world/Building';
import { DX, DY } from '../world/World';
import type { City } from './City';
import { finish, middleX, middleY } from './trades/trade';
import { WAY, walkTo } from './Walk';
import type { HighWater } from './WaterWatch';

/** A bank of earth around the houses of a town, as high as the highest water it has seen and a little more. */
export interface Dike {
  /** Tick of the plan. */
  readonly planned: number;
  crown: number;
  /** Its tiles, and how high the ground was there before. */
  readonly tiles: number[];
  readonly ground: number[];
  /** Tick on which it was closed, -1 = still at work. */
  closed: number;
}

/** Height units a dike may stay below its aim, and by how much the places that two diggers prefer may differ. */
const SMOOTH = 0.00035;
const CROWD = 0.0021;

/** Numbers from here on in `spot` are tiles of a dike, those below it are buildings. */
const PLACE = 1 << 24;

/** Tile of the dike somebody works on, or -1. */
export const dikePlaceOf = (s: Sim, i: number): number => (s.animals.pool.spot[i] >= PLACE && s.animals.pool.spot[i] < PLACE * 2 ? s.animals.pool.spot[i] - PLACE : -1);

/** Height a tile of a dike shall have. */
const aim = (dike: Dike, k: number): number => Math.min(dike.crown, dike.ground[k] + DIKES.most);

/** How much of a dike stands, 0..1. */
export function dikeShare(s: Sim, dike: Dike): number {
  let [done, all] = [0, 0];
  for (const [k, i] of dike.tiles.entries()) {
    const wants = aim(dike, k) - dike.ground[k];
    all += wants;
    done += Math.max(0, Math.min(wants, s.world.height[i] - dike.ground[k]));
  }
  return all === 0 ? 1 : done / all;
}

/** Once a year a town that knows the water looks whether its houses are safe behind a dike. */
export function planDike(s: Sim, c: City, high: HighWater): void {
  const old = high.dike;
  const crown = high.mark + DIKES.crown;
  if (old && (old.closed < 0 || s.tick - old.planned < (crown > old.crown + SMOOTH ? DIKES.plans : DIKES.grows))) return;
  const { world } = s;
  const { w, h } = world;
  const houses = c.buildings.filter((b) => b.stand !== STAND.ruin && b.type !== BUILDING.dock && b.type !== BUILDING.farm && b.type !== BUILDING.mine);
  if (houses.length < DIKES.houses) return;
  // Everything close to a house shall stay dry; the dike runs along the rim of that.
  const kept = new Set<number>();
  for (const b of houses) {
    for (let y = b.y - DIKES.gap - 1; y < b.y + b.h + DIKES.gap + 1; y++) {
      for (let x = b.x - DIKES.gap - 1; x < b.x + b.w + DIKES.gap + 1; x++) if (world.inside(x, y) && world.water[y * w + x] === WATER.none) kept.add(y * w + x);
    }
  }
  const before = new Map<number, number>();
  if (old) for (const [k, i] of old.tiles.entries()) before.set(i, old.ground[k]);
  const tiles: number[] = [];
  const ground: number[] = [];
  let lacks = false;
  for (const i of kept) {
    if (world.building[i] !== 0) continue;
    const x = i % w;
    const y = (i / w) | 0;
    let rim = false;
    for (let d = 0; d < 8 && !rim; d++) {
      const [nx, ny] = [x + DX[d], y + DY[d]];
      rim = nx >= 0 && ny >= 0 && nx < w && ny < h && !kept.has(ny * w + nx);
    }
    const was = before.get(i) ?? world.height[i];
    if (!rim || was >= crown) continue;
    tiles.push(i);
    ground.push(was);
    lacks ||= world.height[i] < Math.min(crown, was + DIKES.most) - SMOOTH * 2;
  }
  if (tiles.length === 0 || tiles.length > DIKES.longest || !lacks) return;
  // Water twice as high as a bank of earth can be is not worth the sweat: they rely on their legs.
  if (ground.every((g) => crown - g > DIKES.most * 2)) return;
  high.dike = { planned: s.tick, crown, tiles, ground, closed: -1 };
}

/** Is there work on a dike now? */
export const dikeWork = (s: Sim, c: City): boolean => c.high?.dike != null && c.high.dike.closed < 0 && s.tick >= c.high.until;

/** One of the lowest places comes next: the water will find it too. */
export function beginDike(s: Sim, i: number, c: City): boolean {
  const dike = c.high?.dike;
  if (!dike || !dikeWork(s, c)) return false;
  const { world, animals: { pool } } = s;
  const land = world.landmass[world.at(pool.x[i], pool.y[i])];
  let best = -1;
  let least = Infinity;
  let left = 0;
  for (const [k, tile] of dike.tiles.entries()) {
    const lacks = aim(dike, k) - world.height[tile];
    if (lacks <= SMOOTH || world.building[tile] !== 0 || world.water[tile] !== WATER.none) continue;
    if (world.landmass[tile] !== land || !passable(world, tile, false)) {
      // Under water it has to wait; what nobody can ever reach stays as nature made it.
      if (world.flood[tile] > 0) left++;
      continue;
    }
    left++;
    // Everybody has another place among the lowest ones.
    const cost = -lacks + ((((tile * 31 + i * 17) >>> 0) % DIKES.choice) / DIKES.choice) * CROWD + Math.hypot(middleX(s, tile) - pool.x[i], middleY(s, tile) - pool.y[i]) * 0.00008;
    if (cost >= least) continue;
    least = cost;
    best = tile;
  }
  if (left === 0) close(s, c, dike);
  if (best < 0) return false;
  pool.spot[i] = PLACE + best;
  return true;
}

function close(s: Sim, c: City, dike: Dike): void {
  dike.closed = s.tick;
  s.effects.sound('bells', c.x, c.y, 0.5, 1);
  s.events.emit('dike.closed', 1, { city: c.id, name: c.name, n: dike.tiles.length, year: yearOf(c.high?.last ?? 0), source: c.high?.source ?? 'rain' }, c.x, c.y);
}

/** Another load of earth on the dike, and on what lies right beside it. */
export function heapUp(s: Sim, i: number, c: City, tile: number): void {
  const dike = c.high?.dike;
  const k = dike && dike.closed < 0 ? dike.tiles.indexOf(tile) : -1;
  const { world, land, effects } = s;
  if (!dike || k < 0 || world.height[tile] - aim(dike, k) >= -SMOOTH) return finish(s, i);
  const [x, y] = [middleX(s, tile), middleY(s, tile)];
  const way = walkTo(s, i, x, y, 1.1);
  if (way === WAY.blocked) {
    // Nobody gets there: it stays as it is.
    dike.ground[k] = world.height[tile] - DIKES.most;
    return finish(s, i);
  }
  if (way === WAY.going) return;
  const { pool } = s.animals;
  pool.strokes[i] = 1;
  face(s, i, x);
  let more = DIKES.reach;
  for (let d = -1; d < 8 && more > 0; d++) {
    const at = d < 0 ? tile : tile + DY[d] * world.w + DX[d];
    const n = d < 0 ? k : dike.tiles.indexOf(at);
    if (n < 0 || aim(dike, n) - world.height[at] <= SMOOTH || world.building[at] !== 0 || world.water[at] !== WATER.none) continue;
    if (isTall(world, at)) uproot(s, at, middleX(s, at), middleY(s, at), pool.x[i] > x ? -1 : 1);
    clearTree(world, at);
    if (world.road[at] === ROAD.none) world.grass[at] = Math.min(world.grass[at], 90);
    land.lay(at, Math.min(aim(dike, n), world.height[at] + DIKES.spade));
    world.bank[at] = Math.min(255, Math.round((Math.max(0, world.height[at] - dike.ground[n]) / DIKES.most) * 255));
    more--;
  }
  land.refresh(s);
  effects.burst('dust', x, y, 0.5);
  effects.sound('dig', x, y, 0.5, s.rng.range(0.92, 1.08));
}
