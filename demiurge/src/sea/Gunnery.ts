import { ARM, BOAT, LORE, NAVY, secondsToTicks, SHIP_DEFS, SHOT, SHOTS, SOLDIER, TICKS_PER_SECOND } from '../engine/config';
import { mightOf, pierce } from '../civ/Combat';
import type { Sim } from '../engine/Sim';
import type { Cause } from '../sim/Creatures';
import { mate } from './Crews';
import { AFLOAT } from './Fleet';
import { hurtBoat, ignite } from './Harm';
import { floats } from './SeaChart';
import { atWar, realmOf, underWay } from './Waters';

const { fight } = NAVY;
const AGAIN = secondsToTicks(fight.again);
/** Tiles from a hull at which an arrow still finds it. */
const HULL = 0.3;
/** Arrows from one deck within one run, at most. */
const SALVO = 3;

/** The nearest enemy a deck can reach, or -1; the one it is after comes first. */
function inRange(s: Sim, b: number): number {
  const { fleet } = s.boats;
  const { x, y } = fleet;
  const own = realmOf(s, b);
  const reach = armed(s, b) ? fight.guns.range : fight.range;
  const chosen = fleet.resolve(fleet.foe[b]);
  if (chosen >= 0 && fleet.state[chosen] !== AFLOAT.sink && Math.hypot(x[chosen] - x[b], y[chosen] - y[b]) <= reach) return chosen;
  let best = -1;
  let least: number = reach;
  for (let o = 0; o < fleet.count; o++) {
    if (o === b || !underWay(s, o)) continue;
    const d = Math.hypot(x[o] - x[b], y[o] - y[b]);
    if (d >= least || !atWar(s, own, realmOf(s, o))) continue;
    least = d;
    best = o;
  }
  return best;
}

/** Does this ship carry guns? Only those that were built for war. */
export const armed = (s: Sim, b: number): boolean => s.boats.fleet.kind[b] === BOAT.warship && (s.cities.get(s.boats.fleet.city[b])?.ages[LORE.war] ?? 0) >= fight.guns.era;

/** A shot from the side of a ship. Returns whether its guns speak at all. */
function broadside(s: Sim, b: number, foe: number, ticks: number): boolean {
  if (!armed(s, b)) return false;
  const { fleet } = s.boats;
  const { rng, effects } = s;
  if (rng.float() >= (ticks / TICKS_PER_SECOND / fight.guns.every) * Math.min(1.5, fleet.crew[b] / 6)) return true;
  const i = mate(s, b, rng.int(0, Math.max(0, fleet.crew[b] - 1)));
  if (i < 0) return true;
  const along = rng.range(-0.35, 0.35) * SHIP_DEFS[fleet.model[b]].long;
  const from = { x: fleet.x[b] + Math.cos(fleet.dir[b]) * along, y: fleet.y[b] + Math.sin(fleet.dir[b]) * along, z: fight.deck };
  const d = Math.max(0.5, Math.hypot(fleet.x[foe] - from.x, fleet.y[foe] - from.y));
  const off = 0.2 + d * fight.astray * 0.9;
  const lead = (fleet.speed[foe] * d) / SHOTS[SHOT.iron].speed;
  s.projectiles.fire(s, SHOT.iron, i, fleet.x[foe] + Math.cos(fleet.dir[foe]) * lead + rng.range(-off, off), fleet.y[foe] + Math.sin(fleet.dir[foe]) * lead + rng.range(-off, off) * 0.8, -1, fight.guns.harm, 'slain', from);
  const [dx, dy] = [(fleet.x[foe] - from.x) / d, (fleet.y[foe] - from.y) / d];
  effects.burst('muzzle', from.x + dx * 0.4, from.y + dy * 0.4, 1.4, 0.9, dx * 2, dy * 2);
  effects.sound('cannon', from.x, from.y, 0.9, rng.range(0.95, 1.12));
  s.navy.fights.note(s, b, foe);
  return true;
}

/** An iron ball comes down on the water: planks fly if there is a hull. */
export function holed(s: Sim, i: number, x: number, y: number, harm: number): boolean {
  if (s.boats.fleet.living === 0) return false;
  const { fleet } = s.boats;
  const b = s.boats.at(x, y, HULL * 1.4);
  if (b < 0 || fleet.state[b] === AFLOAT.sink || fleet.state[b] <= AFLOAT.launch) return false;
  s.effects.burst('planks', x, y, 0.8, 0.6);
  s.effects.sound('crumble', x, y, 0.6, 1.1);
  if (fleet.crew[b] > 0 && s.rng.float() < fight.guns.finds) {
    const target = mate(s, b, s.rng.int(0, fleet.crew[b] - 1));
    if (target >= 0) pierce(s, i, target, SOLDIER.arrow * 2, 'slain');
  }
  hurtBoat(s, b, harm, 'war');
  return true;
}

/** Everybody on deck who has a bow lets fly, each in their own time. `ticks` = since the last look. */
export function volley(s: Sim, b: number, ticks: number): void {
  const { fleet } = s.boats;
  const foe = inRange(s, b);
  if (foe < 0) return;
  if (broadside(s, b, foe, ticks)) return;
  const { rng } = s;
  const { pool } = s.animals;
  let due = (fleet.crew[b] * ticks) / TICKS_PER_SECOND / fight.reload;
  for (let n = 0; n < SALVO && due > 0; n++, due--) {
    if (rng.float() >= due) return;
    const i = mate(s, b, rng.int(0, Math.max(0, fleet.crew[b] - 1)));
    // Soldiers on a transport shoot only if that is their trade; on a warship there are bows for all.
    if (i < 0 || (fleet.kind[b] !== BOAT.warship && (pool.arm[i] & ARM.bow) === 0)) continue;
    const along = rng.range(-0.35, 0.35) * SHIP_DEFS[fleet.model[b]].long;
    shootAt(s, i, foe, { x: fleet.x[b] + Math.cos(fleet.dir[b]) * along, y: fleet.y[b] + Math.sin(fleet.dir[b]) * along, z: fight.deck }, 1);
    s.navy.fights.note(s, b, foe);
  }
}

/** An arrow of somebody at a boat, from a deck or a tower. */
export function shootAt(s: Sim, i: number, foe: number, from: { readonly x: number; readonly y: number; readonly z: number }, force: number): void {
  const { fleet } = s.boats;
  const { rng } = s;
  const d = Math.hypot(fleet.x[foe] - from.x, fleet.y[foe] - from.y);
  const time = d / SHOTS[SHOT.arrow].speed;
  const off = 0.25 + d * fight.astray;
  const along = rng.range(-0.35, 0.35) * SHIP_DEFS[fleet.model[foe]].long + fleet.speed[foe] * time;
  const x = fleet.x[foe] + Math.cos(fleet.dir[foe]) * along + rng.range(-off, off);
  const y = fleet.y[foe] + Math.sin(fleet.dir[foe]) * along + rng.range(-off, off) * 0.8;
  s.projectiles.fire(s, SHOT.arrow, i, x, y, -1, SOLDIER.arrow * fight.arrow * force * mightOf(s, i), 'slain', from);
  s.effects.sound('bow', from.x, from.y, 0.6, rng.range(0.9, 1.05));
}

/** An arrow comes down on the water: is there a deck below it? Returns whether it has hit an enemy ship. */
export function hitDeck(s: Sim, i: number, x: number, y: number, force: number, cause: Cause): boolean {
  if (s.boats.fleet.living === 0) return false;
  const { fleet } = s.boats;
  const b = s.boats.at(x, y, HULL);
  if (b < 0 || fleet.state[b] === AFLOAT.sink || fleet.state[b] <= AFLOAT.launch) return false;
  const own = i < 0 ? 0 : (s.cities.get(s.animals.pool.city[i])?.realm ?? 0);
  if (!atWar(s, own, realmOf(s, b))) return false;
  const { rng } = s;
  s.effects.burst('chips', x, y, 0.4, 0.4);
  const target = rng.float() < fight.finds * Math.min(1, fleet.crew[b] / 6) && fleet.crew[b] > 0 ? mate(s, b, rng.int(0, fleet.crew[b] - 1)) : -1;
  if (target >= 0) pierce(s, i, target, force, cause);
  else if ((s.cities.get(s.animals.pool.city[i])?.ages[LORE.war] ?? 0) >= fight.era && rng.float() < fight.fire) ignite(s, b);
  hurtBoat(s, b, fight.prick, 'war');
  return true;
}

/** Tiles from a point to the hull of a boat. */
function toHull(s: Sim, b: number, x: number, y: number): number {
  const { fleet } = s.boats;
  const def = SHIP_DEFS[fleet.model[b]];
  const [dx, dy] = [x - fleet.x[b], y - fleet.y[b]];
  const [cos, sin] = [Math.cos(fleet.dir[b]), Math.sin(fleet.dir[b])];
  return Math.hypot(Math.max(0, Math.abs(dx * cos + dy * sin) - def.long * 0.45), Math.max(0, Math.abs(dy * cos - dx * sin) - def.wide * 0.45));
}

/** Drives the bow into another ship, if it is there. `fleet.until` = when it can be done again. */
export function ram(s: Sim, b: number, foe: number): boolean {
  const { fleet } = s.boats;
  const def = SHIP_DEFS[fleet.model[b]];
  const [cos, sin] = [Math.cos(fleet.dir[b]), Math.sin(fleet.dir[b])];
  const [bx, by] = [fleet.x[b] + cos * def.long * 0.48, fleet.y[b] + sin * def.long * 0.48];
  if (s.tick < fleet.until[b] || fleet.speed[b] < fight.speed || toHull(s, foe, bx, by) > 0.35) return false;
  const force = Math.min(1.25, fleet.speed[b] / def.speed);
  fleet.until[b] = s.tick + AGAIN;
  s.navy.fights.note(s, b, foe);
  s.effects.burst('planks', bx, by, 1.1, 0.5);
  s.effects.burst('splash', bx, by, 1);
  s.effects.sound('crumble', bx, by, 1, 0.8);
  // The one who is hit is pushed aside, the other one stops dead.
  const [px, py] = [fleet.x[foe] + cos * fight.push, fleet.y[foe] + sin * fight.push];
  if (floats(s.world, s.world.at(px, py))) [fleet.x[foe], fleet.y[foe]] = [px, py];
  fleet.speed[b] *= -0.25;
  hurtBoat(s, foe, fight.ram * force, 'war');
  hurtBoat(s, b, fight.dents * force, 'war');
  return true;
}
