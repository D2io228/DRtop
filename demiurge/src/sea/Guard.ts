import { BOAT, SHIP_DEFS, BOAT_HARM, NAVY, RELATION, SAILING, secondsToTicks } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { swayOf } from '../realm/Rulers';
import type { Army } from '../war/Army';
import { flagshipOf, LEG } from '../war/Voyage';
import { landAtDock } from './Crews';
import type { Duty } from './Duties';
import { AFLOAT, ORDER } from './Fleet';
import { ram } from './Gunnery';
import { threatAt } from './Harm';
import { goHome, sendTo, turnTo } from './Orders';
import { summon } from './Press';
import { rest, sail, WAY_ON } from './Sailing';
import { atWar, bodyAt, enemyDocks, realmOf, threatened, underWay } from './Waters';

const { ships } = NAVY;
const CALLS = secondsToTicks(ships.calls);
/** Ticks for which fishers stay in port when an enemy sail is in sight. */
const SHUT = secondsToTicks(6);
/** Ticks until an idle ship asks again whether it is needed. */
const ASKS = secondsToTicks(7);
/** Tiles between an escort and the flagship, and beyond which it hurries after it. */
const STATION = 6;
const STRAYED = 15;
/** Tiles from a mark at which an escort lies still. */
const HOVE = 1.4;
/** Tiles from an enemy ship that is shot at while the crew gets ready to ram again. */
const BROADSIDE = 5;
const spot = { x: 0, y: 0 };

/** The army of the own kingdom that is on its way over this sea, or about to be, or null. */
function convoy(s: Sim, realm: number, body: number): Army | null {
  for (const army of s.armies.list) if (army.kingdom === realm && army.voyage?.lane.beach.body === body) return army;
  return null;
}

/** Warships: with a fleet of the own army, before the harbors of the enemy, or around the own ones. */
export const guard: Duty = {
  setOut(s, b) {
    const { fleet, harbors, ways } = s.boats;
    const { rng } = s;
    const realm = realmOf(s, b);
    const harbor = harbors.of(s, fleet.dock[b]);
    if (!harbor || s.diplomacy.wars(realm) === 0) return false;
    // Nobody casts off in a storm.
    if (threatAt(s, harbor.x, harbor.y) > BOAT_HARM.rough) return null;
    const body = ways.bodyOf(harbor.gate);
    const army = convoy(s, realm, body);
    fleet.foe[b] = fleet.army[b] = 0;
    if (army?.voyage) {
      // The fleet leaves together.
      if (army.voyage.leg < LEG.sail) return null;
      const flag = flagshipOf(fleet, army);
      if (flag >= 0) {
        fleet.army[b] = army.id;
        station(s, b, flag);
        sendTo(s, b, spot.x, spot.y, ORDER.guard);
        return true;
      }
    }
    const k = s.kingdoms.get(realm);
    const docks = enemyDocks(s, realm, body);
    if (docks.length > 0 && rng.float() < ships.hunts + (k ? swayOf(k, 'war') : 0) * 0.5) {
      // Before the harbor of the enemy, or not quite so near.
      const prey = harbors.of(s, docks[rng.int(0, docks.length - 1)]);
      if (prey && Math.hypot(prey.x - harbor.x, prey.y - harbor.y) < ships.prowl && roam(s, b, prey.x, prey.y, 14, body)) return true;
    }
    return roam(s, b, harbor.x, harbor.y, ships.patrol, body);
  },

  arrive() {
    // What there is to do here, the captain sees with the next look around.
  },

  work(s, b) {
    const { fleet, harbors } = s.boats;
    const foe = fleet.resolve(fleet.foe[b]);
    if (foe >= 0 && fleet.state[foe] !== AFLOAT.sink) return chase(s, b, foe);
    fleet.foe[b] = 0;
    const army = s.armies.get(fleet.army[b]);
    if (army?.voyage) {
      const flag = flagshipOf(fleet, army);
      if (flag >= 0 && fleet.state[flag] > AFLOAT.boarding) return escort(s, b, flag);
    }
    if ((s.tick + b) % 10 !== 0) return;
    const harbor = harbors.of(s, fleet.dock[b]);
    const tired = s.tick - fleet.left[b] > secondsToTicks(ships.trip[0] + ((b * 7) % 5) * ((ships.trip[1] - ships.trip[0]) / 4));
    if (tired || !harbor || fleet.army[b] !== 0 || s.diplomacy.wars(realmOf(s, b)) === 0 || !roam(s, b, fleet.x[b], fleet.y[b], 20, bodyAt(s, b))) goHome(s, b);
  },

  unload(s, b) {
    s.boats.fleet.army[b] = s.boats.fleet.foe[b] = 0;
  },
};

/** Sets sail for some place on open water around a point. */
function roam(s: Sim, b: number, x: number, y: number, reach: number, body: number): boolean {
  const { ways } = s.boats;
  const { rng } = s;
  for (let n = 0; n < 10; n++) {
    const angle = rng.range(0, Math.PI * 2);
    const away = reach * (0.35 + 0.65 * rng.float());
    const cell = ways.cellAt(x + Math.cos(angle) * away, y + Math.sin(angle) * away);
    if (ways.roomAt(cell) < 2 || ways.bodyOf(cell) !== body) continue;
    sendTo(s, b, ways.xOf(cell), ways.yOf(cell), ORDER.guard);
    return true;
  }
  return false;
}

/** The place of an escort: beside the flagship, on the side of the open sea when that lies at a beach. */
function station(s: Sim, b: number, flag: number): void {
  const { fleet, ways } = s.boats;
  const [x, y] = [fleet.x[flag], fleet.y[flag]];
  const side = b % 2 === 0 ? 1 : -1;
  if (fleet.state[flag] === AFLOAT.sail) {
    const [cos, sin] = [Math.cos(fleet.dir[flag]), Math.sin(fleet.dir[flag])];
    spot.x = x + cos * 2.5 - sin * side * STATION;
    spot.y = y + sin * 2.5 + cos * side * STATION;
  } else {
    let most = -1;
    for (let k = 0; k < 8; k++) {
      const angle = ((k + (b % 3) * 0.33) * Math.PI) / 4;
      const [px, py] = [x + Math.cos(angle) * STATION * 1.4, y + Math.sin(angle) * STATION * 1.4];
      const room = ways.roomAt(ways.cellAt(px, py)) + ((k + b) % 3) * 0.1;
      if (room <= most) continue;
      most = room;
      spot.x = px;
      spot.y = py;
    }
  }
  const cell = ways.cellAt(spot.x, spot.y);
  if (ways.roomAt(cell) > 0) return;
  const near = ways.nearest(spot.x, spot.y, 10);
  if (near < 0) return;
  spot.x = ways.xOf(near);
  spot.y = ways.yOf(near);
}

function escort(s: Sim, b: number, flag: number): void {
  const { fleet, ways } = s.boats;
  station(s, b, flag);
  const d = Math.hypot(spot.x - fleet.x[b], spot.y - fleet.y[b]);
  if (d < HOVE) return rest(fleet, b, fleet.x[b], fleet.y[b], fleet.dir[flag]);
  if (d > STRAYED && (s.tick + b) % 20 === 0 && !ways.clear(fleet.x[b], fleet.y[b], spot.x, spot.y)) return sendTo(s, b, spot.x, spot.y, ORDER.guard);
  steer(s, b, spot.x, spot.y);
}

/** Straight for a point, without looking for a way: for whoever has it in sight. */
function steer(s: Sim, b: number, x: number, y: number): number {
  const { fleet } = s.boats;
  const at = b * SAILING.marks * 2;
  fleet.way[at] = x;
  fleet.way[at + 1] = y;
  fleet.marks[b] = 1;
  fleet.mark[b] = fleet.waits[b] = 0;
  fleet.near[b] = Infinity;
  fleet.moved[b] = s.tick;
  const way = sail(s, b);
  if (way === WAY_ON.there) fleet.speed[b] *= 0.96;
  return way;
}

/** After another ship: at full speed into its side, and between two blows with arrows from a little farther off. */
function chase(s: Sim, b: number, foe: number): void {
  const { fleet, ways } = s.boats;
  const { x, y } = fleet;
  const d = Math.hypot(x[foe] - x[b], y[foe] - y[b]);
  if (d > ships.loses) {
    fleet.foe[b] = 0;
    return;
  }
  if (d > 5 && !ways.clear(x[b], y[b], x[foe], y[foe])) {
    if ((s.tick + b) % 10 === 0) sendTo(s, b, x[foe], y[foe], ORDER.guard);
    return;
  }
  if (ram(s, b, foe)) return;
  if (s.tick >= fleet.until[b]) {
    const time = Math.min(2, d / SHIP_DEFS[fleet.model[b]].speed) * fleet.speed[foe];
    steer(s, b, x[foe] + Math.cos(fleet.dir[foe]) * time, y[foe] + Math.sin(fleet.dir[foe]) * time);
    return;
  }
  // Around it, always the same way.
  const angle = Math.atan2(y[b] - y[foe], x[b] - x[foe]) + (b % 2 === 0 ? 0.8 : -0.8);
  const [px, py] = [x[foe] + Math.cos(angle) * BROADSIDE, y[foe] + Math.sin(angle) * BROADSIDE];
  if (ways.roomAt(ways.cellAt(px, py)) > 0) steer(s, b, px, py);
  else sail(s, b);
}

/** A look around from the mast, twice a second. */
export function captain(s: Sim, b: number): void {
  const { fleet, ways } = s.boats;
  if (fleet.trip[b] !== ORDER.guard || fleet.order[b] === ORDER.home || fleet.order[b] === ORDER.beach) return;
  const own = realmOf(s, b);
  const old = fleet.resolve(fleet.foe[b]);
  let best = -1;
  let most = -Infinity;
  for (let o = 0; o < fleet.count; o++) {
    if (o === b || !underWay(s, o) || !atWar(s, own, realmOf(s, o))) continue;
    const d = Math.hypot(fleet.x[o] - fleet.x[b], fleet.y[o] - fleet.y[b]);
    if (d > (o === old ? ships.loses : ships.sight)) continue;
    // Nobody lets go of an enemy they have by the hair.
    const worth = NAVY.prey[fleet.kind[o]] - d + (o === old ? 4 : 0);
    if (worth <= most) continue;
    most = worth;
    best = o;
  }
  // Whoever guards a fleet does not run after fishers.
  if (best >= 0 && fleet.army[b] !== 0 && fleet.kind[best] < BOAT.warship) best = -1;
  fleet.foe[b] = best < 0 ? 0 : fleet.handle(best);
  if (best >= 0 && fleet.state[b] === AFLOAT.sail && (most > -5 || ways.clear(fleet.x[b], fleet.y[b], fleet.x[best], fleet.y[best]))) turnTo(s, b, AFLOAT.work, ORDER.guard);
}

/** At the quay: is there something to do, and who comes along? */
export function idle(s: Sim, b: number, war: boolean, rests: number): void {
  const { fleet, harbors, ways } = s.boats;
  const [least] = SHIP_DEFS[fleet.model[b]].crew;
  if (fleet.state[b] === AFLOAT.boarding) {
    // Too few have come: another time.
    if (fleet.crew[b] < least && s.tick - fleet.since[b] > CALLS) {
      landAtDock(s, b);
      turnTo(s, b, AFLOAT.moored, ORDER.none);
      fleet.until[b] = s.tick + rests;
    }
    return;
  }
  if (!war || s.tick < fleet.until[b] || fleet.called[b] > 0) return;
  const c = s.cities.get(fleet.city[b]);
  const harbor = harbors.of(s, fleet.dock[b]);
  fleet.until[b] = s.tick + ASKS;
  if (!c || !harbor || c.held !== 0 || c.famine || fleet.health[b] < 0.6 || s.sieges.shut(c.id) || s.diplomacy.count(c.realm, RELATION.war) === 0) return;
  const body = ways.bodyOf(harbor.gate);
  if (threatAt(s, harbor.x, harbor.y) > BOAT_HARM.rough || (!convoy(s, c.realm, body) && !threatened(s, c.realm, body))) return;
  if (summon(s, b, c) > 0) fleet.until[b] = s.tick;
  else fleet.until[b] = s.tick + rests;
}

/** An enemy warship in sight: fishers and traders make for home, and nobody leaves the harbor. */
export function blockade(s: Sim, b: number): void {
  const { fleet } = s.boats;
  const own = realmOf(s, b);
  for (let o = 0; o < fleet.count; o++) {
    if (fleet.alive[o] === 0 || fleet.kind[o] >= BOAT.warship || fleet.state[o] < AFLOAT.moored || fleet.state[o] > AFLOAT.work) continue;
    const d = Math.abs(fleet.x[o] - fleet.x[b]) + Math.abs(fleet.y[o] - fleet.y[b]);
    if (d > ships.sight || !atWar(s, own, realmOf(s, o))) continue;
    if (fleet.state[o] <= AFLOAT.boarding) fleet.until[o] = Math.max(fleet.until[o], s.tick + SHUT);
    else if (fleet.order[o] > ORDER.beach) goHome(s, o);
  }
}
