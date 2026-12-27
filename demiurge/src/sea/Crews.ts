import { BOAT, CITY, FISHING, GOOD, JOB, SAILING, STEP } from '../engine/config';
import { doorX, doorY } from '../civ/City';
import type { Sim } from '../engine/Sim';
import { ACTION, FLAG, STATE } from '../sim/Creatures';
import { passable } from '../sim/Ground';
import { leave } from '../sim/Shelter';
import { stay } from '../sim/Travel';
import { AFLOAT } from './Fleet';
import { report } from './Press';

/**
 * Whoever is on board has the state `indoors` and the number of the boat in `pool.boat`: nobody
 * sees, meets or calls them. Their body travels with the boat, so that they can be found.
 */

/** Goes on board. False if there is no bench left. */
export function board(s: Sim, b: number, i: number): boolean {
  const { fleet } = s.boats;
  const { pool } = s.animals;
  if (fleet.crew[b] >= SAILING.seats || pool.boat[i] !== 0) return false;
  leave(s, i);
  stay(s, i);
  pool.boat[i] = fleet.handle(b);
  pool.state[i] = STATE.indoors;
  pool.load[i] = 0;
  pool.x[i] = pool.prevX[i] = fleet.x[b];
  pool.y[i] = pool.prevY[i] = fleet.y[b];
  pool.z[i] = 0;
  fleet.seats[b * SAILING.seats + fleet.crew[b]++] = pool.handle(i);
  if (fleet.called[b] > 0) fleet.called[b]--;
  return true;
}

/** Slot of somebody on board, or -1 if that bench is empty by now. */
export function mate(s: Sim, b: number, seat: number): number {
  const { fleet } = s.boats;
  const { pool } = s.animals;
  const i = pool.resolve(fleet.seats[b * SAILING.seats + seat]);
  return i >= 0 && pool.boat[i] === fleet.handle(b) && pool.state[i] !== STATE.dead ? i : -1;
}

/** Counts who is still there, and closes the gaps. */
export function muster(s: Sim, b: number): number {
  const { fleet } = s.boats;
  const { pool } = s.animals;
  const from = b * SAILING.seats;
  let n = 0;
  for (let seat = 0; seat < fleet.crew[b]; seat++) {
    if (mate(s, b, seat) >= 0) fleet.seats[from + n++] = fleet.seats[from + seat];
    else {
      // Those who died on board are given to the sea.
      const i = pool.resolve(fleet.seats[from + seat]);
      if (i >= 0 && pool.boat[i] === fleet.handle(b)) pool.boat[i] = 0;
    }
  }
  fleet.crew[b] = n;
  return n;
}

/** The bodies of the crew are where the boat is. */
export function carry(s: Sim, b: number): void {
  const { fleet } = s.boats;
  const { pool } = s.animals;
  for (let seat = 0; seat < fleet.crew[b]; seat++) {
    const i = mate(s, b, seat);
    if (i < 0) continue;
    pool.x[i] = fleet.x[b];
    pool.y[i] = fleet.y[b];
  }
}

/** Half a second on board: a bite from the bag or from the nets, and a nap when it is somebody else's turn. */
export function crewman(s: Sim, i: number): void {
  const { fleet } = s.boats;
  const { pool } = s.animals;
  if (pool.boat[i] < 0) return report(s, i);
  const b = fleet.resolve(pool.boat[i]);
  if (b < 0) {
    // There is no boat any more: whoever is still here has to swim.
    leave(s, i);
    return;
  }
  pool.state[i] = STATE.indoors;
  pool.action[i] = ACTION.work;
  pool.energy[i] = Math.min(1, Math.max(0.35, pool.energy[i] + 0.002));
  if (pool.hunger[i] <= CITY.hungry) return;
  let meal = Math.min(pool.rations[i], pool.hunger[i] / CITY.meal);
  pool.rations[i] -= meal;
  if (meal === 0 && fleet.good[b] === GOOD.fish) {
    meal = Math.min(fleet.load[b], pool.hunger[i] / CITY.meal);
    fleet.load[b] -= meal;
  }
  // Warriors have no nets, but on a long watch somebody always holds a line over the side.
  if (meal === 0 && fleet.kind[b] >= BOAT.warship && fleet.state[b] > AFLOAT.boarding) meal = angle(s, fleet.x[b], fleet.y[b], pool.hunger[i] / CITY.meal);
  pool.hunger[i] = Math.max(0, pool.hunger[i] - meal * CITY.meal);
}

/** Takes so much fish from the water at a point, if there is any. Returns the food. */
function angle({ world }: Sim, x: number, y: number, want: number): number {
  const tile = world.at(x, y);
  const got = tile < 0 ? 0 : Math.min(want * FISHING.perFood, Math.max(0, world.fish[tile] - FISHING.leaves));
  if (got > 0) world.fish[tile] -= got;
  return got / FISHING.perFood;
}

/** One of the crew steps onto dry ground at (x, y). */
export function goAshore(s: Sim, i: number, x: number, y: number): void {
  const { pool } = s.animals;
  leave(s, i);
  stay(s, i);
  pool.step[i] = STEP.none;
  pool.action[i] = ACTION.wander;
  pool.flags[i] |= FLAG.still;
  pool.x[i] = pool.prevX[i] = x;
  pool.y[i] = pool.prevY[i] = y;
}

/** Everybody leaves the boat at its dock; fishers carry the first baskets up to the store. */
export function landAtDock(s: Sim, b: number): void {
  const { fleet } = s.boats;
  const { pool } = s.animals;
  const dock = s.world.buildings[fleet.dock[b]];
  if (!dock) return;
  const n = fleet.crew[b];
  for (let seat = 0; seat < n; seat++) {
    const i = mate(s, b, seat);
    if (i < 0) continue;
    goAshore(s, i, doorX(s.world, dock) + (seat - (n - 1) / 2) * 0.5, doorY(s.world, dock) + 0.15);
    if (fleet.good[b] !== GOOD.fish || fleet.load[b] < 1) continue;
    const basket = Math.min(FISHING.basket, fleet.load[b]);
    fleet.load[b] -= basket;
    pool.task[i] = JOB.fisher;
    pool.step[i] = STEP.haul;
    pool.carry[i] = GOOD.fish;
    pool.load[i] = basket;
    pool.tries[i] = 0;
    pool.action[i] = ACTION.work;
    pool.state[i] = STATE.work;
  }
  fleet.crew[b] = 0;
}

/** Everybody climbs out onto the nearest land, if there is any close by. Returns false if there is none. */
export function landOnBeach(s: Sim, b: number, reach = 5): boolean {
  const { fleet } = s.boats;
  const { world } = s;
  const cx = Math.floor(fleet.x[b]);
  const cy = Math.floor(fleet.y[b]);
  let best = -1;
  let least = Infinity;
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const d = dx * dx + dy * dy;
      if (d >= least || !world.inside(cx + dx, cy + dy) || !passable(world, (cy + dy) * world.w + cx + dx, false)) continue;
      least = d;
      best = (cy + dy) * world.w + cx + dx;
    }
  }
  if (best < 0) return false;
  for (let seat = 0; seat < fleet.crew[b]; seat++) {
    const i = mate(s, b, seat);
    if (i >= 0) goAshore(s, i, (best % world.w) + 0.3 + (seat % 3) * 0.2, ((best / world.w) | 0) + 0.35 + (seat % 2) * 0.3);
  }
  fleet.crew[b] = 0;
  return true;
}

/** Is somebody out at sea, and not only waiting at the quay? */
export function atSea(s: Sim, i: number): boolean {
  const b = s.boats.fleet.resolve(s.animals.pool.boat[i]);
  return b >= 0 && s.boats.fleet.state[b] > AFLOAT.boarding;
}
