import { ARMY, DRAGON, GOOD, yearsToTicks } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { fightersOf } from '../realm/Causes';
import { heroesOf } from '../realm/Heroes';
import type { Army } from '../war/Army';
import type { Plan } from '../war/Strategy';
import { isAlive, MOOD, type Dragon } from './Dragon';

const { hunt } = DRAGON;
const AFTER = yearsToTicks(hunt.after);

/** Is there still something to fight, or to carry home? */
export const worthwhile = (d: Dragon | null): boolean => d !== null && d.settled && (isAlive(d) || (d.mood === MOOD.dead && d.hoard >= DRAGON.hunt.gold));

/** Whom a kingdom would send people after, and from which city; null = nobody. */
export function huntOf(s: Sim, k: Kingdom, bases: ReadonlyArray<{ readonly base: City; readonly far: number }>): Plan | null {
  const strong = fightersOf(k) + heroesOf(s, k).length * hunt.hero;
  let best: Plan | null = null;
  let least: number = hunt.far;
  for (const d of s.dragons.list) {
    if (!worthwhile(d)) continue;
    // The living are hunted out of anger, the dead are looked for because of what they have left.
    if (isAlive(d)) {
      if (strong < hunt.least) continue;
      const raid = d.raids.at(-1);
      if ((d.anger.get(k.id) ?? 0) < hunt.anger || (raid && s.tick - raid.at < AFTER)) continue;
    }
    for (const { base, far } of bases) {
      const way = far + Math.hypot(base.x - d.lairX, base.y - d.lairY);
      if (way >= least) continue;
      least = way;
      best = { war: null, base, goal: base, foe: null, prey: d };
    }
  }
  return best;
}

/** The way to the lair: the way from there to the city, walked backward, up to where the ground is burnt. */
export function wayToLair(s: Sim, base: City, d: Dragon): Float32Array | null {
  const back = s.routes.march(s, d.lairX, d.lairY, base, 0);
  if (!back) return null;
  const marks: number[] = [];
  for (let n = back.length - 2; n >= 0; n -= 2) {
    if (Math.hypot(back[n] - d.lairX, back[n + 1] - d.lairY) < DRAGON.lair.radius + 1 && marks.length >= 4) break;
    marks.push(back[n], back[n + 1]);
  }
  return Float32Array.from(marks);
}

/** They stand before the lair. Returns whether there is nothing left to do here. */
export function atLair(s: Sim, army: Army): boolean {
  const d = s.dragons.get(army.prey);
  if (!d || (isAlive(d) ? s.tick > army.until : d.mood === MOOD.dead && s.tick - d.moodAt > yearsToTicks(0.12))) {
    if (d && !isAlive(d) && d.hoard > 0) share(s, army, d);
    return true;
  }
  return false;
}

/** Everybody takes as much of the hoard as they can carry. */
function share(s: Sim, army: Army, d: Dragon): void {
  const { pool } = s.animals;
  const gold = d.hoard;
  const each = gold / Math.max(1, army.people);
  for (let i = 0; i < pool.count; i++) {
    if (pool.army[i] !== army.id || pool.alive[i] === 0 || pool.post[i] === 0) continue;
    pool.carry[i] = GOOD.gold;
    pool.load[i] = each;
  }
  d.hoard = 0;
  s.effects.burst('gold', d.lairX, d.lairY, 3, 0.6);
  s.effects.sound('coin', d.lairX, d.lairY, 1);
  s.events.emit('dragon.hoard', 2, { name: d.name, realm: army.name, realmId: army.kingdom, gold: Math.round(gold) }, d.lairX, d.lairY);
}

/** Are they in no state to go on? */
export const starved = (army: Army): boolean => army.hunger > ARMY.starves;
