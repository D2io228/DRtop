import { ARMY, SAILING } from '../engine/config';
import { doorX, doorY } from '../civ/City';
import { WAY, walkTo } from '../civ/Walk';
import type { Sim } from '../engine/Sim';
import { board } from '../sea/Crews';
import { AFLOAT, ORDER } from '../sea/Fleet';
import { turnTo } from '../sea/Orders';
import { stay } from '../sim/Travel';
import type { Army } from './Army';
import { LEG, type Landing, type Voyage } from './Voyage';

/** Tiles from the door of the pier, or from the bow of a boat, at which somebody gets on. */
const REACH = 1.1;
/** Tiles from the boat from which somebody goes straight to it, and marks of the way walked in one go. */
const STRAIGHT = 4;
const HOP = 4;
/** Tiles from its place on the beach at which a boat without a crew is out of reach. */
const STRAYS = 3;

/** One thought of somebody at the edge of the water. Returns false when they simply follow the banner. */
export function wade(s: Sim, i: number, army: Army): boolean {
  const { voyage } = army;
  const { pool } = s.animals;
  if (!voyage || voyage.leg === LEG.port || voyage.leg === LEG.ashore || voyage.leg === LEG.back || voyage.leg === LEG.land) return false;
  if (voyage.leg === LEG.home) stay(s, i);
  // The others have sailed.
  else if (voyage.leg === LEG.sail) pool.post[i] = 0;
  else goAboard(s, i, army, voyage);
  return true;
}

/** The mark of a way that is a few steps ahead of a point, or -1 close to its end. */
function ahead(way: Float32Array, x: number, y: number): number {
  let best = 0;
  let least = Infinity;
  for (let k = 0; k < way.length / 2; k++) {
    const d = (way[k * 2] - x) ** 2 + (way[k * 2 + 1] - y) ** 2;
    if (d > least) continue;
    least = d;
    best = k;
  }
  // Whoever has strayed comes back to it first.
  const next = best + (least > HOP ** 2 ? 0 : HOP);
  return next < way.length / 2 - 1 ? next : -1;
}

/** Does a boat lie where people can get on? Without a crew it does so until the wind takes it away. */
function waiting({ boats: { fleet } }: Sim, b: number, landing: Landing | undefined): boolean {
  const state = fleet.state[b];
  if (state === AFLOAT.adrift) return landing !== undefined && Math.hypot(fleet.x[b] - landing.x, fleet.y[b] - landing.y) < STRAYS;
  return state === AFLOAT.moored || state === AFLOAT.boarding || state === AFLOAT.work;
}

/** Walks to the pier, or to the bow of a boat on the beach, and gets on. */
function goAboard(s: Sim, i: number, army: Army, voyage: Voyage): void {
  const { fleet } = s.boats;
  const { pool } = s.animals;
  const n = voyage.boats.length;
  let [boat, spot] = [-1, 0];
  // Everybody has their own boat; whoever finds it full takes the next one.
  for (let k = 0; k < n && boat < 0; k++) {
    const at = (Math.max(0, pool.post[i] - 1) + k) % n;
    const b = fleet.resolve(voyage.boats[at]);
    if (b >= 0 && fleet.crew[b] < SAILING.seats && waiting(s, b, voyage.landings[at])) [boat, spot] = [b, at];
  }
  if (boat < 0) {
    pool.post[i] = 0;
    return;
  }
  const dock = s.world.buildings[voyage.lane.dock];
  const out = voyage.leg === LEG.board;
  const x = out ? voyage.landings[spot].dryX : dock ? doorX(s.world, dock) : pool.x[i];
  const y = out ? voyage.landings[spot].dryY : dock ? doorY(s.world, dock) : pool.y[i];
  const mark = Math.hypot(x - pool.x[i], y - pool.y[i]) < STRAIGHT ? -1 : ahead(army.way, pool.x[i], pool.y[i]);
  if (mark >= 0) {
    // Between houses they follow the way the banner has come.
    if (walkTo(s, i, army.way[mark * 2], army.way[mark * 2 + 1], 1, ARMY.catchUp) === WAY.blocked) pool.post[i] = 0;
    return;
  }
  const way = walkTo(s, i, x + ((i % 3) - 1) * 0.4, y, REACH, ARMY.catchUp);
  if (way === WAY.blocked) pool.post[i] = 0;
  if (way !== WAY.there || !board(s, boat, i)) return;
  if (out) s.effects.burst('droplets', x, y, 0.4);
  // Those who watched it have fallen: it is taken over by whoever comes back first.
  if (fleet.state[boat] === AFLOAT.adrift) turnTo(s, boat, AFLOAT.work, ORDER.ferry);
  if (fleet.state[boat] !== AFLOAT.moored) return;
  turnTo(s, boat, AFLOAT.boarding, ORDER.none);
  fleet.trip[boat] = ORDER.ferry;
}
