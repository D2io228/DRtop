import { BOAT, BUILDING, SICKNESS, VOYAGE, yearsToTicks } from '../engine/config';
import { doorX, doorY, type City } from '../civ/City';
import type { Sim } from '../engine/Sim';
import type { Harbor } from '../sea/Harbors';
import { STAND } from '../world/Building';
import { lengthOf, pavedOf, type HaltKey, type TradeRoute } from './Route';

/** Ticks between two looks at the way of a route: roads grow, and lakes rise. */
const AGAIN = yearsToTicks(3);
const marks = new Float32Array(256);

/** The harbor of a town ships from elsewhere can call at, or null. */
export function harborOf(s: Sim, c: City): Harbor | null {
  for (const b of c.buildings) {
    if (b.type !== BUILDING.dock || b.stand !== STAND.whole) continue;
    const harbor = s.boats.harbors.of(s, b.id);
    if (harbor) return harbor;
  }
  return null;
}

/** What keeps travellers from setting out: gates that are locked, an army before them, warships before the harbor. */
export function haltOf(s: Sim, route: TradeRoute, a: City, b: City): HaltKey | null {
  for (const c of [a, b]) {
    if (s.sieges.of(c.id)?.shut) return 'siege';
    if (c.locked !== 0 || c.sick >= SICKNESS.known) return 'plague';
    if (route.sea && blockaded(s, c)) return 'blockade';
  }
  return null;
}

/** Do warships of an enemy lie before the harbor of a town? */
export function blockaded(s: Sim, c: City): boolean {
  const { fleet } = s.boats;
  if (fleet.living === 0 || s.diplomacy.wars(c.realm) === 0) return false;
  const harbor = harborOf(s, c);
  if (!harbor) return false;
  for (let b = 0; b < fleet.count; b++) {
    if (fleet.alive[b] === 0 || fleet.kind[b] !== BOAT.warship || fleet.crew[b] === 0) continue;
    if (Math.hypot(fleet.x[b] - harbor.x, fleet.y[b] - harbor.y) > VOYAGE.blockade) continue;
    const owner = s.cities.get(fleet.city[b]);
    if (owner && s.wars.between(owner.realm, c.realm)) return true;
  }
  return false;
}

/** Looks at the way again when it is time, or when the map has changed. False = there is none any more. */
export function survey(s: Sim, route: TradeRoute, a: City, b: City): boolean {
  const { ways } = s.boats;
  if (route.sea ? route.chart === ways.version && s.tick - route.surveyed < AGAIN : s.tick - route.surveyed < AGAIN) return true;
  const way = route.sea ? seaWay(s, a, b) : s.routes.march(s, a.x, a.y, b, 1);
  // The way over the sea is still being worked out: the old one serves until then.
  if (way === undefined) return true;
  if (!way || way.length < 4) return false;
  route.way = way;
  route.length = lengthOf(way);
  route.paved = route.sea ? 0 : pavedOf(s, way);
  route.surveyed = s.tick;
  route.chart = ways.version;
  route.version++;
  return true;
}

/** From plaza to plaza: down to the pier, over the sea, and up again. Undefined = ask again later; null = there is no way. */
function seaWay(s: Sim, a: City, b: City): Float32Array | null | undefined {
  const { ways } = s.boats;
  const [from, to] = [harborOf(s, a), harborOf(s, b)];
  // A dock may be rebuilt: nobody forgets the way for that.
  if (!from || !to) return undefined;
  if (ways.bodyOf(from.gate) !== ways.bodyOf(to.gate)) return null;
  const course = ways.toward(from.gate);
  if (!course) return undefined;
  const n = ways.trace(course, to.x, to.y, marks, 0, marks.length / 2, true);
  if (n === 0) return null;
  const [pier, quay] = [s.world.buildings[from.dock], s.world.buildings[to.dock]];
  const line = [a.x, a.y];
  if (pier) line.push(doorX(s.world, pier), doorY(s.world, pier));
  line.push(from.x, from.y);
  for (let k = 0; k < n * 2; k++) line.push(marks[k]);
  if (quay) line.push(doorX(s.world, quay), doorY(s.world, quay));
  line.push(b.x, b.y);
  return Float32Array.from(line);
}
