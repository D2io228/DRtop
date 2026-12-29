import { BUILDING, CITY, MIND, secondsToTicks, THINK_EVERY, TICKS_PER_SECOND, TOGETHER, TOWN } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { FLAG, STATE } from '../sim/Creatures';
import { WALK } from '../sim/Kinds';
import { leave } from '../sim/Shelter';
import { face, go, goToward, idle, stay } from '../sim/Travel';
import { STAND, type Building } from '../world/Building';
import { converse } from '../folk/Ties';
import { doorX, doorY, serve, storageFor, type City } from './City';
import { WAY, walkTo } from './Walk';

/** Share of loneliness that half a second of talk takes away. */
const CHAT = THINK_EVERY / TICKS_PER_SECOND / TOGETHER.chat;

/** Through the door: nobody sees what happens inside, but the chimney smokes. */
export function enter(s: Sim, i: number, b: Building): void {
  const { pool } = s.animals;
  stay(s, i);
  pool.x[i] = pool.prevX[i] = doorX(s.world, b);
  pool.y[i] = pool.prevY[i] = doorY(s.world, b);
  pool.vx[i] = pool.vy[i] = 0;
  pool.state[i] = STATE.indoors;
  pool.inside[i] = b.id;
  b.inside++;
  s.effects.sound('door', pool.x[i], pool.y[i]);
}

/** The house where a person lives, if it stands. */
export function homeOf(s: Sim, i: number): Building | null {
  const { pool } = s.animals;
  const b = pool.home[i] === 0 ? null : s.world.buildings[pool.home[i]];
  return b && b.city === pool.city[i] && b.stand === STAND.whole ? b : null;
}

/** Takes a seat at home or by the fire and eats from the stores of the city. */
export function dine(s: Sim, i: number, city: City): void {
  const { pool } = s.animals;
  if (pool.state[i] === STATE.dine || pool.state[i] === STATE.indoors) {
    if (s.tick < pool.until[i]) return;
    const meal = serve(city, pool.hunger[i] / CITY.meal);
    pool.hunger[i] = Math.max(0, pool.hunger[i] - meal * CITY.meal);
    leave(s, i);
    pool.state[i] = STATE.wander;
    return;
  }
  const table = homeOf(s, i) ?? storageFor(city, 0, pool.x[i], pool.y[i]);
  const open = !table || table.type === BUILDING.hearth;
  const x = table && !open ? doorX(s.world, table) : city.x + Math.cos(i) * 1.3;
  const y = table && !open ? doorY(s.world, table) : city.y + Math.sin(i) * 1.1;
  const way = walkTo(s, i, x, y, 0.45);
  if (way === WAY.going) return;
  if (table && !open && way === WAY.there) enter(s, i, table);
  else {
    pool.state[i] = STATE.dine;
    face(s, i, city.x);
  }
  pool.until[i] = s.tick + secondsToTicks(CITY.table);
}

/** Goes home to bed. Returns false when there is none: then the ground must do. */
export function retire(s: Sim, i: number): boolean {
  const { pool } = s.animals;
  if (pool.state[i] === STATE.indoors) return true;
  const home = homeOf(s, i);
  if (!home || home.type === BUILDING.hearth) return false;
  const way = walkTo(s, i, doorX(s.world, home), doorY(s.world, home), 0.45);
  if (way === WAY.blocked) return false;
  if (way === WAY.there) enter(s, i, home);
  return true;
}

/** A word with the others on the plaza. */
export function chat(s: Sim, i: number, city: City): void {
  const { rng } = s;
  const { pool, hash } = s.animals;
  pool.state[i] = STATE.wander;
  const angle = (i * 2.4) % (Math.PI * 2);
  const reach = 0.6 + ((i * 7) % 10) * 0.12;
  // Some always sit before the tavern.
  const inn = city.joy > 0 && i % TOWN.taproom === 0 ? city.buildings.find((b) => b.type === BUILDING.tavern && b.stand === STAND.whole) : undefined;
  const [mx, my] = inn ? [inn.x + inn.w / 2, inn.y + inn.h + 1.4] : [city.x, city.y];
  if (walkTo(s, i, mx + Math.cos(angle) * (inn ? reach : 1.6 + reach), my + Math.sin(angle) * (inn ? reach * 0.5 : 1.3 + reach * 0.7), 0.7) === WAY.going) return;
  const row = hash.low(pool.y[i], 0) * hash.cols;
  const cell = row + hash.low(pool.x[i], 0);
  const alone = hash.start[cell + 1] - hash.start[cell] < 2;
  face(s, i, city.x);
  // Talking to oneself helps only half as much.
  pool.lonely[i] = Math.max(0, pool.lonely[i] - CHAT * (alone ? 0.5 : 1));
  if (rng.float() >= TOGETHER.speaks) return;
  if (alone) s.effects.burst('talk', pool.x[i], pool.y[i], 1, 1.1);
  else converse(s, i, cell);
}

/** Nothing to do: a few steps around the plaza, children in a run. */
export function loiter(s: Sim, i: number, x: number, y: number, child: boolean): void {
  const { rng } = s;
  const { pool } = s.animals;
  if (!idle(s, i)) return;
  const standing = (pool.flags[i] & FLAG.still) !== 0;
  if (standing && s.tick < pool.until[i]) return;
  if (!standing) {
    stay(s, i);
    pool.until[i] = s.tick + secondsToTicks(rng.range(MIND.linger[0], MIND.linger[1]) * (child ? 0.4 : 1));
    return;
  }
  const spread = TOGETHER.spread;
  const tx = x + rng.range(-spread, spread);
  const ty = y + rng.range(-spread, spread) * 0.8;
  const pace = WALK[pool.species[i]] * (child ? 1.5 : 0.75);
  if (!go(s, i, tx, ty, pace, 12)) goToward(s, i, tx - pool.x[i], ty - pool.y[i], 3, pace, MIND.patience);
}
