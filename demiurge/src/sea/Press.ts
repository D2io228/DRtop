import { ARMY, SHIP_DEFS, NAVY } from '../engine/config';
import { doorX, doorY, foodOf, type City } from '../civ/City';
import { provide } from '../civ/trades/trade';
import { WAY, walkTo } from '../civ/Walk';
import { dropWork } from '../civ/Work';
import type { Sim } from '../engine/Sim';
import { ACTION, STATE } from '../sim/Creatures';
import { leave } from '../sim/Shelter';
import { stay } from '../sim/Travel';
import { callUp } from '../war/Levy';
import { JOB } from '../engine/config';
import { board } from './Crews';
import { AFLOAT, ORDER } from './Fleet';
import { turnTo } from './Orders';

/**
 * How warships find their crews. Whoever is called has the handle of the ship in `pool.boat` as a
 * negative number until they are on board: like a crew they do nothing else, but they walk.
 */

/** Calls hands to a warship. Returns how many come; 0 = there are not enough. */
export function summon(s: Sim, b: number, c: City): number {
  const { fleet } = s.boats;
  const { pool } = s.animals;
  const [least, most] = SHIP_DEFS[fleet.model[b]].crew;
  const wanted = Math.min(most, Math.floor(c.adults * NAVY.ships.crew));
  const all = callUp(s, c);
  if (wanted < least || all.length < least) return 0;
  // Half of them know how to fight, the others how to row.
  const soldiers = all.filter(({ i }) => pool.job[i] === JOB.soldier);
  const others = all.filter(({ i }) => pool.job[i] !== JOB.soldier).sort((p, q) => Number(pool.job[q.i] === JOB.fisher) - Number(pool.job[p.i] === JOB.fisher));
  const hands = [...soldiers.slice(0, Math.ceil(wanted / 2)), ...others, ...soldiers.slice(Math.ceil(wanted / 2))].slice(0, wanted);
  for (const { i } of hands) {
    leave(s, i);
    if (pool.job[i] !== JOB.soldier) dropWork(s, i);
    stay(s, i);
    pool.tries[i] = 0;
    pool.boat[i] = -fleet.handle(b);
  }
  fleet.called[b] = hands.length;
  fleet.calledAt[b] = s.tick;
  return hands.length;
}

/** One thought of somebody who has been called: to the pier, and up the plank. */
export function report(s: Sim, i: number): void {
  const { fleet } = s.boats;
  const { pool } = s.animals;
  const b = fleet.resolve(-pool.boat[i]);
  const c = s.cities.get(pool.city[i]);
  const dock = b < 0 ? null : s.world.buildings[fleet.dock[b]];
  if (!c || !dock || fleet.city[b] !== c.id || (fleet.state[b] !== AFLOAT.moored && fleet.state[b] !== AFLOAT.boarding) || fleet.benches(b) <= 0) return excuse(s, i);
  pool.state[i] = STATE.wander;
  pool.action[i] = ACTION.work;
  const way = walkTo(s, i, doorX(s.world, dock) + ((i % 3) - 1) * 0.4, doorY(s.world, dock), 0.9, ARMY.catchUp);
  if (way === WAY.blocked) return excuse(s, i);
  if (way === WAY.going) return;
  if (foodOf(c) >= 1) provide(s, i, c, NAVY.ships.packs);
  pool.boat[i] = 0;
  if (!board(s, b, i) || fleet.state[b] !== AFLOAT.moored) return;
  turnTo(s, b, AFLOAT.boarding, ORDER.none);
  fleet.trip[b] = ORDER.guard;
}

/** They are not needed, or cannot get there. */
export function excuse(s: Sim, i: number): void {
  const { pool } = s.animals;
  pool.boat[i] = 0;
  pool.tries[i] = 0;
}
