import { ARM, ARMY, COURAGE, FATE, FIRST_RACE, isPerson, JOB, MIND, secondsToTicks, SOLDIER, TRADE, WAYS } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { NONE, STATE, type Cause, type Creatures } from '../sim/Creatures';
import { DEFS, RUN } from '../sim/Kinds';
import { face, go, stay } from '../sim/Travel';
import { forceOf } from './Supply';

const BLOW_TICKS = secondsToTicks(COURAGE.blowEvery);
const ARROW_TICKS = secondsToTicks(SOLDIER.arrowEvery);
/** Seconds an arrow is in the air. */
const FLIGHT = 0.18;

/** How far the arrows of a person fly; 0 = they have no bow. */
export function reachOf(s: Sim, i: number): number {
  const { job, species, arm } = s.animals.pool;
  return (arm[i] & ARM.bow) !== 0 ? Math.max(ARMY.range, WAYS[species[i] - FIRST_RACE].bow) : job[i] === JOB.hunter ? TRADE.hunt.range : job[i] === JOB.soldier ? WAYS[species[i] - FIRST_RACE].bow : 0;
}

/** Goes for the danger and strikes it, or shoots from where there is room. Thoughts come every half second. */
export function fight(s: Sim, i: number, foe: number): void {
  const { pool } = s.animals;
  pool.state[i] = STATE.fight;
  if (foe < 0) return stay(s, i);
  pool.target[i] = pool.handle(foe);
  const d = Math.hypot(pool.x[foe] - pool.x[i], pool.y[foe] - pool.y[i]);
  const reach = reachOf(s, i);
  const shoots = d > SOLDIER.near && d <= reach;
  if (!shoots && d > COURAGE.reach * 1.4) {
    go(s, i, pool.x[foe], pool.y[foe], RUN[pool.species[i]], MIND.panic);
    return;
  }
  stay(s, i);
  face(s, i, pool.x[foe]);
  if (s.tick < pool.breathAt[i]) return;
  const city = s.cities.get(pool.city[i]);
  const weapon = (1 + (city ? forceOf(city) : 0)) * FATE.might[s.auras.at(s.world, pool.x[i], pool.y[i])];
  const skill = pool.job[i] === JOB.soldier && city ? 1 + SOLDIER.drill * city.drill : 1;
  if (shoots) {
    pool.breathAt[i] = s.tick + ARROW_TICKS;
    shoot(s, i, foe, SOLDIER.arrow * weapon * skill, 'slain');
  } else {
    pool.breathAt[i] = s.tick + BLOW_TICKS;
    strike(s, i, foe, DEFS[pool.species[i]].bite * weapon * skill * forceIn(pool, i));
  }
}

/** Weight of a blow: soldiers know how to strike, people from the fields a little. */
const forceIn = ({ job, arm }: Creatures, i: number): number => (job[i] !== JOB.soldier ? 1 : (arm[i] & ARM.levy) !== 0 ? ARMY.levy.force : SOLDIER.force);

/** Share of a blow that reaches the skin. */
function softness(s: Sim, i: number): number {
  const { species, job, arm } = s.animals.pool;
  return !isPerson(species[i]) || job[i] !== JOB.soldier ? 1 : (arm[i] & ARM.levy) !== 0 ? ARMY.levy.armor : SOLDIER.armor;
}

/** A mark in the record of `i`, and in that of the war. */
function claim(s: Sim, i: number, foe: number): void {
  s.animals.pool.kills[i]++;
  s.wars.slain(s, i, foe);
}

/** One arrow. */
export function shoot(s: Sim, i: number, foe: number, harm: number, cause: Cause): void {
  const { rng, effects } = s;
  const { pool } = s.animals;
  const dx = pool.x[foe] - pool.x[i];
  const dy = pool.y[foe] - pool.y[i];
  effects.burst('arrow', pool.x[i], pool.y[i], 1, 0.7, dx / FLIGHT, dy / FLIGHT);
  effects.sound('bow', pool.x[i], pool.y[i], 0.7, rng.range(0.94, 1.06));
  if (rng.float() >= WAYS[pool.species[i] - FIRST_RACE].aim) return;
  s.animals.hurt(s, foe, (harm * softness(s, foe)) / DEFS[pool.species[foe]].health, cause);
  if (pool.state[foe] === STATE.dead) claim(s, i, foe);
}

/** One blow: harm, a push, and a mark in the record if it was the last. */
export function strike(s: Sim, i: number, foe: number, force: number): void {
  const { rng, animals, effects } = s;
  const { pool } = animals;
  const dx = pool.x[foe] - pool.x[i];
  const dy = pool.y[foe] - pool.y[i];
  const d = Math.max(0.2, Math.hypot(dx, dy));
  animals.hurt(s, foe, (force * softness(s, foe) * rng.range(0.7, 1.3)) / DEFS[pool.species[foe]].health, 'slain');
  // Metal meets metal only between two who carry it.
  const metal = pool.job[foe] === JOB.soldier && pool.job[i] === JOB.soldier;
  effects.sound(metal ? 'clash' : 'hit', pool.x[foe], pool.y[foe], 0.8, rng.range(0.9, 1.1));
  if (metal) effects.burst('clash', (pool.x[i] + pool.x[foe]) / 2, pool.y[foe], 1, 0.6);
  if (pool.state[foe] === STATE.dead) {
    claim(s, i, foe);
    pool.target[i] = NONE;
    return;
  }
  const push = COURAGE.knock / Math.max(0.5, DEFS[pool.species[foe]].mass);
  pool.vx[foe] += (dx / d) * push;
  pool.vy[foe] += (dy / d) * push;
}
