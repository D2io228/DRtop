import { CHUNK, COURAGE, CROSSING, HUNT, isPerson, MIND, NEEDS, secondsToTicks } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { NONE, STATE } from './Creatures';
import { cross } from './Crossing';
import { DEFS, RUN, WALK } from './Kinds';
import { go, goToward, idle, stay } from './Travel';

/** Chooses prey, or searches for some. The chase itself runs every tick in `chase`. */
export function hunt(s: Sim, i: number): void {
  const { rng, animals, ecology } = s;
  const { pool, groups, brain } = animals;
  const kind = pool.species[i];
  pool.state[i] = STATE.hunt;
  const g = pool.group[i];
  let prey = pool.resolve(pool.target[i]);
  if (prey >= 0 && pool.state[prey] === STATE.dead) prey = -1;
  // Nobody is followed to the hearth.
  if (prey >= 0 && isPerson(pool.species[prey]) && s.cities.tooClose(pool.x[prey], pool.y[prey], COURAGE.hearth)) return letGo(s, i);
  if (prey < 0) {
    // The pack hunts together.
    const common = g === 0 ? -1 : pool.resolve(groups.prey[g]);
    if (common >= 0 && pool.state[common] !== STATE.dead && near(s, i, common, HUNT.join)) prey = common;
    else prey = brain.senses.prey;
    if (prey >= 0) {
      pool.target[i] = pool.handle(prey);
      if (g !== 0 && common < 0) {
        groups.prey[g] = pool.handle(prey);
        if (groups.size[g] >= 3 && rng.chance(0.3)) s.effects.sound('howl', pool.x[i], pool.y[i], 0.8, rng.range(0.92, 1.08));
      }
    } else pool.target[i] = NONE;
  }
  if (prey >= 0) {
    if (!near(s, i, prey, DEFS[kind].vision * HUNT.nose * 1.5)) letGo(s, i);
    return;
  }
  if (!idle(s, i)) return;
  if (pool.hunger[i] > CROSSING.hunger && pool.health[i] > CROSSING.health) {
    const c = ecology.scent.abroad(s, pool.x[i], pool.y[i], kind);
    if (c >= 0 && cross(s, i, ((c % s.world.chunksX) + 0.5) * CHUNK, (Math.floor(c / s.world.chunksX) + 0.5) * CHUNK, true)) return;
  }
  const dir = ecology.scent.trail(s, pool.x[i], pool.y[i], kind);
  if (dir.far > HUNT.prowl[1]) {
    // A long way around lakes and bays is worth it when something smells good there.
    const far = dir.far * HUNT.roam;
    const x = pool.x[i] + dir.x * far + rng.range(-4, 4);
    const y = pool.y[i] + dir.y * far + rng.range(-4, 4);
    if (go(s, i, x, y, WALK[kind] * HUNT.trot, MIND.patience * 2)) return;
  }
  goToward(s, i, dir.x + rng.range(-0.6, 0.6), dir.y + rng.range(-0.6, 0.6), rng.range(HUNT.prowl[0], HUNT.prowl[1]), WALK[kind] * HUNT.trot, MIND.patience);
}

const near = (s: Sim, i: number, j: number, reach: number): boolean => {
  const { x, y } = s.animals.pool;
  return Math.abs(x[i] - x[j]) < reach && Math.abs(y[i] - y[j]) < reach;
};

const BITE_TICKS = secondsToTicks(HUNT.biteEvery);

/** The prey has escaped, or the breath is gone. */
function letGo(s: Sim, i: number): void {
  const { pool, groups } = s.animals;
  const g = pool.group[i];
  if (g !== 0 && groups.prey[g] === pool.target[i]) groups.prey[g] = NONE;
  pool.target[i] = NONE;
  pool.breathAt[i] = s.tick + secondsToTicks(NEEDS.breath);
  stay(s, i);
}

/** Every tick of a hunt: stalk, sprint, flank, bite. */
export function chase(s: Sim, i: number): void {
  const { animals, rng } = s;
  const { pool } = animals;
  const prey = pool.resolve(pool.target[i]);
  if (prey < 0) return;
  if (pool.state[prey] === STATE.dead) {
    // Caught, by whomever: the next thought turns to the meal.
    pool.target[i] = NONE;
    stay(s, i);
    return;
  }
  const kind = pool.species[i];
  const dx = pool.x[prey] - pool.x[i];
  const dy = pool.y[prey] - pool.y[i];
  const d = Math.hypot(dx, dy);
  if (d < HUNT.reach && (s.tick + i) % BITE_TICKS === 0) return strike(s, i, prey);
  const running = d < HUNT.sprint || pool.state[prey] === STATE.flee;
  if (running && pool.stamina[i] <= 0) return letGo(s, i);
  if ((s.tick + i) % 4 !== 0) return;
  // Everyone comes from an own side, so the prey runs into the others.
  const side = ((i % 3) - 1) * HUNT.flank * Math.min(1, d / 5);
  const lead = Math.min(0.5, d * 0.08);
  const x = pool.x[prey] + pool.vx[prey] * lead - dy * side * 0.35;
  const y = pool.y[prey] + pool.vy[prey] * lead + dx * side * 0.35;
  const pace = running ? RUN[kind] : WALK[kind] * 1.25;
  if (!go(s, i, x, y, pace, 3) && !go(s, i, pool.x[prey], pool.y[prey], pace, 3) && rng.chance(0.3)) letGo(s, i);
}

function strike(s: Sim, i: number, prey: number): void {
  const { animals, rng } = s;
  const { pool } = animals;
  const mine = DEFS[pool.species[i]];
  const theirs = DEFS[pool.species[prey]];
  const bold = pool.age[i] < mine.maturity ? 0.4 : 1;
  animals.hurt(s, prey, (mine.bite * bold * rng.range(0.7, 1.3)) / theirs.health, 'hunted');
  if (pool.state[prey] === STATE.dead) {
    pool.kills[i]++;
    return;
  }
  // Teeth in the leg: the prey stumbles and the others catch up.
  pool.vx[prey] *= HUNT.drag;
  pool.vy[prey] *= HUNT.drag;
  if (theirs.bite > 0 && rng.chance(HUNT.defend)) animals.hurt(s, i, (theirs.bite * rng.range(0.6, 1.2)) / mine.health, 'hunted');
}
