import { BUILDING, COURAGE, DRAGON, FIRST_RACE, isPerson, JOB, MIND, secondsToTicks, SHOT, SHOTS, SIEGE, SOLDIER, WAYS } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { bladeOf, mightOf, reachOf, softness } from '../civ/Combat';
import { NONE, STATE } from '../sim/Creatures';
import { MATURITY, RUN } from '../sim/Kinds';
import { DEAD } from '../sim/SpatialHash';
import { face, go, stay } from '../sim/Travel';
import { STAND } from '../world/Building';
import { STAGE } from '../war/Army';
import { isAwake, MOOD, turnTo, type Dragon } from './Dragon';
import { wound } from './Wounds';

const ARROW = secondsToTicks(SOLDIER.arrowEvery);
const SPEAR = secondsToTicks(DRAGON.spear.every);
const BLOW = secondsToTicks(COURAGE.blowEvery);
const TOWER = secondsToTicks(DRAGON.tower.every);
const TAIL = secondsToTicks(DRAGON.tail.every);

/** Does this one go for a dragon instead of running from it? */
export function dares(s: Sim, i: number): boolean {
  const { pool } = s.animals;
  if (pool.hero[i] !== 0) return true;
  return pool.job[i] === JOB.soldier && pool.health[i] > COURAGE.least && pool.age[i] >= MATURITY[pool.species[i]];
}

/** The dragon that somebody wants to fight now: one that is out for prey, or, at its lair, the one their army has come for. */
export function quarry(s: Sim, i: number): Dragon | null {
  const { pool } = s.animals;
  const army = pool.army[i] === 0 ? undefined : s.armies.get(pool.army[i]);
  const prey = army && army.stage === STAGE.stand ? army.prey : 0;
  const { x, y } = pool;
  const d = s.dragons.near(x[i], y[i], DRAGON.sees, prey !== 0);
  if (!d || d.id === prey) return d;
  // Nobody goes into the lair alone; whoever is already in it has no choice.
  const home = d.mood === MOOD.rest || d.mood === MOOD.guard || d.mood === MOOD.feast;
  return !home || (d.mood !== MOOD.rest && Math.hypot(d.x - x[i], d.y - y[i]) < DRAGON.alone) ? d : null;
}

/** The nearest armed person around a point, or -1. */
export function armedNear(s: Sim, x: number, y: number, reach: number): number {
  const { pool, hash } = s.animals;
  let best = NONE;
  let least = reach * reach;
  const cx1 = hash.highX(x, reach);
  const cy1 = hash.highY(y, reach);
  for (let cy = hash.low(y, reach); cy <= cy1; cy++) {
    const row = cy * hash.cols;
    const end = hash.start[row + cx1 + 1];
    for (let k = hash.start[row + hash.low(x, reach)]; k < end; k++) {
      if (hash.kind[k] >= DEAD || !isPerson(hash.kind[k])) continue;
      const d2 = (hash.x[k] - x) ** 2 + (hash.y[k] - y) ** 2;
      if (d2 >= least) continue;
      const i = hash.items[k];
      if (pool.alive[i] === 0 || pool.state[i] >= STATE.indoors || (pool.job[i] !== JOB.soldier && pool.hero[i] === 0)) continue;
      least = d2;
      best = i;
    }
  }
  return best;
}

/** One thought of somebody who fights a dragon: arrows and spears while it flies, blades when it is down. */
export function slay(s: Sim, i: number): void {
  const d = quarry(s, i);
  const { pool } = s.animals;
  pool.state[i] = STATE.fight;
  pool.target[i] = NONE;
  if (!d) return stay(s, i);
  const { rng, effects } = s;
  const far = Math.hypot(d.x - pool.x[i], d.y - pool.y[i]);
  const bow = reachOf(s, i);
  const reach = bow > 0 ? bow : DRAGON.spear.range;
  const down = d.z < 1.3;
  if (bow === 0 && down) {
    if (far > DRAGON.reach) return surround(s, i, d);
    stay(s, i);
    face(s, i, d.x);
    if (s.tick < pool.breathAt[i]) return;
    pool.breathAt[i] = s.tick + BLOW;
    effects.sound('scales', d.x, d.y, 0.8, rng.range(0.85, 1.15));
    effects.burst('clash', (pool.x[i] + d.x) / 2, (pool.y[i] + d.y) / 2, 1, 0.8);
    return wound(s, d, (bladeOf(s, i) * DRAGON.blow * rng.range(0.7, 1.3)) / DRAGON.health, i);
  }
  if (far > reach) return void go(s, i, d.x + Math.cos(d.dir) * d.speed * 0.6, d.y + Math.sin(d.dir) * d.speed * 0.6, RUN[pool.species[i]], MIND.panic);
  stay(s, i);
  face(s, i, d.x);
  if (s.tick < pool.breathAt[i]) return;
  pool.breathAt[i] = s.tick + (bow > 0 ? ARROW : SPEAR);
  loose(s, d, i, SOLDIER.arrow * mightOf(s, i) * (bow > 0 ? 1 : DRAGON.spear.harm));
  effects.sound('bow', pool.x[i], pool.y[i], 0.7, rng.range(0.94, 1.06));
}

/** To a place beside or behind it, everybody to another one: only the unlucky stand before its mouth. */
function surround(s: Sim, i: number, d: Dragon): void {
  const { pool } = s.animals;
  const side = d.dir + Math.PI + (hash01(i, d.id, 1409) - 0.5) * Math.PI * 1.35;
  const [x, y] = [d.x + Math.cos(side) * DRAGON.reach * 0.8, d.y + Math.sin(side) * DRAGON.reach * 0.8];
  // Not through the middle: first around it.
  const [px, py] = [pool.x[i] - d.x, pool.y[i] - d.y];
  const off = turnTo(Math.atan2(py, px), side);
  const far = Math.hypot(px, py);
  if (Math.abs(off) > 0.9 && far < DRAGON.sees * 0.6) {
    const next = Math.atan2(py, px) + Math.sign(off) * 0.6;
    const away = Math.max(DRAGON.reach + 1.5, far * 0.85);
    if (go(s, i, d.x + Math.cos(next) * away, d.y + Math.sin(next) * away, RUN[pool.species[i]], MIND.panic)) return;
  }
  go(s, i, x, y, RUN[pool.species[i]], MIND.panic);
}

/** An arrow to where the dragon will be. */
function loose(s: Sim, d: Dragon, i: number, harm: number, from?: { readonly x: number; readonly y: number; readonly z: number }): void {
  const { rng } = s;
  const { pool } = s.animals;
  const [px, py] = from ? [from.x, from.y] : [pool.x[i], pool.y[i]];
  const time = Math.hypot(d.x - px, d.y - py, d.z) / SHOTS[SHOT.arrow].speed;
  const off = rng.float() < WAYS[pool.species[i] - FIRST_RACE].aim ? 0.6 : 3;
  const x = d.x + Math.cos(d.dir) * d.speed * time + rng.range(-off, off);
  const y = d.y + Math.sin(d.dir) * d.speed * time + rng.range(-off, off);
  s.projectiles.fire(s, SHOT.arrow, i, x, y, NONE, harm, 'slain', from, d);
}

/** Every tower shoots at a dragon in reach, whether the city is under siege or not. */
export function towers(s: Sim): void {
  const { pool } = s.animals;
  for (const d of s.dragons.list) {
    if (!isAwake(d)) continue;
    for (const c of s.cities.list) {
      if (c.walls.length === 0 || c.members.length === 0 || Math.hypot(c.x - d.x, c.y - d.y) > 50) continue;
      for (const b of c.walls) {
        if (b.type !== BUILDING.tower || b.stand !== STAND.whole || (s.tick + b.id * 7) % TOWER !== 0 || Math.hypot(b.x + 0.5 - d.x, b.y + 0.5 - d.y) > DRAGON.tower.range) continue;
        const hand = c.members[b.id % c.members.length];
        if (pool.alive[hand] === 0 || !isPerson(pool.species[hand])) continue;
        loose(s, d, hand, DRAGON.tower.harm, { x: b.x + 0.5, y: b.y + 0.5, z: SIEGE.tower.high });
        s.effects.sound('bow', b.x, b.y, 0.7, s.rng.range(0.8, 0.9));
      }
    }
  }
}

/** The tail comes around, and those who stood too close fly. */
export function sweep(s: Sim, d: Dragon): void {
  if (s.tick < d.tailAt || armedNear(s, d.x, d.y, DRAGON.tail.reach) < 0) return;
  const { pool } = s.animals;
  const { reach, hurt, push, lift } = DRAGON.tail;
  d.tailAt = s.tick + TAIL;
  s.effects.sound('whoosh', d.x, d.y, 1, 0.7);
  s.effects.burst('dustRing', d.x, d.y, 0.7);
  for (let i = 0; i < pool.count; i++) {
    if (pool.alive[i] === 0 || pool.state[i] >= STATE.indoors) continue;
    const [dx, dy] = [pool.x[i] - d.x, pool.y[i] - d.y];
    const far = Math.hypot(dx, dy);
    if (far > reach) continue;
    s.dragons.touch(s, i, d);
    s.animals.hurt(s, i, hurt * softness(s, i) * s.rng.range(0.6, 1.2), 'dragon');
    if (pool.state[i] !== STATE.dead) s.bodies.launch(s, i, (dx / Math.max(0.3, far)) * push, (dy / Math.max(0.3, far)) * push, lift);
  }
}
