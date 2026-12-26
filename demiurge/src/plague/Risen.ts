import { AURA_KIND, COURAGE, DEAD_WALK, isPerson, RACES, secondsToTicks, THINK_EVERY, TICKS_PER_YEAR, UNDEAD, yearsToTicks } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { radiusOf, type City } from '../civ/City';
import { softness } from '../civ/Combat';
import { travelTo, WAY } from '../civ/Walk';
import { ACTION, FLAG, NONE, STATE } from '../sim/Creatures';
import { DEFS, RUN, WALK } from '../sim/Kinds';
import { face, go, idle, stay } from '../sim/Travel';
import { infect } from './Contagion';
import type { Plague } from './Plague';

const VISION = DEFS[UNDEAD].vision;
const STEP_YEARS = THINK_EVERY / TICKS_PER_YEAR;
const BITE_TICKS = secondsToTicks(DEAD_WALK.every);
/** What is left of somebody: flesh, or nothing but bones. */
export const REMAINS = { flesh: 0, bones: 1 } as const;
export const lookOf = (race: number, remains: number): number => race * 2 + remains;

/** One of the dead gets up: at the place and with the name of `corpse`, or out of the ground (-1), where nobody knows who they were. Returns the slot, or -1. */
export function raise(s: Sim, plague: Plague, corpse: number, x: number, y: number, race: number): number {
  const { pool } = s.animals;
  const p = corpse < 0 ? null : s.folk.get(pool.who[corpse]);
  if (s.ecology.counts[UNDEAD] >= DEAD_WALK.most) return -1;
  const female = corpse < 0 ? s.rng.chance(0.5) : (pool.flags[corpse] & FLAG.female) !== 0;
  const old = p === null || p.cause !== 'plague';
  if (corpse >= 0) {
    [x, y] = [pool.x[corpse], pool.y[corpse]];
    pool.release(corpse);
  }
  const i = s.animals.spawn(s, UNDEAD, x, y);
  if (i < 0) return -1;
  pool.flags[i] = (pool.flags[i] & ~FLAG.female) | (female ? FLAG.female : 0);
  pool.variant[i] = lookOf(p?.race ?? race, old && corpse < 0 ? REMAINS.bones : REMAINS.flesh);
  pool.life[i] = s.rng.range(DEAD_WALK.crumble[0], DEAD_WALK.crumble[1]);
  pool.age[i] = 0;
  pool.who[i] = p?.id ?? 0;
  pool.ill[i] = plague.id;
  // Nothing hurts them any more.
  pool.coughs[i] = 0x7fffffff;
  pool.state[i] = STATE.sleep;
  pool.until[i] = s.tick + DEAD_WALK.climb;
  if (p) p.after = { plague: plague.id, since: s.tick, until: -1, by: 0 };
  plague.risen++;
  plague.walking++;
  s.plagues.risen.push(pool.handle(i));
  s.effects.burst('clods', x, y, 1, 0.2);
  s.effects.sound('rise', x, y, 0.7, s.rng.range(0.85, 1.1));
  return i;
}

/** The living closest to one of the dead, out in the open. */
function prey(s: Sim, i: number): number {
  const { pool, hash } = s.animals;
  const [px, py] = [pool.x[i], pool.y[i]];
  const x1 = hash.highX(px, VISION);
  const y1 = hash.highY(py, VISION);
  let best = NONE;
  let near = VISION * VISION;
  for (let cy = hash.low(py, VISION); cy <= y1; cy++) {
    const end = hash.start[cy * hash.cols + x1 + 1];
    for (let k = hash.start[cy * hash.cols + hash.low(px, VISION)]; k < end; k++) {
      if (!isPerson(hash.kind[k])) continue;
      const dx = hash.x[k] - px;
      const dy = hash.y[k] - py;
      const d = dx * dx + dy * dy;
      if (d >= near || pool.state[hash.items[k]] >= STATE.airborne) continue;
      near = d;
      best = hash.items[k];
    }
  }
  return best;
}

/** The nearest city that somebody still lives in, on the same land. */
function goalOf(s: Sim, i: number): City | null {
  const { pool } = s.animals;
  const { world } = s;
  const land = world.landmass[world.at(pool.x[i], pool.y[i])];
  let best: City | null = null;
  let near = Infinity;
  for (const c of s.cities.list) {
    const d = Math.hypot(c.x - pool.x[i], c.y - pool.y[i]);
    if (c.members.length === 0 || d >= near || world.landmass[world.at(c.x, c.y)] !== land) continue;
    near = d;
    best = c;
  }
  return best;
}

function bite(s: Sim, i: number, j: number): void {
  const { animals, effects, rng } = s;
  const { pool } = animals;
  const plague = s.plagues.get(pool.ill[i]);
  pool.breathAt[i] = s.tick + BITE_TICKS;
  effects.sound('bite', pool.x[j], pool.y[j], 0.7, rng.range(0.85, 1.05));
  animals.hurt(s, j, (DEAD_WALK.bite * softness(s, j) * rng.range(0.7, 1.3)) / DEFS[pool.species[j]].health, 'undead');
  if (pool.state[j] === STATE.dead) {
    pool.kills[i]++;
    pool.target[i] = NONE;
    if (plague) s.plagues.bury(s, j, plague);
    return;
  }
  if (plague && rng.float() < DEAD_WALK.sick) infect(s, j, plague, pool.who[i]);
}

/** Half a second in the existence of somebody who has died before. */
export function prowl(s: Sim, i: number): void {
  const { pool } = s.animals;
  if (pool.state[i] === STATE.sleep && s.tick < pool.until[i]) return;
  pool.age[i] += STEP_YEARS;
  const holy = s.auras.list.length > 0 && (s.auras.at(s.world, pool.x[i], pool.y[i]) & (1 << AURA_KIND.bless)) !== 0;
  if (holy) {
    pool.health[i] -= DEAD_WALK.holy;
    s.effects.burst('sparks', pool.x[i], pool.y[i], 0.3, 0.5);
  }
  if (pool.age[i] >= pool.life[i] || pool.health[i] <= 0) return s.animals.kill(s, i, 'age');
  if (s.rng.float() < DEAD_WALK.groans) s.effects.sound('groan', pool.x[i], pool.y[i], 0.6, s.rng.range(0.8, 1.15));
  const j = prey(s, i);
  if (j >= 0) return chase(s, i, j);
  pool.target[i] = NONE;
  pool.action[i] = ACTION.wander;
  pool.state[i] = STATE.wander;
  let c = s.cities.get(pool.spot[i]);
  if (!c || c.members.length === 0 || s.tick >= pool.cooldown[i]) {
    c = goalOf(s, i);
    pool.spot[i] = c?.id ?? 0;
    pool.cooldown[i] = s.tick + yearsToTicks(DEAD_WALK.hunger);
    pool.tries[i] = 0;
  }
  if (c) {
    const angle = (i * 2.4) % (Math.PI * 2);
    const far = 1 + (i % 7) * 0.12 * radiusOf(c);
    if (travelTo(s, i, c, c.x + Math.cos(angle) * far, c.y + Math.sin(angle) * far, 1.2, DEAD_WALK.shuffle) !== WAY.blocked) return;
  }
  // Nothing to look for: around in circles.
  if (idle(s, i)) go(s, i, pool.x[i] + s.rng.range(-4, 4), pool.y[i] + s.rng.range(-4, 4), WALK[UNDEAD] * DEAD_WALK.shuffle, 6);
}

function chase(s: Sim, i: number, j: number): void {
  const { pool } = s.animals;
  pool.action[i] = ACTION.hunt;
  pool.target[i] = pool.handle(j);
  const d = Math.hypot(pool.x[j] - pool.x[i], pool.y[j] - pool.y[i]);
  if (d > COURAGE.reach * 1.3) {
    // Not `hunt`: that is how beasts do it, who know when to give up.
    pool.state[i] = STATE.wander;
    if (!go(s, i, pool.x[j], pool.y[j], RUN[UNDEAD], 4)) stay(s, i);
    return;
  }
  stay(s, i);
  face(s, i, pool.x[j]);
  pool.state[i] = STATE.fight;
  if (s.tick >= pool.breathAt[i]) bite(s, i, j);
}

/** The race of whoever lies in the ground at a place: of the city nearby, or anybody's. */
export function buriedAt(s: Sim, x: number, y: number): number {
  let best: City | null = null;
  let near = 60;
  for (const c of s.cities.list) {
    const d = Math.hypot(c.x - x, c.y - y);
    if (d >= near) continue;
    near = d;
    best = c;
  }
  return best?.race ?? s.rng.int(0, RACES.length - 1);
}

/** The one of the dead closest to a place who walks on the land of a city, or -1. */
export function intruder(s: Sim, c: City, x: number, y: number): number {
  const { pool } = s.animals;
  let best = NONE;
  let near = Infinity;
  for (const handle of s.plagues.risen) {
    const i = pool.resolve(handle);
    if (i < 0 || pool.state[i] === STATE.dead || s.world.owner[s.world.at(pool.x[i], pool.y[i])] !== c.id) continue;
    const d = Math.hypot(pool.x[i] - x, pool.y[i] - y);
    if (d >= near) continue;
    near = d;
    best = i;
  }
  return best;
}
