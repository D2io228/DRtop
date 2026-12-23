import { BREEDING, FATE, MIND, secondsToTicks, yearsToTicks } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { ACTION, FLAG, NONE, STATE } from './Creatures';
import { cross } from './Crossing';
import { DEFS, SWIMS, WALK } from './Kinds';
import { face, go, goToward, idle, stay } from './Travel';

/** Nobody around: a long walk toward the next one of the other sex, in season or not. */
function seek(s: Sim, i: number): void {
  const { animals, rng } = s;
  const { pool } = animals;
  pool.state[i] = STATE.wander;
  if (!idle(s, i)) return;
  if (animals.brain.isReady(s, i)) {
    const willing = animals.findPartner(s, i, BREEDING.call, true);
    if (willing >= 0) {
      pool.mate[i] = pool.handle(willing);
      return court(s, i);
    }
  }
  const someone = animals.findPartner(s, i, Infinity, false);
  if (someone >= 0) {
    const aside = BREEDING.longing * 0.5;
    const x = pool.x[someone] + rng.range(-aside, aside);
    const y = pool.y[someone] + rng.range(-aside, aside);
    if (go(s, i, x, y, WALK[pool.species[i]] * 1.9, MIND.patience * 2)) return;
  }
  // Only the males swim across: two who left at once would miss each other forever.
  const abroad = (pool.flags[i] & FLAG.female) !== 0 ? -1 : animals.findPartner(s, i, Infinity, false, true);
  if (abroad >= 0 && cross(s, i, pool.x[abroad], pool.y[abroad], false)) return;
  // Nobody in the world: a stroll, and another look around later.
  const angle = rng.range(0, Math.PI * 2);
  goToward(s, i, Math.cos(angle), Math.sin(angle), rng.range(MIND.stroll[0], MIND.stroll[1]), WALK[pool.species[i]], MIND.patience);
}

/** Walks up to each other, stays a moment, and then there are young. */
export function court(s: Sim, i: number): void {
  const { animals, effects } = s;
  const { pool, brain } = animals;
  let partner = pool.resolve(pool.mate[i]);
  if (partner < 0 || pool.state[partner] === STATE.dead || !brain.isReady(s, partner)) {
    partner = brain.senses.partner;
    pool.mate[i] = partner < 0 ? NONE : pool.handle(partner);
    if (partner < 0) return seek(s, i);
  }
  const d = Math.hypot(pool.x[partner] - pool.x[i], pool.y[partner] - pool.y[i]);
  if (d > BREEDING.meet) {
    pool.state[i] = STATE.wander;
    if (!go(s, i, pool.x[partner], pool.y[partner], WALK[pool.species[i]] * 1.3, MIND.patience)) {
      pool.mate[i] = NONE;
      pool.cooldown[i] = s.tick + secondsToTicks(4);
    }
    return;
  }
  // The other one stops and turns around, unless it has something urgent to do.
  if (pool.action[partner] !== ACTION.flee && pool.action[partner] !== ACTION.hunt) {
    pool.mate[partner] = pool.handle(i);
    pool.action[partner] = ACTION.mate;
  }
  stay(s, i);
  face(s, i, pool.x[partner]);
  if (pool.state[i] !== STATE.mate) {
    pool.state[i] = STATE.mate;
    pool.until[i] = s.tick + secondsToTicks(BREEDING.court);
    if (SWIMS[pool.species[i]] === 0) effects.burst('heart', (pool.x[i] + pool.x[partner]) / 2, Math.min(pool.y[i], pool.y[partner]) - 0.1, 0.7, 0.8);
    return;
  }
  if (s.tick < pool.until[i]) return;
  const mother = (pool.flags[i] & FLAG.female) !== 0 ? i : partner;
  animals.conceive(mother);
  const rest = DEFS[pool.species[i]].cooldown * (1 - BREEDING.comeback * s.ecology.rarity(pool.species[i]));
  part(s, i, rest * (i === mother ? 1 : BREEDING.fatherRest));
  part(s, partner, rest * (partner === mother ? 1 : BREEDING.fatherRest));
}

/** Back to everyday life, and no more young for `rest` years. */
function part(s: Sim, i: number, rest: number): void {
  const { pool } = s.animals;
  pool.cooldown[i] = s.tick + yearsToTicks((rest * s.rng.range(0.85, 1.3)) / FATE.births[s.auras.at(s.world, pool.x[i], pool.y[i])]);
  pool.mate[i] = NONE;
  pool.action[i] = ACTION.wander;
  pool.state[i] = STATE.wander;
}
