import { ARMY, BOAT_HARM, NAVY, SAILING, secondsToTicks } from '../engine/config';
import { radiusOf, type City } from '../civ/City';
import { footing } from '../civ/Routes';
import type { Sim } from '../engine/Sim';
import { mate } from '../sea/Crews';
import { AFLOAT } from '../sea/Fleet';
import { threatAt } from '../sea/Harm';
import { landingsAt } from '../sea/Landings';
import { carry, lengthOf, STAGE, type Army } from './Army';
import { Scout, trail } from './Scout';
import { flagshipOf, LEG, type Voyage } from './Voyage';

const BOARDS = secondsToTicks(NAVY.boards);
const STORMS = secondsToTicks(NAVY.storms);
const LANDS = secondsToTicks(NAVY.lands);
const FORMS = secondsToTicks(NAVY.forms);
const scout = new Scout();

/** From the plaza of a city to the door of its dock; null = nobody can walk there. */
export function wayToDock(s: Sim, port: City, dock: number): Float32Array | null {
  const { world } = s;
  const b = world.buildings[dock];
  const tiles = b ? scout.way(world, footing(world, port.x, port.y), port.x, port.y, (x, y) => y * world.w + x === b.door) : null;
  return tiles && tiles.length > 1 ? trail(world, tiles) : null;
}

function enter(s: Sim, voyage: Voyage, leg: number): void {
  voyage.leg = leg;
  voyage.since = voyage.touched = s.tick;
}

/** Soldiers on board of all its boats, without those who have watched them. */
export function aboard(s: Sim, { boats }: Voyage): number {
  const { fleet } = s.boats;
  const { pool } = s.animals;
  let n = 0;
  for (const handle of boats) {
    const b = fleet.resolve(handle);
    for (let seat = 0; b >= 0 && seat < fleet.crew[b]; seat++) {
      const i = mate(s, b, seat);
      if (i >= 0 && pool.post[i] !== 0) n++;
    }
  }
  return n;
}

/** Whoever has not come along by now is on their own. */
function leaveBehind(s: Sim, army: Army): void {
  const { pool } = s.animals;
  for (let i = 0; i < pool.count; i++) if (pool.army[i] === army.id && pool.alive[i] === 1 && pool.boat[i] === 0) pool.post[i] = 0;
}

/** No fleet puts to sea in a storm. It waits for a while, with everybody on board. */
export const weathers = (s: Sim, { x, y, voyage }: Army): boolean => voyage !== null && s.tick - voyage.since < STORMS && threatAt(s, x, y) > BOAT_HARM.rough;

/** What an army does on the water and at its edge. Returns false while it goes on foot like any other. */
export function cross(s: Sim, army: Army, pointless: boolean): boolean {
  const { voyage } = army;
  if (!voyage) return false;
  switch (voyage.leg) {
    case LEG.embark:
      if (pointless) s.armies.turnBack(s, army);
      else embark(s, army, voyage);
      return true;
    case LEG.sail:
      if (carried(s, army) && pointless) s.armies.turnBack(s, army);
      else if (army.voyage) approach(s, army, voyage);
      return true;
    case LEG.land:
      land(s, army, voyage);
      return true;
    case LEG.board:
      if (s.tick - voyage.since <= BOARDS && aboard(s, voyage) < army.people && flagshipOf(s.boats.fleet, army) >= 0) return true;
      if (weathers(s, army)) return true;
      leaveBehind(s, army);
      enter(s, voyage, LEG.home);
      return true;
    case LEG.home:
      if (carried(s, army)) moor(s, army, voyage);
      return true;
    default:
      return false;
  }
}

/** The banner has come to the pier, or back to the beach. Returns false when there is no water before it. */
export function atWater(s: Sim, army: Army): boolean {
  const { voyage } = army;
  if (voyage?.leg === LEG.port) enter(s, voyage, LEG.embark);
  else if (voyage?.leg === LEG.back) enter(s, voyage, LEG.board);
  else return false;
  s.effects.sound('horn', army.x, army.y, 0.8, 0.9);
  return true;
}

function embark(s: Sim, army: Army, voyage: Voyage): void {
  const [on, late] = [aboard(s, voyage), s.tick - voyage.since > BOARDS];
  if (on < army.people && !late && flagshipOf(s.boats.fleet, army) >= 0) return;
  if (on < ARMY.least) return s.armies.turnBack(s, army);
  if (weathers(s, army)) return;
  leaveBehind(s, army);
  voyage.sailed = on;
  voyage.landings = landingsAt(s, voyage.lane, voyage.boats.length);
  enter(s, voyage, LEG.sail);
  s.effects.sound('warhorn', army.x, army.y, 0.9, 0.85);
}

/** The banner is where the first of its boats is. Without a boat there is no army any more. */
function carried(s: Sim, army: Army): boolean {
  const { fleet } = s.boats;
  const b = flagshipOf(fleet, army);
  if (b < 0) {
    leaveBehind(s, army);
    endVoyage(s, army);
    s.armies.enter(s, army, STAGE.disband);
    return false;
  }
  army.x = fleet.x[b];
  army.y = fleet.y[b];
  army.dx = Math.cos(fleet.dir[b]);
  army.dy = Math.sin(fleet.dir[b]);
  army.speed = 0;
  return true;
}

/** The first boat has run up to the shore: everybody out, and into line. */
function approach(s: Sim, army: Army, voyage: Voyage): void {
  const { fleet } = s.boats;
  if (!voyage.boats.some((handle) => fleet.state[Math.max(0, fleet.resolve(handle))] === AFLOAT.work && fleet.resolve(handle) >= 0)) return;
  const goal = s.cities.get(army.goal);
  const { beach } = voyage.lane;
  const way = goal && s.routes.march(s, beach.x, beach.y, goal, radiusOf(goal) + ARMY.halt);
  if (!way || way.length < 4) return s.armies.turnBack(s, army);
  army.way = way;
  // The ranks form behind the banner, up from the water.
  army.along = Math.min(NAVY.beach.inland, lengthOf(army) * 0.6);
  carry(army);
  s.armies.close(s, army);
  enter(s, voyage, LEG.land);
  s.effects.sound('warhorn', army.x, army.y, 1, 1.05);
}

function land(s: Sim, army: Army, voyage: Voyage): void {
  const { fleet } = s.boats;
  const late = s.tick - voyage.since > LANDS;
  for (const handle of voyage.boats) {
    const b = fleet.resolve(handle);
    if (b >= 0 && !late && fleet.state[b] !== AFLOAT.sink && fleet.crew[b] > NAVY.watch) return;
  }
  if (s.tick - voyage.touched < FORMS && !late) return;
  // Those who watch the boats no longer count.
  stayWithBoats(s, army, voyage);
  enter(s, voyage, LEG.ashore);
  s.armies.enter(s, army, STAGE.march);
  s.effects.sound('warhorn', army.x, army.y, 0.8, 1.1);
  s.events.emit('army.landed', 2, { war: army.war, army: army.id, kingdom: army.kingdom, name: army.name, goal: army.goalName, goalId: army.goal, people: army.people, person: army.generalId, general: army.generalName }, army.x, army.y);
}

function stayWithBoats(s: Sim, army: Army, { boats }: Voyage): void {
  const { fleet } = s.boats;
  const { pool } = s.animals;
  for (const handle of boats) {
    const b = fleet.resolve(handle);
    if (b < 0) continue;
    for (let seat = 0; seat < fleet.crew[b]; seat++) {
      const i = pool.resolve(fleet.seats[b * SAILING.seats + seat]);
      if (i >= 0 && pool.army[i] === army.id) {
        pool.post[i] = 0;
        army.people--;
      }
    }
  }
}

/** Home again, as soon as the last boat has made fast. */
function moor(s: Sim, army: Army, voyage: Voyage): void {
  const { fleet } = s.boats;
  for (const handle of voyage.boats) {
    const b = fleet.resolve(handle);
    if (b >= 0 && (fleet.state[b] === AFLOAT.sail || fleet.state[b] === AFLOAT.work)) return;
  }
  endVoyage(s, army);
  s.armies.finish(s, army);
}

/** Whatever happens to the army now, its boats are free again. */
export function endVoyage(s: Sim, army: Army): void {
  const { fleet } = s.boats;
  for (const handle of army.voyage?.boats ?? []) {
    const b = fleet.resolve(handle);
    if (b >= 0) fleet.army[b] = 0;
  }
  army.voyage = null;
}

/** Turns an army around that has a sea to cross. Returns false when it can walk home. */
export function backOver(s: Sim, army: Army): boolean {
  const { voyage } = army;
  if (!voyage) return false;
  army.speed = 0;
  if (voyage.leg <= LEG.embark) {
    endVoyage(s, army);
    return false;
  }
  if (voyage.leg === LEG.sail) {
    enter(s, voyage, LEG.home);
    s.armies.enter(s, army, STAGE.home);
    return true;
  }
  if (voyage.leg > LEG.ashore) return true;
  const { world } = s;
  const { beach } = voyage.lane;
  const shore = footing(world, beach.x, beach.y);
  const tiles = flagshipOf(s.boats.fleet, army) < 0 ? null : scout.way(world, footing(world, army.x, army.y), beach.x, beach.y, (x, y) => y * world.w + x === shore);
  if (!tiles) return remain(s, army);
  enter(s, voyage, LEG.back);
  s.armies.enter(s, army, STAGE.home);
  army.way = tiles.length > 1 ? trail(world, tiles) : Float32Array.of(army.x, army.y, beach.x, beach.y);
  army.along = 0;
  carry(army);
  return true;
}

/** No boat waits for them. They hold what they have taken as long as the war lasts; after that everybody looks for a new home. */
function remain(s: Sim, army: Army): boolean {
  const goal = s.cities.get(army.goal);
  if (goal && s.wars.get(army.war) && goal.held === army.kingdom && army.hunger < ARMY.starves) s.armies.halt(s, army, NAVY.garrison);
  else {
    endVoyage(s, army);
    s.armies.enter(s, army, STAGE.disband);
  }
  return true;
}

/** The way on after a battle; null = nothing but the usual one. */
export function onward(s: Sim, army: Army): Float32Array | null {
  const { voyage } = army;
  if (voyage?.leg !== LEG.port) return null;
  const { world } = s;
  const door = world.buildings[voyage.lane.dock]?.door ?? -1;
  const tiles = door < 0 ? null : scout.way(world, footing(world, army.x, army.y), army.x, army.y, (x, y) => y * world.w + x === door);
  return tiles && tiles.length > 1 ? trail(world, tiles) : null;
}
