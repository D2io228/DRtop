import { ARTISANS, BUILDING, BUILDING_DEFS, GOOD, JOB, PRIESTS, RECIPE_LIST } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { STAND, type Building } from '../world/Building';
import type { City } from './City';
import { goalOf, veinNear } from './Supply';
import { craftFor } from './trades/artisan';

/** Trades that need a place to work at, and the buildings that offer it. */
const PLACES: ReadonlyMap<number, readonly number[]> = new Map<number, readonly number[]>([
  [JOB.farmer, [BUILDING.farm]],
  [JOB.miner, [BUILDING.quarry, BUILDING.mine]],
  [JOB.smith, [BUILDING.smithy]],
  [JOB.trader, [BUILDING.market]],
  [JOB.banker, [BUILDING.bank]],
  ...ARTISANS.map((job) => [job, [...new Set(RECIPE_LIST.filter((one) => one.job === job).map(({ at }) => at))]] as const),
  [JOB.scholar, [BUILDING.university, BUILDING.academy, BUILDING.school, BUILDING.temple, BUILDING.monastery]],
  [JOB.priest, [BUILDING.cathedral, BUILDING.temple, BUILDING.monastery]],
  [JOB.fisher, [BUILDING.dock]],
  [JOB.groom, [BUILDING.stable]],
  [JOB.official, [BUILDING.court, BUILDING.treasury, BUILDING.governor]],
  [JOB.soldier, [BUILDING.barracks]],
]);

/** Those who work without a place as well, only better with one. */
const HANDY = JOB.fisher;

/** How urgently a place needs people, whoever works there already; 0 = not at all. */
function call(s: Sim, c: City, b: Building, job: number): number {
  if (b.stand !== STAND.whole) return 0;
  switch (b.type) {
    case BUILDING.farm:
      return b.land.length > 0 ? 1 : 0;
    case BUILDING.quarry:
      return Math.max(0, 1.5 - c.stock[GOOD.stone] / Math.max(1, goalOf(c, GOOD.stone)));
    case BUILDING.mine:
      return veinNear(s, c, b) < 0 ? 0 : Math.max(0.3, 1.4 - c.stock[GOOD.ore] / Math.max(1, goalOf(c, GOOD.ore)));
    default:
      // A workshop without boards, or full of what it makes, can wait for better days.
      return !ARTISANS.includes(job) || craftFor(s, c, job, b.type) ? 1 : IDLE;
  }
}

/** How urgently a workshop needs people while there is nothing to do. */
const IDLE = 0.15;

/** Under these roofs desks and altars stand side by side. */
const SHARED: ReadonlySet<number> = new Set([BUILDING.temple, BUILDING.monastery]);
const seats = (b: Building, job: number): number => (job === JOB.priest ? PRIESTS.most : BUILDING_DEFS[b.type].staff - (job === JOB.scholar && SHARED.has(b.type) ? PRIESTS.most : 0));
/** Nobody can preach what they do not believe. */
const fits = (s: Sim, c: City, i: number, job: number): boolean => job !== JOB.priest || (c.faith !== 0 && s.folk.of(s, i).faith === c.faith);
const isFull = (b: Building): boolean => b.people >= BUILDING_DEFS[b.type].staff;

/** People that could work in a trade right now. */
export function openPlaces(s: Sim, c: City, job: number): number {
  const types = PLACES.get(job);
  if (!types || job === HANDY) return Infinity;
  let n = 0;
  for (const b of c.buildings) if (types.includes(b.type) && call(s, c, b, job) > 0) n += seats(b, job);
  return n;
}

/** Where they are wanted most: the fewer are there already the better. */
function bestPlace(s: Sim, c: City, types: readonly number[], job: number): Building | null {
  let best: Building | null = null;
  let most = 0;
  for (const b of c.buildings) {
    if (!types.includes(b.type) || isFull(b)) continue;
    const urgency = call(s, c, b, job) - b.people * 0.1;
    if (urgency <= most) continue;
    most = urgency;
    best = b;
  }
  return best;
}

/** Those who have a place keep it as long as it needs them. */
export function keepsPlace(s: Sim, c: City, i: number): boolean {
  const { pool } = s.animals;
  const job = pool.job[i];
  const types = PLACES.get(job);
  if (!types) return true;
  if (!fits(s, c, i, job)) return false;
  const b = s.world.buildings[pool.work[i]];
  const need = !b || b.city !== c.id || !types.includes(b.type) || isFull(b) ? 0 : call(s, c, b, job);
  if (!b || need <= 0) return job === HANDY && takesPlace(s, c, i, HANDY);
  // One trade, several roofs: the carpenter goes from the saw to the carts once there are boards enough.
  const other = types.length > 1 && ARTISANS.includes(job) ? bestPlace(s, c, types, job) : null;
  const place = other && call(s, c, other, job) - other.people * 0.1 > need - b.people * 0.1 + 0.05 ? other : b;
  pool.work[i] = place.id;
  place.people++;
  return true;
}

/** Finds a place for somebody new, the most urgent one first. */
export function takesPlace(s: Sim, c: City, i: number, job: number): boolean {
  const types = PLACES.get(job);
  if (!types) return true;
  if (!fits(s, c, i, job)) return false;
  const best = bestPlace(s, c, types, job);
  if (!best) {
    s.animals.pool.work[i] = 0;
    return job === HANDY;
  }
  best.people++;
  s.animals.pool.work[i] = best.id;
  return true;
}
