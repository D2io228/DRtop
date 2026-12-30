import { ARM, ARMY, BATTLE, COURAGE, FATE, FATES, FIRST_RACE, FLYING, isPerson, JOB, MIND, secondsToTicks, SHOT, SHOTS, SKILL, SOLDIER, TRADE, WAYS, WEAPONS } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { NONE, STATE, type Cause, type Creatures } from '../sim/Creatures';
import { DEFS, RUN } from '../sim/Kinds';
import { face, go, stay } from '../sim/Travel';
import { zestOf } from '../realm/Touched';
import { forceOf } from './Supply';
import { felled } from '../folk/Deeds';
import { edgeIn, practise, prowess } from '../folk/Skill';
import { armorOf, bowOf, clashOf, LOAD_TICKS, loaded, shootGun } from '../war/Arms';

const BLOW_TICKS = secondsToTicks(COURAGE.blowEvery);
const ARROW_TICKS = secondsToTicks(SOLDIER.arrowEvery);

/** How far the arrows of a person fly; 0 = they have no bow. */
export function reachOf(s: Sim, i: number): number {
  const { job, species, arm, army } = s.animals.pool;
  // Wet powder or an empty bag: nothing is left but the butt of the gun.
  if ((arm[i] & ARM.gun) !== 0) return loaded(s, i) ? WEAPONS.gun.range : 0;
  const volley = army[i] !== 0 && !s.armies.marching(army[i]) ? BATTLE.volley : 1;
  return (arm[i] & ARM.bow) !== 0 ? Math.max(ARMY.range, WAYS[species[i] - FIRST_RACE].bow) * volley : job[i] === JOB.hunter ? TRADE.hunt.range : job[i] === JOB.soldier ? WAYS[species[i] - FIRST_RACE].bow : 0;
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
  practise(s, i, JOB.soldier, SKILL.blow);
  if (shoots) {
    const gun = (pool.arm[i] & ARM.gun) !== 0;
    pool.breathAt[i] = s.tick + (gun ? LOAD_TICKS : ARROW_TICKS);
    if (gun) shootGun(s, i, foe, SOLDIER.arrow * mightOf(s, i));
    else shoot(s, i, foe, SOLDIER.arrow * mightOf(s, i) * bowOf(s, i), 'slain');
  } else {
    const force = bladeOf(s, i) * clashOf(s, i, foe);
    pool.breathAt[i] = s.tick + BLOW_TICKS;
    strike(s, i, foe, force);
  }
}

/** What nature, practice, weapons, training, auras, courage and glory make of the strength of somebody. */
export function mightOf(s: Sim, i: number): number {
  const { pool } = s.animals;
  const city = s.cities.get(pool.city[i]);
  const weapon = (1 + pool.force[i] + prowess(s, i)) * (1 + (city ? forceOf(city) : 0)) * FATE.might[s.auras.at(s.world, pool.x[i], pool.y[i])] * zestOf(city && s.kingdoms.get(city.realm), 'might') * (pool.hero[i] !== 0 ? FATES.hero.force : 1);
  return weapon * (pool.job[i] === JOB.soldier && city ? 1 + SOLDIER.drill * city.drill : 1);
}

/** Harm of one blow. */
export const bladeOf = (s: Sim, i: number): number => DEFS[s.animals.pool.species[i]].bite * mightOf(s, i) * forceIn(s.animals.pool, i);

/** Weight of a blow: soldiers know how to strike, people from the fields a little. */
const forceIn = ({ job, arm }: Creatures, i: number): number => (job[i] !== JOB.soldier ? 1 : (arm[i] & ARM.levy) !== 0 ? ARMY.levy.force : SOLDIER.force);

/** Share of a blow that reaches the skin. */
export function softness(s: Sim, i: number): number {
  const { species, job, arm, army } = s.animals.pool;
  if (!isPerson(species[i])) return 1;
  const shield = army[i] !== 0 && !s.armies.marching(army[i]) ? BATTLE.parry : 1;
  return shield * (job[i] !== JOB.soldier ? 1 : (arm[i] & ARM.levy) !== 0 ? ARMY.levy.armor : SOLDIER.armor) * armorOf(s, i);
}

/** A mark in the record of `i`, and in that of the war. */
function claim(s: Sim, i: number, foe: number): void {
  s.animals.pool.kills[i]++;
  felled(s, i, foe);
  s.wars.slain(s, i, foe);
  s.battles.fell(s, foe);
}

/** One arrow, aimed at where the target will be. Bad shots go astray, and may hit somebody else. */
export function shoot(s: Sim, i: number, foe: number, harm: number, cause: Cause): void {
  const { rng, effects } = s;
  const { pool } = s.animals;
  const d = Math.hypot(pool.x[foe] - pool.x[i], pool.y[foe] - pool.y[i]);
  const time = d / SHOTS[SHOT.arrow].speed;
  let x = pool.x[foe] + pool.vx[foe] * time;
  let y = pool.y[foe] + pool.vy[foe] * time;
  if (rng.float() >= WAYS[pool.species[i] - FIRST_RACE].aim + edgeIn(s, i, pool.job[i] === JOB.hunter ? JOB.hunter : JOB.soldier) * SKILL.aim) {
    const off = FLYING.astray[0] + FLYING.astray[1] * d * rng.range(0.5, 1.5);
    const angle = rng.range(0, Math.PI * 2);
    x += Math.cos(angle) * off;
    y += Math.sin(angle) * off;
  }
  s.projectiles.fire(s, SHOT.arrow, i, x, y, foe, harm, cause);
  effects.sound('bow', pool.x[i], pool.y[i], 0.7, rng.range(0.94, 1.06));
}

/** An arrow has found somebody. The one who shot it may be gone by now (-1). */
export function pierce(s: Sim, i: number, foe: number, harm: number, cause: Cause): void {
  const { pool } = s.animals;
  s.animals.hurt(s, foe, (harm * softness(s, foe)) / DEFS[pool.species[foe]].health, cause);
  if (i >= 0 && pool.state[foe] === STATE.dead) claim(s, i, foe);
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
