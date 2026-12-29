import { BOAT, BUILDING, GOOD, HARBOR, secondsToTicks, MODELS_FOR, RIDING, SHIP, SHIP_DEFS } from '../engine/config';
import { doorX, doorY, foodOf, take, type City } from '../civ/City';
import { finish, provide } from '../civ/trades/trade';
import { WAY, walkTo } from '../civ/Walk';
import type { Sim } from '../engine/Sim';
import { face } from '../sim/Travel';
import { STAND, type Building } from '../world/Building';
import { AFLOAT, ORDER } from './Fleet';
import { readyToFish } from './Fishing';
import { freeBerth, turnTo } from './Orders';

const EVERY = secondsToTicks(HARBOR.every);
/** Tiles of way a bag is packed for before a trip. */
const PACKED = 45;

/** What a slip that is needed for a ship of war is worth to somebody at the harbor who looks for work: more than a full crew. */
const URGENT = 8;

/** Docks look after their boats: a few cities per tick, so that the work never piles up. */
export function tendHarbors(s: Sim): void {
  for (const c of s.cities.list) {
    if ((s.tick + c.id * 7) % EVERY !== 0 || c.members.length === 0) continue;
    for (const dock of c.buildings) if (dock.type === BUILDING.dock && dock.stand === STAND.whole) furnish(s, c, dock);
  }
}

/** One more fishing boat, if there are hands for it, wood, and a place. */
function furnish(s: Sim, c: City, dock: Building): void {
  const { fleet } = s.boats;
  let docks = 0;
  for (const b of c.buildings) if (b.type === BUILDING.dock && b.stand === STAND.whole) docks++;
  const wanted = Math.min(HARBOR.boats, Math.ceil(c.members.length / (HARBOR.people * docks)));
  let boats = 0;
  for (let b = 0; b < fleet.count; b++) {
    if (fleet.alive[b] === 0 || fleet.dock[b] !== dock.id || fleet.state[b] === AFLOAT.sink) continue;
    // One slip, one boat at a time.
    if (fleet.state[b] <= AFLOAT.launch) return;
    if (fleet.kind[b] === BOAT.fisher) boats++;
  }
  if (boats < wanted && !s.navy.claims(dock.id)) layKeel(s, c, dock, BOAT.fisher);
}

/** Hands the fishing boats of a city have a use for, with those that are still being built. */
export function benchesOf(s: Sim, c: City): number {
  const { fleet, harbors } = s.boats;
  let n = 0;
  for (const dock of c.buildings) {
    if (dock.type !== BUILDING.dock || dock.stand !== STAND.whole || !harbors.of(s, dock.id)) continue;
    let own = 0;
    for (let b = 0; b < fleet.count; b++) if (fleet.alive[b] === 1 && fleet.dock[b] === dock.id && fleet.kind[b] === BOAT.fisher && fleet.state[b] !== AFLOAT.sink) own += SHIP_DEFS[SHIP.boat].crew[1];
    // Without a boat somebody has to build the first one.
    n += Math.max(own, HARBOR.perBoat);
  }
  return n;
}

/** The best model a town knows how to build for this use, has the yard for, and the wood; without enough wood the simplest one. -1 = none. */
export function modelFor(c: City, kind: number): number {
  let simple = -1;
  const yard = c.buildings.some((b) => b.type === BUILDING.shipyard && b.stand === STAND.whole);
  for (const model of MODELS_FOR[kind]) {
    const def = SHIP_DEFS[model];
    if (c.era < def.era || (def.yard && !yard)) continue;
    if (c.stock[GOOD.wood] >= def.wood + HARBOR.spare) return model;
    simple = model;
  }
  return simple;
}

/** Begins a boat on the slip of a dock, with wood from the stores. Returns its slot, or -1. */
export function layKeel(s: Sim, c: City, dock: Building, kind: number, model = modelFor(c, kind)): number {
  const { fleet, harbors } = s.boats;
  if (model < 0) return -1;
  const def = SHIP_DEFS[model];
  const harbor = harbors.of(s, dock.id);
  if (!harbor || c.era < def.era || c.stock[GOOD.wood] < def.wood + HARBOR.spare) return -1;
  const place = freeBerth(s, harbor, kind);
  const b = place < 0 ? -1 : fleet.allocate();
  if (b < 0) return -1;
  take(c, GOOD.wood, def.wood);
  fleet.kind[b] = kind;
  fleet.model[b] = model;
  fleet.race[b] = c.race;
  fleet.color[b] = c.color;
  fleet.city[b] = c.id;
  fleet.dock[b] = dock.id;
  fleet.berth[b] = place;
  fleet.seed[b] = s.rng.int(1, 0x7ffffff);
  fleet.x[b] = fleet.prevX[b] = harbor.slip.x;
  fleet.y[b] = fleet.prevY[b] = harbor.slip.y;
  fleet.dir[b] = fleet.prevDir[b] = harbor.slip.dir;
  turnTo(s, b, AFLOAT.slip, ORDER.none);
  return b;
}

/** One stroke of a hammer on a boat that is being built. Returns true when it is done. */
export function hammer(s: Sim, b: number, strokes = 1): boolean {
  const { fleet } = s.boats;
  if (fleet.state[b] !== AFLOAT.slip) return true;
  const yard = s.cities.get(fleet.city[b])?.buildings.some((one) => one.type === BUILDING.shipyard && one.stand === STAND.whole) ? RIDING.yard : 1;
  fleet.work[b] = Math.min(1, fleet.work[b] + (strokes * yard) / SHIP_DEFS[fleet.model[b]].work);
  if (fleet.work[b] < 1) return false;
  launch(s, b);
  return true;
}

function launch(s: Sim, b: number): void {
  const { boats } = s;
  const { fleet } = boats;
  const [x, y] = [fleet.x[b], fleet.y[b]];
  turnTo(s, b, AFLOAT.launch, ORDER.none);
  fleet.launched[b] = s.tick;
  boats.built++;
  s.effects.sound('creak', x, y, 1, 0.7);
  const city = s.cities.get(fleet.city[b]);
  if (!city || boats.sailors.has(city.race)) return;
  boats.sailors.add(city.race);
  s.effects.sound('cheer', x, y, 0.7);
  s.events.emit('sea.taken', 2, { race: city.race, name: city.name, city: city.id, realm: city.realm, first: boats.sailors.size === 1 ? 1 : 0 }, x, y);
}

/** What a harbor has to do for a fisher: a boat to finish, or one with an empty bench. Remembers it in `spot`, as a negative number. */
export function harborWork(s: Sim, i: number, city: City): boolean {
  const { fleet } = s.boats;
  const { pool } = s.animals;
  if (fleet.living === 0) return false;
  let best = -1;
  let most = 0;
  for (let b = 0; b < fleet.count; b++) {
    if (fleet.alive[b] === 0 || fleet.city[b] !== city.id || fleet.state[b] > AFLOAT.boarding) continue;
    const dock = s.world.buildings[fleet.dock[b]];
    if (!dock || dock.stand !== STAND.whole) continue;
    let worth = 0;
    // A trade ship that partners beyond the sea wait for is worth more than one more boat for the nets.
    if (fleet.state[b] === AFLOAT.slip) worth = fleet.called[b] >= 3 ? 0 : s.navy.claims(fleet.dock[b]) ? URGENT : fleet.kind[b] === BOAT.trader && s.trade.merchants.hasOffer(city.id) ? 3.6 : 2;
    // A crew that is nearly complete comes first.
    else if (fleet.state[b] !== AFLOAT.launch && fleet.benches(b) > fleet.called[b] && (readyToFish(s, b, city) || s.trade.merchants.calls(s, b, city, true))) worth = 3 + fleet.crew[b] + fleet.called[b] * 0.5;
    if (worth === 0) continue;
    worth -= (Math.abs(dock.x - pool.x[i]) + Math.abs(dock.y - pool.y[i])) * 0.01;
    if (worth <= most) continue;
    most = worth;
    best = b;
  }
  if (best < 0) return false;
  fleet.called[best]++;
  fleet.calledAt[best] = s.tick;
  pool.spot[i] = -fleet.handle(best);
  return true;
}

/** Walks to the dock, and there takes up the hammer or an oar. */
export function tendBoat(s: Sim, i: number, city: City): void {
  const { fleet, harbors } = s.boats;
  const { pool } = s.animals;
  const b = fleet.resolve(-pool.spot[i]);
  const dock = b < 0 ? null : s.world.buildings[fleet.dock[b]];
  const harbor = b < 0 ? null : harbors.of(s, fleet.dock[b]);
  // The ships they have built for the war are not theirs to fish with.
  if (!dock || !harbor || fleet.state[b] > (fleet.kind[b] >= BOAT.warship ? AFLOAT.launch : AFLOAT.boarding)) return done(s, i, b);
  const slip = fleet.state[b] <= AFLOAT.launch;
  const side = ((i % 3) - 1) * 0.45;
  const x = (slip ? harbor.bench.x : doorX(s.world, dock)) + side;
  const y = slip ? harbor.bench.y : doorY(s.world, dock);
  const way = walkTo(s, i, x, y, 0.45);
  if (way === WAY.blocked) return done(s, i, b);
  if (way === WAY.going) return;
  if (!slip) {
    // Nobody leaves hungry.
    if (foodOf(city) >= 1) provide(s, i, city, PACKED);
    pool.step[i] = 0;
    if (!s.boats.enter(s, b, i, fleet.kind[b] === BOAT.trader ? ORDER.trade : ORDER.fish)) done(s, i, b);
    return;
  }
  face(s, i, fleet.x[b]);
  const [bx, by] = [fleet.x[b] + (x - fleet.x[b]) * 0.5, fleet.y[b] + (y - fleet.y[b]) * 0.5];
  s.effects.burst('hammer', bx, by, 0.8, 0.3);
  s.effects.sound('hammer', bx, by, 0.6, 1.1);
  if (hammer(s, b) || ++pool.strokes[i] >= HARBOR.strokes) done(s, i, b);
}

function done(s: Sim, i: number, b: number): void {
  const { fleet } = s.boats;
  const { pool } = s.animals;
  if (b >= 0 && fleet.called[b] > 0) fleet.called[b]--;
  pool.spot[i] = 0;
  pool.strokes[i] = 0;
  finish(s, i);
}
