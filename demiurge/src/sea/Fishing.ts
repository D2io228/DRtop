import { BOAT, SHIP_DEFS, BOAT_HARM, FISHING, GOOD, secondsToTicks, TICKS_PER_SECOND } from '../engine/config';
import { foodOf, store, type City } from '../civ/City';
import type { Sim } from '../engine/Sim';
import type { Duty } from './Duties';
import { ORDER } from './Fleet';
import type { Harbor } from './Harbors';
import { dares, threatAt } from './Harm';
import { goHome, sendTo } from './Orders';
import { floats } from './SeaChart';
import type { Course } from './SeaWays';
import { paceOf } from './Swell';

const HAUL = secondsToTicks(FISHING.haul);
const TRIP = secondsToTicks(FISHING.trip);
/** Two boats do not fish closer to each other than this, in tiles. */
const ALONE = 5;
/** Hauls that a good place gives before it is empty. */
const HAULS = 3.2;
/** The angle between two seeds of a sunflower. */
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** Full stores: nobody goes out for more. */
const ENOUGH = 0.95;

/** Food one haul would bring at a place. The net is round. */
export function haulAt(s: Sim, x: number, y: number): number {
  const { world } = s;
  const { net, leaves, share, perFood } = FISHING;
  let fish = 0;
  const [cx, cy] = [Math.floor(x), Math.floor(y)];
  for (let dy = -net; dy <= net; dy++) {
    for (let dx = -net; dx <= net; dx++) {
      if (dx * dx + dy * dy > net * net + 1 || !world.inside(cx + dx, cy + dy)) continue;
      const i = (cy + dy) * world.w + cx + dx;
      if (world.isDeep(i)) fish += Math.max(0, world.fish[i] - leaves);
    }
  }
  return (fish * share) / perFood;
}

/** Draws the net: the fish are gone from the water. Returns the food. */
function drawNet(s: Sim, x: number, y: number): number {
  const { world } = s;
  const { net, leaves, share } = FISHING;
  const food = haulAt(s, x, y);
  const [cx, cy] = [Math.floor(x), Math.floor(y)];
  for (let dy = -net; dy <= net; dy++) {
    for (let dx = -net; dx <= net; dx++) {
      if (dx * dx + dy * dy > net * net + 1 || !world.inside(cx + dx, cy + dy)) continue;
      const i = (cy + dy) * world.w + cx + dx;
      if (world.isDeep(i) && world.fish[i] > leaves) world.fish[i] -= (world.fish[i] - leaves) * share;
    }
  }
  return food;
}

/** Does another boat fish here, or is one on its way? */
function crowded(s: Sim, b: number, x: number, y: number): boolean {
  const { fleet } = s.boats;
  for (let k = 0; k < fleet.count; k++) {
    if (k === b || fleet.alive[k] === 0 || fleet.order[k] !== ORDER.fish) continue;
    if (Math.abs(fleet.goalX[k] - x) < ALONE && Math.abs(fleet.goalY[k] - y) < ALONE) return true;
  }
  return false;
}

/**
 * The place that brings most food for the time it costs: a rich shoal nearby, and when that is
 * empty, one farther out. Null if nothing is worth the way.
 */
export function findShoal(s: Sim, b: number, harbor: Harbor, course: Course): { x: number; y: number } | null {
  const { fleet, ways } = s.boats;
  const { rng } = s;
  const def = SHIP_DEFS[fleet.model[b]];
  let best: { x: number; y: number } | null = null;
  let most = 0;
  const turn = rng.range(0, Math.PI * 2);
  for (let n = 0; n < FISHING.looks; n++) {
    // Spread like the seeds of a sunflower, denser near the harbor: no shoal slips through.
    const angle = turn + n * GOLDEN;
    const away = FISHING.near + ((FISHING.reach - FISHING.near) * (n + rng.float())) / FISHING.looks;
    const x = harbor.x + Math.cos(angle) * away;
    const y = harbor.y + Math.sin(angle) * away;
    const cell = ways.cellAt(x, y);
    if (ways.roomAt(cell) === 0 || ways.bodyOf(cell) !== ways.bodyOf(harbor.gate)) continue;
    const way = ways.length(course, x, y);
    if (way > FISHING.reach) continue;
    const haul = haulAt(s, x, y);
    if (haul < FISHING.poor * 1.4 || crowded(s, b, x, y) || !dares(s, fleet.model[b], harbor.x, harbor.y, x, y)) continue;
    const seconds = (way * 2) / def.speed + (HAULS + 1.5) * FISHING.haul;
    const worth = Math.min(def.hold, haul * HAULS) / seconds;
    if (worth <= most) continue;
    most = worth;
    best = { x: ways.xOf(cell), y: ways.yOf(cell) };
  }
  return best;
}

/** Can this boat leave for a catch now? */
export function readyToFish(s: Sim, b: number, city: City): boolean {
  const { fleet } = s.boats;
  return fleet.kind[b] === BOAT.fisher && fleet.burning[b] === 0 && fleet.health[b] >= BOAT_HARM.worn && s.tick >= fleet.until[b]
    && foodOf(city) < city.foodRoom * ENOUGH && s.sieges.of(city.id) === null && s.boats.harbors.of(s, fleet.dock[b]) !== null;
}

/** Out to a shoal, cast the nets until the hold is full or the day is over, and home. */
export const fishing: Duty = {
  setOut(s, b) {
    const { fleet, harbors, ways } = s.boats;
    const city = s.cities.get(fleet.city[b]);
    const harbor = harbors.of(s, fleet.dock[b]);
    if (!city || !harbor || threatAt(s, harbor.x, harbor.y) > BOAT_HARM.rough || !readyToFish(s, b, city)) return false;
    const course = ways.toward(harbor.gate);
    if (!course) return null;
    const shoal = findShoal(s, b, harbor, course);
    if (!shoal) return false;
    fleet.good[b] = GOOD.fish;
    fleet.load[b] = 0;
    sendTo(s, b, shoal.x, shoal.y, ORDER.fish);
    return true;
  },

  arrive(s, b) {
    const { fleet } = s.boats;
    fleet.until[b] = s.tick + HAUL;
    cast(s, b);
  },

  work(s, b) {
    const { fleet } = s.boats;
    // Slowly on with the wind, the net behind.
    const { world } = s;
    const pace = (FISHING.drift / HAUL) * (0.6 + 0.4 * paceOf(fleet, b));
    const turn = Math.sin((s.tick + b * 37) * 0.011) * 0.004;
    fleet.dir[b] += turn;
    fleet.speed[b] += (pace * TICKS_PER_SECOND - fleet.speed[b]) * 0.06;
    const nx = fleet.x[b] + Math.cos(fleet.dir[b]) * pace + fleet.airX[b] * 0.004;
    const ny = fleet.y[b] + Math.sin(fleet.dir[b]) * pace + fleet.airY[b] * 0.004;
    if (floats(world, world.at(nx, ny)) && s.boats.ways.roomAt(s.boats.ways.cellAt(nx, ny)) > 0) {
      fleet.x[b] = nx;
      fleet.y[b] = ny;
    } else fleet.dir[b] += 0.05;
    if (s.tick < fleet.until[b]) return;
    haul(s, b);
  },

  unload(s, b, city) {
    const { fleet, harbors } = s.boats;
    if (fleet.good[b] !== GOOD.fish || fleet.load[b] <= 0) return;
    harbors.land(fleet.dock[b], s.tick, fleet.load[b]);
    fleet.brought[b] += fleet.load[b];
    s.effects.burst('catch', fleet.x[b], fleet.y[b], 1.4, 0.4);
    s.effects.sound('stow', fleet.x[b], fleet.y[b], 0.8, 1.2);
    // Every hand takes a basket up to the store; the barrels are rolled there.
    const baskets = Math.min(fleet.load[b], fleet.crew[b] * FISHING.basket);
    store(city, GOOD.fish, fleet.load[b] - baskets);
    fleet.load[b] = baskets;
  },
};

function cast(s: Sim, b: number): void {
  const { fleet } = s.boats;
  const [x, y] = netAt(s, b);
  s.effects.burst('ring', x, y);
  s.effects.sound('splash', x, y, 0.25, 1.5);
  fleet.hauls[b]++;
}

/** Where the net is: behind the stern. */
function netAt(s: Sim, b: number): [number, number] {
  const { fleet } = s.boats;
  return [fleet.x[b] - Math.cos(fleet.dir[b]) * 1.7, fleet.y[b] - Math.sin(fleet.dir[b]) * 1.7];
}

/** The net comes up. Then once more, or to a better place, or home. */
function haul(s: Sim, b: number): void {
  const { fleet, harbors, ways } = s.boats;
  const { rng } = s;
  const def = SHIP_DEFS[fleet.model[b]];
  const [x, y] = [fleet.x[b], fleet.y[b]];
  // Two pull faster and lose less than one.
  const hands = 0.7 + 0.3 * Math.min(1, (fleet.crew[b] - 1) / Math.max(1, def.crew[1] - 1));
  const got = Math.min(def.hold - fleet.load[b], drawNet(s, x, y) * hands * rng.range(0.7, 1.3));
  fleet.load[b] += got;
  const [nx, ny] = netAt(s, b);
  if (got > 1) {
    s.effects.burst('catch', nx, ny, Math.min(1.6, 0.4 + got / 10), 0.2);
    s.effects.sound('fish', x, y, 0.5);
  } else s.effects.burst('droplets', nx, ny, 0.6);
  const late = s.tick - fleet.left[b] > TRIP;
  if (late || fleet.load[b] >= def.hold * 0.97) return goHome(s, b);
  if (haulAt(s, x, y) >= FISHING.poor) {
    fleet.until[b] = s.tick + HAUL;
    return cast(s, b);
  }
  // Nothing left here: somewhere else, if the day is long enough.
  const harbor = harbors.of(s, fleet.dock[b]);
  const course = harbor && fleet.hauls[b] < 9 && s.tick - fleet.left[b] < TRIP * 0.6 ? ways.toward(harbor.gate) : null;
  const next = harbor && course ? findShoal(s, b, harbor, course) : null;
  if (next && Math.hypot(next.x - x, next.y - y) < FISHING.reach / 2) sendTo(s, b, next.x, next.y, ORDER.fish);
  else goHome(s, b);
}
