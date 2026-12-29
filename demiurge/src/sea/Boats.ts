import { SHIP_DEFS, BOAT_HARM, LIGHTNING, SAILING, secondsToTicks, SWELL, THINK_EVERY, TICKS_PER_YEAR } from '../engine/config';
import type { City } from '../civ/City';
import type { Rect, System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { Push } from '../physics/Push';
import { board, carry, landAtDock, landOnBeach, muster } from './Crews';
import { DUTIES } from './Duties';
import { AFLOAT, Fleet, ORDER } from './Fleet';
import { Harbors } from './Harbors';
import { blastBoats, boltBoats, burn, catchFire, chafe, countTheDead, eraseBoats, hurtBoat, scorchBoats, weather, whirlBoats, wreck, type Toll, hauledUp } from './Harm';
import { abandon, goHome, lookAgain, rehome, seekBeach, strand, turnTo } from './Orders';
import { plan, rest, sail, WAY_ON } from './Sailing';
import { SeaWays } from './SeaWays';
import { tendHarbors } from './Shipyard';
import { drifting, feel, helmFor } from './Swell';

const WAIT = secondsToTicks(SAILING.wait);
const LAUNCH = secondsToTicks(SAILING.launch);
const SINKS = secondsToTicks(SAILING.sinks);
const CALL = secondsToTicks(20);
/** Cells of open water around a boat that has room to turn its bow into the waves. */
const ROOM = 3;
const carried: Push = { x: 0, y: 0 };
const ROT = THINK_EVERY / (SAILING.rots * TICKS_PER_YEAR);
const MEND = (BOAT_HARM.mend * THINK_EVERY) / TICKS_PER_YEAR;

/**
 * Everything that swims: boats of all kinds from the first plank on the slip to the bottom of the
 * sea. What they are out for is decided by their duty (`Duties`); how they get there is the same for all.
 */
export class Boats implements System {
  readonly id = 'boats';
  readonly every = 1;
  readonly fleet = new Fleet();
  readonly ways = new SeaWays();
  readonly harbors = new Harbors();
  /** Crews in the water. */
  readonly tolls: Toll[] = [];
  /** Peoples that have taken to the sea, by race. */
  readonly sailors = new Set<number>();
  /** Boats launched and lost since the beginning. */
  built = 0;
  lost = 0;

  init(s: Sim): void {
    this.fleet.clear();
    this.harbors.clear();
    this.sailors.clear();
    this.tolls.length = 0;
    this.built = this.lost = 0;
    this.ways.begin(s.world);
  }

  onRegionEdited(_: Rect): void {
    this.ways.outdated();
  }

  tick(s: Sim): void {
    const { fleet } = this;
    this.ways.tick(s.world, s.tick);
    tendHarbors(s);
    if (this.tolls.length > 0 && s.tick % THINK_EVERY === 0) countTheDead(s);
    for (let b = 0; b < fleet.count; b++) {
      if (fleet.alive[b] === 0) continue;
      fleet.prevX[b] = fleet.x[b];
      fleet.prevY[b] = fleet.y[b];
      fleet.prevDir[b] = fleet.dir[b];
      if ((s.tick + b) % THINK_EVERY === 0) this.think(s, b);
      if (fleet.alive[b] === 1) this.live(s, b);
    }
  }

  /** One tick of whatever a boat is doing. */
  private live(s: Sim, b: number): void {
    const { fleet } = this;
    switch (fleet.state[b]) {
      case AFLOAT.launch:
        return this.slide(s, b);
      case AFLOAT.moored:
      case AFLOAT.boarding: {
        const harbor = this.harbors.of(s, fleet.dock[b]);
        if (!harbor) break;
        const place = this.harbors.berth(harbor, fleet.kind[b], fleet.berth[b]);
        rest(fleet, b, place.x, place.y, place.dir);
        break;
      }
      case AFLOAT.sail: {
        const way = sail(s, b);
        if (way === WAY_ON.there) this.arrive(s, b);
        else if (way === WAY_ON.lost) lookAgain(s, b);
        break;
      }
      case AFLOAT.work:
        DUTIES[fleet.trip[b]]?.work(s, b);
        break;
      case AFLOAT.adrift:
        this.drift(s, b);
        break;
      case AFLOAT.sink:
        if (s.tick - fleet.since[b] >= SINKS) fleet.release(b);
        else if (((s.tick + b) & 15) === 0) s.effects.burst('droplets', fleet.x[b], fleet.y[b], 0.7);
        return;
      default:
        return;
    }
    if (fleet.crew[b] > 0) carry(s, b);
  }

  /** Half a second of life on a boat: fire, repairs, who is still on board, and when to leave. */
  private think(s: Sim, b: number): void {
    const { fleet } = this;
    const state = fleet.state[b];
    if (state === AFLOAT.sink) return;
    const tile = s.world.at(fleet.x[b], fleet.y[b]);
    if (state >= AFLOAT.moored && (tile < 0 || !s.world.isDeep(tile))) return strand(s, b);
    if (fleet.burning[b] !== 0) burn(s, b);
    else if (state <= AFLOAT.boarding) catchFire(s, b);
    if (fleet.alive[b] === 0 || fleet.state[b] === AFLOAT.sink) return;
    const city = s.cities.get(fleet.city[b]);
    if (city) fleet.color[b] = city.color;
    else fleet.city[b] = 0;
    if (fleet.crew[b] > 0) muster(s, b);
    if (state >= AFLOAT.moored) feel(s, b);
    if (s.tick - fleet.calledAt[b] > CALL) fleet.called[b] = 0;
    switch (state) {
      case AFLOAT.slip:
        if (!city || !s.world.buildings[fleet.dock[b]]) wreck(s, b, 'age');
        return;
      case AFLOAT.launch:
        return;
      case AFLOAT.moored:
      case AFLOAT.boarding:
        // The boats of a warned town lie on the beach until the water is gone.
        if (hauledUp(s, b)) return;
        chafe(s, b, SWELL.chafe);
        if (fleet.alive[b] === 0 || fleet.state[b] === AFLOAT.sink) return;
        // Whoever comes into port bails first.
        fleet.water[b] = Math.max(0, fleet.water[b] - 0.05);
        return this.lie(s, b, city);
      case AFLOAT.sail:
      case AFLOAT.work:
        if (fleet.crew[b] === 0) {
          turnTo(s, b, AFLOAT.adrift, ORDER.none);
          return;
        }
        const storm = weather(s, b);
        if (fleet.alive[b] === 0 || fleet.state[b] === AFLOAT.sink) return;
        if (fleet.order[b] === ORDER.home && !this.harbors.of(s, fleet.dock[b]) && !rehome(s, b)) seekBeach(s, b);
        else if (fleet.order[b] > ORDER.beach && (!city || storm || fleet.health[b] < BOAT_HARM.retreat || fleet.burning[b] !== 0) && !DUTIES[fleet.trip[b]]?.steady?.(s, b)) goHome(s, b);
        else if (state === AFLOAT.sail) this.steer(s, b);
        return;
      default:
        chafe(s, b, SWELL.smash);
        // Nobody bails out the water any more.
        if (fleet.alive[b] === 1 && fleet.state[b] !== AFLOAT.sink) hurtBoat(s, b, ROT * SHIP_DEFS[fleet.model[b]].strong, 'age');
    }
  }

  /** The way there, and how to take the waves on it. */
  private steer(s: Sim, b: number): void {
    const { fleet } = this;
    const { x, y, way, mark, marks, waits, chart } = fleet;
    if (waits[b] !== 0 || chart[b] !== this.ways.version) plan(s, b, this.harbors.of(s, fleet.dock[b]));
    const at = (b * SAILING.marks + mark[b]) * 2;
    // Between rocks there is no room for that.
    fleet.helm[b] = marks[b] === 0 || this.ways.roomAt(this.ways.cellAt(x[b], y[b])) < ROOM ? 0 : helmFor(fleet, b, Math.atan2(way[at + 1] - y[b], way[at] - x[b]));
  }

  /** At the quay: small damage is mended, the crew gathers, and then they are off. */
  private lie(s: Sim, b: number, city: City | null): void {
    const { fleet } = this;
    if (!city) {
      if (fleet.crew[b] > 0) landOnBeach(s, b, 8);
      hurtBoat(s, b, ROT * SHIP_DEFS[fleet.model[b]].strong, 'age');
      return;
    }
    if (fleet.burning[b] === 0) fleet.health[b] = Math.min(1, fleet.health[b] + MEND);
    if (!this.harbors.of(s, fleet.dock[b])) {
      if (fleet.crew[b] > 0) landOnBeach(s, b, 8);
      if (rehome(s, b)) turnTo(s, b, AFLOAT.moored, ORDER.none);
      return;
    }
    if (fleet.crew[b] === 0) {
      if (fleet.state[b] === AFLOAT.boarding) turnTo(s, b, AFLOAT.moored, ORDER.none);
      return;
    }
    const [least] = SHIP_DEFS[fleet.model[b]].crew;
    if (fleet.crew[b] < least || (fleet.benches(b) > 0 && fleet.called[b] > 0 && s.tick - fleet.since[b] < WAIT)) return;
    const { until } = fleet;
    if (s.tick < until[b]) return;
    // The way is not known yet, or there is nothing to do out there today.
    const duty = DUTIES[fleet.trip[b]];
    const word = duty ? duty.setOut(s, b) : false;
    if (word === null) return;
    if (!word || fleet.burning[b] !== 0) {
      until[b] = s.tick + CALL;
      landAtDock(s, b);
      turnTo(s, b, AFLOAT.moored, ORDER.none);
      return;
    }
    fleet.left[b] = s.tick;
    fleet.hauls[b] = 0;
    s.effects.sound('creak', fleet.x[b], fleet.y[b], 0.7);
  }

  /** Somebody steps on board for a duty. False if there is no bench left, or they have left already. */
  enter(s: Sim, b: number, i: number, order: number): boolean {
    const { fleet } = this;
    if (fleet.state[b] !== AFLOAT.moored && fleet.state[b] !== AFLOAT.boarding) return false;
    if (fleet.benches(b) <= 0 || !board(s, b, i)) return false;
    if (fleet.state[b] === AFLOAT.moored) {
      turnTo(s, b, AFLOAT.boarding, ORDER.none);
      fleet.trip[b] = order;
    }
    return true;
  }

  private arrive(s: Sim, b: number): void {
    const { fleet } = this;
    if (fleet.order[b] === ORDER.home) return this.unload(s, b);
    if (fleet.order[b] === ORDER.beach) return abandon(s, b);
    turnTo(s, b, AFLOAT.work, fleet.order[b]);
    fleet.until[b] = s.tick;
    DUTIES[fleet.trip[b]]?.arrive(s, b);
  }

  /** Home again. What the trip was for ends here. */
  private unload(s: Sim, b: number): void {
    const { fleet } = this;
    const city = s.cities.get(fleet.city[b]);
    if (city) DUTIES[fleet.trip[b]]?.unload(s, b, city);
    fleet.trips[b]++;
    landAtDock(s, b);
    fleet.load[b] = 0;
    fleet.until[b] = s.tick;
    turnTo(s, b, AFLOAT.moored, ORDER.none);
    s.effects.sound('creak', fleet.x[b], fleet.y[b], 0.6, 0.85);
  }

  /** Off the slip and into the water. */
  private slide(s: Sim, b: number): void {
    const { fleet, harbors } = this;
    const harbor = harbors.of(s, fleet.dock[b]);
    if (!harbor) return wreck(s, b, 'age');
    const place = harbors.berth(harbor, fleet.kind[b], fleet.berth[b]);
    const t = Math.min(1, (s.tick - fleet.since[b]) / LAUNCH);
    // Slowly first, then faster, and out into the water before it turns to its berth.
    const ease = t * t * (3 - 2 * t);
    const { slip } = harbor;
    const out = Math.sin(ease * Math.PI) * harbor.facing * 1.2;
    fleet.x[b] = slip.x + (place.x - slip.x) * ease;
    fleet.y[b] = slip.y + (place.y - slip.y) * ease + out;
    if (t === 0.5) {
      s.effects.burst('splash', fleet.x[b], fleet.y[b], 1.2);
      s.effects.sound('splash', fleet.x[b], fleet.y[b], 0.8, 0.9);
    }
    if (t >= 1) turnTo(s, b, AFLOAT.moored, ORDER.none);
  }

  /** Nobody at the helm. */
  private drift(s: Sim, b: number): void {
    const { fleet } = this;
    const { world } = s;
    drifting(fleet, b, carried);
    const nx = fleet.x[b] + carried.x;
    const ny = fleet.y[b] + carried.y;
    fleet.speed[b] *= 0.95;
    fleet.dir[b] += 0.002;
    if (world.isDeep(world.at(nx, ny)) && world.building[world.at(nx, ny)] === 0) {
      fleet.x[b] = nx;
      fleet.y[b] = ny;
    }
  }

  /** Boats of a city that swim (or, with `planned`, are being built), of one kind or of all. */
  countOf(city: number, kind = -1, planned = false): number {
    const { fleet } = this;
    let n = 0;
    for (let b = 0; b < fleet.count; b++) {
      if (fleet.alive[b] === 1 && fleet.city[b] === city && (kind < 0 || fleet.kind[b] === kind) && fleet.state[b] !== AFLOAT.sink && (planned || fleet.state[b] !== AFLOAT.slip)) n++;
    }
    return n;
  }

  /** What the sky does to boats. */
  blast(s: Sim, x: number, y: number, radius: number, reach: number): void {
    if (this.fleet.living > 0) blastBoats(s, x, y, radius, reach);
  }

  whirl(s: Sim, x: number, y: number, reach: number, seconds: number): void {
    if (this.fleet.living > 0) whirlBoats(s, x, y, reach, seconds);
  }

  bolt(s: Sim, x: number, y: number): void {
    if (this.fleet.living > 0) boltBoats(s, x, y, LIGHTNING.radius);
  }

  scorch(s: Sim, x: number, y: number): void {
    if (this.fleet.living > 0) scorchBoats(s, x, y);
  }

  erase(s: Sim, inside: (x: number, y: number) => boolean): number {
    return this.fleet.living > 0 ? eraseBoats(s, inside) : 0;
  }

  /** The boat whose hull is nearest to a point, or -1. */
  at(x: number, y: number, reach: number): number {
    const { fleet } = this;
    let best = -1;
    let least = Infinity;
    for (let b = 0; b < fleet.count; b++) {
      if (fleet.alive[b] === 0) continue;
      const def = SHIP_DEFS[fleet.model[b]];
      const [dx, dy] = [x - fleet.x[b], y - fleet.y[b]];
      const [cos, sin] = [Math.cos(fleet.dir[b]), Math.sin(fleet.dir[b])];
      // Along the keel and across it; the mast stands above the hull.
      const along = Math.max(0, Math.abs(dx * cos + dy * sin) - def.long * 0.4);
      const across = Math.max(0, Math.abs(dy * cos - dx * sin) - def.wide * 0.35);
      const mast = Math.max(0, Math.abs(dx) - 0.35, dy > 0 ? dy : -dy - def.long * 0.8);
      const d = Math.min(Math.hypot(along, across), mast);
      if (d > reach || d >= least) continue;
      least = d;
      best = b;
    }
    return best;
  }
}
