import { DRAGON, GOOD, secondsToTicks, TICKS_PER_SECOND } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { radiusOf, take, type City } from '../civ/City';
import { because } from '../realm/Because';
import { NONE, STATE } from '../sim/Creatures';
import { STAND } from '../world/Building';
import { choose, preyNear } from './Aims';
import { breathe, inReach } from './Breath';
import { fly, MOOD, touchDown, turnTo, type Dragon } from './Dragon';
import { carve } from './Lair';
import { armedNear, sweep } from './Slayers';
import { drop } from './Wounds';

const DT = 1 / TICKS_PER_SECOND;
const { speed, height, lair } = DRAGON;
/** Seconds that one run over a city may take before it looks for another aim. */
const RUN = secondsToTicks(9);
const CALM = secondsToTicks(7);
/** Ticks between two looks around while it sleeps, and gold for which it is worth to come down. */
const LOOKS = 10;
const GLINT = 5;

/** One tick in the life of a dragon. */
export function live(s: Sim, d: Dragon): void {
  switch (d.mood) {
    case MOOD.arrive:
    case MOOD.home:
      return goHome(s, d);
    case MOOD.rest:
      return rest(s, d);
    case MOOD.raid:
      return approach(s, d);
    case MOOD.burn:
      return burn(s, d);
    case MOOD.hunt:
      return hunt(s, d);
    case MOOD.feast:
      return feast(s, d);
    case MOOD.guard:
      return guard(s, d);
    case MOOD.fall:
      return drop(s, d);
  }
}

function enter(s: Sim, d: Dragon, mood: number): void {
  d.mood = mood;
  d.moodAt = s.tick;
}

/** Wings in the air: one can hear them from far away. */
function flaps(s: Sim, d: Dragon, before: number): void {
  if (Math.floor(d.beat) !== Math.floor(before)) s.effects.sound('wingbeat', d.x, d.y, Math.max(0.35, 1 - d.z / 22), s.rng.range(0.93, 1.07));
}

const flyTo = (s: Sim, d: Dragon, x: number, y: number, z: number, pace: number): number => {
  const before = d.beat;
  const far = fly(d, x, y, z, d.health < DRAGON.weak ? Math.min(pace, speed.wounded) : pace);
  flaps(s, d, before);
  return far;
};

/** On the way to the lair, down, and to sleep. */
function goHome(s: Sim, d: Dragon): void {
  const { lairX: x, lairY: y } = d;
  if (d.z > 0 && (Math.hypot(x - d.x, y - d.y) > 5 || d.z > height.cruise * 0.8)) {
    flyTo(s, d, x, y, Math.hypot(x - d.x, y - d.y) < 16 ? height.attack : height.cruise, speed.cruise);
    // Somebody stands before its door.
    if (d.settled && !d.desperate && d.health > DRAGON.weak && armedNear(s, x, y, lair.wakes) >= 0) return attackHere(s, d);
    return;
  }
  const before = d.beat;
  const down = touchDown(d, x, y);
  flaps(s, d, before);
  if (!down) return;
  s.effects.burst('dustRing', x, y, 0.8);
  if (!d.settled) {
    d.settled = true;
    carve(s, d);
    s.effects.sound('roar', x, y, 1);
  }
  if (d.loot > 0) s.effects.burst('gold', x, y, Math.min(3, 0.6 + d.loot / 30), 0.8);
  d.hoard += d.loot;
  d.loot = 0;
  d.city = 0;
  d.reasons = [];
  enter(s, d, MOOD.rest);
  d.until = s.tick + secondsToTicks(s.rng.range(DRAGON.rest[0], DRAGON.rest[1]));
}

function rest(s: Sim, d: Dragon): void {
  d.beat += 0.22 * DT;
  d.health = Math.min(1, d.health + DRAGON.heals * DT);
  if ((s.tick + d.id) % LOOKS !== 0) return;
  if (armedNear(s, d.x, d.y, lair.wakes) >= 0) {
    d.fresh = d.health;
    enter(s, d, MOOD.guard);
    d.until = s.tick + CALM;
    d.breathAt = s.tick + secondsToTicks(1);
    s.effects.sound('roar', d.x, d.y, 1.1);
    s.effects.shake(0.2, d.x, d.y);
    return;
  }
  if (s.tick % 60 === d.id * LOOKS) s.effects.sound('snore', d.x, d.y, 0.8, s.rng.range(0.92, 1.08));
  if (s.tick < d.until || d.health < 0.8) return;
  d.hunger = Math.min(1, d.hunger + DRAGON.hunger);
  depart(s, d);
}

/** Up and away: to a city, or after a meal. */
function depart(s: Sim, d: Dragon): void {
  const aim = choose(s, d);
  d.desperate = false;
  d.fresh = d.health;
  if (!aim) {
    d.until = s.tick + secondsToTicks(DRAGON.rest[0]);
    return;
  }
  d.reasons = aim.reasons;
  s.effects.burst('dustRing', d.x, d.y, 1);
  s.effects.sound('roar', d.x, d.y, 0.8, 1.1);
  if (aim.city) {
    d.city = aim.city.id;
    [d.goalX, d.goalY] = [aim.city.x, aim.city.y];
    enter(s, d, MOOD.raid);
  } else {
    d.prey = s.animals.pool.handle(aim.prey);
    d.passes = DRAGON.meals;
    enter(s, d, MOOD.hunt);
  }
}

const bored = (s: Sim, d: Dragon): boolean => s.tick - d.moodAt > secondsToTicks(DRAGON.patience);

/** On the way to a city, high above everything. */
function approach(s: Sim, d: Dragon): void {
  const c = s.cities.get(d.city);
  if (!c || c.members.length === 0) return enter(s, d, MOOD.home);
  const far = flyTo(s, d, c.x, c.y, height.cruise, speed.cruise);
  if (far > radiusOf(c) + 14 && !bored(s, d)) return;
  const { rng, effects, events } = s;
  d.raids.push({ city: c.id, name: c.name, at: s.tick, people: 0, houses: 0 });
  d.anger.set(c.realm, (d.anger.get(c.realm) ?? 0) + DRAGON.anger.raid);
  d.passes = rng.int(DRAGON.passes[0], DRAGON.passes[1]);
  enter(s, d, MOOD.burn);
  aimAt(s, d, c);
  effects.sound('roar', d.x, d.y, 1.2);
  effects.shake(0.25, d.x, d.y);
  effects.scatterBirds(c.x, c.y, radiusOf(c) + 6);
  events.emit('dragon.raid', 3, { dragon: d.id, name: d.name, city: c.name, cityId: c.id, because: because(d.reasons) }, c.x, c.y);
}

/** Somebody has come to the lair while it was away: it treats them like a city. */
function attackHere(s: Sim, d: Dragon): void {
  d.city = 0;
  d.reasons = [];
  d.passes = 3;
  enter(s, d, MOOD.burn);
  aimAt(s, d, null);
  s.effects.sound('roar', d.x, d.y, 1.2);
}

/** What the next run is aimed at: a house, the treasure at the end, or whoever stands in the lair. */
function aimAt(s: Sim, d: Dragon, c: City | null): void {
  const { rng } = s;
  const { pool } = s.animals;
  d.outward = false;
  d.moodAt = s.tick;
  if (!c) {
    const foe = armedNear(s, d.lairX, d.lairY, lair.wakes);
    [d.goalX, d.goalY] = foe >= 0 ? [pool.x[foe], pool.y[foe]] : [d.lairX, d.lairY];
    return;
  }
  [d.goalX, d.goalY] = [c.x, c.y];
  if (d.passes <= 1 && c.stock[GOOD.gold] >= GLINT) return;
  for (let n = 0; n < 4; n++) {
    const b = c.buildings[rng.int(0, c.buildings.length - 1)];
    if (!b || b.stand === STAND.ruin) continue;
    [d.goalX, d.goalY] = [b.x + b.w / 2, b.y + b.h / 2];
    // What does not burn yet is more fun.
    if (s.world.fire[s.world.at(d.goalX, d.goalY)] === 0) break;
  }
}

/** Run after run over the houses, with fire in front. */
function burn(s: Sim, d: Dragon): void {
  const c = d.city === 0 ? null : s.cities.get(d.city);
  if ((d.city !== 0 && !c) || (c && c.members.length === 0)) return enter(s, d, MOOD.home);
  if (d.outward) {
    if (flyTo(s, d, d.goalX, d.goalY, height.attack + 1.2, speed.attack) < 3 || s.tick - d.moodAt > RUN) aimAt(s, d, c);
    return;
  }
  const last = c !== null && d.passes <= 1 && c.stock[GOOD.gold] >= GLINT;
  const far = flyTo(s, d, d.goalX, d.goalY, last && Math.hypot(d.goalX - d.x, d.goalY - d.y) < 9 ? height.snatch : height.attack, speed.attack);
  if (!last && inReach(d, d.goalX, d.goalY)) {
    if (s.tick - d.breathes > 6) s.effects.sound('roar', d.x, d.y, 0.7, 1.25);
    d.breathes = s.tick;
    breathe(s, d);
  }
  const past = far < 4 && Math.abs(turnTo(d.dir, Math.atan2(d.goalY - d.y, d.goalX - d.x))) > 1.4;
  if (far > 1.6 && !past && s.tick - d.moodAt < RUN) return;
  if (last && far < 4) plunder(s, d, c);
  if (--d.passes <= 0 || (c && beaten(d))) return leave(s, d, c);
  // Onward in the same direction, and around.
  d.outward = true;
  d.moodAt = s.tick;
  const turn = d.dir + s.rng.range(-0.7, 0.7);
  d.goalX = Math.max(3, Math.min(s.world.w - 3, d.x + Math.cos(turn) * DRAGON.beyond));
  d.goalY = Math.max(3, Math.min(s.world.h - 3, d.y + Math.sin(turn) * DRAGON.beyond));
}

/** Claws full of gold. */
function plunder(s: Sim, d: Dragon, c: City): void {
  d.loot = take(c, GOOD.gold, Math.min(DRAGON.carries, c.stock[GOOD.gold] * DRAGON.loot));
  s.effects.burst('gold', d.x, d.y, 2, 0.8);
  s.effects.sound('coin', d.x, d.y, 1, 0.9);
}

/** Has it had enough on this trip? */
const beaten = (d: Dragon): boolean => d.fresh - d.health > DRAGON.enough || d.health < DRAGON.weak;

function leave(s: Sim, d: Dragon, c: City | null): void {
  const driven = beaten(d);
  const raid = d.raids.at(-1);
  if (c && raid) s.events.emit(driven ? 'dragon.beaten' : 'dragon.left', driven ? 2 : 1, { dragon: d.id, name: d.name, city: c.name, cityId: c.id, people: raid.people, houses: raid.houses }, d.x, d.y);
  if (driven) s.effects.sound('roar', d.x, d.y, 0.9, 1.3);
  if (!c) d.desperate = true;
  enter(s, d, MOOD.home);
}

/** After something large on four legs. */
function hunt(s: Sim, d: Dragon): void {
  const { pool } = s.animals;
  let prey = d.prey === NONE ? NONE : pool.resolve(d.prey);
  if (prey < 0 || pool.state[prey] === STATE.dead || pool.state[prey] === STATE.held) {
    prey = d.passes > 0 && !bored(s, d) ? preyNear(s, d.x, d.y, 60) : NONE;
    if (prey < 0) return enter(s, d, MOOD.home);
    d.prey = pool.handle(prey);
  }
  const near = Math.hypot(pool.x[prey] - d.x, pool.y[prey] - d.y);
  flyTo(s, d, pool.x[prey] + pool.vx[prey] * 0.3, pool.y[prey] + pool.vy[prey] * 0.3, near < 12 ? height.snatch : height.cruise, near < 12 ? speed.attack : speed.cruise);
  if (near > 1.8 || d.z > height.snatch + 0.8) return;
  s.dragons.touch(s, prey, d);
  const water = s.world.water[s.world.at(pool.x[prey], pool.y[prey])] !== 0;
  s.animals.kill(s, prey, 'dragon');
  s.effects.sound('chomp', d.x, d.y, 0.9);
  [d.goalX, d.goalY] = [pool.x[prey], pool.y[prey] + 0.8];
  d.passes--;
  d.hunger = Math.max(0, d.hunger - 0.5);
  if (water) return;
  enter(s, d, MOOD.feast);
  d.until = s.tick + secondsToTicks(DRAGON.meal);
}

/** Bones and all. */
function feast(s: Sim, d: Dragon): void {
  const { pool } = s.animals;
  if (d.z > 0 && !touchDown(d, d.goalX, d.goalY)) {
    d.until = s.tick + secondsToTicks(DRAGON.meal);
    return;
  }
  d.beat += 0.8 * DT;
  if (armedNear(s, d.x, d.y, 7) >= 0) return enter(s, d, MOOD.home);
  if (s.tick % 26 === 0) {
    s.effects.sound('chomp', d.x, d.y, 0.7, s.rng.range(0.85, 1));
    s.effects.burst('fur', d.goalX, d.goalY - 0.8, 0.8, 0.3);
  }
  if (s.tick < d.until) return;
  const prey = pool.resolve(d.prey);
  if (prey >= 0 && pool.state[prey] === STATE.dead) pool.release(prey);
  d.prey = NONE;
  enter(s, d, d.passes > 0 && d.hunger > 0.3 ? MOOD.hunt : MOOD.home);
}

/** On its own ground, against everybody who comes near. */
function guard(s: Sim, d: Dragon): void {
  const { pool } = s.animals;
  const { rng, effects } = s;
  d.beat += 0.9 * DT;
  const foe = armedNear(s, d.x, d.y, lair.wakes + 4);
  if (foe < 0) {
    if (s.tick > d.until) enter(s, d, MOOD.rest);
    return;
  }
  d.until = s.tick + CALM;
  const [fx, fy] = [pool.x[foe], pool.y[foe]];
  const off = turnTo(d.dir, Math.atan2(fy - d.y, fx - d.x));
  d.dir = turnTo(0, d.dir + Math.max(-2.2 * DT, Math.min(2.2 * DT, off)));
  sweep(s, d);
  const { bursts, long } = DRAGON.breath;
  if (s.tick >= d.breathAt && Math.abs(off) < 0.5 && Math.hypot(fx - d.x, fy - d.y) < long + DRAGON.neck) {
    d.breathes = s.tick;
    d.breathAt = s.tick + secondsToTicks(bursts[0] + bursts[1] * rng.range(0.8, 1.3));
    effects.sound('roar', d.x, d.y, 0.7, 1.2);
  }
  if (d.breathes > 0 && s.tick - d.breathes < secondsToTicks(bursts[0])) breathe(s, d);
  if (d.health > DRAGON.weak || d.desperate) return;
  // It has had enough of the ground: once more into the air, and fire from above.
  d.desperate = true;
  effects.burst('dustRing', d.x, d.y, 1.3);
  attackHere(s, d);
}
