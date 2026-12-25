import { ARM, BATTLE, JOB, SIEGE, STEP } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { doorX, doorY } from '../civ/City';
import { fight, reachOf } from '../civ/Combat';
import { WAY, walkTo } from '../civ/Walk';
import { STATE } from '../sim/Creatures';
import { lineIsFree } from '../sim/Ground';
import { WALK } from '../sim/Kinds';
import { face, go, stay } from '../sim/Travel';
import { lengthOf, lineOf, type Army } from './Army';
import { seek } from './Seek';
import { seatOf, SIEGE_PHASE, type Engine, type Siege } from './Siege';
import { bagFrom, torch } from './Spoils';

/** Archers of the besiegers per rank. */
const RANK = 9;
const place = { x: 0, y: 0 };

/** One thought of somebody before the wall, or behind it. */
export function besiege(s: Sim, i: number, army: Army): void {
  const { pool } = s.animals;
  const siege = s.sieges.of(army.goal);
  const lays = siege?.army === army.id && siege.begun !== 0;
  const bow = (pool.arm[i] & ARM.bow) !== 0;
  if (siege && lays && siege.phase === SIEGE_PHASE.sack) return plunder(s, i, siege, army);
  const { engine, place: spot } = siege && lays && siege.phase < SIEGE_PHASE.storm ? seatOf(siege, pool.post[i]) : { engine: null, place: 0 };
  const foe = seek(s, i, bow && !engine ? Math.max(BATTLE.guard, reachOf(s, i)) : BATTLE.guard);
  // Nobody runs their head against a wall because somebody stands behind it.
  if (foe >= 0 && (bow || lineIsFree(s.world, pool.x[i], pool.y[i], pool.x[foe], pool.y[foe], false))) return fight(s, i, foe);
  pool.state[i] = STATE.wander;
  if (engine) return serve(s, i, engine, spot);
  const n = army.people - pool.post[i];
  if (bow && siege?.garrison === army.id && siege.nests.length > n * 2 && n >= 0) {
    place.x = siege.nests[n * 2];
    place.y = siege.nests[n * 2 + 1];
  } else if (bow && siege && lays && siege.phase === SIEGE_PHASE.batter && army.along >= lengthOf(army) && n >= 0) {
    const off = ((n % RANK) - (RANK - 1) / 2) * 0.95;
    const away = SIEGE.bows + Math.floor(n / RANK) * 0.9;
    place.x = siege.gx - army.dx * away - army.dy * off;
    place.y = siege.gy - army.dy * away + army.dx * off;
  } else lineOf(army, pool.post[i], place);
  step(s, i, place.x, place.y, army.dx);
}

function step(s: Sim, i: number, x: number, y: number, dx: number): void {
  const { pool } = s.animals;
  const d = Math.hypot(x - pool.x[i], y - pool.y[i]);
  if (d < 0.4) {
    stay(s, i);
    face(s, i, pool.x[i] + dx);
    return;
  }
  const walk = WALK[pool.species[i]];
  if (!go(s, i, x, y, Math.min(walk * 1.4, Math.max(walk * 0.4, d * 2)), 2 + (d * 2) / walk)) stay(s, i);
}

/** Builds, pushes and serves an engine. */
function serve(s: Sim, i: number, engine: Engine, spot: number): void {
  const { pool } = s.animals;
  // Two on each side of a ram; behind a catapult.
  const deep = engine.kind === 0 ? -0.35 - Math.floor(spot / 2) * 0.75 : spot === 2 ? 0.1 : -1.1;
  const off = (spot % 2 === 0 ? 1 : -1) * (spot === 2 && engine.kind !== 0 ? 1.1 : engine.kind === 0 ? 0.8 : 0.45);
  const x = engine.x + engine.dx * deep - engine.dy * off;
  const y = engine.y + engine.dy * deep + engine.dx * off;
  const d = Math.hypot(x - pool.x[i], y - pool.y[i]);
  if (d < 1.3) {
    engine.seen[spot] = s.tick;
    engine.hand = pool.handle(i);
  }
  const rolls = engine.built >= 1 && engine.along < engine.way.length / 2 - 1;
  if (d > 0.45 || rolls) return step(s, i, x + (rolls ? engine.dx * 0.4 : 0), y + (rolls ? engine.dy * 0.4 : 0), engine.dx);
  stay(s, i);
  face(s, i, engine.x + engine.dx);
  pool.state[i] = STATE.work;
  pool.task[i] = JOB.builder;
  pool.step[i] = STEP.labor;
  if (engine.built >= 1) return;
  s.effects.burst('chips', engine.x, engine.y, 0.5, 0.5);
  if (s.rng.float() < 0.5) s.effects.sound('hammer', engine.x, engine.y, 0.5, s.rng.range(0.85, 1));
}

/** From door to door, with a sack and a torch. */
function plunder(s: Sim, i: number, siege: Siege, army: Army): void {
  const { pool } = s.animals;
  const c = s.cities.get(siege.city);
  pool.state[i] = STATE.wander;
  pool.step[i] = STEP.none;
  if (!c || c.buildings.length === 0 || pool.post[i] === 1 || (c.held !== army.kingdom && !siege.razed)) {
    lineOf(army, pool.post[i], place);
    return step(s, i, place.x, place.y, army.dx);
  }
  const b = c.buildings[(pool.post[i] * 7 + pool.strokes[i]) % c.buildings.length];
  const way = walkTo(s, i, doorX(s.world, b), doorY(s.world, b), 0.8, 1.4);
  if (way === WAY.going) return;
  if (way === WAY.there) {
    pool.state[i] = STATE.work;
    pool.task[i] = JOB.soldier;
    pool.step[i] = STEP.labor;
    s.effects.burst('chips', doorX(s.world, b), doorY(s.world, b) - 0.3, 1, 0.6);
    if (pool.load[i] === 0) bagFrom(s, i, c);
    if (siege.torches > 0 && s.rng.float() < SIEGE.torch) {
      siege.torches--;
      torch(s, b);
    }
    if (s.rng.float() < 0.6) return;
  }
  pool.strokes[i] = (pool.strokes[i] + 1) & 63;
  pool.tries[i] = 0;
}
