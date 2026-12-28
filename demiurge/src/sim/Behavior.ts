import { BREEDING, FEEDING, GALE, HERD, HUNT, MIND, secondsToTicks, THINK_EVERY } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { ACTION, FLAG, NONE, STATE } from './Creatures';
import { court } from './Courtship';
import { bite, biteCarcass, chooseFood } from './Forage';
import { groupRadius } from './Herding';
import { hunt } from './Hunting';
import { DEFS, MATURITY, RUN, SOCIAL, SWIMS, VOICE, WALK } from './Kinds';
import { face, go, goToward, idle, stay } from './Travel';

/** Chance per thought that somebody makes a sound. */
const TALKATIVE = 0.004;
const SLEEP_BREATH = 5;

/** Carries out a decision, half a second at a time. */
export function perform(s: Sim, i: number, action: number): void {
  const { pool } = s.animals;
  if (pool.action[i] !== action) {
    pool.action[i] = action;
    pool.target[i] = NONE;
    pool.state[i] = STATE.wander;
    if (action !== ACTION.flee) stay(s, i);
  }
  switch (action) {
    case ACTION.graze:
      return graze(s, i);
    case ACTION.scavenge:
      return scavenge(s, i);
    case ACTION.hunt:
      return hunt(s, i);
    case ACTION.flee:
      return flee(s, i);
    case ACTION.sleep:
      return sleep(s, i, STATE.sleep);
    case ACTION.hibernate:
      return sleep(s, i, STATE.hibernate);
    case ACTION.mate:
      return court(s, i);
    case ACTION.follow:
      return follow(s, i);
    default:
      return wander(s, i);
  }
}

/** Strolls a little, stands a little. Whoever leads a herd takes it along. */
function wander(s: Sim, i: number): void {
  const { rng, animals, effects } = s;
  const { pool, groups } = animals;
  pool.state[i] = STATE.wander;
  const kind = pool.species[i];
  if (SWIMS[kind] === 0 && rng.float() < TALKATIVE) effects.sound(VOICE[kind], pool.x[i], pool.y[i], 0.6, rng.range(0.9, 1.15));
  if (!idle(s, i)) return;
  const standing = (pool.flags[i] & FLAG.still) !== 0;
  if (standing && s.tick < pool.until[i]) return;
  if (!standing && SWIMS[kind] === 0) {
    stay(s, i);
    // In a gale they stay low.
    const low = s.gales.howls(s, pool.x[i], pool.y[i]) ? 2 : 1;
    pool.until[i] = s.tick + secondsToTicks(rng.range(MIND.linger[0], MIND.linger[1]) * low);
    return;
  }
  if (animals.brain.isReady(s, i)) {
    const far = animals.findPartner(s, i, BREEDING.call, true);
    if (far >= 0) {
      pool.mate[i] = pool.handle(far);
      return perform(s, i, ACTION.mate);
    }
  }
  const g = pool.group[i];
  const angle = rng.range(0, Math.PI * 2);
  let reach = rng.range(MIND.stroll[0], MIND.stroll[1]);
  let dx = Math.cos(angle) * reach;
  let dy = Math.sin(angle) * reach;
  if (g !== 0 && groups.size[g] > 1 && groups.leader[g] !== i) {
    // Somewhere around the center of the herd.
    const spread = groupRadius(groups.size[g]) * Math.sqrt(rng.float());
    dx = groups.x[g] - pool.x[i] + Math.cos(angle) * spread;
    dy = groups.y[g] - pool.y[i] + Math.sin(angle) * spread;
    reach = Math.hypot(dx, dy);
  } else if (g === 0 && animals.brain.senses.match >= 0) {
    // Two loners who like each other stay close until the season comes.
    dx += pool.x[animals.brain.senses.match] - pool.x[i];
    dy += pool.y[animals.brain.senses.match] - pool.y[i];
    reach = Math.max(0, Math.hypot(dx, dy) - 2);
  } else if (s.gales.howls(s, pool.x[i], pool.y[i], GALE.lee)) {
    // Of two ways they take the one with less wind at its end.
    if (s.air.forceAt(pool.x[i] - dx * 2, pool.y[i] - dy * 2) < s.air.forceAt(pool.x[i] + dx * 2, pool.y[i] + dy * 2)) {
      dx = -dx;
      dy = -dy;
    }
  } else if (rng.chance(MIND.migrate)) {
    const dir = s.ecology.richer(s, pool.x[i], pool.y[i], kind);
    dx = dir.x;
    dy = dir.y;
  }
  goToward(s, i, dx, dy, Math.max(1.2, reach), WALK[kind], MIND.patience);
}

function graze(s: Sim, i: number): void {
  const { rng, animals } = s;
  const { pool } = animals;
  const kind = pool.species[i];
  if (pool.state[i] === STATE.eat) {
    if (bite(s, i)) return;
    pool.state[i] = STATE.graze;
    stay(s, i);
    if (pool.hunger[i] <= FEEDING.full) return;
  }
  pool.state[i] = STATE.graze;
  if ((pool.flags[i] & FLAG.arrived) !== 0) {
    stay(s, i);
    pool.state[i] = STATE.eat;
    return;
  }
  if (!idle(s, i)) return;
  const reach = FEEDING.reach * (DEFS[kind].diet.berries && DEFS[kind].diet.fish ? FEEDING.forager : pool.hunger[i] > 0.6 ? 1.8 : 1);
  const tile = chooseFood(s, i, reach);
  if (tile >= 0) {
    const { w } = s.world;
    const x = (tile % w) + rng.range(0.25, 0.75);
    const y = ((tile / w) | 0) + rng.range(0.25, 0.75);
    if (go(s, i, x, y, WALK[kind], MIND.patience)) return;
  }
  // Nothing to eat here: move on toward richer ground.
  pool.barrenUntil[i] = s.tick + secondsToTicks(FEEDING.barren);
  const { ecology } = s;
  const dir = ecology.richer(s, pool.x[i], pool.y[i], kind);
  goToward(s, i, dir.x + rng.range(-0.5, 0.5), dir.y + rng.range(-0.5, 0.5), 9, WALK[kind] * 1.2, MIND.patience);
}

function scavenge(s: Sim, i: number): void {
  const { animals } = s;
  const { pool, brain } = animals;
  let carcass = pool.resolve(pool.target[i]);
  if (carcass < 0 || pool.state[carcass] !== STATE.dead || pool.food[carcass] <= 0) {
    carcass = brain.senses.carcass;
    pool.target[i] = carcass < 0 ? NONE : pool.handle(carcass);
    pool.state[i] = STATE.graze;
    if (carcass < 0) return;
  }
  const d = Math.hypot(pool.x[carcass] - pool.x[i], pool.y[carcass] - pool.y[i]);
  if (d < 1) {
    stay(s, i);
    face(s, i, pool.x[carcass]);
    pool.state[i] = STATE.eat;
    if (!biteCarcass(s, i, carcass)) pool.target[i] = NONE;
    return;
  }
  pool.state[i] = STATE.graze;
  if (!go(s, i, pool.x[carcass], pool.y[carcass], WALK[pool.species[i]] * 1.5, MIND.patience)) pool.target[i] = NONE;
}

/** The young, the old and the wounded are slower: the ones a hunter gets. */
function vigor(s: Sim, i: number): number {
  const { age, life, species, health } = s.animals.pool;
  const weak = age[i] < MATURITY[species[i]] || age[i] > life[i] * HUNT.oldFrom;
  return (weak ? HUNT.frail : 1) * (0.65 + 0.35 * health[i]);
}

function flee(s: Sim, i: number): void {
  const { rng, animals } = s;
  const { pool, brain } = animals;
  const { senses } = brain;
  const kind = pool.species[i];
  let dx = 0;
  let dy = 0;
  if (senses.fireAt <= 5) {
    dx += ((pool.x[i] - senses.fireX) / Math.max(0.3, senses.fireAt)) * 1.5;
    dy += ((pool.y[i] - senses.fireY) / Math.max(0.3, senses.fireAt)) * 1.5;
  }
  if (senses.threat >= 0) {
    dx += (pool.x[i] - pool.x[senses.threat]) / Math.max(0.3, senses.threatAt);
    dy += (pool.y[i] - pool.y[senses.threat]) / Math.max(0.3, senses.threatAt);
  }
  if (senses.alarm >= 0) {
    // Runs where the others run.
    dx += pool.vx[senses.alarm] * 0.3;
    dy += pool.vy[senses.alarm] * 0.3;
  }
  const frightened = senses.threat >= 0 || senses.alarm >= 0 || senses.fireAt <= 5;
  pool.target[i] = senses.threat < 0 ? NONE : pool.handle(senses.threat);
  pool.state[i] = STATE.flee;
  if (!frightened) {
    if ((pool.flags[i] & FLAG.burning) === 0 && !idle(s, i)) return;
    dx = pool.vx[i];
    dy = pool.vy[i];
  }
  if (Math.abs(dx) + Math.abs(dy) < 0.01) dx = 1;
  dx += rng.range(-0.25, 0.25);
  dy += rng.range(-0.25, 0.25);
  const pace = RUN[kind] * vigor(s, i) * (pool.stamina[i] > 0 ? 1 : 0.72);
  goToward(s, i, dx, dy, 7, pace, MIND.panic);
}

function sleep(s: Sim, i: number, state: number): void {
  const { pool } = s.animals;
  if (pool.state[i] !== state) {
    stay(s, i);
    pool.state[i] = state;
  }
  if (SWIMS[pool.species[i]] === 0 && ((s.tick / THINK_EVERY) | 0) % SLEEP_BREATH === i % SLEEP_BREATH) {
    s.effects.burst('zzz', pool.x[i] + 0.2, pool.y[i], 1, 0.7);
  }
}

function follow(s: Sim, i: number): void {
  const { animals, rng } = s;
  const { pool, groups } = animals;
  const kind = pool.species[i];
  pool.state[i] = STATE.follow;
  let x = 0;
  let y = 0;
  const mother = pool.age[i] < MATURITY[kind] ? pool.resolve(pool.mother[i]) : -1;
  if (mother >= 0 && pool.state[mother] !== STATE.dead) {
    x = pool.x[mother];
    y = pool.y[mother];
  } else {
    const g = pool.group[i];
    if (g === 0 || SOCIAL[kind] === 0) return;
    const spread = groupRadius(groups.size[g]) * 0.7;
    if (!idle(s, i) && (s.tick / THINK_EVERY + i) % 3 !== 0) return;
    x = groups.x[g] + rng.range(-spread, spread);
    y = groups.y[g] + rng.range(-spread, spread);
  }
  const d = Math.hypot(x - pool.x[i], y - pool.y[i]);
  const pace = d > 6 ? Math.min(RUN[kind], WALK[kind] * 2) : WALK[kind] * 1.25;
  if (!go(s, i, x, y, pace, MIND.patience)) goToward(s, i, x - pool.x[i], y - pool.y[i], Math.min(d, 6), pace, MIND.patience);
}

/** A lone animal joins others of its kind; a herd that is too full does not take it. */
export function socialize(s: Sim, i: number): void {
  const { animals } = s;
  const { pool, groups, brain } = animals;
  const kind = pool.species[i];
  if (SOCIAL[kind] === 0) return;
  let g = pool.group[i];
  if (g !== 0 && Math.abs(groups.x[g] - pool.x[i]) + Math.abs(groups.y[g] - pool.y[i]) > HERD.lost) {
    // Too far behind to catch up: a life of its own, or with the next herd.
    g = pool.group[i] = 0;
  }
  if (g !== 0 && groups.size[g] > 1) return;
  const friend = brain.senses.company;
  if (friend < 0) return;
  const theirs = pool.group[friend];
  const limit = DEFS[kind].group[1] * HERD.split;
  if (theirs === 0) {
    if (g === 0) pool.group[i] = groups.create();
    pool.group[friend] = pool.group[i];
  } else if (groups.size[theirs] < limit) pool.group[i] = theirs;
}
