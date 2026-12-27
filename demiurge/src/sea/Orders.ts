import { BOAT, SAILING } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { STAND } from '../world/Building';
import { landOnBeach } from './Crews';
import { AFLOAT, ORDER } from './Fleet';
import type { Harbor } from './Harbors';
import { wreck } from './Harm';
import { plan } from './Sailing';

/** Tiles from a boat to the cell of open water it counts as being in. */
const NEAR = 10;

/** Changes what a boat does. */
export function turnTo(s: Sim, b: number, state: number, order: number): void {
  const { fleet } = s.boats;
  fleet.state[b] = state;
  fleet.order[b] = order;
  fleet.since[b] = s.tick;
  fleet.tries[b] = 0;
}

/** Sets sail for a point. The duty of the trip hears of the arrival. */
export function sendTo(s: Sim, b: number, x: number, y: number, order: number): void {
  const { fleet, harbors } = s.boats;
  fleet.goalX[b] = x;
  fleet.goalY[b] = y;
  turnTo(s, b, AFLOAT.sail, order);
  plan(s, b, harbors.of(s, fleet.dock[b]));
}

/** Back to the own quay, or to another one of the city, or to the next beach. */
export function goHome(s: Sim, b: number): void {
  const { fleet, harbors } = s.boats;
  const harbor = harbors.of(s, fleet.dock[b]);
  if (harbor) {
    const { x, y } = harbors.berth(harbor, fleet.kind[b], fleet.berth[b]);
    sendTo(s, b, x, y, ORDER.home);
  } else if (!rehome(s, b)) seekBeach(s, b);
}

/** Another dock of the city takes the boat in; if it is at sea, it turns there. */
export function rehome(s: Sim, b: number): boolean {
  const { fleet, harbors, ways } = s.boats;
  const city = s.cities.get(fleet.city[b]);
  if (!city) return false;
  for (const dock of city.buildings) {
    const harbor = dock.stand === STAND.whole ? harbors.of(s, dock.id) : null;
    if (!harbor || ways.bodyOf(harbor.gate) !== ways.bodyOf(ways.nearest(fleet.x[b], fleet.y[b], NEAR))) continue;
    const place = freeBerth(s, harbor, fleet.kind[b]);
    if (place < 0) continue;
    fleet.dock[b] = dock.id;
    fleet.berth[b] = place;
    const { x, y } = harbors.berth(harbor, fleet.kind[b], place);
    // Even an empty boat is towed over.
    if (fleet.state[b] >= AFLOAT.sail) sendTo(s, b, x, y, ORDER.home);
    return true;
  }
  return false;
}

/** The first place at a dock that no boat of this kind has, or -1. */
export function freeBerth(s: Sim, harbor: Harbor, kind: number): number {
  const { fleet, harbors } = s.boats;
  const all = harbors.places(harbor, kind);
  // Large ships ride at anchor, and are in nobody's way beside the pier.
  const beside = harbor.berths.length > 0;
  const small = kind === BOAT.fisher && beside;
  for (let place = 0; place < all; place++) {
    let taken = false;
    for (let b = 0; b < fleet.count && !taken; b++) taken = fleet.alive[b] === 1 && fleet.dock[b] === harbor.dock && fleet.berth[b] === place && (fleet.kind[b] === BOAT.fisher && beside) === small && fleet.state[b] !== AFLOAT.sink;
    if (!taken) return place;
  }
  return -1;
}

/** Without a harbor they make for land, near home if it is near. */
export function seekBeach(s: Sim, b: number): void {
  const { fleet, ways } = s.boats;
  const city = s.cities.get(fleet.city[b]);
  const [x, y] = [fleet.x[b], fleet.y[b]];
  const body = ways.bodyOf(ways.nearest(x, y, NEAR));
  let best = city && body !== 0 ? ways.nearest(city.x, city.y, SAILING.beach, 1, body) : -1;
  if (best < 0) {
    // Any shore will do: the nearest cell with land beside it.
    let least = Infinity;
    for (let dy = -SAILING.beach; dy <= SAILING.beach; dy += SAILING.cell) {
      for (let dx = -SAILING.beach; dx <= SAILING.beach; dx += SAILING.cell) {
        const cell = ways.cellAt(x + dx, y + dy);
        if (ways.roomAt(cell) !== 1 || ways.bodyOf(cell) !== body || dx * dx + dy * dy >= least) continue;
        least = dx * dx + dy * dy;
        best = cell;
      }
    }
  }
  if (best >= 0) sendTo(s, b, ways.xOf(best), ways.yOf(best), ORDER.beach);
  else abandon(s, b);
}

/** The crew gets out, wherever that is, and leaves the boat to the waves. */
export function abandon(s: Sim, b: number): void {
  if (landOnBeach(s, b, 6)) turnTo(s, b, AFLOAT.adrift, ORDER.none);
  // No land in sight: swimming is the last chance.
  else wreck(s, b, 'age');
}

/** The way is blocked: another one, or home, or the nearest beach. */
export function lookAgain(s: Sim, b: number): void {
  const { fleet, harbors } = s.boats;
  if (++fleet.tries[b] < SAILING.tries) plan(s, b, harbors.of(s, fleet.dock[b]));
  else if (fleet.order[b] > ORDER.beach) goHome(s, b);
  else if (fleet.order[b] === ORDER.home) seekBeach(s, b);
  else abandon(s, b);
}

/** There is land where the boat was: into the water beside it, or it breaks. */
export function strand(s: Sim, b: number): void {
  const { fleet } = s.boats;
  const { world } = s;
  for (let r = 1; r <= 2; r++) {
    for (let k = 0; k < 8; k++) {
      const x = fleet.x[b] + Math.cos((k * Math.PI) / 4) * r;
      const y = fleet.y[b] + Math.sin((k * Math.PI) / 4) * r;
      const tile = world.at(x, y);
      if (tile < 0 || !world.isDeep(tile) || world.building[tile] !== 0) continue;
      fleet.x[b] = x;
      fleet.y[b] = y;
      return;
    }
  }
  landOnBeach(s, b, 3);
  s.effects.burst('dust', fleet.x[b], fleet.y[b], 1.2);
  wreck(s, b, 'land');
  // It lies on dry land in pieces: there is nothing to sink.
  fleet.release(b);
}
