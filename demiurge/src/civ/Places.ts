import { BUILDING, BUILDING_DEFS, GOOD, JOB } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { STAND, type Building } from '../world/Building';
import type { City } from './City';
import { goalOf, veinNear } from './Supply';

/** Trades that need a place to work at, and the buildings that offer it. */
const PLACES: ReadonlyMap<number, readonly number[]> = new Map([
  [JOB.farmer, [BUILDING.farm]],
  [JOB.miner, [BUILDING.quarry, BUILDING.mine]],
  [JOB.smith, [BUILDING.smithy]],
  [JOB.trader, [BUILDING.market]],
  [JOB.scholar, [BUILDING.temple]],
  [JOB.fisher, [BUILDING.dock]],
  [JOB.soldier, [BUILDING.barracks]],
]);

/** Those who work without a place as well, only better with one. */
const HANDY = JOB.fisher;

/** How urgently a place needs people, whoever works there already; 0 = not at all. */
function call(s: Sim, c: City, b: Building): number {
  if (b.stand !== STAND.whole) return 0;
  switch (b.type) {
    case BUILDING.farm:
      return b.land.length > 0 ? 1 : 0;
    case BUILDING.quarry:
      return Math.max(0, 1.5 - c.stock[GOOD.stone] / Math.max(1, goalOf(c, GOOD.stone)));
    case BUILDING.mine:
      return veinNear(s, c, b) < 0 ? 0 : Math.max(0.3, 1.4 - c.stock[GOOD.ore] / Math.max(1, goalOf(c, GOOD.ore)));
    default:
      return 1;
  }
}

const isFull = (b: Building): boolean => b.people >= BUILDING_DEFS[b.type].staff;

/** People that could work in a trade right now. */
export function openPlaces(s: Sim, c: City, job: number): number {
  const types = PLACES.get(job);
  if (!types || job === HANDY) return Infinity;
  let n = 0;
  for (const b of c.buildings) if (types.includes(b.type) && call(s, c, b) > 0) n += BUILDING_DEFS[b.type].staff;
  return n;
}

/** Those who have a place keep it as long as it needs them. */
export function keepsPlace(s: Sim, c: City, i: number): boolean {
  const { pool } = s.animals;
  const types = PLACES.get(pool.job[i]);
  if (!types) return true;
  const b = s.world.buildings[pool.work[i]];
  if (!b || b.city !== c.id || !types.includes(b.type) || isFull(b) || call(s, c, b) <= 0) return pool.job[i] === HANDY && takesPlace(s, c, i, HANDY);
  b.people++;
  return true;
}

/** Finds a place for somebody new, the most urgent one first. */
export function takesPlace(s: Sim, c: City, i: number, job: number): boolean {
  const types = PLACES.get(job);
  if (!types) return true;
  let best: Building | null = null;
  let most = 0;
  for (const b of c.buildings) {
    if (!types.includes(b.type) || isFull(b)) continue;
    const urgency = call(s, c, b) - b.people * 0.1;
    if (urgency <= most) continue;
    most = urgency;
    best = b;
  }
  if (!best) {
    s.animals.pool.work[i] = 0;
    return job === HANDY;
  }
  best.people++;
  s.animals.pool.work[i] = best.id;
  return true;
}
