import { BOAT, RIDING, ROLE_OF, SHIP_DEFS, BOAT_HARM, SAILING, secondsToTicks, SWELL, THINK_EVERY, TICKS_PER_SECOND } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { flotsam } from '../physics/Remains';
import { STATE } from '../sim/Creatures';
import { leave } from '../sim/Shelter';
import { mate } from './Crews';
import { AFLOAT } from './Fleet';
import { fill } from './Swell';

/** What became of a boat. */
export const WRECKS = ['storm', 'fire', 'lightning', 'meteor', 'dragon', 'land', 'age', 'war', 'wave', 'struck', 'whirlpool'] as const;
export type Wreck = (typeof WRECKS)[number];

/** A crew in the water: soon it will be known whether anybody has reached the shore. */
export interface Toll {
  readonly at: number;
  readonly people: readonly number[];
  readonly data: Readonly<Record<string, number | string>>;
  readonly x: number;
  readonly y: number;
}

const THINK_SECONDS = THINK_EVERY / TICKS_PER_SECOND;

/** A blow, as a share of the health of a fishing boat. A boat without health goes down. */
export function hurtBoat(s: Sim, b: number, share: number, cause: Wreck): void {
  const { fleet } = s.boats;
  if (fleet.alive[b] === 0 || fleet.state[b] === AFLOAT.sink) return;
  fleet.health[b] -= share / SHIP_DEFS[fleet.model[b]].strong;
  if (fleet.health[b] <= 0) wreck(s, b, cause);
}

/** Over the side: the crew has to swim, and the hull goes down. */
export function wreck(s: Sim, b: number, cause: Wreck): void {
  const { boats, effects } = s;
  const { fleet } = boats;
  const [x, y] = [fleet.x[b], fleet.y[b]];
  effects.sound('crumble', x, y, 0.8, 1.15);
  effects.burst('planks', x, y, SHIP_DEFS[fleet.model[b]].long / 2.6, 0.4);
  // Nobody was on it, and nothing swims yet.
  if (fleet.state[b] === AFLOAT.slip) return fleet.release(b);
  effects.burst('splash', x, y, 1.4);
  effects.sound('splash', x, y, 1, 0.7);
  flotsam(s, b);
  mourn(s, b, cause);
  fleet.health[b] = 0;
  fleet.burning[b] = 0;
  fleet.speed[b] *= 0.3;
  fleet.state[b] = AFLOAT.sink;
  fleet.since[b] = s.tick;
  boats.lost++;
}

/** Those on board jump. Remembers who they were. */
function mourn(s: Sim, b: number, cause: Wreck): void {
  const { fleet, tolls } = s.boats;
  const { animals, rng } = s;
  const { pool } = animals;
  const people: number[] = [];
  for (let seat = 0; seat < fleet.crew[b]; seat++) {
    const i = mate(s, b, seat);
    if (i < 0) continue;
    people.push(pool.handle(i));
    leave(s, i);
    pool.x[i] += rng.range(-0.7, 0.7);
    pool.y[i] += rng.range(-0.5, 0.5);
    s.effects.burst('droplets', pool.x[i], pool.y[i]);
  }
  fleet.crew[b] = 0;
  if (people.length === 0) return;
  const city = s.cities.get(fleet.city[b]);
  tolls.push({
    at: s.tick + secondsToTicks(SAILING.toll), people, x: fleet.x[b], y: fleet.y[b],
    data: { boat: fleet.seed[b], race: fleet.race[b], kind: fleet.kind[b], people: people.length, cause, name: city?.name ?? '', city: city?.id ?? 0, realm: city?.realm ?? 0 },
  });
}

/** Tells of boats that were lost with all hands, once that is certain. */
export function countTheDead(s: Sim): void {
  const { tolls } = s.boats;
  const { pool } = s.animals;
  for (let k = tolls.length - 1; k >= 0; k--) {
    const toll = tolls[k];
    let lives = false;
    let ashore = false;
    for (const handle of toll.people) {
      const i = pool.resolve(handle);
      if (i < 0 || pool.state[i] === STATE.dead) continue;
      lives = true;
      if (pool.state[i] !== STATE.swim) ashore = true;
    }
    // Whoever still swims may yet drown.
    if (lives && (s.tick < toll.at || !ashore)) continue;
    tolls.splice(k, 1);
    if (!lives) s.events.emit('boat.lost', 2, toll.data, toll.x, toll.y);
  }
}

/** How wild the sea is at a place, 1 = as in an ordinary storm. */
export const roughAt = (s: Sim, x: number, y: number): number => s.seas.heightAt(x, y);

/** What a captain fears at a place: the waves that are there, and those that the sky above it is about to raise. */
export const threatAt = (s: Sim, x: number, y: number): number => Math.max(roughAt(s, x, y), s.weather.thunderAt(x, y), s.blizzards.at(s, x, y));

/** Points of a way at which a captain asks how the sea is. */
const ASKS = 4;

/** Can a boat of this kind dare the way between two places now? Small ones stay in port when the sea out there is too high for them. */
export function dares(s: Sim, model: number, x0: number, y0: number, x1: number, y1: number): boolean {
  // Whoever sees a light behind them goes out in weather that keeps others at home.
  const most = (ROLE_OF[model] === BOAT.fisher ? BOAT_HARM.rough * SWELL.wary : SHIP_DEFS[model].waves * SWELL.heeds) * (s.transport.lit(x0, y0) ? RIDING.dares : 1);
  for (let k = 1; k <= ASKS; k++) if (threatAt(s, x0 + ((x1 - x0) * k) / ASKS, y0 + ((y1 - y0) * k) / ASKS) > most) return false;
  return true;
}

/** Is a small boat pulled up on the beach, because the bells of its town ring for the water? */
export function hauledUp(s: Sim, b: number): boolean {
  const { fleet } = s.boats;
  const state = fleet.state[b];
  return fleet.kind[b] === BOAT.fisher && (state === AFLOAT.moored || state === AFLOAT.boarding) && s.tick < (s.cities.get(fleet.city[b])?.high?.until ?? 0);
}

/** Half a second in the waves. Returns true when a small boat had better go home. */
export function weather(s: Sim, b: number): boolean {
  const { fleet } = s.boats;
  const { x, y, kind } = fleet;
  if (fill(fleet, b, fleet.roll[b] > 1 && s.transport.lit(fleet.x[b], fleet.y[b]) ? RIDING.guides : 1)) {
    wreck(s, b, 'wave');
    return true;
  }
  const rough = roughAt(s, x[b], y[b]);
  if (rough > BOAT_HARM.rough) {
    if (s.rng.chance(0.3)) s.effects.burst('splash', x[b], y[b], 0.7);
    if (s.rng.chance(0.06)) s.effects.sound('creak', x[b], y[b], 0.5 + rough * 0.5, 0.8);
    hurtBoat(s, b, BOAT_HARM.storm * ((rough - BOAT_HARM.rough) / (1 - BOAT_HARM.rough)) * THINK_SECONDS, 'storm');
  }
  return kind[b] === BOAT.fisher && threatAt(s, x[b], y[b]) > BOAT_HARM.rough;
}

/** Half a second at a quay, at anchor, or without a crew. Surf batters what lies where it breaks. */
export function chafe(s: Sim, b: number, share: number): void {
  const { fleet } = s.boats;
  const surf = s.seas.surfAt(fleet.x[b], fleet.y[b]);
  if (surf > SWELL.quay) hurtBoat(s, b, share * (surf - SWELL.quay) / (1 - SWELL.quay) * THINK_SECONDS, 'wave');
}

/** A tornado passes for so many seconds: whatever swims near its middle is torn to pieces. */
export function whirlBoats(s: Sim, x: number, y: number, reach: number, seconds: number): void {
  const { fleet } = s.boats;
  for (let b = 0; b < fleet.count; b++) {
    if (fleet.alive[b] === 1 && Math.hypot(fleet.x[b] - x, fleet.y[b] - y) < reach) hurtBoat(s, b, BOAT_HARM.whirl * seconds, 'storm');
  }
}

export function ignite(s: Sim, b: number): void {
  const { fleet } = s.boats;
  if (fleet.alive[b] === 0 || fleet.burning[b] !== 0 || fleet.state[b] === AFLOAT.sink) return;
  fleet.burning[b] = 1;
  s.effects.sound('ignite', fleet.x[b], fleet.y[b], 0.7);
}

/** Half a second in flames; the crew fights them with buckets. */
export function burn(s: Sim, b: number): void {
  const { fleet } = s.boats;
  const { effects, rng } = s;
  effects.burst('embers', fleet.x[b], fleet.y[b], 0.8, 0.8);
  if (rng.chance(0.4)) effects.burst('smoke', fleet.x[b], fleet.y[b], 0.8, 1.2);
  if (rng.chance(BOAT_HARM.douse * THINK_SECONDS * (fleet.crew[b] > 0 ? 1 : 0.3))) {
    fleet.burning[b] = 0;
    effects.burst('steam', fleet.x[b], fleet.y[b], 1.2, 0.5);
    effects.sound('hiss', fleet.x[b], fleet.y[b], 0.6);
    return;
  }
  hurtBoat(s, b, BOAT_HARM.burn * THINK_SECONDS, 'fire');
}

/** Flames on the quay leap over to a boat that lies there. */
export function catchFire(s: Sim, b: number): void {
  const { fleet } = s.boats;
  const { world, rng } = s;
  if (s.fire.tiles.length === 0) return;
  const cx = Math.floor(fleet.x[b]);
  const cy = Math.floor(fleet.y[b]);
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (!world.inside(cx + dx, cy + dy) || world.fire[(cy + dy) * world.w + cx + dx] === 0) continue;
      if (rng.chance(BOAT_HARM.leap * THINK_SECONDS)) ignite(s, b);
      return;
    }
  }
}

/** A falling star: nothing is left of what it hits, and its wave throws the others about. */
export function blastBoats(s: Sim, x: number, y: number, radius: number, reach: number): void {
  const { fleet } = s.boats;
  for (let b = 0; b < fleet.count; b++) {
    if (fleet.alive[b] === 0) continue;
    const dx = fleet.x[b] - x;
    const dy = fleet.y[b] - y;
    const d = Math.hypot(dx, dy);
    if (d > reach) continue;
    if (d > radius) {
      const push = (1 - d / reach) * 1.6;
      const tile = s.world.at(fleet.x[b] + (dx / d) * push, fleet.y[b] + (dy / d) * push);
      if (fleet.state[b] > AFLOAT.launch && tile >= 0 && s.world.isDeep(tile)) {
        fleet.x[b] += (dx / d) * push;
        fleet.y[b] += (dy / d) * push;
      }
    }
    hurtBoat(s, b, d < radius ? 1e3 : BOAT_HARM.blast * (1 - (d - radius) / (reach - radius)) ** 2, 'meteor');
  }
}

/** Lightning looks for the tallest mast. */
export function boltBoats(s: Sim, x: number, y: number, radius: number): void {
  const { fleet } = s.boats;
  for (let b = 0; b < fleet.count; b++) {
    if (fleet.alive[b] === 0 || Math.hypot(fleet.x[b] - x, fleet.y[b] - y) > radius) continue;
    ignite(s, b);
    hurtBoat(s, b, BOAT_HARM.bolt, 'lightning');
  }
}

/** The breath of a dragon sweeps over the water. */
export function scorchBoats(s: Sim, x: number, y: number): void {
  const { fleet } = s.boats;
  for (let b = 0; b < fleet.count; b++) {
    if (fleet.alive[b] === 0 || Math.abs(fleet.x[b] - x) > 1.3 || Math.abs(fleet.y[b] - y) > 1.1) continue;
    ignite(s, b);
    hurtBoat(s, b, BOAT_HARM.breath, 'dragon');
  }
}

/** The eraser: boats under the brush are gone without a trace. Returns how many. */
export function eraseBoats(s: Sim, inside: (x: number, y: number) => boolean): number {
  const { fleet } = s.boats;
  let n = 0;
  for (let b = 0; b < fleet.count; b++) {
    if (fleet.alive[b] === 0 || !inside(fleet.x[b], fleet.y[b])) continue;
    for (let seat = 0; seat < fleet.crew[b]; seat++) {
      const i = mate(s, b, seat);
      if (i >= 0) s.animals.kill(s, i, 'erased');
    }
    s.effects.burst('poof', fleet.x[b], fleet.y[b], 1.4, 0.5);
    fleet.release(b);
    n++;
  }
  return n;
}
