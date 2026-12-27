import { ARMY, BATTLE, CITY, MIND, secondsToTicks, THINK_EVERY, TICKS_PER_SECOND } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { foodOf, hungerOf, radiusOf, serve, type City } from '../civ/City';
import { travelTo, WAY } from '../civ/Walk';
import { FLAG, STATE } from '../sim/Creatures';
import { paceAt } from '../sim/Ground';
import { RUN, WALK } from '../sim/Kinds';
import { face, go, goToward, idle, stay } from '../sim/Travel';
import { camping, lined, placeOf, STAGE, type Army } from './Army';
import { wade } from './Boarding';
import { besiege } from './Duties';
import { overThere } from './Voyage';

/** Seconds from one thought to the place where the next one finds a marching person. */
const AHEAD = (THINK_EVERY * 1.4) / TICKS_PER_SECOND;
const FLEES = secondsToTicks(BATTLE.flees);
/** Tiles from which somebody walks from mark to mark instead of straight to their place. */
const FAR = 26;
const place = { x: 0, y: 0 };

/** One thought of somebody in an army. */
export function march(s: Sim, i: number, home: City | null): void {
  const { pool } = s.animals;
  const army = s.armies.get(pool.army[i]);
  if (!army || !home || home.realm !== army.kingdom) return s.armies.dismiss(s, i);
  pool.state[i] = STATE.wander;
  if (pool.hunger[i] > ARMY.eats) eat(s, i, army);
  if (pool.health[i] < ARMY.hurt) pool.post[i] = 0;
  if (army.stage === STAGE.rout && s.tick - army.since < FLEES) return run(s, i, army);
  if (pool.post[i] === 0 || army.stage === STAGE.disband) return goHome(s, i, home);
  if (army.voyage && wade(s, i, army)) return;
  const battle = s.battles.get(army.battle);
  if (battle) return s.battles.follow(s, i, army, battle);
  if (lined(army) && !army.camps) return besiege(s, i, army);
  if (army.camps) camping(army, pool.post[i], place);
  else placeOf(army, pool.post[i], AHEAD, place);
  const d = Math.hypot(place.x - pool.x[i], place.y - pool.y[i]);
  if (army.speed === 0 && d < (army.camps ? 0.8 : 0.35)) return halt(s, i, army);
  if (d > FAR) return catchUp(s, i, army);
  const walk = WALK[pool.species[i]];
  const pace = Math.min(walk * ARMY.catchUp, Math.max(walk * 0.3, d / AHEAD / paceAt(s.world, s.world.at(pool.x[i], pool.y[i]), pool.species[i])));
  if (go(s, i, place.x, place.y, army.speed === 0 ? Math.min(walk, pace) : pace, 2 + (d * 2) / pace)) return;
  // The place itself cannot be reached: under a tree, in a pond. The banner can.
  if (idle(s, i)) go(s, i, army.x, army.y, walk, 6);
}

/** Away from here, each a little differently. */
function run(s: Sim, i: number, army: Army): void {
  const { rng } = s;
  const { pool } = s.animals;
  pool.state[i] = STATE.flee;
  if (!idle(s, i) && (pool.flags[i] & FLAG.still) === 0) return;
  if (rng.float() < 0.4) s.effects.burst('sweat', pool.x[i], pool.y[i], 1, 0.9);
  goToward(s, i, army.dx + rng.range(-0.35, 0.35), army.dy + rng.range(-0.35, 0.35), 7, RUN[pool.species[i]] * (pool.stamina[i] > 0 ? 0.92 : 0.7), MIND.panic);
}

/** A bite without leaving the ranks: friends bring it to the road, elsewhere it comes from the bag. */
function eat(s: Sim, i: number, army: Army): void {
  const { pool } = s.animals;
  const want = pool.hunger[i] / CITY.meal;
  const host = s.cities.get(s.world.owner[s.world.at(pool.x[i], pool.y[i])]);
  let meal = host && friendly(s, army, host) && foodOf(host) > hungerOf(host) * ARMY.spares ? serve(host, want) : 0;
  if (meal === 0) {
    meal = Math.min(pool.rations[i], want);
    pool.rations[i] -= meal;
  }
  pool.hunger[i] = Math.max(0, pool.hunger[i] - meal * CITY.meal);
}

/** Does this city belong to those an army fights for, or beside? */
function friendly({ wars }: Sim, army: Army, c: City): boolean {
  const master = c.held || c.realm;
  if (master === army.kingdom) return true;
  const war = wars.get(army.war);
  const friend = war && wars.party(war, master);
  return !!friend && friend.side === wars.party(war, army.kingdom)?.side;
}

/** In line, with the eyes ahead. */
function halt(s: Sim, i: number, army: Army): void {
  const { pool } = s.animals;
  stay(s, i);
  pool.tries[i] = 0;
  face(s, i, army.camps ? army.x : pool.x[i] + army.dx);
}

/** From another city to the place of muster, or after the others on the road. */
function catchUp(s: Sim, i: number, army: Army): void {
  const { pool } = s.animals;
  // There are no roads to a dragon: who falls behind goes home.
  if (army.prey !== 0 && army.stage === STAGE.march) {
    pool.post[i] = 0;
    return;
  }
  const mark = s.cities.get(army.voyage ? (overThere(army) ? army.goal : army.base) : army.stage === STAGE.muster || army.stage === STAGE.home ? army.base : army.goal);
  if (!mark) return halt(s, i, army);
  if (travelTo(s, i, mark, army.x, army.y, 2, ARMY.catchUp) === WAY.blocked) pool.post[i] = 0;
}

function goHome(s: Sim, i: number, home: City): void {
  if (Math.hypot(home.x - s.animals.pool.x[i], home.y - s.animals.pool.y[i]) > radiusOf(home) && travelTo(s, i, home, home.x, home.y + 0.6, 3, 1.1) === WAY.going) return;
  s.armies.dismiss(s, i);
}
